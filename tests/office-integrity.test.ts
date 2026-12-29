import assert from "node:assert/strict";
import test, { before } from "node:test";
import { build } from "esbuild";

async function loadOfficeModule() {
  const result = await build({
    entryPoints: [new URL("../packages/admin-worker/src/office.ts", import.meta.url).pathname],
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

let ibisOfficeExpectedVersion: (env: unknown) => string | null;
let ibisOfficeHandoffMode: (env: unknown) => "url" | "channel";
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
  opts?: { readonly handoffMode?: "url" | "channel"; readonly expectedVersion?: string | null },
) => string;
let sha384Sri: (data: BufferSource) => Promise<string>;

before(async () => {
  const mod = await loadOfficeModule();
  ibisOfficeExpectedVersion = mod.ibisOfficeExpectedVersion;
  ibisOfficeHandoffMode = mod.ibisOfficeHandoffMode;
  officeDraft = mod.officeDraft;
  officeEditorPage = mod.officeEditorPage;
  sha384Sri = mod.sha384Sri;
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

test("ibisOfficeExpectedVersion and ibisOfficeHandoffMode validate environment pins", () => {
  assert.equal(ibisOfficeHandoffMode({}), "url");
  assert.equal(ibisOfficeHandoffMode({ IBIS_OFFICE_HANDOFF_MODE: "channel" }), "channel");
  assert.equal(ibisOfficeHandoffMode({ IBIS_OFFICE_HANDOFF_MODE: "other" }), "url");

  assert.equal(ibisOfficeExpectedVersion({}), null);
  assert.equal(ibisOfficeExpectedVersion({ IBIS_OFFICE_EXPECTED_VERSION: "1.4.2+build.9" }), "1.4.2+build.9");
  assert.equal(ibisOfficeExpectedVersion({ IBIS_OFFICE_EXPECTED_VERSION: "bad version <script>" }), null);
});

test("officeEditorPage supports channel handoff without leaking blob ticket in iframe URL", () => {
  const blobUrl = "https://admin.example/api/sites/alpha/office/blob?token=secret-ticket";
  const urlHtml = officeEditorPage(
    mockSite,
    mockSource,
    "content/hello.md",
    "https://ibis.sorane.dev",
    blobUrl,
    "csrf-tok",
    "op-1",
    { handoffMode: "url", expectedVersion: "1.4.2" },
  );
  assert.match(urlHtml, /data-handoff-mode="url"/);
  assert.match(urlHtml, /data-ibis-expected-version="1\.4\.2"/);
  assert.match(urlHtml, /open=https%3A%2F%2Fadmin\.example/);

  const channelHtml = officeEditorPage(
    mockSite,
    mockSource,
    "content/hello.md",
    "https://ibis.sorane.dev",
    blobUrl,
    "csrf-tok",
    "op-2",
    { handoffMode: "channel", expectedVersion: "1.4.2" },
  );
  assert.match(channelHtml, /data-handoff-mode="channel"/);
  assert.match(
    channelHtml,
    /data-blob-url="https:\/\/admin\.example\/api\/sites\/alpha\/office\/blob\?token=secret-ticket"/,
  );
  assert.match(channelHtml, /src="https:\/\/ibis\.sorane\.dev\/editor\.html\?host=1/);
  assert.doesNotMatch(channelHtml, /src="[^"]*open=/);
});

test("officeDraft verifies optional outputSha384 digest and fails closed on mismatch", async () => {
  const updatedMd = "---\ntype: article\ntitle: Hello\n---\n\nUpdated via ibisOffice.\n";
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
      typeof err === "object" && err !== null && "status" in err && (err as { status: number }).status === 400,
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
      typeof err === "object" && err !== null && "status" in err && (err as { status: number }).status === 400,
  );
});
