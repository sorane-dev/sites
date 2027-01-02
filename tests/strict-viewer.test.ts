import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import {
  applyStrictViewerDataAttributes,
  buildSecurityHeadersFile,
  buildStrictCspViewerContentSecurityPolicy,
  buildStrictCspViewerWorkerContentSecurityPolicy,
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
  signViewerManifest,
  verifyViewerDeployment,
} from "@sorane/core";

const SAMPLE_STRICT_INDEX = `<!DOCTYPE html>
<html lang="ja" data-viewer-mode="strict-csp">
<head>
  <meta charset="utf-8">
  <meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'self'; worker-src 'self'; connect-src 'self'; style-src 'self' blob:; font-src 'self' data:; img-src 'self' data:; frame-src 'self' blob:; object-src 'none'; base-uri 'none'; form-action 'none'">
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
  writeFileSync(
    join(dir, "sorane_xml_bg.wasm"),
    Buffer.from([0x00, 0x61, 0x73, 0x6d, 0x01, 0x00, 0x00, 0x00]),
  );
  writeFileSync(join(dir, "public-trust.json"), "{}\n", "utf8");
}

test("GOV_XML_FENCE_LANGUAGES includes all 122 sorane-xml fence languages", () => {
  assert.equal(GOV_XML_FENCE_LANGUAGES.length, 122);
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
    "nta-houjin",
    "nta-invoice-api",
    "geps-xml",
    "jacic-bid",
    "myna-record",
    "icba-xml",
    "diet-xml",
    "jpcoar-xml",
    "ead-xml",
    "ectd-xml",
    "naccs-xml",
    "ephyto-xml",
    "prtr-xml",
    "jwnet-xml",
    "radiation-xml",
    "bridge-inspection",
    "waterml-xml",
    "iwxxm-xml",
    "kakenhi-xml",
    "kaigo-life",
    "election-xml",
  ]) {
    assert.ok(GOV_XML_FENCE_LANGUAGES.includes(lang), `missing fence language: ${lang}`);
  }
});

test("Strict-CSP viewer head detection and _headers generation isolate wasm-unsafe-eval to worker.js", () => {
  assert.equal(isStrictCspViewerHtmlHead(SAMPLE_STRICT_INDEX), true);
  assert.equal(
    isStrictCspViewerHtmlHead(
      SAMPLE_STRICT_INDEX.replace("script-src 'self'", "script-src 'self' 'wasm-unsafe-eval'"),
    ),
    true,
  );
  assert.equal(
    isStrictCspViewerHtmlHead(
      SAMPLE_STRICT_INDEX.replace("script-src 'self'", "script-src 'self' 'unsafe-inline'"),
    ),
    false,
  );
  assert.equal(
    isStrictCspViewerHtmlHead(SAMPLE_STRICT_INDEX.replace('data-viewer-mode="strict-csp"', "")),
    false,
  );

  const defaultCsp = buildStrictCspViewerContentSecurityPolicy();
  assert.ok(!defaultCsp.includes("unsafe-inline"));
  assert.ok(!defaultCsp.includes("wasm-unsafe-eval"));
  assert.ok(defaultCsp.includes("script-src 'self';"));
  assert.ok(defaultCsp.includes("worker-src 'self'"));
  assert.ok(defaultCsp.includes("font-src 'self' data:"));
  assert.ok(defaultCsp.includes("frame-ancestors 'none'"));

  const workerCsp = buildStrictCspViewerWorkerContentSecurityPolicy();
  assert.ok(!workerCsp.includes("unsafe-inline"));
  assert.ok(workerCsp.includes("default-src 'none'"));
  assert.ok(workerCsp.includes("script-src 'self' 'wasm-unsafe-eval'"));
  assert.ok(workerCsp.includes("object-src 'none'"));

  const embedCsp = buildStrictCspViewerContentSecurityPolicy("https://portal.example.go.jp/path");
  assert.ok(embedCsp.includes("frame-ancestors https://portal.example.go.jp"));
  assert.ok(!embedCsp.includes("/path"));

  const headers = buildSecurityHeadersFile(undefined, {
    strictViewerPaths: [
      { path: "/viewer-strict/index.html", embedParentOrigin: "https://portal.example.go.jp" },
    ],
  });
  for (const loc of [
    "/viewer-strict/index.html",
    "/viewer-strict/",
    "/viewer-strict",
    "/viewer-strict/worker.js",
  ]) {
    assert.ok(headers.includes(`${loc}\n`), `missing header block for ${loc}`);
  }
  assert.ok(headers.includes("frame-ancestors https://portal.example.go.jp"));
  assert.ok(headers.includes("  ! X-Frame-Options"));
  assert.ok(headers.includes("  Referrer-Policy: no-referrer"));
  assert.ok(headers.includes("  Cache-Control: no-transform"));
  assert.ok(
    headers.includes(
      `/viewer-strict/worker.js\n  ! Content-Security-Policy\n  Content-Security-Policy: ${workerCsp}`,
    ),
  );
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
    const sampleXsl = Buffer.from(
      '<xsl:stylesheet version="1.0" xmlns:xsl="http://www.w3.org/1999/XSL/Transform"/>',
      "utf8",
    );
    writeFileSync(join(catalogSrc, "notice.xsl"), sampleXsl);
    writeFileSync(
      join(catalogSrc, "notice.meta.json"),
      JSON.stringify({
        id: "jp-notice-01",
        label: "通知書様式",
        form_id: "JP_NOTICE_01",
        root_tag: "Notice",
      }),
      "utf8",
    );
    const sampleView = Buffer.from(
      JSON.stringify({
        schema: "sorane-xml-view/v2",
        id: "custom-cert",
        title: "独自証明書",
        root: { name: "Certificate" },
      }),
      "utf8",
    );
    writeFileSync(join(catalogSrc, "custom-cert.json"), sampleView);

    const catRes = emitXslCatalog({ projectDir, outDir, config: { source_dir: "catalog-src" } });
    assert.equal(catRes.entryCount, 2);
    assert.equal(catRes.manifestWebPath, "/api/xsl-catalog/manifest.json");
    const catManifest = JSON.parse(
      readFileSync(join(outDir, "api/xsl-catalog/manifest.json"), "utf8"),
    );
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
        chunks: [
          {
            id: "kana-ascii",
            file: "bunsen-00.woff2",
            unicode_range: "U+0020-007E",
            bases: ["8fba"],
          },
        ],
      }),
      "utf8",
    );
    const fontRes = emitFontBundle({ projectDir, outDir, config: { source_dir: "fonts-src" } });
    assert.equal(fontRes.chunkCount, 1);
    assert.equal(fontRes.manifestWebPath, "/fonts/bunsen/bunsen-manifest.json");
    const outFontManifest = JSON.parse(
      readFileSync(join(outDir, "fonts/bunsen/bunsen-manifest.json"), "utf8"),
    );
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
    assert.throws(
      () => emitFontBundle({ projectDir, outDir, config: { source_dir: "fonts-src" } }),
      /SHA-384 mismatch/,
    );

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
      JSON.stringify({
        schema: "sorane-xml-view/v2",
        id: "demo-view",
        title: "Demo View",
        root: { name: "Demo" },
      }),
      "utf8",
    );
    mkdirSync(join(work, "vendor/bunsen"), { recursive: true });
    writeFileSync(join(work, "vendor/bunsen/bunsen-00.woff2"), Buffer.from("wOF2-demo", "utf8"));
    writeFileSync(
      join(work, "vendor/bunsen/bunsen-manifest.json"),
      JSON.stringify({
        family: "Bunsen Mincho",
        version: "1.0",
        chunks: [{ id: "c0", file: "bunsen-00.woff2", unicode_range: "U+0020-007E" }],
      }),
      "utf8",
    );

    const config = mergeConfig({
      site: {
        ...DEFAULT_CONFIG.site,
        title: "Strict Demo",
        description: "Demo",
        base_url: "https://example.jp",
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
    assert.ok(headers.includes("/viewer-strict/worker.js\n"));
    assert.ok(headers.includes("script-src 'self'; worker-src 'self'"));
    assert.ok(headers.includes("script-src 'self' 'wasm-unsafe-eval'"));
    assert.ok(!headers.includes("unsafe-inline"));

    const indexHtml = readFileSync(join(work, "dist/viewer-strict/index.html"), "utf8");
    assert.ok(indexHtml.includes('data-xsl-catalog="/api/xsl-catalog/manifest.json"'));
    assert.ok(indexHtml.includes('data-font-bundle="/fonts/bunsen/bunsen-manifest.json"'));
    assert.ok(indexHtml.includes('data-revocation-proxy="/api/revocation"'));

    const updated = applyStrictViewerDataAttributes(indexHtml, {
      "data-revocation-proxy": "/api/rev2",
    });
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
      JSON.stringify({
        id: "kana-ascii",
        unicode_range: "U+0020-007E, U+3000-30FF",
        bases: ["8fba"],
      }),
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
      site: {
        ...DEFAULT_CONFIG.site,
        title: "Bad",
        description: "Bad",
        base_url: "https://example.jp",
        lang: "ja",
      },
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

test("splitFontToBundle splits a real TTF font via @sorane/font Wasm and co-locates cmap format 14 IVS sequences", async () => {
  const { parseOpenTypeCmap, planFontChunks, splitFontToBundle } = await import(
    "../scripts/build-font-bundle.ts"
  );
  const work = mkdtempSync(join(tmpdir(), "sorane-split-font-"));
  try {
    // 1. Real TTF -> WOFF2 chunk bundle via bundled @sorane/font Wasm subsetter -> emitFontBundle verification
    const fixtureFont = join(process.cwd(), "tests/fixtures/fonts/NotoSansMono-Regular.ttf");
    const splitDir = join(work, "bunsen-out");
    const manifest = await splitFontToBundle({
      fontPath: fixtureFont,
      outDir: splitDir,
      baseUrl: "/fonts/bunsen",
      family: "Bunsen Mincho",
      version: "0.14.0",
      chunkSize: 128,
    });
    assert.equal(manifest.family, "Bunsen Mincho");
    assert.ok(manifest.chunks.length >= 1);
    for (const chunk of manifest.chunks) {
      assert.match(chunk.sha384, /^sha384-[A-Za-z0-9+/=]+$/);
      const woff2Bytes = readFileSync(join(splitDir, chunk.url.split("/").pop()!));
      assert.equal(woff2Bytes.subarray(0, 4).toString("ascii"), "wOF2");
    }

    // Verify emitFontBundle accepts the split output with zero tampering errors
    const distDir = join(work, "dist");
    const emitted = emitFontBundle({
      projectDir: work,
      outDir: distDir,
      config: { source_dir: "bunsen-out", out_dir: "fonts/bunsen" },
    });
    assert.equal(emitted.chunkCount, manifest.chunks.length);

    // 2. Synthetic OpenType cmap format 14 IVS co-location test (U+8FBA + U+E0101, U+9AD9 + U+E0100)
    // Build minimal SFNT with a single `cmap` table containing format 14 non-default UVS entries.
    const fmt14 = Buffer.alloc(10 + 11 * 2 + (4 + 5) * 2);
    fmt14.writeUInt16BE(14, 0); // format 14
    fmt14.writeUInt32BE(fmt14.length, 2); // length
    fmt14.writeUInt32BE(2, 6); // numVarSelectorRecords
    // Record 0: selector U+E0100 -> nonDefault offset 32 (base U+9AD9)
    fmt14.writeUInt8(0x0e, 10);
    fmt14.writeUInt16BE(0x0100, 11);
    fmt14.writeUInt32BE(0, 13);
    fmt14.writeUInt32BE(32, 17);
    // Record 1: selector U+E0101 -> nonDefault offset 41 (base U+8FBA)
    fmt14.writeUInt8(0x0e, 21);
    fmt14.writeUInt16BE(0x0101, 22);
    fmt14.writeUInt32BE(0, 24);
    fmt14.writeUInt32BE(41, 28);
    // NonDefault table 0 at 32: 1 mapping (U+9AD9 -> glyph 10)
    fmt14.writeUInt32BE(1, 32);
    fmt14.writeUInt8(0x00, 36);
    fmt14.writeUInt16BE(0x9ad9, 37);
    fmt14.writeUInt16BE(10, 39);
    // NonDefault table 1 at 41: 1 mapping (U+8FBA -> glyph 11)
    fmt14.writeUInt32BE(1, 41);
    fmt14.writeUInt8(0x00, 45);
    fmt14.writeUInt16BE(0x8fba, 46);
    fmt14.writeUInt16BE(11, 48);

    const cmapHeader = Buffer.alloc(12);
    cmapHeader.writeUInt16BE(0, 0); // version
    cmapHeader.writeUInt16BE(1, 2); // numTables
    cmapHeader.writeUInt16BE(0, 4); // platformID = Unicode
    cmapHeader.writeUInt16BE(5, 6); // encodingID = Unicode Variation Sequences
    cmapHeader.writeUInt32BE(12, 8); // subtable offset
    const cmapTable = Buffer.concat([cmapHeader, fmt14]);

    const sfntHeader = Buffer.alloc(12 + 16);
    sfntHeader.writeUInt32BE(0x00010000, 0);
    sfntHeader.writeUInt16BE(1, 4); // numTables
    sfntHeader.write("cmap", 12, "ascii");
    sfntHeader.writeUInt32BE(28, 20); // offset
    sfntHeader.writeUInt32BE(cmapTable.length, 24); // length
    const syntheticFont = new Uint8Array(Buffer.concat([sfntHeader, cmapTable]));

    const parsed = parseOpenTypeCmap(syntheticFont);
    assert.deepEqual(parsed.codepoints, [0x8fba, 0x9ad9]);
    assert.deepEqual(parsed.ivsByBase.get(0x8fba), [0xe0101]);
    assert.deepEqual(parsed.ivsByBase.get(0x9ad9), [0xe0100]);

    const { getJisX0208KanjiSets } = await import("../scripts/build-font-bundle.ts");
    const jis = getJisX0208KanjiSets();
    assert.equal(jis.level1.size, 2965);
    assert.equal(jis.level2.size, 3390);
    assert.ok(jis.level1.has(0x8fba), "辺 (U+8FBA) must be in JIS X 0208 Level 1");
    assert.ok(
      !jis.level1.has(0x9ad9) && !jis.level2.has(0x9ad9),
      "髙 (U+9AD9) must fall into ext tier",
    );

    // Default jis-tiered strategy separates JIS Level 1 (辺) from ext (髙) while keeping IVS co-located
    const tieredPlans = planFontChunks(parsed, { chunkSize: 16 });
    assert.equal(tieredPlans.length, 2);
    assert.equal(tieredPlans[0]?.id, "jis1");
    assert.deepEqual(tieredPlans[0]?.ivsBases, ["8FBA"]);
    assert.ok(tieredPlans[0]?.subsetText.includes(String.fromCodePoint(0x8fba, 0xe0101)));
    assert.equal(tieredPlans[1]?.id, "ext-01");
    assert.deepEqual(tieredPlans[1]?.ivsBases, ["9AD9"]);
    assert.ok(tieredPlans[1]?.subsetText.includes(String.fromCodePoint(0x9ad9, 0xe0100)));

    // Sequential strategy keeps both in a single slice
    const seqPlans = planFontChunks(parsed, { chunkSize: 16, strategy: "sequential" });
    assert.equal(seqPlans.length, 1);
    assert.deepEqual(seqPlans[0]?.ivsBases, ["8FBA", "9AD9"]);
    assert.ok(seqPlans[0]?.subsetText.includes(String.fromCodePoint(0x8fba, 0xe0101)));
    assert.ok(seqPlans[0]?.subsetText.includes(String.fromCodePoint(0x9ad9, 0xe0100)));

    // 3. Reference examples/xml-catalog emits valid SHA-384 SRI manifest
    const catOut = join(work, "catalog-dist");
    const catRes = emitXslCatalog({
      projectDir: process.cwd(),
      outDir: catOut,
      config: { source_dir: "examples/xml-catalog", out_dir: "api/xsl-catalog" },
    });
    assert.equal(catRes.entryCount, 2);
  } finally {
    rmSync(work, { recursive: true, force: true });
  }
});

test("embed_mode: strict-embed embeds strict_viewer via same-origin iframe and emits frame-ancestors 'self'", async () => {
  const work = mkdtempSync(join(tmpdir(), "sorane-strict-embed-"));
  try {
    mkdirSync(join(work, "content"), { recursive: true });
    createMockStrictViewerDir(join(work, "vendor/viewer-strict"));
    const config = mergeConfig({
      site: {
        ...DEFAULT_CONFIG.site,
        title: "Strict Embed Test",
        description: "Test",
        base_url: "https://strict-embed.example",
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
            emit_schemas: true,
            strict_viewer: {
              source_dir: "vendor/viewer-strict",
              mount_path: "viewer-strict",
            },
          },
        },
      },
    });
    writeFileSync(
      join(work, "content/index.md"),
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
      join(work, "content/xml-strict.md"),
      `---
