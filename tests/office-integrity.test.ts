import assert from "node:assert/strict";
import test, { before } from "node:test";
import { runInNewContext } from "node:vm";
import { build } from "esbuild";

async function loadBundle(relPath: string) {
  const result = await build({
    entryPoints: [new URL(relPath, import.meta.url).pathname],
    bundle: true,
    write: false,
    format: "esm",
    platform: "browser",
    target: "es2023",
  });
  return import(
    "data:text/javascript;base64," + Buffer.from(result.outputFiles[0]!.text).toString("base64")
  );
}

let ibisOfficeOrigin: (env: unknown) => string | null;
let ibisOfficeExpectedVersion: (env: unknown) => string | null;
let ibisOfficeHandoffMode: (env: unknown) => "url" | "channel";
let soraneDocsExpectedManifestSha384: (env: unknown) => string | null;
let soraneDocsExpectedWasmSha256: (env: unknown) => string | null;
let officeDraft: (
  source: unknown,
  value: Record<string, unknown>,
  opts?: { actor?: string },
) => Promise<{ draft: unknown; message: string }>;
let officeEditorPage: (
  site: unknown,
  source: unknown,
  path: string,
  ibisOrigin: string,
  blobUrl: string,
  token: string,
  operationId: string,
  opts?: {
    readonly handoffMode?: "url" | "channel";
    readonly expectedVersion?: string | null;
    readonly expectedManifestSha384?: string | null;
    readonly expectedWasmSha256?: string | null;
  },
) => string;
let sha384Sri: (data: BufferSource) => Promise<string>;
let uiScript: string;

before(async () => {
  const mod = await loadBundle("../packages/admin-worker/src/office.ts");
  const uiMod = await loadBundle("../packages/admin-worker/src/ui.ts");
  ibisOfficeOrigin = mod.ibisOfficeOrigin;
  ibisOfficeExpectedVersion = mod.ibisOfficeExpectedVersion;
  ibisOfficeHandoffMode = mod.ibisOfficeHandoffMode;
  soraneDocsExpectedManifestSha384 = mod.soraneDocsExpectedManifestSha384;
  soraneDocsExpectedWasmSha256 = mod.soraneDocsExpectedWasmSha256;
  officeDraft = mod.officeDraft;
  officeEditorPage = mod.officeEditorPage;
  sha384Sri = mod.sha384Sri;
  uiScript = uiMod.SCRIPT;
});

const mockSite = {
  id: "alpha",
  title: "Alpha",
  repo_url: "https://github.com/example/alpha",
  branch: "main",
  revision: 3,
  role: "owner",
  status: "ready",
  created_at: 100,
  updated_at: 200,
};

const mockSource = {
  proposalId: "11111111-1111-4111-8111-111111111111",
  repositoryId: "repo-alpha",
  commit: "a".repeat(40),
  contentDir: "content",
  staticDir: "static",
  createdAt: 100,
  changes: [],
  articles: [
    {
      path: "content/hello.md",
      before: "0".repeat(64),
      text: "---\ntype: article\ntitle: Hello\n---\n\nInitial body.\n",
    },
  ],
  officeFiles: [
    {
      path: "static/report.docx",
      before: "1".repeat(64),
      size: 128,
    },
  ],
};

test("SORANE_DOCS_* and IBIS_OFFICE_* env pins validate origin, version, handoff mode, manifest SHA-384, and WASM SHA-256", () => {
  assert.equal(
    ibisOfficeOrigin({
      RP_ORIGIN: "https://admin.example",
      SORANE_DOCS_ORIGIN: "https://docs.sorane.dev",
    }),
    "https://docs.sorane.dev",
  );
  assert.equal(
    ibisOfficeOrigin({
      RP_ORIGIN: "https://admin.example",
      SORANE_DOCS_ORIGIN: "https://docs.sorane.dev",
      IBIS_OFFICE_ORIGIN: "https://ibis.legacy.dev",
    }),
    "https://docs.sorane.dev",
  );
  assert.equal(ibisOfficeHandoffMode({}), "url");
  assert.equal(ibisOfficeHandoffMode({ IBIS_OFFICE_HANDOFF_MODE: "channel" }), "channel");
  assert.equal(ibisOfficeHandoffMode({ SORANE_DOCS_HANDOFF_MODE: "channel" }), "channel");
  assert.equal(ibisOfficeHandoffMode({ IBIS_OFFICE_HANDOFF_MODE: "other" }), "url");

  assert.equal(ibisOfficeExpectedVersion({}), null);
  assert.equal(
    ibisOfficeExpectedVersion({ IBIS_OFFICE_EXPECTED_VERSION: "1.4.2+build.9" }),
    "1.4.2+build.9",
  );
  assert.equal(
    ibisOfficeExpectedVersion({ SORANE_DOCS_EXPECTED_VERSION: "0.8.14-sorane.1" }),
    "0.8.14-sorane.1",
  );
  assert.equal(
    ibisOfficeExpectedVersion({ IBIS_OFFICE_EXPECTED_VERSION: "bad version <script>" }),
    null,
  );

  const validSri = `sha384-${"A".repeat(64)}`;
  assert.equal(
    soraneDocsExpectedManifestSha384({ SORANE_DOCS_EXPECTED_MANIFEST_SHA384: validSri }),
    validSri,
  );
  assert.equal(
    soraneDocsExpectedManifestSha384({ SORANE_DOCS_EXPECTED_MANIFEST_SHA384: "sha256-bad" }),
    null,
  );

  const validHex = "AB".repeat(32);
  assert.equal(
    soraneDocsExpectedWasmSha256({ SORANE_DOCS_EXPECTED_WASM_SHA256: validHex }),
    validHex.toLowerCase(),
  );
  assert.equal(soraneDocsExpectedWasmSha256({ SORANE_DOCS_EXPECTED_WASM_SHA256: "not-hex" }), null);
});

