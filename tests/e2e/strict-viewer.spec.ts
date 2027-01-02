import { createServer, type Server } from "node:http";
import {
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { extname, isAbsolute, join, relative, resolve } from "node:path";
import { expect, test } from "@playwright/test";
import { computeSha384Sri, DEFAULT_CONFIG, mergeConfig, runBuild } from "@sorane/core";
import { splitFontToBundle } from "../../scripts/build-font-bundle.ts";

const MIME: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".xsl": "application/xslt+xml; charset=utf-8",
  ".wasm": "application/wasm",
  ".woff2": "font/woff2",
  ".svg": "image/svg+xml",
};

interface HeaderRule {
  readonly pattern: string;
  readonly entries: readonly {
    readonly remove: boolean;
    readonly name: string;
    readonly value: string;
  }[];
}

function parseCloudflareHeadersFile(raw: string): HeaderRule[] {
  const rules: HeaderRule[] = [];
  let current: {
    pattern: string;
    entries: { remove: boolean; name: string; value: string }[];
  } | null = null;
  for (const rawLine of raw.split(/\r?\n/)) {
    const trimmed = rawLine.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    if (!/^\s/.test(rawLine)) {
      current = { pattern: trimmed, entries: [] };
      rules.push(current);
      continue;
    }
    if (!current) continue;
    if (trimmed.startsWith("!")) {
      const name = trimmed.slice(1).trim();
      if (name) current.entries.push({ remove: true, name, value: "" });
      continue;
    }
    const colon = trimmed.indexOf(":");
    if (colon > 0) {
      current.entries.push({
        remove: false,
        name: trimmed.slice(0, colon).trim(),
        value: trimmed.slice(colon + 1).trim(),
      });
    }
  }
  return rules;
}

function matchesHeaderPattern(pathname: string, pattern: string): boolean {
  if (pattern === "/*") return true;
  if (pattern.endsWith("/*")) {
    const prefix = pattern.slice(0, -1);
    return pathname.startsWith(prefix);
  }
  return pathname === pattern;
}

function resolveHeadersForPath(
  pathname: string,
  rules: readonly HeaderRule[],
): Record<string, string> {
  const out = new Map<string, { name: string; value: string }>();
  for (const rule of rules) {
    if (!matchesHeaderPattern(pathname, rule.pattern)) continue;
    for (const entry of rule.entries) {
      const key = entry.name.toLowerCase();
      if (entry.remove) {
        out.delete(key);
      } else {
        out.set(key, { name: entry.name, value: entry.value });
      }
    }
  }
  const result: Record<string, string> = {};
  for (const { name, value } of out.values()) {
    result[name] = value;
  }
  return result;
}

/**
 * Create a self-contained Strict-CSP viewer fixture (`data-viewer-mode="strict-csp"`,
 * zero `'unsafe-inline'`, real SHA-384 SRI on external `.css` & `.mjs`) that verifies
 * live same-origin XSL catalog, Bunsen WOFF2 font bundle SHA-384 integrity + `FontFace`
 * loading, and sandboxed `blob:` preview rendering inside Chromium.
 */
