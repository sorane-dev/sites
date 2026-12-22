// SPDX-License-Identifier: MIT OR Apache-2.0

const OFFICE_EXT_RE = /\.(docx|xlsx|pptx|jtd|vsdx|wpd|odt|ods|odp)$/i;
const XSL_EXT_RE = /\.xsl(t)?$/i;
const JSON_EXT_RE = /\.json$/i;
const ZIP_EXT_RE = /\.zip$/i;
const MAX_SOURCE_PREVIEW_CHARS = 256 * 1024;

const STRINGS = {
  ja: {
    samplesLabel: "サンプルで試す:",
    pasteSummary: "XML テキストを直接貼り付け",
    pastePlaceholder: "<?xml version=\"1.0\" encoding=\"UTF-8\"?>...",
    pasteRun: "貼り付けた XML を表示",
    viewsSummary: "カスタム xml_view JSON（独自フォーマット定義）",
    viewsHint: "xml_view v1/v2 形式の JSON を追加すると、自治体独自の通知 XML 等も構造化表示できます。",
    viewsPlaceholder: "{\"version\": 2, \"id\": \"custom-notice\", ...}",
    viewsApply: "ビュー定義を検証して追加",
    viewsClear: "追加ビューをクリア",
    viewsBundled: "サイト同梱",
    viewsUser: "追加済み",
    formatsSummary: "対応フォーマット一覧（@sorane/gov-xml）",
    formatsLoading: "対応フォーマットを読み込み中…",
    colPriority: "優先度",
    colId: "ID",
    colKind: "種別",
    colLabel: "フォーマット名",
    loadingWasm: "@sorane/gov-xml WebAssembly を読み込み中…",
    readyWasm: "@sorane/gov-xml WebAssembly 準備完了（ローカル処理）",
    parsing: "ローカルで解析中…",
    loadedSummary: (name, kind, sigCount) =>
      `${name} を解析しました（${kind}${sigCount > 0 ? ` / XML署名 ${sigCount}件・未検証` : ""}）`,
    sigNone: "XML署名なし",
    sigPresent: (n) => `XML署名 ${n}件（未検証・PKI暗号検証なし）`,
    tabStructured: "構造化ビュー",
    tabForm: "様式プレビュー (XSLT)",
    tabSvg: "サマリー SVG",
    tabMarkdown: "Markdown",
    tabJson: "JSON IR",
    tabSource: "原文 / 内容",
    btnPrint: "印刷",
    btnCopy: "コピー",
    btnCopied: "コピーしました",
    btnDownload: "ダウンロード",
    btnClear: "クリア",
    btnDownloadFormHtml: "様式 HTML を保存",
    xslAttachPrompt: "この XML に対応する XSL スタイルシート（.xsl）を選択すると、純 Rust XSLT 1.0 エンジンで様式プレビューを生成できます。",
    xslPickBtn: "XSL ファイルを選択",
    xslAudit: (s) =>
      `サニタイズ済み iframe (sandbox="") / 除外要素: ${s.stripped_elements ?? 0} / 除外属性: ${s.stripped_attributes ?? 0}${s.quirks_mode ? " / Quirks Mode 保持" : ""}`,
    officeTitle: (name) => `${name} は Office / 文書形式のファイルです。`,
    officeBody: "公文書 XML ビューアは XML / e-Gov ZIP 専用です。DOCX・XLSX・PPTX・一太郎 (JTD)・Visio (VSDX) 等の閲覧・編集は soraneDocs をご利用ください。",
    officeOpen: "soraneDocs で開く",
    viewValidated: (count, ids) => `カスタムビュー ${count}件を登録しました: ${ids.join(", ")}`,
    viewMatched: (m) => {
      if (m.status === "unique") return `一致したカスタムビュー: ${m.id}`;
      if (m.status === "multiple") return `複数のカスタムビューが一致: ${(m.ids || []).join(", ")}`;
      return "";
    },
    zipSourceNote: (n) => `ZIP パッケージ（${n} エントリ）。各ファイルは構造化ビューおよび様式プレビューで確認できます。`,
    sourceTruncated: "\n\n... (表示上限 256 KiB を超えたため省略しました)",
    emptyPaste: "XML テキストを入力してください。",
    emptyView: "xml_view JSON を入力してください。",
    errorPrefix: "エラー: ",
  },
  en: {
    samplesLabel: "Try a sample:",
    pasteSummary: "Paste XML text directly",
    pastePlaceholder: "<?xml version=\"1.0\" encoding=\"UTF-8\"?>...",
    pasteRun: "Inspect pasted XML",
    viewsSummary: "Custom xml_view JSON definitions",
    viewsHint: "Add declarative xml_view v1/v2 JSON definitions to format custom municipal or domain XML.",
    viewsPlaceholder: "{\"version\": 2, \"id\": \"custom-notice\", ...}",
    viewsApply: "Validate & add view",
    viewsClear: "Clear added views",
    viewsBundled: "Site bundled",
    viewsUser: "Added",
    formatsSummary: "Supported formats (@sorane/gov-xml)",
    formatsLoading: "Loading supported formats…",
    colPriority: "Priority",
    colId: "ID",
    colKind: "Kind",
    colLabel: "Format",
    loadingWasm: "Loading @sorane/gov-xml WebAssembly…",
    readyWasm: "@sorane/gov-xml WebAssembly ready (local processing)",
    parsing: "Inspecting locally…",
    loadedSummary: (name, kind, sigCount) =>
      `Inspected ${name} (${kind}${sigCount > 0 ? ` / ${sigCount} XML signature(s), unverified` : ""})`,
    sigNone: "No XML signature",
    sigPresent: (n) => `${n} XML signature(s) (metadata only, unverified)`,
    tabStructured: "Structured",
    tabForm: "Form (XSLT)",
    tabSvg: "Summary SVG",
    tabMarkdown: "Markdown",
    tabJson: "JSON IR",
    tabSource: "Source",
    btnPrint: "Print",
    btnCopy: "Copy",
    btnCopied: "Copied",
    btnDownload: "Download",
    btnClear: "Clear",
    btnDownloadFormHtml: "Save form HTML",
    xslAttachPrompt: "Choose a matching .xsl stylesheet to render an isolated XSLT 1.0 form preview locally.",
    xslPickBtn: "Choose XSL file",
    xslAudit: (s) =>
      `Sanitized iframe (sandbox="") · stripped elements: ${s.stripped_elements ?? 0} · stripped attrs: ${s.stripped_attributes ?? 0}${s.quirks_mode ? " · Quirks Mode preserved" : ""}`,
    officeTitle: (name) => `${name} is an Office / desktop document format.`,
    officeBody: "This viewer handles official XML and e-Gov ZIP packages locally. To view or edit DOCX, XLSX, PPTX, JTD, or VSDX files, open them in soraneDocs.",
    officeOpen: "Open soraneDocs",
    viewValidated: (count, ids) => `Registered ${count} custom view(s): ${ids.join(", ")}`,
    viewMatched: (m) => {
      if (m.status === "unique") return `Matched custom view: ${m.id}`;
      if (m.status === "multiple") return `Multiple custom views matched: ${(m.ids || []).join(", ")}`;
      return "";
    },
    zipSourceNote: (n) => `ZIP package (${n} entries). Inspect contents in Structured and Form (XSLT) tabs.`,
    sourceTruncated: "\n\n... (truncated at 256 KiB display limit)",
    emptyPaste: "Please paste XML text first.",
    emptyView: "Please enter xml_view JSON first.",
    errorPrefix: "Error: ",
  },
};