test("officeEditorPage supports channel handoff with manifest/WASM pins without leaking blob ticket in iframe URL", () => {
  const blobUrl = "https://admin.example/api/sites/alpha/office/blob?token=secret-ticket";
  const manifestSri = `sha384-${"B".repeat(64)}`;
  const wasmSha = "c".repeat(64);
  const urlHtml = officeEditorPage(
    mockSite,
    mockSource,
    "content/hello.md",
    "https://docs.sorane.dev",
    blobUrl,
    "csrf-tok",
    "op-1",
    { handoffMode: "url", expectedVersion: "0.8.14-sorane.1" },
  );
  assert.match(urlHtml, /data-handoff-mode="url"/);
  assert.match(urlHtml, /data-ibis-expected-version="0\.8\.14-sorane\.1"/);
  assert.match(urlHtml, /open=https%3A%2F%2Fadmin\.example/);

  const channelHtml = officeEditorPage(
    mockSite,
    mockSource,
    "content/hello.md",
    "https://docs.sorane.dev",
    blobUrl,
    "csrf-tok",
    "op-2",
    {
      handoffMode: "channel",
      expectedVersion: "0.8.14-sorane.1",
      expectedManifestSha384: manifestSri,
      expectedWasmSha256: wasmSha,
    },
  );
  assert.match(channelHtml, /data-handoff-mode="channel"/);
  assert.match(
    channelHtml,
    /data-blob-url="https:\/\/admin\.example\/api\/sites\/alpha\/office\/blob\?token=secret-ticket"/,
  );
  assert.match(channelHtml, new RegExp(`data-expected-manifest-sha384="${manifestSri}"`));
  assert.match(channelHtml, new RegExp(`data-expected-wasm-sha256="${wasmSha}"`));
  assert.match(channelHtml, /src="https:\/\/docs\.sorane\.dev\/editor\.html\?host=1/);
  assert.doesNotMatch(channelHtml, /src="[^"]*open=/);
});

test("officeDraft verifies optional outputSha384 digest and fails closed on mismatch", async () => {
  const updatedMd = "---\ntype: article\ntitle: Hello\n---\n\nUpdated via soraneDocs.\n";
  const rawBytes = new TextEncoder().encode(updatedMd);
  const base64 = Buffer.from(rawBytes).toString("base64");
  const expectedSri = await sha384Sri(rawBytes);

  const ok = await officeDraft(mockSource, {
    path: "content/hello.md",
    base64,
    outputSha384: expectedSri,
    operationId: "op-3",
  });
  assert.equal(ok.message, "hello.mdを更新");

  await assert.rejects(
    () =>
      officeDraft(mockSource, {
        path: "content/hello.md",
        base64,
        outputSha384: `sha384-${"A".repeat(64)}`,
        operationId: "op-4",
      }),
    (err: unknown) =>
      typeof err === "object" &&
      err !== null &&
      "status" in err &&
      (err as { status: number }).status === 400,
  );

  await assert.rejects(
    () =>
      officeDraft(mockSource, {
        path: "content/hello.md",
        base64,
        outputSha384: "sha256-invalid",
        operationId: "op-5",
      }),
    (err: unknown) =>
      typeof err === "object" &&
      err !== null &&
      "status" in err &&
      (err as { status: number }).status === 400,
  );
});