function createStrictViewerAppFixture(dir: string) {
  mkdirSync(dir, { recursive: true });
  const css = `
body { font-family: "Bunsen Mincho", serif; margin: 0; padding: 16px; }
#status { font-size: 14px; }
#preview-frame { width: 100%; height: 220px; border: 1px solid #cbd5e1; }
`;
  const mjs = `
const htmlEl = document.documentElement;
const statusEl = document.getElementById("status");
const previewEl = document.getElementById("preview-frame");
const violations = [];
window.addEventListener("securitypolicyviolation", (e) => {
  violations.push({ directive: e.violatedDirective, blocked: e.blockedURI });
});

async function sha384Sri(bytes) {
  const digest = await crypto.subtle.digest("SHA-384", bytes);
  let bin = "";
  for (const b of new Uint8Array(digest)) bin += String.fromCharCode(b);
  return "sha384-" + btoa(bin);
}

async function fetchVerified(url, expectedSri) {
  const res = await fetch(url, { credentials: "same-origin" });
  if (!res.ok) throw new Error("fetch failed " + res.status + " for " + url);
  const bytes = new Uint8Array(await res.arrayBuffer());
  const actualSri = await sha384Sri(bytes);
  if (actualSri !== expectedSri) {
    throw new Error("SRI mismatch for " + url + ": expected " + expectedSri + ", got " + actualSri);
  }
  return bytes;
}

async function boot() {
  const catalogUrl = htmlEl.dataset.xslCatalog;
  const fontBundleUrl = htmlEl.dataset.fontBundle;
  if (!catalogUrl || !fontBundleUrl) {
    throw new Error("Missing data-xsl-catalog or data-font-bundle attributes");
  }

  // 1. Fetch and SHA-384 verify XSL / xml_view catalog entries
  const catalogRes = await fetch(catalogUrl, { credentials: "same-origin" });
  if (!catalogRes.ok) throw new Error("catalog HTTP " + catalogRes.status);
  const catalog = await catalogRes.json();
  if (catalog.version !== 1 || !Array.isArray(catalog.entries) || catalog.entries.length < 2) {
    throw new Error("invalid catalog manifest");
  }
  for (const entry of catalog.entries) {
    await fetchVerified(entry.url, entry.sha384);
  }

  // 2. Fetch, SHA-384 verify, and load WOFF2 font chunk via FontFace
  const fontRes = await fetch(fontBundleUrl, { credentials: "same-origin" });
  if (!fontRes.ok) throw new Error("font manifest HTTP " + fontRes.status);
  const fontManifest = await fontRes.json();
  if (!Array.isArray(fontManifest.chunks) || fontManifest.chunks.length < 1) {
    throw new Error("invalid font bundle manifest");
  }
  const firstChunk = fontManifest.chunks[0];
  const woff2Bytes = await fetchVerified(firstChunk.url, firstChunk.sha384);
  const face = new FontFace(fontManifest.family, woff2Bytes, {
    unicodeRange: firstChunk.unicode_range || "U+0020-007E",
  });
  await face.load();
  document.fonts.add(face);

  // 3. Render sanitized preview inside sandbox="" blob: iframe (zero unsafe-inline)
  const blob = new Blob(
    ["<!DOCTYPE html><html lang='ja'><head><meta charset='utf-8'></head><body><main><h1>Strict-CSP Verified Preview</h1><p>Catalog entries: " + catalog.entries.length + "</p></main></body></html>"],
    { type: "text/html; charset=utf-8" },
  );
  previewEl.src = URL.createObjectURL(blob);

  window.__STRICT_VIEWER_RESULT__ = {
    ok: true,
    catalogEntries: catalog.entries.map((e) => e.id),
    fontFamily: fontManifest.family,
    fontChunks: fontManifest.chunks.length,
    loadedFaceStatus: face.status,
    violations,
  };
  statusEl.textContent = "READY:" + catalog.entries.length + ":" + fontManifest.chunks.length;
}

boot().catch((err) => {
  window.__STRICT_VIEWER_RESULT__ = { ok: false, error: String(err), violations };
  statusEl.textContent = "ERROR:" + String(err);
});
`;
  const cssSri = computeSha384Sri(Buffer.from(css, "utf8"));
  const mjsSri = computeSha384Sri(Buffer.from(mjs, "utf8"));
  const indexHtml = `<!DOCTYPE html>
<html lang="ja" data-viewer-mode="strict-csp">
<head>
  <meta charset="utf-8">
  <title>Strict-CSP Public Document Viewer</title>
  <meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'self'; worker-src 'self'; connect-src 'self'; style-src 'self' blob:; font-src 'self' data:; img-src 'self' data:; frame-src 'self' blob:; object-src 'none'; base-uri 'none'; form-action 'none'">
  <link rel="stylesheet" href="./viewer.css" integrity="${cssSri}" crossorigin="anonymous">
  <script type="module" src="./viewer.mjs" integrity="${mjsSri}" crossorigin="anonymous"></script>
</head>
<body>
  <div id="status">BOOTING</div>
  <iframe id="preview-frame" sandbox="" title="Preview"></iframe>
</body>
</html>
`;
  writeFileSync(join(dir, "index.html"), indexHtml, "utf8");
  writeFileSync(join(dir, "viewer.css"), css, "utf8");
  writeFileSync(join(dir, "viewer.mjs"), mjs, "utf8");
  writeFileSync(join(dir, "worker.js"), "// worker placeholder\n", "utf8");
  writeFileSync(join(dir, "sorane_xml.js"), "// glue placeholder\n", "utf8");
  writeFileSync(
    join(dir, "sorane_xml_bg.wasm"),
    Buffer.from([0x00, 0x61, 0x73, 0x6d, 0x01, 0x00, 0x00, 0x00]),
  );
}

