import assert from "node:assert/strict";
import { existsSync, mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { runBuild } from "../packages/core/src/build/build.ts";
import { DEFAULT_CONFIG, mergeConfig } from "../packages/core/src/config/config.ts";
import {
  buildSecurityHeadersFile,
  buildStandaloneOfflineViewerContentSecurityPolicy,
  buildViewerContentSecurityPolicy,
  isStandaloneOfflineViewerHtmlHead,
} from "../packages/core/src/security/security-headers.ts";
import { validateSiteContent } from "../packages/core/src/validate/validate-site.ts";
import {
  buildGovXmlViewerHead,
  buildGovXmlViewerMount,
  isGovXmlViewerView,
} from "../packages/core/src/viewer/gov-xml-viewer.ts";

const SAMPLE_ALLOWANCE_VIEW = {
  version: 2,
  id: "site-allowance-view",
  label: "自治体 児童手当・給付金通知 XML",
  title: "給付金支給決定通知書",
  priority: 40,
  fence_languages: ["allowance-xml"],
  title_path: ["Header", "NoticeTitle"],
  root: {
    namespace_prefix: "https://example.lg.jp/schema/allowance",
    names: ["AllowanceNotice"],
  },
  entries: [
    { kind: "field", path: ["Header", "Recipient"], label: "支給対象者", metadata: true },
    {
      kind: "field",
      path: ["Summary", "TotalAmount"],
      label: "支給合計額",
      format: "jpy",
      metadata: true,
    },
  ],
};

const SAMPLE_ALLOWANCE_XML = `<?xml version="1.0" encoding="UTF-8"?>
<AllowanceNotice xmlns="https://example.lg.jp/schema/allowance/v2">
  <Header>
    <NoticeTitle>令和8年度 児童手当支給決定通知書</NoticeTitle>
    <Recipient>そらね 花子</Recipient>
  </Header>
  <Summary>
    <TotalAmount>120000</TotalAmount>
  </Summary>
</AllowanceNotice>`;

const SAMPLE_XSL = `<?xml version="1.0" encoding="UTF-8"?>
<xsl:stylesheet version="1.0" xmlns:xsl="http://www.w3.org/1999/XSL/Transform" xmlns:a="https://example.lg.jp/schema/allowance/v2">
  <xsl:output method="html" encoding="UTF-8"/>
  <xsl:template match="/">
    <html>
      <body>
        <h1><xsl:value-of select="//a:NoticeTitle"/></h1>
        <p><xsl:value-of select="//a:Recipient"/></p>
        <script>alert("xss")</script>
      </body>
    </html>
  </xsl:template>
</xsl:stylesheet>`;

test("viewer helpers detect frontmatter, build bilingual mounts, and scope viewer CSP per path", () => {
  assert.equal(isGovXmlViewerView({ view: "gov-xml-viewer" }), true);
  assert.equal(isGovXmlViewerView({ view: "search" }), false);

  const jaMount = buildGovXmlViewerMount("./", {
    lang: "ja",
    hasBundledViews: true,
    standaloneViewerUrl: "./static/viewer.html",
  });
  assert.match(jaMount, /data-sorane-gov-xml-viewer="true"/);
  assert.match(jaMount, /data-lang="ja"/);
  assert.match(jaMount, /data-loader-url="\.\/assets\/gov-xml-viewer\/wasm\/loader\.mjs"/);
  assert.match(jaMount, /data-views-url="\.\/assets\/gov-xml-viewer\/views\.json"/);
  assert.match(jaMount, /data-standalone-viewer-url="\.\/static\/viewer\.html"/);
  assert.match(jaMount, /完全ローカル処理/);
  assert.match(jaMount, /@sorane\/xml/);
  assert.doesNotMatch(jaMount, /@sorane\/gov-xml/);

  const enMount = buildGovXmlViewerMount("../", {
    lang: "en",
    docsUrl: false,
    standaloneViewerUrl: "javascript:alert(1)",
  });
  assert.match(enMount, /data-lang="en"/);
  assert.match(enMount, /100% local in-browser processing/);
  assert.match(enMount, /@sorane\/xml/);
  assert.doesNotMatch(enMount, /@sorane\/gov-xml/);
  assert.doesNotMatch(enMount, /data-docs-url=/);
  assert.doesNotMatch(enMount, /data-views-url=/);
  assert.doesNotMatch(enMount, /data-standalone-viewer-url=/);

  const head = buildGovXmlViewerHead("./");
  assert.equal(head.length, 2);
  assert.match(head[0]!, /assets\/gov-xml-viewer\/gov-xml-viewer\.css/);
  assert.match(head[1]!, /assets\/gov-xml-viewer\/gov-xml-viewer\.mjs/);

  const viewerCsp = buildViewerContentSecurityPolicy("strict");
  assert.match(viewerCsp, /script-src 'self' 'wasm-unsafe-eval'/);
  assert.match(viewerCsp, /style-src 'self' blob:/);
  assert.doesNotMatch(viewerCsp, /'unsafe-inline'/);
  assert.match(viewerCsp, /connect-src 'self'/);
  assert.match(viewerCsp, /frame-src 'self' blob:/);
  assert.doesNotMatch(viewerCsp, /'unsafe-eval'/);

  const headers = buildSecurityHeadersFile(
    { csp_profile: "strict" },
    {
      viewerPaths: ["/xml-viewer.html"],
      standaloneViewerPaths: ["/static/viewer.html"],
    },
  );
  // Global /* keeps strict script-src 'self' and frame-src 'none'.
  const [globalBlock, ...restBlocks] = headers.split("\n\n");
  assert.match(globalBlock!, /script-src 'self';/);
  assert.match(globalBlock!, /frame-src 'none'/);
  assert.doesNotMatch(globalBlock!, /wasm-unsafe-eval/);

  // Viewer path blocks detach and override CSP for both .html and Cloudflare Pretty URL.
  const restText = restBlocks.join("\n\n");
  assert.match(
    restText,
    /\/xml-viewer\.html\n {2}! Content-Security-Policy\n {2}Content-Security-Policy: .*'wasm-unsafe-eval'/,
  );
  assert.match(
    restText,
    /\/xml-viewer\n {2}! Content-Security-Policy\n {2}Content-Security-Policy: .*'wasm-unsafe-eval'/,
  );
  assert.match(
    restText,
    /\/static\/viewer\.html\n {2}! Content-Security-Policy\n {2}Content-Security-Policy: default-src 'none'; script-src 'self' 'wasm-unsafe-eval'; worker-src blob:; connect-src 'none'; style-src 'self' blob:;.*\n {2}! Referrer-Policy\n {2}Referrer-Policy: no-referrer\n {2}Cache-Control: no-transform/,
  );
  assert.doesNotMatch(restText, /'unsafe-inline'/);
  assert.match(
    restText,
    /\/static\/viewer\n {2}! Content-Security-Policy\n {2}Content-Security-Policy: default-src 'none';/,
  );

  const offlineCsp = buildStandaloneOfflineViewerContentSecurityPolicy();
  assert.match(offlineCsp, /default-src 'none'/);
  assert.match(offlineCsp, /connect-src 'none'/);
  assert.match(offlineCsp, /worker-src blob:/);
  assert.match(offlineCsp, /font-src data:/);
  assert.match(offlineCsp, /frame-ancestors 'none'/);
  assert.doesNotMatch(offlineCsp, /'unsafe-inline'/);
  assert.equal(
    isStandaloneOfflineViewerHtmlHead(
      "<meta http-equiv=\"Content-Security-Policy\" content=\"default-src 'none'; script-src 'unsafe-inline' 'wasm-unsafe-eval'; worker-src blob:; connect-src 'none'\">",
    ),
    true,
  );
  assert.equal(
    isStandaloneOfflineViewerHtmlHead("<html><head><title>Plain</title></head></html>"),
    false,
  );
});

test("static build emits gov-xml-viewer page, bundled Wasm/UI assets, views.json, and scoped _headers", async () => {
  const cwd = mkdtempSync(join(tmpdir(), "sites-gov-xml-viewer-build-"));
  try {
    mkdirSync(join(cwd, "content"), { recursive: true });
    mkdirSync(join(cwd, "views"), { recursive: true });
    mkdirSync(join(cwd, "static"), { recursive: true });
    writeFileSync(
      join(cwd, "static", "viewer.html"),
      "<!DOCTYPE html><html><head><meta http-equiv=\"Content-Security-Policy\" content=\"default-src 'none'; script-src 'unsafe-inline' 'wasm-unsafe-eval'; worker-src blob:; connect-src 'none'\"></head><body></body></html>",
    );
    writeFileSync(
      join(cwd, "views", "allowance.json"),
      JSON.stringify(SAMPLE_ALLOWANCE_VIEW, null, 2),
    );
    writeFileSync(
      join(cwd, "content", "index.md"),
      "---\ntype: article\ntitle: Home\ntimestamp: '2026-12-22'\n---\n\nWelcome.\n",
    );
    writeFileSync(
      join(cwd, "content", "xml-viewer.md"),
      [
        "---",
        "type: article",
        "title: Official XML Viewer",
        "description: Inspect official XML and ZIP files locally in your browser.",
        "timestamp: '2026-12-22'",
        "view: gov-xml-viewer",
        "---",
        "",
        "## Usage Notes",
        "",
        "Files never leave your device.",
      ].join("\n"),
    );

    const config = mergeConfig({
      site: { ...DEFAULT_CONFIG.site, lang: "en", title: "Sorane" },
      build: {
        ...DEFAULT_CONFIG.build,
        diagrams: { enabled: false },
        viewer: {
          gov_xml: {
            views_dir: "views",
          },
        },
      },
      docs: {
        index_layout: "landing",
        nav: ["xml-viewer.html"],
      },
    });

    await runBuild({ cwd, config });

    const html = readFileSync(join(cwd, "dist", "xml-viewer.html"), "utf8");
    assert.match(html, /data-sorane-gov-xml-viewer="true"/);
    assert.match(html, /data-standalone-viewer-url="\.\/static\/viewer\.html"/);
    assert.match(html, /assets\/gov-xml-viewer\/gov-xml-viewer\.css/);
    assert.match(html, /assets\/gov-xml-viewer\/gov-xml-viewer\.mjs/);
    assert.match(html, /assets\/sorane-mark\.css/);
    assert.match(html, /image\/svg\+xml/);
    assert.match(html, /Files never leave your device\./);

    // Emitted Wasm, UI, licenses, and bundled views.json.
    for (const rel of [
      "assets/sorane-mark.css",
      "assets/gov-xml-viewer/gov-xml-viewer.mjs",
      "assets/gov-xml-viewer/gov-xml-viewer.css",
      "assets/gov-xml-viewer/views.json",
      "assets/gov-xml-viewer/wasm/loader.mjs",
      "assets/gov-xml-viewer/wasm/manifest.json",
      "assets/gov-xml-viewer/wasm/full/sorane_xml.js",
      "assets/gov-xml-viewer/wasm/full/sorane_xml_bg.wasm",
      "assets/gov-xml-viewer/wasm/LICENSE-MIT",
      "assets/gov-xml-viewer/wasm/LICENSE-APACHE",
    ]) {
      assert.equal(existsSync(join(cwd, "dist", rel)), true, `Expected emitted asset: ${rel}`);
    }

    const viewerJs = readFileSync(
      join(cwd, "dist", "assets", "gov-xml-viewer", "gov-xml-viewer.mjs"),
      "utf8",
    );
    assert.match(viewerJs, /initXml/);
    assert.match(viewerJs, /processDocumentJson/);
    assert.match(viewerJs, /disarmDocumentJson/);
    assert.match(viewerJs, /gxvCdrBadge/);
    assert.match(viewerJs, /gxvDisarmBtn/);
    assert.match(viewerJs, /gxvSarifBtn/);
    assert.match(viewerJs, /gov_xml_disarm_current_document/);
    assert.match(viewerJs, /16 \* 1024 \* 1024/);
    assert.match(viewerJs, /xades_ltv/);
    assert.match(viewerJs, /pades_ltv/);
    assert.match(viewerJs, /@sorane\/xml/);
    assert.doesNotMatch(viewerJs, /@sorane\/gov-xml/);
    assert.match(viewerJs, /standaloneViewerUrl/);

    // Scoped CSP only for /xml-viewer.html & /xml-viewer.
    const headers = readFileSync(join(cwd, "dist", "_headers"), "utf8");
    assert.match(headers, /\/xml-viewer\.html\n {2}! Content-Security-Policy/);
    assert.match(headers, /\/xml-viewer\n {2}! Content-Security-Policy/);

    // Verify the actual emitted @sorane/xml v1.4.1 Wasm bundle executes cleanly end-to-end!
    const wasmBytes = readFileSync(
      join(cwd, "dist", "assets", "gov-xml-viewer", "wasm", "full", "sorane_xml_bg.wasm"),
    );
    const emittedViewerManifest = JSON.parse(
      readFileSync(join(cwd, "dist", "assets", "gov-xml-viewer", "viewer-manifest.json"), "utf8"),
    ) as { wasm_sha384: string };
    const loaderHref = new URL("../packages/xml-viewer-assets/wasm/loader.mjs", import.meta.url)
      .href;
    const wasmApi = await import(loaderHref);
    assert.equal(typeof wasmApi.initXml, "function");
    const wasmOpts = { wasmBytes, wasmIntegrity: emittedViewerManifest.wasm_sha384 };
    const bundledViews = JSON.parse(
      readFileSync(join(cwd, "dist", "assets", "gov-xml-viewer", "views.json"), "utf8"),
    );
    const valid = JSON.parse(await wasmApi.validateViewJson(bundledViews, wasmOpts));
    assert.equal(valid.valid, true);
    assert.equal(valid.count, 1);

    const inspectedHtml = await wasmApi.inspectXmlWithViewsHtml(
      SAMPLE_ALLOWANCE_XML,
      bundledViews,
      wasmOpts,
    );
    assert.match(inspectedHtml, /令和8年度 児童手当支給決定通知書/);
    assert.match(inspectedHtml, /そらね 花子/);
    assert.match(inspectedHtml, /120,000円/);

    const printableHtml = await wasmApi.inspectXmlWithViewsPrintableHtml(
      SAMPLE_ALLOWANCE_XML,
      bundledViews,
      wasmOpts,
    );
    assert.match(printableHtml, /<!DOCTYPE html>/i);
    assert.match(printableHtml, /@page/);
    assert.match(printableHtml, /令和8年度 児童手当支給決定通知書/);

    const sigResultsUnsigned = JSON.parse(
      await wasmApi.verifyXmlSignaturesJson(
        new TextEncoder().encode(SAMPLE_ALLOWANCE_XML),
        wasmOpts,
      ),
    );
    assert.deepEqual(sigResultsUnsigned, []);

    const timestampFixtureBytes = readFileSync(
      new URL("./fixtures/gov-xml-timestamp-signed.xml", import.meta.url),
    );
    const sigResultsTimestamped = JSON.parse(
      await wasmApi.verifyXmlSignaturesJson(timestampFixtureBytes, wasmOpts),
    );
    assert.equal(sigResultsTimestamped.length, 1);
    assert.equal(sigResultsTimestamped[0].signature_value.status, "match");
    assert.equal(sigResultsTimestamped[0].xades_signer_certificate?.status, "match");
    assert.equal(sigResultsTimestamped[0].signer_trust, "not_evaluated");
    assert.equal(
      sigResultsTimestamped[0].embedded_certificates?.[0]?.identity?.subject_cn,
      "Synthetic signer",
    );
    assert.equal(sigResultsTimestamped[0].timestamps?.length, 1);
    assert.equal(sigResultsTimestamped[0].timestamps[0].check.status, "match");
    assert.equal(sigResultsTimestamped[0].timestamps[0].generation_time_unix_seconds, 1797974169);
    assert.equal(
      sigResultsTimestamped[0].timestamps[0].embedded_certificates?.[0]?.identity?.subject_cn,
      "Synthetic tsa",
    );

    const SAMPLE_MOJ_MAP_XML = `<?xml version="1.0" encoding="UTF-8"?>
<地図 xmlns="http://www.moj.go.jp/MINJI/tizu/v1">
  <地図名>千代田区霞が関一丁目</地図名>
  <市区町村名>千代田区</市区町村名>
  <座標系>公共座標9系</座標系>
  <空間属性>
    <GM_Point id="P1"><GM_Point.position><DirectPosition><X>100.0</X><Y>200.0</Y></DirectPosition></GM_Point.position></GM_Point>
    <GM_Point id="P2"><GM_Point.position><DirectPosition><X>100.0</X><Y>220.0</Y></DirectPosition></GM_Point.position></GM_Point>
    <GM_Point id="P3"><GM_Point.position><DirectPosition><X>110.0</X><Y>220.0</Y></DirectPosition></GM_Point.position></GM_Point>
    <GM_Point id="P4"><GM_Point.position><DirectPosition><X>110.0</X><Y>200.0</Y></DirectPosition></GM_Point.position></GM_Point>
    <GM_Curve id="C1"><GM_Curve.segment><GM_LineStringSegment><GM_LineStringSegment.controlPoint><GM_PointArray.column><GM_Position.indirect><GM_PointRef idref="P1"/></GM_Position.indirect></GM_PointArray.column><GM_PointArray.column><GM_Position.indirect><GM_PointRef idref="P2"/></GM_Position.indirect></GM_PointArray.column><GM_PointArray.column><GM_Position.indirect><GM_PointRef idref="P3"/></GM_Position.indirect></GM_PointArray.column><GM_PointArray.column><GM_Position.indirect><GM_PointRef idref="P4"/></GM_Position.indirect></GM_PointArray.column><GM_PointArray.column><GM_Position.indirect><GM_PointRef idref="P1"/></GM_Position.indirect></GM_PointArray.column></GM_LineStringSegment.controlPoint></GM_LineStringSegment></GM_Curve.segment></GM_Curve>
    <GM_Surface id="S1"><GM_Surface.patch><GM_Polygon><GM_Polygon.boundary><GM_SurfaceBoundary><GM_SurfaceBoundary.exterior><GM_Ring><GM_CompositeCurve.generator idref="C1"/></GM_Ring></GM_SurfaceBoundary.exterior></GM_SurfaceBoundary></GM_Polygon.boundary></GM_Polygon></GM_Surface.patch></GM_Surface>
  </空間属性>
  <主題属性>
    <筆 id="H1"><大字名>霞が関</大字名><地番>1-1</地番><形状 idref="S1"/></筆>
  </主題属性>
</地図>`;
    const mojDoc = JSON.parse(await wasmApi.inspectXmlJson(SAMPLE_MOJ_MAP_XML, wasmOpts));
    assert.equal(mojDoc.kind, "moj-cadastral-map");
    assert.match(mojDoc.preview_svg ?? "", /<svg\b/);
    assert.match(mojDoc.preview_svg ?? "", /<polygon\b/);
    const mojSvg = await wasmApi.inspectXmlSvg(SAMPLE_MOJ_MAP_XML, wasmOpts);
    assert.match(mojSvg, /<polygon\b/);

    const SAMPLE_EDINET_XBRL = `<?xml version="1.0" encoding="UTF-8"?>
<xbrli:xbrl xmlns:xbrli="http://www.xbrl.org/2003/instance" xmlns:iso4217="http://www.xbrl.org/2003/iso4217" xmlns:jpdei_cor="http://disclosure.edinet-fsa.go.jp/taxonomy/jpdei/2023-11-01/jpdei_cor" xmlns:jppfs_cor="http://disclosure.edinet-fsa.go.jp/taxonomy/jppfs/2023-11-01/jppfs_cor">
  <xbrli:context id="C1"><xbrli:entity><xbrli:identifier scheme="http://disclosure.edinet-fsa.go.jp">E99999-000</xbrli:identifier></xbrli:entity><xbrli:period><xbrli:startDate>2025-04-01</xbrli:startDate><xbrli:endDate>2026-03-31</xbrli:endDate></xbrli:period></xbrli:context>
  <xbrli:unit id="JPY"><xbrli:measure>iso4217:JPY</xbrli:measure></xbrli:unit>
  <jpdei_cor:DocumentTypeDEI contextRef="C1">有価証券報告書</jpdei_cor:DocumentTypeDEI>
  <jpdei_cor:FilerNameInJapaneseDEI contextRef="C1">株式会社そらねホールディングス</jpdei_cor:FilerNameInJapaneseDEI>
  <jppfs_cor:NetSales contextRef="C1" unitRef="JPY">1250000000</jppfs_cor:NetSales>
</xbrli:xbrl>`;
    const edinetDoc = JSON.parse(await wasmApi.inspectXmlJson(SAMPLE_EDINET_XBRL, wasmOpts));
    assert.equal(edinetDoc.kind, "edinet-xbrl");
    const edinetPrintable = await wasmApi.inspectXmlPrintableHtml(SAMPLE_EDINET_XBRL, wasmOpts);
    assert.match(edinetPrintable, /株式会社そらねホールディングス/);

    const inspectedSvg = await wasmApi.inspectXmlSvg(SAMPLE_ALLOWANCE_XML, wasmOpts);
    assert.match(inspectedSvg, /<svg\b/);

    const renderedXsl = JSON.parse(
      await wasmApi.renderXmlWithXslWithViewsJson(
        SAMPLE_ALLOWANCE_XML,
        SAMPLE_XSL,
        bundledViews,
        wasmOpts,
      ),
    );
    assert.match(renderedXsl.html, /令和8年度 児童手当支給決定通知書/);
    assert.doesNotMatch(renderedXsl.html, /<script/i);
    assert.equal(renderedXsl.stripped_elements >= 1, true);
    assert.equal(renderedXsl.rendered_via_xslt, true);

    const SAMPLE_KML = `<?xml version="1.0" encoding="UTF-8"?>
<kml xmlns="http://www.opengis.net/kml/2.2">
  <Document>
    <name>霞が関エリア</name>
    <Placemark>
      <name>官庁街</name>
      <Polygon><outerBoundaryIs><LinearRing><coordinates>139.750,35.675,0 139.755,35.675,0 139.755,35.678,0 139.750,35.678,0 139.750,35.675,0</coordinates></LinearRing></outerBoundaryIs></Polygon>
    </Placemark>
  </Document>
</kml>`;
    const kmlDoc = JSON.parse(await wasmApi.inspectXmlJson(SAMPLE_KML, wasmOpts));
    assert.equal(kmlDoc.format_id, "kml-gpx");
    assert.match(kmlDoc.preview_svg ?? "", /<svg\b/);

    const SAMPLE_CYCLONEDX = `<?xml version="1.0" encoding="UTF-8"?>
<bom xmlns="http://cyclonedx.org/schema/bom/1.6" serialNumber="urn:uuid:11111111-1111-1111-1111-111111111111" version="1">
  <metadata>
    <component type="application">
      <name>sorane-sites</name>
      <version>0.10.1</version>
    </component>
  </metadata>
  <components>
    <component type="library">
      <name>sorane-xml</name>
      <version>0.14.0</version>
    </component>
  </components>
</bom>`;
    const cdxDoc = JSON.parse(await wasmApi.inspectXmlJson(SAMPLE_CYCLONEDX, wasmOpts));
    assert.equal(cdxDoc.format_id, "security-advisory-xml");

    const defaultNsSigXml = `<?xml version="1.0" encoding="UTF-8"?>
<Notice><Title>Test</Title><Signature xmlns="http://www.w3.org/2000/09/xmldsig#"><SignedInfo><CanonicalizationMethod Algorithm="http://www.w3.org/2001/10/xml-exc-c14n#"/><SignatureMethod Algorithm="http://www.w3.org/2001/04/xmldsig-more#rsa-sha256"/><Reference URI=""><DigestMethod Algorithm="http://www.w3.org/2001/04/xmlenc#sha256"/><DigestValue>AAAA</DigestValue></Reference></SignedInfo><SignatureValue>BBBB</SignatureValue></Signature></Notice>`;
    const defaultNsSigDoc = JSON.parse(await wasmApi.inspectXmlJson(defaultNsSigXml, wasmOpts));
    assert.equal(Array.isArray(defaultNsSigDoc.signatures), true);
    assert.equal(defaultNsSigDoc.signatures.length, 1);

    const commentedXml = `<?xml version="1.0"?><!-- hidden --><Notice><Title>CDR Test</Title></Notice>`;
    const disarmed = JSON.parse(
      await wasmApi.disarmDocumentJson(commentedXml, {
        ...wasmOpts,
        disarm: { profile: "ai_ingest" },
      }),
    );
    assert.equal(disarmed.kind, "xml");
    assert.equal(disarmed.report.engine_version, "1.4.1");
    assert.equal(
      disarmed.report.actions.some((a: { rule_id?: string }) => a.rule_id === "CDR-XML-COMMENT"),
      true,
    );
    assert.doesNotMatch(Buffer.from(disarmed.output_base64, "base64").toString("utf8"), /hidden/);

    const processed = JSON.parse(await wasmApi.processDocumentJson(commentedXml, wasmOpts));
    assert.equal(processed.kind, "xml");
    assert.equal(processed.security_audit.safe, true);
    assert.equal(processed.document.title, "CDR Test");
    assert.match(processed.markdown, /# CDR Test/);

    // Verify @sorane/xml v1.4.1 OOXML Wasm APIs on a synthetic Japanese official DOCX.
    assert.equal(typeof wasmApi.auditOoxmlJson, "function");
    assert.equal(typeof wasmApi.inspectOoxmlJson, "function");
    assert.equal(typeof wasmApi.renderOoxmlHtmlJson, "function");
    assert.equal(typeof wasmApi.renderPptxSlidesSvgJson, "function");
    assert.equal(typeof wasmApi.renderOoxmlIrJson, "function");
    const crc32 = (buf: Uint8Array): number => {
      let crc = 0xffffffff;
      for (const byte of buf) {
        crc ^= byte;
        for (let i = 0; i < 8; i++) {
          crc = (crc >>> 1) ^ (0xedb88320 & -(crc & 1));
        }
      }
      return (crc ^ 0xffffffff) >>> 0;
    };
    const buildStoredZip = (entries: Array<[string, string]>): Uint8Array => {
      const chunks: Buffer[] = [];
      const central: Buffer[] = [];
      let offset = 0;
      for (const [name, content] of entries) {
        const nameBuf = Buffer.from(name, "utf8");
        const dataBuf = Buffer.from(content, "utf8");
        const sum = crc32(dataBuf);
        const lfh = Buffer.alloc(30);
        lfh.writeUInt32LE(0x04034b50, 0);
        lfh.writeUInt16LE(20, 4);
        lfh.writeUInt16LE(0, 6);
        lfh.writeUInt16LE(0, 8);
        lfh.writeUInt32LE(sum, 14);
        lfh.writeUInt32LE(dataBuf.length, 18);
        lfh.writeUInt32LE(dataBuf.length, 22);
        lfh.writeUInt16LE(nameBuf.length, 26);
        chunks.push(lfh, nameBuf, dataBuf);

        const cdh = Buffer.alloc(46);
        cdh.writeUInt32LE(0x02014b50, 0);
        cdh.writeUInt16LE(20, 4);
        cdh.writeUInt16LE(20, 6);
        cdh.writeUInt16LE(0, 8);
        cdh.writeUInt16LE(0, 10);
        cdh.writeUInt32LE(sum, 16);
        cdh.writeUInt32LE(dataBuf.length, 20);
        cdh.writeUInt32LE(dataBuf.length, 24);
        cdh.writeUInt16LE(nameBuf.length, 28);
        cdh.writeUInt32LE(offset, 42);
        central.push(cdh, nameBuf);
        offset += lfh.length + nameBuf.length + dataBuf.length;
      }
      const cdBuf = Buffer.concat(central);
      const eocd = Buffer.alloc(22);
      eocd.writeUInt32LE(0x06054b50, 0);
      eocd.writeUInt16LE(entries.length, 8);
      eocd.writeUInt16LE(entries.length, 10);
      eocd.writeUInt32LE(cdBuf.length, 12);
      eocd.writeUInt32LE(offset, 16);
      return new Uint8Array(Buffer.concat([...chunks, cdBuf, eocd]));
    };
    const syntheticDocx = buildStoredZip([
      [
        "[Content_Types].xml",
        `<?xml version="1.0" encoding="UTF-8"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>`,
      ],
      [
        "_rels/.rels",
        `<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>`,
      ],
      [
        "word/document.xml",
        `<?xml version="1.0" encoding="UTF-8"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body><w:p><w:r><w:t>電子申請添付書類</w:t></w:r><w:r><w:ruby><w:rt><w:r><w:t>そらね</w:t></w:r></w:rt><w:rubyBase><w:r><w:t>空音</w:t></w:r></w:rubyBase></w:ruby></w:r></w:p></w:body></w:document>`,
      ],
    ]);
    const ooxmlAudit = JSON.parse(
      await wasmApi.auditOoxmlJson(syntheticDocx, { ...wasmOpts, filename: "attachment.docx" }),
    );
    assert.equal(ooxmlAudit.kind, "docx");
    assert.equal(ooxmlAudit.safe, true);
    const ooxmlInspected = JSON.parse(await wasmApi.inspectOoxmlJson(syntheticDocx, wasmOpts));
    assert.match(ooxmlInspected.extracted_text, /電子申請添付書類/);
    const ooxmlRendered = JSON.parse(await wasmApi.renderOoxmlHtmlJson(syntheticDocx, wasmOpts));
    assert.match(ooxmlRendered.document_html, /電子申請添付書類/);
    assert.match(
      ooxmlRendered.document_html,
      /<ruby class="ooxml-ruby"><rb>空音<\/rb><rp>\(<\/rp><rt>そらね<\/rt><rp>\)<\/rp><\/ruby>/,
    );
    assert.equal(ooxmlRendered.envelope?.output?.format, "strict-csp-html");
    const ooxmlIr = JSON.parse(await wasmApi.renderOoxmlIrJson(syntheticDocx, wasmOpts));
    assert.equal(ooxmlIr.envelope?.output?.format, "ir-json");

    // Verify @sorane/xml v1.0.0 Wasm APIs: font coverage, PII redaction, semantic diff, LTV request, and PDF APIs.
    assert.equal(typeof wasmApi.inspectPdfJson, "function");
    assert.equal(typeof wasmApi.auditPdfSecurityJson, "function");
    assert.equal(typeof wasmApi.renderPdfPagesSvgJson, "function");
    assert.equal(typeof wasmApi.verifyPdfSignaturesJson, "function");
    const fontCov = JSON.parse(
      await wasmApi.extractFontCoverageXmlJson(SAMPLE_ALLOWANCE_XML, wasmOpts),
    );
    assert.equal(typeof fontCov.total_chars, "number");
    assert.equal(fontCov.total_chars > 0, true);
    assert.equal(Array.isArray(fontCov.unique_codepoints_hex), true);

    const piiXml = `<?xml version="1.0" encoding="UTF-8"?><Notice><Title>PII Test</Title><Email>hanako@example.go.jp</Email></Notice>`;
    const redacted = JSON.parse(
      await wasmApi.redactDocumentJson(piiXml, { ...wasmOpts, mode: "pseudonymize" }),
    );
    assert.equal(redacted.pii_report?.total_findings, 1);
    assert.match(redacted.markdown, /\[EMAIL_1\]/);
    assert.doesNotMatch(redacted.markdown, /hanako@example\.go\.jp/);

    const diffRes = JSON.parse(
      await wasmApi.diffXmlJson(
        `<?xml version="1.0" encoding="UTF-8"?><Notice><Title>Before</Title></Notice>`,
        `<?xml version="1.0" encoding="UTF-8"?><Notice><Title>After</Title></Notice>`,
        wasmOpts,
      ),
    );
    assert.equal(diffRes.total_changes, 1);
    assert.equal(diffRes.changed_count, 1);

    const ltvReq = JSON.parse(
      await wasmApi.buildLtvUpgradeRequestJson(timestampFixtureBytes, wasmOpts),
    );
    assert.match(ltvReq.document_sha256 ?? "", /^[0-9a-f]{64}$/);
    assert.equal(typeof ltvReq.document_tsq_der_base64, "string");
    assert.equal(ltvReq.document_tsq_der_base64.length > 0, true);

    const cleanAudit = JSON.parse(await wasmApi.auditXmlSecurityJson(SAMPLE_CYCLONEDX, wasmOpts));
    assert.equal(cleanAudit.safe, true);
    assert.equal(cleanAudit.blocked_by_strict_parser, false);
    assert.deepEqual(cleanAudit.findings, []);

    const xxeAudit = JSON.parse(
      await wasmApi.auditXmlSecurityJson(
        '<?xml version="1.0"?><!DOCTYPE foo [<!ENTITY xxe SYSTEM "file:///etc/passwd">]><foo>&xxe;</foo>',
        wasmOpts,
      ),
    );
    assert.equal(xxeAudit.safe, false);
    assert.equal(xxeAudit.blocked_by_strict_parser, true);
    assert.equal(
      xxeAudit.findings.some((f: { code?: string }) => f.code === "external_entity_declaration"),
      true,
    );

    const formats = JSON.parse(await wasmApi.listFormatsJson({ views: bundledViews, ...wasmOpts }));
    assert.equal(Array.isArray(formats), true);
    for (const expectedId of [
      "site-allowance-view",
      "eegs-env-report",
      "ndl-dcndl",
      "pmda-icsr",
      "oecd-tax-exchange",
      "eu-eforms",
      "uncefact-cii",
      "akoma-ntoso",
      "moj-cadastral-map",
      "edinet-xbrl",
      "pmda-packins",
      "boring-log",
      "landxml",
      "gsi-gml",
      "plateau-citygml",
      "kml-gpx",
      "security-advisory-xml",
      "academic-publication-xml",
      "bim-ifc-xml",
      "data-catalog-xml",
      "auth-policy-xml",
      "office-xml",
      "web-feed-xml",
    ]) {
      assert.equal(
        formats.some((f: { id?: string }) => f.id === expectedId),
        true,
        `missing format ${expectedId}`,
      );
    }

    // Sites without any viewer page emit zero viewer assets and untouched _headers.
    rmSync(join(cwd, "content", "xml-viewer.md"));
    rmSync(join(cwd, "static", "viewer.html"));
    await runBuild({
      cwd,
      clean: true,
      config: mergeConfig({ build: { ...DEFAULT_CONFIG.build } }),
    });
    assert.equal(existsSync(join(cwd, "dist", "assets", "gov-xml-viewer")), false);
    const plainHeaders = readFileSync(join(cwd, "dist", "_headers"), "utf8");
    assert.doesNotMatch(plainHeaders, /wasm-unsafe-eval/);
  } finally {
    rmSync(cwd, { recursive: true, force: true });
  }
});

test("validateSiteContent validates build.viewer.gov_xml docs_url and path confinement", () => {
  const cwd = mkdtempSync(join(tmpdir(), "sites-gov-xml-viewer-validate-"));
  try {
    mkdirSync(join(cwd, "content"), { recursive: true });
    writeFileSync(
      join(cwd, "content", "index.md"),
      "---\ntype: article\ntitle: Home\ntimestamp: '2026-12-22'\n---\n\nHi.\n",
    );

    const badDocsUrl = mergeConfig({
      build: {
        ...DEFAULT_CONFIG.build,
        viewer: { gov_xml: { docs_url: "javascript:alert(1)" } },
      },
    });
    const r1 = validateSiteContent(cwd, badDocsUrl);
    assert.equal(r1.ok, false);
    assert.ok(
      r1.files
        .flatMap((f) => f.findings)
        .some((f) => /docs_url must be a valid https/.test(f.message)),
    );

    const badWasmDir = mergeConfig({
      build: {
        ...DEFAULT_CONFIG.build,
        viewer: { gov_xml: { wasm_dir: "../escape" } },
      },
    });
    const r2 = validateSiteContent(cwd, badWasmDir);
    assert.equal(r2.ok, false);
    assert.ok(
      r2.files.flatMap((f) => f.findings).some((f) => /inside the project/i.test(f.message)),
    );
    const badHelpUrl = mergeConfig({
      build: {
        ...DEFAULT_CONFIG.build,
        viewer: { gov_xml: { authenticity_help_url: "javascript:alert(1)" } },
      },
    });
    const r3 = validateSiteContent(cwd, badHelpUrl);
    assert.equal(r3.ok, false);
    assert.ok(
      r3.files.flatMap((f) => f.findings).some((f) => /authenticity_help_url/.test(f.message)),
    );
  } finally {
    rmSync(cwd, { recursive: true, force: true });
  }
});

test("gov-xml-viewer emits SHA-384 viewer-manifest.json, SRI head tags, fail-closed wasmIntegrity, and parses guide sample XML", async () => {
  const cwd = mkdtempSync(join(tmpdir(), "sites-gov-xml-viewer-integrity-"));
  try {
    mkdirSync(join(cwd, "content"), { recursive: true });
    writeFileSync(
      join(cwd, "content", "index.md"),
      "---\ntype: article\ntitle: Home\ntimestamp: '2026-12-29'\n---\n\nHome.\n",
    );
    writeFileSync(
      join(cwd, "content", "xml-viewer.md"),
      [
        "---",
        "type: article",
        "title: 公文書 XML ビューア",
        "timestamp: '2026-12-29'",
        "view: gov-xml-viewer",
        "---",
        "",
        "ガイド本文。",
      ].join("\n"),
    );

    const config = mergeConfig({
      site: { ...DEFAULT_CONFIG.site, lang: "ja", title: "空音" },
      build: {
        ...DEFAULT_CONFIG.build,
        diagrams: { enabled: false },
        viewer: {
          gov_xml: {
            enabled: true,
            authenticity_help_url: "viewer-authenticity.html",
          },
        },
      },
    });
    await runBuild({ cwd, config });

    const manifestPath = join(cwd, "dist", "assets", "gov-xml-viewer", "viewer-manifest.json");
    assert.equal(existsSync(manifestPath), true);
    const manifestBytes = readFileSync(manifestPath);
    const manifest = JSON.parse(manifestBytes.toString("utf8")) as {
      schema: string;
      viewer_id: string;
      wasm_file: string;
      wasm_sha384: string;
      files: Record<string, { bytes: number; sha384: string; sha256: string }>;
    };
    assert.equal(manifest.schema, "sorane-viewer-manifest/1");
    assert.equal(manifest.viewer_id, "@sorane/xml-viewer");
    assert.equal(manifest.wasm_file, "wasm/full/sorane_xml_bg.wasm");
    assert.match(manifest.wasm_sha384, /^sha384-[A-Za-z0-9+/]{64}$/);
    for (const rel of [
      "gov-xml-viewer.css",
      "gov-xml-viewer.mjs",
      "strict-embed-host.mjs",
      "wasm/loader.mjs",
      "wasm/full/sorane_xml.js",
      "wasm/full/sorane_xml_bg.wasm",
    ]) {
      assert.ok(manifest.files[rel], `viewer-manifest.json missing ${rel}`);
      assert.match(manifest.files[rel]!.sha384, /^sha384-[A-Za-z0-9+/]{64}$/);
    }

    const html = readFileSync(join(cwd, "dist", "xml-viewer.html"), "utf8");
    const { computeSha384Sri } = await import("../packages/core/src/viewer/viewer-integrity.ts");
    const expectedManifestSri = computeSha384Sri(manifestBytes);
    assert.ok(
      html.includes(
        `integrity="${manifest.files["gov-xml-viewer.css"]!.sha384}" crossorigin="anonymous"`,
      ),
    );
    assert.ok(
      html.includes(
        `integrity="${manifest.files["gov-xml-viewer.mjs"]!.sha384}" crossorigin="anonymous"`,
      ),
    );
    assert.ok(html.includes(`data-manifest-url="./assets/gov-xml-viewer/viewer-manifest.json"`));
    assert.ok(html.includes(`data-manifest-integrity="${expectedManifestSri}"`));
    assert.ok(html.includes(`data-authenticity-help-url="./viewer-authenticity.html"`));
    assert.ok(html.includes(`data-gxv-integrity-badge`));

    // Verify loader.mjs wasmIntegrity accepts valid SHA-384 and fails closed on tampered SHA-384.
    const loaderMod = await import(
      new URL(`file://${join(cwd, "dist", "assets", "gov-xml-viewer", "wasm", "loader.mjs")}`).href
    );
    const wasmBytes = readFileSync(
      join(cwd, "dist", "assets", "gov-xml-viewer", "wasm", "full", "sorane_xml_bg.wasm"),
    );
    await loaderMod.initXml({
      variant: "full",
      wasmBytes,
      wasmIntegrity: manifest.wasm_sha384,
    });
    const wrongSri = `sha384-${"A".repeat(64)}`;
    await assert.rejects(
      () => loaderMod.initXml({ variant: "full", wasmBytes, wasmIntegrity: wrongSri }),
      /SHA-384 integrity mismatch/,
    );

    // Verify the authenticity guide XML + xml_view v2 + XSLT sample renders cleanly through real Wasm.
    const guideXml = readFileSync(
      join(process.cwd(), "website/static/samples/sorane-viewer-authenticity-guide.xml"),
    );
    const guideView = JSON.parse(
      readFileSync(
        join(process.cwd(), "website/xml-catalog/sorane-viewer-authenticity-guide.json"),
        "utf8",
      ),
    );
    const guideXsl = readFileSync(
      join(process.cwd(), "website/xml-catalog/sorane-viewer-authenticity-guide.xsl"),
    );
    const inspected = JSON.parse(
      await loaderMod.inspectXmlWithViewsJson(guideXml, [guideView], {
        variant: "full",
        wasmBytes,
        wasmIntegrity: manifest.wasm_sha384,
      }),
    );
    assert.match(inspected.title, /WASM ビューア真正性/);
    const renderedForm = JSON.parse(
      await loaderMod.renderXmlWithXslWithViewsJson(guideXml, guideXsl, [guideView], {
        variant: "full",
        wasmBytes,
        wasmIntegrity: manifest.wasm_sha384,
      }),
    );
    assert.match(renderedForm.html, /4 層防御モデル/);
    assert.match(renderedForm.html, /soraneDocs/);
    assert.match(renderedForm.html, /XML\/ZIP\/PDF/);
  } finally {
    rmSync(cwd, { recursive: true, force: true });
  }
});

test("emitGovXmlViewerAssets forwards @sorane/xml wasm/manifest.json when present in wasm_dir", async () => {
  const cwd = mkdtempSync(join(tmpdir(), "sorane-gov-xml-wasm-manifest-"));
  try {
    mkdirSync(join(cwd, "content"), { recursive: true });
    mkdirSync(join(cwd, "custom-wasm", "full"), { recursive: true });
    writeFileSync(
      join(cwd, "custom-wasm", "loader.mjs"),
      "export async function initXml() { return {}; }\n",
    );
    writeFileSync(
      join(cwd, "custom-wasm", "full", "sorane_xml.js"),
      "export default async function() {}\n",
    );
    writeFileSync(
      join(cwd, "custom-wasm", "full", "sorane_xml_bg.wasm"),
      new Uint8Array([0x00, 0x61, 0x73, 0x6d]),
    );
    const upstreamManifest = JSON.stringify(
      { schema: "sorane-wasm-manifest/1", files: {} },
      null,
      2,
    );
    writeFileSync(join(cwd, "custom-wasm", "manifest.json"), upstreamManifest);

    writeFileSync(
      join(cwd, "content", "viewer.md"),
      "---\ntitle: Viewer\ntype: article\nview: gov-xml-viewer\n---\n\nViewer test.\n",
    );

    const cfg = mergeConfig({
      ...DEFAULT_CONFIG,
      build: {
        ...DEFAULT_CONFIG.build,
        content_dir: "content",
        out_dir: "dist",
        viewer: {
          gov_xml: {
            enabled: true,
            wasm_dir: "custom-wasm",
          },
        },
      },
    });
    await runBuild({ cwd, config: cfg });

    const emittedManifestPath = join(
      cwd,
      "dist",
      "assets",
      "gov-xml-viewer",
      "wasm",
      "manifest.json",
    );
    assert.equal(existsSync(emittedManifestPath), true);
    assert.equal(readFileSync(emittedManifestPath, "utf8"), upstreamManifest);
    const viewerManifest = JSON.parse(
      readFileSync(join(cwd, "dist", "assets", "gov-xml-viewer", "viewer-manifest.json"), "utf8"),
    ) as { files: Record<string, { sha384: string }> };
    assert.match(
      viewerManifest.files["wasm/manifest.json"]?.sha384 ?? "",
      /^sha384-[A-Za-z0-9+/]{64}$/,
    );
  } finally {
    rmSync(cwd, { recursive: true, force: true });
  }
});

test("gov-xml-viewer omits inline samples, supports help_url, and modular browser helpers work", async () => {
  const mountJa = buildGovXmlViewerMount("./", {
    lang: "ja",
    helpUrl: "xml-viewer-help.html",
  });
  assert.doesNotMatch(mountJa, /data-gxv-samples/);
  assert.match(mountJa, /data-help-url="\.\/xml-viewer-help\.html"/);
  assert.match(mountJa, /href="\.\/xml-viewer-help\.html"/);
  assert.match(mountJa, /使い方・サンプル案内/);

  const mountEn = buildGovXmlViewerMount("../", {
    lang: "en",
    helpUrl: "https://sorane.dev/xml-viewer-help.html",
  });
  assert.match(mountEn, /data-help-url="https:\/\/sorane\.dev\/xml-viewer-help\.html"/);
  assert.match(mountEn, /Help &amp; sample guide/);

  const unsafeMount = buildGovXmlViewerMount("./", {
    lang: "en",
    helpUrl: "javascript:alert(1)",
  });
  assert.doesNotMatch(unsafeMount, /data-help-url=/);

  const cwd = mkdtempSync(join(tmpdir(), "sorane-viewer-help-url-"));
  try {
    mkdirSync(join(cwd, "content"), { recursive: true });
    writeFileSync(
      join(cwd, "content", "index.md"),
      "---\ntype: article\ntitle: Home\ntimestamp: '2026-12-29'\n---\n\nHi.\n",
    );
    const badCfg = mergeConfig({
      build: {
        ...DEFAULT_CONFIG.build,
        viewer: { gov_xml: { help_url: "javascript:alert(1)" } },
      },
    });
    const res = validateSiteContent(cwd, badCfg);
    assert.equal(res.ok, false);
    assert.ok(
      res.files
        .flatMap((f) => f.findings)
        .some((f) => /build\.viewer\.gov_xml\.help_url/.test(f.message)),
    );
  } finally {
    rmSync(cwd, { recursive: true, force: true });
  }

  const viewerBundle = readFileSync(
    join(process.cwd(), "packages/core/assets/gov-xml-viewer/gov-xml-viewer.mjs"),
    "utf8",
  );
  assert.doesNotMatch(viewerBundle, /const SAMPLES\s*=/);
  assert.doesNotMatch(viewerBundle, /data-gxv-sample/);

  const integrity = await import("../packages/core/src/viewer/browser/integrity.ts");
  assert.equal(integrity.isZipBytes(new Uint8Array([0x50, 0x4b, 0x03, 0x04])), true);
  assert.equal(integrity.isZipBytes(new Uint8Array([0x3c, 0x3f]), "archive.zip"), true);
  assert.equal(integrity.isZipBytes(new Uint8Array([0x3c, 0x3f]), "doc.xml"), false);
  assert.equal(integrity.formatBytes(512), "512 B");
  assert.equal(integrity.formatBytes(2048), "2.0 KiB");
  assert.equal(integrity.formatBytes(2 * 1024 * 1024), "2.00 MiB");
  assert.equal(integrity.baseStem("notice.xml"), "notice");
  assert.equal(integrity.baseStem(""), "document");
  const sampleBytes = new TextEncoder().encode("sorane-viewer");
  const b64 = integrity.bytesToBase64Local(sampleBytes);
  assert.deepEqual(integrity.decodeBase64Bytes(b64), sampleBytes);
  const sri = await integrity.computeSha384SriBrowser(sampleBytes);
  assert.match(sri, integrity.SHA384_SRI_RE);
  assert.match(integrity.formatShortSri(sri), /^sha384-.+….+$/);
  assert.equal(integrity.formatShortSri("short"), "short");

  const origFetch = globalThis.fetch;
  try {
    globalThis.fetch = (async () =>
      new Response(sampleBytes, { status: 200 })) as unknown as typeof fetch;
    const fetched = await integrity.fetchVerifiedBytes("https://example.test/a.wasm", sri, "wasm");
    assert.deepEqual(fetched, sampleBytes);

    await assert.rejects(
      integrity.fetchVerifiedBytes("https://example.test/a.wasm", "sha256-bad", "wasm"),
      /Invalid expected SHA-384 SRI/,
    );
    await assert.rejects(
      integrity.fetchVerifiedBytes(
        "https://example.test/a.wasm",
        `sha384-${"A".repeat(64)}`,
        "wasm",
      ),
      /SHA-384 mismatch/,
    );
    globalThis.fetch = (async () =>
      new Response("missing", { status: 404 })) as unknown as typeof fetch;
    await assert.rejects(
      integrity.fetchVerifiedBytes("https://example.test/a.wasm", sri, "wasm"),
      /HTTP 404/,
    );
  } finally {
    globalThis.fetch = origFetch;
  }

  const sanitize = await import("../packages/core/src/viewer/browser/sanitize.ts");
  assert.equal(sanitize.isSafeViewerUrl("#section", false), true);
  assert.equal(sanitize.isSafeViewerUrl("https://sorane.dev/", false), false);
  assert.equal(sanitize.isSafeViewerUrl("https://sorane.dev/", true), true);
  assert.equal(sanitize.isSafeViewerUrl("//evil.example/x", true), false);
  assert.equal(sanitize.isSafeViewerUrl("javascript:alert(1)", true), false);
  assert.equal(sanitize.isSafeViewerUrl("/relative/path", true), true);
  assert.equal(sanitize.isSameOriginViewerUrl("https://example.test/a"), true);

  const { STRINGS } = await import("../packages/core/src/viewer/browser/strings.ts");
  assert.match(STRINGS.ja.loadedSummary("a.xml", "xml", ""), /a\.xml/);
  assert.match(STRINGS.en.loadedSummary("a.xml", "xml", "ok"), /ok/);
  assert.match(STRINGS.ja.sigVerified(1, 1), /タイムスタンプ/);
  assert.match(STRINGS.en.sigVerified(1, 0), /integrity OK/);
  assert.match(STRINGS.ja.cdrActions(1, 2, true), /署名無効化/);
  assert.match(STRINGS.en.cdrActions(1, 0, false), /stripped 1/);
  assert.match(STRINGS.ja.viewMatched({ status: "unique", id: "v1" }), /v1/);
  assert.match(STRINGS.en.viewMatched({ status: "multiple", ids: ["v1", "v2"] }), /v1, v2/);
  assert.equal(STRINGS.en.viewMatched({ status: "none" }), "");
});