type: article
title: 公文書ビューア (Strict-CSP)
description: Strict-CSP embedded viewer
view: gov-xml-viewer
embed_mode: strict-embed
---

# Strict-CSP 埋め込み
`,
      "utf8",
    );

    await runBuild({ cwd: work, config });
    const pageHtml = readFileSync(join(work, "dist/xml-strict.html"), "utf8");
    assert.ok(pageHtml.includes('data-sorane-strict-embed="true"'));
    assert.ok(pageHtml.includes('src="./viewer-strict/index.html"'));
    assert.ok(!pageHtml.includes('data-sorane-gov-xml-viewer="true"'));

    const schemaIndex = JSON.parse(readFileSync(join(work, "dist/schemas/index.json"), "utf8")) as {
      schemas: { id: string; file: string; sha384: string }[];
    };
    assert.equal(schemaIndex.schemas.length, 9);
    assert.ok(
      schemaIndex.schemas.some(
        (s) => s.id === "https://sorane.dev/schemas/gov-document.schema.json",
      ),
    );
    assert.ok(
      schemaIndex.schemas.some(
        (s) => s.id === "https://sorane.dev/schemas/render-envelope.schema.json",
      ),
    );
    const govDocSchema = JSON.parse(
      readFileSync(join(work, "dist/schemas/gov-document.schema.json"), "utf8"),
    ) as {
      $schema: string;
      $id: string;
    };
    assert.equal(govDocSchema.$schema, "https://json-schema.org/draft/2020-12/schema");
    assert.equal(govDocSchema.$id, "https://sorane.dev/schemas/gov-document.schema.json");
    const renderEnvSchema = JSON.parse(
      readFileSync(join(work, "dist/schemas/render-envelope.schema.json"), "utf8"),
    ) as {
      $schema: string;
      $id: string;
    };
    assert.equal(renderEnvSchema.$schema, "https://json-schema.org/draft/2020-12/schema");
    assert.equal(renderEnvSchema.$id, "https://sorane.dev/schemas/render-envelope.schema.json");

    const headers = readFileSync(join(work, "dist/_headers"), "utf8");
    assert.ok(headers.includes("/viewer-strict/index.html\n"));
    assert.ok(headers.includes("frame-ancestors 'self'"));
    assert.ok(headers.includes("  X-Frame-Options: SAMEORIGIN"));
    assert.ok(headers.includes("/schemas/*\n"));
    assert.ok(headers.includes("  Content-Type: application/schema+json; charset=utf-8"));
    assert.ok(headers.includes("  Access-Control-Allow-Origin: *"));
  } finally {
    rmSync(work, { recursive: true, force: true });
  }
});

test("strict_viewer verifies upstream manifest.json and SHA256SUMS.txt, fails closed on tamper, and emits site-viewer-manifest.json", async () => {
  const work = mkdtempSync(join(tmpdir(), "sorane-strict-integrity-"));
  try {
    const { computeSha256Hex, validateGovXmlViewerConfig } = await import("@sorane/core");
    const strictSrc = join(work, "vendor/viewer-strict");
    createMockStrictViewerDir(strictSrc);

    const names = [
      "index.html",
      "viewer.css",
      "viewer.mjs",
      "worker.js",
      "sorane_xml.js",
      "sorane_xml_bg.wasm",
      "public-trust.json",
    ];
    const manifestFiles: Record<string, { bytes: number; sha256: string; integrity: string }> = {};
    const sumLines: string[] = [];
    for (const name of names) {
      const bytes = readFileSync(join(strictSrc, name));
      const sha256 = computeSha256Hex(bytes);
      manifestFiles[name] = {
        bytes: bytes.byteLength,
        sha256,
        integrity: computeSha384Sri(bytes),
      };
      sumLines.push(`${sha256}  ${name}`);
    }
    const manifestText = `${JSON.stringify({ mode: "strict-csp", files: manifestFiles }, null, 2)}\n`;
    writeFileSync(join(strictSrc, "manifest.json"), manifestText, "utf8");
    const manifestBytes = Buffer.from(manifestText, "utf8");
    sumLines.push(`${computeSha256Hex(manifestBytes)}  manifest.json`);
    const sumsText = `${sumLines.join("\n")}\n`;
    writeFileSync(join(strictSrc, "SHA256SUMS.txt"), sumsText, "utf8");

    const pinnedManifestSri = computeSha384Sri(manifestBytes);
    const pinnedSumsSha256 = computeSha256Hex(Buffer.from(sumsText, "utf8"));

    // 1. Valid bundle + pins pass validate and emit site-viewer-manifest.json.
    const validCfg = mergeConfig({
      build: {
        ...DEFAULT_CONFIG.build,
        viewer: {
          gov_xml: {
            enabled: true,
            authenticity_help_url: "viewer-authenticity.html",
            strict_viewer: {
              source_dir: "vendor/viewer-strict",
              mount_path: "viewer-strict",
              expected_manifest_sha384: pinnedManifestSri,
              approved_sums_sha256: pinnedSumsSha256,
              revocation_proxy: "/api/revocation",
            },
          },
        },
      },
    });
    assert.deepEqual(validateGovXmlViewerConfig({ cwd: work, config: validCfg }), []);

    const outDir = join(work, "dist");
    const emitted = emitStrictViewerBundle({
      projectDir: work,
      outDir,
      config: {
        source_dir: "vendor/viewer-strict",
        mount_path: "viewer-strict",
        expected_manifest_sha384: pinnedManifestSri,
        approved_sums_sha256: pinnedSumsSha256,
        revocation_proxy: "/api/revocation",
      },
    });
    assert.equal(emitted.verifiedManifest, true);
    assert.equal(emitted.verifiedSha256Sums, true);
    assert.equal(emitted.upstreamManifestSha384, pinnedManifestSri);
    assert.equal(emitted.approvedSumsSha256, pinnedSumsSha256);
    assert.equal(emitted.siteManifestWebPath, "/viewer-strict/site-viewer-manifest.json");
    assert.ok(emitted.copiedFiles.includes("site-viewer-manifest.json"));

    const siteManifest = JSON.parse(
      readFileSync(join(outDir, "viewer-strict/site-viewer-manifest.json"), "utf8"),
    ) as {
      schema: string;
      wasm_sha384: string;
      provenance: {
        upstream_manifest_sha384: string;
        upstream_index_sha384: string;
        emitted_index_sha384: string;
        approved_sums_sha256: string;
      };
    };
    assert.equal(siteManifest.schema, "sorane-viewer-manifest/1");
    assert.equal(siteManifest.wasm_sha384, manifestFiles["sorane_xml_bg.wasm"]!.integrity);
    assert.equal(siteManifest.provenance.upstream_manifest_sha384, pinnedManifestSri);
    assert.equal(siteManifest.provenance.approved_sums_sha256, pinnedSumsSha256);
    assert.notEqual(
      siteManifest.provenance.upstream_index_sha384,
      siteManifest.provenance.emitted_index_sha384,
    );

    // 2. strict-embed page wires SRI for strict-embed-host.mjs and site-viewer-manifest integrity.
    mkdirSync(join(work, "content"), { recursive: true });
    writeFileSync(join(work, "content/index.md"), "---\ntype: article\ntitle: Home\n---\n\nHi\n");
    writeFileSync(
      join(work, "content/xml-strict.md"),
      "---\ntype: article\ntitle: Strict\nview: gov-xml-viewer\nembed_mode: strict-embed\n---\n\nBody\n",
    );
    await runBuild({ cwd: work, clean: true, config: validCfg });
    const strictPageHtml = readFileSync(join(work, "dist/xml-strict.html"), "utf8");
    assert.ok(strictPageHtml.includes("strict-embed-host.mjs"));
    assert.match(
      strictPageHtml,
      /strict-embed-host\.mjs" integrity="sha384-[A-Za-z0-9+/]{64}" crossorigin="anonymous"/,
    );
    assert.ok(
      strictPageHtml.includes(`data-site-manifest-integrity="${emitted.siteManifestSha384}"`),
    );
    assert.ok(
      strictPageHtml.includes(
        `data-wasm-integrity="${manifestFiles["sorane_xml_bg.wasm"]!.integrity}"`,
      ),
    );
    assert.ok(strictPageHtml.includes(`href="./viewer-authenticity.html"`));

    // 3. Wrong pinned manifest SHA-384 fails both validate and emit.
    const wrongPinCfg = mergeConfig({
      build: {
        ...DEFAULT_CONFIG.build,
        viewer: {
          gov_xml: {
            enabled: true,
            strict_viewer: {
              source_dir: "vendor/viewer-strict",
              expected_manifest_sha384: `sha384-${"B".repeat(64)}`,
            },
          },
        },
      },
    });
    const wrongPinFindings = validateGovXmlViewerConfig({ cwd: work, config: wrongPinCfg });
    assert.ok(wrongPinFindings.some((f) => /manifest\.json SHA-384 mismatch/.test(f.message)));
    assert.throws(
      () =>
        emitStrictViewerBundle({
          projectDir: work,
          outDir: join(work, "dist-wrong-pin"),
          config: {
            source_dir: "vendor/viewer-strict",
            expected_manifest_sha384: `sha384-${"B".repeat(64)}`,
          },
        }),
      /manifest\.json SHA-384 mismatch/,
    );

    // 4. Tampering 1 byte of sorane_xml_bg.wasm fails closed before writing output.
    writeFileSync(
      join(strictSrc, "sorane_xml_bg.wasm"),
      Buffer.from([0x00, 0x61, 0x73, 0x6d, 0x01, 0x00, 0x00, 0x01]),
    );
    const tamperFindings = validateGovXmlViewerConfig({ cwd: work, config: validCfg });
    assert.ok(tamperFindings.some((f) => /sorane_xml_bg\.wasm/.test(f.message)));
    assert.throws(
      () =>
        emitStrictViewerBundle({
          projectDir: work,
          outDir: join(work, "dist-tampered"),
          config: { source_dir: "vendor/viewer-strict" },
        }),
      /sorane_xml_bg\.wasm/,
    );
  } finally {
    rmSync(work, { recursive: true, force: true });
  }
});

test("strict_viewer enforces detached Ed25519 signature pinning at validate/build and auto-detects Protocol v2", async () => {
  const { generateKeyPairSync } = await import("node:crypto");
  const { computeSha256Hex, validateGovXmlViewerConfig } = await import("@sorane/core");
  const work = mkdtempSync(join(tmpdir(), "sorane-strict-sig-"));
  try {
    const strictSrc = join(work, "vendor/viewer-strict");
    createMockStrictViewerDir(strictSrc);

    const names = [
      "index.html",
      "viewer.css",
      "viewer.mjs",
      "worker.js",
      "sorane_xml.js",
      "sorane_xml_bg.wasm",
      "public-trust.json",
    ];
    const manifestFiles: Record<string, { bytes: number; sha256: string; integrity: string }> = {};
    for (const name of names) {
      const bytes = readFileSync(join(strictSrc, name));
      manifestFiles[name] = {
        bytes: bytes.byteLength,
        sha256: computeSha256Hex(bytes),
        integrity: computeSha384Sri(bytes),
      };
    }
    const manifestText = `${JSON.stringify({ mode: "strict-csp", embed_protocol_version: 2, files: manifestFiles }, null, 2)}\n`;
    const manifestBytes = Buffer.from(manifestText, "utf8");
    writeFileSync(join(strictSrc, "manifest.json"), manifestBytes);

    const releaseKeys = generateKeyPairSync("ed25519", {
      publicKeyEncoding: { type: "spki", format: "pem" },
      privateKeyEncoding: { type: "pkcs8", format: "pem" },
    });
    const wrongKeys = generateKeyPairSync("ed25519", {
      publicKeyEncoding: { type: "spki", format: "pem" },
      privateKeyEncoding: { type: "pkcs8", format: "pem" },
    });

    const sigEnvelope = await signViewerManifest(new Uint8Array(manifestBytes), [
      { alg: "Ed25519", keyId: "release-2026", privateKeyPem: releaseKeys.privateKey },
    ]);
    writeFileSync(
      join(strictSrc, "manifest.json.sig.json"),
      `${JSON.stringify(sigEnvelope, null, 2)}\n`,
      "utf8",
    );
    mkdirSync(join(work, "keys"), { recursive: true });
    writeFileSync(join(work, "keys/release-ed25519.pub.pem"), releaseKeys.publicKey, "utf8");

    mkdirSync(join(work, "content"), { recursive: true });
    writeFileSync(join(work, "content/index.md"), "---\ntype: article\ntitle: Home\n---\n\nHi\n");

    // 1. Valid signature + public_key_file passes validate, build, emits protocol_version: 2 & passes verifyViewerDeployment including _headers
    const validCfg = mergeConfig({
      build: {
        ...DEFAULT_CONFIG.build,
        security: {
          ...DEFAULT_CONFIG.build.security,
          emit_security_headers: true,
          csp_profile: "strict",
        },
        viewer: {
          gov_xml: {
            enabled: true,
            strict_viewer: {
              source_dir: "vendor/viewer-strict",
              mount_path: "viewer-strict",
              trusted_public_keys: [
                {
                  key_id: "release-2026",
                  algorithm: "Ed25519",
                  public_key_file: "keys/release-ed25519.pub.pem",
                },
              ],
            },
          },
        },
      },
    });
    assert.deepEqual(validateGovXmlViewerConfig({ cwd: work, config: validCfg }), []);

    const emitted = emitStrictViewerBundle({
      projectDir: work,
      outDir: join(work, "dist-direct"),
      config: {
        source_dir: "vendor/viewer-strict",
        mount_path: "viewer-strict",
        trusted_public_keys: [
          {
            key_id: "release-2026",
            algorithm: "Ed25519",
            public_key_file: "keys/release-ed25519.pub.pem",
          },
        ],
      },
    });
    assert.equal(emitted.verifiedSignature, true);
    assert.equal(emitted.protocolVersion, 2);
    assert.deepEqual(emitted.signatureKeyIds, ["Ed25519:release-2026"]);
    assert.ok(emitted.copiedFiles.includes("manifest.json.sig.json"));

    await runBuild({ cwd: work, clean: true, config: validCfg });
    const siteManifest = JSON.parse(
      readFileSync(join(work, "dist/viewer-strict/site-viewer-manifest.json"), "utf8"),
    ) as {
      protocol_version: number;
      provenance: { upstream_signature_file?: string; upstream_signature_key_ids?: string[] };
    };
    assert.equal(siteManifest.protocol_version, 2);
    assert.equal(siteManifest.provenance.upstream_signature_file, "manifest.json.sig.json");
    assert.deepEqual(siteManifest.provenance.upstream_signature_key_ids, ["Ed25519:release-2026"]);

    const deployReport = await verifyViewerDeployment({ target: join(work, "dist") });
    assert.equal(deployReport.ok, true);
    assert.equal(deployReport.cspAudits.length, 2);
    assert.equal(
      deployReport.cspAudits.every((c) => c.ok),
      true,
    );

    // 2. Unpinned / wrong public key fails closed in both validate and emit
    const wrongKeyCfg = mergeConfig({
      build: {
        ...DEFAULT_CONFIG.build,
        viewer: {
          gov_xml: {
            enabled: true,
            strict_viewer: {
              source_dir: "vendor/viewer-strict",
              trusted_public_keys: [{ algorithm: "Ed25519", public_key_pem: wrongKeys.publicKey }],
            },
          },
        },
      },
    });
    const wrongKeyFindings = validateGovXmlViewerConfig({ cwd: work, config: wrongKeyCfg });
    assert.ok(
      wrongKeyFindings.some((f) => /detached signature verification failed/.test(f.message)),
    );
    assert.throws(
      () =>
        emitStrictViewerBundle({
          projectDir: work,
          outDir: join(work, "dist-wrong-key"),
          config: {
            source_dir: "vendor/viewer-strict",
            trusted_public_keys: [{ algorithm: "Ed25519", public_key_pem: wrongKeys.publicKey }],
          },
        }),
      /detached signature verification failed/,
    );

    // 3. signature_file without trusted_public_keys fails closed
    const noKeysFindings = validateGovXmlViewerConfig({
      cwd: work,
      config: mergeConfig({
        build: {
          ...DEFAULT_CONFIG.build,
          viewer: {
            gov_xml: {
              enabled: true,
              strict_viewer: {
                source_dir: "vendor/viewer-strict",
                signature_file: "manifest.json.sig.json",
              },
            },
          },
        },
      }),
    });
    assert.ok(
      noKeysFindings.some((f) =>
        /requires at least one entry in trusted_public_keys/.test(f.message),
      ),
    );
  } finally {
    rmSync(work, { recursive: true, force: true });
  }
});