let workDir = "";
let server: Server | null = null;
let baseUrl = "";

test.beforeAll(async () => {
  workDir = mkdtempSync(join(tmpdir(), "sorane-e2e-strict-viewer-"));
  mkdirSync(join(workDir, "content"), { recursive: true });
  createStrictViewerAppFixture(join(workDir, "vendor/viewer-strict"));
  cpSync(join(process.cwd(), "examples/xml-catalog"), join(workDir, "catalog-src"), {
    recursive: true,
  });

  await splitFontToBundle({
    fontPath: join(process.cwd(), "tests/fixtures/fonts/NotoSansMono-Regular.ttf"),
    outDir: join(workDir, "fonts-src"),
    baseUrl: "/fonts/bunsen",
    family: "Bunsen Mincho",
    version: "0.14.0",
    chunkSize: 256,
  });

  const config = mergeConfig({
    site: {
      ...DEFAULT_CONFIG.site,
      title: "Strict Viewer E2E",
      description: "Strict Viewer E2E",
      base_url: "https://strict-e2e.example",
      lang: "ja",
    },
    build: {
      ...DEFAULT_CONFIG.build,
      content_dir: "content",
      out_dir: "dist",
      permalink: "{{slug}}.html",
      security: {
        ...DEFAULT_CONFIG.build.security,
        emit_security_headers: true,
        csp_profile: "strict",
      },
      viewer: {
        gov_xml: {
          enabled: true,
          xsl_catalog: { source_dir: "catalog-src", out_dir: "api/xsl-catalog" },
          font_bundle: { source_dir: "fonts-src", out_dir: "fonts/bunsen" },
          strict_viewer: { source_dir: "vendor/viewer-strict", mount_path: "viewer-strict" },
        },
      },
    },
  });
  writeFileSync(
    join(workDir, "content/index.md"),
    `---
type: article
title: Home
description: Home
---

# Home
`,
    "utf8",
  );
  writeFileSync(
    join(workDir, "content/xml-strict.md"),
    `---
type: article
title: 公文書ビューア (Strict-CSP)
description: Strict-CSP embedded viewer
view: gov-xml-viewer
embed_mode: strict-embed
---

Strict-CSP 埋め込みテストページ。
`,
    "utf8",
  );

  const distDir = join(workDir, "dist");
  await runBuild({ cwd: workDir, config });
  const headerRules = parseCloudflareHeadersFile(readFileSync(join(distDir, "_headers"), "utf8"));

  server = createServer((req, res) => {
    const url = new URL(req.url ?? "/", "http://127.0.0.1");
    let pathname = decodeURIComponent(url.pathname);
    if (pathname === "/favicon.ico") {
      res.writeHead(204);
      res.end();
      return;
    }
    if (pathname.endsWith("/")) pathname += "index.html";
    const filePath = resolve(distDir, pathname.replace(/^\/+/, ""));
    const rel = relative(distDir, filePath);
    if (
      rel.startsWith("..") ||
      isAbsolute(rel) ||
      !existsSync(filePath) ||
      !statSync(filePath).isFile()
    ) {
      res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
      res.end("not found");
      return;
    }
    const applied = resolveHeadersForPath(url.pathname, headerRules);
    const mime = MIME[extname(filePath).toLowerCase()] ?? "application/octet-stream";
    res.writeHead(200, { ...applied, "Content-Type": mime });
    res.end(readFileSync(filePath));
  });

  await new Promise<void>((resolveListen) => server!.listen(0, "127.0.0.1", () => resolveListen()));
  const { port } = server.address() as AddressInfo;
  baseUrl = `http://127.0.0.1:${port}`;
});

