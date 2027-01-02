import assert from "node:assert/strict";
import {
  mkdtempSync,
  mkdirSync,
  readFileSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, test } from "node:test";
import vm from "node:vm";
import { deflateRawSync } from "node:zlib";
import rehypeParse from "rehype-parse";
import rehypeStringify from "rehype-stringify";
import { unified } from "unified";
import { pandocToHtml } from "../packages/core/src/ast/pandoc-to-html.ts";
import {
  extractUrlsFromC2paSettings,
  resolveC2paCredentials,
  signRasterWithC2pa,
  validateC2paTsaUrl,
} from "../packages/core/src/c2pa-pass.ts";
import {
  hasUnsafeCssUrl,
  sanitizeCssText,
  sanitizeSvgMarkup,
} from "../packages/core/src/diagrams/compile-mermaid.ts";
import { rehypeNativeFences } from "../packages/core/src/diagrams/rehype-native-fences.ts";
import { prepareHtmlForPdf } from "../packages/core/src/export/pdf-html.ts";
import { escapeXml } from "../packages/core/src/html-escape.ts";
import {
  parseWebhookAllowedOrigins,
  validateWebhookEndpointUrl,
} from "../packages/admin-worker/src/publish-webhooks.ts";
import {
  assertSafeOfficeArchive,
  decodeOfficeBase64,
} from "../packages/ssg-worker/src/draft-input.ts";
import { C2PA_TEST_CERT, C2PA_TEST_KEY } from "./_c2pa-fixture.ts";

interface ZipEntrySpec {
  readonly name: string;
  readonly data: Uint8Array;
  readonly method?: 0 | 8;
  readonly versionMadeBy?: number;
  readonly externalAttrs?: number;
}

function buildZip(entries: readonly ZipEntrySpec[]): Uint8Array {
  const localChunks: Uint8Array[] = [];
  const cdChunks: Uint8Array[] = [];
  let offset = 0;

  for (const entry of entries) {
    const nameBytes = new TextEncoder().encode(entry.name);
    const method = entry.method ?? 0;
    const payload = method === 8 ? new Uint8Array(deflateRawSync(entry.data)) : entry.data;

    const lfh = new Uint8Array(30 + nameBytes.length);
    const lfhView = new DataView(lfh.buffer);
    lfhView.setUint32(0, 0x04034b50, true);
    lfhView.setUint16(4, 20, true);
    lfhView.setUint16(6, 0, true);
    lfhView.setUint16(8, method, true);
    lfhView.setUint32(18, payload.length, true);
    lfhView.setUint32(22, entry.data.length, true);
    lfhView.setUint16(26, nameBytes.length, true);
    lfh.set(nameBytes, 30);

    const cdh = new Uint8Array(46 + nameBytes.length);
    const cdhView = new DataView(cdh.buffer);
    cdhView.setUint32(0, 0x02014b50, true);
    cdhView.setUint16(4, entry.versionMadeBy ?? 20, true);
    cdhView.setUint16(6, 20, true);
    cdhView.setUint16(8, 0, true);
    cdhView.setUint16(10, method, true);
    cdhView.setUint32(20, payload.length, true);
    cdhView.setUint32(24, entry.data.length, true);
    cdhView.setUint16(28, nameBytes.length, true);
    cdhView.setUint32(38, (entry.externalAttrs ?? 0) >>> 0, true);
    cdhView.setUint32(42, offset, true);
    cdh.set(nameBytes, 46);

    localChunks.push(lfh, payload);
    cdChunks.push(cdh);
    offset += lfh.length + payload.length;
  }

  const cdOffset = offset;
  const cdSize = cdChunks.reduce((sum, c) => sum + c.length, 0);
  const eocd = new Uint8Array(22);
  const eocdView = new DataView(eocd.buffer);
  eocdView.setUint32(0, 0x06054b50, true);
  eocdView.setUint16(8, entries.length, true);
  eocdView.setUint16(10, entries.length, true);
  eocdView.setUint32(12, cdSize, true);
  eocdView.setUint32(16, cdOffset, true);

  const all = [...localChunks, ...cdChunks, eocd];
  const total = all.reduce((sum, c) => sum + c.length, 0);
  const out = new Uint8Array(total);
  let pos = 0;
  for (const chunk of all) {
    out.set(chunk, pos);
    pos += chunk.length;
  }
  return out;
}

