import assert from "node:assert/strict";
import { existsSync, mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { runBuild } from "../packages/core/src/build/build.ts";
import { DEFAULT_CONFIG, mergeConfig } from "../packages/core/src/config/config.ts";
import {
  extractXmlStylesheetHref,
  GOV_XML_FENCE_LANGUAGES,
  parseGovXmlFenceAttr,
  resolveGovXmlViews,
} from "../packages/core/src/diagrams/compile-gov-xml.ts";
import { validateSiteContent } from "../packages/core/src/validate/validate-site.ts";

const SAMPLE_ALLOWANCE_VIEW = {
  version: 2,
  id: "municipal-allowance",
  label: "自治体 児童手当・給付金通知 XML",
  title: "給付金支給決定通知書",
  priority: 40,
  fence_languages: ["allowance-xml"],
  title_path: ["Header", "NoticeTitle"],
  root: {
    namespace_prefix: "https://example.lg.jp/schema/allowance",
    names: ["AllowanceNotice", "BenefitDecision"],
  },
  entries: [
    { kind: "field", path: ["Header", "IssuedOn"], label: "発行日", format: "jp-era-date" },
    { kind: "field", path: ["Header", "Recipient"], label: "支給対象者", metadata: true },
    {
      kind: "field",
      path: ["Summary", "TotalAmount"],
      label: "支給合計額",
      format: "jpy",
      metadata: true,
    },
    {
      kind: "table",
      path: ["Items", "Item"],
      title: "支給明細",
      columns: [
        { path: ["Category"], label: "区分", code_map: { "01": "基本支給", "02": "加算額" } },
        { path: ["Amount"], label: "金額", format: "jpy" },
        { path: ["Months"], label: "対象月数", unit: "か月", format: "comma-int" },
      ],
    },
  ],
};

const SAMPLE_ALLOWANCE_XML = `<?xml version="1.0" encoding="UTF-8"?>
<AllowanceNotice xmlns="https://example.lg.jp/schema/allowance/v2">
  <Header>
    <NoticeTitle>令和8年度 児童手当支給決定通知書</NoticeTitle>
    <IssuedOn><era>5</era><yy>8</yy><mm>12</mm><dd>15</dd></IssuedOn>
    <Recipient>そらね 花子</Recipient>
  </Header>
  <Summary>
    <TotalAmount>120000</TotalAmount>
  </Summary>
  <Items>
    <Item>
      <Category>01</Category>
      <Amount>90000</Amount>
      <Months>6</Months>
    </Item>
  </Items>
</AllowanceNotice>`;

const SAMPLE_GENERIC_XML = `<?xml version="1.0" encoding="UTF-8"?>
<Notice>
  <Title>申請受理通知</Title>
  <Applicant>空音 太郎</Applicant>
</Notice>`;

const SAMPLE_XSL = `<?xml version="1.0" encoding="UTF-8"?>
<xsl:stylesheet version="1.0" xmlns:xsl="http://www.w3.org/1999/XSL/Transform">
  <xsl:output method="html" encoding="UTF-8"/>
  <xsl:template match="/">
    <html>
      <body>
        <h1><xsl:value-of select="//Title"/></h1>
        <p class="applicant"><xsl:value-of select="//Applicant"/></p>
      </body>
    </html>
  </xsl:template>
</xsl:stylesheet>`;

function installMockGovXmlBinary(cwd: string): string {
  const binary = join(cwd, "sorane-xml");
  writeFileSync(
    binary,
    `#!/usr/bin/env node
const { readFileSync, readdirSync, statSync } = require("node:fs");
const { join } = require("node:path");
const args = process.argv.slice(2);
const cmd = args[0];

if (cmd === "validate-view") {
  const paths = args.slice(1);
  if (paths.length === 0) {
    process.stderr.write("validate-view requires at least one path\\n");
    process.exit(1);
  }
  let count = 0;
  for (const p of paths) {
    const st = statSync(p);
    const files = st.isDirectory()
      ? readdirSync(p).filter((f) => f.endsWith(".json")).map((f) => join(p, f))
      : [p];
    for (const f of files) {
      const parsed = JSON.parse(readFileSync(f, "utf8"));
      const items = Array.isArray(parsed) ? parsed : [parsed];
      for (const item of items) {
        if (!item || typeof item !== "object" || typeof item.id !== "string" || !item.root) {
          process.stderr.write("invalid view '" + f + "': missing id or root\\n");
          process.exit(1);
        }
        count++;
      }
    }
  }
  process.stdout.write("OK: " + count + " view definition(s) valid\\n");
  process.exit(0);
}

if (cmd === "inspect") {
  const file = args[1];
  const xml = readFileSync(file, "utf8");
  const isAllowance = xml.includes("AllowanceNotice");
  const title = isAllowance ? "令和8年度 児童手当支給決定通知書" : "申請受理通知";
  if (args.includes("--svg")) {
    process.stdout.write('<svg xmlns="http://www.w3.org/2000/svg" width="800" height="300" role="img"><title>' + title + '</title><rect width="800" height="300" fill="#f8fafc"/></svg>\\n');
    process.exit(0);
  }
  if (args.includes("--json")) {
    process.stdout.write(JSON.stringify({ kind: isAllowance ? "custom_xml_view" : "generic_xml", title }) + "\\n");
    process.exit(0);
  }
  if (args.includes("--markdown")) {
    process.stdout.write("# " + title + "\\n\\n| 項目 | 値 |\\n| --- | --- |\\n| 申請者 | 空音 太郎 |\\n");
    process.exit(0);
  }
  if (args.includes("--html")) {
    const body = isAllowance
      ? '<section class="sorane-gov-doc" data-gov-kind="custom_xml_view"><header class="sorane-gov-header"><span class="sorane-gov-kind">自治体 児童手当・給付金通知 XML</span><h3>令和8年度 児童手当支給決定通知書</h3></header><dl class="sorane-gov-meta"><dt>支給対象者</dt><dd>そらね 花子</dd></dl></section>'
      : '<section class="sorane-gov-doc" data-gov-kind="generic_xml"><header class="sorane-gov-header"><span class="sorane-gov-kind">汎用 XML</span><h3>申請受理通知</h3></header><section class="sorane-gov-section"><h4>記載項目一覧</h4><table><tbody><tr><td><code>Applicant</code></td><td>空音 太郎</td></tr></tbody></table></section></section>';
    process.stdout.write(body + "\\n");
    process.exit(0);
  }
}

if (cmd === "render") {
  const file = args[1];
  const xslIdx = args.indexOf("--xsl");
  if (xslIdx < 0 || !args[xslIdx + 1]) {
    process.stderr.write("missing --xsl\\n");
    process.exit(1);
  }
  const xml = readFileSync(file, "utf8");
  readFileSync(args[xslIdx + 1], "utf8");
  const titleMatch = /<Title>([^<]+)<\\/Title>/.exec(xml);
  const appMatch = /<Applicant>([^<]+)<\\/Applicant>/.exec(xml);
  process.stdout.write(
    '<html><head><meta charset="UTF-8"></head><body><h1>' +
      (titleMatch ? titleMatch[1] : "Form") +
      '</h1><p class="applicant">' +
      (appMatch ? appMatch[1] : "") +
      "</p></body></html>\\n",
  );
  process.exit(0);
}

process.stderr.write("unknown command: " + cmd + "\\n");
process.exit(1);
`,
    { mode: 0o700 },
  );
  return binary;
}

function installMockSoraneRender(cwd: string): string {
  const binary = join(cwd, "sorane-render");
  writeFileSync(
    binary,
    `#!/usr/bin/env node
const { readFileSync } = require("node:fs");
const fences = JSON.parse(readFileSync(0, "utf8"));
process.stdout.write(JSON.stringify(fences.map(({ info, source }) => {
  if (info.startsWith("prompt")) {
    return { html: '<figure class="prompt-preview"><figcaption>Prompt</figcaption><pre><code>' + source + '</code></pre></figure>', error: null };
  }
  return { html: null, error: null };
})));
`,
    { mode: 0o700 },
  );
  return binary;
}

test("gov-xml fence helpers parse attributes, stylesheet PI, and confine paths", () => {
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
    "tax-cert",
    "etax-poa",
    "jp-clins",
    "seijishikin",
    "political-funds",
    "shakensho-xml",
    "oss-xml",
    "sdmx-xml",
    "estat-xml",
    "nenkin-xml",
    "hellowork-xml",
    "shaho-xml",
    "moj-map",
    "chizu-xml",
    "edinet-xbrl",
    "xbrl-xml",
    "ixbrl",
    "pmda-xml",
    "packins-xml",
    "peppol-ubl",
    "ubl-xml",
    "cap-xml",
    "boring-xml",
    "kunijiban",
    "landxml",
    "j-landxml",
    "gsi-gml",
    "fgd-gml",
    "ksj-gml",
    "citygml",
    "plateau-gml",
    "kml",
    "kml-xml",
    "gpx-xml",
    "cyclonedx-xml",
    "spdx-xml",
    "jvn-xml",
    "scap-xml",
    "oval-xml",
    "xccdf-xml",
    "jats-xml",
    "epub-opf",
    "tei-xml",
    "ifc-xml",
    "ifcxml",
    "dcat-xml",
    "saml-xml",
    "xacml-xml",
    "ooxml-xml",
    "odf-xml",
    "rss-xml",
    "atom-xml",
  ]) {
    assert.equal(GOV_XML_FENCE_LANGUAGES.includes(lang), true, `missing ${lang}`);
  }
  assert.equal(parseGovXmlFenceAttr('gov-xml layout=svg source="full"', "layout"), "svg");
  assert.equal(parseGovXmlFenceAttr('gov-xml layout=svg source="full"', "source"), "full");
  assert.equal(
    parseGovXmlFenceAttr("gov-xml layout=form xsl='forms/notice.xsl'", "xsl"),
    "forms/notice.xsl",
  );
  assert.equal(
    extractXmlStylesheetHref(
      '<?xml version="1.0"?><?xml-stylesheet type="text/xsl" href="forms/a.xsl"?><Doc/>',
    ),
    "forms/a.xsl",
  );
  assert.equal(
    extractXmlStylesheetHref(
      '<?xml version="1.0"?><?xml-stylesheet type="text/xsl" href="https://evil.example/a.xsl"?><Doc/>',
    ),
    undefined,
  );

  const cwd = mkdtempSync(join(tmpdir(), "sites-gov-xml-confine-"));
  try {
    assert.throws(
      () => resolveGovXmlViews({ enabled: true, views_dir: "../escape", views: [] }, cwd),
      /inside the project/i,
    );
  } finally {
    rmSync(cwd, { recursive: true, force: true });
  }
});