test.afterAll(async () => {
  await new Promise<void>((resolveClose) =>
    server ? server.close(() => resolveClose()) : resolveClose(),
  );
  if (workDir) rmSync(workDir, { recursive: true, force: true });
});

test("viewer-strict enforces Strict-CSP headers from _headers and verifies XSL catalog + WOFF2 font bundle SRI in Chromium", async ({
  page,
}) => {
  const { verifyViewerDeployment } = await import("@sorane/core");
  const consoleErrors: string[] = [];
  const pageErrors: string[] = [];
  page.on("console", (msg) => {
    if (msg.type() === "error") consoleErrors.push(msg.text());
  });
  page.on("pageerror", (err) => pageErrors.push(String(err)));

  const response = await page.goto(`${baseUrl}/viewer-strict/index.html`, {
    waitUntil: "networkidle",
  });
  expect(response?.status()).toBe(200);
  const csp = response?.headers()["content-security-policy"] ?? "";
  expect(csp).toContain("default-src 'none'");
  expect(csp).toContain("script-src 'self';");
  expect(csp).not.toContain("wasm-unsafe-eval");
  expect(csp).not.toContain("unsafe-inline");
  expect(csp).toContain("frame-ancestors 'self'");
  expect(response?.headers()["referrer-policy"]).toBe("no-referrer");
  expect(response?.headers()["x-frame-options"]).toBe("SAMEORIGIN");

  const workerRes = await page.request.get(`${baseUrl}/viewer-strict/worker.js`);
  expect(workerRes.status()).toBe(200);
  const workerCsp = workerRes.headers()["content-security-policy"] ?? "";
  expect(workerCsp).toContain("default-src 'none'");
  expect(workerCsp).toContain("script-src 'self' 'wasm-unsafe-eval'");
  expect(workerCsp).toContain("object-src 'none'");

  const verifyReport = await verifyViewerDeployment({
    target: baseUrl,
    fetchImpl: (input, init) => fetch(input, init),
  });
  expect(verifyReport.ok).toBe(true);
  expect(verifyReport.cspAudits.length).toBe(2);
  expect(verifyReport.cspAudits.every((c) => c.ok)).toBe(true);

  await expect(page.locator("#status")).toHaveText(/^READY:2:\d+$/);
  const result = await page.evaluate(
    () =>
      (window as unknown as { __STRICT_VIEWER_RESULT__: Record<string, unknown> })
        .__STRICT_VIEWER_RESULT__,
  );
  expect(result.ok).toBe(true);
  expect(result.loadedFaceStatus).toBe("loaded");
  expect(result.violations).toEqual([]);
  expect(consoleErrors).toEqual([]);
  expect(pageErrors).toEqual([]);
});

test("embed_mode: strict-embed hosts viewer-strict inside same-origin iframe under generated _headers", async ({
  page,
}) => {
  const consoleErrors: string[] = [];
  const pageErrors: string[] = [];
  page.on("console", (msg) => {
    if (msg.type() === "error") consoleErrors.push(msg.text());
  });
  page.on("pageerror", (err) => pageErrors.push(String(err)));

  const response = await page.goto(`${baseUrl}/xml-strict.html`, { waitUntil: "networkidle" });
  expect(response?.status()).toBe(200);

  const iframe = page.locator("iframe.gxv-strict-embed-frame");
  await expect(iframe).toHaveAttribute("src", "./viewer-strict/index.html");

  const frame = page.frameLocator("iframe.gxv-strict-embed-frame");
  await expect(frame.locator("#status")).toHaveText(/^READY:2:\d+$/);
  expect(consoleErrors).toEqual([]);
  expect(pageErrors).toEqual([]);
});
