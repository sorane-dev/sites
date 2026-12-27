import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import {
  applyStrictViewerDataAttributes,
  buildSecurityHeadersFile,
  buildStrictCspViewerContentSecurityPolicy,
  computeSha384Sri,
  DEFAULT_CONFIG,
  emitFontBundle,
  emitStrictViewerBundle,
  emitXslCatalog,
  extractStrictViewerEmbedOrigin,
  GOV_XML_FENCE_LANGUAGES,
  isStrictCspViewerHtmlHead,
  mergeConfig,
  runBuild,
} from "@sorane/core";

const SAMPLE_STRICT_INDEX = `<!DOCTYPE html>
<html lang="ja" data-viewer-mode="strict-csp">
<head>
  <meta charset="utf-8">
  <meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'self' 'wasm-unsafe-eval'; worker-src 'self'; connect-src 'self'; style-src 'self' blob:; font-src 'self' data:; img-src 'self' data:; frame-src 'self' blob:; object-src 'none'; base-uri 'none'; form-action 'none'">
  <link rel="stylesheet" href="./viewer.css" integrity="sha384-test" crossorigin="anonymous">
  <script type="module" src="./viewer.mjs" integrity="sha384-test" crossorigin="anonymous"></script>
</head>
<body></body>
</html>
`;

function createMockStrictViewerDir(dir: string) {
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, "index.html"), SAMPLE_STRICT_INDEX, "utf8");
  writeFileSync(join(dir, "viewer.css"), "body { margin: 0; }\n", "utf8");
  writeFileSync(join(dir, "viewer.mjs"), "export {};\n", "utf8");
  writeFileSync(join(dir, "worker.js"), "// worker\n", "utf8");
  writeFileSync(join(dir, "sorane_xml.js"), "// glue\n", "utf8");
  writeFileSync(join(dir, "sorane_xml_bg.wasm"), Buffer.from([0x00, 0x61, 0x73, 0x6d, 0x01, 0x00, 0x00, 0x00]));
  writeFileSync(join(dir, "public-trust.json"), "{}\n", "utf8");
}

test("GOV_XML_FENCE_LANGUAGES includes all 93 sorane-xml v0.15.1 fence languages", () => {
  assert.equal(GOV_XML_FENCE_LANGUAGES.length, 93);
  for (const lang of [
    "crs-xml",
    "cbcr-xml",
    "oecd-tax-xml",
    "cii-xml",
    "xrechnung-cii",
    "facturx-xml",
    "eforms-xml",
    "ted-eforms",
    "e2b-r3",
    "icsr-xml",
    "pmda-icsr",
    "akn-xml",
    "akoma-ntoso",
    "legaldocml",
    "eegs-xml",
    "ontai-xml",
    "ghg-xml",
    "dcndl",
    "dcndl-xml",
    "ndl-rdf",
  ]) {
    assert.ok(GOV_XML_FENCE_LANGUAGES.includes(lang), `missing fence language: ${lang}`);
  }
});

test("Strict-CSP viewer head detection and _headers generation enforce zero unsafe-inline", () => {
  assert.equal(isStrictCspViewerHtmlHead(SAMPLE_STRICT_INDEX), true);
  assert.equal(
    isStrictCspViewerHtmlHead(SAMPLE_STRICT_INDEX.replace("script-src 'self'", "script-src 'self' 'unsafe-inline'")),
    false,
  );
  assert.equal(
    isStrictCspViewerHtmlHead(SAMPLE_STRICT_INDEX.replace('data-viewer-mode="strict-csp"', "")),
    false,
  );

  const defaultCsp = buildStrictCspViewerContentSecurityPolicy();
  assert.ok(!defaultCsp.includes("unsafe-inline"));
  assert.ok(defaultCsp.includes("script-src 'self' 'wasm-unsafe-eval'"));
  assert.ok(defaultCsp.includes("worker-src 'self'"));
  assert.ok(defaultCsp.includes("font-src 'self' data:"));
  assert.ok(defaultCsp.includes("frame-ancestors 'none'"));

  const embedCsp = buildStrictCspViewerContentSecurityPolicy("https://portal.example.go.jp/path");
  assert.ok(embedCsp.includes("frame-ancestors https://portal.example.go.jp"));
  assert.ok(!embedCsp.includes("/path"));

  const headers = buildSecurityHeadersFile(undefined, {
    strictViewerPaths: [{ path: "/viewer-strict/index.html", embedParentOrigin: "https://portal.example.go.jp" }],
  });
  for (const loc of ["/viewer-strict/index.html", "/viewer-strict/", "/viewer-strict"]) {
    assert.ok(headers.includes(`${loc}\n`), `missing header block for ${loc}`);
  }
  assert.ok(headers.includes("frame-ancestors https://portal.example.go.jp"));
  assert.ok(headers.includes("  ! X-Frame-Options"));
  assert.ok(headers.includes("  Referrer-Policy: no-referrer"));
  assert.ok(headers.includes("  Cache-Control: no-transform"));
});