test("static build renders gov-xml fences (table, svg, source, source=full, custom views_dir) and coexists with soraneMark", {
  skip:
    process.platform === "win32" && !process.env.SORANE_XML_BIN && !process.env.SORANE_GOV_XML_BIN,
}, async () => {
  const cwd = mkdtempSync(join(tmpdir(), "sites-gov-xml-build-"));
  const originalXmlBin = process.env.SORANE_XML_BIN;
  const originalGovXmlBin = process.env.SORANE_GOV_XML_BIN;
  const originalMarkupBin = process.env.SORANE_MARKUP_BIN;
  try {
    if (!originalXmlBin && !originalGovXmlBin) {
      process.env.SORANE_XML_BIN = installMockGovXmlBinary(cwd);
    }
    if (!originalMarkupBin) {
      process.env.SORANE_MARKUP_BIN = installMockSoraneRender(cwd);
    }

    mkdirSync(join(cwd, "views"), { recursive: true });
    writeFileSync(
      join(cwd, "views", "allowance.json"),
      JSON.stringify(SAMPLE_ALLOWANCE_VIEW, null, 2),
    );
    mkdirSync(join(cwd, "content"), { recursive: true });
    writeFileSync(
      join(cwd, "content", "notice.md"),
      [
        "---",
        "type: article",
        "title: Official XML sample",
        "timestamp: '2026-12-22'",
        "---",
        "## Native prompt alongside gov-xml",
        "",
        '```prompt title="Compare results"',
        "Verify notice totals.",
        "```",
        "",
        "```gov-xml source=full",
        SAMPLE_GENERIC_XML,
        "```",
        "",
        "```gov-xml layout=svg",
        SAMPLE_GENERIC_XML,
        "```",
        "",
        "```gov-xml layout=source",
        SAMPLE_GENERIC_XML,
        "```",
        "",
        "```allowance-xml",
        SAMPLE_ALLOWANCE_XML,
        "```",
        "",
        "```sh",
        "echo ordinary-code",
        "```",
      ].join("\n"),
    );

    const config = mergeConfig({
      build: {
        ...DEFAULT_CONFIG.build,
        diagrams: {
          enabled: true,
          native: true,
          gov_xml: {
            enabled: true,
            views_dir: "views",
          },
        },
      },
    });
    await runBuild({ cwd, config });

    const html = readFileSync(join(cwd, "dist", "notice.html"), "utf8");
    assert.match(html, /class="prompt-preview"/);
    assert.match(html, /class="sorane-gov-doc"/);
    assert.match(html, /申請受理通知/);
    assert.match(html, /class="sorane-gov-source-disclosure"/);
    assert.match(html, /class="sorane-gov-svg"/);
    assert.match(html, /<svg\b/);
    assert.match(html, /class="sorane-gov-source"/);
    assert.match(html, /令和8年度 児童手当支給決定通知書/);
    assert.match(html, /そらね 花子/);
    assert.match(html, /echo ordinary-code/);
    assert.doesNotMatch(html, /sorane-gov-xml-fence-/);
    assert.match(html, /href="\.\/assets\/sorane-mark\.css"/);
    assert.equal(existsSync(join(cwd, "dist", "assets", "sorane-mark.css")), true);
    const markCss = readFileSync(join(cwd, "dist", "assets", "sorane-mark.css"), "utf8");
    assert.match(markCss, /\.sorane-gov-doc\b/);
    assert.match(markCss, /\.sorane-stix-print\b/);
  } finally {
    if (!originalXmlBin) delete process.env.SORANE_XML_BIN;
    if (!originalGovXmlBin) delete process.env.SORANE_GOV_XML_BIN;
    if (!originalMarkupBin) delete process.env.SORANE_MARKUP_BIN;
    rmSync(cwd, { recursive: true, force: true });
  }
});

