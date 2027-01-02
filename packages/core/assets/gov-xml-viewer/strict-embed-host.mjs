// SPDX-License-Identifier: MIT OR Apache-2.0

/**
 * Host-side authenticity gate & Blob handoff controller for `embed_mode: strict-embed` pages.
 * - Verifies `site-viewer-manifest.json` against the build-pinned SHA-384 SRI before marking the
 *   embedded Strict-CSP viewer ready for Blob handoff.
 * - Automatically upgrades to Embed Protocol v2 (`MessageChannel` + `sessionNonce` +
 *   `viewer_attestation`) when supported by the embedded viewer, with Protocol v1 fallback.
 * - Computes SHA-384 for outgoing Blobs (`loadVerifiedBytes`) and verifies `viewer_attestation`.
 */

const SHA384_SRI_RE = /^sha384-[A-Za-z0-9+/]{64}$/;

function bytesToBase64(bytes) {
  let binary = "";
  const step = 0x8000;
  for (let i = 0; i < bytes.length; i += step) {
    binary += String.fromCharCode(...bytes.subarray(i, i + step));
  }
  return btoa(binary);
}

async function computeSha384Sri(bytes) {
  const subtle = globalThis.crypto?.subtle;
  if (!subtle) throw new Error("SubtleCrypto is required for viewer authenticity verification");
  const digest = new Uint8Array(await subtle.digest("SHA-384", bytes));
  return `sha384-${bytesToBase64(digest)}`;
}

function formatShortSri(sri) {
  if (typeof sri === "string" && sri.startsWith("sha384-") && sri.length > 20) {
    const body = sri.slice("sha384-".length);
    return `sha384-${body.slice(0, 8)}…${body.slice(-6)}`;
  }
  return String(sri || "");
}

function createSessionNonce() {
  if (globalThis.crypto?.randomUUID) return globalThis.crypto.randomUUID();
  if (globalThis.crypto?.getRandomValues) {
    const buf = new Uint8Array(16);
    globalThis.crypto.getRandomValues(buf);
    return Array.from(buf, (b) => b.toString(16).padStart(2, "0")).join("");
  }
  throw new Error("Web Crypto API is required for viewer session nonces");
}

async function fetchVerifiedJson(url, expectedSri, label) {
  if (typeof expectedSri !== "string" || !SHA384_SRI_RE.test(expectedSri)) {
    throw new Error(`Invalid SHA-384 SRI for ${label}`);
  }
  const res = await fetch(url, {
    integrity: expectedSri,
    credentials: "same-origin",
    redirect: "error",
  });
  if (!res.ok) {
    throw new Error(`Failed to fetch ${label} (HTTP ${res.status})`);
  }
  const bytes = new Uint8Array(await res.arrayBuffer());
  const actual = await computeSha384Sri(bytes);
  if (actual !== expectedSri) {
    throw new Error(`SHA-384 mismatch for ${label} (expected ${expectedSri}, got ${actual})`);
  }
  return JSON.parse(new TextDecoder("utf-8").decode(bytes));
}

