// SPDX-License-Identifier: MIT OR Apache-2.0

const OFFICE_EXT_RE = /\.(docx|xlsx|pptx|jtd|vsdx|wpd|odt|ods|odp)$/i;
const PDF_EXT_RE = /\.pdf$/i;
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
    formatsSummary: "対応フォーマット一覧（@sorane/xml）",
    formatsLoading: "対応フォーマットを読み込み中…",
    colPriority: "優先度",
    colId: "ID",
    colKind: "種別",
    colLabel: "フォーマット名",
    loadingWasm: "@sorane/xml WebAssembly を読み込み中…",
    readyWasm: "@sorane/xml WebAssembly 準備完了（ローカル処理）",
    parsing: "ローカルで解析中…",
    loadedSummary: (name, kind, sigSummary) =>
      `${name} を解析しました（${kind}${sigSummary ? ` / ${sigSummary}` : ""}）`,
    sigNone: "XML署名なし",
    sigPresent: (n) => `XML署名 ${n}件（メタデータ検出・一部未検証）`,
    sigVerified: (n, tsCount) =>
      tsCount > 0
        ? `XML署名 ${n}件・タイムスタンプ ${tsCount}件（整合性OK・信頼チェーン未評価）`
        : `XML署名 ${n}件（整合性OK・信頼チェーン未評価）`,
    sigMismatch: (n) => `XML署名 ${n}件（署名またはタイムスタンプ不一致を検出）`,
    sigReportTitle: "オフライン XMLDSig 署名・RFC 3161 タイムスタンプ検証",
    sigReportNote: "暗号学的ダイジェスト・署名値・タイムスタンプインプリントの整合性のみ検証しています（信頼アンカー未指定のため signer_trust: not_evaluated）。",
    auditClean: "セキュリティ監査: 問題なし",
    auditFindings: (n) => `セキュリティ監査: ${n}件のリスクを検出`,
    auditBlocked: "厳格パーサによりブロック",
    auditReportTitle: "オフライン XML 静的セキュリティ監査（XXE / XInclude / XSLT / ZIP / XSW）",
    auditReportNote: "ファイル内の DOCTYPE/外部エンティティ・XInclude・XSLT 危険関数・エンコーディング・ZIP 異常・XML 署名ラッピング（XSW）をローカルで静的検査しました。",
    auditEncoding: (enc) => `検出エンコーディング: ${enc}`,
    cdrClean: "CDR 検査済: 除去不要",
    cdrActions: (stripped, rewritten, invalidated) =>
      `CDR 無害化可 (除去 ${stripped} / 書換 ${rewritten}${invalidated ? "・署名無効化あり" : ""})`,
    cdrReportTitle: "オフライン CDR 無害化レポート（Content Disarm & Reconstruction）",
    cdrProfileLabel: "CDR プロファイル",
    cdrSignatureInvalidated: "注意: 無害化に伴い元の XML 電子署名は無効化されます。",
    btnDisarm: "無害化 (CDR) 保存",
    btnSarif: "SARIF 保存",
    disarmSaved: (filename, stripped, rewritten) =>
      `CDR 無害化済みファイルを保存しました: ${filename}（除去 ${stripped} / 書換 ${rewritten}）`,
    tabStructured: "構造化ビュー",
    tabForm: "様式プレビュー (XSLT)",
    tabSvg: "サマリー / 地図 SVG",
    tabMarkdown: "Markdown",
    tabJson: "JSON IR",
    tabSource: "原文 / 内容",
    btnPrint: "印刷",
    btnPrintableHtml: "印刷用 HTML",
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
    pdfTitle: (name) => `${name} は PDF ファイルです。`,
    pdfBody: "PDF（PAdES 署名・RFC 3161 タイムスタンプ・公的トラストアンカー検証）および ZIP 内 PDF の署名検証には、単体オフライン版「公文書ビューア」をご利用ください。",
    pdfOpen: "単体オフラインビューアを開く",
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
    formatsSummary: "Supported formats (@sorane/xml)",
    formatsLoading: "Loading supported formats…",
    colPriority: "Priority",
    colId: "ID",
    colKind: "Kind",
    colLabel: "Format",
    loadingWasm: "Loading @sorane/xml WebAssembly…",
    readyWasm: "@sorane/xml WebAssembly ready (local processing)",
    parsing: "Inspecting locally…",
    loadedSummary: (name, kind, sigSummary) =>
      `Inspected ${name} (${kind}${sigSummary ? ` / ${sigSummary}` : ""})`,
    sigNone: "No XML signature",
    sigPresent: (n) => `${n} XML signature(s) (unverified / unsupported)`,
    sigVerified: (n, tsCount) =>
      tsCount > 0
        ? `${n} XML signature(s) · ${tsCount} timestamp(s) (integrity OK, trust not evaluated)`
        : `${n} XML signature(s) (integrity OK, trust not evaluated)`,
    sigMismatch: (n) => `${n} XML signature(s) (signature or timestamp mismatch detected)`,
    sigReportTitle: "Offline XMLDSig & RFC 3161 timestamp verification",
    sigReportNote: "Verifies cryptographic digest, signature value, and RFC 3161 timestamp imprint integrity locally without evaluating CA trust chains (signer_trust: not_evaluated).",
    auditClean: "Security audit: clean",
    auditFindings: (n) => `Security audit: ${n} finding(s)`,
    auditBlocked: "Blocked by strict parser",
    auditReportTitle: "Offline XML static security audit (XXE / XInclude / XSLT / ZIP / XSW)",
    auditReportNote: "Statically scans the input locally for DOCTYPE/external entities, XInclude, dangerous XSLT calls, encoding tricks, ZIP anomalies, and XML Signature Wrapping (XSW).",
    auditEncoding: (enc) => `Detected encoding: ${enc}`,
    cdrClean: "CDR check: clean",
    cdrActions: (stripped, rewritten, invalidated) =>
      `CDR ready (stripped ${stripped} / rewritten ${rewritten}${invalidated ? " · signature invalidated" : ""})`,
    cdrReportTitle: "Offline CDR Disarm Report (Content Disarm & Reconstruction)",
    cdrProfileLabel: "CDR profile",
    cdrSignatureInvalidated: "Note: Disarming invalidates the original XML digital signature.",
    btnDisarm: "Save Disarmed (CDR)",
    btnSarif: "Save SARIF",
    disarmSaved: (filename, stripped, rewritten) =>
      `Saved CDR disarmed file: ${filename} (stripped ${stripped} / rewritten ${rewritten})`,
    tabStructured: "Structured",
    tabForm: "Form (XSLT)",
    tabSvg: "Summary / Map SVG",
    tabMarkdown: "Markdown",
    tabJson: "JSON IR",
    tabSource: "Source",
    btnPrint: "Print",
    btnPrintableHtml: "Printable HTML",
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
    pdfTitle: (name) => `${name} is a PDF file.`,
    pdfBody: "For PDF (PAdES signature, RFC 3161 timestamp, and official trust-anchor verification) and ZIP-embedded PDF verification, open the standalone offline viewer.",
    pdfOpen: "Open standalone offline viewer",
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
    id: "moj-map",
    labelJa: "法務局 地図 XML (SVG描画)",
    labelEn: "MOJ Cadastral Map XML (SVG)",
    filename: "kasumigaseki-map.xml",
    xml: `<?xml version="1.0" encoding="UTF-8"?>
<地図 xmlns="http://www.moj.go.jp/MINJI/tizu/v1">
  <地図名>千代田区霞が関一丁目</地図名>
  <市区町村コード>13101</市区町村コード>
  <市区町村名>千代田区</市区町村名>
  <座標系>公共座標9系</座標系>
  <測地系判別>変換</測地系判別>
  <縮尺分母>500</縮尺分母>
  <空間属性>
    <GM_Point id="P1"><GM_Point.position><DirectPosition><X>100.0</X><Y>200.0</Y></DirectPosition></GM_Point.position></GM_Point>
    <GM_Point id="P2"><GM_Point.position><DirectPosition><X>100.0</X><Y>220.0</Y></DirectPosition></GM_Point.position></GM_Point>
    <GM_Point id="P3"><GM_Point.position><DirectPosition><X>110.0</X><Y>220.0</Y></DirectPosition></GM_Point.position></GM_Point>
    <GM_Point id="P4"><GM_Point.position><DirectPosition><X>110.0</X><Y>200.0</Y></DirectPosition></GM_Point.position></GM_Point>
    <GM_Curve id="C1"><GM_Curve.segment><GM_LineStringSegment><GM_LineStringSegment.interpolation>linear</GM_LineStringSegment.interpolation><GM_LineStringSegment.controlPoint><GM_PointArray.column><GM_Position.indirect><GM_PointRef idref="P1"/></GM_Position.indirect></GM_PointArray.column><GM_PointArray.column><GM_Position.indirect><GM_PointRef idref="P2"/></GM_Position.indirect></GM_PointArray.column></GM_LineStringSegment.controlPoint></GM_LineStringSegment></GM_Curve.segment></GM_Curve>
    <GM_Curve id="C2"><GM_Curve.segment><GM_LineStringSegment><GM_LineStringSegment.controlPoint><GM_PointArray.column><GM_Position.indirect><GM_PointRef idref="P3"/></GM_Position.indirect></GM_PointArray.column><GM_PointArray.column><GM_Position.indirect><GM_PointRef idref="P2"/></GM_Position.indirect></GM_PointArray.column></GM_LineStringSegment.controlPoint></GM_LineStringSegment></GM_Curve.segment></GM_Curve>
    <GM_Curve id="C3"><GM_Curve.segment><GM_LineStringSegment><GM_LineStringSegment.controlPoint><GM_PointArray.column><GM_Position.indirect><GM_PointRef idref="P3"/></GM_Position.indirect></GM_PointArray.column><GM_PointArray.column><GM_Position.direct><X>110.0</X><Y>200.0</Y></GM_Position.direct></GM_PointArray.column></GM_LineStringSegment.controlPoint></GM_LineStringSegment></GM_Curve.segment></GM_Curve>
    <GM_Curve id="C4"><GM_Curve.segment><GM_LineStringSegment><GM_LineStringSegment.controlPoint><GM_PointArray.column><GM_Position.indirect><GM_PointRef idref="P4"/></GM_Position.indirect></GM_PointArray.column><GM_PointArray.column><GM_Position.indirect><GM_PointRef idref="P1"/></GM_Position.indirect></GM_PointArray.column></GM_LineStringSegment.controlPoint></GM_LineStringSegment></GM_Curve.segment></GM_Curve>
    <GM_Surface id="S1">
      <GM_Surface.patch><GM_Polygon><GM_Polygon.boundary><GM_SurfaceBoundary><GM_SurfaceBoundary.exterior><GM_Ring><GM_CompositeCurve.generator idref="C1"/><GM_CompositeCurve.generator idref="C2"/><GM_CompositeCurve.generator idref="C3"/><GM_CompositeCurve.generator idref="C4"/></GM_Ring></GM_SurfaceBoundary.exterior></GM_SurfaceBoundary></GM_Polygon.boundary></GM_Polygon></GM_Surface.patch>
    </GM_Surface>
    <GM_Point id="P5"><GM_Point.position><DirectPosition><X>100.0</X><Y>235.0</Y></DirectPosition></GM_Point.position></GM_Point>
    <GM_Point id="P6"><GM_Point.position><DirectPosition><X>110.0</X><Y>235.0</Y></DirectPosition></GM_Point.position></GM_Point>
    <GM_Curve id="C5"><GM_Curve.segment><GM_LineStringSegment><GM_LineStringSegment.controlPoint><GM_PointArray.column><GM_Position.indirect><GM_PointRef idref="P2"/></GM_Position.indirect></GM_PointArray.column><GM_PointArray.column><GM_Position.indirect><GM_PointRef idref="P5"/></GM_Position.indirect></GM_PointArray.column><GM_PointArray.column><GM_Position.indirect><GM_PointRef idref="P6"/></GM_Position.indirect></GM_PointArray.column><GM_PointArray.column><GM_Position.indirect><GM_PointRef idref="P3"/></GM_Position.indirect></GM_PointArray.column><GM_PointArray.column><GM_Position.indirect><GM_PointRef idref="P2"/></GM_Position.indirect></GM_PointArray.column></GM_LineStringSegment.controlPoint></GM_LineStringSegment></GM_Curve.segment></GM_Curve>
    <GM_Surface id="S2">
      <GM_Surface.patch><GM_Polygon><GM_Polygon.boundary><GM_SurfaceBoundary><GM_SurfaceBoundary.exterior><GM_Ring><GM_CompositeCurve.generator idref="C5"/></GM_Ring></GM_SurfaceBoundary.exterior></GM_SurfaceBoundary></GM_Polygon.boundary></GM_Polygon></GM_Surface.patch>
    </GM_Surface>
  </空間属性>
  <主題属性>
    <筆 id="H1">
      <大字名>霞が関</大字名>
      <丁目名>一丁目</丁目名>
      <地番>1-1</地番>
      <精度区分>甲一</精度区分>
      <座標値種別>図上測定</座標値種別>
      <形状 idref="S1"/>
    </筆>
    <筆 id="H2">
      <大字名>霞が関</大字名>
      <丁目名>一丁目</丁目名>
      <地番>1-2</地番>
      <精度区分>甲一</精度区分>
      <座標値種別>図上測定</座標値種別>
      <形状 idref="S2"/>
    </筆>
  </主題属性>
</地図>`,
  },
  {
    id: "edinet-xbrl",
    labelJa: "EDINET 有価証券報告書 XBRL",
    labelEn: "EDINET XBRL Report",
    filename: "edinet-sample.xbrl",
    xml: `<?xml version="1.0" encoding="UTF-8"?>
<xbrli:xbrl
  xmlns:xbrli="http://www.xbrl.org/2003/instance"
  xmlns:xbrldi="http://xbrl.org/2006/xbrldi"
  xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"
  xmlns:iso4217="http://www.xbrl.org/2003/iso4217"
  xmlns:jpdei_cor="http://disclosure.edinet-fsa.go.jp/taxonomy/jpdei/2023-11-01/jpdei_cor"
  xmlns:jppfs_cor="http://disclosure.edinet-fsa.go.jp/taxonomy/jppfs/2023-11-01/jppfs_cor"
  xmlns:jpcrp_cor="http://disclosure.edinet-fsa.go.jp/taxonomy/jpcrp/2023-11-01/jpcrp_cor">
  <xbrli:context id="CurrentYearDuration">
    <xbrli:entity><xbrli:identifier scheme="http://disclosure.edinet-fsa.go.jp">E99999-000</xbrli:identifier></xbrli:entity>
    <xbrli:period><xbrli:startDate>2025-04-01</xbrli:startDate><xbrli:endDate>2026-03-31</xbrli:endDate></xbrli:period>
  </xbrli:context>
  <xbrli:context id="CurrentYearInstant">
    <xbrli:entity><xbrli:identifier scheme="http://disclosure.edinet-fsa.go.jp">E99999-000</xbrli:identifier></xbrli:entity>
    <xbrli:period><xbrli:instant>2026-03-31</xbrli:instant></xbrli:period>
    <xbrli:scenario><xbrldi:explicitMember dimension="jpcrp_cor:ConsolidatedOrNonConsolidatedAxis">jpcrp_cor:ConsolidatedMember</xbrldi:explicitMember></xbrli:scenario>
  </xbrli:context>
  <xbrli:unit id="JPY"><xbrli:measure>iso4217:JPY</xbrli:measure></xbrli:unit>
  <xbrli:unit id="Shares"><xbrli:measure>xbrli:shares</xbrli:measure></xbrli:unit>
  <xbrli:unit id="JPYPerShare">
    <xbrli:divide>
      <xbrli:unitNumerator><xbrli:measure>iso4217:JPY</xbrli:measure></xbrli:unitNumerator>
      <xbrli:unitDenominator><xbrli:measure>xbrli:shares</xbrli:measure></xbrli:unitDenominator>
    </xbrli:divide>
  </xbrli:unit>
  <jpdei_cor:DocumentTypeDEI contextRef="FilingDateInstant">有価証券報告書</jpdei_cor:DocumentTypeDEI>
  <jpdei_cor:EDINETCodeDEI contextRef="FilingDateInstant">E99999</jpdei_cor:EDINETCodeDEI>
  <jpdei_cor:FilerNameInJapaneseDEI contextRef="FilingDateInstant">株式会社そらねホールディングス</jpdei_cor:FilerNameInJapaneseDEI>
  <jpdei_cor:SecurityCodeDEI contextRef="FilingDateInstant">99990</jpdei_cor:SecurityCodeDEI>
  <jppfs_cor:NetSales contextRef="CurrentYearDuration" unitRef="JPY">1250000000</jppfs_cor:NetSales>
  <jppfs_cor:OperatingIncome contextRef="CurrentYearDuration" unitRef="JPY" sign="-">45000000</jppfs_cor:OperatingIncome>
  <jppfs_cor:TotalAssets contextRef="CurrentYearInstant" unitRef="JPY">3800000000</jppfs_cor:TotalAssets>
  <jpcrp_cor:BasicEarningsLossPerShareSummaryOfBusinessResults contextRef="CurrentYearDuration" unitRef="JPYPerShare">142.50</jpcrp_cor:BasicEarningsLossPerShareSummaryOfBusinessResults>
</xbrli:xbrl>`,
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

/** Belt-and-suspenders DOM sanitizer for HTML fragments returned by `@sorane/xml`. */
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

/** Safely parse a summary SVG returned by `@sorane/xml`. */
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

function decodeBase64Bytes(base64) {
  const binary = atob(base64);
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    out[i] = binary.charCodeAt(i);
  }
  return out;
}

