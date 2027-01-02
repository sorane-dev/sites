const messages = {
  site_or_authority_changed:
    "他の変更が保存されたか、権限が変更されました。入力をコピーしてから画面を更新してください。",
  invalid_identity_token:
    "サインインを確認できません。入力をコピーしてから再度サインインしてください。",
  login_required: "サインインを確認できません。入力をコピーしてから再度サインインしてください。",
  permission_denied: "この操作を行う権限がありません。",
  no_content_changes: "原稿に変更がありません。",
  request_too_large: "原稿が長すぎます。本文を短くしてから保存してください。",
  invalid_editor_content: "タイトル・本文・出版物メタデータの入力内容を確認してください。",
  source_unavailable: "原稿を読み込めませんでした。しばらくしてからもう一度お試しください。",
};
async function post(url, csrf, value) {
  const response = await fetch(url, {
    method: "POST",
    credentials: "same-origin",
    headers: { "Content-Type": "application/json", "X-CSRF-Token": csrf },
    body: JSON.stringify(value),
  });
  const data = await response.json();
  if (!response.ok)
    throw new Error(
      messages[data.error] ||
        (response.status === 401
          ? "再度サインインしてください。"
          : response.status === 409
            ? "他の変更が保存されました。画面を更新して確認してください。"
            : "操作を完了できませんでした。時間をおいてやり直してください。"),
    );
  return data;
}
const search = document.querySelector("[data-search]");
if (search) {
  const rows = [...document.querySelectorAll("[data-article]")].map((row) => ({
    row,
    text: (row.dataset.article || "").toLocaleLowerCase(),
  }));
  const empty = document.querySelector("[data-no-results]");
  search.addEventListener("input", () => {
    const q = search.value.toLocaleLowerCase();
    let count = 0;
    for (const item of rows) {
      const hidden = !item.text.includes(q);
      item.row.hidden = hidden;
      if (!hidden) count++;
    }
    if (empty) empty.hidden = count !== 0;
  });
}
for (const button of document.querySelectorAll("[data-preview]"))
  button.addEventListener("click", async () => {
    const status = button.closest("section").querySelector("[data-status]");
    const tab = window.open("about:blank", "_blank");
    if (tab) tab.opener = null;
    button.disabled = true;
    status.textContent = "プレビューを開いています…";
    try {
      const data = await post(button.dataset.preview, button.dataset.csrf, {});
      if (tab) tab.location.replace(data.url);
      else {
        const link = document.createElement("a");
        link.href = data.url;
        link.target = "_blank";
        link.rel = "noreferrer";
        link.textContent = "プレビューを表示";
        status.replaceChildren(link);
      }
      if (tab) status.textContent = "プレビューを開きました。";
    } catch (e) {
      if (tab) tab.close();
      status.textContent = e.message;
    } finally {
      button.disabled = false;
    }
  });
for (const button of document.querySelectorAll("[data-rebuild]"))
  button.addEventListener("click", async () => {
    const status = button.closest("section").querySelector("[data-status]");
    button.disabled = true;
    status.textContent = "プレビューを準備しています…";
    try {
      await post(button.dataset.rebuild, button.dataset.csrf, {
        proposalId: button.dataset.proposal,
        operationId: crypto.randomUUID(),
        revision: Number(button.dataset.revision),
      });
      location.reload();
    } catch (e) {
      status.textContent = e.message;
      button.disabled = false;
    }
  });