test("emitXslCatalog, emitFontBundle, and emitStrictViewerBundle build verified static outputs", () => {
  const work = mkdtempSync(join(tmpdir(), "sorane-strict-viewer-"));
  try {
    const projectDir = join(work, "site");
    const outDir = join(projectDir, "dist");
    mkdirSync(outDir, { recursive: true });

    // 1. XSL / xml_view catalog
    const catalogSrc = join(projectDir, "catalog-src");
    mkdirSync(catalogSrc, { recursive: true });
    const sampleXsl = Buffer.from('<xsl:stylesheet version="1.0" xmlns:xsl="http://www.w3.org/1999/XSL/Transform"/>', "utf8");
    writeFileSync(join(catalogSrc, "notice.xsl"), sampleXsl);
    writeFileSync(
      join(catalogSrc, "notice.meta.json"),
      JSON.stringify({ id: "jp-notice-01", label: "通知書様式", form_id: "JP_NOTICE_01", root_tag: "Notice" }),
      "utf8",
    );
    const sampleView = Buffer.from(
      JSON.stringify({ schema: "sorane-xml-view/v2", id: "custom-cert", title: "独自証明書", root: { name: "Certificate" } }),
      "utf8",
    );
    writeFileSync(join(catalogSrc, "custom-cert.json"), sampleView);

    const catRes = emitXslCatalog({ projectDir, outDir, config: { source_dir: "catalog-src" } });
    assert.equal(catRes.entryCount, 2);
    assert.equal(catRes.manifestWebPath, "/api/xsl-catalog/manifest.json");
    const catManifest = JSON.parse(readFileSync(join(outDir, "api/xsl-catalog/manifest.json"), "utf8"));
    assert.equal(catManifest.version, 1);
    assert.equal(catManifest.entries.length, 2);
    const xslEntry = catManifest.entries.find((e: { id: string }) => e.id === "jp-notice-01");
    assert.equal(xslEntry.sha384, computeSha384Sri(sampleXsl));
    assert.equal(xslEntry.url, "/api/xsl-catalog/notice.xsl");
    const viewEntry = catManifest.entries.find((e: { id: string }) => e.id === "custom-cert");
    assert.equal(viewEntry.sha384, computeSha384Sri(sampleView));
    assert.equal(viewEntry.kind, "xml_view");

    // 2. Bunsen Mincho static WOFF2 font bundle
    const fontSrc = join(projectDir, "fonts-src");
    mkdirSync(fontSrc, { recursive: true });
    const fakeWoff2 = Buffer.from("wOF2-mock-bunsen-mincho-chunk-00", "utf8");
    writeFileSync(join(fontSrc, "bunsen-00.woff2"), fakeWoff2);
    writeFileSync(
      join(fontSrc, "bunsen-manifest.json"),
      JSON.stringify({
        family: "Bunsen Mincho",
        version: "1.0",
        chunks: [{ id: "kana-ascii", file: "bunsen-00.woff2", unicode_range: "U+0020-007E", bases: ["8fba"] }],
      }),
      "utf8",
    );
    const fontRes = emitFontBundle({ projectDir, outDir, config: { source_dir: "fonts-src" } });
    assert.equal(fontRes.chunkCount, 1);
    assert.equal(fontRes.manifestWebPath, "/fonts/bunsen/bunsen-manifest.json");
    const outFontManifest = JSON.parse(readFileSync(join(outDir, "fonts/bunsen/bunsen-manifest.json"), "utf8"));
    assert.equal(outFontManifest.chunks[0].sha384, computeSha384Sri(fakeWoff2));
    assert.equal(outFontManifest.chunks[0].url, "/fonts/bunsen/bunsen-00.woff2");
    assert.deepEqual(outFontManifest.chunks[0].bases, ["8FBA"]);

    // Tampered SHA-384 must fail closed
    writeFileSync(
      join(fontSrc, "bunsen-manifest.json"),
      JSON.stringify({
        family: "Bunsen Mincho",
        version: "1.0",
        chunks: [{ id: "kana-ascii", file: "bunsen-00.woff2", sha384: "sha384-INVALID" }],
      }),
      "utf8",
    );
    assert.throws(() => emitFontBundle({ projectDir, outDir, config: { source_dir: "fonts-src" } }), /SHA-384 mismatch/);

    // 3. Strict-CSP viewer bundle + automatic wiring
    const strictSrc = join(projectDir, "strict-src");
    createMockStrictViewerDir(strictSrc);
    const strictRes = emitStrictViewerBundle({
      projectDir,
      outDir,
      config: {
        source_dir: "strict-src",
        revocation_proxy: "/api/revocation",
        tsa_proxy: "/api/tsa",
        embed_parent_origin: "https://portal.example.go.jp",
      },
      autoFontBundlePath: fontRes.manifestWebPath,
      autoXslCatalogPath: catRes.manifestWebPath,
    });
    assert.equal(strictRes.indexWebPath, "/viewer-strict/index.html");
    const outIndex = readFileSync(join(outDir, "viewer-strict/index.html"), "utf8");
    assert.ok(outIndex.includes('data-revocation-proxy="/api/revocation"'));
    assert.ok(outIndex.includes('data-tsa-proxy="/api/tsa"'));
    assert.ok(outIndex.includes('data-font-bundle="/fonts/bunsen/bunsen-manifest.json"'));
    assert.ok(outIndex.includes('data-xsl-catalog="/api/xsl-catalog/manifest.json"'));
    assert.ok(outIndex.includes('data-embed-parent-origin="https://portal.example.go.jp"'));
    assert.equal(extractStrictViewerEmbedOrigin(outIndex), "https://portal.example.go.jp");
    assert.ok(!outIndex.includes("unsafe-inline"));

    // Cross-origin proxy endpoint must be rejected
    assert.throws(
      () =>
        emitStrictViewerBundle({
          projectDir,
          outDir,
          config: { source_dir: "strict-src", revocation_proxy: "https://evil.example/api" },
        }),
      /same-origin root-relative path/,
    );
  } finally {
    rmSync(work, { recursive: true, force: true });
  }
});