describe("security audit fixes regressions", () => {
  test("1. CSS backslash-escape bypass, image-set(), and src() are blocked across core, mermaid-loader, and gov-xml-viewer", () => {
    // Core helpers (used by compile-mermaid & rehype-native-fences)
    assert.equal(hasUnsafeCssUrl("background: u\\72 l(https://evil.example/x)"), true);
    assert.equal(hasUnsafeCssUrl('background: image-set("https://evil.example/x" 1x)'), true);
    assert.equal(hasUnsafeCssUrl('background: src("https://evil.example/x")'), true);
    assert.equal(hasUnsafeCssUrl("fill: u/*c*/rl(https://evil.example/x)"), true);
    assert.equal(hasUnsafeCssUrl("fill: url(#grad-1)"), false);
    assert.equal(hasUnsafeCssUrl("color: #222; font-weight: bold"), false);

    const cleanedCss = sanitizeCssText(
      '@\\69 mport "https://evil.example/a.css"; .a { background: u\\72 l(https://evil.example/b); content: image-set("https://evil.example/c" 1x); mask: src("https://evil.example/d"); fill: url(#ok); }',
    );
    assert.doesNotMatch(cleanedCss, /evil\.example/i);
    assert.doesNotMatch(cleanedCss, /@import/i);
    assert.doesNotMatch(cleanedCss, /image-set/i);
    assert.doesNotMatch(cleanedCss, /(?<![a-z0-9_-])src\s*\(/i);
    assert.match(cleanedCss, /url\(#ok\)/);

    // Client-side sorane-mermaid-loader.mjs
    const loaderSrc = readFileSync(
      join(process.cwd(), "packages/core/assets/default-theme/diagrams/sorane-mermaid-loader.mjs"),
      "utf8",
    );
    const loaderFnSrc = loaderSrc.slice(
      loaderSrc.indexOf("function hasUnsafeCssUrl"),
      loaderSrc.indexOf("function isSafeSvgHref"),
    );
    const loaderCtx = vm.createContext({});
    vm.runInContext(
      `${loaderFnSrc}\nglobalThis.hasUnsafeCssUrl = hasUnsafeCssUrl; globalThis.sanitizeSvgStyleText = sanitizeSvgStyleText;`,
      loaderCtx,
    );
    const loaderHasUnsafe = loaderCtx.hasUnsafeCssUrl as (v: string) => boolean;
    const loaderSanitizeCss = loaderCtx.sanitizeSvgStyleText as (v: string) => string;
    assert.equal(loaderHasUnsafe("background: u\\72 l(https://evil.example/x)"), true);
    assert.equal(loaderHasUnsafe('background: image-set("https://evil.example/x" 1x)'), true);
    assert.equal(loaderHasUnsafe('background: src("https://evil.example/x")'), true);
    assert.equal(loaderHasUnsafe("fill: url(#marker-1)"), false);
    assert.doesNotMatch(
      loaderSanitizeCss(".x { background: u\\72 l(https://evil.example/x); }"),
      /evil\.example/i,
    );

    // Client-side gov-xml-viewer.mjs
    const viewerSrc = readFileSync(
      join(process.cwd(), "packages/core/assets/gov-xml-viewer/gov-xml-viewer.mjs"),
      "utf8",
    );
    const viewerBlock = viewerSrc.slice(
      viewerSrc.indexOf("const VIEWER_SVG_URL_PRESENTATION_ATTRS"),
      viewerSrc.indexOf("/** Belt-and-suspenders DOM sanitizer"),
    );
    const viewerCtx = vm.createContext({});
    vm.runInContext(
      `${viewerBlock}\nglobalThis.ATTRS = VIEWER_SVG_URL_PRESENTATION_ATTRS; globalThis.isSafe = isSafeSvgPresentationValue;`,
      viewerCtx,
    );
    assert.equal((viewerCtx.ATTRS as Set<string>).has("marker"), true);
    const isSafePres = viewerCtx.isSafe as (v: string) => boolean;
    assert.equal(isSafePres("u\\72 l(https://evil.example/x)"), false);
    assert.equal(isSafePres("u/*x*/rl(https://evil.example/x)"), false);
    assert.equal(isSafePres('image-set("https://evil.example/x" 1x)'), false);
    assert.equal(isSafePres('src("https://evil.example/x")'), false);
    assert.equal(isSafePres("url(#arrow-1)"), true);
    assert.equal(isSafePres("#123456"), true);
  });

  test("2. Parser-based sanitizeSvgMarkup blocks namespace-prefixed tags, entity-encoded URLs, external use/image, foreignObject, and unsafe styles", () => {
    const maliciousSvg = [
      '<?xml version="1.0"?>',
      '<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" onload = "alert(1)" svg:onload="alert(2)" viewBox="0 0 100 100">',
      "<svg:script>alert(3)</svg:script>",
      '<xhtml:script xmlns:xhtml="http://www.w3.org/1999/xhtml">alert(4)</xhtml:script>',
      '<svg:set attributeName="onbegin" to="alert(5)"/>',
      '<svg:animate attributeName="href" to="javascript:alert(6)"/>',
      "<listener event='load' handler='#h'/>",
      "<foreignObject><div onclick='alert(7)'><script>alert(8)</script></div></foreignObject>",
      '<use href="https://evil.example/x.svg#icon"/>',
      '<use xlink:href="https://evil.example/y.svg#icon"/>',
      '<use href="#local-icon"/>',
      '<image href="https://evil.example/tracker.png"/>',
      '<image href="data:image/svg+xml;base64,PHN2Zy8+"/>',
      '<image href="data:image/png;base64,iVBORw0KGgo="/>',
      '<a href="&#x6a;avascript:alert(9)" xlink:href="&#106;&#97;vascript&#58;alert(10)">bad</a>',
      '<a href="https://safe.example/doc">ok</a>',
      '<rect width="10" height="10" style="background: u\\72 l(https://evil.example/css)" marker="url(https://evil.example/m)"/>',
      '<style>.x { background: u\\72 l(https://evil.example/s); fill: url(#grad); }</style>',
      "<title><script>alert(11)</script>Diagram</title>",
      "</svg>",
    ].join("");

    const clean = sanitizeSvgMarkup(maliciousSvg);
    assert.doesNotMatch(clean, /script/i);
    assert.doesNotMatch(clean, /onload/i);
    assert.doesNotMatch(clean, /svg:set|svg:animate|listener|foreignObject/i);
    assert.doesNotMatch(clean, /javascript:/i);
    assert.doesNotMatch(clean, /evil\.example/i);
    assert.doesNotMatch(clean, /data:image\/svg\+xml/i);
    assert.match(clean, /<use href="#local-icon"/);
    assert.match(clean, /data:image\/png;base64,iVBORw0KGgo=/);
    assert.match(clean, /href="https:\/\/safe\.example\/doc"/);
    assert.match(clean, /url\(#grad\)/);
    assert.match(clean, /viewBox="0 0 100 100"/);
  });

  test("3. ssg-worker OOXML validation rejects Unix symlinks/special files and inspects .vml, .svg, declared XML content types, and XML-sniffed entries", async () => {
    const okTypes = new TextEncoder().encode("<Types/>");

    // 3a. Unix symlink entry
    const symlinkZip = buildZip([
      { name: "[Content_Types].xml", data: okTypes },
      {
        name: "word/link.txt",
        data: new TextEncoder().encode("/etc/passwd"),
        versionMadeBy: (3 << 8) | 20,
        externalAttrs: (0o120777 << 16) >>> 0,
      },
    ]);
    await assert.rejects(() => assertSafeOfficeArchive(symlinkZip), /invalid_content_draft/);

    // 3b. Unix FIFO / special file type
    const fifoZip = buildZip([
      { name: "[Content_Types].xml", data: okTypes },
      {
        name: "word/pipe.dat",
        data: new Uint8Array(),
        versionMadeBy: (3 << 8) | 20,
        externalAttrs: (0o010644 << 16) >>> 0,
      },
    ]);
    assert.throws(() => decodeOfficeBase64(Buffer.from(fifoZip).toString("base64")), /invalid_content_draft/);

    // 3c. Regular Unix file + safe binary PNG is allowed
    const pngBytes = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00]);
    const validUnixZip = buildZip([
      { name: "[Content_Types].xml", data: okTypes, method: 8 },
      {
        name: "word/media/pic.png",
        data: pngBytes,
        method: 8,
        versionMadeBy: (3 << 8) | 20,
        externalAttrs: (0o100644 << 16) >>> 0,
      },
    ]);
    await assert.doesNotReject(() => assertSafeOfficeArchive(validUnixZip));

    // 3d. XXE in .vml and .svg (deflated)
    const xxePayload = new TextEncoder().encode(
      '<?xml version="1.0"?><!DOCTYPE a [<!ENTITY x SYSTEM "file:///etc/passwd">]><svg/>',
    );
    const vmlZip = buildZip([
      { name: "[Content_Types].xml", data: okTypes, method: 8 },
      { name: "word/drawings/vmlDrawing1.vml", data: xxePayload, method: 8 },
    ]);
    await assert.rejects(() => assertSafeOfficeArchive(vmlZip), /invalid_content_draft/);

    const svgZip = buildZip([
      { name: "[Content_Types].xml", data: okTypes, method: 8 },
      { name: "word/media/icon.svg", data: xxePayload, method: 8 },
    ]);
    await assert.rejects(() => assertSafeOfficeArchive(svgZip), /invalid_content_draft/);

    // 3e. Entry declared with XML content type in [Content_Types].xml (arbitrary extension)
    const ctWithCustomXml = new TextEncoder().encode(
      '<Types><Override PartName="/word/custom.part" ContentType="application/xml"/></Types>',
    );
    const customPartZip = buildZip([
      { name: "[Content_Types].xml", data: ctWithCustomXml, method: 8 },
      {
        name: "word/custom.part",
        data: new TextEncoder().encode('<root><!DOCTYPE x [<!ENTITY e "1">]></root>'),
        method: 8,
      },
    ]);
    await assert.rejects(() => assertSafeOfficeArchive(customPartZip), /invalid_content_draft/);

    // 3f. Disguised XML in arbitrary binary-looking extension detected by leading bytes
    const disguisedZip = buildZip([
      { name: "[Content_Types].xml", data: okTypes, method: 8 },
      {
        name: "word/media/payload.dat",
        data: new TextEncoder().encode('  \n<?xml version="1.0"?><!DOCTYPE x [<!ENTITY a "b">]><x/>'),
        method: 8,
      },
    ]);
    await assert.rejects(() => assertSafeOfficeArchive(disguisedZip), /invalid_content_draft/);

    // 3g. XInclude (2001/2003), undeclared UTF-7, xml-stylesheet PI, external xml:base, active XLink, external schemaLocation
    const hostileXmlPayloads: ReadonlyArray<{ label: string; name: string; payload: string }> = [
      {
        label: "XInclude 2001",
        name: "word/document.xml",
        payload: '<w:document xmlns:xi="http://www.w3.org/2001/XInclude"><xi:include href="file:///etc/passwd"/></w:document>',
      },
      {
        label: "XInclude 2003 custom prefix",
        name: "word/document.xml",
        payload: '<w:document xmlns:x="http://www.w3.org/2003/XInclude"><x:include href="file:///etc/passwd"/></w:document>',
      },
      {
        label: "undeclared UTF-7 BOM in XML",
        name: "word/document.xml",
        payload: '+/v8+ADw-!DOCTYPE a [<!ENTITY x SYSTEM "file:///etc/passwd">]+AD4-',
      },
      {
        label: "disguised UTF-7 in binary extension",
        name: "word/media/blob.dat",
        payload: '  +ADw-!DOCTYPE a [<!ENTITY x SYSTEM "file:///etc/passwd">]+AD4-',
      },
      {
        label: "xml-stylesheet PI",
        name: "word/document.xml",
        payload: '<?xml version="1.0"?><?xml-stylesheet type="text/xsl" href="http://evil.invalid/a.xsl"?><w:document/>',
      },
      {
        label: "external xml:base",
        name: "word/document.xml",
        payload: '<w:document xml:base="http&#x3a;//169.254.169.254/latest/"/>',
      },
      {
        label: "active XLink onLoad",
        name: "word/document.xml",
        payload: '<w:document xmlns:xlink="http://www.w3.org/1999/xlink" xlink:href="http://evil.invalid/" xlink:actuate="onLoad"/>',
      },
      {
        label: "external xsi:schemaLocation",
        name: "word/document.xml",
        payload: '<w:document xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" xsi:schemaLocation="urn:example https://evil.invalid/a.xsd"/>',
      },
    ];
    for (const tc of hostileXmlPayloads) {
      const zip = buildZip([
        { name: "[Content_Types].xml", data: okTypes, method: 8 },
        { name: tc.name, data: new TextEncoder().encode(tc.payload), method: 8 },
      ]);
      await assert.rejects(
        () => assertSafeOfficeArchive(zip),
        /invalid_content_draft/,
        `expected rejection for ${tc.label}`,
      );
    }
  });

  test("4. pandocToHtml propagates strict opts into Table cells and Note inlines and tightens RawBlock", () => {
    const html = pandocToHtml(
      {
        "pandoc-api-version": [1, 23, 0, 1],
        meta: {},
        blocks: [
          // RawBlock inside Table cell
          {
            t: "Table",
            c: [
              ["", [], []],
              [null, []],
              [["AlignDefault", "ColWidthDefault"]],
              [["", [], []], []],
              [
                [
                  ["", [], []],
                  0,
                  [],
                  [
                    [
                      ["", [], []],
                      [
                        [
                          ["", [], []],
                          "AlignDefault",
                          1,
                          1,
                          [
                            {
                              t: "RawBlock",
                              c: ["html", '<div onclick="alert(1)">table-xss</div>'],
                            },
                          ],
                        ],
                      ],
                    ],
                  ],
                ],
              ],
              [["", [], []], []],
            ],
          },
          // RawBlock inside inline Note
          {
            t: "Para",
            c: [
              { t: "Str", c: "text" },
              {
                t: "Note",
                c: [
                  {
                    t: "RawBlock",
                    c: ["html", '<div><script>alert("note")</script></div>'],
                  },
                ],
              },
            ],
          },
          // Tightened RawBlock tags & attrs
          { t: "RawBlock", c: ["html", '<div><img srcset="https://evil.example/a 1x"></div>'] },
          { t: "RawBlock", c: ["html", '<div background="https://evil.example/bg">x</div>'] },
          { t: "RawBlock", c: ["html", '<div><a ping="https://evil.example/p">x</a></div>'] },
          { t: "RawBlock", c: ["html", '<div poster="https://evil.example/p">x</div>'] },
          { t: "RawBlock", c: ["html", '<div><fencedframe src="https://evil.example"></fencedframe></div>'] },
          { t: "RawBlock", c: ["html", '<div><body onload="alert(1)">x</body></div>'] },
          // Safe RawBlock still works
          { t: "RawBlock", c: ["html", '<div class="note"><p>Safe raw block</p></div>'] },
        ],
      },
      { sanitize: "strict" },
    );

    assert.doesNotMatch(html, /table-xss|onclick|<script|srcset|background=|ping=|poster=|fencedframe|<body/i);
    assert.match(html, /Safe raw block/);
  });

  test("5. rehypeNativeFences strips srcset/poster/background/ping and enforces strict iframe sandbox allowlist", async () => {
    const fences = new Map<string, string>([
      [
        "fence-unsafe",
        [
          '<div background="https://evil.example/bg" style="background: u\\72 l(https://evil.example/css)">',
          '<img src="/ok.png" srcset="https://evil.example/x 2x">',
          '<a href="https://example.com" ping="https://evil.example/ping">link</a>',
          '<video poster="https://evil.example/poster.png"></video>',
          '<iframe sandbox="allow-popups" src="https://example.com/a"></iframe>',
          '<iframe sandbox="allow-forms" src="https://example.com/b"></iframe>',
          '<iframe sandbox="allow-popups-to-escape-sandbox" src="https://example.com/c"></iframe>',
          '<iframe sandbox="" srcdoc="<p>Allowed</p>"></iframe>',
          "</div>",
        ].join(""),
      ],
    ]);

    const out = String(
      await unified()
        .use(rehypeParse, { fragment: true })
        .use(rehypeNativeFences(fences))
        .use(rehypeStringify)
        .process("<pre><code>fence-unsafe</code></pre>"),
    );

    assert.doesNotMatch(out, /srcset|poster|background=|ping=|evil\.example/i);
    assert.doesNotMatch(out, /allow-popups|allow-forms/i);
    assert.match(out, /<iframe\b[^>]*sandbox=""[^>]*srcdoc=/);
  });

  test("6. C2PA confines sorane.yaml paths to cwd, allows env paths, and enforces TSA/settings SSRF defense", async (t) => {
    const root = mkdtempSync(join(tmpdir(), "sorane-c2pa-confine-"));
    const outside = mkdtempSync(join(tmpdir(), "sorane-c2pa-outside-"));
    t.after(() => {
      rmSync(root, { recursive: true, force: true });
      rmSync(outside, { recursive: true, force: true });
    });

    const outCert = join(outside, "cert.pem");
    const outKey = join(outside, "key.pem");
    const outSettings = join(outside, "settings.toml");
    writeFileSync(outCert, readFileSync(C2PA_TEST_CERT));
    writeFileSync(outKey, readFileSync(C2PA_TEST_KEY));
    writeFileSync(outSettings, '[signer.local]\nalg = "es256"\n');

    // Out-of-tree config paths must be rejected
    assert.throws(
      () =>
        resolveC2paCredentials(
          { enabled: true, certificate_path: outCert, private_key_path: outKey },
          root,
        ),
      /escapes project root/i,
    );
    assert.throws(
      () =>
        resolveC2paCredentials(
          { enabled: true, settings_path: outSettings },
          root,
        ),
      /escapes project root/i,
    );

    // Symlink inside cwd pointing outside must be rejected
    mkdirSync(join(root, "certs"), { recursive: true });
    symlinkSync(outCert, join(root, "certs", "link-cert.pem"));
    writeFileSync(join(root, "certs", "key.pem"), readFileSync(C2PA_TEST_KEY));
    assert.throws(
      () =>
        resolveC2paCredentials(
          {
            enabled: true,
            certificate_path: "certs/link-cert.pem",
            private_key_path: "certs/key.pem",
          },
          root,
        ),
      /escapes project root/i,
    );

    // In-tree config paths work
    writeFileSync(join(root, "certs", "cert.pem"), readFileSync(C2PA_TEST_CERT));
    const inTree = resolveC2paCredentials(
      {
        enabled: true,
        certificate_path: "certs/cert.pem",
        private_key_path: "certs/key.pem",
      },
      root,
    );
    assert.ok(inTree !== null);

    // Out-of-tree env var paths remain allowed
    const prevCert = process.env.SORANE_C2PA_CERT;
    const prevKey = process.env.SORANE_C2PA_KEY;
    process.env.SORANE_C2PA_CERT = outCert;
    process.env.SORANE_C2PA_KEY = outKey;
    try {
      const fromEnv = resolveC2paCredentials({ enabled: true }, root);
      assert.ok(fromEnv !== null);
      assert.equal(fromEnv.signCert, outCert);
      assert.equal(fromEnv.privateKey, outKey);
    } finally {
      if (prevCert === undefined) delete process.env.SORANE_C2PA_CERT;
      else process.env.SORANE_C2PA_CERT = prevCert;
      if (prevKey === undefined) delete process.env.SORANE_C2PA_KEY;
      else process.env.SORANE_C2PA_KEY = prevKey;
    }

    // TSA SSRF validation (direct tsaUrl, DNS rebinding to private IP, and settings_path bypass)
    const inputPng = join(root, "in.png");
    const outputPng = join(root, "out.png");
    writeFileSync(inputPng, Buffer.from("PNG"));

    const httpTsa = signRasterWithC2pa(inputPng, outputPng, {
      binary: "__sorane_no_such_c2patool__",
      createIntent: "digitalCapture",
      credentials: {
        signCert: inTree.signCert,
        privateKey: inTree.privateKey,
        tsaUrl: "http://tsa.example.com/rfc3161",
      },
    });
    assert.equal(httpTsa.ok, false);
    assert.match(httpTsa.message ?? "", /https/i);

    const dnsRebindTsa = signRasterWithC2pa(inputPng, outputPng, {
      binary: "__sorane_no_such_c2patool__",
      createIntent: "digitalCapture",
      credentials: {
        signCert: inTree.signCert,
        privateKey: inTree.privateKey,
        tsaUrl: "https://rebind.example/rfc3161",
      },
      tsaDnsLookup: () => ["127.0.0.1"],
    });
    assert.equal(dnsRebindTsa.ok, false);
    assert.match(dnsRebindTsa.message ?? "", /blocked C2PA TSA address/i);

    const evilSettings = join(root, "evil-settings.toml");
    writeFileSync(
      evilSettings,
      '[signer.local]\nalg = "es256"\ntsa_url = "https://169.254.169.254/latest/meta-data/"\n',
    );
    assert.deepEqual(extractUrlsFromC2paSettings(readFileSync(evilSettings, "utf8")), [
      "https://169.254.169.254/latest/meta-data/",
    ]);
    const settingsSsrf = signRasterWithC2pa(inputPng, outputPng, {
      binary: "__sorane_no_such_c2patool__",
      createIntent: "digitalCapture",
      credentials: {
        signCert: inTree.signCert,
        privateKey: inTree.privateKey,
        settingsPath: evilSettings,
      },
    });
    assert.equal(settingsSsrf.ok, false);
    assert.match(settingsSsrf.message ?? "", /blocked C2PA TSA host/i);

    await assert.rejects(() => validateC2paTsaUrl("https://169.254.169.254/tsa"), /blocked/i);
    await assert.rejects(() => validateC2paTsaUrl("https://localhost/tsa"), /blocked/i);
  });

  test("7. search.mjs validates result.url with safeUrl() before assigning a.href", () => {
    const searchSrc = readFileSync(
      join(process.cwd(), "packages/search/assets/search.mjs"),
      "utf8",
    );
    assert.match(searchSrc, /const href = safeUrl\(result\.url\)/);
    assert.doesNotMatch(searchSrc, /a\.href\s*=\s*result\.url/);

    const fnStart = searchSrc.indexOf("function safeUrl(");
    const fnEnd = searchSrc.indexOf("function setup(");
    const ctx = vm.createContext({
      URL,
      document: { baseURI: "https://site.example/docs/search.html" },
    });
    vm.runInContext(`${searchSrc.slice(fnStart, fnEnd)}\nglobalThis.safeUrl = safeUrl;`, ctx);
    const safeUrl = ctx.safeUrl as (raw: string) => string | null;

    assert.equal(safeUrl("javascript:alert(1)"), null);
    assert.equal(safeUrl("data:text/html,<script>alert(1)</script>"), null);
    assert.equal(safeUrl("//evil.example/x"), null);
    assert.equal(safeUrl("https://evil.example/x"), null);
    assert.equal(safeUrl("https://site.example/page.html#sec"), "https://site.example/page.html#sec");
    assert.equal(safeUrl("/page.html"), "https://site.example/page.html");
  });

  test("8. pdf-html strips self-closing scripts & always prepends PRINT_CSP_META, and escapeXml escapes single quotes", () => {
    const html = [
      "<!doctype html><html><head>",
      '<meta http-equiv="Content-Security-Policy" content="script-src \'unsafe-inline\'">',
      '<link rel="stylesheet" href="./assets/main.css">',
      '<script src="./evil.js" />',
      "</head><body><p>Mentions http-equiv=\"Content-Security-Policy\" in text</p></body></html>",
    ].join("\n");
    const out = prepareHtmlForPdf(html);
    assert.doesNotMatch(out, /<script/i);
    assert.match(out, /<head>\n<meta http-equiv="Content-Security-Policy" content="default-src 'self' data:; script-src 'none';/);

    assert.equal(escapeXml(`a'b"c<d>e&f`), "a&#39;b&quot;c&lt;d&gt;e&amp;f");
  });

  test("9. validateWebhookEndpointUrl enforces optional WEBHOOK_ALLOWED_ORIGINS allowlist strictly and fails closed on malformed allowlists", () => {
    // Backwards-compatible when unset/empty/whitespace
    assert.equal(parseWebhookAllowedOrigins(undefined), null);
    assert.equal(parseWebhookAllowedOrigins(""), null);
    assert.equal(parseWebhookAllowedOrigins("  ,  "), null);
    assert.equal(
      validateWebhookEndpointUrl("https://hooks.example.org/sorane"),
      "https://hooks.example.org/sorane",
    );
    assert.equal(
      validateWebhookEndpointUrl("https://hooks.example.org/sorane", ""),
      "https://hooks.example.org/sorane",
    );

    // Allowlisted origins pass (including explicit default :443 port and arbitrary path/query)
    const allowlist = "https://hooks.example.org, https://hub.example.net";
    assert.deepEqual(
      [...(parseWebhookAllowedOrigins(allowlist) ?? [])],
      ["https://hooks.example.org", "https://hub.example.net"],
    );
    assert.equal(
      validateWebhookEndpointUrl("https://hooks.example.org/ingest?v=1", allowlist),
      "https://hooks.example.org/ingest?v=1",
    );
    assert.equal(
      validateWebhookEndpointUrl("https://hooks.example.org:443/ingest", allowlist),
      "https://hooks.example.org/ingest",
    );
    assert.equal(
      validateWebhookEndpointUrl("https://hub.example.net/websub", allowlist),
      "https://hub.example.net/websub",
    );

    // Non-allowlisted origins & subdomain/suffix spoofs are rejected
    for (const disallowed of [
      "https://evil.example.org/ingest",
      "https://hooks.example.org.evil.example/ingest",
      "https://sub.hooks.example.org/ingest",
    ]) {
      assert.throws(
        () => validateWebhookEndpointUrl(disallowed, allowlist),
        /webhook_origin_not_allowed/,
      );
    }

    // Fail-closed when non-empty allowlist contains only invalid/non-canonical/non-HTTPS/blocked entries
    for (const badAllowlist of [
      "http://hooks.example.org",
      "https://hooks.example.org/",
      "https://hooks.example.org/path",
      "https://127.0.0.1",
      "*",
    ]) {
      const parsed = parseWebhookAllowedOrigins(badAllowlist);
      assert.ok(parsed !== null && parsed.size === 0, `expected empty fail-closed set for ${badAllowlist}`);
      assert.throws(
        () => validateWebhookEndpointUrl("https://hooks.example.org/ingest", badAllowlist),
        /webhook_origin_not_allowed/,
      );
    }

    // SSRF & protocol protections remain enforced even if listed in allowlist
    assert.throws(
      () => validateWebhookEndpointUrl("https://127.0.0.1/hook", "https://127.0.0.1"),
      /blocked_webhook_host/,
    );
    assert.throws(
      () => validateWebhookEndpointUrl("http://hooks.example.org/hook", allowlist),
      /invalid_webhook_url/,
    );
  });

  test("10. gov-xml-viewer.mjs and sorane-mermaid-loader.mjs reject DTD/XInclude before DOMParser and strip xml:base and active XLink attributes", () => {
    const viewerSrc = readFileSync(
      join(process.cwd(), "packages/core/assets/gov-xml-viewer/gov-xml-viewer.mjs"),
      "utf8",
    );
    const mermaidSrc = readFileSync(
      join(process.cwd(), "packages/core/assets/default-theme/diagrams/sorane-mermaid-loader.mjs"),
      "utf8",
    );

    const viewerFnStart = viewerSrc.indexOf("const VIEWER_XML_NS");
    const viewerFnEnd = viewerSrc.indexOf("function toSafeFragment");
    assert.ok(viewerFnStart > 0 && viewerFnEnd > viewerFnStart);
    const viewerCtx = vm.createContext({});
    vm.runInContext(
      `${viewerSrc.slice(viewerFnStart, viewerFnEnd)}\nglobalThis.check = hasUnsafeSvgXmlConstruct;`,
      viewerCtx,
    );
    const viewerCheck = viewerCtx.check as (raw: string) => boolean;

    const mermaidFnStart = mermaidSrc.indexOf("const XML_NS");
    const mermaidFnEnd = mermaidSrc.indexOf("function sanitizeSvgElement");
    assert.ok(mermaidFnStart > 0 && mermaidFnEnd > mermaidFnStart);
    const mermaidCtx = vm.createContext({});
    vm.runInContext(
      `${mermaidSrc.slice(mermaidFnStart, mermaidFnEnd)}\nglobalThis.check = hasUnsafeSvgXmlConstruct;`,
      mermaidCtx,
    );
    const mermaidCheck = mermaidCtx.check as (raw: string) => boolean;

    for (const check of [viewerCheck, mermaidCheck]) {
      assert.equal(check('<!DOCTYPE svg [<!ENTITY xxe SYSTEM "file:///etc/passwd">]><svg/>'), true);
      assert.equal(check('<?xml-stylesheet type="text/xsl" href="http://evil.invalid/a.xsl"?><svg/>'), true);
      assert.equal(check('<svg xmlns:xi="http://www.w3.org/2001/XInclude"><xi:include href="file:///etc/passwd"/></svg>'), true);
      assert.equal(check('<svg xmlns:inc="http://www.w3.org/2003/XInclude"><inc:include href="http://evil.invalid/"/></svg>'), true);
      assert.equal(check("+/v8 +ADw-svg/+AD4-"), true);
      assert.equal(check('<svg xmlns="http://www.w3.org/2000/svg"><rect width="10" height="10"/></svg>'), false);
    }

    // Confirm both browser sanitizers check doc.doctype and strip xml:base + active XLink attrs.
    assert.match(viewerSrc, /doc\.doctype\s*\|\|/);
    assert.match(viewerSrc, /full === "xml:base"/);
    assert.match(viewerSrc, /full === "xlink:actuate"/);
    assert.match(mermaidSrc, /doc\.doctype\s*\|\|/);
    assert.match(mermaidSrc, /full === "xml:base"/);
    assert.match(mermaidSrc, /full === "xlink:actuate"/);
  });
});
