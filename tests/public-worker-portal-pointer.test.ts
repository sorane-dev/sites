import { createHash } from "node:crypto";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { build } from "esbuild";
import { after, describe, expect, test } from "./_expect.ts";
import { POLICY, type Manifest } from "../packages/ssg-worker/src/manifest.ts";

interface TestSource {
  repositoryId: string;
  treeHash: string;
  committedAt: number;
  files: Array<{ path: string; bytes: Uint8Array }>;
}

const SITE_ID = "city-demo";
const PUBLIC_ORIGIN = "https://pub.example.org";
const ENGINE_DIGEST = "e".repeat(64);
const COMMIT_OID = "a".repeat(40);
const TREE_OID = "b".repeat(40);

const tempDirs: string[] = [];
after(() => {
  for (const dir of tempDirs) {
    rmSync(dir, { recursive: true, force: true });
  }
});

let cachedWorkerPromise: Promise<{
  fetch(request: Request, env: unknown, ctx: unknown): Promise<Response>;
}> | null = null;
async function loadPublicWorker() {
  if (!cachedWorkerPromise) {
    cachedWorkerPromise = (async () => {
      // Bundle public-worker with esbuild so Node strip-only mode handles
      // parameter properties in contact.ts without requiring transform-types.
      const dir = mkdtempSync(join(tmpdir(), "sorane-pub-worker-test-"));
      tempDirs.push(dir);
      const outfile = join(dir, "worker.mjs");
      await build({
        entryPoints: ["packages/public-worker/src/worker.ts"],
        bundle: true,
        platform: "node",
        format: "esm",
        target: "node22",
        conditions: ["sorane-source"],
        external: ["node:*"],
        outfile,
      });
      const mod = (await import(pathToFileURL(outfile).href)) as {
        default: { fetch(request: Request, env: unknown, ctx: unknown): Promise<Response> };
      };
      return mod.default;
    })();
  }
  return cachedWorkerPromise;
}

let cachedSsgConfigPromise: Promise<
  (
    source: TestSource,
    baseUrl: string,
  ) => { site: { send?: { portal_pointer?: string; portal_min_seq?: number } } }
> | null = null;
async function loadSsgConfiguration() {
  if (!cachedSsgConfigPromise) {
    cachedSsgConfigPromise = (async () => {
      const dir = mkdtempSync(join(tmpdir(), "sorane-ssg-cfg-test-"));
      tempDirs.push(dir);
      const outfile = join(dir, "build.mjs");
      await build({
        entryPoints: ["packages/ssg-worker/src/build.ts"],
        bundle: true,
        platform: "node",
        format: "esm",
        target: "node22",
        conditions: ["sorane-source"],
        external: ["node:*"],
        plugins: [
          {
            name: "stub-better-sqlite3",
            setup(pluginBuild) {
              pluginBuild.onResolve({ filter: /^better-sqlite3$/ }, () => ({
                path: "better-sqlite3",
                namespace: "stub-sqlite",
              }));
              pluginBuild.onLoad({ filter: /.*/, namespace: "stub-sqlite" }, () => ({
                contents:
                  "export default function StubDatabase() { throw new Error('better-sqlite3 unused in configuration()'); }",
                loader: "js",
              }));
            },
          },
        ],
        define: { SORANE_ENGINE_ID: JSON.stringify(ENGINE_DIGEST) },
        outfile,
      });
      const mod = (await import(pathToFileURL(outfile).href)) as {
        configuration: (
          source: TestSource,
          baseUrl: string,
        ) => { site: { send?: { portal_pointer?: string; portal_min_seq?: number } } };
      };
      return mod.configuration;
    })();
  }
  return cachedSsgConfigPromise;
}

function sha256Hex(input: string | Uint8Array): string {
  return createHash("sha256").update(input).digest("hex");
}