test("buildSite integrates strict_viewer, xsl_catalog, font_bundle, and _headers end-to-end", async () => {
  const work = mkdtempSync(join(tmpdir(), "sorane-strict-site-"));
  try {
    mkdirSync(join(work, "content"), { recursive: true });
    writeFileSync(
      join(work, "content/index.md"),
      "---\ntype: article\ntitle: Home\ndescription: Test site\n---\n\nHello\n",
      "utf8",
    );
    createMockStrictViewerDir(join(work, "vendor/viewer-strict"));
    mkdirSync(join(work, "vendor/xsl-catalog"), { recursive: true });
    writeFileSync(
      join(work, "vendor/xsl-catalog/demo-view.json"),
      JSON.stringify({ schema: "sorane-xml-view/v2", id: "demo-view", title: "Demo View", root: { name: "Demo" } }),
      "utf8",
    );
    mkdirSync(join(work, "vendor/bunsen"), { recursive: true });
    writeFileSync(join(work, "vendor/bunsen/bunsen-00.woff2"), Buffer.from("wOF2-demo", "utf8"));
    writeFileSync(
      join(work, "vendor/bunsen/bunsen-manifest.json"),
      JSON.stringify({ family: "Bunsen Mincho", version: "1.0", chunks: [{ id: "c0", file: "bunsen-00.woff2", unicode_range: "U+0020-007E" }] }),
      "utf8",
    );

    const config = mergeConfig({
      site: { ...DEFAULT_CONFIG.site, title: "Strict Demo", description: "Demo", base_url: "https://example.jp", lang: "ja" },
      build: {
        ...DEFAULT_CONFIG.build,
        content_dir: "content",
        out_dir: "dist",
        permalink: "{{slug}}.html",
        security: { ...DEFAULT_CONFIG.build.security, emit_security_headers: true, csp_profile: "strict" },
        viewer: {
          gov_xml: {
            xsl_catalog: { source_dir: "vendor/xsl-catalog" },
            font_bundle: { source_dir: "vendor/bunsen" },
            strict_viewer: {
              source_dir: "vendor/viewer-strict",
              mount_path: "viewer-strict",
              revocation_proxy: "/api/revocation",
            },
          },
        },
      },
    });
    await runBuild({ cwd: work, config });

    const headers = readFileSync(join(work, "dist/_headers"), "utf8");
    assert.ok(headers.includes("/viewer-strict/index.html\n"));
    assert.ok(headers.includes("/viewer-strict/\n"));
    assert.ok(headers.includes("/viewer-strict\n"));
    assert.ok(headers.includes("script-src 'self' 'wasm-unsafe-eval'"));
    assert.ok(!headers.includes("unsafe-inline"));

    const indexHtml = readFileSync(join(work, "dist/viewer-strict/index.html"), "utf8");
    assert.ok(indexHtml.includes('data-xsl-catalog="/api/xsl-catalog/manifest.json"'));
    assert.ok(indexHtml.includes('data-font-bundle="/fonts/bunsen/bunsen-manifest.json"'));
    assert.ok(indexHtml.includes('data-revocation-proxy="/api/revocation"'));

    const updated = applyStrictViewerDataAttributes(indexHtml, { "data-revocation-proxy": "/api/rev2" });
    assert.ok(updated.includes('data-revocation-proxy="/api/rev2"'));
    assert.ok(!updated.includes('data-revocation-proxy="/api/revocation"'));
  } finally {
    rmSync(work, { recursive: true, force: true });
  }
});