async function mountViewer(root) {
  const lang = root.dataset.lang === "en" ? "en" : "ja";
  const t = STRINGS[lang];
  const loaderUrl = new URL(root.dataset.loaderUrl || "./assets/gov-xml-viewer/wasm/loader.mjs", document.baseURI).href;
  const viewsUrl = root.dataset.viewsUrl ? new URL(root.dataset.viewsUrl, document.baseURI).href : "";
  const docsUrl = root.dataset.docsUrl || "";
  const standaloneViewerUrl = root.dataset.standaloneViewerUrl || "";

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
    cdrProfile: "gov_document",
    current: null, // { name, bytes, isZip, sha256?, xslBytes?, xslName?, doc, html, svg, markdown, jsonText, formDocs, matchInfo, sigVerifications, securityAudit, cdrReport?, cdrResult? }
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
          const initFn = mod.initXml ?? mod.initGovXml;
          if (typeof initFn !== "function") {
            throw new Error("Missing @sorane/xml Wasm initializer export");
          }
          await initFn({ variant: "full" });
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

  function formatUnixIso(sec) {
    if (typeof sec !== "number" || !Number.isFinite(sec)) return "";
    return new Date(sec * 1000).toISOString().replace(".000Z", "Z");
  }

  function matchingCertSummary(certs) {
    if (!Array.isArray(certs) || certs.length === 0) return "";
    const cert = certs.find((c) => c?.matching_key) || certs[0];
    const id = cert?.identity;
    if (!id) return "";
    const subject = id.subject_cn || id.subject || "";
    const issuer = id.issuer_cn || id.issuer || "";
    const period = id.not_before && id.not_after ? `${id.not_before}..${id.not_after}` : "";
    return [subject ? `Cert=${subject}` : "", issuer ? `Issuer=${issuer}` : "", period].filter(Boolean).join(" / ");
  }

  function summarizeSignatures(sigCount, verifications) {
    if (sigCount === 0) {
      return { badgeClass: "sorane-gov-sig-none", badgeText: t.sigNone, statusNote: "" };
    }
    if (Array.isArray(verifications) && verifications.length > 0) {
      const timestamps = verifications.flatMap((v) => (Array.isArray(v?.timestamps) ? v.timestamps : []));
      const hasMismatch = verifications.some(
        (v) =>
          v?.signature_value?.status === "mismatch" ||
          (Array.isArray(v?.references) && v.references.some((r) => r?.digest?.status === "mismatch")) ||
          (Array.isArray(v?.timestamps) && v.timestamps.some((ts) => ts?.check?.status === "mismatch")),
      );
      if (hasMismatch) {
        return {
          badgeClass: "sorane-gov-sig-mismatch",
          badgeText: t.sigMismatch(sigCount),
          statusNote: t.sigMismatch(sigCount),
        };
      }
      const allMatched = verifications.every(
        (v) =>
          v?.signature_value?.status === "match" &&
          (!Array.isArray(v?.references) ||
            v.references.every((r) => r?.digest?.status === "match")) &&
          (!Array.isArray(v?.timestamps) ||
            v.timestamps.every((ts) => ts?.check?.status === "match")),
      );
      if (allMatched) {
        const label = t.sigVerified(sigCount, timestamps.length);
        return {
          badgeClass: "sorane-gov-sig-verified",
          badgeText: label,
          statusNote: label,
        };
      }
    }
    return {
      badgeClass: "sorane-gov-sig-present",
      badgeText: t.sigPresent(sigCount),
      statusNote: t.sigPresent(sigCount),
    };
  }

  function summarizeSecurityAudit(audit) {
    if (!audit || typeof audit !== "object") return null;
    const findings = Array.isArray(audit.findings) ? audit.findings : [];
    if (audit.safe !== false && findings.length === 0) {
      return {
        badgeClass: "gxv-audit-clean",
        badgeText: t.auditClean,
        findings,
        blocked: Boolean(audit.blocked_by_strict_parser),
      };
    }
    // Align with soraneMark v0.13.1: static security audit findings are surfaced as caution
    // (`gxv-audit-warn`); red (`sorane-gov-sig-mismatch`) is reserved for authenticity/signature failure.
    return {
      badgeClass: "gxv-audit-warn",
      badgeText: t.auditFindings(findings.length),
      findings,
      blocked: Boolean(audit.blocked_by_strict_parser),
    };
  }

  function buildSecurityAuditReport(audit) {
    const info = summarizeSecurityAudit(audit);
    if (!info || info.findings.length === 0) return null;

    const report = document.createElement("div");
    report.className = "gxv-audit-report";
    report.dataset.gxvAuditReport = "true";
    if (info.blocked) {
      report.dataset.gxvAuditBlocked = "true";
    }

    const headRow = document.createElement("div");
    headRow.className = "gxv-audit-report-head";
    const heading = document.createElement("strong");
    heading.textContent = t.auditReportTitle;
    headRow.appendChild(heading);

    if (info.blocked) {
      const blockedBadge = document.createElement("span");
      blockedBadge.className = "gxv-audit-badge gxv-audit-warn";
      blockedBadge.textContent = t.auditBlocked;
      headRow.appendChild(blockedBadge);
    }

    const list = document.createElement("ul");
    list.className = "gxv-audit-report-list";
    for (const f of info.findings) {
      const li = document.createElement("li");
      li.className = "gxv-audit-finding";

      const sev = String(f?.severity || "medium").toLowerCase();
      const sevBadge = document.createElement("span");
      sevBadge.className = `gxv-audit-sev gxv-audit-sev-${sev.replace(/[^a-z0-9_-]/g, "")}`;
      sevBadge.textContent = sev.toUpperCase();

      const codeEl = document.createElement("code");
      codeEl.className = "gxv-audit-code";
      codeEl.textContent = String(f?.code || "finding");

      const msgEl = document.createElement("span");
      const loc = f?.location ? ` (${f.location})` : "";
      msgEl.textContent = ` ${String(f?.message || "")}${loc}`;

      li.append(sevBadge, " ", codeEl, msgEl);

      if (f?.snippet) {
        const snippetEl = document.createElement("pre");
        snippetEl.className = "gxv-audit-snippet";
        snippetEl.textContent = String(f.snippet).slice(0, 240);
        li.appendChild(snippetEl);
      }
      list.appendChild(li);
    }

    const note = document.createElement("p");
    note.className = "gxv-sig-report-note";
    const enc = audit.detected_encoding ? ` (${t.auditEncoding(audit.detected_encoding)})` : "";
    note.textContent = `${t.auditReportNote}${enc}`;

    report.append(headRow, list, note);
    return report;
  }

  function renderBlockedAuditWorkspace(name, bytes, securityAudit, errorMessage) {
    state.current = null;
    workspaceEl.hidden = false;
    workspaceEl.textContent = "";

    const summary = document.createElement("div");
    summary.className = "gxv-summary";

    const meta = document.createElement("div");
    meta.className = "gxv-summary-meta";
    const auditInfo = summarizeSecurityAudit(securityAudit);
    if (auditInfo) {
      const auditBadge = document.createElement("span");
      auditBadge.className = `gxv-audit-badge ${auditInfo.badgeClass}`;
      auditBadge.dataset.gxvAuditBadge = "true";
      auditBadge.textContent = auditInfo.badgeText;
      meta.appendChild(auditBadge);
    }
    const fileLabel = document.createElement("span");
    fileLabel.className = "gxv-summary-file";
    fileLabel.textContent = `${name} (${formatBytes(bytes.byteLength)})`;
    const titleEl = document.createElement("h2");
    titleEl.className = "gxv-summary-title";
    titleEl.textContent = name;
    meta.append(fileLabel, titleEl);

    const actions = document.createElement("div");
    actions.className = "gxv-summary-actions";
    const clearBtn = document.createElement("button");
    clearBtn.type = "button";
    clearBtn.className = "gxv-btn gxv-btn-sm";
    clearBtn.textContent = t.btnClear;
    clearBtn.addEventListener("click", () => {
      state.current = null;
      renderWorkspace();
      setStatus(t.readyWasm);
    });
    actions.appendChild(clearBtn);
    summary.append(meta, actions);
    workspaceEl.appendChild(summary);

    const reportEl = buildSecurityAuditReport(securityAudit);
    if (reportEl) {
      workspaceEl.appendChild(reportEl);
    }

    const errPanel = document.createElement("div");
    errPanel.className = "gxv-panel";
    const errText = document.createElement("p");
    errText.className = "gxv-audit";
    errText.textContent = `${t.errorPrefix}${errorMessage}`;
    errPanel.appendChild(errText);
    workspaceEl.appendChild(errPanel);
  }

  function summarizeCdrReport(report) {
    if (!report || typeof report !== "object") return null;
    const stripped = Number(report.stripped_count ?? 0);
    const rewritten = Number(report.rewritten_count ?? 0);
    const invalidated = Boolean(report.signature_invalidated);
    if (stripped > 0 || rewritten > 0) {
      return {
        badgeClass: invalidated || report.output_safe === false ? "gxv-audit-warn" : "gxv-audit-clean",
        badgeText: t.cdrActions(stripped, rewritten, invalidated),
        stripped,
        rewritten,
        invalidated,
      };
    }
    return {
      badgeClass: report.output_safe === false ? "gxv-audit-warn" : "gxv-audit-clean",
      badgeText: t.cdrClean,
      stripped,
      rewritten,
      invalidated,
    };
  }

  function buildCdrReportPanel(cur) {
    const res = cur.cdrResult;
    const report = res?.report ?? cur.cdrReport;
    if (!res && (!report || ((report.stripped_count ?? 0) === 0 && (report.rewritten_count ?? 0) === 0))) {
      return null;
    }

    const panel = document.createElement("div");
    panel.className = "gxv-cdr-report";
    panel.dataset.gxvCdrReport = "true";

    const headRow = document.createElement("div");
    headRow.className = "gxv-audit-report-head";
    const heading = document.createElement("strong");
    heading.textContent = t.cdrReportTitle;
    headRow.appendChild(heading);

    if (res?.sarif_json) {
      const sarifBtn = document.createElement("button");
      sarifBtn.type = "button";
      sarifBtn.className = "gxv-btn gxv-btn-sm";
      sarifBtn.dataset.gxvSarifBtn = "true";
      sarifBtn.textContent = t.btnSarif;
      sarifBtn.addEventListener("click", () => {
        triggerDownload(`${baseStem(cur.name)}.sarif.json`, res.sarif_json, "application/sarif+json;charset=utf-8");
      });
      headRow.appendChild(sarifBtn);
    }
    panel.appendChild(headRow);

    if (report) {
      const metaLine = document.createElement("p");
      metaLine.className = "gxv-cdr-meta";
      const parts = [
        `profile=${report.profile || state.cdrProfile}`,
        `stripped=${report.stripped_count ?? 0}`,
        `rewritten=${report.rewritten_count ?? 0}`,
      ];
      if (report.input_sha256) parts.push(`in=${String(report.input_sha256).slice(0, 16)}…`);
      if (report.output_sha256) parts.push(`out=${String(report.output_sha256).slice(0, 16)}…`);
      metaLine.textContent = parts.join(" · ");
      panel.appendChild(metaLine);

      if (Array.isArray(report.actions) && report.actions.length > 0) {
        const list = document.createElement("ul");
        list.className = "gxv-audit-report-list";
        for (const act of report.actions) {
          const li = document.createElement("li");
          li.className = "gxv-audit-finding";
          const codeEl = document.createElement("code");
          codeEl.className = "gxv-audit-code";
          codeEl.textContent = String(act?.rule_id || act?.kind || "CDR");
          const loc = act?.location ? ` (${act.location})` : "";
          const msgEl = document.createElement("span");
          msgEl.textContent = ` ${String(act?.detail || "")}${loc}`;
          li.append(codeEl, msgEl);
          list.appendChild(li);
        }
        panel.appendChild(list);
      }

      if (report.signature_invalidated) {
        const warnNote = document.createElement("p");
        warnNote.className = "gxv-sig-report-note";
        warnNote.textContent = t.cdrSignatureInvalidated;
        panel.appendChild(warnNote);
      }
    }

    return panel;
  }

  async function disarmCurrentDocument(profile = state.cdrProfile) {
    const cur = state.current;
    if (!cur) {
      throw new Error("No document is currently loaded.");
    }
    const api = await ensureApi();
    if (typeof api.disarmDocumentJson !== "function") {
      throw new Error("CDR disarmDocumentJson is unavailable in this @sorane/xml runtime.");
    }
    const raw = await api.disarmDocumentJson(cur.bytes, { disarm: { profile } });
    const parsed = JSON.parse(raw);
    const ext = String(parsed.extension || (cur.isZip ? "zip" : "xml")).replace(/^\./, "");
    const filename = `${baseStem(cur.name)}.disarmed.${ext}`;
    const mimeType = parsed.mime_type || "application/xml";
    const outputBytes = typeof parsed.output_base64 === "string" && parsed.output_base64
      ? decodeBase64Bytes(parsed.output_base64)
      : new Uint8Array();
    cur.cdrResult = { ...parsed, filename, mimeType };
    if (parsed.report && typeof parsed.report === "object") {
      cur.cdrReport = parsed.report;
    }
    return { ...parsed, filename, mimeType, bytes: outputBytes };
  }

  // --- Core inspection & rendering ---
  async function inspectPayload({ name, bytes, xslBytes, xslName }) {
    setStatus(t.parsing);
    let securityAudit = null;
    let cdrReport = null;
    let sha256 = null;
    try {
      const api = await ensureApi();
      const views = activeViews();
      const hasViews = views.length > 0;
      const zip = isZipBytes(bytes, name);

      let doc = null;
      let markdown = null;
      let html = null;
      let svg = null;

      if (!hasViews && typeof api.processDocumentJson === "function") {
        try {
          const proc = JSON.parse(await api.processDocumentJson(bytes));
          sha256 = typeof proc.sha256 === "string" ? proc.sha256 : null;
          if (proc.security_audit && typeof proc.security_audit === "object") {
            securityAudit = proc.security_audit;
          }
          if (proc.disarm_report && typeof proc.disarm_report === "object") {
            cdrReport = proc.disarm_report;
          }
          if (securityAudit?.blocked_by_strict_parser || (proc.inspect_error && !proc.document)) {
            throw new Error(proc.inspect_error || t.auditBlocked);
          }
          if (proc.document && typeof proc.document === "object") {
            doc = proc.document;
          }
          if (typeof proc.markdown === "string") {
            markdown = proc.markdown;
          }
        } catch (err) {
          if (securityAudit?.blocked_by_strict_parser) {
            throw err;
          }
          // Fall back to discrete inspect APIs below if one-shot pipeline failed non-fatally.
        }
      }

      if (!securityAudit && typeof api.auditXmlSecurityJson === "function") {
        try {
          securityAudit = JSON.parse(await api.auditXmlSecurityJson(bytes));
        } catch {
          securityAudit = null;
        }
      }

      if (!cdrReport && hasViews && typeof api.processDocumentJson === "function") {
        try {
          const proc = JSON.parse(await api.processDocumentJson(bytes));
          sha256 = typeof proc.sha256 === "string" ? proc.sha256 : sha256;
          if (proc.disarm_report && typeof proc.disarm_report === "object") {
            cdrReport = proc.disarm_report;
          }
        } catch {
          // Non-fatal when custom view inspection succeeds.
        }
      }

      if (doc && markdown !== null && !hasViews) {
        [html, svg] = await Promise.all([
          api.inspectXmlHtml(bytes),
          api.inspectXmlSvg(bytes),
        ]);
      } else {
        const [jsonText, htmlOut, markdownOut, svgOut] = await Promise.all([
          hasViews ? api.inspectXmlWithViewsJson(bytes, views) : api.inspectXmlJson(bytes),
          hasViews ? api.inspectXmlWithViewsHtml(bytes, views) : api.inspectXmlHtml(bytes),
          hasViews ? api.inspectXmlWithViewsMarkdown(bytes, views) : api.inspectXmlMarkdown(bytes),
          api.inspectXmlSvg(bytes),
        ]);
        doc = JSON.parse(jsonText);
        html = htmlOut;
        markdown = markdownOut;
        svg = svgOut;
      }

      let matchInfo = null;
      if (hasViews && !zip) {
        try {
          matchInfo = JSON.parse(await api.matchViewsJson(bytes, views));
        } catch {
          matchInfo = null;
        }
      }

      const sigCount = Array.isArray(doc.signatures) ? doc.signatures.length : 0;
      let sigVerifications = [];
      if (
        !zip &&
        sigCount > 0 &&
        bytes.byteLength <= 16 * 1024 * 1024 &&
        typeof api.verifyXmlSignaturesJson === "function"
      ) {
        try {
          const verified = JSON.parse(await api.verifyXmlSignaturesJson(bytes));
          if (Array.isArray(verified)) {
            sigVerifications = verified;
          }
        } catch {
          sigVerifications = [];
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
        sha256,
        xslBytes,
        xslName,
        doc,
        html,
        svg,
        markdown,
        jsonText: JSON.stringify(doc, null, 2),
        formDocs,
        matchInfo,
        sigVerifications,
        securityAudit,
        cdrReport,
        cdrResult: null,
      };
      state.selectedFormIndex = 0;

      const sigInfo = summarizeSignatures(sigCount, sigVerifications);
      const matchMsg = matchInfo ? t.viewMatched(matchInfo) : "";
      const summaryLine = t.loadedSummary(name, doc.kind || "xml", sigInfo.statusNote);
      setStatus(matchMsg ? `${summaryLine} — ${matchMsg}` : summaryLine);
      renderWorkspace();
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      setStatus(`${t.errorPrefix}${msg}`, true);
      if (securityAudit && Array.isArray(securityAudit.findings) && securityAudit.findings.length > 0) {
        renderBlockedAuditWorkspace(name, bytes, securityAudit, msg);
      }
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
    const sigInfo = summarizeSignatures(sigCount, cur.sigVerifications);
    const sigBadge = document.createElement("span");
    sigBadge.className = `sorane-gov-sig ${sigInfo.badgeClass}`;
    sigBadge.textContent = sigInfo.badgeText;
    const auditInfo = summarizeSecurityAudit(cur.securityAudit);
    const cdrInfo = summarizeCdrReport(cur.cdrReport);
    const fileLabel = document.createElement("span");
    fileLabel.className = "gxv-summary-file";
    fileLabel.textContent = `${cur.name} (${formatBytes(cur.bytes.byteLength)})`;
    const titleEl = document.createElement("h2");
    titleEl.className = "gxv-summary-title";
    titleEl.textContent = cur.doc.title || cur.name;
    meta.append(kindBadge, sigBadge);
    if (auditInfo) {
      const auditBadge = document.createElement("span");
      auditBadge.className = `gxv-audit-badge ${auditInfo.badgeClass}`;
      auditBadge.dataset.gxvAuditBadge = "true";
      auditBadge.textContent = auditInfo.badgeText;
      meta.appendChild(auditBadge);
    }
    if (cdrInfo) {
      const cdrBadge = document.createElement("span");
      cdrBadge.className = `gxv-audit-badge ${cdrInfo.badgeClass}`;
      cdrBadge.dataset.gxvCdrBadge = "true";
      cdrBadge.textContent = cdrInfo.badgeText;
      meta.appendChild(cdrBadge);
    }
    meta.append(fileLabel, titleEl);

    const actions = document.createElement("div");
    actions.className = "gxv-summary-actions";

    const cdrProfileSelect = document.createElement("select");
    cdrProfileSelect.className = "gxv-select gxv-cdr-select";
    cdrProfileSelect.dataset.gxvCdrProfile = "true";
    cdrProfileSelect.setAttribute("aria-label", t.cdrProfileLabel);
    for (const prof of ["gov_document", "strict", "ai_ingest"]) {
      const opt = document.createElement("option");
      opt.value = prof;
      opt.textContent = prof;
      opt.selected = state.cdrProfile === prof;
      cdrProfileSelect.appendChild(opt);
    }
    cdrProfileSelect.addEventListener("change", () => {
      state.cdrProfile = cdrProfileSelect.value;
    });

    const disarmBtn = document.createElement("button");
    disarmBtn.type = "button";
    disarmBtn.className = "gxv-btn gxv-btn-sm";
    disarmBtn.dataset.gxvDisarmBtn = "true";
    disarmBtn.textContent = t.btnDisarm;
    disarmBtn.addEventListener("click", async () => {
      disarmBtn.disabled = true;
      try {
        const res = await disarmCurrentDocument(state.cdrProfile);
        triggerDownload(res.filename, res.bytes, res.mimeType);
        setStatus(
          t.disarmSaved(
            res.filename,
            res.report?.stripped_count ?? 0,
            res.report?.rewritten_count ?? 0,
          ),
        );
        renderWorkspace();
      } catch (err) {
        setStatus(`${t.errorPrefix}${err instanceof Error ? err.message : String(err)}`, true);
      } finally {
        disarmBtn.disabled = false;
      }
    });

    const printBtn = document.createElement("button");
    printBtn.type = "button";
    printBtn.className = "gxv-btn gxv-btn-sm";
    printBtn.textContent = t.btnPrint;
    printBtn.addEventListener("click", () => window.print());

    const printableBtn = document.createElement("button");
    printableBtn.type = "button";
    printableBtn.className = "gxv-btn gxv-btn-sm";
    printableBtn.dataset.gxvPrintableHtml = "true";
    printableBtn.textContent = t.btnPrintableHtml;
    printableBtn.addEventListener("click", async () => {
      try {
        const api = await ensureApi();
        const views = activeViews();
        const hasViews = views.length > 0;
        let printableHtml = cur.html;
        if (hasViews && typeof api.inspectXmlWithViewsPrintableHtml === "function") {
          printableHtml = await api.inspectXmlWithViewsPrintableHtml(cur.bytes, views);
        } else if (typeof api.inspectXmlPrintableHtml === "function") {
          printableHtml = await api.inspectXmlPrintableHtml(cur.bytes);
        }
        triggerDownload(`${baseStem(cur.name)}-printable.html`, printableHtml, "text/html;charset=utf-8");
      } catch (err) {
        setStatus(`${t.errorPrefix}${err instanceof Error ? err.message : String(err)}`, true);
      }
    });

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

    actions.append(cdrProfileSelect, disarmBtn, printBtn, printableBtn, copyBtn, dlBtn, clearBtn);
    summary.append(meta, actions);
    workspaceEl.appendChild(summary);

    const auditReportEl = buildSecurityAuditReport(cur.securityAudit);
    if (auditReportEl) {
      workspaceEl.appendChild(auditReportEl);
    }

    const cdrReportEl = buildCdrReportPanel(cur);
    if (cdrReportEl) {
      workspaceEl.appendChild(cdrReportEl);
    }

    if (Array.isArray(cur.sigVerifications) && cur.sigVerifications.length > 0) {
      const sigReport = document.createElement("div");
      sigReport.className = "gxv-sig-report";
      sigReport.dataset.gxvSigReport = "true";
      const reportHeading = document.createElement("strong");
      reportHeading.textContent = t.sigReportTitle;
      const list = document.createElement("ul");
      list.className = "gxv-sig-report-list";
      cur.sigVerifications.forEach((v, i) => {
        const li = document.createElement("li");
        const refs = Array.isArray(v?.references) ? v.references : [];
        const matchedRefs = refs.filter((r) => r?.digest?.status === "match").length;
        const svStatus = v?.signature_value?.status || "unavailable";
        const svReason = v?.signature_value?.reason ? ` (${v.signature_value.reason})` : "";
        const trust = v?.signer_trust || "not_evaluated";
        const parts = [
          `${v?.id || `Signature #${i + 1}`}: SignatureValue=${svStatus}${svReason}`,
          `References=${matchedRefs}/${refs.length}`,
        ];
        if (v?.xades_signer_certificate?.status) {
          parts.push(`XAdES-Cert=${v.xades_signer_certificate.status}`);
        }
        if (v?.xades_ltv?.profile) {
          const ltv = v.xades_ltv;
          const ltvCounts = [
            ltv.certificate_values_count ? `Cert=${ltv.certificate_values_count}` : "",
            ltv.crl_values_count ? `CRL=${ltv.crl_values_count}` : "",
            ltv.ocsp_values_count ? `OCSP=${ltv.ocsp_values_count}` : "",
            ltv.archive_timestamps_count ? `ArchiveTS=${ltv.archive_timestamps_count}` : "",
          ].filter(Boolean);
          parts.push(
            ltvCounts.length > 0 ? `${ltv.profile} (${ltvCounts.join(", ")})` : String(ltv.profile),
          );
        }
        if (v?.pades_ltv?.profile) {
          const ltv = v.pades_ltv;
          const ltvCounts = [
            ltv.dss_certs_count ? `Cert=${ltv.dss_certs_count}` : "",
            ltv.dss_crls_count ? `CRL=${ltv.dss_crls_count}` : "",
            ltv.dss_ocsps_count ? `OCSP=${ltv.dss_ocsps_count}` : "",
            ltv.dss_vri_count ? `VRI=${ltv.dss_vri_count}` : "",
          ].filter(Boolean);
          parts.push(
            ltvCounts.length > 0 ? `${ltv.profile} (/DSS ${ltvCounts.join(", ")})` : String(ltv.profile),
          );
        }
        parts.push(`signer_trust=${trust}`);
        const signerCert = matchingCertSummary(v?.embedded_certificates);
        if (signerCert) {
          parts.push(signerCert);
        }
        li.textContent = parts.join(" / ");
        list.appendChild(li);

        const timestamps = Array.isArray(v?.timestamps) ? v.timestamps : [];
        timestamps.forEach((ts, ti) => {
          const tsLi = document.createElement("li");
          const tsStatus = ts?.check?.status || "unavailable";
          const tsReason = ts?.check?.reason ? ` (${ts.check.reason})` : "";
          const tsParts = [`RFC 3161 Timestamp #${ti + 1}: ${tsStatus}${tsReason}`];
          const genIso = formatUnixIso(ts?.generation_time_unix_seconds);
          if (genIso) {
            const earliest = formatUnixIso(ts?.earliest_unix_seconds);
            const latest = formatUnixIso(ts?.latest_unix_seconds);
            const bounds =
              earliest && latest && earliest !== latest ? ` [${earliest}..${latest}]` : "";
            tsParts.push(`Time=${genIso}${bounds}`);
          }
          const tsaCert = matchingCertSummary(ts?.embedded_certificates);
          if (tsaCert) {
            tsParts.push(`TSA ${tsaCert}`);
          }
          if (ts?.certificate_path?.status) {
            tsParts.push(`tsa_trust=${ts.certificate_path.status}`);
          } else {
            tsParts.push("tsa_trust=not_evaluated");
          }
          tsLi.textContent = tsParts.join(" / ");
          list.appendChild(tsLi);
        });
      });
      const note = document.createElement("p");
      note.className = "gxv-sig-report-note";
      note.textContent = t.sigReportNote;
      sigReport.append(reportHeading, list, note);
      workspaceEl.appendChild(sigReport);
    }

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

    const pdfFile = files.find((f) => PDF_EXT_RE.test(f.name));
    if (pdfFile && files.length === 1) {
      showNotice(
        t.pdfTitle(pdfFile.name),
        t.pdfBody,
        standaloneViewerUrl || undefined,
        standaloneViewerUrl ? t.pdfOpen : undefined,
      );
      return;
    }

    const jsonFiles = files.filter((f) => JSON_EXT_RE.test(f.name));
    const xslFiles = files.filter((f) => XSL_EXT_RE.test(f.name));
    const docFiles = files.filter(
      (f) => !JSON_EXT_RE.test(f.name) && !XSL_EXT_RE.test(f.name) && !OFFICE_EXT_RE.test(f.name) && !PDF_EXT_RE.test(f.name),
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
      if (
        bytes.length >= 5 &&
        bytes[0] === 0x25 &&
        bytes[1] === 0x50 &&
        bytes[2] === 0x44 &&
        bytes[3] === 0x46 &&
        bytes[4] === 0x2d
      ) {
        showNotice(
          t.pdfTitle(target.name),
          t.pdfBody,
          standaloneViewerUrl || undefined,
          standaloneViewerUrl ? t.pdfOpen : undefined,
        );
        return;
      }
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

  function registerViewerWebMcpTools() {
    if (globalThis.__soraneGovXmlViewerWebMcpBound) return;
    globalThis.__soraneGovXmlViewerWebMcpBound = true;
    const tools = [
      {
        name: "gov_xml_get_document_summary",
        description: "Return metadata, format kind, title, SHA-256, and field/section counts for the XML/SVG/ZIP document loaded locally in gov-xml-viewer.",
        inputSchema: { type: "object", properties: {}, additionalProperties: false },
        annotations: { readOnlyHint: true },
        execute: async () => {
          const cur = state.current;
          if (!cur) return { ok: false, error: "No document is currently loaded." };
          return {
            ok: true,
            file_name: cur.name,
            sha256: cur.sha256 ?? null,
            kind: cur.doc?.kind ?? null,
            format_id: cur.doc?.format_id ?? null,
            title: cur.doc?.title ?? cur.name,
            field_count: Array.isArray(cur.doc?.fields) ? cur.doc.fields.length : 0,
            section_count: Array.isArray(cur.doc?.sections) ? cur.doc.sections.length : 0,
            signature_count: Array.isArray(cur.doc?.signatures) ? cur.doc.signatures.length : 0,
            package_entry_count: Array.isArray(cur.doc?.package_entries) ? cur.doc.package_entries.length : 0,
            cdr_report: cur.cdrReport ?? null,
          };
        },
      },
      {
        name: "gov_xml_get_security_audit",
        description: "Return the offline XXE, XInclude, XSLT, encoding, ZIP, and XSW static security audit report for the loaded document.",
        inputSchema: { type: "object", properties: {}, additionalProperties: false },
        annotations: { readOnlyHint: true },
        execute: async () => {
          const cur = state.current;
          if (!cur) return { ok: false, error: "No document is currently loaded." };
          return {
            ok: true,
            file_name: cur.name,
            sha256: cur.sha256 ?? null,
            security_audit: cur.securityAudit ?? null,
          };
        },
      },
      {
        name: "gov_xml_get_signature_verification",
        description: "Return the offline XMLDSig and RFC 3161 timestamp verification report for the loaded document.",
        inputSchema: { type: "object", properties: {}, additionalProperties: false },
        annotations: { readOnlyHint: true },
        execute: async () => {
          const cur = state.current;
          if (!cur) return { ok: false, error: "No document is currently loaded." };
          return {
            ok: true,
            file_name: cur.name,
            sha256: cur.sha256 ?? null,
            signatures: cur.sigVerifications ?? [],
          };
        },
      },
      {
        name: "gov_xml_disarm_current_document",
        description: "Run local Content Disarm & Reconstruction (CDR) on the loaded XML, SVG, or ZIP document and return the before/after SHA-256 report.",
        inputSchema: {
          type: "object",
          properties: {
            profile: {
              type: "string",
              enum: ["gov_document", "strict", "ai_ingest"],
              description: "CDR policy profile (default: gov_document).",
            },
            include_output_base64: {
              type: "boolean",
              description: "Include Base64-encoded disarmed bytes in the tool response (default: false).",
            },
          },
          additionalProperties: false,
        },
        annotations: { readOnlyHint: false },
        execute: async (args = {}) => {
          const profile = typeof args.profile === "string" ? args.profile : state.cdrProfile;
          try {
            const disarmed = await disarmCurrentDocument(profile);
            renderWorkspace();
            const response = {
              ok: true,
              filename: disarmed.filename,
              kind: disarmed.kind,
              mime_type: disarmed.mimeType,
              extension: disarmed.extension,
              report: disarmed.report ?? null,
            };
            if (args.include_output_base64 === true && typeof disarmed.output_base64 === "string") {
              response.output_base64 = disarmed.output_base64;
            }
            return response;
          } catch (err) {
            return {
              ok: false,
              error: err instanceof Error ? err.message : String(err),
            };
          }
        },
      },
    ];
    const toolMap = new Map(tools.map((tool) => [tool.name, tool]));
    let webMcpRegistered = false;
    try {
      const modelContext = document?.modelContext ?? navigator?.modelContext;
      if (modelContext && typeof modelContext.registerTool === "function") {
        for (const tool of tools) {
          modelContext.registerTool(tool);
        }
        webMcpRegistered = true;
      }
    } catch {
      webMcpRegistered = false;
    }

    globalThis.soraneGovXmlViewerTools = {
      webMcpRegistered,
      listTools: () =>
        tools.map(({ name, description, inputSchema, annotations }) => ({
          name,
          description,
          inputSchema,
          annotations,
        })),
      invokeTool: async (name, args = {}) => {
        const tool = toolMap.get(name);
        if (!tool) throw new Error(`Unknown gov-xml viewer tool: ${name}`);
        return tool.execute(args);
      },
      getStateSnapshot: () => ({
        loaded: Boolean(state.current),
        fileName: state.current?.name ?? null,
        sha256: state.current?.sha256 ?? null,
        hasCdrReport: Boolean(state.current?.cdrReport),
        hasCdrResult: Boolean(state.current?.cdrResult),
        webMcpRegistered,
      }),
    };
  }

  registerViewerWebMcpTools();
  setStatus(t.readyWasm);
}

for (const el of document.querySelectorAll('[data-sorane-gov-xml-viewer="true"]')) {
  mountViewer(el);
}