function makeEnv(
  files: Array<{ path: string; body: string | Uint8Array; type: string }>,
  opts?: { mcp?: boolean; preview?: boolean },
) {
  const blobs = new Map<string, Uint8Array>();
  const manifestFiles = files.map((file) => {
    const bytes = typeof file.body === "string" ? new TextEncoder().encode(file.body) : file.body;
    const digest = sha256Hex(bytes);
    blobs.set(`blobs/${digest}`, bytes);
    return { path: file.path, digest, bytes: bytes.byteLength, type: file.type };
  });

  const manifest: Manifest = {
    schema: 1,
    policy: POLICY,
    engine: ENGINE_DIGEST,
    repository: "repo-1",
    commit: COMMIT_OID,
    tree: TREE_OID,
    baseUrl: `${PUBLIC_ORIGIN}/${SITE_ID}/`,
    ...(opts?.mcp ? { mcp: { schema: 1, enabled: true } } : {}),
    files: manifestFiles,
  };
  const manifestText = JSON.stringify(manifest);
  const manifestDigest = sha256Hex(manifestText);
  blobs.set(`manifests/${manifestDigest}`, new TextEncoder().encode(manifestText));

  const env = {
    PUBLIC_ORIGIN,
    DB: {
      withSession() {
        return {
          prepare(sql: string) {
            return {
              bind(..._args: unknown[]) {
                return {
                  async first<T = unknown>() {
                    if (sql.includes("FROM preview_ticket")) {
                      return (
                        opts?.preview
                          ? { candidate_digest: manifestDigest, site_id: SITE_ID }
                          : null
                      ) as T | null;
                    }
                    if (sql.includes("SELECT candidate_digest FROM site_publication")) {
                      return manifestDigest as T;
                    }
                    return null;
                  },
                };
              },
            };
          },
        };
      },
    },
    BUILDS: {
      async get(key: string) {
        const data = blobs.get(key);
        if (!data) return null;
        return {
          size: data.byteLength,
          async text() {
            return new TextDecoder("utf-8").decode(data);
          },
          async arrayBuffer() {
            return data.slice().buffer;
          },
        };
      },
    },
  };

  return { env, manifestDigest };
}