const SAMPLES = [
  {
    id: "allowance-xslt",
    labelJa: "給付金通知 (xml_view + XSLT様式)",
    labelEn: "Benefit Notice (xml_view + XSLT)",
    filename: "allowance-notice.xml",
    xml: `<?xml version="1.0" encoding="UTF-8"?>
<?xml-stylesheet type="text/xsl" href="allowance.xsl"?>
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
    <Item>
      <Category>02</Category>
      <Amount>30000</Amount>
      <Months>6</Months>
    </Item>
  </Items>
</AllowanceNotice>`,
    xsl: `<?xml version="1.0" encoding="UTF-8"?>
<xsl:stylesheet version="1.0" xmlns:xsl="http://www.w3.org/1999/XSL/Transform" xmlns:a="https://example.lg.jp/schema/allowance/v2">
  <xsl:output method="html" encoding="UTF-8"/>
  <xsl:template match="/">
    <html lang="ja">
      <head>
        <style>
          body { font-family: sans-serif; color: #0f172a; padding: 20px; line-height: 1.6; }
          .sheet { max-width: 680px; margin: 0 auto; border: 2px solid #0f172a; padding: 20px; }
          h1 { font-size: 18px; text-align: center; margin: 0 0 16px; border-bottom: 1px solid #94a3b8; padding-bottom: 8px; }
          .meta { display: flex; justify-content: space-between; margin-bottom: 16px; font-size: 14px; }
          table { width: 100%; border-collapse: collapse; margin-top: 12px; }
          th, td { border: 1px solid #334155; padding: 6px 10px; font-size: 13px; }
          th { background: #f1f5f9; }
          .num { text-align: right; }
        </style>
      </head>
      <body>
        <div class="sheet">
          <h1><xsl:value-of select="//a:NoticeTitle"/></h1>
          <div class="meta">
            <div>支給対象者: <strong><xsl:value-of select="//a:Recipient"/></strong> 様</div>
            <div>支給合計額: <strong><xsl:value-of select="//a:TotalAmount"/> 円</strong></div>
          </div>
          <table>
            <thead>
              <tr><th>区分コード</th><th class="num">支給額 (円)</th><th class="num">対象月数</th></tr>
            </thead>
            <tbody>
              <xsl:for-each select="//a:Items/a:Item">
                <tr>
                  <td><xsl:value-of select="a:Category"/></td>
                  <td class="num"><xsl:value-of select="a:Amount"/></td>
                  <td class="num"><xsl:value-of select="a:Months"/> か月</td>
                </tr>
              </xsl:for-each>
            </tbody>
          </table>
        </div>
      </body>
    </html>
  </xsl:template>
</xsl:stylesheet>`,
    view: {
      version: 2,
      id: "sample-municipal-allowance",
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
        { kind: "field", path: ["Summary", "TotalAmount"], label: "支給合計額", format: "jpy", metadata: true },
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
    },
  },
  {
    id: "jp-pint",
    labelJa: "JP PINT インボイス",
    labelEn: "JP PINT Invoice",
    filename: "jp-pint-invoice.xml",
    xml: `<?xml version="1.0" encoding="UTF-8"?>
<Invoice xmlns="urn:oasis:names:specification:ubl:schema:xsd:Invoice-2"
         xmlns:cac="urn:oasis:names:specification:ubl:schema:xsd:CommonAggregateComponents-2"
         xmlns:cbc="urn:oasis:names:specification:ubl:schema:xsd:CommonBasicComponents-2">
  <cbc:CustomizationID>urn:peppol:pint:billing-1@jp-1</cbc:CustomizationID>
  <cbc:ID>INV-2026-0042</cbc:ID>
  <cbc:IssueDate>2026-12-20</cbc:IssueDate>
  <cbc:DueDate>2027-01-31</cbc:DueDate>
  <cbc:DocumentCurrencyCode>JPY</cbc:DocumentCurrencyCode>
  <cac:AccountingSupplierParty>
    <cac:Party>
      <cac:PartyName><cbc:Name>空音オープンソース合同会社</cbc:Name></cac:PartyName>
      <cac:PartyTaxScheme><cbc:CompanyID>T1234567890123</cbc:CompanyID></cac:PartyTaxScheme>
    </cac:Party>
  </cac:AccountingSupplierParty>
  <cac:AccountingCustomerParty>
    <cac:Party>
      <cac:PartyName><cbc:Name>見本市役所 デジタル推進課</cbc:Name></cac:PartyName>
    </cac:Party>
  </cac:AccountingCustomerParty>
  <cac:TaxTotal>
    <cbc:TaxAmount currencyID="JPY">15000</cbc:TaxAmount>
  </cac:TaxTotal>
  <cac:LegalMonetaryTotal>
    <cbc:TaxExclusiveAmount currencyID="JPY">150000</cbc:TaxExclusiveAmount>
    <cbc:TaxInclusiveAmount currencyID="JPY">165000</cbc:TaxInclusiveAmount>
    <cbc:PayableAmount currencyID="JPY">165000</cbc:PayableAmount>
  </cac:LegalMonetaryTotal>
  <cac:InvoiceLine>
    <cbc:ID>1</cbc:ID>
    <cbc:InvoicedQuantity unitCode="EA">1</cbc:InvoicedQuantity>
    <cbc:LineExtensionAmount currencyID="JPY">150000</cbc:LineExtensionAmount>
    <cac:Item><cbc:Name>公文書XMLビューア導入支援</cbc:Name></cac:Item>
    <cac:Price><cbc:PriceAmount currencyID="JPY">150000</cbc:PriceAmount></cac:Price>
  </cac:InvoiceLine>
</Invoice>`,
  },
  {
    id: "egov-law",
    labelJa: "e-Gov 法令 XML",
    labelEn: "e-Gov Law XML",
    filename: "sample-law.xml",
    xml: `<?xml version="1.0" encoding="UTF-8"?>
<Law Era="Reiwa" Lang="ja" LawType="Act" Num="001" Year="08">
  <LawNum>令和八年法律第一号</LawNum>
  <LawBody>
    <LawTitle>オープン公文書閲覧基盤法（サンプル）</LawTitle>
    <MainProvision>
      <Article Num="1">
        <ArticleCaption>（目的）</ArticleCaption>
        <ArticleTitle>第一条</ArticleTitle>
        <Paragraph Num="1">
          <ParagraphNum/>
          <ParagraphSentence>
            <Sentence>この法律は、行政機関等が交付する電子公文書の透明かつ安全な閲覧環境の整備について定める。</Sentence>
          </ParagraphSentence>
        </Paragraph>
      </Article>
      <Article Num="2">
        <ArticleCaption>（端末内処理の原則）</ArticleCaption>
        <ArticleTitle>第二条</ArticleTitle>
        <Paragraph Num="1">
          <ParagraphNum/>
          <ParagraphSentence>
            <Sentence>閲覧ソフトウェアは、利用者の同意なく公文書の内容を外部の電子計算機へ送信してはならない。</Sentence>
          </ParagraphSentence>
        </Paragraph>
      </Article>
    </MainProvision>
  </LawBody>
</Law>`,
  },
];