test("admin-worker UI channel bridge enforces soraneDocs attestation Pre-handoff Gate and inputSha384/outputSha384", async () => {
  const manifestSri = `sha384-${"D".repeat(64)}`;
  const wasmSha = "d".repeat(64);
  const blobBytes = new TextEncoder().encode("PK\x03\x04sample-docx");
  const blobSri = await sha384Sri(blobBytes);

  async function runBridge(actualAttestation: {
    product: string;
    version: string;
    manifestSha384?: string;
    wasmSha256?: string;
  }) {
    const statusEl = { textContent: "" };
    const postedToIframe: { data: unknown; origin: string; transfer: Transferable[] }[] = [];
    const fetchedUrls: string[] = [];
    const frameWindow = {
      postMessage(data: unknown, origin: string, transfer: Transferable[] = []) {
        postedToIframe.push({ data, origin, transfer });
      },
    };
    const windowListeners: Record<string, ((ev: unknown) => void)[]> = {};
    const officeEl = {
      dataset: {
        ibisOrigin: "https://docs.sorane.dev",
        handoffMode: "channel",
        blobUrl: "https://admin.example/api/sites/alpha/office/blob?token=tok",
        ibisExpectedVersion: "0.8.14-sorane.1",
        expectedManifestSha384: manifestSri,
        expectedWasmSha256: wasmSha,
        action: "/api/sites/alpha/office",
        review: "/sites/alpha?view=review",
        back: "/sites/alpha",
        operationId: "op-ch-1",
        revision: "3",
        proposalId: "prop-1",
        path: "static/report.docx",
        fileName: "report.docx",
      },
      querySelector(sel: string) {
        if (sel === "[data-office-status]") return statusEl;
        if (sel === "input[name=csrf]") return { value: "csrf-1" };
        if (sel === "iframe") return { contentWindow: frameWindow };
        return null;
      },
    };
    const sandbox = {
      document: {
        querySelector: (sel: string) => (sel === "[data-office-editor]" ? officeEl : null),
        querySelectorAll: () => [],
        addEventListener: () => {},
      },
      window: {
        addEventListener(type: string, fn: (ev: unknown) => void) {
          (windowListeners[type] ??= []).push(fn);
        },
      },
      location: { assign: () => {}, reload: () => {} },
      fetch: async (url: string) => {
        fetchedUrls.push(url);
        return {
          ok: true,
          headers: { get: (name: string) => (name === "X-Sorane-Blob-SHA384" ? blobSri : null) },
          arrayBuffer: async () => blobBytes.slice().buffer,
        };
      },
      crypto: globalThis.crypto,
      btoa: globalThis.btoa,
      MessageChannel: globalThis.MessageChannel,
      Uint8Array,
      ArrayBuffer,
      Number,
      String,
      Object,
      Error,
      setTimeout,
      clearTimeout,
    };
    runInNewContext(uiScript, sandbox);
    for (const fn of windowListeners.message ?? []) {
      await fn({
        origin: "https://docs.sorane.dev",
        source: frameWindow,
        data: {
          source: "ibisoffice",
          type: "hello",
          protocol: 1,
          version: actualAttestation.version,
          attestation: { product: actualAttestation.product, version: actualAttestation.version },
        },
      });
    }
    assert.equal(postedToIframe.length, 1);
    const connectMsg = postedToIframe[0]!.data as {
      type: string;
      attestationPin?: Record<string, string>;
    };
    assert.equal(connectMsg.type, "connect");
    assert.equal(connectMsg.attestationPin?.expectedManifestSha384, manifestSri);
    const port2 = postedToIframe[0]!.transfer[0] as MessagePort;
    const receivedOnPort2: unknown[] = [];
    port2.onmessage = (ev) => receivedOnPort2.push(ev.data);
    port2.start?.();
    // Port handshake ready carries only initial product/version -> host must wait (Pre-handoff Gate).
    port2.postMessage({
      type: "ready",
      version: actualAttestation.version,
      attestation: { product: actualAttestation.product, version: actualAttestation.version },
    });
    await new Promise((r) => setTimeout(r, 15));
    assert.equal(
      fetchedUrls.length,
      0,
      "must not fetch or hand off blob before manifest/WASM attestation arrives",
    );
    // Editor ready event delivers full attestation.
    port2.postMessage({ event: { type: "ready", attestation: actualAttestation } });
    await new Promise((r) => setTimeout(r, 30));
    port2.close();
    return { fetchedUrls, receivedOnPort2, statusText: statusEl.textContent };
  }

  // Matching attestation opens gate and transfers bytes with inputSha384.
  const ok = await runBridge({
    product: "soraneDocs",
    version: "0.8.14-sorane.1",
    manifestSha384: manifestSri,
    wasmSha256: wasmSha,
  });
  assert.equal(ok.fetchedUrls.length, 1);
  assert.equal(ok.receivedOnPort2.length, 1);
  const loadMsg = ok.receivedOnPort2[0] as {
    method: string;
    params: { inputSha384?: string; name: string };
  };
  assert.equal(loadMsg.method, "load");
  assert.equal(loadMsg.params.name, "report.docx");
  assert.equal(loadMsg.params.inputSha384, blobSri);

  // Mismatched manifest SHA-384 keeps Pre-handoff Gate closed.
  const blocked = await runBridge({
    product: "soraneDocs",
    version: "0.8.14-sorane.1",
    manifestSha384: `sha384-${"E".repeat(64)}`,
    wasmSha256: wasmSha,
  });
  assert.equal(blocked.fetchedUrls.length, 0);
  assert.equal(blocked.receivedOnPort2.length, 0);
  assert.match(blocked.statusText, /遮断/);
});