describe("public-worker portal pointer parity", () => {
  test("serves .well-known/sorane-portal.json, data/faq.json, and okf/site.okfc with CORS/CORP headers when portal pointer is published", async () => {
    const publicWorker = await loadPublicWorker();
    const pointerJson = JSON.stringify({ schema: "sorane.delivery.portal_pointer.v1", seq: 2 });
    const faqJson = JSON.stringify({
      version: 1,
      entries: [{ id: "q1", title: "Child allowance" }],
    });
    const okfcBytes = new Uint8Array([0x53, 0x51, 0x4c, 0x69, 0x74, 0x65]); // "SQLite" stub bytes

    const { env } = makeEnv(
      [
        {
          path: "index.html",
          body: "<!doctype html><title>City</title>",
          type: "text/html; charset=utf-8",
        },
        {
          path: ".well-known/sorane-portal.json",
          body: pointerJson,
          type: "application/json; charset=utf-8",
        },
        { path: "data/faq.json", body: faqJson, type: "application/json; charset=utf-8" },
        { path: "okf/site.okfc", body: okfcBytes, type: "application/octet-stream" },
      ],
      { mcp: true },
    );

    const pointerRes = await publicWorker.fetch(
      new Request(`${PUBLIC_ORIGIN}/${SITE_ID}/.well-known/sorane-portal.json`),
      env,
      {},
    );
    expect(pointerRes.status).toBe(200);
    expect(pointerRes.headers.get("Content-Type")).toBe("application/json; charset=utf-8");
    expect(pointerRes.headers.get("Access-Control-Allow-Origin")).toBe("*");
    expect(pointerRes.headers.get("Cross-Origin-Resource-Policy")).toBe("cross-origin");
    expect(pointerRes.headers.get("Cache-Control")).toBe("public, max-age=300");
    expect(await pointerRes.text()).toBe(pointerJson);

    const faqRes = await publicWorker.fetch(
      new Request(`${PUBLIC_ORIGIN}/${SITE_ID}/data/faq.json`),
      env,
      {},
    );
    expect(faqRes.status).toBe(200);
    expect(faqRes.headers.get("Access-Control-Allow-Origin")).toBe("*");
    expect(faqRes.headers.get("Cross-Origin-Resource-Policy")).toBe("cross-origin");
    expect(faqRes.headers.get("Cache-Control")).toBe("public, max-age=300");

    const okfcRes = await publicWorker.fetch(
      new Request(`${PUBLIC_ORIGIN}/${SITE_ID}/okf/site.okfc`),
      env,
      {},
    );
    expect(okfcRes.status).toBe(200);
    expect(okfcRes.headers.get("Content-Type")).toBe("application/vnd.sqlite3");
    expect(okfcRes.headers.get("Access-Control-Allow-Origin")).toBe("*");
    expect(okfcRes.headers.get("Cross-Origin-Resource-Policy")).toBe("cross-origin");
    expect(okfcRes.headers.get("Cache-Control")).toBe("public, max-age=300");
    expect(okfcRes.headers.get("Content-Disposition")).toBe(null);

    const listRes = await publicWorker.fetch(
      new Request(`${PUBLIC_ORIGIN}/${SITE_ID}/_mcp`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "resources/list" }),
      }),
      env,
      {},
    );
    expect(listRes.status).toBe(200);
    const listBody = (await listRes.json()) as { result: { resources: Array<{ uri: string }> } };
    const uris = listBody.result.resources.map((r) => r.uri);
    expect(uris).toContain(`sorane://${SITE_ID}/.well-known/sorane-portal.json`);
    expect(uris).toContain(`sorane://${SITE_ID}/data/faq.json`);

    const readRes = await publicWorker.fetch(
      new Request(`${PUBLIC_ORIGIN}/${SITE_ID}/_mcp`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          jsonrpc: "2.0",
          id: 2,
          method: "resources/read",
          params: { uri: `sorane://${SITE_ID}/.well-known/sorane-portal.json` },
        }),
      }),
      env,
      {},
    );
    const readBody = (await readRes.json()) as { result: { contents: Array<{ text: string }> } };
    expect(readBody.result.contents[0]?.text).toBe(pointerJson);
  });

  test("keeps data/faq.json same-origin without CORS when portal pointer is absent", async () => {
    const publicWorker = await loadPublicWorker();
    const { env } = makeEnv([
      {
        path: "index.html",
        body: "<!doctype html><title>City</title>",
        type: "text/html; charset=utf-8",
      },
      { path: "data/faq.json", body: "{}", type: "application/json; charset=utf-8" },
    ]);
    const res = await publicWorker.fetch(
      new Request(`${PUBLIC_ORIGIN}/${SITE_ID}/data/faq.json`),
      env,
      {},
    );
    expect(res.status).toBe(200);
    expect(res.headers.get("Access-Control-Allow-Origin")).toBe(null);
    expect(res.headers.get("Cross-Origin-Resource-Policy")).toBe("same-origin");
  });

  test("keeps preview responses isolated even when portal pointer exists", async () => {
    const publicWorker = await loadPublicWorker();
    const { env } = makeEnv(
      [
        {
          path: "index.html",
          body: "<!doctype html><title>Preview</title>",
          type: "text/html; charset=utf-8",
        },
        {
          path: ".well-known/sorane-portal.json",
          body: "{}",
          type: "application/json; charset=utf-8",
        },
      ],
      { preview: true },
    );
    const proposalId = "11111111-1111-1111-1111-111111111111";
    const token = "a".repeat(72);
    const res = await publicWorker.fetch(
      new Request(`${PUBLIC_ORIGIN}/preview/${proposalId}/${token}/.well-known/sorane-portal.json`),
      env,
      {},
    );
    expect(res.status).toBe(200);
    expect(res.headers.get("Access-Control-Allow-Origin")).toBe(null);
    expect(res.headers.get("Cross-Origin-Resource-Policy")).toBe("same-origin");
    expect(res.headers.get("Cache-Control")).toBe("no-store");
  });
});

describe("ssg-worker portal_pointer configuration parity", () => {
  test("accepts site.send.portal_pointer and portal_min_seq without requiring linux build profile", async () => {
    const configuration = await loadSsgConfiguration();
    const yaml = [
      "site:",
      "  title: City Portal",
      "  send:",
      "    portal_pointer: static/.well-known/sorane-portal.json",
      "    portal_min_seq: 3",
    ].join("\n");
    const source: TestSource = {
      repositoryId: "repo-1",
      treeHash: TREE_OID,
      committedAt: 1700000000,
      files: [{ path: "sorane.yaml", bytes: new TextEncoder().encode(yaml) }],
    };
    const cfg = configuration(source, `${PUBLIC_ORIGIN}/${SITE_ID}/`);
    expect(cfg.site.send?.portal_pointer).toBe("static/.well-known/sorane-portal.json");
    expect(cfg.site.send?.portal_min_seq).toBe(3);
  });
});