function isZipBytes(bytes, filename = "") {
  if (bytes.length >= 4 && bytes[0] === 0x50 && bytes[1] === 0x4b && (bytes[2] === 0x03 || bytes[2] === 0x05)) {
    return true;
  }
  return ZIP_EXT_RE.test(filename);
}

function formatBytes(n) {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KiB`;
  return `${(n / (1024 * 1024)).toFixed(2)} MiB`;
}

/** Belt-and-suspenders DOM sanitizer for HTML fragments returned by `@sorane/gov-xml`. */
function toSafeFragment(rawHtml) {
  const parser = new DOMParser();
  const doc = parser.parseFromString(rawHtml, "text/html");
  for (const bad of doc.body.querySelectorAll("script, iframe, object, embed, base, meta, link")) {
    bad.remove();
  }
  for (const el of doc.body.querySelectorAll("*")) {
    for (const attr of [...el.attributes]) {
      const name = attr.name.toLowerCase();
      const val = attr.value.trim().toLowerCase();
      if (name.startsWith("on")) {
        el.removeAttribute(attr.name);
      } else if ((name === "href" || name === "src" || name === "xlink:href") && (val.startsWith("javascript:") || val.startsWith("vbscript:"))) {
        el.removeAttribute(attr.name);
      }
    }
  }
  const frag = document.createDocumentFragment();
  while (doc.body.firstChild) {
    frag.appendChild(doc.body.firstChild);
  }
  return frag;
}

/** Safely parse a summary SVG returned by `@sorane/gov-xml`. */
function toSafeSvgElement(rawSvg) {
  const parser = new DOMParser();
  const doc = parser.parseFromString(rawSvg, "image/svg+xml");
  const svg = doc.documentElement;
  if (!svg || svg.nodeName.toLowerCase() !== "svg") return null;
  for (const bad of svg.querySelectorAll("script, foreignObject, iframe, object, embed")) {
    bad.remove();
  }
  for (const el of [svg, ...svg.querySelectorAll("*")]) {
    for (const attr of [...el.attributes]) {
      const name = attr.name.toLowerCase();
      const val = attr.value.trim().toLowerCase();
      if (name.startsWith("on") || ((name === "href" || name === "xlink:href") && val.startsWith("javascript:"))) {
        el.removeAttribute(attr.name);
      }
    }
  }
  return document.importNode(svg, true);
}

function triggerDownload(filename, content, mimeType) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function baseStem(filename) {
  return (filename || "document").replace(/\.[^.]+$/, "") || "document";
}

async function mountViewer(root) {
  const lang = root.dataset.lang === "en" ? "en" : "ja";
  const t = STRINGS[lang];
  const loaderUrl = new URL(root.dataset.loaderUrl || "./assets/gov-xml-viewer/wasm/loader.mjs", document.baseURI).href;
  const viewsUrl = root.dataset.viewsUrl ? new URL(root.dataset.viewsUrl, document.baseURI).href : "";
  const docsUrl = root.dataset.docsUrl || "";

  const dropzone = root.querySelector("[data-gxv-dropzone]");
  const fileInput = root.querySelector("[data-gxv-file-input]");
  const samplesHost = root.querySelector("[data-gxv-samples]");
  const drawersHost = root.querySelector("[data-gxv-drawers]");
  const statusEl = root.querySelector("[data-gxv-status]");
  const noticeEl = root.querySelector("[data-gxv-notice]");
  const workspaceEl = root.querySelector("[data-gxv-workspace]");

  let apiPromise = null;
  const state = {
    bundledViews: [],
    userViews: [],
    sampleView: null,
    activeTab: "structured",
    current: null, // { name, bytes, isZip, xslBytes?, xslName?, doc, html, svg, markdown, jsonText, formDocs, matchInfo }
    selectedFormIndex: 0,
  };

  function setStatus(message, isError = false) {
    statusEl.textContent = message;
    statusEl.classList.toggle("is-error", isError);
  }

  function showNotice(titleText, bodyText, linkHref, linkLabel) {
    noticeEl.textContent = "";
    const p1 = document.createElement("p");
    const strong = document.createElement("strong");
    strong.textContent = titleText;
    p1.appendChild(strong);
    const p2 = document.createElement("p");
    p2.textContent = bodyText;
    noticeEl.append(p1, p2);
    if (linkHref && linkLabel) {
      const p3 = document.createElement("p");
      const a = document.createElement("a");
      a.className = "gxv-btn gxv-btn-primary gxv-btn-sm";
      a.href = linkHref;
      a.target = "_blank";
      a.rel = "noopener noreferrer";
      a.textContent = linkLabel;
      p3.appendChild(a);
      noticeEl.appendChild(p3);
    }
    noticeEl.hidden = false;
  }

  function hideNotice() {
    noticeEl.hidden = true;
    noticeEl.textContent = "";
  }

  function activeViews() {
    const out = [...state.bundledViews, ...state.userViews];
    if (state.sampleView) out.push(state.sampleView);
    return out;
  }

  async function ensureApi() {
    if (!apiPromise) {
      setStatus(t.loadingWasm);
      apiPromise = import(loaderUrl)
        .then(async (mod) => {
          await mod.initGovXml({ variant: "full" });
          setStatus(t.readyWasm);
          return mod;
        })
        .catch((err) => {
          apiPromise = null;
          setStatus(`${t.errorPrefix}${err instanceof Error ? err.message : String(err)}`, true);
          throw err;
        });
    }
    return apiPromise;
  }

  // Load site-bundled views.json if configured.
  if (viewsUrl) {
    fetch(viewsUrl)
      .then((res) => (res.ok ? res.json() : []))
      .then((data) => {
        if (Array.isArray(data)) {
          state.bundledViews = data.filter((v) => v && typeof v === "object");
          renderViewPills();
        }
      })
      .catch(() => {
        // Optional pre-bundled views fetch failure is non-fatal.
      });
  }

  // --- Sample buttons ---
  const sampleLabel = document.createElement("span");
  sampleLabel.className = "gxv-samples-label";
  sampleLabel.textContent = t.samplesLabel;
  samplesHost.appendChild(sampleLabel);

  for (const sample of SAMPLES) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "gxv-btn gxv-btn-sm";
    btn.dataset.gxvSample = sample.id;
    btn.textContent = lang === "en" ? sample.labelEn : sample.labelJa;
    btn.addEventListener("click", async () => {
      hideNotice();
      const encoder = new TextEncoder();
      state.sampleView = sample.view ?? null;
      renderViewPills();
      await inspectPayload({
        name: sample.filename,
        bytes: encoder.encode(sample.xml),
        xslBytes: sample.xsl ? encoder.encode(sample.xsl) : undefined,
        xslName: sample.xsl ? `${sample.id}.xsl` : undefined,
      });
    });
    samplesHost.appendChild(btn);
  }

  // --- Drawers: Paste XML, Custom xml_view, Supported Formats ---
  const pasteDetails = document.createElement("details");
  pasteDetails.className = "gxv-drawer";
  const pasteSummary = document.createElement("summary");
  pasteSummary.textContent = t.pasteSummary;
  const pasteBody = document.createElement("div");
  pasteBody.className = "gxv-drawer-body";
  const pasteArea = document.createElement("textarea");
  pasteArea.className = "gxv-textarea";
  pasteArea.placeholder = t.pastePlaceholder;
  pasteArea.setAttribute("aria-label", t.pasteSummary);
  const pasteActions = document.createElement("div");
  pasteActions.className = "gxv-drawer-actions";
  const pasteBtn = document.createElement("button");
  pasteBtn.type = "button";
  pasteBtn.className = "gxv-btn gxv-btn-primary gxv-btn-sm";
  pasteBtn.textContent = t.pasteRun;
  pasteBtn.addEventListener("click", async () => {
    const text = pasteArea.value.trim();
    if (!text) {
      setStatus(t.emptyPaste, true);
      return;
    }
    hideNotice();
    state.sampleView = null;
    await inspectPayload({ name: "pasted.xml", bytes: new TextEncoder().encode(text) });
  });
  pasteActions.appendChild(pasteBtn);
  pasteBody.append(pasteArea, pasteActions);
  pasteDetails.append(pasteSummary, pasteBody);

  const viewsDetails = document.createElement("details");
  viewsDetails.className = "gxv-drawer";
  const viewsSummary = document.createElement("summary");
  viewsSummary.textContent = t.viewsSummary;
  const viewsBody = document.createElement("div");
  viewsBody.className = "gxv-drawer-body";
  const viewsHint = document.createElement("p");
  viewsHint.style.margin = "0";
  viewsHint.style.fontSize = ".85rem";
  viewsHint.textContent = t.viewsHint;
  const viewsPills = document.createElement("div");
  viewsPills.className = "gxv-view-pills";
  const viewsArea = document.createElement("textarea");
  viewsArea.className = "gxv-textarea";
  viewsArea.placeholder = t.viewsPlaceholder;
  viewsArea.setAttribute("aria-label", t.viewsSummary);
  const viewsActions = document.createElement("div");
  viewsActions.className = "gxv-drawer-actions";
  const viewsApplyBtn = document.createElement("button");
  viewsApplyBtn.type = "button";
  viewsApplyBtn.className = "gxv-btn gxv-btn-primary gxv-btn-sm";
  viewsApplyBtn.textContent = t.viewsApply;
  const viewsClearBtn = document.createElement("button");
  viewsClearBtn.type = "button";
  viewsClearBtn.className = "gxv-btn gxv-btn-sm";
  viewsClearBtn.textContent = t.viewsClear;
  viewsActions.append(viewsApplyBtn, viewsClearBtn);
  viewsBody.append(viewsHint, viewsPills, viewsArea, viewsActions);
  viewsDetails.append(viewsSummary, viewsBody);

  function renderViewPills() {
    viewsPills.textContent = "";
    const addPill = (label, prefix) => {
      const span = document.createElement("span");
      span.className = "gxv-pill";
      span.textContent = `${prefix}: ${label}`;
      viewsPills.appendChild(span);
    };
    for (const v of state.bundledViews) addPill(v.id || "view", t.viewsBundled);
    for (const v of state.userViews) addPill(v.id || "view", t.viewsUser);
  }

  async function addCustomViewText(rawJson) {
    const api = await ensureApi();
    const res = JSON.parse(await api.validateViewJson(rawJson));
    const parsed = JSON.parse(rawJson);
    const items = Array.isArray(parsed) ? parsed : [parsed];
    state.userViews.push(...items);
    renderViewPills();
    setStatus(t.viewValidated(res.count ?? items.length, res.ids ?? []));
    if (state.current) {
      await inspectPayload({
        name: state.current.name,
        bytes: state.current.bytes,
        xslBytes: state.current.xslBytes,
        xslName: state.current.xslName,
      });
    }
  }

  viewsApplyBtn.addEventListener("click", async () => {
    const raw = viewsArea.value.trim();
    if (!raw) {
      setStatus(t.emptyView, true);
      return;
    }
    try {
      await addCustomViewText(raw);
      viewsArea.value = "";
    } catch (err) {
      setStatus(`${t.errorPrefix}${err instanceof Error ? err.message : String(err)}`, true);
    }
  });

  viewsClearBtn.addEventListener("click", async () => {
    state.userViews = [];
    renderViewPills();
    if (state.current) {
      await inspectPayload({
        name: state.current.name,
        bytes: state.current.bytes,
        xslBytes: state.current.xslBytes,
        xslName: state.current.xslName,
      });
    }
  });

  const formatsDetails = document.createElement("details");
  formatsDetails.className = "gxv-drawer";
  const formatsSummary = document.createElement("summary");
  formatsSummary.textContent = t.formatsSummary;
  const formatsBody = document.createElement("div");
  formatsBody.className = "gxv-drawer-body";
  formatsDetails.append(formatsSummary, formatsBody);

  formatsDetails.addEventListener("toggle", async () => {
    if (!formatsDetails.open) return;
    formatsBody.textContent = t.formatsLoading;
    try {
      const api = await ensureApi();
      const views = activeViews();
      const jsonStr = await api.listFormatsJson(views.length > 0 ? { views } : {});
      const list = JSON.parse(jsonStr);
      const table = document.createElement("table");
      table.className = "gxv-formats-table";
      const thead = document.createElement("thead");
      const htr = document.createElement("tr");
      for (const h of [t.colPriority, t.colId, t.colKind, t.colLabel]) {
        const th = document.createElement("th");
        th.textContent = h;
        htr.appendChild(th);
      }
      thead.appendChild(htr);
      const tbody = document.createElement("tbody");
      for (const item of list) {
        const tr = document.createElement("tr");
        for (const val of [String(item.priority ?? ""), item.id ?? "", item.kind ?? "", item.label ?? ""]) {
          const td = document.createElement("td");
          td.textContent = val;
          tr.appendChild(td);
        }
        tbody.appendChild(tr);
      }
      table.append(thead, tbody);
      formatsBody.textContent = "";
      formatsBody.appendChild(table);
    } catch (err) {
      formatsBody.textContent = `${t.errorPrefix}${err instanceof Error ? err.message : String(err)}`;
    }
  });

  drawersHost.append(pasteDetails, viewsDetails, formatsDetails);

  // --- Core inspection & rendering ---
  async function inspectPayload({ name, bytes, xslBytes, xslName }) {
    setStatus(t.parsing);
    try {
      const api = await ensureApi();
      const views = activeViews();
      const hasViews = views.length > 0;
      const zip = isZipBytes(bytes, name);

      const [jsonText, html, markdown, svg] = await Promise.all([
        hasViews ? api.inspectXmlWithViewsJson(bytes, views) : api.inspectXmlJson(bytes),
        hasViews ? api.inspectXmlWithViewsHtml(bytes, views) : api.inspectXmlHtml(bytes),
        hasViews ? api.inspectXmlWithViewsMarkdown(bytes, views) : api.inspectXmlMarkdown(bytes),
        api.inspectXmlSvg(bytes),
      ]);

      const doc = JSON.parse(jsonText);
      let matchInfo = null;
      if (hasViews && !zip) {
        try {
          matchInfo = JSON.parse(await api.matchViewsJson(bytes, views));
        } catch {
          matchInfo = null;
        }
      }

      let formDocs = [];
      if (zip) {
        try {
          const pkgJson = hasViews
            ? await api.renderPackageWithViewsJson(bytes, views)
            : await api.renderPackageJson(bytes);
          const pkg = JSON.parse(pkgJson);
          if (Array.isArray(pkg.documents)) {
            formDocs = pkg.documents;
          }
        } catch {
          formDocs = [];
        }
      } else if (xslBytes) {
        const renderedJson = hasViews
          ? await api.renderXmlWithXslWithViewsJson(bytes, xslBytes, views)
          : await api.renderXmlWithXslJson(bytes, xslBytes);
        const rendered = JSON.parse(renderedJson);
        formDocs = [
          {
            ...rendered,
            path: xslName || rendered.path || name,
            title: rendered.title || doc.title || name,
          },
        ];
      }

      state.current = {
        name,
        bytes,
        isZip: zip,
        xslBytes,
        xslName,
        doc,
        html,
        svg,
        markdown,
        jsonText: JSON.stringify(doc, null, 2),
        formDocs,
        matchInfo,
      };
      state.selectedFormIndex = 0;

      const sigCount = Array.isArray(doc.signatures) ? doc.signatures.length : 0;
      const matchMsg = matchInfo ? t.viewMatched(matchInfo) : "";
      const summaryLine = t.loadedSummary(name, doc.kind || "xml", sigCount);
      setStatus(matchMsg ? `${summaryLine} — ${matchMsg}` : summaryLine);
      renderWorkspace();
    } catch (err) {
      setStatus(`${t.errorPrefix}${err instanceof Error ? err.message : String(err)}`, true);
    }
  }

  function getActiveTabDownload() {
    const cur = state.current;
    if (!cur) return null;
    const stem = baseStem(cur.name);
    switch (state.activeTab) {
      case "structured":
        return { filename: `${stem}.html`, content: cur.html, mime: "text/html;charset=utf-8" };
      case "form": {
        const fd = cur.formDocs[state.selectedFormIndex];
        if (!fd?.html) return null;
        return { filename: `${stem}-form.html`, content: fd.html, mime: "text/html;charset=utf-8" };
      }
      case "svg":
        return { filename: `${stem}.svg`, content: cur.svg, mime: "image/svg+xml;charset=utf-8" };
      case "markdown":
        return { filename: `${stem}.md`, content: cur.markdown, mime: "text/markdown;charset=utf-8" };
      case "json":
        return { filename: `${stem}.json`, content: cur.jsonText, mime: "application/json;charset=utf-8" };
      case "source":
        if (cur.isZip) return null;
        return { filename: cur.name, content: cur.bytes, mime: "application/xml;charset=utf-8" };
      default:
        return null;
    }
  }

  function renderWorkspace() {
    const cur = state.current;
    if (!cur) {
      workspaceEl.hidden = true;
      workspaceEl.textContent = "";
      return;
    }
    workspaceEl.hidden = false;
    workspaceEl.textContent = "";

    // Summary header
    const summary = document.createElement("div");
    summary.className = "gxv-summary";

    const meta = document.createElement("div");
    meta.className = "gxv-summary-meta";
    const kindBadge = document.createElement("span");
    kindBadge.className = "sorane-gov-kind";
    kindBadge.textContent = cur.doc.kind || "gov_xml";
    const sigCount = Array.isArray(cur.doc.signatures) ? cur.doc.signatures.length : 0;
    const sigBadge = document.createElement("span");
    sigBadge.className = `sorane-gov-sig ${sigCount > 0 ? "sorane-gov-sig-present" : "sorane-gov-sig-none"}`;
    sigBadge.textContent = sigCount > 0 ? t.sigPresent(sigCount) : t.sigNone;
    const fileLabel = document.createElement("span");
    fileLabel.className = "gxv-summary-file";
    fileLabel.textContent = `${cur.name} (${formatBytes(cur.bytes.byteLength)})`;
    const titleEl = document.createElement("h2");
    titleEl.className = "gxv-summary-title";
    titleEl.textContent = cur.doc.title || cur.name;
    meta.append(kindBadge, sigBadge, fileLabel, titleEl);

    const actions = document.createElement("div");
    actions.className = "gxv-summary-actions";

    const printBtn = document.createElement("button");
    printBtn.type = "button";
    printBtn.className = "gxv-btn gxv-btn-sm";
    printBtn.textContent = t.btnPrint;
    printBtn.addEventListener("click", () => window.print());

    const copyBtn = document.createElement("button");
    copyBtn.type = "button";
    copyBtn.className = "gxv-btn gxv-btn-sm";
    copyBtn.textContent = t.btnCopy;
    copyBtn.addEventListener("click", async () => {
      const dl = getActiveTabDownload();
      if (!dl || typeof dl.content !== "string" || !navigator.clipboard) return;
      try {
        await navigator.clipboard.writeText(dl.content);
        copyBtn.textContent = t.btnCopied;
        setTimeout(() => {
          copyBtn.textContent = t.btnCopy;
        }, 1500);
      } catch {
        // Clipboard permission denied; ignore silently.
      }
    });

    const dlBtn = document.createElement("button");
    dlBtn.type = "button";
    dlBtn.className = "gxv-btn gxv-btn-sm";
    dlBtn.textContent = t.btnDownload;
    dlBtn.addEventListener("click", () => {
      const dl = getActiveTabDownload();
      if (dl) triggerDownload(dl.filename, dl.content, dl.mime);
    });

    const clearBtn = document.createElement("button");
    clearBtn.type = "button";
    clearBtn.className = "gxv-btn gxv-btn-sm";
    clearBtn.textContent = t.btnClear;
    clearBtn.addEventListener("click", () => {
      state.current = null;
      state.sampleView = null;
      renderViewPills();
      renderWorkspace();
      setStatus(t.readyWasm);
    });

    actions.append(printBtn, copyBtn, dlBtn, clearBtn);
    summary.append(meta, actions);
    workspaceEl.appendChild(summary);

    // Tab list
    const tabs = [
      { id: "structured", label: t.tabStructured },
      { id: "form", label: cur.formDocs.length > 0 ? `${t.tabForm} (${cur.formDocs.length})` : t.tabForm },
      { id: "svg", label: t.tabSvg },
      { id: "markdown", label: t.tabMarkdown },
      { id: "json", label: t.tabJson },
      { id: "source", label: t.tabSource },
    ];

    const tablist = document.createElement("div");
    tablist.className = "gxv-tablist";
    tablist.setAttribute("role", "tablist");

    const panelHost = document.createElement("div");
    const tabButtons = new Map();
    const panels = new Map();

    function activateTab(tabId) {
      state.activeTab = tabId;
      for (const [id, btn] of tabButtons) {
        const selected = id === tabId;
        btn.setAttribute("aria-selected", selected ? "true" : "false");
        btn.tabIndex = selected ? 0 : -1;
      }
      for (const [id, panel] of panels) {
        panel.hidden = id !== tabId;
      }
      const dl = getActiveTabDownload();
      dlBtn.disabled = !dl;
      copyBtn.disabled = !dl || typeof dl.content !== "string";
    }

    tabs.forEach((tab, idx) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "gxv-tab";
      btn.id = `gxv-tab-${tab.id}`;
      btn.setAttribute("role", "tab");
      btn.setAttribute("aria-controls", `gxv-panel-${tab.id}`);
      btn.textContent = tab.label;
      btn.addEventListener("click", () => activateTab(tab.id));
      btn.addEventListener("keydown", (ev) => {
        if (ev.key === "ArrowRight") {
          ev.preventDefault();
          const next = tabs[(idx + 1) % tabs.length];
          activateTab(next.id);
          tabButtons.get(next.id).focus();
        } else if (ev.key === "ArrowLeft") {
          ev.preventDefault();
          const prev = tabs[(idx - 1 + tabs.length) % tabs.length];
          activateTab(prev.id);
          tabButtons.get(prev.id).focus();
        }
      });
      tabButtons.set(tab.id, btn);
      tablist.appendChild(btn);

      const panel = document.createElement("div");
      panel.className = "gxv-panel";
      panel.id = `gxv-panel-${tab.id}`;
      panel.setAttribute("role", "tabpanel");
      panel.setAttribute("aria-labelledby", btn.id);
      panels.set(tab.id, panel);
      panelHost.appendChild(panel);
    });

    // Populate Structured tab
    panels.get("structured").appendChild(toSafeFragment(cur.html));

    // Populate Form (XSLT) tab
    const formPanel = panels.get("form");
    if (cur.formDocs.length > 0) {
      const toolbar = document.createElement("div");
      toolbar.className = "gxv-form-toolbar";

      if (cur.formDocs.length > 1) {
        const select = document.createElement("select");
        select.className = "gxv-select";
        cur.formDocs.forEach((fd, i) => {
          const opt = document.createElement("option");
          opt.value = String(i);
          opt.textContent = `${fd.title || fd.path} (${fd.path})`;
          select.appendChild(opt);
        });
        select.value = String(state.selectedFormIndex);
        select.addEventListener("change", () => {
          state.selectedFormIndex = Number(select.value) || 0;
          renderFormIframe();
        });
        toolbar.appendChild(select);
      }

      const auditEl = document.createElement("span");
      auditEl.className = "gxv-audit";

      const saveFormBtn = document.createElement("button");
      saveFormBtn.type = "button";
      saveFormBtn.className = "gxv-btn gxv-btn-sm";
      saveFormBtn.textContent = t.btnDownloadFormHtml;
      saveFormBtn.addEventListener("click", () => {
        const fd = cur.formDocs[state.selectedFormIndex];
        if (fd?.html) {
          triggerDownload(`${baseStem(cur.name)}-form.html`, fd.html, "text/html;charset=utf-8");
        }
      });

      toolbar.append(auditEl, saveFormBtn);
      const iframeHost = document.createElement("div");
      formPanel.append(toolbar, iframeHost);

      function renderFormIframe() {
        const fd = cur.formDocs[state.selectedFormIndex] || cur.formDocs[0];
        iframeHost.textContent = "";
        if (!fd?.html) return;
        auditEl.textContent = t.xslAudit(fd);
        const iframe = document.createElement("iframe");
        iframe.className = "sorane-gov-form";
        iframe.setAttribute("sandbox", "");
        iframe.title = fd.title || cur.doc.title || "Official Form";
        iframe.srcdoc = fd.html;
        iframeHost.appendChild(iframe);
      }
      renderFormIframe();
    } else {
      const empty = document.createElement("div");
      empty.className = "gxv-empty-form";
      const p = document.createElement("p");
      p.textContent = t.xslAttachPrompt;
      const lbl = document.createElement("label");
      lbl.className = "gxv-btn gxv-btn-sm";
      const span = document.createElement("span");
      span.textContent = t.xslPickBtn;
      const xslInput = document.createElement("input");
      xslInput.type = "file";
      xslInput.accept = ".xsl,.xslt,application/xml,text/xml";
      xslInput.hidden = true;
      xslInput.addEventListener("change", async () => {
        const file = xslInput.files?.[0];
        if (!file || !state.current || state.current.isZip) return;
        const xslBytes = new Uint8Array(await file.arrayBuffer());
        await inspectPayload({
          name: state.current.name,
          bytes: state.current.bytes,
          xslBytes,
          xslName: file.name,
        });
        state.activeTab = "form";
        renderWorkspace();
      });
      lbl.append(span, xslInput);
      empty.append(p, lbl);
      formPanel.appendChild(empty);
    }

    // Populate SVG tab
    const svgPanel = panels.get("svg");
    const svgFigure = document.createElement("figure");
    svgFigure.className = "sorane-gov-svg";
    const safeSvg = toSafeSvgElement(cur.svg);
    if (safeSvg) {
      svgFigure.appendChild(safeSvg);
    } else {
      const pre = document.createElement("pre");
      pre.className = "gxv-code";
      pre.textContent = cur.svg;
      svgFigure.appendChild(pre);
    }
    svgPanel.appendChild(svgFigure);

    // Populate Markdown tab
    const mdPre = document.createElement("pre");
    mdPre.className = "gxv-code";
    mdPre.textContent = cur.markdown;
    panels.get("markdown").appendChild(mdPre);

    // Populate JSON IR tab
    const jsonPre = document.createElement("pre");
    jsonPre.className = "gxv-code";
    jsonPre.textContent = cur.jsonText;
    panels.get("json").appendChild(jsonPre);

    // Populate Source tab
    const srcPre = document.createElement("pre");
    srcPre.className = "gxv-code";
    if (cur.isZip) {
      const entries = Array.isArray(cur.doc.package_entries) ? cur.doc.package_entries : [];
      const lines = [
        t.zipSourceNote(entries.length),
        "",
        ...entries.map((e) => `${e.path}  (${e.kind_hint}, ${formatBytes(e.size_bytes ?? 0)})`),
      ];
      srcPre.textContent = lines.join("\n");
    } else {
      const decoded = new TextDecoder("utf-8", { fatal: false }).decode(cur.bytes);
      srcPre.textContent =
        decoded.length > MAX_SOURCE_PREVIEW_CHARS
          ? decoded.slice(0, MAX_SOURCE_PREVIEW_CHARS) + t.sourceTruncated
          : decoded;
    }
    panels.get("source").appendChild(srcPre);

    workspaceEl.append(tablist, panelHost);
    activateTab(state.activeTab);
  }

  // --- File handling (drop / file picker) ---
  async function handleFiles(fileList) {
    const files = [...fileList];
    if (files.length === 0) return;
    hideNotice();

    const officeFile = files.find((f) => OFFICE_EXT_RE.test(f.name));
    if (officeFile && files.length === 1) {
      showNotice(
        t.officeTitle(officeFile.name),
        t.officeBody,
        docsUrl || undefined,
        docsUrl ? t.officeOpen : undefined,
      );
      return;
    }

    const jsonFiles = files.filter((f) => JSON_EXT_RE.test(f.name));
    const xslFiles = files.filter((f) => XSL_EXT_RE.test(f.name));
    const docFiles = files.filter(
      (f) => !JSON_EXT_RE.test(f.name) && !XSL_EXT_RE.test(f.name) && !OFFICE_EXT_RE.test(f.name),
    );

    for (const jf of jsonFiles) {
      try {
        await addCustomViewText(await jf.text());
      } catch (err) {
        setStatus(`${t.errorPrefix}${err instanceof Error ? err.message : String(err)}`, true);
        return;
      }
    }

    let xslBytes;
    let xslName;
    if (xslFiles.length > 0) {
      xslBytes = new Uint8Array(await xslFiles[0].arrayBuffer());
      xslName = xslFiles[0].name;
    }

    if (docFiles.length > 0) {
      state.sampleView = null;
      const target = docFiles[0];
      const bytes = new Uint8Array(await target.arrayBuffer());
      await inspectPayload({ name: target.name, bytes, xslBytes, xslName });
    } else if (xslBytes && state.current && !state.current.isZip) {
      await inspectPayload({
        name: state.current.name,
        bytes: state.current.bytes,
        xslBytes,
        xslName,
      });
      state.activeTab = "form";
      renderWorkspace();
    }
  }

  fileInput.addEventListener("change", async () => {
    if (fileInput.files?.length) {
      await handleFiles(fileInput.files);
      fileInput.value = "";
    }
  });

  dropzone.addEventListener("dragover", (ev) => {
    ev.preventDefault();
    dropzone.classList.add("is-dragover");
  });
  dropzone.addEventListener("dragleave", () => {
    dropzone.classList.remove("is-dragover");
  });
  dropzone.addEventListener("drop", async (ev) => {
    ev.preventDefault();
    dropzone.classList.remove("is-dragover");
    if (ev.dataTransfer?.files?.length) {
      await handleFiles(ev.dataTransfer.files);
    }
  });
  dropzone.addEventListener("keydown", (ev) => {
    if (ev.key === "Enter" || ev.key === " ") {
      ev.preventDefault();
      fileInput.click();
    }
  });

  setStatus(t.readyWasm);
}

for (const el of document.querySelectorAll('[data-sorane-gov-xml-viewer="true"]')) {
  mountViewer(el);
}