const editor = document.querySelector("[data-editor]");
if (editor) {
  const text = editor.elements.body,
    title = editor.elements.title,
    status = editor.querySelector("[data-editor-status]"),
    state = editor.querySelector("[data-save-state]"),
    counter = editor.querySelector("[data-counter]"),
    button = editor.querySelector("[type=submit]");
  const pubPanel = editor.querySelector("[data-pub-panel]");
  const pubFields = pubPanel ? [...pubPanel.querySelectorAll("[data-pub-field]")] : [];
  const pubJsons = pubPanel ? [...pubPanel.querySelectorAll("[data-pub-json]")] : [];
  const readPub = () => {
    if (!pubPanel) return { ok: true, changed: false, value: undefined };
    const obj = {};
    const cta = {};
    for (const el of pubFields) {
      const key = el.dataset.pubField,
        val = el.value.trim();
      if (!val) continue;
      if (key.startsWith("primary_cta.")) cta[key.slice(12)] = val;
      else obj[key] = val;
    }
    if (Object.keys(cta).length) obj.primary_cta = cta;
    for (const el of pubJsons) {
      const key = el.dataset.pubJson,
        raw = el.value.trim();
      if (!raw) continue;
      try {
        const parsed = JSON.parse(raw);
        if (!Array.isArray(parsed))
          return { ok: false, error: key + " は JSON 配列で入力してください。" };
        obj[key] = parsed;
      } catch {
        return { ok: false, error: key + " の JSON 形式を確認してください。" };
      }
    }
    const val = Object.keys(obj).length ? obj : null;
    const serialized = val ? JSON.stringify(val) : "";
    return { ok: true, changed: serialized !== initialPub, value: val, serialized };
  };
  let initialPub = "";
  if (pubPanel) {
    const snap = readPub();
    initialPub = snap.ok ? snap.serialized || "" : "";
  }
  counter.textContent = text.value.length.toLocaleString() + " 文字";
  if (button) {
    const initial = { title: title.value.trim(), body: text.value },
      initialState = state.textContent;
    const heading = text.dataset.titleHeading ? JSON.parse(text.dataset.titleHeading) : null;
    const tools = [...editor.querySelectorAll("[data-insert]")];
    let dirty = false,
      saving = false;
    const update = () => {
      const pubState = readPub();
      dirty =
        title.value.trim() !== initial.title ||
        text.value !== initial.body ||
        !pubState.ok ||
        pubState.changed;
      state.textContent = dirty ? "未保存の変更" : initialState;
      counter.textContent = text.value.length.toLocaleString() + " 文字";
      button.disabled = saving || !dirty;
    };
    const setSaving = (value) => {
      saving = value;
      editor.setAttribute("aria-busy", String(value));
      title.readOnly = value;
      text.readOnly = value;
      for (const tool of tools) tool.disabled = value;
      button.disabled = value || !dirty;
    };
    editor.addEventListener("input", () => {
      if (saving) return;
      status.textContent = "";
      update();
    });
    editor.addEventListener("change", () => {
      if (saving) return;
      status.textContent = "";
      update();
    });
    for (const tool of tools)
      tool.addEventListener("click", () => {
        if (saving) return;
        const templates = {
          heading: ["## ", ""],
          bold: ["**", "**"],
          list: ["- ", ""],
          link: ["[", "](https://)"],
        };
        const [a, b] = templates[tool.dataset.insert];
        const start = text.selectionStart,
          end = text.selectionEnd;
        const selection = text.value.slice(start, end);
        text.setRangeText(a + selection + b, start, end, "select");
        text.focus();
        status.textContent = "";
        update();
      });
    window.addEventListener("beforeunload", (event) => {
      if (dirty) {
        event.preventDefault();
        event.returnValue = "";
      }
    });
    editor.addEventListener("submit", async (event) => {
      event.preventDefault();
      if (saving || !editor.reportValidity()) return;
      if (!dirty) {
        status.textContent = "変更はありません。";
        return;
      }
      const pubState = readPub();
      if (!pubState.ok) {
        status.textContent = pubState.error;
        return;
      }
      const value = Object.fromEntries(new FormData(editor));
      value.revision = Number(value.revision);
      delete value.csrf;
      if (pubState.changed) value.publication = pubState.value;
      if (heading)
        value.body =
          heading.prefix +
          title.value.trim() +
          heading.suffix +
          (!heading.suffix.includes("\n") && text.value ? "\n\n" : "") +
          text.value;
      setSaving(true);
      state.textContent = "保存しています…";
      status.textContent = "";
      try {
        const data = await post(editor.action, editor.elements.csrf.value, value);
        dirty = false;
        location.assign(editor.dataset.review + "#proposal-" + data.proposal_id);
      } catch (e) {
        setSaving(false);
        status.textContent = e.message;
        state.textContent =
          e.message === messages.no_content_changes ? "変更はありません" : "保存できませんでした";
      }
    });
    document.addEventListener("keydown", (event) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "s") {
        event.preventDefault();
        editor.requestSubmit();
      }
    });
    update();
  }
}
const compareRoot = document.querySelector("[data-compare-root]");
if (compareRoot) {
  const encodeSegment = (part) => {
    try {
      return encodeURIComponent(decodeURIComponent(part));
    } catch {
      return encodeURIComponent(part);
    }
  };
  const toSafeHttpsUrl = (raw) => {
    if (typeof raw !== "string" || !raw.startsWith("https://")) return "";
    const rest = raw.slice(8);
    const hashIdx = rest.indexOf("#");
    const withoutHash = hashIdx === -1 ? rest : rest.slice(0, hashIdx);
    const rawHash = hashIdx === -1 ? "" : rest.slice(hashIdx + 1);
    const queryIdx = withoutHash.indexOf("?");
    const authorityAndPath = queryIdx === -1 ? withoutHash : withoutHash.slice(0, queryIdx);
    const rawQuery = queryIdx === -1 ? "" : withoutHash.slice(queryIdx + 1);
    const slashIdx = authorityAndPath.indexOf("/");
    const authority = slashIdx === -1 ? authorityAndPath : authorityAndPath.slice(0, slashIdx);
    const rawPath = slashIdx === -1 ? "" : authorityAndPath.slice(slashIdx);
    const colonIdx = authority.lastIndexOf(":");
    const hostname = colonIdx === -1 ? authority : authority.slice(0, colonIdx);
    const portStr = colonIdx === -1 ? "" : authority.slice(colonIdx + 1);
    if (!/^[A-Za-z0-9.-]+$/.test(hostname)) return "";
    if (portStr && !/^\d{1,5}$/.test(portStr)) return "";
    const safeHost = encodeURIComponent(hostname);
    const safePort = portStr ? `:${Number.parseInt(portStr, 10)}` : "";
    const safePath = rawPath ? rawPath.split("/").map(encodeSegment).join("/") : "";
    const safeQuery = rawQuery
      ? `?${rawQuery
          .split("&")
          .map((part) => {
            const eq = part.indexOf("=");
            if (eq === -1) return encodeSegment(part);
            return `${encodeSegment(part.slice(0, eq))}=${encodeSegment(part.slice(eq + 1))}`;
          })
          .join("&")}`
      : "";
    const safeHash = rawHash ? `#${encodeSegment(rawHash)}` : "";
    return `https://${safeHost}${safePort}${safePath}${safeQuery}${safeHash}`;
  };
  for (const sel of compareRoot.querySelectorAll("[data-compare-select]")) {
    sel.addEventListener("change", () => {
      const pane = sel.dataset.compareSelect;
      if (!pane || !/^[a-z0-9_-]+$/i.test(pane)) return;
      const safeUrl = toSafeHttpsUrl(sel.value);
      if (!safeUrl) return;
      const frame = compareRoot.querySelector(`[data-compare-frame="${pane}"]`);
      const open = compareRoot.querySelector(`[data-compare-open="${pane}"]`);
      if (frame) frame.setAttribute("src", safeUrl);
      if (open) open.setAttribute("href", safeUrl);
    });
  }
  const stage = compareRoot.querySelector("[data-viewport-stage]");
  const vpBtns = [...compareRoot.querySelectorAll("[data-viewport]")];
  for (const btn of vpBtns) {
    btn.addEventListener("click", () => {
      if (stage) stage.dataset.viewportStage = btn.dataset.viewport;
      for (const other of vpBtns) other.setAttribute("aria-pressed", String(other === btn));
    });
  }
}
const building = document.querySelector("[data-building]");
if (building) {
  let attempts = 0;
  const initial = building.dataset.building;
  const check = async () => {
    try {
      const response = await fetch(building.dataset.poll, { credentials: "same-origin" });
      if (!response.ok) return;
      const data = await response.json();
      const state = data.proposals.map((p) => p.id + ":" + p.build_status).join(",");
      if (state !== initial) {
        location.reload();
        return;
      }
      if (++attempts < 40) setTimeout(check, 3000);
    } catch {
      /* Transient poll error; manual refresh recovers. */
    }
  };
  setTimeout(check, 3000);
}
const office = document.querySelector("[data-office-editor]");
if (office) {
  const status = office.querySelector("[data-office-status]"),
    csrf = office.querySelector("input[name=csrf]").value;
  const toBase64 = (buf) => {
    const bytes = new Uint8Array(buf);
    let bin = "";
    for (let i = 0; i < bytes.length; i += 0x8000)
      bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
    return btoa(bin);
  };
  const sha384Sri = async (buf) => "sha384-" + toBase64(await crypto.subtle.digest("SHA-384", buf));
  const frame = office.querySelector("iframe");
  const expectedVersion = office.dataset.ibisExpectedVersion || "";
  const expectedManifestSha384 = office.dataset.expectedManifestSha384 || "";
  const expectedWasmSha256 = (office.dataset.expectedWasmSha256 || "").toLowerCase();
  const handoffMode = office.dataset.handoffMode || "url";
  const hasDigestPin = Boolean(expectedManifestSha384 || expectedWasmSha256);
  const requiresAttestation = Boolean(expectedVersion || hasDigestPin);
  let saving = false,
    channelPort = null,
    channelSeq = 0,
    attestationBlocked = false,
    attestationVerified = !requiresAttestation,
    documentLoaded = false;
  const checkAttestation = (att, allowPendingDigest) => {
    if (!requiresAttestation) return { ok: true, readyToLoad: true };
    if (!att || typeof att !== "object")
      return {
        ok: false,
        readyToLoad: false,
        reason: "ビューアのアテステーション情報が不足しています。",
      };
    if (expectedVersion && att.version !== expectedVersion)
      return {
        ok: false,
        readyToLoad: false,
        reason: "soraneDocs / ibisOffice のバージョンが想定と一致しません。",
      };
    if (expectedManifestSha384) {
      if (att.manifestSha384 === undefined) {
        if (!allowPendingDigest)
          return {
            ok: false,
            readyToLoad: false,
            reason: "マニフェスト SHA-384 が確認できません。",
          };
        return { ok: true, readyToLoad: false };
      }
      if (att.manifestSha384 !== expectedManifestSha384)
        return {
          ok: false,
          readyToLoad: false,
          reason: "マニフェスト SHA-384 が想定と一致しません。",
        };
    }
    if (expectedWasmSha256) {
      if (att.wasmSha256 === undefined) {
        if (!allowPendingDigest)
          return { ok: false, readyToLoad: false, reason: "WASM SHA-256 が確認できません。" };
        return { ok: true, readyToLoad: false };
      }
      if (String(att.wasmSha256).toLowerCase() !== expectedWasmSha256)
        return { ok: false, readyToLoad: false, reason: "WASM SHA-256 が想定と一致しません。" };
    }
    return { ok: true, readyToLoad: true };
  };
  const blockAttestation = (reason) => {
    attestationBlocked = true;
    attestationVerified = false;
    status.textContent =
      (reason || "ビューアの真正性検証に失敗しました。") + " 文書の受け渡しと保存を遮断しました。";
  };
  const saveBytes = async (buf, claimedSha384) => {
    if (saving || attestationBlocked) return false;
    if (!attestationVerified) {
      blockAttestation("ビューアの真正性検証が完了していません。");
      return false;
    }
    if (!(buf instanceof ArrayBuffer) && !ArrayBuffer.isView(buf)) {
      status.textContent = "保存する文書データを読み取れませんでした。";
      return false;
    }
    saving = true;
    status.textContent = "変更案として保存しています…";
    try {
      const raw =
        buf instanceof ArrayBuffer
          ? buf
          : buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength);
      const outputSha384 = await sha384Sri(raw);
      if (typeof claimedSha384 === "string" && claimedSha384 && claimedSha384 !== outputSha384) {
        throw new Error("保存データの SHA-384 整合性が一致しないため遮断しました。");
      }
      const data = await post(office.dataset.action, csrf, {
        operationId: office.dataset.operationId,
        revision: Number(office.dataset.revision),
        proposalId: office.dataset.proposalId,
        path: office.dataset.path,
        base64: toBase64(raw),
        outputSha384,
      });
      location.assign(office.dataset.review + "#proposal-" + data.proposal_id);
      return true;
    } catch (e) {
      saving = false;
      status.textContent = e.message;
      return false;
    }
  };
  const sendVerifiedDocument = async (port) => {
    if (documentLoaded || attestationBlocked || !attestationVerified) return;
    documentLoaded = true;
    try {
      const res = await fetch(office.dataset.blobUrl, {
        credentials: "same-origin",
        redirect: "error",
      });
      if (!res.ok) throw new Error("文書データの取得に失敗しました");
      const buf = await res.arrayBuffer();
      const inputSha384 = await sha384Sri(buf);
      const expectedHeader = res.headers.get("X-Sorane-Blob-SHA384");
      if (expectedHeader && inputSha384 !== expectedHeader)
        throw new Error("文書データの SHA-384 整合性が一致しません");
      port.postMessage(
        {
          id: ++channelSeq,
          method: "load",
          params: {
            name: office.dataset.fileName || office.dataset.path,
            bytes: buf,
            version: office.dataset.revision || "1",
            inputSha384,
          },
        },
        [buf],
      );
    } catch (e) {
      documentLoaded = false;
      status.textContent = e instanceof Error ? e.message : String(e);
    }
  };
  const connectChannel = async () => {
    if (
      channelPort ||
      attestationBlocked ||
      !frame ||
      !frame.contentWindow ||
      !office.dataset.blobUrl ||
      typeof MessageChannel === "undefined"
    )
      return;
    const ch = new MessageChannel();
    channelPort = ch.port1;
    ch.port1.onmessage = async (ev) => {
      const m = ev.data;
      if (!m || typeof m !== "object") return;
      if (m.type === "error") {
        blockAttestation(m.message);
        return;
      }
      if (m.type === "ready") {
        const chk = checkAttestation(
          m.attestation || (m.version ? { product: "soraneDocs", version: m.version } : undefined),
          true,
        );
        if (!chk.ok) {
          blockAttestation(chk.reason);
          return;
        }
        if (chk.readyToLoad) {
          attestationVerified = true;
          await sendVerifiedDocument(ch.port1);
        }
        return;
      }
      if (m.event && typeof m.event === "object") {
        const evObj = m.event;
        if (evObj.type === "ready") {
          const chk = checkAttestation(evObj.attestation, false);
          if (!chk.ok) {
            blockAttestation(chk.reason);
            return;
          }
          attestationVerified = true;
          await sendVerifiedDocument(ch.port1);
        } else if (evObj.type === "closeRequested") {
          if (!saving) location.assign(office.dataset.back);
        } else if (evObj.type === "download" && evObj.bytes) {
          await saveBytes(evObj.bytes, evObj.outputSha384);
        } else if (evObj.type === "error" && evObj.message) {
          status.textContent = evObj.message;
        }
        return;
      }
      if (m.method === "saveFile" && typeof m.id === "number" && m.params && m.params.bytes) {
        const ok = await saveBytes(m.params.bytes, m.params.outputSha384);
        ch.port1.postMessage({
          id: m.id,
          result: ok
            ? { ok: true, version: String(Number(office.dataset.revision || "0") + 1) }
            : { ok: false, reason: "other", message: status.textContent || "保存できませんでした" },
        });
      }
    };
    ch.port1.start?.();
    const attestationPin = {};
    if (expectedVersion) attestationPin.expectedVersion = expectedVersion;
    if (expectedManifestSha384) attestationPin.expectedManifestSha384 = expectedManifestSha384;
    if (expectedWasmSha256) attestationPin.expectedWasmSha256 = expectedWasmSha256;
    const connectMsg = {
      source: "ibisoffice-host",
      type: "connect",
      protocol: 1,
      capabilities: ["saveFile"],
      options: { ui: { closeButton: true, downloadButton: true } },
    };
    if (Object.keys(attestationPin).length) connectMsg.attestationPin = attestationPin;
    frame.contentWindow.postMessage(connectMsg, office.dataset.ibisOrigin, [ch.port2]);
  };
  window.addEventListener("message", async (event) => {
    if (
      !frame ||
      event.source !== frame.contentWindow ||
      event.origin !== office.dataset.ibisOrigin
    )
      return;
    const msg = event.data;
    if (!msg || msg.source !== "ibisoffice") return;
    const msgAtt =
      msg.attestation ||
      (typeof msg.version === "string"
        ? { product: "soraneDocs", version: msg.version }
        : undefined);
    if (msg.type === "hello") {
      if (requiresAttestation) {
        const chk = checkAttestation(msgAtt, handoffMode === "channel");
        if (!chk.ok) {
          blockAttestation(chk.reason);
          return;
        }
        if (handoffMode !== "channel" && chk.readyToLoad) attestationVerified = true;
      }
      if (handoffMode === "channel") {
        await connectChannel();
      }
      return;
    }
    if (msg.type === "close") {
      if (!saving) location.assign(office.dataset.back);
      return;
    }
    if (msg.type === "download") {
      if (handoffMode === "channel") {
        blockAttestation("チャネル外からの保存要求を遮断しました。");
        return;
      }
      if (requiresAttestation && !attestationVerified) {
        const chk = checkAttestation(msgAtt, false);
        if (!chk.ok) {
          blockAttestation(chk.reason);
          return;
        }
        attestationVerified = true;
      }
      await saveBytes(msg.bytes, msg.outputSha384);
    }
  });
}