test("gov-xml layout=form respects strict_html / allow_embeds security boundary", {
  skip:
    process.platform === "win32" && !process.env.SORANE_XML_BIN && !process.env.SORANE_GOV_XML_BIN,
}, async () => {
  const cwd = mkdtempSync(join(tmpdir(), "sites-gov-xml-form-"));
  const originalXmlBin = process.env.SORANE_XML_BIN;
  const originalGovXmlBin = process.env.SORANE_GOV_XML_BIN;
  try {
    if (!originalXmlBin && !originalGovXmlBin) {
      process.env.SORANE_XML_BIN = installMockGovXmlBinary(cwd);
    }

    mkdirSync(join(cwd, "forms"), { recursive: true });
    writeFileSync(join(cwd, "forms", "notice.xsl"), SAMPLE_XSL);
    mkdirSync(join(cwd, "content"), { recursive: true });
    writeFileSync(
      join(cwd, "content", "form-doc.md"),
      [
        "---",
        "type: article",
        "title: XSLT form sample",
        "timestamp: '2026-12-22'",
        "---",
        '```gov-xml layout=form xsl="forms/notice.xsl"',
        SAMPLE_GENERIC_XML,
        "```",
      ].join("\n"),
    );

    // 1. Default strict_html: true -> falls back to table, no iframe emitted.
    const strictConfig = mergeConfig({
      build: {
        ...DEFAULT_CONFIG.build,
        diagrams: { enabled: true, gov_xml: true },
      },
    });
    await runBuild({ cwd, clean: true, config: strictConfig });
    const strictHtml = readFileSync(join(cwd, "dist", "form-doc.html"), "utf8");
    assert.doesNotMatch(strictHtml, /<iframe\b/);
    assert.match(strictHtml, /class="sorane-gov-doc"/);

    // 2. Opt-in strict_html: false + allow_embeds: true -> emits sandboxed iframe.
    const embedConfig = mergeConfig({
      build: {
        ...DEFAULT_CONFIG.build,
        diagrams: { enabled: true, gov_xml: true },
        security: { strict_html: false, allow_embeds: true },
      },
    });
    await runBuild({ cwd, clean: true, config: embedConfig });
    const embedHtml = readFileSync(join(cwd, "dist", "form-doc.html"), "utf8");
    assert.match(embedHtml, /<iframe\b[^>]*class="sorane-gov-form"/);
    assert.match(embedHtml, /sandbox=""/);
    assert.match(embedHtml, /srcdoc="/);
    assert.match(embedHtml, /申請受理通知/);
    assert.match(embedHtml, /空音 太郎/);
  } finally {
    if (!originalXmlBin) delete process.env.SORANE_XML_BIN;
    if (!originalGovXmlBin) delete process.env.SORANE_GOV_XML_BIN;
    rmSync(cwd, { recursive: true, force: true });
  }
});

test("validateSiteContent validates gov_xml views_dir via sorane-xml validate-view and enforces binary policy", {
  skip:
    process.platform === "win32" && !process.env.SORANE_XML_BIN && !process.env.SORANE_GOV_XML_BIN,
}, () => {
  const cwd = mkdtempSync(join(tmpdir(), "sites-gov-xml-validate-"));
  const originalXmlBin = process.env.SORANE_XML_BIN;
  const originalGovXmlBin = process.env.SORANE_GOV_XML_BIN;
  try {
    if (!originalXmlBin && !originalGovXmlBin) {
      process.env.SORANE_XML_BIN = installMockGovXmlBinary(cwd);
    }

    mkdirSync(join(cwd, "content"), { recursive: true });
    writeFileSync(
      join(cwd, "content", "index.md"),
      "---\ntype: article\ntitle: Home\ntimestamp: '2026-12-22'\n---\n\nHello.\n",
    );
    mkdirSync(join(cwd, "views"), { recursive: true });
    writeFileSync(
      join(cwd, "views", "allowance.json"),
      JSON.stringify(SAMPLE_ALLOWANCE_VIEW, null, 2),
    );

    const validConfig = mergeConfig({
      build: {
        ...DEFAULT_CONFIG.build,
        diagrams: { enabled: true, gov_xml: { enabled: true, views_dir: "views" } },
      },
    });
    const okReport = validateSiteContent(cwd, validConfig);
    assert.equal(okReport.ok, true);

    // Invalid view JSON should fail validation with category "gov_xml".
    writeFileSync(join(cwd, "views", "broken.json"), JSON.stringify({ version: 2 }));
    const badReport = validateSiteContent(cwd, validConfig);
    assert.equal(badReport.ok, false);
    const govFinding = badReport.files
      .flatMap((f) => f.findings)
      .find((f) => f.category === "gov_xml" && f.severity === "error");
    assert.ok(govFinding, "expected a gov_xml error finding for broken view JSON");

    // Custom binary override rejected when allow_custom_binaries is false.
    const lockedBinaryConfig = mergeConfig({
      build: {
        ...DEFAULT_CONFIG.build,
        diagrams: {
          enabled: true,
          gov_xml: { enabled: true, binary: "/tmp/custom-gov-xml", views_dir: "views" },
        },
        security: { allow_custom_binaries: false },
      },
    });
    const lockedReport = validateSiteContent(cwd, lockedBinaryConfig);
    assert.equal(lockedReport.ok, false);
    assert.ok(
      lockedReport.files
        .flatMap((f) => f.findings)
        .some((f) => /build\.diagrams\.gov_xml\.binary/.test(f.message)),
    );
  } finally {
    if (!originalXmlBin) delete process.env.SORANE_XML_BIN;
    if (!originalGovXmlBin) delete process.env.SORANE_GOV_XML_BIN;
    rmSync(cwd, { recursive: true, force: true });
  }
});