async function mountStrictEmbedHost(section) {
  const lang = section.dataset.lang === "en" ? "en" : "ja";
  const ja = lang !== "en";
  const badgeEl = section.querySelector("[data-gxv-integrity-badge]");
  const iframe = section.querySelector("iframe.gxv-strict-embed-frame");
  const manifestUrlRaw = section.dataset.siteManifestUrl || "";
  const manifestIntegrity = section.dataset.siteManifestIntegrity || "";
  const expectedWasmSri = section.dataset.wasmIntegrity || "";

  const setBadge = (state, text, title) => {
    if (!badgeEl) return;
    badgeEl.classList.remove("is-verified", "is-error");
    if (state === "verified") badgeEl.classList.add("is-verified");
    if (state === "error") badgeEl.classList.add("is-error");
    badgeEl.textContent = text;
    if (title) badgeEl.title = title;
  };

  let verifiedManifest = null;
  let frameReady = false;
  let activePort = null;
  let activeProtocol = 1;
  let activeSessionNonce = null;
  let seq = 0;
  const pending = new Map();

  const verifyManifest = async () => {
    if (!manifestUrlRaw || !manifestIntegrity) return null;
    const resolvedManifest = new URL(manifestUrlRaw, window.location.origin);
    if (resolvedManifest.origin !== window.location.origin) {
      throw new Error("Strict-CSP viewer manifest URL must be same-origin");
    }
    const manifestUrl = resolvedManifest.href;
    const manifest = await fetchVerifiedJson(
      manifestUrl,
      manifestIntegrity,
      "site-viewer-manifest.json",
    );
    if (!manifest || manifest.schema !== "sorane-viewer-manifest/1" || !manifest.files) {
      throw new Error("Invalid site-viewer-manifest.json schema");
    }
    const wasmSha384 = manifest.wasm_sha384 || manifest.files["sorane_xml_bg.wasm"]?.sha384 || "";
    if (expectedWasmSri && wasmSha384 !== expectedWasmSri) {
      throw new Error(`WASM SHA-384 mismatch (expected ${expectedWasmSri}, got ${wasmSha384})`);
    }
    verifiedManifest = {
      schema: manifest.schema,
      manifest_sha384: manifestIntegrity,
      upstream_manifest_sha384: manifest.provenance?.upstream_manifest_sha384 || "",
      wasm_sha384: wasmSha384,
    };
    const fp = formatShortSri(wasmSha384 || manifestIntegrity);
    setBadge(
      "verified",
      ja ? `マニフェスト検証済 (${fp})` : `Manifest verified (${fp})`,
      [
        `WASM SHA-384: ${wasmSha384}`,
        `Site Manifest SHA-384: ${manifestIntegrity}`,
        verifiedManifest.upstream_manifest_sha384
          ? `Upstream Manifest SHA-384: ${verifiedManifest.upstream_manifest_sha384}`
          : "",
      ]
        .filter(Boolean)
        .join("\n"),
    );
    return verifiedManifest;
  };

  const manifestReady = verifyManifest().catch((err) => {
    const detail = err instanceof Error ? err.message : String(err);
    setBadge(
      "error",
      ja ? "ビューア整合性検証エラー（読込遮断）" : "Viewer integrity check failed (blocked)",
      detail,
    );
    if (iframe) {
      iframe.setAttribute("aria-disabled", "true");
      iframe.hidden = true;
    }
    return null;
  });

  async function handleViewerReady(msg) {
    const manifest = await manifestReady;
    if (manifestUrlRaw && manifestIntegrity && !manifest) {
      return;
    }
    const supportsV2 =
      Array.isArray(msg.payload?.supported_protocols) &&
      msg.payload.supported_protocols.includes(2);
    if (
      manifest?.wasm_sha384 &&
      (supportsV2 || msg.payload?.wasm_sha384 !== undefined) &&
      msg.payload?.wasm_sha384 !== manifest.wasm_sha384
    ) {
      setBadge(
        "error",
        ja ? "WASM ハッシュ不一致を検知" : "WASM hash mismatch detected",
        `Expected ${manifest.wasm_sha384}, viewer reported ${String(msg.payload?.wasm_sha384 ?? "missing")}`,
      );
      return;
    }
    frameReady = true;
    // Automatically upgrade to Protocol v2 dedicated MessageChannel when advertised.
    if (
      !activePort &&
      typeof MessageChannel !== "undefined" &&
      supportsV2 &&
      iframe?.contentWindow
    ) {
      const nonce = createSessionNonce();
      const channel = new MessageChannel();
      const reqId = `sorane-connect-${++seq}`;
      channel.port1.onmessage = (ev) => dispatchViewerMessage(ev.data);
      channel.port1.start?.();
      const timer = setTimeout(() => {
        pending.delete(reqId);
        channel.port1.onmessage = null;
        channel.port1.close?.();
      }, 10_000);
      pending.set(reqId, {
        isConnect: true,
        resolve: (payload) => {
          if (payload?.sessionNonce !== nonce) {
            channel.port1.onmessage = null;
            channel.port1.close?.();
            return;
          }
          if (manifest?.wasm_sha384 && payload?.wasm_sha384 !== manifest.wasm_sha384) {
            channel.port1.onmessage = null;
            channel.port1.close?.();
            setBadge(
              "error",
              ja ? "WASM ハッシュ不一致を検知" : "WASM hash mismatch detected",
              `Expected ${manifest.wasm_sha384}, viewer reported ${String(payload?.wasm_sha384 ?? "missing")}`,
            );
            return;
          }
          activePort = channel.port1;
          activeProtocol = 2;
          activeSessionNonce = nonce;
        },
        reject: () => {
          channel.port1.onmessage = null;
          channel.port1.close?.();
        },
        timer,
      });
      iframe.contentWindow.postMessage(
        {
          protocol: 2,
          type: "sorane:connect",
          requestId: reqId,
          payload: {
            sessionNonce: nonce,
            ...(manifest?.wasm_sha384 ? { expected_wasm_sha384: manifest.wasm_sha384 } : {}),
          },
        },
        window.location.origin,
        [channel.port2],
      );
    }
  }

  function dispatchViewerMessage(msg) {
    if (!msg || typeof msg !== "object" || typeof msg.type !== "string") return;

    if (msg.type === "sorane:ready") {
      void handleViewerReady(msg);
      return;
    }

    if (msg.requestId && pending.has(msg.requestId)) {
      const entry = pending.get(msg.requestId);
      pending.delete(msg.requestId);
      clearTimeout(entry.timer);
      if (msg.type === "sorane:error") {
        entry.reject(new Error(msg.error || "Embedded viewer error"));
      } else {
        const payload =
          msg.payload && typeof msg.payload === "object" ? msg.payload : { value: msg.payload };
        const att = payload.viewer_attestation;
        if (!entry.isConnect && activeProtocol === 2) {
          if (!att || typeof att !== "object") {
            entry.reject(new Error("Missing viewer_attestation in Protocol v2 response"));
            return;
          }
          if (verifiedManifest?.wasm_sha384 && att.wasm_sha384 !== verifiedManifest.wasm_sha384) {
            entry.reject(new Error("Viewer attestation WASM SHA-384 mismatch"));
            return;
          }
          if (entry.inputSha384 && att.input_sha384 !== entry.inputSha384) {
            entry.reject(new Error("Viewer attestation input Blob SHA-384 mismatch"));
            return;
          }
          if (activeSessionNonce && att.session_nonce !== activeSessionNonce) {
            entry.reject(new Error("Viewer attestation session nonce mismatch"));
            return;
          }
        } else if (att && typeof att === "object") {
          if (
            verifiedManifest?.wasm_sha384 &&
            att.wasm_sha384 &&
            att.wasm_sha384 !== verifiedManifest.wasm_sha384
          ) {
            entry.reject(new Error("Viewer attestation WASM SHA-384 mismatch"));
            return;
          }
          if (entry.inputSha384 && att.input_sha384 && att.input_sha384 !== entry.inputSha384) {
            entry.reject(new Error("Viewer attestation input Blob SHA-384 mismatch"));
            return;
          }
          if (activeSessionNonce && att.session_nonce && att.session_nonce !== activeSessionNonce) {
            entry.reject(new Error("Viewer attestation session nonce mismatch"));
            return;
          }
        }
        entry.resolve({
          ...payload,
          viewer_integrity: verifiedManifest,
          ...(entry.inputSha384 ? { input_sha384: entry.inputSha384 } : {}),
        });
      }
    }
  }

  window.addEventListener("message", (event) => {
    if (
      !iframe ||
      event.origin !== window.location.origin ||
      event.source !== iframe.contentWindow
    ) {
      return;
    }
    dispatchViewerMessage(event.data);
  });

  // Expose a Pre-handoff-Gated controller on the mount element for site scripts / tests.
  section.soraneVerifiedViewer = {
    get protocol() {
      return activeProtocol;
    },
    async waitUntilVerified() {
      const info = await manifestReady;
      if (!info) {
        throw new Error(
          "Strict-CSP viewer authenticity verification failed; Blob handoff is blocked.",
        );
      }
      return info;
    },
    isReady() {
      return Boolean(verifiedManifest && frameReady);
    },
    async loadVerifiedBytes(bytes, filename = "document.xml", options = {}) {
      const info = await this.waitUntilVerified();
      if (!iframe?.contentWindow) {
        throw new Error("Embedded viewer iframe is unavailable.");
      }
      const u8 = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
      const inputSha384 = await computeSha384Sri(u8);
      const copy = new Uint8Array(u8.byteLength);
      copy.set(u8);
      const requestId = `sorane-verified-${++seq}`;
      const envelope = {
        protocol: activeProtocol,
        type: "sorane:load",
        requestId,
        payload: {
          filename,
          buffer: copy.buffer,
          input_sha384: inputSha384,
          expected_wasm_sha384: info.wasm_sha384,
          options,
        },
      };
      return new Promise((resolve, reject) => {
        const timer = setTimeout(() => {
          pending.delete(requestId);
          reject(new Error("Strict-CSP viewer load timed out"));
        }, 30_000);
        pending.set(requestId, { resolve, reject, timer, inputSha384 });
        if (activePort) {
          activePort.postMessage(envelope, [copy.buffer]);
        } else {
          iframe.contentWindow.postMessage(envelope, window.location.origin, [copy.buffer]);
        }
      });
    },
  };
}

function initAllStrictEmbedHosts() {
  for (const el of document.querySelectorAll('[data-sorane-strict-embed="true"]')) {
    mountStrictEmbedHost(el);
  }
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", initAllStrictEmbedHosts, { once: true });
} else {
  initAllStrictEmbedHosts();
}