test("buildFontBundleManifest builds deterministic SHA-384 bunsen-manifest.json and validateGovXmlViewerConfig checks strict_viewer", async () => {
  const { buildFontBundleManifest } = await import("../scripts/build-font-bundle.ts");
  const { validateGovXmlViewerConfig } = await import("@sorane/core");
  const work = mkdtempSync(join(tmpdir(), "sorane-font-manifest-"));
  try {
    const chunkBytes = Buffer.from("wOF2-bunsen-mincho-kana", "utf8");
    writeFileSync(join(work, "bunsen-00.woff2"), chunkBytes);
    writeFileSync(
      join(work, "bunsen-00.meta.json"),
      JSON.stringify({ id: "kana-ascii", unicode_range: "U+0020-007E, U+3000-30FF", bases: ["8fba"] }),
      "utf8",
    );
    const manifest = buildFontBundleManifest({ dir: work, baseUrl: "/fonts/bunsen" });
    assert.equal(manifest.family, "Bunsen Mincho");
    assert.equal(manifest.chunks.length, 1);
    assert.equal(manifest.chunks[0]?.id, "kana-ascii");
    assert.equal(manifest.chunks[0]?.url, "/fonts/bunsen/bunsen-00.woff2");
    assert.equal(manifest.chunks[0]?.sha384, computeSha384Sri(chunkBytes));
    assert.deepEqual(manifest.chunks[0]?.bases, ["8FBA"]);

    const badConfig = mergeConfig({
      site: { ...DEFAULT_CONFIG.site, title: "Bad", description: "Bad", base_url: "https://example.jp", lang: "ja" },
      build: {
        ...DEFAULT_CONFIG.build,
        viewer: {
          gov_xml: {
            strict_viewer: {
              source_dir: "missing-strict-dir",
              revocation_proxy: "https://evil.example/api",
            },
          },
        },
      },
    });
    const findings = validateGovXmlViewerConfig({ cwd: work, config: badConfig });
    assert.ok(findings.some((f) => f.severity === "error" && f.category === "gov_xml"));
  } finally {
    rmSync(work, { recursive: true, force: true });
  }
});
