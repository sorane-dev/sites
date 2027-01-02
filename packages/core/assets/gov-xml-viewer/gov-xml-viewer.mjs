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
    verifyingIntegrity: "ビューアの SHA-384 整合性を検証中…",
    integrityBadgePending: "真正性検証待機中",
    integrityBadgeVerified: (fp) => `ビューア検証済 (${fp})`,
    integrityBadgeFailed: "ビューア整合性検証エラー（実行停止）",
    integrityHelpLabel: "真正性の仕組み",
    integrityFailedTitle: "ビューアの整合性検証に失敗したため処理を停止しました",
    integrityFailedBody: (detail) =>
      `配信された WebAssembly またはスクリプトがビルド時の SHA-384 マニフェストと一致しません。機密文書の保護のため Blob の解析を遮断しました（詳細: ${detail}）。`,
    integrityWasmLabel: "WASM SHA-384",
    integrityManifestLabel: "マニフェスト SHA-384",
    integrityInputLabel: "入力 Blob SHA-384",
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
    verifyingIntegrity: "Verifying viewer SHA-384 integrity…",
    integrityBadgePending: "Authenticity pending",
    integrityBadgeVerified: (fp) => `Viewer verified (${fp})`,
    integrityBadgeFailed: "Viewer integrity check failed (locked)",
    integrityHelpLabel: "How authenticity works",
    integrityFailedTitle: "Viewer integrity verification failed — processing blocked",
    integrityFailedBody: (detail) =>
      `A served WebAssembly binary or script did not match the build-time SHA-384 manifest. Blob inspection has been blocked to protect sensitive documents (${detail}).`,
    integrityWasmLabel: "WASM SHA-384",
    integrityManifestLabel: "Manifest SHA-384",
    integrityInputLabel: "Input Blob SHA-384",
  },
};

const SAMPLES = [
  {
    id: "jma-xslt",
    labelJa: "気象庁 防災情報 XML (xml_view + XSLT様式)",
    labelEn: "JMA Earthquake XML (xml_view + XSLT)",
    filename: "jma-20261227-vxse53.xml",
    xml: `<?xml version="1.0" encoding="UTF-8"?>
<!-- 出典：気象庁 防災情報XMLフォーマット 情報提供ページ（https://www.data.jma.go.jp/developer/xml/data/20261227065046_0_VXSE53_010000.xml） -->
<Report xmlns="http://xml.kishou.go.jp/jmaxml1/" xmlns:jmx="http://xml.kishou.go.jp/jmaxml1/">
<Control>
<Title>震源・震度に関する情報</Title>
<DateTime>2026-12-27T06:50:46Z</DateTime>
<Status>通常</Status>
<EditorialOffice>気象庁本庁</EditorialOffice>
<PublishingOffice>気象庁</PublishingOffice>
</Control>
<Head xmlns="http://xml.kishou.go.jp/jmaxml1/informationBasis1/">
<Title>震源・震度情報</Title>
<ReportDateTime>2026-12-27T15:50:00+09:00</ReportDateTime>
<TargetDateTime>2026-12-27T15:50:00+09:00</TargetDateTime>
<EventID>20261227154803</EventID>
<InfoType>発表</InfoType>
<Serial>1</Serial>
<InfoKind>地震情報</InfoKind>
<InfoKindVersion>1.0_1</InfoKindVersion>
<Headline>
<Text>２７日１５時４８分ころ、地震がありました。</Text>
</Headline>
</Head>
<Body xmlns="http://xml.kishou.go.jp/jmaxml1/body/seismology1/" xmlns:jmx_eb="http://xml.kishou.go.jp/jmaxml1/elementBasis1/">
<Earthquake>
<OriginTime>2026-12-27T15:48:00+09:00</OriginTime>
<ArrivalTime>2026-12-27T15:48:00+09:00</ArrivalTime>
<Hypocenter>
<Area>
<Name>岩手県内陸南部</Name>
<Code type="震央地名">213</Code>
<jmx_eb:Coordinate description="北緯３９．３度　東経１４０．７度　深さ　１０ｋｍ" >+39.3+140.7-10000/</jmx_eb:Coordinate>
</Area>
</Hypocenter>
<jmx_eb:Magnitude type="Mj" description="Ｍ３．０">3.0</jmx_eb:Magnitude>
</Earthquake>
<Intensity>
<Observation>
<CodeDefine>
<Type xpath="Pref/Code">地震情報／都道府県等</Type>
<Type xpath="Pref/Area/Code">地震情報／細分区域</Type>
<Type xpath="Pref/Area/City/Code">気象・地震・火山情報／市町村等</Type>
<Type xpath="Pref/Area/City/IntensityStation/Code">震度観測点</Type>
</CodeDefine>
<MaxInt>1</MaxInt>
<Pref><Name>岩手県</Name><Code>03</Code><MaxInt>1</MaxInt>
<Area><Name>岩手県内陸南部</Name><Code>213</Code><MaxInt>1</MaxInt>
<City><Name>西和賀町</Name><Code>0336600</Code><MaxInt>1</MaxInt>
<IntensityStation><Name>西和賀町川尻＊</Name><Code>0336620</Code><Int>1</Int></IntensityStation>
</City>
</Area>
</Pref>
</Observation>
</Intensity>
<Comments>
<ForecastComment codeType="固定付加文">
<Text>この地震による津波の心配はありません。</Text>
<Code>0215</Code>
</ForecastComment>
<VarComment codeType="固定付加文">
<Text>＊印は気象庁以外の震度観測点についての情報です。</Text>
<Code>0262</Code>
</VarComment>
</Comments>
</Body>
</Report>`,
    xsl: `<?xml version="1.0" encoding="UTF-8"?>
<xsl:stylesheet version="1.0"
  xmlns:xsl="http://www.w3.org/1999/XSL/Transform"
  xmlns:jmx="http://xml.kishou.go.jp/jmaxml1/"
  xmlns:ib="http://xml.kishou.go.jp/jmaxml1/informationBasis1/"
  xmlns:seis="http://xml.kishou.go.jp/jmaxml1/body/seismology1/"
  xmlns:eb="http://xml.kishou.go.jp/jmaxml1/elementBasis1/">
  <xsl:output method="html" encoding="UTF-8"/>
  <xsl:template match="/">
    <html lang="ja">
      <head>
        <style>
          body { font-family: sans-serif; color: #0f172a; padding: 20px; line-height: 1.6; }
          .sheet { max-width: 680px; margin: 0 auto; border: 2px solid #0f172a; padding: 20px; }
          h1 { font-size: 18px; text-align: center; margin: 0 0 12px; border-bottom: 1px solid #94a3b8; padding-bottom: 8px; }
          .headline { background: #f1f5f9; border-left: 4px solid #0017c1; padding: 8px 12px; margin: 0 0 14px; font-weight: bold; font-size: 14px; }
          .meta { display: grid; grid-template-columns: 1fr 1fr; gap: 6px 16px; margin-bottom: 14px; font-size: 13px; }
          table { width: 100%; border-collapse: collapse; margin-top: 10px; }
          th, td { border: 1px solid #334155; padding: 6px 10px; font-size: 13px; text-align: left; }
          th { background: #f1f5f9; }
          .note { margin-top: 12px; font-size: 12px; color: #334155; }
        </style>
      </head>
      <body>
        <div class="sheet">
          <h1><xsl:value-of select="//jmx:Control/jmx:Title"/></h1>
          <div class="headline"><xsl:value-of select="//ib:Headline/ib:Text"/></div>
          <div class="meta">
            <div>発表官署: <strong><xsl:value-of select="//jmx:Control/jmx:PublishingOffice"/></strong></div>
            <div>発表日時: <strong><xsl:value-of select="//ib:ReportDateTime"/></strong></div>
            <div>震央地名: <strong><xsl:value-of select="//seis:Hypocenter/seis:Area/seis:Name"/></strong></div>
            <div>マグニチュード: <strong><xsl:value-of select="//eb:Magnitude/@description"/></strong></div>
            <div>震源位置: <strong><xsl:value-of select="//eb:Coordinate/@description"/></strong></div>
            <div>最大震度: <strong>震度 <xsl:value-of select="//seis:Observation/seis:MaxInt"/></strong></div>
          </div>
          <table>
            <thead>
              <tr><th>都道府県</th><th>市町村</th><th>観測点</th><th>震度</th></tr>
            </thead>
            <tbody>
              <xsl:for-each select="//seis:Observation/seis:Pref/seis:Area/seis:City/seis:IntensityStation">
                <tr>
                  <td><xsl:value-of select="../../../seis:Name"/></td>
                  <td><xsl:value-of select="../seis:Name"/></td>
                  <td><xsl:value-of select="seis:Name"/></td>
                  <td>震度 <xsl:value-of select="seis:Int"/></td>
                </tr>
              </xsl:for-each>
            </tbody>
          </table>
          <p class="note"><xsl:value-of select="//seis:ForecastComment/seis:Text"/></p>
        </div>
      </body>
    </html>
  </xsl:template>
</xsl:stylesheet>`,
    view: {
      "version": 2,
      "id": "jma-earthquake-report-view",
      "label": "気象庁 震源・震度に関する情報 XML (xml_view v2)",
      "title": "震源・震度に関する情報",
      "priority": 40,
      "fence_languages": [
            "jma-xml"
      ],
      "title_path": [
            "Control",
            "Title"
      ],
      "root": {
            "namespace_prefix": "http://xml.kishou.go.jp/jmaxml1/",
            "names": [
                  "Report"
            ]
      },
      "entries": [
            {
                  "kind": "field",
                  "path": [
                        "Control",
                        "PublishingOffice"
                  ],
                  "label": "発表官署",
                  "metadata": true
            },
            {
                  "kind": "field",
                  "path": [
                        "Head",
                        "ReportDateTime"
                  ],
                  "label": "発表日時",
                  "metadata": true
            },
            {
                  "kind": "field",
                  "path": [
                        "Head",
                        "Headline",
                        "Text"
                  ],
                  "label": "見出し",
                  "metadata": true
            },
            {
                  "kind": "field",
                  "path": [
                        "Body",
                        "Earthquake",
                        "Hypocenter",
                        "Area",
                        "Name"
                  ],
                  "label": "震央地名",
                  "metadata": true
            },
            {
                  "kind": "field",
                  "path": [
                        "Body",
                        "Earthquake",
                        "Magnitude"
                  ],
                  "label": "マグニチュード (Mj)",
                  "metadata": true
            },
            {
                  "kind": "field",
                  "path": [
                        "Body",
                        "Intensity",
                        "Observation",
                        "MaxInt"
                  ],
                  "label": "最大震度",
                  "metadata": true
            },
            {
                  "kind": "field",
                  "path": [
                        "Body",
                        "Comments",
                        "ForecastComment",
                        "Text"
                  ],
                  "label": "津波・防災コメント"
            },
            {
                  "kind": "table",
                  "path": [
                        "Body",
                        "Intensity",
                        "Observation",
                        "Pref",
                        "Area",
                        "City",
                        "IntensityStation"
                  ],
                  "title": "震度観測点一覧",
                  "columns": [
                        {
                              "path": [
                                    "Name"
                              ],
                              "label": "観測点"
                        },
                        {
                              "path": [
                                    "Code"
                              ],
                              "label": "観測点コード"
                        },
                        {
                              "path": [
                                    "Int"
                              ],
                              "label": "震度"
                        }
                  ]
            }
      ]
},
  },
  {
    id: "moj-map",
    labelJa: "法務局 地図 XML・紀尾井町1番 (SVG描画)",
    labelEn: "MOJ Cadastral Map XML · Kioicho 1 (SVG)",
    filename: "13101-0100-6-kioicho1.xml",
    xml: `<?xml version="1.0" encoding="UTF-8"?><!-- 出典：「登記所備付地図データ東京都千代田区」（法務省）（https://front.geospatial.jp/moj-chizu-xml-readme/、13101-0100-6.xml）をもとに紀尾井町1番（東京ガーデンテラス紀尾井町・住居表示 紀尾井町1-3 所在街区）を抜粋して作成 --><地図 xmlns="http://www.moj.go.jp/MINJI/tizuxml" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" xmlns:zmn="http://www.moj.go.jp/MINJI/tizuzumen" xsi:schemaLocation="http://www.moj.go.jp/MINJI/tizuxml tizuxml.xsd"><version>ver1.0</version><地図名>麹町・紀尾井町・平河町（紀尾井町1番）</地図名><市区町村コード>13101</市区町村コード><市区町村名>千代田区</市区町村名><座標系>任意座標系</座標系>
<空間属性><zmn:GM_Point id="P000000384"><zmn:GM_Point.position><zmn:DirectPosition><zmn:X>-3626.630</zmn:X><zmn:Y>-3012.076</zmn:Y></zmn:DirectPosition></zmn:GM_Point.position></zmn:GM_Point><zmn:GM_Point id="P000000385"><zmn:GM_Point.position><zmn:DirectPosition><zmn:X>-3612.434</zmn:X><zmn:Y>-3015.344</zmn:Y></zmn:DirectPosition></zmn:GM_Point.position></zmn:GM_Point><zmn:GM_Point id="P000000386"><zmn:GM_Point.position><zmn:DirectPosition><zmn:X>-3604.375</zmn:X><zmn:Y>-3017.116</zmn:Y></zmn:DirectPosition></zmn:GM_Point.position></zmn:GM_Point><zmn:GM_Point id="P000000387"><zmn:GM_Point.position><zmn:DirectPosition><zmn:X>-3593.589</zmn:X><zmn:Y>-3019.473</zmn:Y></zmn:DirectPosition></zmn:GM_Point.position></zmn:GM_Point><zmn:GM_Point id="P000000388"><zmn:GM_Point.position><zmn:DirectPosition><zmn:X>-3573.133</zmn:X><zmn:Y>-3024.178</zmn:Y></zmn:DirectPosition></zmn:GM_Point.position></zmn:GM_Point><zmn:GM_Point id="P000000465"><zmn:GM_Point.position><zmn:DirectPosition><zmn:X>-3524.916</zmn:X><zmn:Y>-3143.102</zmn:Y></zmn:DirectPosition></zmn:GM_Point.position></zmn:GM_Point><zmn:GM_Point id="P000000466"><zmn:GM_Point.position><zmn:DirectPosition><zmn:X>-3524.583</zmn:X><zmn:Y>-3143.189</zmn:Y></zmn:DirectPosition></zmn:GM_Point.position></zmn:GM_Point><zmn:GM_Point id="P000000467"><zmn:GM_Point.position><zmn:DirectPosition><zmn:X>-3537.027</zmn:X><zmn:Y>-3186.205</zmn:Y></zmn:DirectPosition></zmn:GM_Point.position></zmn:GM_Point><zmn:GM_Point id="P000000468"><zmn:GM_Point.position><zmn:DirectPosition><zmn:X>-3539.862</zmn:X><zmn:Y>-3196.304</zmn:Y></zmn:DirectPosition></zmn:GM_Point.position></zmn:GM_Point><zmn:GM_Point id="P000000501"><zmn:GM_Point.position><zmn:DirectPosition><zmn:X>-3540.500</zmn:X><zmn:Y>-3207.989</zmn:Y></zmn:DirectPosition></zmn:GM_Point.position></zmn:GM_Point><zmn:GM_Point id="P000000502"><zmn:GM_Point.position><zmn:DirectPosition><zmn:X>-3540.818</zmn:X><zmn:Y>-3217.183</zmn:Y></zmn:DirectPosition></zmn:GM_Point.position></zmn:GM_Point><zmn:GM_Point id="P000000522"><zmn:GM_Point.position><zmn:DirectPosition><zmn:X>-3639.897</zmn:X><zmn:Y>-3238.685</zmn:Y></zmn:DirectPosition></zmn:GM_Point.position></zmn:GM_Point><zmn:GM_Point id="P000000545"><zmn:GM_Point.position><zmn:DirectPosition><zmn:X>-3597.425</zmn:X><zmn:Y>-3195.898</zmn:Y></zmn:DirectPosition></zmn:GM_Point.position></zmn:GM_Point><zmn:GM_Point id="P000000546"><zmn:GM_Point.position><zmn:DirectPosition><zmn:X>-3617.059</zmn:X><zmn:Y>-3188.424</zmn:Y></zmn:DirectPosition></zmn:GM_Point.position></zmn:GM_Point><zmn:GM_Point id="P000000576"><zmn:GM_Point.position><zmn:DirectPosition><zmn:X>-3547.156</zmn:X><zmn:Y>-3137.949</zmn:Y></zmn:DirectPosition></zmn:GM_Point.position></zmn:GM_Point><zmn:GM_Point id="P000000577"><zmn:GM_Point.position><zmn:DirectPosition><zmn:X>-3540.014</zmn:X><zmn:Y>-3196.822</zmn:Y></zmn:DirectPosition></zmn:GM_Point.position></zmn:GM_Point><zmn:GM_Point id="P000000580"><zmn:GM_Point.position><zmn:DirectPosition><zmn:X>-3566.894</zmn:X><zmn:Y>-3133.346</zmn:Y></zmn:DirectPosition></zmn:GM_Point.position></zmn:GM_Point><zmn:GM_Point id="P000000581"><zmn:GM_Point.position><zmn:DirectPosition><zmn:X>-3576.171</zmn:X><zmn:Y>-3131.207</zmn:Y></zmn:DirectPosition></zmn:GM_Point.position></zmn:GM_Point><zmn:GM_Point id="P000000582"><zmn:GM_Point.position><zmn:DirectPosition><zmn:X>-3594.538</zmn:X><zmn:Y>-3126.955</zmn:Y></zmn:DirectPosition></zmn:GM_Point.position></zmn:GM_Point><zmn:GM_Point id="P000000583"><zmn:GM_Point.position><zmn:DirectPosition><zmn:X>-3591.453</zmn:X><zmn:Y>-3112.693</zmn:Y></zmn:DirectPosition></zmn:GM_Point.position></zmn:GM_Point><zmn:GM_Point id="P000000584"><zmn:GM_Point.position><zmn:DirectPosition><zmn:X>-3587.972</zmn:X><zmn:Y>-3096.488</zmn:Y></zmn:DirectPosition></zmn:GM_Point.position></zmn:GM_Point><zmn:GM_Point id="P000000585"><zmn:GM_Point.position><zmn:DirectPosition><zmn:X>-3583.401</zmn:X><zmn:Y>-3075.359</zmn:Y></zmn:DirectPosition></zmn:GM_Point.position></zmn:GM_Point><zmn:GM_Point id="P000000586"><zmn:GM_Point.position><zmn:DirectPosition><zmn:X>-3583.088</zmn:X><zmn:Y>-3073.710</zmn:Y></zmn:DirectPosition></zmn:GM_Point.position></zmn:GM_Point><zmn:GM_Point id="P000000587"><zmn:GM_Point.position><zmn:DirectPosition><zmn:X>-3580.202</zmn:X><zmn:Y>-3059.768</zmn:Y></zmn:DirectPosition></zmn:GM_Point.position></zmn:GM_Point><zmn:GM_Point id="P000000588"><zmn:GM_Point.position><zmn:DirectPosition><zmn:X>-3580.078</zmn:X><zmn:Y>-3058.900</zmn:Y></zmn:DirectPosition></zmn:GM_Point.position></zmn:GM_Point><zmn:GM_Point id="P000000589"><zmn:GM_Point.position><zmn:DirectPosition><zmn:X>-3578.613</zmn:X><zmn:Y>-3051.644</zmn:Y></zmn:DirectPosition></zmn:GM_Point.position></zmn:GM_Point><zmn:GM_Point id="P000000590"><zmn:GM_Point.position><zmn:DirectPosition><zmn:X>-3576.862</zmn:X><zmn:Y>-3042.926</zmn:Y></zmn:DirectPosition></zmn:GM_Point.position></zmn:GM_Point><zmn:GM_Point id="P000000591"><zmn:GM_Point.position><zmn:DirectPosition><zmn:X>-3619.388</zmn:X><zmn:Y>-3073.197</zmn:Y></zmn:DirectPosition></zmn:GM_Point.position></zmn:GM_Point><zmn:GM_Point id="P000000592"><zmn:GM_Point.position><zmn:DirectPosition><zmn:X>-3620.294</zmn:X><zmn:Y>-3076.032</zmn:Y></zmn:DirectPosition></zmn:GM_Point.position></zmn:GM_Point><zmn:GM_Point id="P000000593"><zmn:GM_Point.position><zmn:DirectPosition><zmn:X>-3620.781</zmn:X><zmn:Y>-3077.271</zmn:Y></zmn:DirectPosition></zmn:GM_Point.position></zmn:GM_Point><zmn:GM_Point id="P000000594"><zmn:GM_Point.position><zmn:DirectPosition><zmn:X>-3629.826</zmn:X><zmn:Y>-3075.395</zmn:Y></zmn:DirectPosition></zmn:GM_Point.position></zmn:GM_Point><zmn:GM_Point id="P000000595"><zmn:GM_Point.position><zmn:DirectPosition><zmn:X>-3640.767</zmn:X><zmn:Y>-3073.325</zmn:Y></zmn:DirectPosition></zmn:GM_Point.position></zmn:GM_Point><zmn:GM_Point id="P000000596"><zmn:GM_Point.position><zmn:DirectPosition><zmn:X>-3615.144</zmn:X><zmn:Y>-3158.178</zmn:Y></zmn:DirectPosition></zmn:GM_Point.position></zmn:GM_Point><zmn:GM_Point id="P000000597"><zmn:GM_Point.position><zmn:DirectPosition><zmn:X>-3630.577</zmn:X><zmn:Y>-3204.304</zmn:Y></zmn:DirectPosition></zmn:GM_Point.position></zmn:GM_Point><zmn:GM_Point id="P000000598"><zmn:GM_Point.position><zmn:DirectPosition><zmn:X>-3605.309</zmn:X><zmn:Y>-3163.668</zmn:Y></zmn:DirectPosition></zmn:GM_Point.position></zmn:GM_Point><zmn:GM_Point id="P000000637"><zmn:GM_Point.position><zmn:DirectPosition><zmn:X>-3607.287</zmn:X><zmn:Y>-3134.792</zmn:Y></zmn:DirectPosition></zmn:GM_Point.position></zmn:GM_Point><zmn:GM_Point id="P000000638"><zmn:GM_Point.position><zmn:DirectPosition><zmn:X>-3618.534</zmn:X><zmn:Y>-3132.331</zmn:Y></zmn:DirectPosition></zmn:GM_Point.position></zmn:GM_Point><zmn:GM_Point id="P000000639"><zmn:GM_Point.position><zmn:DirectPosition><zmn:X>-3622.616</zmn:X><zmn:Y>-3150.834</zmn:Y></zmn:DirectPosition></zmn:GM_Point.position></zmn:GM_Point><zmn:GM_Point id="P000000640"><zmn:GM_Point.position><zmn:DirectPosition><zmn:X>-3653.852</zmn:X><zmn:Y>-3143.285</zmn:Y></zmn:DirectPosition></zmn:GM_Point.position></zmn:GM_Point><zmn:GM_Point id="P000000641"><zmn:GM_Point.position><zmn:DirectPosition><zmn:X>-3660.651</zmn:X><zmn:Y>-3141.707</zmn:Y></zmn:DirectPosition></zmn:GM_Point.position></zmn:GM_Point><zmn:GM_Point id="P000000642"><zmn:GM_Point.position><zmn:DirectPosition><zmn:X>-3663.699</zmn:X><zmn:Y>-3151.919</zmn:Y></zmn:DirectPosition></zmn:GM_Point.position></zmn:GM_Point><zmn:GM_Point id="P000000643"><zmn:GM_Point.position><zmn:DirectPosition><zmn:X>-3659.605</zmn:X><zmn:Y>-3153.046</zmn:Y></zmn:DirectPosition></zmn:GM_Point.position></zmn:GM_Point><zmn:GM_Point id="P000000644"><zmn:GM_Point.position><zmn:DirectPosition><zmn:X>-3648.471</zmn:X><zmn:Y>-3156.340</zmn:Y></zmn:DirectPosition></zmn:GM_Point.position></zmn:GM_Point><zmn:GM_Point id="P000000645"><zmn:GM_Point.position><zmn:DirectPosition><zmn:X>-3617.496</zmn:X><zmn:Y>-3165.545</zmn:Y></zmn:DirectPosition></zmn:GM_Point.position></zmn:GM_Point><zmn:GM_Point id="P000000646"><zmn:GM_Point.position><zmn:DirectPosition><zmn:X>-3667.080</zmn:X><zmn:Y>-3163.540</zmn:Y></zmn:DirectPosition></zmn:GM_Point.position></zmn:GM_Point><zmn:GM_Point id="P000000647"><zmn:GM_Point.position><zmn:DirectPosition><zmn:X>-3672.109</zmn:X><zmn:Y>-3180.635</zmn:Y></zmn:DirectPosition></zmn:GM_Point.position></zmn:GM_Point><zmn:GM_Point id="P000000648"><zmn:GM_Point.position><zmn:DirectPosition><zmn:X>-3676.411</zmn:X><zmn:Y>-3194.994</zmn:Y></zmn:DirectPosition></zmn:GM_Point.position></zmn:GM_Point><zmn:GM_Point id="P000000649"><zmn:GM_Point.position><zmn:DirectPosition><zmn:X>-3682.382</zmn:X><zmn:Y>-3214.510</zmn:Y></zmn:DirectPosition></zmn:GM_Point.position></zmn:GM_Point><zmn:GM_Point id="P000000650"><zmn:GM_Point.position><zmn:DirectPosition><zmn:X>-3642.206</zmn:X><zmn:Y>-3237.268</zmn:Y></zmn:DirectPosition></zmn:GM_Point.position></zmn:GM_Point><zmn:GM_Point id="P000000651"><zmn:GM_Point.position><zmn:DirectPosition><zmn:X>-3702.892</zmn:X><zmn:Y>-3202.904</zmn:Y></zmn:DirectPosition></zmn:GM_Point.position></zmn:GM_Point><zmn:GM_Point id="P000000652"><zmn:GM_Point.position><zmn:DirectPosition><zmn:X>-3703.882</zmn:X><zmn:Y>-3202.375</zmn:Y></zmn:DirectPosition></zmn:GM_Point.position></zmn:GM_Point><zmn:GM_Point id="P000000653"><zmn:GM_Point.position><zmn:DirectPosition><zmn:X>-3706.525</zmn:X><zmn:Y>-3200.929</zmn:Y></zmn:DirectPosition></zmn:GM_Point.position></zmn:GM_Point><zmn:GM_Point id="P000000654"><zmn:GM_Point.position><zmn:DirectPosition><zmn:X>-3721.811</zmn:X><zmn:Y>-3190.187</zmn:Y></zmn:DirectPosition></zmn:GM_Point.position></zmn:GM_Point><zmn:GM_Point id="P000000655"><zmn:GM_Point.position><zmn:DirectPosition><zmn:X>-3723.044</zmn:X><zmn:Y>-3189.307</zmn:Y></zmn:DirectPosition></zmn:GM_Point.position></zmn:GM_Point><zmn:GM_Point id="P000000656"><zmn:GM_Point.position><zmn:DirectPosition><zmn:X>-3725.073</zmn:X><zmn:Y>-3187.895</zmn:Y></zmn:DirectPosition></zmn:GM_Point.position></zmn:GM_Point><zmn:GM_Point id="P000000657"><zmn:GM_Point.position><zmn:DirectPosition><zmn:X>-3731.920</zmn:X><zmn:Y>-3182.938</zmn:Y></zmn:DirectPosition></zmn:GM_Point.position></zmn:GM_Point><zmn:GM_Point id="P000000658"><zmn:GM_Point.position><zmn:DirectPosition><zmn:X>-3732.992</zmn:X><zmn:Y>-3182.435</zmn:Y></zmn:DirectPosition></zmn:GM_Point.position></zmn:GM_Point><zmn:GM_Point id="P000000659"><zmn:GM_Point.position><zmn:DirectPosition><zmn:X>-3742.093</zmn:X><zmn:Y>-3177.535</zmn:Y></zmn:DirectPosition></zmn:GM_Point.position></zmn:GM_Point><zmn:GM_Point id="P000000660"><zmn:GM_Point.position><zmn:DirectPosition><zmn:X>-3743.785</zmn:X><zmn:Y>-3176.609</zmn:Y></zmn:DirectPosition></zmn:GM_Point.position></zmn:GM_Point><zmn:GM_Point id="P000000661"><zmn:GM_Point.position><zmn:DirectPosition><zmn:X>-3760.646</zmn:X><zmn:Y>-3167.519</zmn:Y></zmn:DirectPosition></zmn:GM_Point.position></zmn:GM_Point><zmn:GM_Point id="P000000662"><zmn:GM_Point.position><zmn:DirectPosition><zmn:X>-3767.659</zmn:X><zmn:Y>-3163.696</zmn:Y></zmn:DirectPosition></zmn:GM_Point.position></zmn:GM_Point><zmn:GM_Point id="P000000663"><zmn:GM_Point.position><zmn:DirectPosition><zmn:X>-3769.100</zmn:X><zmn:Y>-3164.595</zmn:Y></zmn:DirectPosition></zmn:GM_Point.position></zmn:GM_Point><zmn:GM_Point id="P000000671"><zmn:GM_Point.position><zmn:DirectPosition><zmn:X>-3772.376</zmn:X><zmn:Y>-3163.655</zmn:Y></zmn:DirectPosition></zmn:GM_Point.position></zmn:GM_Point><zmn:GM_Point id="P000000672"><zmn:GM_Point.position><zmn:DirectPosition><zmn:X>-3788.158</zmn:X><zmn:Y>-3159.289</zmn:Y></zmn:DirectPosition></zmn:GM_Point.position></zmn:GM_Point><zmn:GM_Point id="P000000673"><zmn:GM_Point.position><zmn:DirectPosition><zmn:X>-3803.976</zmn:X><zmn:Y>-3155.769</zmn:Y></zmn:DirectPosition></zmn:GM_Point.position></zmn:GM_Point><zmn:GM_Point id="P000000674"><zmn:GM_Point.position><zmn:DirectPosition><zmn:X>-3815.487</zmn:X><zmn:Y>-3153.261</zmn:Y></zmn:DirectPosition></zmn:GM_Point.position></zmn:GM_Point><zmn:GM_Point id="P000000696"><zmn:GM_Point.position><zmn:DirectPosition><zmn:X>-3627.637</zmn:X><zmn:Y>-3130.219</zmn:Y></zmn:DirectPosition></zmn:GM_Point.position></zmn:GM_Point><zmn:GM_Point id="P000000697"><zmn:GM_Point.position><zmn:DirectPosition><zmn:X>-3655.221</zmn:X><zmn:Y>-3124.105</zmn:Y></zmn:DirectPosition></zmn:GM_Point.position></zmn:GM_Point><zmn:GM_Point id="P000000698"><zmn:GM_Point.position><zmn:DirectPosition><zmn:X>-3658.090</zmn:X><zmn:Y>-3123.469</zmn:Y></zmn:DirectPosition></zmn:GM_Point.position></zmn:GM_Point><zmn:GM_Point id="P000000699"><zmn:GM_Point.position><zmn:DirectPosition><zmn:X>-3659.389</zmn:X><zmn:Y>-3137.288</zmn:Y></zmn:DirectPosition></zmn:GM_Point.position></zmn:GM_Point><zmn:GM_Point id="P000000713"><zmn:GM_Point.position><zmn:DirectPosition><zmn:X>-3814.451</zmn:X><zmn:Y>-2965.007</zmn:Y></zmn:DirectPosition></zmn:GM_Point.position></zmn:GM_Point><zmn:GM_Point id="P000000714"><zmn:GM_Point.position><zmn:DirectPosition><zmn:X>-3810.062</zmn:X><zmn:Y>-2966.421</zmn:Y></zmn:DirectPosition></zmn:GM_Point.position></zmn:GM_Point><zmn:GM_Point id="P000000715"><zmn:GM_Point.position><zmn:DirectPosition><zmn:X>-3805.839</zmn:X><zmn:Y>-2967.688</zmn:Y></zmn:DirectPosition></zmn:GM_Point.position></zmn:GM_Point><zmn:GM_Point id="P000000716"><zmn:GM_Point.position><zmn:DirectPosition><zmn:X>-3797.171</zmn:X><zmn:Y>-2970.497</zmn:Y></zmn:DirectPosition></zmn:GM_Point.position></zmn:GM_Point><zmn:GM_Point id="P000000717"><zmn:GM_Point.position><zmn:DirectPosition><zmn:X>-3796.766</zmn:X><zmn:Y>-2968.904</zmn:Y></zmn:DirectPosition></zmn:GM_Point.position></zmn:GM_Point><zmn:GM_Point id="P000000718"><zmn:GM_Point.position><zmn:DirectPosition><zmn:X>-3789.315</zmn:X><zmn:Y>-2970.948</zmn:Y></zmn:DirectPosition></zmn:GM_Point.position></zmn:GM_Point><zmn:GM_Point id="P000000728"><zmn:GM_Point.position><zmn:DirectPosition><zmn:X>-3763.423</zmn:X><zmn:Y>-2978.500</zmn:Y></zmn:DirectPosition></zmn:GM_Point.position></zmn:GM_Point><zmn:GM_Point id="P000000729"><zmn:GM_Point.position><zmn:DirectPosition><zmn:X>-3752.512</zmn:X><zmn:Y>-2981.751</zmn:Y></zmn:DirectPosition></zmn:GM_Point.position></zmn:GM_Point><zmn:GM_Point id="P000000730"><zmn:GM_Point.position><zmn:DirectPosition><zmn:X>-3746.188</zmn:X><zmn:Y>-2985.102</zmn:Y></zmn:DirectPosition></zmn:GM_Point.position></zmn:GM_Point><zmn:GM_Point id="P000000731"><zmn:GM_Point.position><zmn:DirectPosition><zmn:X>-3734.302</zmn:X><zmn:Y>-2987.679</zmn:Y></zmn:DirectPosition></zmn:GM_Point.position></zmn:GM_Point><zmn:GM_Point id="P000000732"><zmn:GM_Point.position><zmn:DirectPosition><zmn:X>-3703.306</zmn:X><zmn:Y>-2994.410</zmn:Y></zmn:DirectPosition></zmn:GM_Point.position></zmn:GM_Point><zmn:GM_Point id="P000000733"><zmn:GM_Point.position><zmn:DirectPosition><zmn:X>-3692.789</zmn:X><zmn:Y>-2996.622</zmn:Y></zmn:DirectPosition></zmn:GM_Point.position></zmn:GM_Point><zmn:GM_Point id="P000000734"><zmn:GM_Point.position><zmn:DirectPosition><zmn:X>-3670.686</zmn:X><zmn:Y>-3001.784</zmn:Y></zmn:DirectPosition></zmn:GM_Point.position></zmn:GM_Point><zmn:GM_Point id="P000000735"><zmn:GM_Point.position><zmn:DirectPosition><zmn:X>-3648.652</zmn:X><zmn:Y>-3006.698</zmn:Y></zmn:DirectPosition></zmn:GM_Point.position></zmn:GM_Point><zmn:GM_Point id="P000000736"><zmn:GM_Point.position><zmn:DirectPosition><zmn:X>-3641.953</zmn:X><zmn:Y>-3008.182</zmn:Y></zmn:DirectPosition></zmn:GM_Point.position></zmn:GM_Point><zmn:GM_Point id="P000000737"><zmn:GM_Point.position><zmn:DirectPosition><zmn:X>-3647.922</zmn:X><zmn:Y>-3032.617</zmn:Y></zmn:DirectPosition></zmn:GM_Point.position></zmn:GM_Point><zmn:GM_Point id="P000000738"><zmn:GM_Point.position><zmn:DirectPosition><zmn:X>-3654.646</zmn:X><zmn:Y>-3059.511</zmn:Y></zmn:DirectPosition></zmn:GM_Point.position></zmn:GM_Point><zmn:GM_Point id="P000000739"><zmn:GM_Point.position><zmn:DirectPosition><zmn:X>-3656.653</zmn:X><zmn:Y>-3067.819</zmn:Y></zmn:DirectPosition></zmn:GM_Point.position></zmn:GM_Point><zmn:GM_Point id="P000000740"><zmn:GM_Point.position><zmn:DirectPosition><zmn:X>-3640.274</zmn:X><zmn:Y>-3071.443</zmn:Y></zmn:DirectPosition></zmn:GM_Point.position></zmn:GM_Point><zmn:GM_Point id="P000000741"><zmn:GM_Point.position><zmn:DirectPosition><zmn:X>-3658.371</zmn:X><zmn:Y>-3074.750</zmn:Y></zmn:DirectPosition></zmn:GM_Point.position></zmn:GM_Point><zmn:GM_Point id="P000000742"><zmn:GM_Point.position><zmn:DirectPosition><zmn:X>-3661.616</zmn:X><zmn:Y>-3086.475</zmn:Y></zmn:DirectPosition></zmn:GM_Point.position></zmn:GM_Point><zmn:GM_Point id="P000000743"><zmn:GM_Point.position><zmn:DirectPosition><zmn:X>-3658.003</zmn:X><zmn:Y>-3103.314</zmn:Y></zmn:DirectPosition></zmn:GM_Point.position></zmn:GM_Point><zmn:GM_Point id="P000000744"><zmn:GM_Point.position><zmn:DirectPosition><zmn:X>-3656.853</zmn:X><zmn:Y>-3108.943</zmn:Y></zmn:DirectPosition></zmn:GM_Point.position></zmn:GM_Point><zmn:GM_Point id="P000000745"><zmn:GM_Point.position><zmn:DirectPosition><zmn:X>-3654.361</zmn:X><zmn:Y>-3121.280</zmn:Y></zmn:DirectPosition></zmn:GM_Point.position></zmn:GM_Point><zmn:GM_Point id="P000000746"><zmn:GM_Point.position><zmn:DirectPosition><zmn:X>-3645.414</zmn:X><zmn:Y>-3090.879</zmn:Y></zmn:DirectPosition></zmn:GM_Point.position></zmn:GM_Point><zmn:GM_Point id="P000000747"><zmn:GM_Point.position><zmn:DirectPosition><zmn:X>-3641.017</zmn:X><zmn:Y>-3074.482</zmn:Y></zmn:DirectPosition></zmn:GM_Point.position></zmn:GM_Point><zmn:GM_Point id="P000000748"><zmn:GM_Point.position><zmn:DirectPosition><zmn:X>-3664.722</zmn:X><zmn:Y>-3105.351</zmn:Y></zmn:DirectPosition></zmn:GM_Point.position></zmn:GM_Point><zmn:GM_Point id="P000000749"><zmn:GM_Point.position><zmn:DirectPosition><zmn:X>-3662.631</zmn:X><zmn:Y>-3111.768</zmn:Y></zmn:DirectPosition></zmn:GM_Point.position></zmn:GM_Point><zmn:GM_Point id="P000000750"><zmn:GM_Point.position><zmn:DirectPosition><zmn:X>-3659.962</zmn:X><zmn:Y>-3119.918</zmn:Y></zmn:DirectPosition></zmn:GM_Point.position></zmn:GM_Point><zmn:GM_Point id="P000000751"><zmn:GM_Point.position><zmn:DirectPosition><zmn:X>-3658.726</zmn:X><zmn:Y>-3123.356</zmn:Y></zmn:DirectPosition></zmn:GM_Point.position></zmn:GM_Point><zmn:GM_Point id="P000000752"><zmn:GM_Point.position><zmn:DirectPosition><zmn:X>-3669.164</zmn:X><zmn:Y>-3111.284</zmn:Y></zmn:DirectPosition></zmn:GM_Point.position></zmn:GM_Point><zmn:GM_Point id="P000000753"><zmn:GM_Point.position><zmn:DirectPosition><zmn:X>-3669.198</zmn:X><zmn:Y>-3110.619</zmn:Y></zmn:DirectPosition></zmn:GM_Point.position></zmn:GM_Point><zmn:GM_Point id="P000000754"><zmn:GM_Point.position><zmn:DirectPosition><zmn:X>-3685.211</zmn:X><zmn:Y>-3134.708</zmn:Y></zmn:DirectPosition></zmn:GM_Point.position></zmn:GM_Point><zmn:GM_Point id="P000000755"><zmn:GM_Point.position><zmn:DirectPosition><zmn:X>-3691.860</zmn:X><zmn:Y>-3149.844</zmn:Y></zmn:DirectPosition></zmn:GM_Point.position></zmn:GM_Point><zmn:GM_Point id="P000000756"><zmn:GM_Point.position><zmn:DirectPosition><zmn:X>-3679.116</zmn:X><zmn:Y>-3156.873</zmn:Y></zmn:DirectPosition></zmn:GM_Point.position></zmn:GM_Point><zmn:GM_Point id="P000000757"><zmn:GM_Point.position><zmn:DirectPosition><zmn:X>-3663.547</zmn:X><zmn:Y>-3093.714</zmn:Y></zmn:DirectPosition></zmn:GM_Point.position></zmn:GM_Point><zmn:GM_Point id="P000000758"><zmn:GM_Point.position><zmn:DirectPosition><zmn:X>-3666.222</zmn:X><zmn:Y>-3104.652</zmn:Y></zmn:DirectPosition></zmn:GM_Point.position></zmn:GM_Point><zmn:GM_Point id="P000000759"><zmn:GM_Point.position><zmn:DirectPosition><zmn:X>-3665.437</zmn:X><zmn:Y>-3105.027</zmn:Y></zmn:DirectPosition></zmn:GM_Point.position></zmn:GM_Point><zmn:GM_Point id="P000000760"><zmn:GM_Point.position><zmn:DirectPosition><zmn:X>-3679.187</zmn:X><zmn:Y>-3157.053</zmn:Y></zmn:DirectPosition></zmn:GM_Point.position></zmn:GM_Point><zmn:GM_Point id="P000000761"><zmn:GM_Point.position><zmn:DirectPosition><zmn:X>-3684.748</zmn:X><zmn:Y>-3169.598</zmn:Y></zmn:DirectPosition></zmn:GM_Point.position></zmn:GM_Point><zmn:GM_Point id="P000000762"><zmn:GM_Point.position><zmn:DirectPosition><zmn:X>-3686.967</zmn:X><zmn:Y>-3168.382</zmn:Y></zmn:DirectPosition></zmn:GM_Point.position></zmn:GM_Point><zmn:GM_Point id="P000000763"><zmn:GM_Point.position><zmn:DirectPosition><zmn:X>-3694.413</zmn:X><zmn:Y>-3184.498</zmn:Y></zmn:DirectPosition></zmn:GM_Point.position></zmn:GM_Point><zmn:GM_Point id="P000000764"><zmn:GM_Point.position><zmn:DirectPosition><zmn:X>-3685.006</zmn:X><zmn:Y>-3190.072</zmn:Y></zmn:DirectPosition></zmn:GM_Point.position></zmn:GM_Point><zmn:GM_Point id="P000000765"><zmn:GM_Point.position><zmn:DirectPosition><zmn:X>-3654.772</zmn:X><zmn:Y>-3033.236</zmn:Y></zmn:DirectPosition></zmn:GM_Point.position></zmn:GM_Point><zmn:GM_Point id="P000000766"><zmn:GM_Point.position><zmn:DirectPosition><zmn:X>-3666.111</zmn:X><zmn:Y>-3081.365</zmn:Y></zmn:DirectPosition></zmn:GM_Point.position></zmn:GM_Point><zmn:GM_Point id="P000000767"><zmn:GM_Point.position><zmn:DirectPosition><zmn:X>-3667.257</zmn:X><zmn:Y>-3086.190</zmn:Y></zmn:DirectPosition></zmn:GM_Point.position></zmn:GM_Point><zmn:GM_Point id="P000000768"><zmn:GM_Point.position><zmn:DirectPosition><zmn:X>-3667.922</zmn:X><zmn:Y>-3089.012</zmn:Y></zmn:DirectPosition></zmn:GM_Point.position></zmn:GM_Point><zmn:GM_Point id="P000000769"><zmn:GM_Point.position><zmn:DirectPosition><zmn:X>-3669.025</zmn:X><zmn:Y>-3094.041</zmn:Y></zmn:DirectPosition></zmn:GM_Point.position></zmn:GM_Point><zmn:GM_Point id="P000000770"><zmn:GM_Point.position><zmn:DirectPosition><zmn:X>-3670.903</zmn:X><zmn:Y>-3102.489</zmn:Y></zmn:DirectPosition></zmn:GM_Point.position></zmn:GM_Point><zmn:GM_Point id="P000000771"><zmn:GM_Point.position><zmn:DirectPosition><zmn:X>-3669.576</zmn:X><zmn:Y>-3103.078</zmn:Y></zmn:DirectPosition></zmn:GM_Point.position></zmn:GM_Point><zmn:GM_Point id="P000000772"><zmn:GM_Point.position><zmn:DirectPosition><zmn:X>-3709.151</zmn:X><zmn:Y>-3022.857</zmn:Y></zmn:DirectPosition></zmn:GM_Point.position></zmn:GM_Point><zmn:GM_Point id="P000000773"><zmn:GM_Point.position><zmn:DirectPosition><zmn:X>-3693.907</zmn:X><zmn:Y>-3025.690</zmn:Y></zmn:DirectPosition></zmn:GM_Point.position></zmn:GM_Point><zmn:GM_Point id="P000000774"><zmn:GM_Point.position><zmn:DirectPosition><zmn:X>-3711.468</zmn:X><zmn:Y>-3034.168</zmn:Y></zmn:DirectPosition></zmn:GM_Point.position></zmn:GM_Point><zmn:GM_Point id="P000000775"><zmn:GM_Point.position><zmn:DirectPosition><zmn:X>-3719.270</zmn:X><zmn:Y>-3071.939</zmn:Y></zmn:DirectPosition></zmn:GM_Point.position></zmn:GM_Point><zmn:GM_Point id="P000000776"><zmn:GM_Point.position><zmn:DirectPosition><zmn:X>-3683.925</zmn:X><zmn:Y>-3096.571</zmn:Y></zmn:DirectPosition></zmn:GM_Point.position></zmn:GM_Point><zmn:GM_Point id="P000000777"><zmn:GM_Point.position><zmn:DirectPosition><zmn:X>-3684.833</zmn:X><zmn:Y>-3098.381</zmn:Y></zmn:DirectPosition></zmn:GM_Point.position></zmn:GM_Point><zmn:GM_Point id="P000000778"><zmn:GM_Point.position><zmn:DirectPosition><zmn:X>-3693.755</zmn:X><zmn:Y>-3118.370</zmn:Y></zmn:DirectPosition></zmn:GM_Point.position></zmn:GM_Point><zmn:GM_Point id="P000000779"><zmn:GM_Point.position><zmn:DirectPosition><zmn:X>-3690.437</zmn:X><zmn:Y>-3119.939</zmn:Y></zmn:DirectPosition></zmn:GM_Point.position></zmn:GM_Point><zmn:GM_Point id="P000000780"><zmn:GM_Point.position><zmn:DirectPosition><zmn:X>-3687.271</zmn:X><zmn:Y>-3128.760</zmn:Y></zmn:DirectPosition></zmn:GM_Point.position></zmn:GM_Point><zmn:GM_Point id="P000000781"><zmn:GM_Point.position><zmn:DirectPosition><zmn:X>-3692.762</zmn:X><zmn:Y>-3152.042</zmn:Y></zmn:DirectPosition></zmn:GM_Point.position></zmn:GM_Point><zmn:GM_Point id="P000000782"><zmn:GM_Point.position><zmn:DirectPosition><zmn:X>-3683.079</zmn:X><zmn:Y>-3157.162</zmn:Y></zmn:DirectPosition></zmn:GM_Point.position></zmn:GM_Point><zmn:GM_Point id="P000000783"><zmn:GM_Point.position><zmn:DirectPosition><zmn:X>-3697.219</zmn:X><zmn:Y>-3162.346</zmn:Y></zmn:DirectPosition></zmn:GM_Point.position></zmn:GM_Point><zmn:GM_Point id="P000000784"><zmn:GM_Point.position><zmn:DirectPosition><zmn:X>-3697.267</zmn:X><zmn:Y>-3162.609</zmn:Y></zmn:DirectPosition></zmn:GM_Point.position></zmn:GM_Point><zmn:GM_Point id="P000000785"><zmn:GM_Point.position><zmn:DirectPosition><zmn:X>-3688.055</zmn:X><zmn:Y>-3167.760</zmn:Y></zmn:DirectPosition></zmn:GM_Point.position></zmn:GM_Point><zmn:GM_Point id="P000000786"><zmn:GM_Point.position><zmn:DirectPosition><zmn:X>-3731.131</zmn:X><zmn:Y>-3069.870</zmn:Y></zmn:DirectPosition></zmn:GM_Point.position></zmn:GM_Point><zmn:GM_Point id="P000000787"><zmn:GM_Point.position><zmn:DirectPosition><zmn:X>-3733.157</zmn:X><zmn:Y>-3075.505</zmn:Y></zmn:DirectPosition></zmn:GM_Point.position></zmn:GM_Point><zmn:GM_Point id="P000000788"><zmn:GM_Point.position><zmn:DirectPosition><zmn:X>-3704.826</zmn:X><zmn:Y>-3080.051</zmn:Y></zmn:DirectPosition></zmn:GM_Point.position></zmn:GM_Point><zmn:GM_Point id="P000000789"><zmn:GM_Point.position><zmn:DirectPosition><zmn:X>-3723.819</zmn:X><zmn:Y>-3077.390</zmn:Y></zmn:DirectPosition></zmn:GM_Point.position></zmn:GM_Point><zmn:GM_Point id="P000000790"><zmn:GM_Point.position><zmn:DirectPosition><zmn:X>-3707.135</zmn:X><zmn:Y>-3080.833</zmn:Y></zmn:DirectPosition></zmn:GM_Point.position></zmn:GM_Point><zmn:GM_Point id="P000000791"><zmn:GM_Point.position><zmn:DirectPosition><zmn:X>-3674.950</zmn:X><zmn:Y>-3087.625</zmn:Y></zmn:DirectPosition></zmn:GM_Point.position></zmn:GM_Point><zmn:GM_Point id="P000000792"><zmn:GM_Point.position><zmn:DirectPosition><zmn:X>-3733.299</zmn:X><zmn:Y>-3075.868</zmn:Y></zmn:DirectPosition></zmn:GM_Point.position></zmn:GM_Point><zmn:GM_Point id="P000000793"><zmn:GM_Point.position><zmn:DirectPosition><zmn:X>-3733.666</zmn:X><zmn:Y>-3078.317</zmn:Y></zmn:DirectPosition></zmn:GM_Point.position></zmn:GM_Point><zmn:GM_Point id="P000000794"><zmn:GM_Point.position><zmn:DirectPosition><zmn:X>-3737.332</zmn:X><zmn:Y>-3102.008</zmn:Y></zmn:DirectPosition></zmn:GM_Point.position></zmn:GM_Point><zmn:GM_Point id="P000000795"><zmn:GM_Point.position><zmn:DirectPosition><zmn:X>-3729.601</zmn:X><zmn:Y>-3102.284</zmn:Y></zmn:DirectPosition></zmn:GM_Point.position></zmn:GM_Point><zmn:GM_Point id="P000000796"><zmn:GM_Point.position><zmn:DirectPosition><zmn:X>-3724.076</zmn:X><zmn:Y>-3110.486</zmn:Y></zmn:DirectPosition></zmn:GM_Point.position></zmn:GM_Point><zmn:GM_Point id="P000000797"><zmn:GM_Point.position><zmn:DirectPosition><zmn:X>-3709.397</zmn:X><zmn:Y>-3116.238</zmn:Y></zmn:DirectPosition></zmn:GM_Point.position></zmn:GM_Point><zmn:GM_Point id="P000000798"><zmn:GM_Point.position><zmn:DirectPosition><zmn:X>-3707.950</zmn:X><zmn:Y>-3112.086</zmn:Y></zmn:DirectPosition></zmn:GM_Point.position></zmn:GM_Point><zmn:GM_Point id="P000000799"><zmn:GM_Point.position><zmn:DirectPosition><zmn:X>-3707.689</zmn:X><zmn:Y>-3111.708</zmn:Y></zmn:DirectPosition></zmn:GM_Point.position></zmn:GM_Point><zmn:GM_Point id="P000000800"><zmn:GM_Point.position><zmn:DirectPosition><zmn:X>-3697.811</zmn:X><zmn:Y>-3093.284</zmn:Y></zmn:DirectPosition></zmn:GM_Point.position></zmn:GM_Point><zmn:GM_Point id="P000000801"><zmn:GM_Point.position><zmn:DirectPosition><zmn:X>-3695.716</zmn:X><zmn:Y>-3089.404</zmn:Y></zmn:DirectPosition></zmn:GM_Point.position></zmn:GM_Point><zmn:GM_Point id="P000000802"><zmn:GM_Point.position><zmn:DirectPosition><zmn:X>-3694.199</zmn:X><zmn:Y>-3181.169</zmn:Y></zmn:DirectPosition></zmn:GM_Point.position></zmn:GM_Point><zmn:GM_Point id="P000000803"><zmn:GM_Point.position><zmn:DirectPosition><zmn:X>-3705.217</zmn:X><zmn:Y>-3158.189</zmn:Y></zmn:DirectPosition></zmn:GM_Point.position></zmn:GM_Point><zmn:GM_Point id="P000000804"><zmn:GM_Point.position><zmn:DirectPosition><zmn:X>-3705.749</zmn:X><zmn:Y>-3158.557</zmn:Y></zmn:DirectPosition></zmn:GM_Point.position></zmn:GM_Point><zmn:GM_Point id="P000000805"><zmn:GM_Point.position><zmn:DirectPosition><zmn:X>-3712.333</zmn:X><zmn:Y>-3171.615</zmn:Y></zmn:DirectPosition></zmn:GM_Point.position></zmn:GM_Point><zmn:GM_Point id="P000000806"><zmn:GM_Point.position><zmn:DirectPosition><zmn:X>-3698.448</zmn:X><zmn:Y>-3128.906</zmn:Y></zmn:DirectPosition></zmn:GM_Point.position></zmn:GM_Point><zmn:GM_Point id="P000000807"><zmn:GM_Point.position><zmn:DirectPosition><zmn:X>-3702.390</zmn:X><zmn:Y>-3138.066</zmn:Y></zmn:DirectPosition></zmn:GM_Point.position></zmn:GM_Point><zmn:GM_Point id="P000000808"><zmn:GM_Point.position><zmn:DirectPosition><zmn:X>-3706.482</zmn:X><zmn:Y>-3147.625</zmn:Y></zmn:DirectPosition></zmn:GM_Point.position></zmn:GM_Point><zmn:GM_Point id="P000000809"><zmn:GM_Point.position><zmn:DirectPosition><zmn:X>-3710.097</zmn:X><zmn:Y>-3155.835</zmn:Y></zmn:DirectPosition></zmn:GM_Point.position></zmn:GM_Point><zmn:GM_Point id="P000000810"><zmn:GM_Point.position><zmn:DirectPosition><zmn:X>-3710.382</zmn:X><zmn:Y>-3155.706</zmn:Y></zmn:DirectPosition></zmn:GM_Point.position></zmn:GM_Point><zmn:GM_Point id="P000000811"><zmn:GM_Point.position><zmn:DirectPosition><zmn:X>-3711.928</zmn:X><zmn:Y>-3158.252</zmn:Y></zmn:DirectPosition></zmn:GM_Point.position></zmn:GM_Point><zmn:GM_Point id="P000000812"><zmn:GM_Point.position><zmn:DirectPosition><zmn:X>-3710.696</zmn:X><zmn:Y>-3164.710</zmn:Y></zmn:DirectPosition></zmn:GM_Point.position></zmn:GM_Point><zmn:GM_Point id="P000000813"><zmn:GM_Point.position><zmn:DirectPosition><zmn:X>-3719.984</zmn:X><zmn:Y>-3186.724</zmn:Y></zmn:DirectPosition></zmn:GM_Point.position></zmn:GM_Point><zmn:GM_Point id="P000000814"><zmn:GM_Point.position><zmn:DirectPosition><zmn:X>-3717.534</zmn:X><zmn:Y>-3181.748</zmn:Y></zmn:DirectPosition></zmn:GM_Point.position></zmn:GM_Point><zmn:GM_Point id="P000000815"><zmn:GM_Point.position><zmn:DirectPosition><zmn:X>-3705.542</zmn:X><zmn:Y>-3158.052</zmn:Y></zmn:DirectPosition></zmn:GM_Point.position></zmn:GM_Point><zmn:GM_Point id="P000000816"><zmn:GM_Point.position><zmn:DirectPosition><zmn:X>-3705.026</zmn:X><zmn:Y>-3157.991</zmn:Y></zmn:DirectPosition></zmn:GM_Point.position></zmn:GM_Point><zmn:GM_Point id="P000000817"><zmn:GM_Point.position><zmn:DirectPosition><zmn:X>-3721.110</zmn:X><zmn:Y>-3149.506</zmn:Y></zmn:DirectPosition></zmn:GM_Point.position></zmn:GM_Point><zmn:GM_Point id="P000000818"><zmn:GM_Point.position><zmn:DirectPosition><zmn:X>-3714.588</zmn:X><zmn:Y>-3153.048</zmn:Y></zmn:DirectPosition></zmn:GM_Point.position></zmn:GM_Point><zmn:GM_Point id="P000000819"><zmn:GM_Point.position><zmn:DirectPosition><zmn:X>-3718.611</zmn:X><zmn:Y>-3160.954</zmn:Y></zmn:DirectPosition></zmn:GM_Point.position></zmn:GM_Point><zmn:GM_Point id="P000000820"><zmn:GM_Point.position><zmn:DirectPosition><zmn:X>-3713.044</zmn:X><zmn:Y>-3163.781</zmn:Y></zmn:DirectPosition></zmn:GM_Point.position></zmn:GM_Point><zmn:GM_Point id="P000000821"><zmn:GM_Point.position><zmn:DirectPosition><zmn:X>-3712.684</zmn:X><zmn:Y>-3154.515</zmn:Y></zmn:DirectPosition></zmn:GM_Point.position></zmn:GM_Point><zmn:GM_Point id="P000000822"><zmn:GM_Point.position><zmn:DirectPosition><zmn:X>-3705.272</zmn:X><zmn:Y>-3144.359</zmn:Y></zmn:DirectPosition></zmn:GM_Point.position></zmn:GM_Point><zmn:GM_Point id="P000000823"><zmn:GM_Point.position><zmn:DirectPosition><zmn:X>-3730.480</zmn:X><zmn:Y>-3154.858</zmn:Y></zmn:DirectPosition></zmn:GM_Point.position></zmn:GM_Point><zmn:GM_Point id="P000000824"><zmn:GM_Point.position><zmn:DirectPosition><zmn:X>-3744.683</zmn:X><zmn:Y>-3101.763</zmn:Y></zmn:DirectPosition></zmn:GM_Point.position></zmn:GM_Point><zmn:GM_Point id="P000000825"><zmn:GM_Point.position><zmn:DirectPosition><zmn:X>-3738.233</zmn:X><zmn:Y>-3148.925</zmn:Y></zmn:DirectPosition></zmn:GM_Point.position></zmn:GM_Point><zmn:GM_Point id="P000000826"><zmn:GM_Point.position><zmn:DirectPosition><zmn:X>-3731.530</zmn:X><zmn:Y>-3152.537</zmn:Y></zmn:DirectPosition></zmn:GM_Point.position></zmn:GM_Point><zmn:GM_Point id="P000000827"><zmn:GM_Point.position><zmn:DirectPosition><zmn:X>-3762.688</zmn:X><zmn:Y>-3101.331</zmn:Y></zmn:DirectPosition></zmn:GM_Point.position></zmn:GM_Point><zmn:GM_Point id="P000000828"><zmn:GM_Point.position><zmn:DirectPosition><zmn:X>-3769.639</zmn:X><zmn:Y>-3101.235</zmn:Y></zmn:DirectPosition></zmn:GM_Point.position></zmn:GM_Point><zmn:GM_Point id="P000000829"><zmn:GM_Point.position><zmn:DirectPosition><zmn:X>-3771.033</zmn:X><zmn:Y>-3133.118</zmn:Y></zmn:DirectPosition></zmn:GM_Point.position></zmn:GM_Point><zmn:GM_Point id="P000000830"><zmn:GM_Point.position><zmn:DirectPosition><zmn:X>-3771.616</zmn:X><zmn:Y>-3147.685</zmn:Y></zmn:DirectPosition></zmn:GM_Point.position></zmn:GM_Point><zmn:GM_Point id="P000000831"><zmn:GM_Point.position><zmn:DirectPosition><zmn:X>-3742.358</zmn:X><zmn:Y>-3026.643</zmn:Y></zmn:DirectPosition></zmn:GM_Point.position></zmn:GM_Point><zmn:GM_Point id="P000000832"><zmn:GM_Point.position><zmn:DirectPosition><zmn:X>-3742.614</zmn:X><zmn:Y>-3027.836</zmn:Y></zmn:DirectPosition></zmn:GM_Point.position></zmn:GM_Point><zmn:GM_Point id="P000000833"><zmn:GM_Point.position><zmn:DirectPosition><zmn:X>-3725.555</zmn:X><zmn:Y>-3031.349</zmn:Y></zmn:DirectPosition></zmn:GM_Point.position></zmn:GM_Point><zmn:GM_Point id="P000000834"><zmn:GM_Point.position><zmn:DirectPosition><zmn:X>-3731.272</zmn:X><zmn:Y>-3033.411</zmn:Y></zmn:DirectPosition></zmn:GM_Point.position></zmn:GM_Point><zmn:GM_Point id="P000000835"><zmn:GM_Point.position><zmn:DirectPosition><zmn:X>-3735.222</zmn:X><zmn:Y>-3036.414</zmn:Y></zmn:DirectPosition></zmn:GM_Point.position></zmn:GM_Point><zmn:GM_Point id="P000000836"><zmn:GM_Point.position><zmn:DirectPosition><zmn:X>-3737.779</zmn:X><zmn:Y>-3039.203</zmn:Y></zmn:DirectPosition></zmn:GM_Point.position></zmn:GM_Point><zmn:GM_Point id="P000000837"><zmn:GM_Point.position><zmn:DirectPosition><zmn:X>-3739.833</zmn:X><zmn:Y>-3043.284</zmn:Y></zmn:DirectPosition></zmn:GM_Point.position></zmn:GM_Point><zmn:GM_Point id="P000000838"><zmn:GM_Point.position><zmn:DirectPosition><zmn:X>-3741.492</zmn:X><zmn:Y>-3049.023</zmn:Y></zmn:DirectPosition></zmn:GM_Point.position></zmn:GM_Point><zmn:GM_Point id="P000000839"><zmn:GM_Point.position><zmn:DirectPosition><zmn:X>-3741.928</zmn:X><zmn:Y>-3051.656</zmn:Y></zmn:DirectPosition></zmn:GM_Point.position></zmn:GM_Point><zmn:GM_Point id="P000000840"><zmn:GM_Point.position><zmn:DirectPosition><zmn:X>-3741.934</zmn:X><zmn:Y>-3052.545</zmn:Y></zmn:DirectPosition></zmn:GM_Point.position></zmn:GM_Point><zmn:GM_Point id="P000000841"><zmn:GM_Point.position><zmn:DirectPosition><zmn:X>-3741.661</zmn:X><zmn:Y>-3054.879</zmn:Y></zmn:DirectPosition></zmn:GM_Point.position></zmn:GM_Point><zmn:GM_Point id="P000000842"><zmn:GM_Point.position><zmn:DirectPosition><zmn:X>-3740.778</zmn:X><zmn:Y>-3058.562</zmn:Y></zmn:DirectPosition></zmn:GM_Point.position></zmn:GM_Point><zmn:GM_Point id="P000000843"><zmn:GM_Point.position><zmn:DirectPosition><zmn:X>-3739.559</zmn:X><zmn:Y>-3061.453</zmn:Y></zmn:DirectPosition></zmn:GM_Point.position></zmn:GM_Point><zmn:GM_Point id="P000000844"><zmn:GM_Point.position><zmn:DirectPosition><zmn:X>-3738.535</zmn:X><zmn:Y>-3063.073</zmn:Y></zmn:DirectPosition></zmn:GM_Point.position></zmn:GM_Point><zmn:GM_Point id="P000000845"><zmn:GM_Point.position><zmn:DirectPosition><zmn:X>-3737.023</zmn:X><zmn:Y>-3065.204</zmn:Y></zmn:DirectPosition></zmn:GM_Point.position></zmn:GM_Point><zmn:GM_Point id="P000000846"><zmn:GM_Point.position><zmn:DirectPosition><zmn:X>-3736.649</zmn:X><zmn:Y>-3065.698</zmn:Y></zmn:DirectPosition></zmn:GM_Point.position></zmn:GM_Point><zmn:GM_Point id="P000000847"><zmn:GM_Point.position><zmn:DirectPosition><zmn:X>-3734.029</zmn:X><zmn:Y>-3068.340</zmn:Y></zmn:DirectPosition></zmn:GM_Point.position></zmn:GM_Point><zmn:GM_Point id="P000000848"><zmn:GM_Point.position><zmn:DirectPosition><zmn:X>-3731.320</zmn:X><zmn:Y>-3069.837</zmn:Y></zmn:DirectPosition></zmn:GM_Point.position></zmn:GM_Point><zmn:GM_Point id="P000000849"><zmn:GM_Point.position><zmn:DirectPosition><zmn:X>-3751.069</zmn:X><zmn:Y>-3067.929</zmn:Y></zmn:DirectPosition></zmn:GM_Point.position></zmn:GM_Point><zmn:GM_Point id="P000000850"><zmn:GM_Point.position><zmn:DirectPosition><zmn:X>-3746.143</zmn:X><zmn:Y>-3072.808</zmn:Y></zmn:DirectPosition></zmn:GM_Point.position></zmn:GM_Point><zmn:GM_Point id="P000000851"><zmn:GM_Point.position><zmn:DirectPosition><zmn:X>-3738.110</zmn:X><zmn:Y>-3077.203</zmn:Y></zmn:DirectPosition></zmn:GM_Point.position></zmn:GM_Point><zmn:GM_Point id="P000000852"><zmn:GM_Point.position><zmn:DirectPosition><zmn:X>-3751.228</zmn:X><zmn:Y>-3067.745</zmn:Y></zmn:DirectPosition></zmn:GM_Point.position></zmn:GM_Point><zmn:GM_Point id="P000000853"><zmn:GM_Point.position><zmn:DirectPosition><zmn:X>-3769.447</zmn:X><zmn:Y>-3071.496</zmn:Y></zmn:DirectPosition></zmn:GM_Point.position></zmn:GM_Point><zmn:GM_Point id="P000000854"><zmn:GM_Point.position><zmn:DirectPosition><zmn:X>-3802.134</zmn:X><zmn:Y>-3077.970</zmn:Y></zmn:DirectPosition></zmn:GM_Point.position></zmn:GM_Point><zmn:GM_Point id="P000000855"><zmn:GM_Point.position><zmn:DirectPosition><zmn:X>-3802.084</zmn:X><zmn:Y>-3078.329</zmn:Y></zmn:DirectPosition></zmn:GM_Point.position></zmn:GM_Point><zmn:GM_Point id="P000000856"><zmn:GM_Point.position><zmn:DirectPosition><zmn:X>-3806.958</zmn:X><zmn:Y>-3101.413</zmn:Y></zmn:DirectPosition></zmn:GM_Point.position></zmn:GM_Point><zmn:GM_Point id="P000000857"><zmn:GM_Point.position><zmn:DirectPosition><zmn:X>-3806.767</zmn:X><zmn:Y>-3113.839</zmn:Y></zmn:DirectPosition></zmn:GM_Point.position></zmn:GM_Point><zmn:GM_Point id="P000000858"><zmn:GM_Point.position><zmn:DirectPosition><zmn:X>-3809.204</zmn:X><zmn:Y>-3124.741</zmn:Y></zmn:DirectPosition></zmn:GM_Point.position></zmn:GM_Point><zmn:GM_Point id="P000000859"><zmn:GM_Point.position><zmn:DirectPosition><zmn:X>-3812.380</zmn:X><zmn:Y>-3139.729</zmn:Y></zmn:DirectPosition></zmn:GM_Point.position></zmn:GM_Point><zmn:GM_Point id="P000000860"><zmn:GM_Point.position><zmn:DirectPosition><zmn:X>-3759.519</zmn:X><zmn:Y>-2996.513</zmn:Y></zmn:DirectPosition></zmn:GM_Point.position></zmn:GM_Point><zmn:GM_Point id="P000000861"><zmn:GM_Point.position><zmn:DirectPosition><zmn:X>-3757.979</zmn:X><zmn:Y>-3009.608</zmn:Y></zmn:DirectPosition></zmn:GM_Point.position></zmn:GM_Point><zmn:GM_Point id="P000000862"><zmn:GM_Point.position><zmn:DirectPosition><zmn:X>-3757.347</zmn:X><zmn:Y>-3023.660</zmn:Y></zmn:DirectPosition></zmn:GM_Point.position></zmn:GM_Point><zmn:GM_Point id="P000000863"><zmn:GM_Point.position><zmn:DirectPosition><zmn:X>-3756.503</zmn:X><zmn:Y>-3041.468</zmn:Y></zmn:DirectPosition></zmn:GM_Point.position></zmn:GM_Point><zmn:GM_Point id="P000000864"><zmn:GM_Point.position><zmn:DirectPosition><zmn:X>-3755.414</zmn:X><zmn:Y>-3050.649</zmn:Y></zmn:DirectPosition></zmn:GM_Point.position></zmn:GM_Point><zmn:GM_Point id="P000000865"><zmn:GM_Point.position><zmn:DirectPosition><zmn:X>-3753.466</zmn:X><zmn:Y>-3065.558</zmn:Y></zmn:DirectPosition></zmn:GM_Point.position></zmn:GM_Point><zmn:GM_Point id="P000000866"><zmn:GM_Point.position><zmn:DirectPosition><zmn:X>-3805.525</zmn:X><zmn:Y>-2968.095</zmn:Y></zmn:DirectPosition></zmn:GM_Point.position></zmn:GM_Point><zmn:GM_Point id="P000000867"><zmn:GM_Point.position><zmn:DirectPosition><zmn:X>-3783.535</zmn:X><zmn:Y>-2976.022</zmn:Y></zmn:DirectPosition></zmn:GM_Point.position></zmn:GM_Point><zmn:GM_Point id="P000000868"><zmn:GM_Point.position><zmn:DirectPosition><zmn:X>-3783.680</zmn:X><zmn:Y>-2976.615</zmn:Y></zmn:DirectPosition></zmn:GM_Point.position></zmn:GM_Point><zmn:GM_Point id="P000000869"><zmn:GM_Point.position><zmn:DirectPosition><zmn:X>-3784.267</zmn:X><zmn:Y>-2976.432</zmn:Y></zmn:DirectPosition></zmn:GM_Point.position></zmn:GM_Point><zmn:GM_Point id="P000000870"><zmn:GM_Point.position><zmn:DirectPosition><zmn:X>-3785.779</zmn:X><zmn:Y>-2981.151</zmn:Y></zmn:DirectPosition></zmn:GM_Point.position></zmn:GM_Point><zmn:GM_Point id="P000000871"><zmn:GM_Point.position><zmn:DirectPosition><zmn:X>-3801.182</zmn:X><zmn:Y>-2976.198</zmn:Y></zmn:DirectPosition></zmn:GM_Point.position></zmn:GM_Point><zmn:GM_Point id="P000000872"><zmn:GM_Point.position><zmn:DirectPosition><zmn:X>-3802.393</zmn:X><zmn:Y>-2975.823</zmn:Y></zmn:DirectPosition></zmn:GM_Point.position></zmn:GM_Point><zmn:GM_Point id="P000000873"><zmn:GM_Point.position><zmn:DirectPosition><zmn:X>-3801.873</zmn:X><zmn:Y>-2977.661</zmn:Y></zmn:DirectPosition></zmn:GM_Point.position></zmn:GM_Point><zmn:GM_Point id="P000000874"><zmn:GM_Point.position><zmn:DirectPosition><zmn:X>-3802.793</zmn:X><zmn:Y>-2978.035</zmn:Y></zmn:DirectPosition></zmn:GM_Point.position></zmn:GM_Point><zmn:GM_Point id="P000000875"><zmn:GM_Point.position><zmn:DirectPosition><zmn:X>-3797.044</zmn:X><zmn:Y>-3002.114</zmn:Y></zmn:DirectPosition></zmn:GM_Point.position></zmn:GM_Point><zmn:GM_Point id="P000000876"><zmn:GM_Point.position><zmn:DirectPosition><zmn:X>-3796.404</zmn:X><zmn:Y>-3008.849</zmn:Y></zmn:DirectPosition></zmn:GM_Point.position></zmn:GM_Point><zmn:GM_Point id="P000000877"><zmn:GM_Point.position><zmn:DirectPosition><zmn:X>-3796.333</zmn:X><zmn:Y>-3009.095</zmn:Y></zmn:DirectPosition></zmn:GM_Point.position></zmn:GM_Point><zmn:GM_Point id="P000000878"><zmn:GM_Point.position><zmn:DirectPosition><zmn:X>-3796.231</zmn:X><zmn:Y>-3012.172</zmn:Y></zmn:DirectPosition></zmn:GM_Point.position></zmn:GM_Point><zmn:GM_Point id="P000000879"><zmn:GM_Point.position><zmn:DirectPosition><zmn:X>-3796.550</zmn:X><zmn:Y>-3022.066</zmn:Y></zmn:DirectPosition></zmn:GM_Point.position></zmn:GM_Point><zmn:GM_Point id="P000000880"><zmn:GM_Point.position><zmn:DirectPosition><zmn:X>-3797.936</zmn:X><zmn:Y>-3038.502</zmn:Y></zmn:DirectPosition></zmn:GM_Point.position></zmn:GM_Point><zmn:GM_Point id="P000000881"><zmn:GM_Point.position><zmn:DirectPosition><zmn:X>-3800.159</zmn:X><zmn:Y>-3062.763</zmn:Y></zmn:DirectPosition></zmn:GM_Point.position></zmn:GM_Point><zmn:GM_Point id="P000000882"><zmn:GM_Point.position><zmn:DirectPosition><zmn:X>-3807.363</zmn:X><zmn:Y>-3079.038</zmn:Y></zmn:DirectPosition></zmn:GM_Point.position></zmn:GM_Point><zmn:GM_Point id="P000000883"><zmn:GM_Point.position><zmn:DirectPosition><zmn:X>-3807.655</zmn:X><zmn:Y>-3062.258</zmn:Y></zmn:DirectPosition></zmn:GM_Point.position></zmn:GM_Point><zmn:GM_Point id="P000000884"><zmn:GM_Point.position><zmn:DirectPosition><zmn:X>-3808.243</zmn:X><zmn:Y>-3029.126</zmn:Y></zmn:DirectPosition></zmn:GM_Point.position></zmn:GM_Point><zmn:GM_Point id="P000000885"><zmn:GM_Point.position><zmn:DirectPosition><zmn:X>-3808.548</zmn:X><zmn:Y>-3010.060</zmn:Y></zmn:DirectPosition></zmn:GM_Point.position></zmn:GM_Point><zmn:GM_Point id="P000000886"><zmn:GM_Point.position><zmn:DirectPosition><zmn:X>-3814.118</zmn:X><zmn:Y>-3008.741</zmn:Y></zmn:DirectPosition></zmn:GM_Point.position></zmn:GM_Point><zmn:GM_Point id="P000000887"><zmn:GM_Point.position><zmn:DirectPosition><zmn:X>-3817.572</zmn:X><zmn:Y>-3007.924</zmn:Y></zmn:DirectPosition></zmn:GM_Point.position></zmn:GM_Point><zmn:GM_Point id="P000000894"><zmn:GM_Point.position><zmn:DirectPosition><zmn:X>-3805.758</zmn:X><zmn:Y>-2969.175</zmn:Y></zmn:DirectPosition></zmn:GM_Point.position></zmn:GM_Point><zmn:GM_Point id="P000000895"><zmn:GM_Point.position><zmn:DirectPosition><zmn:X>-3799.854</zmn:X><zmn:Y>-2971.210</zmn:Y></zmn:DirectPosition></zmn:GM_Point.position></zmn:GM_Point><zmn:GM_Point id="P000000896"><zmn:GM_Point.position><zmn:DirectPosition><zmn:X>-3809.836</zmn:X><zmn:Y>-2980.362</zmn:Y></zmn:DirectPosition></zmn:GM_Point.position></zmn:GM_Point><zmn:GM_Point id="P000000897"><zmn:GM_Point.position><zmn:DirectPosition><zmn:X>-3804.966</zmn:X><zmn:Y>-3000.524</zmn:Y></zmn:DirectPosition></zmn:GM_Point.position></zmn:GM_Point><zmn:GM_Point id="P000000898"><zmn:GM_Point.position><zmn:DirectPosition><zmn:X>-3803.816</zmn:X><zmn:Y>-3009.367</zmn:Y></zmn:DirectPosition></zmn:GM_Point.position></zmn:GM_Point><zmn:GM_Point id="P000000899"><zmn:GM_Point.position><zmn:DirectPosition><zmn:X>-3805.094</zmn:X><zmn:Y>-3028.417</zmn:Y></zmn:DirectPosition></zmn:GM_Point.position></zmn:GM_Point><zmn:GM_Point id="P000000900"><zmn:GM_Point.position><zmn:DirectPosition><zmn:X>-3813.051</zmn:X><zmn:Y>-2981.445</zmn:Y></zmn:DirectPosition></zmn:GM_Point.position></zmn:GM_Point><zmn:GM_Point id="P000000901"><zmn:GM_Point.position><zmn:DirectPosition><zmn:X>-3808.187</zmn:X><zmn:Y>-3002.071</zmn:Y></zmn:DirectPosition></zmn:GM_Point.position></zmn:GM_Point><zmn:GM_Point id="P000000902"><zmn:GM_Point.position><zmn:DirectPosition><zmn:X>-3807.332</zmn:X><zmn:Y>-3010.396</zmn:Y></zmn:DirectPosition></zmn:GM_Point.position></zmn:GM_Point><zmn:GM_Point id="P000000903"><zmn:GM_Point.position><zmn:DirectPosition><zmn:X>-3815.650</zmn:X><zmn:Y>-2982.329</zmn:Y></zmn:DirectPosition></zmn:GM_Point.position></zmn:GM_Point><zmn:GM_Point id="P000000904"><zmn:GM_Point.position><zmn:DirectPosition><zmn:X>-3816.492</zmn:X><zmn:Y>-2994.684</zmn:Y></zmn:DirectPosition></zmn:GM_Point.position></zmn:GM_Point><zmn:GM_Point id="P000000905"><zmn:GM_Point.position><zmn:DirectPosition><zmn:X>-3816.277</zmn:X><zmn:Y>-2994.994</zmn:Y></zmn:DirectPosition></zmn:GM_Point.position></zmn:GM_Point><zmn:GM_Point id="P000000906"><zmn:GM_Point.position><zmn:DirectPosition><zmn:X>-3815.675</zmn:X><zmn:Y>-2997.657</zmn:Y></zmn:DirectPosition></zmn:GM_Point.position></zmn:GM_Point><zmn:GM_Point id="P000000907"><zmn:GM_Point.position><zmn:DirectPosition><zmn:X>-3815.487</zmn:X><zmn:Y>-2998.118</zmn:Y></zmn:DirectPosition></zmn:GM_Point.position></zmn:GM_Point><zmn:GM_Point id="P000000908"><zmn:GM_Point.position><zmn:DirectPosition><zmn:X>-3814.557</zmn:X><zmn:Y>-3002.816</zmn:Y></zmn:DirectPosition></zmn:GM_Point.position></zmn:GM_Point><zmn:GM_Point id="P000000909"><zmn:GM_Point.position><zmn:DirectPosition><zmn:X>-3811.767</zmn:X><zmn:Y>-2972.850</zmn:Y></zmn:DirectPosition></zmn:GM_Point.position></zmn:GM_Point><zmn:GM_Point id="P000004935"><zmn:GM_Point.position><zmn:DirectPosition><zmn:X>-3583.961</zmn:X><zmn:Y>-3021.688</zmn:Y></zmn:DirectPosition></zmn:GM_Point.position></zmn:GM_Point><zmn:GM_Point id="P000005051"><zmn:GM_Point.position><zmn:DirectPosition><zmn:X>-3685.091</zmn:X><zmn:Y>-3190.022</zmn:Y></zmn:DirectPosition></zmn:GM_Point.position></zmn:GM_Point><zmn:GM_Point id="P000005052"><zmn:GM_Point.position><zmn:DirectPosition><zmn:X>-3692.812</zmn:X><zmn:Y>-3208.608</zmn:Y></zmn:DirectPosition></zmn:GM_Point.position></zmn:GM_Point><zmn:GM_Curve id="C000008305"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008305" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000546" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000545" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008306"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008306" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000545" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000502" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008307"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008307" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000502" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000501" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008308"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008308" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000501" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000577" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008309"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008309" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000577" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000468" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008310"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008310" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000468" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000467" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008311"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008311" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000467" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000598" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008312"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008312" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000598" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000546" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008313"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008313" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000765" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000773" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008314"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008314" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000773" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000772" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008315"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008315" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000772" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000774" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008316"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008316" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000774" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000775" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008317"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008317" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000775" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000766" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008318"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008318" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000766" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000765" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008319"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008319" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000593" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000592" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008320"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008320" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000592" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000591" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008321"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008321" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000591" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000386" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008322"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008322" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000386" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000385" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008323"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008323" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000385" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000384" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008324"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008324" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000384" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000740" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008325"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008325" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000740" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000595" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008326"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008326" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000595" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000594" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008327"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008327" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000594" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000593" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008328"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008328" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000643" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000644" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008329"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008329" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000644" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000645" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008330"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008330" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000645" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000596" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008331"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008331" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000596" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000637" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008332"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008332" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000637" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000638" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008333"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008333" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000638" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000639" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008334"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008334" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000639" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000640" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008335"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008335" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000640" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000641" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008336"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008336" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000641" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000642" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008337"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008337" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000642" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000643" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008338"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008338" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000753" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000754" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008339"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008339" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000754" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000755" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008340"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008340" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000755" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000756" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008341"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008341" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000756" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000646" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008342"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008342" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000646" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000642" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008343"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008343" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000642" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000641" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008344"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008344" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000641" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000699" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008345"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008345" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000699" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000698" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008346"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008346" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000698" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000751" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008347"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008347" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000751" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000750" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008348"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008348" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000750" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000749" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008349"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008349" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000749" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000752" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008350"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008350" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000752" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000753" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008351"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008351" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000779" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000780" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008352"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008352" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000780" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000754" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008353"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008353" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000754" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000753" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008354"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008354" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000753" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000771" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008355"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008355" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000771" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000770" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008356"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008356" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000770" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000776" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008357"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008357" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000776" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000777" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008358"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008358" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000777" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000778" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008359"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008359" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000778" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000779" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008360"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008360" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000799" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000778" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008361"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008361" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000778" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000777" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008362"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008362" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000777" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000800" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008363"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008363" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000800" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000799" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008364"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008364" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000793" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000794" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008365"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008365" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000794" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000795" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008366"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008366" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000795" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000796" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008367"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008367" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000796" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000797" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008368"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008368" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000797" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000798" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008369"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008369" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000798" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000799" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008370"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008370" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000799" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000800" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008371"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008371" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000800" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000801" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008372"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008372" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000801" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000769" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008373"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008373" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000769" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000768" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008374"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008374" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000768" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000791" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008375"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008375" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000791" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000790" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008376"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008376" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000790" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000789" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008377"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008377" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000789" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000787" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008378"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008378" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000787" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000792" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008379"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008379" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000792" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000793" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008380"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008380" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000860" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000728" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008381"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008381" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000728" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000718" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008382"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008382" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000718" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000717" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008383"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008383" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000717" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000716" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008384"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008384" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000716" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000715" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008385"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008385" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000715" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000714" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008386"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008386" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000714" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000866" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008387"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008387" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000866" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000867" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008388"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008388" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000867" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000868" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008389"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008389" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000868" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000869" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008390"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008390" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000869" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000870" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008391"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008391" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000870" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000871" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008392"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008392" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000871" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000872" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008393"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008393" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000872" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000873" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008394"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008394" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000873" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000874" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008395"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008395" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000874" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000875" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008396"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008396" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000875" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000876" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008397"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008397" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000876" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000877" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008398"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008398" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000877" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000878" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008399"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008399" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000878" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000879" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008400"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008400" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000879" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000880" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008401"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008401" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000880" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000881" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008402"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008402" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000881" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000854" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008403"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008403" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000854" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000853" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008404"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008404" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000853" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000852" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008405"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008405" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000852" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000865" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008406"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008406" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000865" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000864" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008407"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008407" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000864" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000863" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008408"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008408" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000863" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000862" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008409"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008409" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000862" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000861" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008410"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008410" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000861" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000860" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008411"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008411" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000830" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000671" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008412"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008412" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000671" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000663" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008413"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008413" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000663" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000662" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008414"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008414" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000662" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000661" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008415"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008415" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000661" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000660" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008416"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008416" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000660" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000826" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008417"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008417" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000826" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000825" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008418"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008418" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000825" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000824" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008419"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008419" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000824" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000827" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008420"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008420" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000827" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000828" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008421"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008421" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000828" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000829" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008422"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008422" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000829" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000830" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008423"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008423" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000824" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000825" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008424"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008424" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000825" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000826" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008425"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008425" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000826" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000660" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008426"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008426" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000660" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000659" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008427"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008427" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000659" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000823" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008428"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008428" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000823" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000819" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008429"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008429" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000819" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000818" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008430"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008430" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000818" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000817" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008431"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008431" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000817" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000797" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008432"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008432" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000797" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000796" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008433"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008433" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000796" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000795" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008434"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008434" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000795" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000794" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008435"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008435" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000794" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000824" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008436"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008436" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000819" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000820" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008437"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008437" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000820" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000656" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008438"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008438" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000656" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000655" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008439"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008439" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000655" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000812" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008440"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008440" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000812" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000811" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008441"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008441" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000811" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000821" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008442"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008442" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000821" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000810" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008443"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008443" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000810" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000822" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008444"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008444" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000822" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000807" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008445"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008445" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000807" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000806" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008446"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008446" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000806" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000778" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008447"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008447" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000778" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000799" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008448"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008448" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000799" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000798" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008449"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008449" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000798" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000797" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008450"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008450" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000797" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000817" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008451"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008451" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000817" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000818" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008452"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008452" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000818" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000819" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008453"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008453" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000656" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000820" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008454"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008454" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000820" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000819" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008455"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008455" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000819" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000823" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008456"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008456" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000823" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000659" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008457"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008457" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000659" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000658" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008458"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008458" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000658" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000657" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008459"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008459" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000657" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000656" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008460"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008460" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000808" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000809" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008461"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008461" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000809" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000810" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008462"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008462" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000810" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000811" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008463"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008463" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000811" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000812" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008464"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008464" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000812" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000655" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008465"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008465" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000655" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000654" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008466"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008466" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000654" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000813" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008467"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008467" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000813" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000814" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008468"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008468" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000814" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000805" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008469"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008469" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000805" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000804" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008470"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008470" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000804" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000815" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008471"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008471" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000815" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000803" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008472"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008472" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000803" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000816" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008473"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008473" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000816" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000783" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008474"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008474" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000783" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000781" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008475"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008475" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000781" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000755" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008476"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008476" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000755" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000754" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008477"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008477" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000754" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000780" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008478"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008478" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000780" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000779" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008479"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008479" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000779" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000778" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008480"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008480" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000778" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000806" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008481"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008481" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000806" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000807" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008482"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008482" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000807" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000808" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008483"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008483" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000652" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000802" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008484"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008484" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000802" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000805" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008485"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008485" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000805" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000814" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008486"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008486" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000814" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000813" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008487"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008487" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000813" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000654" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008488"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008488" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000654" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000653" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008489"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008489" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000653" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000652" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008490"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008490" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000802" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000652" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008491"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008491" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000652" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000651" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008492"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008492" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000651" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000763" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008493"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008493" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000763" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000762" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008494"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008494" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000762" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000761" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008495"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008495" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000761" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000760" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008496"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008496" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000760" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000782" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008497"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008497" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000782" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000781" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008498"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008498" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000781" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000783" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008499"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008499" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000783" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000784" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008500"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008500" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000784" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000785" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008501"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008501" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000785" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000802" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008502"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008502" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000648" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000649" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008503"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008503" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000649" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000650" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008504"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008504" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000650" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000597" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008505"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008505" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000597" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000645" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008506"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008506" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000645" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000644" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008507"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008507" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000644" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000643" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008508"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008508" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000643" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000642" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008509"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008509" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000642" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000646" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008510"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008510" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000646" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000647" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008511"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008511" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000647" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000648" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008512"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008512" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000384" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000736" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008513"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008513" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000736" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000737" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008514"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008514" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000737" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000738" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008515"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008515" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000738" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000739" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008516"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008516" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000739" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000740" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008517"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008517" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000740" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000384" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008518"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008518" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000862" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000831" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008519"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008519" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000831" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000731" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008520"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008520" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000731" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000730" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008521"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008521" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000730" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000729" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008522"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008522" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000729" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000728" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008523"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008523" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000728" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000860" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008524"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008524" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000860" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000861" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008525"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008525" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000861" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000862" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008526"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008526" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000755" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000781" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008527"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008527" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000781" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000782" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008528"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008528" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000782" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000760" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008529"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008529" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000760" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000756" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008530"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008530" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000756" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000755" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008531"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008531" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000698" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000697" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008532"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008532" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000697" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000745" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008533"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008533" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000745" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000744" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008534"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008534" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000744" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000748" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008535"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008535" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000748" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000749" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008536"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008536" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000749" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000750" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008537"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008537" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000750" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000751" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008538"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008538" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000751" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000698" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008539"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008539" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000748" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000744" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008540"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008540" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000744" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000743" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008541"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008541" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000743" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000742" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008542"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008542" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000742" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000757" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008543"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008543" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000757" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000758" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008544"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008544" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000758" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000759" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008545"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008545" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000759" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000748" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008546"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008546" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000748" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000759" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008547"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008547" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000759" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000753" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008548"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008548" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000753" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000752" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008549"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008549" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000752" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000749" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008550"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008550" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000749" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000748" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008551"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008551" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000771" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000753" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008552"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008552" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000753" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000759" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008553"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008553" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000759" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000758" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008554"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008554" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000758" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000771" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008555"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008555" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000769" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000770" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008556"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008556" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000770" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000771" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008557"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008557" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000771" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000758" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008558"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008558" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000758" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000757" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008559"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008559" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000757" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000742" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008560"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008560" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000742" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000741" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008561"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008561" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000741" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000739" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008562"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008562" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000739" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000738" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008563"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008563" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000738" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000737" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008564"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008564" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000737" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000736" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008565"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008565" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000736" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000735" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008566"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008566" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000735" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000765" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008567"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008567" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000765" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000766" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008568"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008568" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000766" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000767" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008569"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008569" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000767" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000768" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008570"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008570" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000768" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000769" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008571"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008571" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000772" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000732" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008572"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008572" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000732" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000731" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008573"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008573" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000731" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000831" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008574"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008574" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000831" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000832" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008575"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008575" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000832" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000833" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008576"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008576" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000833" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000774" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008577"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008577" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000774" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000772" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008578"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008578" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000843" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000842" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008579"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008579" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000842" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000841" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008580"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008580" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000841" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000840" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008581"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008581" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000840" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000839" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008582"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008582" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000839" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000838" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008583"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008583" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000838" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000837" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008584"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008584" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000837" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000836" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008585"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008585" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000836" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000835" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008586"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008586" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000835" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000834" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008587"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008587" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000834" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000833" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008588"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008588" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000833" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000832" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008589"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008589" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000832" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000849" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008590"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008590" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000849" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000850" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008591"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008591" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000850" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000851" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008592"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008592" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000851" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000793" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008593"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008593" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000793" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000792" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008594"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008594" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000792" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000787" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008595"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008595" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000787" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000786" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008596"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008596" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000786" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000848" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008597"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008597" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000848" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000847" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008598"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008598" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000847" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000846" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008599"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008599" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000846" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000845" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008600"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008600" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000845" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000844" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008601"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008601" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000844" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000843" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008602"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008602" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000766" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000775" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008603"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008603" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000775" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000786" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008604"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008604" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000786" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000787" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008605"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008605" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000787" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000788" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008606"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008606" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000788" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000767" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008607"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008607" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000767" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000766" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008608"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008608" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000765" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000735" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008609"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008609" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000735" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000734" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008610"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008610" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000734" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000733" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008611"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008611" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000733" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000732" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008612"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008612" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000732" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000772" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008613"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008613" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000772" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000773" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008614"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008614" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000773" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000765" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008615"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008615" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000838" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000839" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008616"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008616" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000839" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000840" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008617"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008617" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000840" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000841" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008618"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008618" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000841" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000842" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008619"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008619" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000842" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000843" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008620"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008620" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000843" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000844" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008621"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008621" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000844" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000845" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008622"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008622" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000845" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000846" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008623"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008623" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000846" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000847" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008624"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008624" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000847" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000848" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008625"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008625" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000848" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000786" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008626"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008626" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000786" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000775" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008627"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008627" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000775" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000774" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008628"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008628" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000774" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000833" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008629"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008629" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000833" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000834" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008630"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008630" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000834" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000835" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008631"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008631" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000835" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000836" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008632"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008632" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000836" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000837" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008633"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008633" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000837" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000838" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008634"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008634" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000769" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000801" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008635"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008635" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000801" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000800" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008636"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008636" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000800" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000777" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008637"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008637" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000777" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000776" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008638"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008638" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000776" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000770" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008639"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008639" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000770" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000769" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008640"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008640" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000768" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000767" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008641"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008641" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000767" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000788" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008642"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008642" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000788" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000787" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008643"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008643" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000787" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000789" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008644"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008644" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000789" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000790" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008645"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008645" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000790" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000791" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008646"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008646" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000791" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000768" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008647"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008647" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000785" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000784" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008648"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008648" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000784" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000803" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008649"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008649" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000803" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000804" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008650"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008650" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000804" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000805" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008651"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008651" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000805" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000802" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008652"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008652" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000802" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000785" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008653"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008653" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000853" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000854" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008654"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008654" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000854" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000855" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008655"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008655" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000855" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000856" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008656"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008656" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000856" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000857" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008657"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008657" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000857" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000858" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008658"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008658" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000858" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000859" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008659"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008659" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000859" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000674" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008660"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008660" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000674" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000673" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008661"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008661" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000673" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000672" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008662"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008662" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000672" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000671" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008663"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008663" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000671" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000830" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008664"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008664" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000830" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000829" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008665"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008665" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000829" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000828" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008666"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008666" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000828" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000827" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008667"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008667" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000827" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000824" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008668"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008668" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000824" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000794" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008669"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008669" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000794" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000793" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008670"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008670" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000793" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000851" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008671"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008671" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000851" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000850" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008672"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008672" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000850" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000849" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008673"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008673" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000849" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000852" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008674"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008674" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000852" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000853" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008675"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008675" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000849" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000832" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008676"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008676" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000832" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000831" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008677"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008677" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000831" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000862" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008678"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008678" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000862" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000863" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008679"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008679" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000863" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000864" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008680"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008680" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000864" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000865" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008681"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008681" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000865" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000852" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008682"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008682" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000852" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000849" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008683"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008683" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000745" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000746" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008684"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008684" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000746" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000747" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008685"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008685" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000747" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000595" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008686"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008686" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000595" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000740" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008687"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008687" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000740" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000739" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008688"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008688" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000739" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000741" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008689"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008689" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000741" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000742" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008690"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008690" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000742" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000743" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008691"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008691" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000743" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000744" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008692"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008692" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000744" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000745" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008693"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008693" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000640" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000639" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008694"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008694" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000639" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000638" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008695"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008695" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000638" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000696" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008696"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008696" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000696" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000697" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008697"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008697" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000697" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000698" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008698"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008698" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000698" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000699" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008699"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008699" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000699" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000641" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008700"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008700" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000641" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000640" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008701"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008701" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000810" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000821" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008702"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008702" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000821" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000811" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008703"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008703" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000811" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000810" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008704"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008704" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000822" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000810" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008705"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008705" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000810" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000809" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008706"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008706" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000809" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000808" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008707"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008707" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000808" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000807" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008708"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008708" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000807" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000822" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008709"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008709" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000816" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000803" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008710"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008710" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000803" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000784" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008711"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008711" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000784" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000783" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008712"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008712" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000783" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000816" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008713"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008713" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000803" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000815" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008714"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008714" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000815" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000804" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008715"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008715" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000804" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000803" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008716"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008716" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000876" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000875" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008717"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008717" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000875" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000874" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008718"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008718" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000874" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000896" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008719"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008719" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000896" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000897" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008720"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008720" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000897" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000898" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008721"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008721" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000898" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000899" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008722"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008722" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000899" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000883" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008723"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008723" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000883" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000882" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008724"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008724" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000882" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000854" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008725"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008725" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000854" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000881" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008726"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008726" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000881" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000880" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008727"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008727" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000880" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000879" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008728"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008728" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000879" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000878" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008729"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008729" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000878" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000877" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008730"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008730" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000877" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000876" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008731"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008731" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000901" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000902" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008732"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008732" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000902" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000884" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008733"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008733" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000884" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000883" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008734"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008734" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000883" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000899" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008735"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008735" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000899" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000898" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008736"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008736" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000898" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000897" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008737"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008737" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000897" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000896" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008738"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008738" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000896" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000900" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008739"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008739" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000900" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000901" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008740"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008740" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000905" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000906" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008741"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008741" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000906" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000907" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008742"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008742" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000907" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000908" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008743"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008743" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000908" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000886" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008744"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008744" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000886" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000885" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008745"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008745" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000885" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000884" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008746"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008746" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000884" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000902" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008747"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008747" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000902" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000901" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008748"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008748" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000901" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000900" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008749"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008749" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000900" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000903" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008750"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008750" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000903" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000904" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008751"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008751" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000904" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000905" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008752"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008752" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000887" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000886" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008753"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008753" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000886" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000908" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008754"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008754" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000908" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000907" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008755"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008755" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000907" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000906" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008756"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008756" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000906" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000905" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008757"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008757" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000905" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000904" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008758"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008758" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000904" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000887" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008759"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008759" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000869" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000868" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008760"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008760" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000868" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000867" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008761"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008761" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000867" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000866" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008762"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008762" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000866" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000894" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008763"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008763" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000894" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000895" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008764"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008764" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000895" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000871" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008765"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008765" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000871" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000870" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008766"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008766" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000870" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000869" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008767"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008767" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000871" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000895" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008768"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008768" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000895" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000894" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008769"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008769" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000894" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000866" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008770"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008770" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000866" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000714" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008771"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008771" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000714" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000909" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008772"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008772" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000909" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000872" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008773"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008773" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000872" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000871" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008774"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008774" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000900" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000896" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008775"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008775" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000896" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000874" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008776"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008776" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000874" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000873" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008777"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008777" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000873" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000872" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008778"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008778" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000872" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000909" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008779"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008779" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000909" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000714" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008780"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008780" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000714" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000713" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008781"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008781" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000713" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000903" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008782"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008782" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000903" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000900" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008783"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008783" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000882" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000856" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008784"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008784" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000856" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000855" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008785"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008785" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000855" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000854" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008786"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008786" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000854" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000882" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008787"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008787" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000004935" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000637" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008788"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008788" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000637" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000596" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008789"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008789" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000596" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000645" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008790"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008790" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000645" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000597" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008791"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008791" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000597" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000650" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008792"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008792" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000650" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000522" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008793"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008793" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000522" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000546" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008794"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008794" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000546" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000598" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008795"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008795" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000598" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000467" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008796"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008796" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000467" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000466" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008797"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008797" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000466" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000465" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008798"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008798" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000465" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000576" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008799"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008799" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000576" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000580" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008800"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008800" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000580" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000581" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008801"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008801" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000581" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000582" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008802"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008802" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000582" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000583" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008803"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008803" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000583" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000584" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008804"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008804" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000584" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000585" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008805"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008805" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000585" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000586" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008806"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008806" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000586" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000587" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008807"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008807" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000587" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000588" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008808"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008808" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000588" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000589" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008809"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008809" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000589" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000590" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008810"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008810" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000590" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000388" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008811"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008811" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000388" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000004935" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008812"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008812" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000387" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000386" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008813"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008813" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000386" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000591" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008814"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008814" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000591" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000592" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008815"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008815" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000592" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000593" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008816"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008816" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000593" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000594" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008817"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008817" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000594" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000595" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008818"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008818" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000595" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000747" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008819"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008819" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000747" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000746" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008820"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008820" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000746" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000745" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008821"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008821" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000745" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000697" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008822"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008822" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000697" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000696" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008823"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008823" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000696" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000638" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008824"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008824" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000638" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000637" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008825"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008825" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000637" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000004935" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000008826"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000008826" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000004935" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000387" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000011927"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000011927" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000764" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000005051" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000011928"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000011928" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000005051" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000005052" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000011929"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000011929" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000005052" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000649" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000011930"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000011930" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000649" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000648" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000011931"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000011931" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000648" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000764" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000011956"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000011956" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000764" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000648" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000011957"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000011957" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000648" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000647" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000011958"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000011958" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000647" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000646" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000011959"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000011959" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000646" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000756" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000011960"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000011960" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000756" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000760" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000011961"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000011961" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000760" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000761" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000011962"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000011962" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000761" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000762" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000011963"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000011963" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000762" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000763" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000011964"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000011964" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000763" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000005051" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000011965"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000011965" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000005051" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000764" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000011975"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000011975" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000005051" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000763" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000011976"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000011976" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000763" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000651" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000011977"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000011977" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000000651" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000005052" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Curve id="C000011978"><zmn:GM_OrientablePrimitive.orientation>+</zmn:GM_OrientablePrimitive.orientation><zmn:GM_OrientablePrimitive.primitive idref="C000011978" /><zmn:GM_Curve.segment><zmn:GM_LineString><zmn:GM_LineString.controlPoint><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000005052" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column><zmn:GM_PointArray.column><zmn:GM_Position.indirect><zmn:GM_PointRef.point idref="P000005051" /></zmn:GM_Position.indirect></zmn:GM_PointArray.column></zmn:GM_LineString.controlPoint></zmn:GM_LineString></zmn:GM_Curve.segment></zmn:GM_Curve><zmn:GM_Surface id="F000001187"><zmn:GM_Surface.patch><zmn:GM_Polygon><zmn:GM_Polygon.boundary><zmn:GM_SurfaceBoundary><zmn:GM_SurfaceBoundary.exterior><zmn:GM_Ring><zmn:GM_CompositeCurve.generator idref="C000008305" /><zmn:GM_CompositeCurve.generator idref="C000008306" /><zmn:GM_CompositeCurve.generator idref="C000008307" /><zmn:GM_CompositeCurve.generator idref="C000008308" /><zmn:GM_CompositeCurve.generator idref="C000008309" /><zmn:GM_CompositeCurve.generator idref="C000008310" /><zmn:GM_CompositeCurve.generator idref="C000008311" /><zmn:GM_CompositeCurve.generator idref="C000008312" /></zmn:GM_Ring></zmn:GM_SurfaceBoundary.exterior></zmn:GM_SurfaceBoundary></zmn:GM_Polygon.boundary></zmn:GM_Polygon></zmn:GM_Surface.patch></zmn:GM_Surface><zmn:GM_Surface id="F000001188"><zmn:GM_Surface.patch><zmn:GM_Polygon><zmn:GM_Polygon.boundary><zmn:GM_SurfaceBoundary><zmn:GM_SurfaceBoundary.exterior><zmn:GM_Ring><zmn:GM_CompositeCurve.generator idref="C000008313" /><zmn:GM_CompositeCurve.generator idref="C000008314" /><zmn:GM_CompositeCurve.generator idref="C000008315" /><zmn:GM_CompositeCurve.generator idref="C000008316" /><zmn:GM_CompositeCurve.generator idref="C000008317" /><zmn:GM_CompositeCurve.generator idref="C000008318" /></zmn:GM_Ring></zmn:GM_SurfaceBoundary.exterior></zmn:GM_SurfaceBoundary></zmn:GM_Polygon.boundary></zmn:GM_Polygon></zmn:GM_Surface.patch></zmn:GM_Surface><zmn:GM_Surface id="F000001189"><zmn:GM_Surface.patch><zmn:GM_Polygon><zmn:GM_Polygon.boundary><zmn:GM_SurfaceBoundary><zmn:GM_SurfaceBoundary.exterior><zmn:GM_Ring><zmn:GM_CompositeCurve.generator idref="C000008319" /><zmn:GM_CompositeCurve.generator idref="C000008320" /><zmn:GM_CompositeCurve.generator idref="C000008321" /><zmn:GM_CompositeCurve.generator idref="C000008322" /><zmn:GM_CompositeCurve.generator idref="C000008323" /><zmn:GM_CompositeCurve.generator idref="C000008324" /><zmn:GM_CompositeCurve.generator idref="C000008325" /><zmn:GM_CompositeCurve.generator idref="C000008326" /><zmn:GM_CompositeCurve.generator idref="C000008327" /></zmn:GM_Ring></zmn:GM_SurfaceBoundary.exterior></zmn:GM_SurfaceBoundary></zmn:GM_Polygon.boundary></zmn:GM_Polygon></zmn:GM_Surface.patch></zmn:GM_Surface><zmn:GM_Surface id="F000001190"><zmn:GM_Surface.patch><zmn:GM_Polygon><zmn:GM_Polygon.boundary><zmn:GM_SurfaceBoundary><zmn:GM_SurfaceBoundary.exterior><zmn:GM_Ring><zmn:GM_CompositeCurve.generator idref="C000008328" /><zmn:GM_CompositeCurve.generator idref="C000008329" /><zmn:GM_CompositeCurve.generator idref="C000008330" /><zmn:GM_CompositeCurve.generator idref="C000008331" /><zmn:GM_CompositeCurve.generator idref="C000008332" /><zmn:GM_CompositeCurve.generator idref="C000008333" /><zmn:GM_CompositeCurve.generator idref="C000008334" /><zmn:GM_CompositeCurve.generator idref="C000008335" /><zmn:GM_CompositeCurve.generator idref="C000008336" /><zmn:GM_CompositeCurve.generator idref="C000008337" /></zmn:GM_Ring></zmn:GM_SurfaceBoundary.exterior></zmn:GM_SurfaceBoundary></zmn:GM_Polygon.boundary></zmn:GM_Polygon></zmn:GM_Surface.patch></zmn:GM_Surface><zmn:GM_Surface id="F000001191"><zmn:GM_Surface.patch><zmn:GM_Polygon><zmn:GM_Polygon.boundary><zmn:GM_SurfaceBoundary><zmn:GM_SurfaceBoundary.exterior><zmn:GM_Ring><zmn:GM_CompositeCurve.generator idref="C000008338" /><zmn:GM_CompositeCurve.generator idref="C000008339" /><zmn:GM_CompositeCurve.generator idref="C000008340" /><zmn:GM_CompositeCurve.generator idref="C000008341" /><zmn:GM_CompositeCurve.generator idref="C000008342" /><zmn:GM_CompositeCurve.generator idref="C000008343" /><zmn:GM_CompositeCurve.generator idref="C000008344" /><zmn:GM_CompositeCurve.generator idref="C000008345" /><zmn:GM_CompositeCurve.generator idref="C000008346" /><zmn:GM_CompositeCurve.generator idref="C000008347" /><zmn:GM_CompositeCurve.generator idref="C000008348" /><zmn:GM_CompositeCurve.generator idref="C000008349" /><zmn:GM_CompositeCurve.generator idref="C000008350" /></zmn:GM_Ring></zmn:GM_SurfaceBoundary.exterior></zmn:GM_SurfaceBoundary></zmn:GM_Polygon.boundary></zmn:GM_Polygon></zmn:GM_Surface.patch></zmn:GM_Surface><zmn:GM_Surface id="F000001192"><zmn:GM_Surface.patch><zmn:GM_Polygon><zmn:GM_Polygon.boundary><zmn:GM_SurfaceBoundary><zmn:GM_SurfaceBoundary.exterior><zmn:GM_Ring><zmn:GM_CompositeCurve.generator idref="C000008351" /><zmn:GM_CompositeCurve.generator idref="C000008352" /><zmn:GM_CompositeCurve.generator idref="C000008353" /><zmn:GM_CompositeCurve.generator idref="C000008354" /><zmn:GM_CompositeCurve.generator idref="C000008355" /><zmn:GM_CompositeCurve.generator idref="C000008356" /><zmn:GM_CompositeCurve.generator idref="C000008357" /><zmn:GM_CompositeCurve.generator idref="C000008358" /><zmn:GM_CompositeCurve.generator idref="C000008359" /></zmn:GM_Ring></zmn:GM_SurfaceBoundary.exterior></zmn:GM_SurfaceBoundary></zmn:GM_Polygon.boundary></zmn:GM_Polygon></zmn:GM_Surface.patch></zmn:GM_Surface><zmn:GM_Surface id="F000001193"><zmn:GM_Surface.patch><zmn:GM_Polygon><zmn:GM_Polygon.boundary><zmn:GM_SurfaceBoundary><zmn:GM_SurfaceBoundary.exterior><zmn:GM_Ring><zmn:GM_CompositeCurve.generator idref="C000008360" /><zmn:GM_CompositeCurve.generator idref="C000008361" /><zmn:GM_CompositeCurve.generator idref="C000008362" /><zmn:GM_CompositeCurve.generator idref="C000008363" /></zmn:GM_Ring></zmn:GM_SurfaceBoundary.exterior></zmn:GM_SurfaceBoundary></zmn:GM_Polygon.boundary></zmn:GM_Polygon></zmn:GM_Surface.patch></zmn:GM_Surface><zmn:GM_Surface id="F000001194"><zmn:GM_Surface.patch><zmn:GM_Polygon><zmn:GM_Polygon.boundary><zmn:GM_SurfaceBoundary><zmn:GM_SurfaceBoundary.exterior><zmn:GM_Ring><zmn:GM_CompositeCurve.generator idref="C000008364" /><zmn:GM_CompositeCurve.generator idref="C000008365" /><zmn:GM_CompositeCurve.generator idref="C000008366" /><zmn:GM_CompositeCurve.generator idref="C000008367" /><zmn:GM_CompositeCurve.generator idref="C000008368" /><zmn:GM_CompositeCurve.generator idref="C000008369" /><zmn:GM_CompositeCurve.generator idref="C000008370" /><zmn:GM_CompositeCurve.generator idref="C000008371" /><zmn:GM_CompositeCurve.generator idref="C000008372" /><zmn:GM_CompositeCurve.generator idref="C000008373" /><zmn:GM_CompositeCurve.generator idref="C000008374" /><zmn:GM_CompositeCurve.generator idref="C000008375" /><zmn:GM_CompositeCurve.generator idref="C000008376" /><zmn:GM_CompositeCurve.generator idref="C000008377" /><zmn:GM_CompositeCurve.generator idref="C000008378" /><zmn:GM_CompositeCurve.generator idref="C000008379" /></zmn:GM_Ring></zmn:GM_SurfaceBoundary.exterior></zmn:GM_SurfaceBoundary></zmn:GM_Polygon.boundary></zmn:GM_Polygon></zmn:GM_Surface.patch></zmn:GM_Surface><zmn:GM_Surface id="F000001195"><zmn:GM_Surface.patch><zmn:GM_Polygon><zmn:GM_Polygon.boundary><zmn:GM_SurfaceBoundary><zmn:GM_SurfaceBoundary.exterior><zmn:GM_Ring><zmn:GM_CompositeCurve.generator idref="C000008380" /><zmn:GM_CompositeCurve.generator idref="C000008381" /><zmn:GM_CompositeCurve.generator idref="C000008382" /><zmn:GM_CompositeCurve.generator idref="C000008383" /><zmn:GM_CompositeCurve.generator idref="C000008384" /><zmn:GM_CompositeCurve.generator idref="C000008385" /><zmn:GM_CompositeCurve.generator idref="C000008386" /><zmn:GM_CompositeCurve.generator idref="C000008387" /><zmn:GM_CompositeCurve.generator idref="C000008388" /><zmn:GM_CompositeCurve.generator idref="C000008389" /><zmn:GM_CompositeCurve.generator idref="C000008390" /><zmn:GM_CompositeCurve.generator idref="C000008391" /><zmn:GM_CompositeCurve.generator idref="C000008392" /><zmn:GM_CompositeCurve.generator idref="C000008393" /><zmn:GM_CompositeCurve.generator idref="C000008394" /><zmn:GM_CompositeCurve.generator idref="C000008395" /><zmn:GM_CompositeCurve.generator idref="C000008396" /><zmn:GM_CompositeCurve.generator idref="C000008397" /><zmn:GM_CompositeCurve.generator idref="C000008398" /><zmn:GM_CompositeCurve.generator idref="C000008399" /><zmn:GM_CompositeCurve.generator idref="C000008400" /><zmn:GM_CompositeCurve.generator idref="C000008401" /><zmn:GM_CompositeCurve.generator idref="C000008402" /><zmn:GM_CompositeCurve.generator idref="C000008403" /><zmn:GM_CompositeCurve.generator idref="C000008404" /><zmn:GM_CompositeCurve.generator idref="C000008405" /><zmn:GM_CompositeCurve.generator idref="C000008406" /><zmn:GM_CompositeCurve.generator idref="C000008407" /><zmn:GM_CompositeCurve.generator idref="C000008408" /><zmn:GM_CompositeCurve.generator idref="C000008409" /><zmn:GM_CompositeCurve.generator idref="C000008410" /></zmn:GM_Ring></zmn:GM_SurfaceBoundary.exterior></zmn:GM_SurfaceBoundary></zmn:GM_Polygon.boundary></zmn:GM_Polygon></zmn:GM_Surface.patch></zmn:GM_Surface><zmn:GM_Surface id="F000001196"><zmn:GM_Surface.patch><zmn:GM_Polygon><zmn:GM_Polygon.boundary><zmn:GM_SurfaceBoundary><zmn:GM_SurfaceBoundary.exterior><zmn:GM_Ring><zmn:GM_CompositeCurve.generator idref="C000008411" /><zmn:GM_CompositeCurve.generator idref="C000008412" /><zmn:GM_CompositeCurve.generator idref="C000008413" /><zmn:GM_CompositeCurve.generator idref="C000008414" /><zmn:GM_CompositeCurve.generator idref="C000008415" /><zmn:GM_CompositeCurve.generator idref="C000008416" /><zmn:GM_CompositeCurve.generator idref="C000008417" /><zmn:GM_CompositeCurve.generator idref="C000008418" /><zmn:GM_CompositeCurve.generator idref="C000008419" /><zmn:GM_CompositeCurve.generator idref="C000008420" /><zmn:GM_CompositeCurve.generator idref="C000008421" /><zmn:GM_CompositeCurve.generator idref="C000008422" /></zmn:GM_Ring></zmn:GM_SurfaceBoundary.exterior></zmn:GM_SurfaceBoundary></zmn:GM_Polygon.boundary></zmn:GM_Polygon></zmn:GM_Surface.patch></zmn:GM_Surface><zmn:GM_Surface id="F000001197"><zmn:GM_Surface.patch><zmn:GM_Polygon><zmn:GM_Polygon.boundary><zmn:GM_SurfaceBoundary><zmn:GM_SurfaceBoundary.exterior><zmn:GM_Ring><zmn:GM_CompositeCurve.generator idref="C000008423" /><zmn:GM_CompositeCurve.generator idref="C000008424" /><zmn:GM_CompositeCurve.generator idref="C000008425" /><zmn:GM_CompositeCurve.generator idref="C000008426" /><zmn:GM_CompositeCurve.generator idref="C000008427" /><zmn:GM_CompositeCurve.generator idref="C000008428" /><zmn:GM_CompositeCurve.generator idref="C000008429" /><zmn:GM_CompositeCurve.generator idref="C000008430" /><zmn:GM_CompositeCurve.generator idref="C000008431" /><zmn:GM_CompositeCurve.generator idref="C000008432" /><zmn:GM_CompositeCurve.generator idref="C000008433" /><zmn:GM_CompositeCurve.generator idref="C000008434" /><zmn:GM_CompositeCurve.generator idref="C000008435" /></zmn:GM_Ring></zmn:GM_SurfaceBoundary.exterior></zmn:GM_SurfaceBoundary></zmn:GM_Polygon.boundary></zmn:GM_Polygon></zmn:GM_Surface.patch></zmn:GM_Surface><zmn:GM_Surface id="F000001198"><zmn:GM_Surface.patch><zmn:GM_Polygon><zmn:GM_Polygon.boundary><zmn:GM_SurfaceBoundary><zmn:GM_SurfaceBoundary.exterior><zmn:GM_Ring><zmn:GM_CompositeCurve.generator idref="C000008436" /><zmn:GM_CompositeCurve.generator idref="C000008437" /><zmn:GM_CompositeCurve.generator idref="C000008438" /><zmn:GM_CompositeCurve.generator idref="C000008439" /><zmn:GM_CompositeCurve.generator idref="C000008440" /><zmn:GM_CompositeCurve.generator idref="C000008441" /><zmn:GM_CompositeCurve.generator idref="C000008442" /><zmn:GM_CompositeCurve.generator idref="C000008443" /><zmn:GM_CompositeCurve.generator idref="C000008444" /><zmn:GM_CompositeCurve.generator idref="C000008445" /><zmn:GM_CompositeCurve.generator idref="C000008446" /><zmn:GM_CompositeCurve.generator idref="C000008447" /><zmn:GM_CompositeCurve.generator idref="C000008448" /><zmn:GM_CompositeCurve.generator idref="C000008449" /><zmn:GM_CompositeCurve.generator idref="C000008450" /><zmn:GM_CompositeCurve.generator idref="C000008451" /><zmn:GM_CompositeCurve.generator idref="C000008452" /></zmn:GM_Ring></zmn:GM_SurfaceBoundary.exterior></zmn:GM_SurfaceBoundary></zmn:GM_Polygon.boundary></zmn:GM_Polygon></zmn:GM_Surface.patch></zmn:GM_Surface><zmn:GM_Surface id="F000001199"><zmn:GM_Surface.patch><zmn:GM_Polygon><zmn:GM_Polygon.boundary><zmn:GM_SurfaceBoundary><zmn:GM_SurfaceBoundary.exterior><zmn:GM_Ring><zmn:GM_CompositeCurve.generator idref="C000008453" /><zmn:GM_CompositeCurve.generator idref="C000008454" /><zmn:GM_CompositeCurve.generator idref="C000008455" /><zmn:GM_CompositeCurve.generator idref="C000008456" /><zmn:GM_CompositeCurve.generator idref="C000008457" /><zmn:GM_CompositeCurve.generator idref="C000008458" /><zmn:GM_CompositeCurve.generator idref="C000008459" /></zmn:GM_Ring></zmn:GM_SurfaceBoundary.exterior></zmn:GM_SurfaceBoundary></zmn:GM_Polygon.boundary></zmn:GM_Polygon></zmn:GM_Surface.patch></zmn:GM_Surface><zmn:GM_Surface id="F000001200"><zmn:GM_Surface.patch><zmn:GM_Polygon><zmn:GM_Polygon.boundary><zmn:GM_SurfaceBoundary><zmn:GM_SurfaceBoundary.exterior><zmn:GM_Ring><zmn:GM_CompositeCurve.generator idref="C000008460" /><zmn:GM_CompositeCurve.generator idref="C000008461" /><zmn:GM_CompositeCurve.generator idref="C000008462" /><zmn:GM_CompositeCurve.generator idref="C000008463" /><zmn:GM_CompositeCurve.generator idref="C000008464" /><zmn:GM_CompositeCurve.generator idref="C000008465" /><zmn:GM_CompositeCurve.generator idref="C000008466" /><zmn:GM_CompositeCurve.generator idref="C000008467" /><zmn:GM_CompositeCurve.generator idref="C000008468" /><zmn:GM_CompositeCurve.generator idref="C000008469" /><zmn:GM_CompositeCurve.generator idref="C000008470" /><zmn:GM_CompositeCurve.generator idref="C000008471" /><zmn:GM_CompositeCurve.generator idref="C000008472" /><zmn:GM_CompositeCurve.generator idref="C000008473" /><zmn:GM_CompositeCurve.generator idref="C000008474" /><zmn:GM_CompositeCurve.generator idref="C000008475" /><zmn:GM_CompositeCurve.generator idref="C000008476" /><zmn:GM_CompositeCurve.generator idref="C000008477" /><zmn:GM_CompositeCurve.generator idref="C000008478" /><zmn:GM_CompositeCurve.generator idref="C000008479" /><zmn:GM_CompositeCurve.generator idref="C000008480" /><zmn:GM_CompositeCurve.generator idref="C000008481" /><zmn:GM_CompositeCurve.generator idref="C000008482" /></zmn:GM_Ring></zmn:GM_SurfaceBoundary.exterior></zmn:GM_SurfaceBoundary></zmn:GM_Polygon.boundary></zmn:GM_Polygon></zmn:GM_Surface.patch></zmn:GM_Surface><zmn:GM_Surface id="F000001201"><zmn:GM_Surface.patch><zmn:GM_Polygon><zmn:GM_Polygon.boundary><zmn:GM_SurfaceBoundary><zmn:GM_SurfaceBoundary.exterior><zmn:GM_Ring><zmn:GM_CompositeCurve.generator idref="C000008483" /><zmn:GM_CompositeCurve.generator idref="C000008484" /><zmn:GM_CompositeCurve.generator idref="C000008485" /><zmn:GM_CompositeCurve.generator idref="C000008486" /><zmn:GM_CompositeCurve.generator idref="C000008487" /><zmn:GM_CompositeCurve.generator idref="C000008488" /><zmn:GM_CompositeCurve.generator idref="C000008489" /></zmn:GM_Ring></zmn:GM_SurfaceBoundary.exterior></zmn:GM_SurfaceBoundary></zmn:GM_Polygon.boundary></zmn:GM_Polygon></zmn:GM_Surface.patch></zmn:GM_Surface><zmn:GM_Surface id="F000001202"><zmn:GM_Surface.patch><zmn:GM_Polygon><zmn:GM_Polygon.boundary><zmn:GM_SurfaceBoundary><zmn:GM_SurfaceBoundary.exterior><zmn:GM_Ring><zmn:GM_CompositeCurve.generator idref="C000008490" /><zmn:GM_CompositeCurve.generator idref="C000008491" /><zmn:GM_CompositeCurve.generator idref="C000008492" /><zmn:GM_CompositeCurve.generator idref="C000008493" /><zmn:GM_CompositeCurve.generator idref="C000008494" /><zmn:GM_CompositeCurve.generator idref="C000008495" /><zmn:GM_CompositeCurve.generator idref="C000008496" /><zmn:GM_CompositeCurve.generator idref="C000008497" /><zmn:GM_CompositeCurve.generator idref="C000008498" /><zmn:GM_CompositeCurve.generator idref="C000008499" /><zmn:GM_CompositeCurve.generator idref="C000008500" /><zmn:GM_CompositeCurve.generator idref="C000008501" /></zmn:GM_Ring></zmn:GM_SurfaceBoundary.exterior></zmn:GM_SurfaceBoundary></zmn:GM_Polygon.boundary></zmn:GM_Polygon></zmn:GM_Surface.patch></zmn:GM_Surface><zmn:GM_Surface id="F000001203"><zmn:GM_Surface.patch><zmn:GM_Polygon><zmn:GM_Polygon.boundary><zmn:GM_SurfaceBoundary><zmn:GM_SurfaceBoundary.exterior><zmn:GM_Ring><zmn:GM_CompositeCurve.generator idref="C000008502" /><zmn:GM_CompositeCurve.generator idref="C000008503" /><zmn:GM_CompositeCurve.generator idref="C000008504" /><zmn:GM_CompositeCurve.generator idref="C000008505" /><zmn:GM_CompositeCurve.generator idref="C000008506" /><zmn:GM_CompositeCurve.generator idref="C000008507" /><zmn:GM_CompositeCurve.generator idref="C000008508" /><zmn:GM_CompositeCurve.generator idref="C000008509" /><zmn:GM_CompositeCurve.generator idref="C000008510" /><zmn:GM_CompositeCurve.generator idref="C000008511" /></zmn:GM_Ring></zmn:GM_SurfaceBoundary.exterior></zmn:GM_SurfaceBoundary></zmn:GM_Polygon.boundary></zmn:GM_Polygon></zmn:GM_Surface.patch></zmn:GM_Surface><zmn:GM_Surface id="F000001204"><zmn:GM_Surface.patch><zmn:GM_Polygon><zmn:GM_Polygon.boundary><zmn:GM_SurfaceBoundary><zmn:GM_SurfaceBoundary.exterior><zmn:GM_Ring><zmn:GM_CompositeCurve.generator idref="C000008512" /><zmn:GM_CompositeCurve.generator idref="C000008513" /><zmn:GM_CompositeCurve.generator idref="C000008514" /><zmn:GM_CompositeCurve.generator idref="C000008515" /><zmn:GM_CompositeCurve.generator idref="C000008516" /><zmn:GM_CompositeCurve.generator idref="C000008517" /></zmn:GM_Ring></zmn:GM_SurfaceBoundary.exterior></zmn:GM_SurfaceBoundary></zmn:GM_Polygon.boundary></zmn:GM_Polygon></zmn:GM_Surface.patch></zmn:GM_Surface><zmn:GM_Surface id="F000001205"><zmn:GM_Surface.patch><zmn:GM_Polygon><zmn:GM_Polygon.boundary><zmn:GM_SurfaceBoundary><zmn:GM_SurfaceBoundary.exterior><zmn:GM_Ring><zmn:GM_CompositeCurve.generator idref="C000008518" /><zmn:GM_CompositeCurve.generator idref="C000008519" /><zmn:GM_CompositeCurve.generator idref="C000008520" /><zmn:GM_CompositeCurve.generator idref="C000008521" /><zmn:GM_CompositeCurve.generator idref="C000008522" /><zmn:GM_CompositeCurve.generator idref="C000008523" /><zmn:GM_CompositeCurve.generator idref="C000008524" /><zmn:GM_CompositeCurve.generator idref="C000008525" /></zmn:GM_Ring></zmn:GM_SurfaceBoundary.exterior></zmn:GM_SurfaceBoundary></zmn:GM_Polygon.boundary></zmn:GM_Polygon></zmn:GM_Surface.patch></zmn:GM_Surface><zmn:GM_Surface id="F000001206"><zmn:GM_Surface.patch><zmn:GM_Polygon><zmn:GM_Polygon.boundary><zmn:GM_SurfaceBoundary><zmn:GM_SurfaceBoundary.exterior><zmn:GM_Ring><zmn:GM_CompositeCurve.generator idref="C000008526" /><zmn:GM_CompositeCurve.generator idref="C000008527" /><zmn:GM_CompositeCurve.generator idref="C000008528" /><zmn:GM_CompositeCurve.generator idref="C000008529" /><zmn:GM_CompositeCurve.generator idref="C000008530" /></zmn:GM_Ring></zmn:GM_SurfaceBoundary.exterior></zmn:GM_SurfaceBoundary></zmn:GM_Polygon.boundary></zmn:GM_Polygon></zmn:GM_Surface.patch></zmn:GM_Surface><zmn:GM_Surface id="F000001207"><zmn:GM_Surface.patch><zmn:GM_Polygon><zmn:GM_Polygon.boundary><zmn:GM_SurfaceBoundary><zmn:GM_SurfaceBoundary.exterior><zmn:GM_Ring><zmn:GM_CompositeCurve.generator idref="C000008531" /><zmn:GM_CompositeCurve.generator idref="C000008532" /><zmn:GM_CompositeCurve.generator idref="C000008533" /><zmn:GM_CompositeCurve.generator idref="C000008534" /><zmn:GM_CompositeCurve.generator idref="C000008535" /><zmn:GM_CompositeCurve.generator idref="C000008536" /><zmn:GM_CompositeCurve.generator idref="C000008537" /><zmn:GM_CompositeCurve.generator idref="C000008538" /></zmn:GM_Ring></zmn:GM_SurfaceBoundary.exterior></zmn:GM_SurfaceBoundary></zmn:GM_Polygon.boundary></zmn:GM_Polygon></zmn:GM_Surface.patch></zmn:GM_Surface><zmn:GM_Surface id="F000001208"><zmn:GM_Surface.patch><zmn:GM_Polygon><zmn:GM_Polygon.boundary><zmn:GM_SurfaceBoundary><zmn:GM_SurfaceBoundary.exterior><zmn:GM_Ring><zmn:GM_CompositeCurve.generator idref="C000008539" /><zmn:GM_CompositeCurve.generator idref="C000008540" /><zmn:GM_CompositeCurve.generator idref="C000008541" /><zmn:GM_CompositeCurve.generator idref="C000008542" /><zmn:GM_CompositeCurve.generator idref="C000008543" /><zmn:GM_CompositeCurve.generator idref="C000008544" /><zmn:GM_CompositeCurve.generator idref="C000008545" /></zmn:GM_Ring></zmn:GM_SurfaceBoundary.exterior></zmn:GM_SurfaceBoundary></zmn:GM_Polygon.boundary></zmn:GM_Polygon></zmn:GM_Surface.patch></zmn:GM_Surface><zmn:GM_Surface id="F000001209"><zmn:GM_Surface.patch><zmn:GM_Polygon><zmn:GM_Polygon.boundary><zmn:GM_SurfaceBoundary><zmn:GM_SurfaceBoundary.exterior><zmn:GM_Ring><zmn:GM_CompositeCurve.generator idref="C000008546" /><zmn:GM_CompositeCurve.generator idref="C000008547" /><zmn:GM_CompositeCurve.generator idref="C000008548" /><zmn:GM_CompositeCurve.generator idref="C000008549" /><zmn:GM_CompositeCurve.generator idref="C000008550" /></zmn:GM_Ring></zmn:GM_SurfaceBoundary.exterior></zmn:GM_SurfaceBoundary></zmn:GM_Polygon.boundary></zmn:GM_Polygon></zmn:GM_Surface.patch></zmn:GM_Surface><zmn:GM_Surface id="F000001210"><zmn:GM_Surface.patch><zmn:GM_Polygon><zmn:GM_Polygon.boundary><zmn:GM_SurfaceBoundary><zmn:GM_SurfaceBoundary.exterior><zmn:GM_Ring><zmn:GM_CompositeCurve.generator idref="C000008551" /><zmn:GM_CompositeCurve.generator idref="C000008552" /><zmn:GM_CompositeCurve.generator idref="C000008553" /><zmn:GM_CompositeCurve.generator idref="C000008554" /></zmn:GM_Ring></zmn:GM_SurfaceBoundary.exterior></zmn:GM_SurfaceBoundary></zmn:GM_Polygon.boundary></zmn:GM_Polygon></zmn:GM_Surface.patch></zmn:GM_Surface><zmn:GM_Surface id="F000001211"><zmn:GM_Surface.patch><zmn:GM_Polygon><zmn:GM_Polygon.boundary><zmn:GM_SurfaceBoundary><zmn:GM_SurfaceBoundary.exterior><zmn:GM_Ring><zmn:GM_CompositeCurve.generator idref="C000008555" /><zmn:GM_CompositeCurve.generator idref="C000008556" /><zmn:GM_CompositeCurve.generator idref="C000008557" /><zmn:GM_CompositeCurve.generator idref="C000008558" /><zmn:GM_CompositeCurve.generator idref="C000008559" /><zmn:GM_CompositeCurve.generator idref="C000008560" /><zmn:GM_CompositeCurve.generator idref="C000008561" /><zmn:GM_CompositeCurve.generator idref="C000008562" /><zmn:GM_CompositeCurve.generator idref="C000008563" /><zmn:GM_CompositeCurve.generator idref="C000008564" /><zmn:GM_CompositeCurve.generator idref="C000008565" /><zmn:GM_CompositeCurve.generator idref="C000008566" /><zmn:GM_CompositeCurve.generator idref="C000008567" /><zmn:GM_CompositeCurve.generator idref="C000008568" /><zmn:GM_CompositeCurve.generator idref="C000008569" /><zmn:GM_CompositeCurve.generator idref="C000008570" /></zmn:GM_Ring></zmn:GM_SurfaceBoundary.exterior></zmn:GM_SurfaceBoundary></zmn:GM_Polygon.boundary></zmn:GM_Polygon></zmn:GM_Surface.patch></zmn:GM_Surface><zmn:GM_Surface id="F000001212"><zmn:GM_Surface.patch><zmn:GM_Polygon><zmn:GM_Polygon.boundary><zmn:GM_SurfaceBoundary><zmn:GM_SurfaceBoundary.exterior><zmn:GM_Ring><zmn:GM_CompositeCurve.generator idref="C000008571" /><zmn:GM_CompositeCurve.generator idref="C000008572" /><zmn:GM_CompositeCurve.generator idref="C000008573" /><zmn:GM_CompositeCurve.generator idref="C000008574" /><zmn:GM_CompositeCurve.generator idref="C000008575" /><zmn:GM_CompositeCurve.generator idref="C000008576" /><zmn:GM_CompositeCurve.generator idref="C000008577" /></zmn:GM_Ring></zmn:GM_SurfaceBoundary.exterior></zmn:GM_SurfaceBoundary></zmn:GM_Polygon.boundary></zmn:GM_Polygon></zmn:GM_Surface.patch></zmn:GM_Surface><zmn:GM_Surface id="F000001213"><zmn:GM_Surface.patch><zmn:GM_Polygon><zmn:GM_Polygon.boundary><zmn:GM_SurfaceBoundary><zmn:GM_SurfaceBoundary.exterior><zmn:GM_Ring><zmn:GM_CompositeCurve.generator idref="C000008578" /><zmn:GM_CompositeCurve.generator idref="C000008579" /><zmn:GM_CompositeCurve.generator idref="C000008580" /><zmn:GM_CompositeCurve.generator idref="C000008581" /><zmn:GM_CompositeCurve.generator idref="C000008582" /><zmn:GM_CompositeCurve.generator idref="C000008583" /><zmn:GM_CompositeCurve.generator idref="C000008584" /><zmn:GM_CompositeCurve.generator idref="C000008585" /><zmn:GM_CompositeCurve.generator idref="C000008586" /><zmn:GM_CompositeCurve.generator idref="C000008587" /><zmn:GM_CompositeCurve.generator idref="C000008588" /><zmn:GM_CompositeCurve.generator idref="C000008589" /><zmn:GM_CompositeCurve.generator idref="C000008590" /><zmn:GM_CompositeCurve.generator idref="C000008591" /><zmn:GM_CompositeCurve.generator idref="C000008592" /><zmn:GM_CompositeCurve.generator idref="C000008593" /><zmn:GM_CompositeCurve.generator idref="C000008594" /><zmn:GM_CompositeCurve.generator idref="C000008595" /><zmn:GM_CompositeCurve.generator idref="C000008596" /><zmn:GM_CompositeCurve.generator idref="C000008597" /><zmn:GM_CompositeCurve.generator idref="C000008598" /><zmn:GM_CompositeCurve.generator idref="C000008599" /><zmn:GM_CompositeCurve.generator idref="C000008600" /><zmn:GM_CompositeCurve.generator idref="C000008601" /></zmn:GM_Ring></zmn:GM_SurfaceBoundary.exterior></zmn:GM_SurfaceBoundary></zmn:GM_Polygon.boundary></zmn:GM_Polygon></zmn:GM_Surface.patch></zmn:GM_Surface><zmn:GM_Surface id="F000001214"><zmn:GM_Surface.patch><zmn:GM_Polygon><zmn:GM_Polygon.boundary><zmn:GM_SurfaceBoundary><zmn:GM_SurfaceBoundary.exterior><zmn:GM_Ring><zmn:GM_CompositeCurve.generator idref="C000008602" /><zmn:GM_CompositeCurve.generator idref="C000008603" /><zmn:GM_CompositeCurve.generator idref="C000008604" /><zmn:GM_CompositeCurve.generator idref="C000008605" /><zmn:GM_CompositeCurve.generator idref="C000008606" /><zmn:GM_CompositeCurve.generator idref="C000008607" /></zmn:GM_Ring></zmn:GM_SurfaceBoundary.exterior></zmn:GM_SurfaceBoundary></zmn:GM_Polygon.boundary></zmn:GM_Polygon></zmn:GM_Surface.patch></zmn:GM_Surface><zmn:GM_Surface id="F000001215"><zmn:GM_Surface.patch><zmn:GM_Polygon><zmn:GM_Polygon.boundary><zmn:GM_SurfaceBoundary><zmn:GM_SurfaceBoundary.exterior><zmn:GM_Ring><zmn:GM_CompositeCurve.generator idref="C000008608" /><zmn:GM_CompositeCurve.generator idref="C000008609" /><zmn:GM_CompositeCurve.generator idref="C000008610" /><zmn:GM_CompositeCurve.generator idref="C000008611" /><zmn:GM_CompositeCurve.generator idref="C000008612" /><zmn:GM_CompositeCurve.generator idref="C000008613" /><zmn:GM_CompositeCurve.generator idref="C000008614" /></zmn:GM_Ring></zmn:GM_SurfaceBoundary.exterior></zmn:GM_SurfaceBoundary></zmn:GM_Polygon.boundary></zmn:GM_Polygon></zmn:GM_Surface.patch></zmn:GM_Surface><zmn:GM_Surface id="F000001216"><zmn:GM_Surface.patch><zmn:GM_Polygon><zmn:GM_Polygon.boundary><zmn:GM_SurfaceBoundary><zmn:GM_SurfaceBoundary.exterior><zmn:GM_Ring><zmn:GM_CompositeCurve.generator idref="C000008615" /><zmn:GM_CompositeCurve.generator idref="C000008616" /><zmn:GM_CompositeCurve.generator idref="C000008617" /><zmn:GM_CompositeCurve.generator idref="C000008618" /><zmn:GM_CompositeCurve.generator idref="C000008619" /><zmn:GM_CompositeCurve.generator idref="C000008620" /><zmn:GM_CompositeCurve.generator idref="C000008621" /><zmn:GM_CompositeCurve.generator idref="C000008622" /><zmn:GM_CompositeCurve.generator idref="C000008623" /><zmn:GM_CompositeCurve.generator idref="C000008624" /><zmn:GM_CompositeCurve.generator idref="C000008625" /><zmn:GM_CompositeCurve.generator idref="C000008626" /><zmn:GM_CompositeCurve.generator idref="C000008627" /><zmn:GM_CompositeCurve.generator idref="C000008628" /><zmn:GM_CompositeCurve.generator idref="C000008629" /><zmn:GM_CompositeCurve.generator idref="C000008630" /><zmn:GM_CompositeCurve.generator idref="C000008631" /><zmn:GM_CompositeCurve.generator idref="C000008632" /><zmn:GM_CompositeCurve.generator idref="C000008633" /></zmn:GM_Ring></zmn:GM_SurfaceBoundary.exterior></zmn:GM_SurfaceBoundary></zmn:GM_Polygon.boundary></zmn:GM_Polygon></zmn:GM_Surface.patch></zmn:GM_Surface><zmn:GM_Surface id="F000001217"><zmn:GM_Surface.patch><zmn:GM_Polygon><zmn:GM_Polygon.boundary><zmn:GM_SurfaceBoundary><zmn:GM_SurfaceBoundary.exterior><zmn:GM_Ring><zmn:GM_CompositeCurve.generator idref="C000008634" /><zmn:GM_CompositeCurve.generator idref="C000008635" /><zmn:GM_CompositeCurve.generator idref="C000008636" /><zmn:GM_CompositeCurve.generator idref="C000008637" /><zmn:GM_CompositeCurve.generator idref="C000008638" /><zmn:GM_CompositeCurve.generator idref="C000008639" /></zmn:GM_Ring></zmn:GM_SurfaceBoundary.exterior></zmn:GM_SurfaceBoundary></zmn:GM_Polygon.boundary></zmn:GM_Polygon></zmn:GM_Surface.patch></zmn:GM_Surface><zmn:GM_Surface id="F000001218"><zmn:GM_Surface.patch><zmn:GM_Polygon><zmn:GM_Polygon.boundary><zmn:GM_SurfaceBoundary><zmn:GM_SurfaceBoundary.exterior><zmn:GM_Ring><zmn:GM_CompositeCurve.generator idref="C000008640" /><zmn:GM_CompositeCurve.generator idref="C000008641" /><zmn:GM_CompositeCurve.generator idref="C000008642" /><zmn:GM_CompositeCurve.generator idref="C000008643" /><zmn:GM_CompositeCurve.generator idref="C000008644" /><zmn:GM_CompositeCurve.generator idref="C000008645" /><zmn:GM_CompositeCurve.generator idref="C000008646" /></zmn:GM_Ring></zmn:GM_SurfaceBoundary.exterior></zmn:GM_SurfaceBoundary></zmn:GM_Polygon.boundary></zmn:GM_Polygon></zmn:GM_Surface.patch></zmn:GM_Surface><zmn:GM_Surface id="F000001219"><zmn:GM_Surface.patch><zmn:GM_Polygon><zmn:GM_Polygon.boundary><zmn:GM_SurfaceBoundary><zmn:GM_SurfaceBoundary.exterior><zmn:GM_Ring><zmn:GM_CompositeCurve.generator idref="C000008647" /><zmn:GM_CompositeCurve.generator idref="C000008648" /><zmn:GM_CompositeCurve.generator idref="C000008649" /><zmn:GM_CompositeCurve.generator idref="C000008650" /><zmn:GM_CompositeCurve.generator idref="C000008651" /><zmn:GM_CompositeCurve.generator idref="C000008652" /></zmn:GM_Ring></zmn:GM_SurfaceBoundary.exterior></zmn:GM_SurfaceBoundary></zmn:GM_Polygon.boundary></zmn:GM_Polygon></zmn:GM_Surface.patch></zmn:GM_Surface><zmn:GM_Surface id="F000001220"><zmn:GM_Surface.patch><zmn:GM_Polygon><zmn:GM_Polygon.boundary><zmn:GM_SurfaceBoundary><zmn:GM_SurfaceBoundary.exterior><zmn:GM_Ring><zmn:GM_CompositeCurve.generator idref="C000008653" /><zmn:GM_CompositeCurve.generator idref="C000008654" /><zmn:GM_CompositeCurve.generator idref="C000008655" /><zmn:GM_CompositeCurve.generator idref="C000008656" /><zmn:GM_CompositeCurve.generator idref="C000008657" /><zmn:GM_CompositeCurve.generator idref="C000008658" /><zmn:GM_CompositeCurve.generator idref="C000008659" /><zmn:GM_CompositeCurve.generator idref="C000008660" /><zmn:GM_CompositeCurve.generator idref="C000008661" /><zmn:GM_CompositeCurve.generator idref="C000008662" /><zmn:GM_CompositeCurve.generator idref="C000008663" /><zmn:GM_CompositeCurve.generator idref="C000008664" /><zmn:GM_CompositeCurve.generator idref="C000008665" /><zmn:GM_CompositeCurve.generator idref="C000008666" /><zmn:GM_CompositeCurve.generator idref="C000008667" /><zmn:GM_CompositeCurve.generator idref="C000008668" /><zmn:GM_CompositeCurve.generator idref="C000008669" /><zmn:GM_CompositeCurve.generator idref="C000008670" /><zmn:GM_CompositeCurve.generator idref="C000008671" /><zmn:GM_CompositeCurve.generator idref="C000008672" /><zmn:GM_CompositeCurve.generator idref="C000008673" /><zmn:GM_CompositeCurve.generator idref="C000008674" /></zmn:GM_Ring></zmn:GM_SurfaceBoundary.exterior></zmn:GM_SurfaceBoundary></zmn:GM_Polygon.boundary></zmn:GM_Polygon></zmn:GM_Surface.patch></zmn:GM_Surface><zmn:GM_Surface id="F000001221"><zmn:GM_Surface.patch><zmn:GM_Polygon><zmn:GM_Polygon.boundary><zmn:GM_SurfaceBoundary><zmn:GM_SurfaceBoundary.exterior><zmn:GM_Ring><zmn:GM_CompositeCurve.generator idref="C000008675" /><zmn:GM_CompositeCurve.generator idref="C000008676" /><zmn:GM_CompositeCurve.generator idref="C000008677" /><zmn:GM_CompositeCurve.generator idref="C000008678" /><zmn:GM_CompositeCurve.generator idref="C000008679" /><zmn:GM_CompositeCurve.generator idref="C000008680" /><zmn:GM_CompositeCurve.generator idref="C000008681" /><zmn:GM_CompositeCurve.generator idref="C000008682" /></zmn:GM_Ring></zmn:GM_SurfaceBoundary.exterior></zmn:GM_SurfaceBoundary></zmn:GM_Polygon.boundary></zmn:GM_Polygon></zmn:GM_Surface.patch></zmn:GM_Surface><zmn:GM_Surface id="F000001222"><zmn:GM_Surface.patch><zmn:GM_Polygon><zmn:GM_Polygon.boundary><zmn:GM_SurfaceBoundary><zmn:GM_SurfaceBoundary.exterior><zmn:GM_Ring><zmn:GM_CompositeCurve.generator idref="C000008683" /><zmn:GM_CompositeCurve.generator idref="C000008684" /><zmn:GM_CompositeCurve.generator idref="C000008685" /><zmn:GM_CompositeCurve.generator idref="C000008686" /><zmn:GM_CompositeCurve.generator idref="C000008687" /><zmn:GM_CompositeCurve.generator idref="C000008688" /><zmn:GM_CompositeCurve.generator idref="C000008689" /><zmn:GM_CompositeCurve.generator idref="C000008690" /><zmn:GM_CompositeCurve.generator idref="C000008691" /><zmn:GM_CompositeCurve.generator idref="C000008692" /></zmn:GM_Ring></zmn:GM_SurfaceBoundary.exterior></zmn:GM_SurfaceBoundary></zmn:GM_Polygon.boundary></zmn:GM_Polygon></zmn:GM_Surface.patch></zmn:GM_Surface><zmn:GM_Surface id="F000001223"><zmn:GM_Surface.patch><zmn:GM_Polygon><zmn:GM_Polygon.boundary><zmn:GM_SurfaceBoundary><zmn:GM_SurfaceBoundary.exterior><zmn:GM_Ring><zmn:GM_CompositeCurve.generator idref="C000008693" /><zmn:GM_CompositeCurve.generator idref="C000008694" /><zmn:GM_CompositeCurve.generator idref="C000008695" /><zmn:GM_CompositeCurve.generator idref="C000008696" /><zmn:GM_CompositeCurve.generator idref="C000008697" /><zmn:GM_CompositeCurve.generator idref="C000008698" /><zmn:GM_CompositeCurve.generator idref="C000008699" /><zmn:GM_CompositeCurve.generator idref="C000008700" /></zmn:GM_Ring></zmn:GM_SurfaceBoundary.exterior></zmn:GM_SurfaceBoundary></zmn:GM_Polygon.boundary></zmn:GM_Polygon></zmn:GM_Surface.patch></zmn:GM_Surface><zmn:GM_Surface id="F000001224"><zmn:GM_Surface.patch><zmn:GM_Polygon><zmn:GM_Polygon.boundary><zmn:GM_SurfaceBoundary><zmn:GM_SurfaceBoundary.exterior><zmn:GM_Ring><zmn:GM_CompositeCurve.generator idref="C000008701" /><zmn:GM_CompositeCurve.generator idref="C000008702" /><zmn:GM_CompositeCurve.generator idref="C000008703" /></zmn:GM_Ring></zmn:GM_SurfaceBoundary.exterior></zmn:GM_SurfaceBoundary></zmn:GM_Polygon.boundary></zmn:GM_Polygon></zmn:GM_Surface.patch></zmn:GM_Surface><zmn:GM_Surface id="F000001225"><zmn:GM_Surface.patch><zmn:GM_Polygon><zmn:GM_Polygon.boundary><zmn:GM_SurfaceBoundary><zmn:GM_SurfaceBoundary.exterior><zmn:GM_Ring><zmn:GM_CompositeCurve.generator idref="C000008704" /><zmn:GM_CompositeCurve.generator idref="C000008705" /><zmn:GM_CompositeCurve.generator idref="C000008706" /><zmn:GM_CompositeCurve.generator idref="C000008707" /><zmn:GM_CompositeCurve.generator idref="C000008708" /></zmn:GM_Ring></zmn:GM_SurfaceBoundary.exterior></zmn:GM_SurfaceBoundary></zmn:GM_Polygon.boundary></zmn:GM_Polygon></zmn:GM_Surface.patch></zmn:GM_Surface><zmn:GM_Surface id="F000001226"><zmn:GM_Surface.patch><zmn:GM_Polygon><zmn:GM_Polygon.boundary><zmn:GM_SurfaceBoundary><zmn:GM_SurfaceBoundary.exterior><zmn:GM_Ring><zmn:GM_CompositeCurve.generator idref="C000008709" /><zmn:GM_CompositeCurve.generator idref="C000008710" /><zmn:GM_CompositeCurve.generator idref="C000008711" /><zmn:GM_CompositeCurve.generator idref="C000008712" /></zmn:GM_Ring></zmn:GM_SurfaceBoundary.exterior></zmn:GM_SurfaceBoundary></zmn:GM_Polygon.boundary></zmn:GM_Polygon></zmn:GM_Surface.patch></zmn:GM_Surface><zmn:GM_Surface id="F000001227"><zmn:GM_Surface.patch><zmn:GM_Polygon><zmn:GM_Polygon.boundary><zmn:GM_SurfaceBoundary><zmn:GM_SurfaceBoundary.exterior><zmn:GM_Ring><zmn:GM_CompositeCurve.generator idref="C000008713" /><zmn:GM_CompositeCurve.generator idref="C000008714" /><zmn:GM_CompositeCurve.generator idref="C000008715" /></zmn:GM_Ring></zmn:GM_SurfaceBoundary.exterior></zmn:GM_SurfaceBoundary></zmn:GM_Polygon.boundary></zmn:GM_Polygon></zmn:GM_Surface.patch></zmn:GM_Surface><zmn:GM_Surface id="F000001228"><zmn:GM_Surface.patch><zmn:GM_Polygon><zmn:GM_Polygon.boundary><zmn:GM_SurfaceBoundary><zmn:GM_SurfaceBoundary.exterior><zmn:GM_Ring><zmn:GM_CompositeCurve.generator idref="C000008716" /><zmn:GM_CompositeCurve.generator idref="C000008717" /><zmn:GM_CompositeCurve.generator idref="C000008718" /><zmn:GM_CompositeCurve.generator idref="C000008719" /><zmn:GM_CompositeCurve.generator idref="C000008720" /><zmn:GM_CompositeCurve.generator idref="C000008721" /><zmn:GM_CompositeCurve.generator idref="C000008722" /><zmn:GM_CompositeCurve.generator idref="C000008723" /><zmn:GM_CompositeCurve.generator idref="C000008724" /><zmn:GM_CompositeCurve.generator idref="C000008725" /><zmn:GM_CompositeCurve.generator idref="C000008726" /><zmn:GM_CompositeCurve.generator idref="C000008727" /><zmn:GM_CompositeCurve.generator idref="C000008728" /><zmn:GM_CompositeCurve.generator idref="C000008729" /><zmn:GM_CompositeCurve.generator idref="C000008730" /></zmn:GM_Ring></zmn:GM_SurfaceBoundary.exterior></zmn:GM_SurfaceBoundary></zmn:GM_Polygon.boundary></zmn:GM_Polygon></zmn:GM_Surface.patch></zmn:GM_Surface><zmn:GM_Surface id="F000001229"><zmn:GM_Surface.patch><zmn:GM_Polygon><zmn:GM_Polygon.boundary><zmn:GM_SurfaceBoundary><zmn:GM_SurfaceBoundary.exterior><zmn:GM_Ring><zmn:GM_CompositeCurve.generator idref="C000008731" /><zmn:GM_CompositeCurve.generator idref="C000008732" /><zmn:GM_CompositeCurve.generator idref="C000008733" /><zmn:GM_CompositeCurve.generator idref="C000008734" /><zmn:GM_CompositeCurve.generator idref="C000008735" /><zmn:GM_CompositeCurve.generator idref="C000008736" /><zmn:GM_CompositeCurve.generator idref="C000008737" /><zmn:GM_CompositeCurve.generator idref="C000008738" /><zmn:GM_CompositeCurve.generator idref="C000008739" /></zmn:GM_Ring></zmn:GM_SurfaceBoundary.exterior></zmn:GM_SurfaceBoundary></zmn:GM_Polygon.boundary></zmn:GM_Polygon></zmn:GM_Surface.patch></zmn:GM_Surface><zmn:GM_Surface id="F000001230"><zmn:GM_Surface.patch><zmn:GM_Polygon><zmn:GM_Polygon.boundary><zmn:GM_SurfaceBoundary><zmn:GM_SurfaceBoundary.exterior><zmn:GM_Ring><zmn:GM_CompositeCurve.generator idref="C000008740" /><zmn:GM_CompositeCurve.generator idref="C000008741" /><zmn:GM_CompositeCurve.generator idref="C000008742" /><zmn:GM_CompositeCurve.generator idref="C000008743" /><zmn:GM_CompositeCurve.generator idref="C000008744" /><zmn:GM_CompositeCurve.generator idref="C000008745" /><zmn:GM_CompositeCurve.generator idref="C000008746" /><zmn:GM_CompositeCurve.generator idref="C000008747" /><zmn:GM_CompositeCurve.generator idref="C000008748" /><zmn:GM_CompositeCurve.generator idref="C000008749" /><zmn:GM_CompositeCurve.generator idref="C000008750" /><zmn:GM_CompositeCurve.generator idref="C000008751" /></zmn:GM_Ring></zmn:GM_SurfaceBoundary.exterior></zmn:GM_SurfaceBoundary></zmn:GM_Polygon.boundary></zmn:GM_Polygon></zmn:GM_Surface.patch></zmn:GM_Surface><zmn:GM_Surface id="F000001231"><zmn:GM_Surface.patch><zmn:GM_Polygon><zmn:GM_Polygon.boundary><zmn:GM_SurfaceBoundary><zmn:GM_SurfaceBoundary.exterior><zmn:GM_Ring><zmn:GM_CompositeCurve.generator idref="C000008752" /><zmn:GM_CompositeCurve.generator idref="C000008753" /><zmn:GM_CompositeCurve.generator idref="C000008754" /><zmn:GM_CompositeCurve.generator idref="C000008755" /><zmn:GM_CompositeCurve.generator idref="C000008756" /><zmn:GM_CompositeCurve.generator idref="C000008757" /><zmn:GM_CompositeCurve.generator idref="C000008758" /></zmn:GM_Ring></zmn:GM_SurfaceBoundary.exterior></zmn:GM_SurfaceBoundary></zmn:GM_Polygon.boundary></zmn:GM_Polygon></zmn:GM_Surface.patch></zmn:GM_Surface><zmn:GM_Surface id="F000001232"><zmn:GM_Surface.patch><zmn:GM_Polygon><zmn:GM_Polygon.boundary><zmn:GM_SurfaceBoundary><zmn:GM_SurfaceBoundary.exterior><zmn:GM_Ring><zmn:GM_CompositeCurve.generator idref="C000008759" /><zmn:GM_CompositeCurve.generator idref="C000008760" /><zmn:GM_CompositeCurve.generator idref="C000008761" /><zmn:GM_CompositeCurve.generator idref="C000008762" /><zmn:GM_CompositeCurve.generator idref="C000008763" /><zmn:GM_CompositeCurve.generator idref="C000008764" /><zmn:GM_CompositeCurve.generator idref="C000008765" /><zmn:GM_CompositeCurve.generator idref="C000008766" /></zmn:GM_Ring></zmn:GM_SurfaceBoundary.exterior></zmn:GM_SurfaceBoundary></zmn:GM_Polygon.boundary></zmn:GM_Polygon></zmn:GM_Surface.patch></zmn:GM_Surface><zmn:GM_Surface id="F000001233"><zmn:GM_Surface.patch><zmn:GM_Polygon><zmn:GM_Polygon.boundary><zmn:GM_SurfaceBoundary><zmn:GM_SurfaceBoundary.exterior><zmn:GM_Ring><zmn:GM_CompositeCurve.generator idref="C000008767" /><zmn:GM_CompositeCurve.generator idref="C000008768" /><zmn:GM_CompositeCurve.generator idref="C000008769" /><zmn:GM_CompositeCurve.generator idref="C000008770" /><zmn:GM_CompositeCurve.generator idref="C000008771" /><zmn:GM_CompositeCurve.generator idref="C000008772" /><zmn:GM_CompositeCurve.generator idref="C000008773" /></zmn:GM_Ring></zmn:GM_SurfaceBoundary.exterior></zmn:GM_SurfaceBoundary></zmn:GM_Polygon.boundary></zmn:GM_Polygon></zmn:GM_Surface.patch></zmn:GM_Surface><zmn:GM_Surface id="F000001234"><zmn:GM_Surface.patch><zmn:GM_Polygon><zmn:GM_Polygon.boundary><zmn:GM_SurfaceBoundary><zmn:GM_SurfaceBoundary.exterior><zmn:GM_Ring><zmn:GM_CompositeCurve.generator idref="C000008774" /><zmn:GM_CompositeCurve.generator idref="C000008775" /><zmn:GM_CompositeCurve.generator idref="C000008776" /><zmn:GM_CompositeCurve.generator idref="C000008777" /><zmn:GM_CompositeCurve.generator idref="C000008778" /><zmn:GM_CompositeCurve.generator idref="C000008779" /><zmn:GM_CompositeCurve.generator idref="C000008780" /><zmn:GM_CompositeCurve.generator idref="C000008781" /><zmn:GM_CompositeCurve.generator idref="C000008782" /></zmn:GM_Ring></zmn:GM_SurfaceBoundary.exterior></zmn:GM_SurfaceBoundary></zmn:GM_Polygon.boundary></zmn:GM_Polygon></zmn:GM_Surface.patch></zmn:GM_Surface><zmn:GM_Surface id="F000001235"><zmn:GM_Surface.patch><zmn:GM_Polygon><zmn:GM_Polygon.boundary><zmn:GM_SurfaceBoundary><zmn:GM_SurfaceBoundary.exterior><zmn:GM_Ring><zmn:GM_CompositeCurve.generator idref="C000008783" /><zmn:GM_CompositeCurve.generator idref="C000008784" /><zmn:GM_CompositeCurve.generator idref="C000008785" /><zmn:GM_CompositeCurve.generator idref="C000008786" /></zmn:GM_Ring></zmn:GM_SurfaceBoundary.exterior></zmn:GM_SurfaceBoundary></zmn:GM_Polygon.boundary></zmn:GM_Polygon></zmn:GM_Surface.patch></zmn:GM_Surface><zmn:GM_Surface id="F000001236"><zmn:GM_Surface.patch><zmn:GM_Polygon><zmn:GM_Polygon.boundary><zmn:GM_SurfaceBoundary><zmn:GM_SurfaceBoundary.exterior><zmn:GM_Ring><zmn:GM_CompositeCurve.generator idref="C000008787" /><zmn:GM_CompositeCurve.generator idref="C000008788" /><zmn:GM_CompositeCurve.generator idref="C000008789" /><zmn:GM_CompositeCurve.generator idref="C000008790" /><zmn:GM_CompositeCurve.generator idref="C000008791" /><zmn:GM_CompositeCurve.generator idref="C000008792" /><zmn:GM_CompositeCurve.generator idref="C000008793" /><zmn:GM_CompositeCurve.generator idref="C000008794" /><zmn:GM_CompositeCurve.generator idref="C000008795" /><zmn:GM_CompositeCurve.generator idref="C000008796" /><zmn:GM_CompositeCurve.generator idref="C000008797" /><zmn:GM_CompositeCurve.generator idref="C000008798" /><zmn:GM_CompositeCurve.generator idref="C000008799" /><zmn:GM_CompositeCurve.generator idref="C000008800" /><zmn:GM_CompositeCurve.generator idref="C000008801" /><zmn:GM_CompositeCurve.generator idref="C000008802" /><zmn:GM_CompositeCurve.generator idref="C000008803" /><zmn:GM_CompositeCurve.generator idref="C000008804" /><zmn:GM_CompositeCurve.generator idref="C000008805" /><zmn:GM_CompositeCurve.generator idref="C000008806" /><zmn:GM_CompositeCurve.generator idref="C000008807" /><zmn:GM_CompositeCurve.generator idref="C000008808" /><zmn:GM_CompositeCurve.generator idref="C000008809" /><zmn:GM_CompositeCurve.generator idref="C000008810" /><zmn:GM_CompositeCurve.generator idref="C000008811" /></zmn:GM_Ring></zmn:GM_SurfaceBoundary.exterior></zmn:GM_SurfaceBoundary></zmn:GM_Polygon.boundary></zmn:GM_Polygon></zmn:GM_Surface.patch></zmn:GM_Surface><zmn:GM_Surface id="F000001237"><zmn:GM_Surface.patch><zmn:GM_Polygon><zmn:GM_Polygon.boundary><zmn:GM_SurfaceBoundary><zmn:GM_SurfaceBoundary.exterior><zmn:GM_Ring><zmn:GM_CompositeCurve.generator idref="C000008812" /><zmn:GM_CompositeCurve.generator idref="C000008813" /><zmn:GM_CompositeCurve.generator idref="C000008814" /><zmn:GM_CompositeCurve.generator idref="C000008815" /><zmn:GM_CompositeCurve.generator idref="C000008816" /><zmn:GM_CompositeCurve.generator idref="C000008817" /><zmn:GM_CompositeCurve.generator idref="C000008818" /><zmn:GM_CompositeCurve.generator idref="C000008819" /><zmn:GM_CompositeCurve.generator idref="C000008820" /><zmn:GM_CompositeCurve.generator idref="C000008821" /><zmn:GM_CompositeCurve.generator idref="C000008822" /><zmn:GM_CompositeCurve.generator idref="C000008823" /><zmn:GM_CompositeCurve.generator idref="C000008824" /><zmn:GM_CompositeCurve.generator idref="C000008825" /><zmn:GM_CompositeCurve.generator idref="C000008826" /></zmn:GM_Ring></zmn:GM_SurfaceBoundary.exterior></zmn:GM_SurfaceBoundary></zmn:GM_Polygon.boundary></zmn:GM_Polygon></zmn:GM_Surface.patch></zmn:GM_Surface><zmn:GM_Surface id="F000001479"><zmn:GM_Surface.patch><zmn:GM_Polygon><zmn:GM_Polygon.boundary><zmn:GM_SurfaceBoundary><zmn:GM_SurfaceBoundary.exterior><zmn:GM_Ring><zmn:GM_CompositeCurve.generator idref="C000011927" /><zmn:GM_CompositeCurve.generator idref="C000011928" /><zmn:GM_CompositeCurve.generator idref="C000011929" /><zmn:GM_CompositeCurve.generator idref="C000011930" /><zmn:GM_CompositeCurve.generator idref="C000011931" /></zmn:GM_Ring></zmn:GM_SurfaceBoundary.exterior></zmn:GM_SurfaceBoundary></zmn:GM_Polygon.boundary></zmn:GM_Polygon></zmn:GM_Surface.patch></zmn:GM_Surface><zmn:GM_Surface id="F000001481"><zmn:GM_Surface.patch><zmn:GM_Polygon><zmn:GM_Polygon.boundary><zmn:GM_SurfaceBoundary><zmn:GM_SurfaceBoundary.exterior><zmn:GM_Ring><zmn:GM_CompositeCurve.generator idref="C000011956" /><zmn:GM_CompositeCurve.generator idref="C000011957" /><zmn:GM_CompositeCurve.generator idref="C000011958" /><zmn:GM_CompositeCurve.generator idref="C000011959" /><zmn:GM_CompositeCurve.generator idref="C000011960" /><zmn:GM_CompositeCurve.generator idref="C000011961" /><zmn:GM_CompositeCurve.generator idref="C000011962" /><zmn:GM_CompositeCurve.generator idref="C000011963" /><zmn:GM_CompositeCurve.generator idref="C000011964" /><zmn:GM_CompositeCurve.generator idref="C000011965" /></zmn:GM_Ring></zmn:GM_SurfaceBoundary.exterior></zmn:GM_SurfaceBoundary></zmn:GM_Polygon.boundary></zmn:GM_Polygon></zmn:GM_Surface.patch></zmn:GM_Surface><zmn:GM_Surface id="F000001483"><zmn:GM_Surface.patch><zmn:GM_Polygon><zmn:GM_Polygon.boundary><zmn:GM_SurfaceBoundary><zmn:GM_SurfaceBoundary.exterior><zmn:GM_Ring><zmn:GM_CompositeCurve.generator idref="C000011975" /><zmn:GM_CompositeCurve.generator idref="C000011976" /><zmn:GM_CompositeCurve.generator idref="C000011977" /><zmn:GM_CompositeCurve.generator idref="C000011978" /></zmn:GM_Ring></zmn:GM_SurfaceBoundary.exterior></zmn:GM_SurfaceBoundary></zmn:GM_Polygon.boundary></zmn:GM_Polygon></zmn:GM_Surface.patch></zmn:GM_Surface></空間属性>
<主題属性>
  <筆 id="H000001187"><大字コード>024</大字コード><丁目コード>000</丁目コード><小字コード>0000</小字コード><予備コード>00</予備コード><大字名>紀尾井町</大字名><地番>1-1</地番><形状 idref="F000001187" /><座標値種別>図上測量</座標値種別></筆>
  <筆 id="H000001188"><大字コード>024</大字コード><丁目コード>000</丁目コード><小字コード>0000</小字コード><予備コード>00</予備コード><大字名>紀尾井町</大字名><地番>1-2</地番><形状 idref="F000001188" /><座標値種別>図上測量</座標値種別></筆>
  <筆 id="H000001189"><大字コード>024</大字コード><丁目コード>000</丁目コード><小字コード>0000</小字コード><予備コード>00</予備コード><大字名>紀尾井町</大字名><地番>1-4</地番><形状 idref="F000001189" /><座標値種別>図上測量</座標値種別></筆>
  <筆 id="H000001190"><大字コード>024</大字コード><丁目コード>000</丁目コード><小字コード>0000</小字コード><予備コード>00</予備コード><大字名>紀尾井町</大字名><地番>1-5</地番><形状 idref="F000001190" /><座標値種別>図上測量</座標値種別></筆>
  <筆 id="H000001191"><大字コード>024</大字コード><丁目コード>000</丁目コード><小字コード>0000</小字コード><予備コード>00</予備コード><大字名>紀尾井町</大字名><地番>1-6</地番><形状 idref="F000001191" /><座標値種別>図上測量</座標値種別></筆>
  <筆 id="H000001192"><大字コード>024</大字コード><丁目コード>000</丁目コード><小字コード>0000</小字コード><予備コード>00</予備コード><大字名>紀尾井町</大字名><地番>1-7</地番><形状 idref="F000001192" /><座標値種別>図上測量</座標値種別></筆>
  <筆 id="H000001193"><大字コード>024</大字コード><丁目コード>000</丁目コード><小字コード>0000</小字コード><予備コード>00</予備コード><大字名>紀尾井町</大字名><地番>1-8</地番><形状 idref="F000001193" /><座標値種別>図上測量</座標値種別></筆>
  <筆 id="H000001194"><大字コード>024</大字コード><丁目コード>000</丁目コード><小字コード>0000</小字コード><予備コード>00</予備コード><大字名>紀尾井町</大字名><地番>1-9</地番><形状 idref="F000001194" /><座標値種別>図上測量</座標値種別></筆>
  <筆 id="H000001195"><大字コード>024</大字コード><丁目コード>000</丁目コード><小字コード>0000</小字コード><予備コード>00</予備コード><大字名>紀尾井町</大字名><地番>1-10</地番><形状 idref="F000001195" /><座標値種別>図上測量</座標値種別></筆>
  <筆 id="H000001196"><大字コード>024</大字コード><丁目コード>000</丁目コード><小字コード>0000</小字コード><予備コード>00</予備コード><大字名>紀尾井町</大字名><地番>1-11</地番><形状 idref="F000001196" /><座標値種別>図上測量</座標値種別></筆>
  <筆 id="H000001197"><大字コード>024</大字コード><丁目コード>000</丁目コード><小字コード>0000</小字コード><予備コード>00</予備コード><大字名>紀尾井町</大字名><地番>1-12</地番><形状 idref="F000001197" /><座標値種別>図上測量</座標値種別></筆>
  <筆 id="H000001198"><大字コード>024</大字コード><丁目コード>000</丁目コード><小字コード>0000</小字コード><予備コード>00</予備コード><大字名>紀尾井町</大字名><地番>1-13</地番><形状 idref="F000001198" /><座標値種別>図上測量</座標値種別></筆>
  <筆 id="H000001199"><大字コード>024</大字コード><丁目コード>000</丁目コード><小字コード>0000</小字コード><予備コード>00</予備コード><大字名>紀尾井町</大字名><地番>1-14</地番><形状 idref="F000001199" /><座標値種別>図上測量</座標値種別></筆>
  <筆 id="H000001200"><大字コード>024</大字コード><丁目コード>000</丁目コード><小字コード>0000</小字コード><予備コード>00</予備コード><大字名>紀尾井町</大字名><地番>1-15</地番><形状 idref="F000001200" /><座標値種別>図上測量</座標値種別></筆>
  <筆 id="H000001201"><大字コード>024</大字コード><丁目コード>000</丁目コード><小字コード>0000</小字コード><予備コード>00</予備コード><大字名>紀尾井町</大字名><地番>1-16</地番><形状 idref="F000001201" /><座標値種別>図上測量</座標値種別></筆>
  <筆 id="H000001202"><大字コード>024</大字コード><丁目コード>000</丁目コード><小字コード>0000</小字コード><予備コード>00</予備コード><大字名>紀尾井町</大字名><地番>1-17</地番><形状 idref="F000001202" /><座標値種別>図上測量</座標値種別></筆>
  <筆 id="H000001203"><大字コード>024</大字コード><丁目コード>000</丁目コード><小字コード>0000</小字コード><予備コード>00</予備コード><大字名>紀尾井町</大字名><地番>1-20</地番><形状 idref="F000001203" /><座標値種別>図上測量</座標値種別></筆>
  <筆 id="H000001204"><大字コード>024</大字コード><丁目コード>000</丁目コード><小字コード>0000</小字コード><予備コード>00</予備コード><大字名>紀尾井町</大字名><地番>1-21</地番><形状 idref="F000001204" /><座標値種別>図上測量</座標値種別></筆>
  <筆 id="H000001205"><大字コード>024</大字コード><丁目コード>000</丁目コード><小字コード>0000</小字コード><予備コード>00</予備コード><大字名>紀尾井町</大字名><地番>1-22</地番><形状 idref="F000001205" /><座標値種別>図上測量</座標値種別></筆>
  <筆 id="H000001206"><大字コード>024</大字コード><丁目コード>000</丁目コード><小字コード>0000</小字コード><予備コード>00</予備コード><大字名>紀尾井町</大字名><地番>1-24</地番><形状 idref="F000001206" /><座標値種別>図上測量</座標値種別></筆>
  <筆 id="H000001207"><大字コード>024</大字コード><丁目コード>000</丁目コード><小字コード>0000</小字コード><予備コード>00</予備コード><大字名>紀尾井町</大字名><地番>1-26</地番><形状 idref="F000001207" /><座標値種別>図上測量</座標値種別></筆>
  <筆 id="H000001208"><大字コード>024</大字コード><丁目コード>000</丁目コード><小字コード>0000</小字コード><予備コード>00</予備コード><大字名>紀尾井町</大字名><地番>1-29</地番><形状 idref="F000001208" /><座標値種別>図上測量</座標値種別></筆>
  <筆 id="H000001209"><大字コード>024</大字コード><丁目コード>000</丁目コード><小字コード>0000</小字コード><予備コード>00</予備コード><大字名>紀尾井町</大字名><地番>1-31</地番><形状 idref="F000001209" /><座標値種別>図上測量</座標値種別></筆>
  <筆 id="H000001210"><大字コード>024</大字コード><丁目コード>000</丁目コード><小字コード>0000</小字コード><予備コード>00</予備コード><大字名>紀尾井町</大字名><地番>1-32</地番><形状 idref="F000001210" /><座標値種別>図上測量</座標値種別></筆>
  <筆 id="H000001211"><大字コード>024</大字コード><丁目コード>000</丁目コード><小字コード>0000</小字コード><予備コード>00</予備コード><大字名>紀尾井町</大字名><地番>1-34</地番><形状 idref="F000001211" /><座標値種別>図上測量</座標値種別></筆>
  <筆 id="H000001212"><大字コード>024</大字コード><丁目コード>000</丁目コード><小字コード>0000</小字コード><予備コード>00</予備コード><大字名>紀尾井町</大字名><地番>1-35</地番><形状 idref="F000001212" /><座標値種別>図上測量</座標値種別></筆>
  <筆 id="H000001213"><大字コード>024</大字コード><丁目コード>000</丁目コード><小字コード>0000</小字コード><予備コード>00</予備コード><大字名>紀尾井町</大字名><地番>1-36</地番><形状 idref="F000001213" /><座標値種別>図上測量</座標値種別></筆>
  <筆 id="H000001214"><大字コード>024</大字コード><丁目コード>000</丁目コード><小字コード>0000</小字コード><予備コード>00</予備コード><大字名>紀尾井町</大字名><地番>1-37</地番><形状 idref="F000001214" /><座標値種別>図上測量</座標値種別></筆>
  <筆 id="H000001215"><大字コード>024</大字コード><丁目コード>000</丁目コード><小字コード>0000</小字コード><予備コード>00</予備コード><大字名>紀尾井町</大字名><地番>1-38</地番><形状 idref="F000001215" /><座標値種別>図上測量</座標値種別></筆>
  <筆 id="H000001216"><大字コード>024</大字コード><丁目コード>000</丁目コード><小字コード>0000</小字コード><予備コード>00</予備コード><大字名>紀尾井町</大字名><地番>1-39</地番><形状 idref="F000001216" /><座標値種別>図上測量</座標値種別></筆>
  <筆 id="H000001217"><大字コード>024</大字コード><丁目コード>000</丁目コード><小字コード>0000</小字コード><予備コード>00</予備コード><大字名>紀尾井町</大字名><地番>1-40</地番><形状 idref="F000001217" /><座標値種別>図上測量</座標値種別></筆>
  <筆 id="H000001218"><大字コード>024</大字コード><丁目コード>000</丁目コード><小字コード>0000</小字コード><予備コード>00</予備コード><大字名>紀尾井町</大字名><地番>1-41</地番><形状 idref="F000001218" /><座標値種別>図上測量</座標値種別></筆>
  <筆 id="H000001219"><大字コード>024</大字コード><丁目コード>000</丁目コード><小字コード>0000</小字コード><予備コード>00</予備コード><大字名>紀尾井町</大字名><地番>1-42</地番><形状 idref="F000001219" /><座標値種別>図上測量</座標値種別></筆>
  <筆 id="H000001220"><大字コード>024</大字コード><丁目コード>000</丁目コード><小字コード>0000</小字コード><予備コード>00</予備コード><大字名>紀尾井町</大字名><地番>1-43</地番><形状 idref="F000001220" /><座標値種別>図上測量</座標値種別></筆>
  <筆 id="H000001221"><大字コード>024</大字コード><丁目コード>000</丁目コード><小字コード>0000</小字コード><予備コード>00</予備コード><大字名>紀尾井町</大字名><地番>1-44</地番><形状 idref="F000001221" /><座標値種別>図上測量</座標値種別></筆>
  <筆 id="H000001222"><大字コード>024</大字コード><丁目コード>000</丁目コード><小字コード>0000</小字コード><予備コード>00</予備コード><大字名>紀尾井町</大字名><地番>1-45</地番><形状 idref="F000001222" /><座標値種別>図上測量</座標値種別></筆>
  <筆 id="H000001223"><大字コード>024</大字コード><丁目コード>000</丁目コード><小字コード>0000</小字コード><予備コード>00</予備コード><大字名>紀尾井町</大字名><地番>1-46</地番><形状 idref="F000001223" /><座標値種別>図上測量</座標値種別></筆>
  <筆 id="H000001224"><大字コード>024</大字コード><丁目コード>000</丁目コード><小字コード>0000</小字コード><予備コード>00</予備コード><大字名>紀尾井町</大字名><地番>1-47</地番><形状 idref="F000001224" /><座標値種別>図上測量</座標値種別></筆>
  <筆 id="H000001225"><大字コード>024</大字コード><丁目コード>000</丁目コード><小字コード>0000</小字コード><予備コード>00</予備コード><大字名>紀尾井町</大字名><地番>1-48</地番><形状 idref="F000001225" /><座標値種別>図上測量</座標値種別></筆>
  <筆 id="H000001226"><大字コード>024</大字コード><丁目コード>000</丁目コード><小字コード>0000</小字コード><予備コード>00</予備コード><大字名>紀尾井町</大字名><地番>1-49</地番><形状 idref="F000001226" /><座標値種別>図上測量</座標値種別></筆>
  <筆 id="H000001227"><大字コード>024</大字コード><丁目コード>000</丁目コード><小字コード>0000</小字コード><予備コード>00</予備コード><大字名>紀尾井町</大字名><地番>1-50</地番><形状 idref="F000001227" /><座標値種別>図上測量</座標値種別></筆>
  <筆 id="H000001228"><大字コード>024</大字コード><丁目コード>000</丁目コード><小字コード>0000</小字コード><予備コード>00</予備コード><大字名>紀尾井町</大字名><地番>1-51</地番><形状 idref="F000001228" /><座標値種別>図上測量</座標値種別></筆>
  <筆 id="H000001229"><大字コード>024</大字コード><丁目コード>000</丁目コード><小字コード>0000</小字コード><予備コード>00</予備コード><大字名>紀尾井町</大字名><地番>1-52</地番><形状 idref="F000001229" /><座標値種別>図上測量</座標値種別></筆>
  <筆 id="H000001230"><大字コード>024</大字コード><丁目コード>000</丁目コード><小字コード>0000</小字コード><予備コード>00</予備コード><大字名>紀尾井町</大字名><地番>1-53</地番><形状 idref="F000001230" /><座標値種別>図上測量</座標値種別></筆>
  <筆 id="H000001231"><大字コード>024</大字コード><丁目コード>000</丁目コード><小字コード>0000</小字コード><予備コード>00</予備コード><大字名>紀尾井町</大字名><地番>1-54</地番><形状 idref="F000001231" /><座標値種別>図上測量</座標値種別></筆>
  <筆 id="H000001232"><大字コード>024</大字コード><丁目コード>000</丁目コード><小字コード>0000</小字コード><予備コード>00</予備コード><大字名>紀尾井町</大字名><地番>1-55</地番><形状 idref="F000001232" /><座標値種別>図上測量</座標値種別></筆>
  <筆 id="H000001233"><大字コード>024</大字コード><丁目コード>000</丁目コード><小字コード>0000</小字コード><予備コード>00</予備コード><大字名>紀尾井町</大字名><地番>1-56</地番><形状 idref="F000001233" /><座標値種別>図上測量</座標値種別></筆>
  <筆 id="H000001234"><大字コード>024</大字コード><丁目コード>000</丁目コード><小字コード>0000</小字コード><予備コード>00</予備コード><大字名>紀尾井町</大字名><地番>1-57</地番><形状 idref="F000001234" /><座標値種別>図上測量</座標値種別></筆>
  <筆 id="H000001235"><大字コード>024</大字コード><丁目コード>000</丁目コード><小字コード>0000</小字コード><予備コード>00</予備コード><大字名>紀尾井町</大字名><地番>1-58</地番><形状 idref="F000001235" /><座標値種別>図上測量</座標値種別></筆>
  <筆 id="H000001236"><大字コード>024</大字コード><丁目コード>000</丁目コード><小字コード>0000</小字コード><予備コード>00</予備コード><大字名>紀尾井町</大字名><地番>1-59</地番><形状 idref="F000001236" /><座標値種別>図上測量</座標値種別></筆>
  <筆 id="H000001237"><大字コード>024</大字コード><丁目コード>000</丁目コード><小字コード>0000</小字コード><予備コード>00</予備コード><大字名>紀尾井町</大字名><地番>1-60</地番><形状 idref="F000001237" /><座標値種別>図上測量</座標値種別></筆>
  <筆 id="H000001479"><大字コード>024</大字コード><丁目コード>000</丁目コード><小字コード>0000</小字コード><予備コード>00</予備コード><大字名>紀尾井町</大字名><地番>1-19</地番><形状 idref="F000001479" /><座標値種別>図上測量</座標値種別></筆>
  <筆 id="H000001481"><大字コード>024</大字コード><丁目コード>000</丁目コード><小字コード>0000</小字コード><予備コード>00</予備コード><大字名>紀尾井町</大字名><地番>1-18</地番><形状 idref="F000001481" /><座標値種別>図上測量</座標値種別></筆>
  <筆 id="H000001483"><大字コード>024</大字コード><丁目コード>000</丁目コード><小字コード>0000</小字コード><予備コード>00</予備コード><大字名>紀尾井町</大字名><地番>1-25</地番><形状 idref="F000001483" /><座標値種別>図上測量</座標値種別></筆>
</主題属性>
</地図>`,
  },
  {
    id: "plateau-kioicho",
    labelJa: "PLATEAU 3D 都市モデル（紀尾井町・赤坂見附）",
    labelEn: "PLATEAU 3D City Model (Kioicho, Chiyoda-ku)",
    filename: "53394518-kioicho-plateau-excerpt.gml",
    xml: `<?xml version="1.0" encoding="UTF-8"?>
<!--
  出典: 国土交通省 Project PLATEAU「3D都市モデル（千代田区・2023年度 CityGML v4）」
  原データ: 13101_chiyoda-ku_pref_2023_citygml_2_op.zip / udx/bldg/53394518_bldg_6697_op.gml
  加工内容: 東京都千代田区紀尾井町および隣接する赤坂見附エリアの主要建築物 14 棟（LOD1/LOD2・地盤標高 10m〜30m・河川浸水/土砂災害リスク属性含む）を抜粋。
  利用条件: PLATEAU Site Policy「3. 著作権について」（CC BY 4.0 互換）に基づき出典を表示。
-->
<core:CityModel xmlns:core="http://www.opengis.net/citygml/2.0" xmlns:bldg="http://www.opengis.net/citygml/building/2.0" xmlns:gml="http://www.opengis.net/gml" xmlns:gen="http://www.opengis.net/citygml/generics/2.0" xmlns:xAL="urn:oasis:names:tc:ciq:xsdschema:xAL:2.0" xmlns:uro="https://www.geospatial.jp/iur/uro/3.1" xmlns:xlink="http://www.w3.org/1999/xlink" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance">
<gml:name>東京都千代田区紀尾井町・赤坂見附周辺 3D都市モデル（PLATEAU 53394518 抜粋）</gml:name>
<gml:boundedBy>
<gml:Envelope srsName="http://www.opengis.net/def/crs/EPSG/0/6697" srsDimension="3">
<gml:lowerCorner>35.677086 139.734541 10.02</gml:lowerCorner>
<gml:upperCorner>35.682737 139.737648 169.80</gml:upperCorner>
</gml:Envelope>
</gml:boundedBy>
<core:cityObjectMember>
<bldg:Building gml:id="bldg_19a0e08a-b378-4047-95d7-6ade98d18c66">
<core:creationDate>2024-03-15</core:creationDate>
<gen:stringAttribute name="延べ面積換算係数">
<gen:value>1.00</gen:value>
</gen:stringAttribute>
<gen:stringAttribute name="大字・町コード">
<gen:value>1</gen:value>
</gen:stringAttribute>
<gen:stringAttribute name="町・丁目コード">
<gen:value>3</gen:value>
</gen:stringAttribute>
<gen:stringAttribute name="13+区市町村コード+大字・町コード+町・丁目コード">
<gen:value>13103001003</gen:value>
</gen:stringAttribute>
<bldg:class codeSpace="../../codelists/Building_class.xml">3002</bldg:class>
<bldg:usage codeSpace="../../codelists/Building_usage.xml">402</bldg:usage>
<bldg:measuredHeight uom="m">19.2</bldg:measuredHeight>
<bldg:storeysAboveGround>9</bldg:storeysAboveGround>
<bldg:storeysBelowGround>1</bldg:storeysBelowGround>
<bldg:lod0RoofEdge>
<gml:MultiSurface srsName="http://www.opengis.net/def/crs/EPSG/0/6697" srsDimension="3">
<gml:surfaceMember>
<gml:Polygon>
<gml:exterior>
<gml:LinearRing>
<gml:posList>35.6770860260361 139.7363461064162 0 35.67711630663934 139.73645123900047 0 35.67720343900065 139.73641357321065 0 35.6771731584538 139.73630855099833 0 35.6770860260361 139.7363461064162 0</gml:posList>
</gml:LinearRing>
</gml:exterior>
</gml:Polygon>
</gml:surfaceMember>
</gml:MultiSurface>
</bldg:lod0RoofEdge>
<bldg:lod1Solid>
<gml:Solid srsName="http://www.opengis.net/def/crs/EPSG/0/6697" srsDimension="3">
<gml:exterior>
<gml:CompositeSurface>
<gml:surfaceMember>
<gml:Polygon>
<gml:exterior>
<gml:LinearRing>
<gml:posList>35.6770860260361 139.7363461064162 10.016 35.6771731584538 139.73630855099833 10.016 35.67720343900065 139.73641357321065 10.016 35.67711630663934 139.73645123900047 10.016 35.6770860260361 139.7363461064162 10.016</gml:posList>
</gml:LinearRing>
</gml:exterior>
</gml:Polygon>
</gml:surfaceMember>
<gml:surfaceMember>
<gml:Polygon>
<gml:exterior>
<gml:LinearRing>
<gml:posList>35.6770860260361 139.7363461064162 10.016 35.67711630663934 139.73645123900047 10.016 35.67711630663934 139.73645123900047 29.259999999999998 35.6770860260361 139.7363461064162 29.259999999999998 35.6770860260361 139.7363461064162 10.016</gml:posList>
</gml:LinearRing>
</gml:exterior>
</gml:Polygon>
</gml:surfaceMember>
<gml:surfaceMember>
<gml:Polygon>
<gml:exterior>
<gml:LinearRing>
<gml:posList>35.67711630663934 139.73645123900047 10.016 35.67720343900065 139.73641357321065 10.016 35.67720343900065 139.73641357321065 29.259999999999998 35.67711630663934 139.73645123900047 29.259999999999998 35.67711630663934 139.73645123900047 10.016</gml:posList>
</gml:LinearRing>
</gml:exterior>
</gml:Polygon>
</gml:surfaceMember>
<gml:surfaceMember>
<gml:Polygon>
<gml:exterior>
<gml:LinearRing>
<gml:posList>35.67720343900065 139.73641357321065 10.016 35.6771731584538 139.73630855099833 10.016 35.6771731584538 139.73630855099833 29.259999999999998 35.67720343900065 139.73641357321065 29.259999999999998 35.67720343900065 139.73641357321065 10.016</gml:posList>
</gml:LinearRing>
</gml:exterior>
</gml:Polygon>
</gml:surfaceMember>
<gml:surfaceMember>
<gml:Polygon>
<gml:exterior>
<gml:LinearRing>
<gml:posList>35.6771731584538 139.73630855099833 10.016 35.6770860260361 139.7363461064162 10.016 35.6770860260361 139.7363461064162 29.259999999999998 35.6771731584538 139.73630855099833 29.259999999999998 35.6771731584538 139.73630855099833 10.016</gml:posList>
</gml:LinearRing>
</gml:exterior>
</gml:Polygon>
</gml:surfaceMember>
<gml:surfaceMember>
<gml:Polygon>
<gml:exterior>
<gml:LinearRing>
<gml:posList>35.6770860260361 139.7363461064162 29.259999999999998 35.67711630663934 139.73645123900047 29.259999999999998 35.67720343900065 139.73641357321065 29.259999999999998 35.6771731584538 139.73630855099833 29.259999999999998 35.6770860260361 139.7363461064162 29.259999999999998</gml:posList>
</gml:LinearRing>
</gml:exterior>
</gml:Polygon>
</gml:surfaceMember>
</gml:CompositeSurface>
</gml:exterior>
</gml:Solid>
</bldg:lod1Solid>
<bldg:lod2Solid>
<gml:Solid srsName="http://www.opengis.net/def/crs/EPSG/0/6697" srsDimension="3">
<gml:exterior>
<gml:CompositeSurface>
<gml:surfaceMember xlink:href="#poly-f54d961b-3d26-45a4-b497-4cf18bcdca56"/>
<gml:surfaceMember xlink:href="#poly-595bd403-711f-456a-869b-943e51a6142e"/>
<gml:surfaceMember xlink:href="#poly-2becd653-9ce6-4c95-8455-d15c135d7f36"/>
<gml:surfaceMember xlink:href="#poly-2c1162a7-a473-40dc-a021-7e5fda81e426"/>
<gml:surfaceMember xlink:href="#poly-732897d7-953d-4f71-ae53-09287ccbd7e2"/>
<gml:surfaceMember xlink:href="#poly-3f169fdd-67a2-4822-a66d-e073b1589145"/>
<gml:surfaceMember xlink:href="#poly-791e39e9-6347-47cc-b73d-64303f3bcf1c"/>
<gml:surfaceMember xlink:href="#poly-494d8906-ffd7-462b-ad34-7d1e6cad4306"/>
<gml:surfaceMember xlink:href="#poly-de8b5197-e814-4a04-a7f0-4cdb018cf399"/>
<gml:surfaceMember xlink:href="#poly-ef739cff-9b7b-4a0c-9795-92de5779324e"/>
<gml:surfaceMember xlink:href="#poly-d3e5c43c-0867-4f0b-a8f5-ce1f94bb0d38"/>
<gml:surfaceMember xlink:href="#poly-87d869d4-aa4f-4cec-a7bc-3b5c33af5577"/>
<gml:surfaceMember xlink:href="#poly-c07e7ed7-9fff-4fb1-87a0-02bc549e65e7"/>
<gml:surfaceMember xlink:href="#poly-d3d3f3e8-da6c-42c2-85d3-d625d9424704"/>
</gml:CompositeSurface>
</gml:exterior>
</gml:Solid>
</bldg:lod2Solid>
<bldg:boundedBy>
<bldg:GroundSurface gml:id="surface-f54d961b-3d26-45a4-b497-4cf18bcdca56">
<bldg:lod2MultiSurface>
<gml:MultiSurface srsName="http://www.opengis.net/def/crs/EPSG/0/6697" srsDimension="3">
<gml:surfaceMember>
<gml:Polygon gml:id="poly-f54d961b-3d26-45a4-b497-4cf18bcdca56">
<gml:exterior>
<gml:LinearRing gml:id="linr-f54d961b-3d26-45a4-b497-4cf18bcdca56">
<gml:posList>35.67708602603608 139.73634610641622 10.016 35.677173158453776 139.73630855099833 10.016 35.677203439000635 139.73641357321063 10.016 35.67711630663935 139.73645123900044 10.016 35.67708602603608 139.73634610641622 10.016</gml:posList>
</gml:LinearRing>
</gml:exterior>
</gml:Polygon>
</gml:surfaceMember>
</gml:MultiSurface>
</bldg:lod2MultiSurface>
</bldg:GroundSurface>
</bldg:boundedBy>
<bldg:boundedBy>
<bldg:RoofSurface gml:id="surface-595bd403-711f-456a-869b-943e51a6142e">
<bldg:lod2MultiSurface>
<gml:MultiSurface srsName="http://www.opengis.net/def/crs/EPSG/0/6697" srsDimension="3">
<gml:surfaceMember>
<gml:Polygon gml:id="poly-595bd403-711f-456a-869b-943e51a6142e">
<gml:exterior>
<gml:LinearRing gml:id="linr-595bd403-711f-456a-869b-943e51a6142e">
<gml:posList>35.67711630663935 139.73645123900044 31.186 35.67711953592139 139.7364429828482 31.186 35.677092762473166 139.73635006420446 31.186 35.67708602603608 139.73634610641622 31.186 35.67711630663935 139.73645123900044 31.186</gml:posList>
</gml:LinearRing>
</gml:exterior>
</gml:Polygon>
</gml:surfaceMember>
</gml:MultiSurface>
</bldg:lod2MultiSurface>
</bldg:RoofSurface>
</bldg:boundedBy>
<bldg:boundedBy>
<bldg:RoofSurface gml:id="surface-2becd653-9ce6-4c95-8455-d15c135d7f36">
<bldg:lod2MultiSurface>
<gml:MultiSurface srsName="http://www.opengis.net/def/crs/EPSG/0/6697" srsDimension="3">
<gml:surfaceMember>
<gml:Polygon gml:id="poly-2becd653-9ce6-4c95-8455-d15c135d7f36">
<gml:exterior>
<gml:LinearRing gml:id="linr-2becd653-9ce6-4c95-8455-d15c135d7f36">
<gml:posList>35.67708602603608 139.73634610641622 31.186 35.677092762473166 139.73635006420446 31.186 35.67716993818581 139.7363167961034 31.186 35.677173158453776 139.73630855099833 31.186 35.67708602603608 139.73634610641622 31.186</gml:posList>
</gml:LinearRing>
</gml:exterior>
</gml:Polygon>
</gml:surfaceMember>
</gml:MultiSurface>
</bldg:lod2MultiSurface>
</bldg:RoofSurface>
</bldg:boundedBy>
<bldg:boundedBy>
<bldg:RoofSurface gml:id="surface-2c1162a7-a473-40dc-a021-7e5fda81e426">
<bldg:lod2MultiSurface>
<gml:MultiSurface srsName="http://www.opengis.net/def/crs/EPSG/0/6697" srsDimension="3">
<gml:surfaceMember>
<gml:Polygon gml:id="poly-2c1162a7-a473-40dc-a021-7e5fda81e426">
<gml:exterior>
<gml:LinearRing gml:id="linr-2c1162a7-a473-40dc-a021-7e5fda81e426">
<gml:posList>35.67719669355201 139.73640961542247 30.027 35.67716993818581 139.7363167961034 30.027 35.677092762473166 139.73635006420446 30.027 35.67711953592139 139.7364429828482 30.027 35.67719669355201 139.73640961542247 30.027</gml:posList>
</gml:LinearRing>
</gml:exterior>
</gml:Polygon>
</gml:surfaceMember>
</gml:MultiSurface>
</bldg:lod2MultiSurface>
</bldg:RoofSurface>
</bldg:boundedBy>
<bldg:boundedBy>
<bldg:RoofSurface gml:id="surface-732897d7-953d-4f71-ae53-09287ccbd7e2">
<bldg:lod2MultiSurface>
<gml:MultiSurface srsName="http://www.opengis.net/def/crs/EPSG/0/6697" srsDimension="3">
<gml:surfaceMember>
<gml:Polygon gml:id="poly-732897d7-953d-4f71-ae53-09287ccbd7e2">
<gml:exterior>
<gml:LinearRing gml:id="linr-732897d7-953d-4f71-ae53-09287ccbd7e2">
<gml:posList>35.677203439000635 139.73641357321063 31.186 35.67719669355201 139.73640961542247 31.186 35.67711953592139 139.7364429828482 31.186 35.67711630663935 139.73645123900044 31.186 35.677203439000635 139.73641357321063 31.186</gml:posList>
</gml:LinearRing>
</gml:exterior>
</gml:Polygon>
</gml:surfaceMember>
</gml:MultiSurface>
</bldg:lod2MultiSurface>
</bldg:RoofSurface>
</bldg:boundedBy>
<bldg:boundedBy>
<bldg:RoofSurface gml:id="surface-3f169fdd-67a2-4822-a66d-e073b1589145">
<bldg:lod2MultiSurface>
<gml:MultiSurface srsName="http://www.opengis.net/def/crs/EPSG/0/6697" srsDimension="3">
<gml:surfaceMember>
<gml:Polygon gml:id="poly-3f169fdd-67a2-4822-a66d-e073b1589145">
<gml:exterior>
<gml:LinearRing gml:id="linr-3f169fdd-67a2-4822-a66d-e073b1589145">
<gml:posList>35.677173158453776 139.73630855099833 31.186 35.67716993818581 139.7363167961034 31.186 35.67719669355201 139.73640961542247 31.186 35.677203439000635 139.73641357321063 31.186 35.677173158453776 139.73630855099833 31.186</gml:posList>
</gml:LinearRing>
</gml:exterior>
</gml:Polygon>
</gml:surfaceMember>
</gml:MultiSurface>
</bldg:lod2MultiSurface>
</bldg:RoofSurface>
</bldg:boundedBy>
<bldg:boundedBy>
<bldg:WallSurface gml:id="surface-791e39e9-6347-47cc-b73d-64303f3bcf1c">
<bldg:lod2MultiSurface>
<gml:MultiSurface srsName="http://www.opengis.net/def/crs/EPSG/0/6697" srsDimension="3">
<gml:surfaceMember>
<gml:Polygon gml:id="poly-791e39e9-6347-47cc-b73d-64303f3bcf1c">
<gml:exterior>
<gml:LinearRing gml:id="linr-791e39e9-6347-47cc-b73d-64303f3bcf1c">
<gml:posList>35.67708602603608 139.73634610641622 10.016 35.67711630663935 139.73645123900044 10.016 35.67711630663935 139.73645123900044 31.186 35.67708602603608 139.73634610641622 31.186 35.67708602603608 139.73634610641622 10.016</gml:posList>
</gml:LinearRing>
</gml:exterior>
</gml:Polygon>
</gml:surfaceMember>
</gml:MultiSurface>
</bldg:lod2MultiSurface>
</bldg:WallSurface>
</bldg:boundedBy>
<bldg:boundedBy>
<bldg:WallSurface gml:id="surface-494d8906-ffd7-462b-ad34-7d1e6cad4306">
<bldg:lod2MultiSurface>
<gml:MultiSurface srsName="http://www.opengis.net/def/crs/EPSG/0/6697" srsDimension="3">
<gml:surfaceMember>
<gml:Polygon gml:id="poly-494d8906-ffd7-462b-ad34-7d1e6cad4306">
<gml:exterior>
<gml:LinearRing gml:id="linr-494d8906-ffd7-462b-ad34-7d1e6cad4306">
<gml:posList>35.67711953592139 139.7364429828482 31.186 35.67711953592139 139.7364429828482 30.027 35.677092762473166 139.73635006420446 30.027 35.677092762473166 139.73635006420446 31.186 35.67711953592139 139.7364429828482 31.186</gml:posList>
</gml:LinearRing>
</gml:exterior>
</gml:Polygon>
</gml:surfaceMember>
</gml:MultiSurface>
</bldg:lod2MultiSurface>
</bldg:WallSurface>
</bldg:boundedBy>
<bldg:boundedBy>
<bldg:WallSurface gml:id="surface-de8b5197-e814-4a04-a7f0-4cdb018cf399">
<bldg:lod2MultiSurface>
<gml:MultiSurface srsName="http://www.opengis.net/def/crs/EPSG/0/6697" srsDimension="3">
<gml:surfaceMember>
<gml:Polygon gml:id="poly-de8b5197-e814-4a04-a7f0-4cdb018cf399">
<gml:exterior>
<gml:LinearRing gml:id="linr-de8b5197-e814-4a04-a7f0-4cdb018cf399">
<gml:posList>35.677173158453776 139.73630855099833 10.016 35.67708602603608 139.73634610641622 10.016 35.67708602603608 139.73634610641622 31.186 35.677173158453776 139.73630855099833 31.186 35.677173158453776 139.73630855099833 10.016</gml:posList>
</gml:LinearRing>
</gml:exterior>
</gml:Polygon>
</gml:surfaceMember>
</gml:MultiSurface>
</bldg:lod2MultiSurface>
</bldg:WallSurface>
</bldg:boundedBy>
<bldg:boundedBy>
<bldg:WallSurface gml:id="surface-ef739cff-9b7b-4a0c-9795-92de5779324e">
<bldg:lod2MultiSurface>
<gml:MultiSurface srsName="http://www.opengis.net/def/crs/EPSG/0/6697" srsDimension="3">
<gml:surfaceMember>
<gml:Polygon gml:id="poly-ef739cff-9b7b-4a0c-9795-92de5779324e">
<gml:exterior>
<gml:LinearRing gml:id="linr-ef739cff-9b7b-4a0c-9795-92de5779324e">
<gml:posList>35.677092762473166 139.73635006420446 31.186 35.677092762473166 139.73635006420446 30.027 35.67716993818581 139.7363167961034 30.027 35.67716993818581 139.7363167961034 31.186 35.677092762473166 139.73635006420446 31.186</gml:posList>
</gml:LinearRing>
</gml:exterior>
</gml:Polygon>
</gml:surfaceMember>
</gml:MultiSurface>
</bldg:lod2MultiSurface>
</bldg:WallSurface>
</bldg:boundedBy>
<bldg:boundedBy>
<bldg:WallSurface gml:id="surface-d3e5c43c-0867-4f0b-a8f5-ce1f94bb0d38">
<bldg:lod2MultiSurface>
<gml:MultiSurface srsName="http://www.opengis.net/def/crs/EPSG/0/6697" srsDimension="3">
<gml:surfaceMember>
<gml:Polygon gml:id="poly-d3e5c43c-0867-4f0b-a8f5-ce1f94bb0d38">
<gml:exterior>
<gml:LinearRing gml:id="linr-d3e5c43c-0867-4f0b-a8f5-ce1f94bb0d38">
<gml:posList>35.67719669355201 139.73640961542247 31.186 35.67719669355201 139.73640961542247 30.027 35.67711953592139 139.7364429828482 30.027 35.67711953592139 139.7364429828482 31.186 35.67719669355201 139.73640961542247 31.186</gml:posList>
</gml:LinearRing>
</gml:exterior>
</gml:Polygon>
</gml:surfaceMember>
</gml:MultiSurface>
</bldg:lod2MultiSurface>
</bldg:WallSurface>
</bldg:boundedBy>
<bldg:boundedBy>
<bldg:WallSurface gml:id="surface-87d869d4-aa4f-4cec-a7bc-3b5c33af5577">
<bldg:lod2MultiSurface>
<gml:MultiSurface srsName="http://www.opengis.net/def/crs/EPSG/0/6697" srsDimension="3">
<gml:surfaceMember>
<gml:Polygon gml:id="poly-87d869d4-aa4f-4cec-a7bc-3b5c33af5577">
<gml:exterior>
<gml:LinearRing gml:id="linr-87d869d4-aa4f-4cec-a7bc-3b5c33af5577">
<gml:posList>35.67711630663935 139.73645123900044 10.016 35.677203439000635 139.73641357321063 10.016 35.677203439000635 139.73641357321063 31.186 35.67711630663935 139.73645123900044 31.186 35.67711630663935 139.73645123900044 10.016</gml:posList>
</gml:LinearRing>
</gml:exterior>
</gml:Polygon>
</gml:surfaceMember>
</gml:MultiSurface>
</bldg:lod2MultiSurface>
</bldg:WallSurface>
</bldg:boundedBy>
<bldg:boundedBy>
<bldg:WallSurface gml:id="surface-c07e7ed7-9fff-4fb1-87a0-02bc549e65e7">
<bldg:lod2MultiSurface>
<gml:MultiSurface srsName="http://www.opengis.net/def/crs/EPSG/0/6697" srsDimension="3">
<gml:surfaceMember>
<gml:Polygon gml:id="poly-c07e7ed7-9fff-4fb1-87a0-02bc549e65e7">
<gml:exterior>
<gml:LinearRing gml:id="linr-c07e7ed7-9fff-4fb1-87a0-02bc549e65e7">
<gml:posList>35.67716993818581 139.7363167961034 31.186 35.67716993818581 139.7363167961034 30.027 35.67719669355201 139.73640961542247 30.027 35.67719669355201 139.73640961542247 31.186 35.67716993818581 139.7363167961034 31.186</gml:posList>
</gml:LinearRing>
</gml:exterior>
</gml:Polygon>
</gml:surfaceMember>
</gml:MultiSurface>
</bldg:lod2MultiSurface>
</bldg:WallSurface>
</bldg:boundedBy>
<bldg:boundedBy>
<bldg:WallSurface gml:id="surface-d3d3f3e8-da6c-42c2-85d3-d625d9424704">
<bldg:lod2MultiSurface>
<gml:MultiSurface srsName="http://www.opengis.net/def/crs/EPSG/0/6697" srsDimension="3">
<gml:surfaceMember>
<gml:Polygon gml:id="poly-d3d3f3e8-da6c-42c2-85d3-d625d9424704">
<gml:exterior>
<gml:LinearRing gml:id="linr-d3d3f3e8-da6c-42c2-85d3-d625d9424704">
<gml:posList>35.677203439000635 139.73641357321063 10.016 35.677173158453776 139.73630855099833 10.016 35.677173158453776 139.73630855099833 31.186 35.677203439000635 139.73641357321063 31.186 35.677203439000635 139.73641357321063 10.016</gml:posList>
</gml:LinearRing>
</gml:exterior>
</gml:Polygon>
</gml:surfaceMember>
</gml:MultiSurface>
</bldg:lod2MultiSurface>
</bldg:WallSurface>
</bldg:boundedBy>
<bldg:address>
<core:Address>
<core:xalAddress>
<xAL:AddressDetails>
<xAL:Country>
<xAL:CountryName>日本</xAL:CountryName>
<xAL:Locality>
<xAL:LocalityName Type="Town">東京都港区赤坂三丁目</xAL:LocalityName>
</xAL:Locality>
</xAL:Country>
</xAL:AddressDetails>
</core:xalAddress>
</core:Address>
</bldg:address>
<uro:buildingIDAttribute>
<uro:BuildingIDAttribute>
<uro:buildingID>13103-bldg-848</uro:buildingID>
<uro:prefecture codeSpace="../../codelists/Common_localPublicAuthorities.xml">13</uro:prefecture>
<uro:city codeSpace="../../codelists/Common_localPublicAuthorities.xml">13103</uro:city>
</uro:BuildingIDAttribute>
</uro:buildingIDAttribute>
<uro:buildingDetailAttribute>
<uro:BuildingDetailAttribute>
<uro:buildingRoofEdgeArea uom="m2">103.3833</uro:buildingRoofEdgeArea>
<uro:fireproofStructureType codeSpace="../../codelists/BuildingDetailAttribute_fireproofStructureType.xml">1001</uro:fireproofStructureType>
<uro:urbanPlanType codeSpace="../../codelists/Common_urbanPlanType.xml">21</uro:urbanPlanType>
<uro:areaClassificationType codeSpace="../../codelists/Common_areaClassificationType.xml">22</uro:areaClassificationType>
<uro:districtsAndZonesType codeSpace="../../codelists/Common_districtsAndZonesType.xml">10</uro:districtsAndZonesType>
<uro:landUseType codeSpace="../../codelists/Common_landUseType.xml">212</uro:landUseType>
<uro:detailedUsage codeSpace="../../codelists/BuildingDetailAttribute_detailedUsage.xml">1242</uro:detailedUsage>
<uro:specifiedBuildingCoverageRate>80</uro:specifiedBuildingCoverageRate>
<uro:specifiedFloorAreaRate>500</uro:specifiedFloorAreaRate>
<uro:surveyYear>2021</uro:surveyYear>
</uro:BuildingDetailAttribute>
</uro:buildingDetailAttribute>
<uro:bldgDisasterRiskAttribute>
<uro:RiverFloodingRiskAttribute>
<uro:description codeSpace="../../codelists/RiverFloodingRiskAttribute_description.xml">10</uro:description>
<uro:rank codeSpace="../../codelists/RiverFloodingRiskAttribute_rank.xml">1</uro:rank>
<uro:depth uom="m">0.04</uro:depth>
<uro:adminType codeSpace="../../codelists/RiverFloodingRiskAttribute_adminType.xml">2</uro:adminType>
<uro:scale codeSpace="../../codelists/RiverFloodingRiskAttribute_scale.xml">2</uro:scale>
</uro:RiverFloodingRiskAttribute>
</uro:bldgDisasterRiskAttribute>
<uro:bldgDataQualityAttribute>
<uro:DataQualityAttribute>
<uro:geometrySrcDescLod0 codeSpace="../../codelists/DataQualityAttribute_geometrySrcDesc.xml">000</uro:geometrySrcDescLod0>
<uro:geometrySrcDescLod1 codeSpace="../../codelists/DataQualityAttribute_geometrySrcDesc.xml">000</uro:geometrySrcDescLod1>
<uro:geometrySrcDescLod2 codeSpace="../../codelists/DataQualityAttribute_geometrySrcDesc.xml">000</uro:geometrySrcDescLod2>
<uro:geometrySrcDescLod3 codeSpace="../../codelists/DataQualityAttribute_geometrySrcDesc.xml">999</uro:geometrySrcDescLod3>
<uro:thematicSrcDesc codeSpace="../../codelists/DataQualityAttribute_thematicSrcDesc.xml">201</uro:thematicSrcDesc>
<uro:thematicSrcDesc codeSpace="../../codelists/DataQualityAttribute_thematicSrcDesc.xml">000</uro:thematicSrcDesc>
<uro:thematicSrcDesc codeSpace="../../codelists/DataQualityAttribute_thematicSrcDesc.xml">023</uro:thematicSrcDesc>
<uro:thematicSrcDesc codeSpace="../../codelists/DataQualityAttribute_thematicSrcDesc.xml">400</uro:thematicSrcDesc>
<uro:appearanceSrcDescLod2 codeSpace="../../codelists/DataQualityAttribute_appearanceSrcDesc.xml">1</uro:appearanceSrcDescLod2>
<uro:appearanceSrcDescLod3 codeSpace="../../codelists/DataQualityAttribute_appearanceSrcDesc.xml">99</uro:appearanceSrcDescLod3>
<uro:lodType codeSpace="../../codelists/Building_lodType.xml">2.2</uro:lodType>
<uro:lod1HeightType codeSpace="../../codelists/DataQualityAttribute_lod1HeightType.xml">2</uro:lod1HeightType>
<uro:publicSurveyDataQualityAttribute>
<uro:PublicSurveyDataQualityAttribute>
<uro:srcScaleLod0 codeSpace="../../codelists/PublicSurveyDataQualityAttribute_srcScale.xml">1</uro:srcScaleLod0>
<uro:srcScaleLod1 codeSpace="../../codelists/PublicSurveyDataQualityAttribute_srcScale.xml">1</uro:srcScaleLod1>
<uro:srcScaleLod2 codeSpace="../../codelists/PublicSurveyDataQualityAttribute_srcScale.xml">1</uro:srcScaleLod2>
<uro:publicSurveySrcDescLod0 codeSpace="../../codelists/PublicSurveyDataQualityAttribute_publicSurveySrcDesc.xml">023</uro:publicSurveySrcDescLod0>
<uro:publicSurveySrcDescLod1 codeSpace="../../codelists/PublicSurveyDataQualityAttribute_publicSurveySrcDesc.xml">023</uro:publicSurveySrcDescLod1>
<uro:publicSurveySrcDescLod2 codeSpace="../../codelists/PublicSurveyDataQualityAttribute_publicSurveySrcDesc.xml">012</uro:publicSurveySrcDescLod2>
</uro:PublicSurveyDataQualityAttribute>
</uro:publicSurveyDataQualityAttribute>
</uro:DataQualityAttribute>
</uro:bldgDataQualityAttribute>
<uro:bldgKeyValuePairAttribute>
<uro:KeyValuePairAttribute>
<uro:key codeSpace="../../codelists/KeyValuePairAttribute_key.xml">100</uro:key>
<uro:codeValue codeSpace="../../codelists/KeyValuePairAttribute_key100.xml">11</uro:codeValue>
</uro:KeyValuePairAttribute>
</uro:bldgKeyValuePairAttribute>
<uro:bldgKeyValuePairAttribute>
<uro:KeyValuePairAttribute>
<uro:key codeSpace="../../codelists/KeyValuePairAttribute_key.xml">101</uro:key>
<uro:codeValue codeSpace="../../codelists/KeyValuePairAttribute_key101.xml">1</uro:codeValue>
</uro:KeyValuePairAttribute>
</uro:bldgKeyValuePairAttribute>
<uro:bldgKeyValuePairAttribute>
<uro:KeyValuePairAttribute>
<uro:key codeSpace="../../codelists/KeyValuePairAttribute_key.xml">102</uro:key>
<uro:codeValue codeSpace="../../codelists/KeyValuePairAttribute_key102.xml">0</uro:codeValue>
</uro:KeyValuePairAttribute>
</uro:bldgKeyValuePairAttribute>
<uro:bldgKeyValuePairAttribute>
<uro:KeyValuePairAttribute>
<uro:key codeSpace="../../codelists/KeyValuePairAttribute_key.xml">103</uro:key>
<uro:codeValue codeSpace="../../codelists/KeyValuePairAttribute_key103.xml">0</uro:codeValue>
</uro:KeyValuePairAttribute>
</uro:bldgKeyValuePairAttribute>
<uro:bldgKeyValuePairAttribute>
<uro:KeyValuePairAttribute>
<uro:key codeSpace="../../codelists/KeyValuePairAttribute_key.xml">104</uro:key>
<uro:codeValue codeSpace="../../codelists/KeyValuePairAttribute_key104.xml">0</uro:codeValue>
</uro:KeyValuePairAttribute>
</uro:bldgKeyValuePairAttribute>
<uro:bldgKeyValuePairAttribute>
<uro:KeyValuePairAttribute>
<uro:key codeSpace="../../codelists/KeyValuePairAttribute_key.xml">105</uro:key>
<uro:codeValue codeSpace="../../codelists/KeyValuePairAttribute_key105.xml">9</uro:codeValue>
</uro:KeyValuePairAttribute>
</uro:bldgKeyValuePairAttribute>
<uro:bldgKeyValuePairAttribute>
<uro:KeyValuePairAttribute>
<uro:key codeSpace="../../codelists/KeyValuePairAttribute_key.xml">106</uro:key>
<uro:codeValue codeSpace="../../codelists/KeyValuePairAttribute_key106.xml">10</uro:codeValue>
</uro:KeyValuePairAttribute>
</uro:bldgKeyValuePairAttribute>
</bldg:Building>
</core:cityObjectMember>
<core:cityObjectMember>
<bldg:Building gml:id="bldg_c7142eda-a0e4-4663-b47c-23c3819a170d">
<core:creationDate>2024-03-15</core:creationDate>
<gen:stringAttribute name="延べ面積換算係数">
<gen:value>1.00</gen:value>
</gen:stringAttribute>
<gen:stringAttribute name="大字・町コード">
<gen:value>27</gen:value>
</gen:stringAttribute>
<gen:stringAttribute name="町・丁目コード">
<gen:value>1</gen:value>
</gen:stringAttribute>
<gen:stringAttribute name="13+区市町村コード+大字・町コード+町・丁目コード">
<gen:value>13103027001</gen:value>
</gen:stringAttribute>
<bldg:class codeSpace="../../codelists/Building_class.xml">3002</bldg:class>
<bldg:usage codeSpace="../../codelists/Building_usage.xml">412</bldg:usage>
<bldg:measuredHeight uom="m">158.7</bldg:measuredHeight>
<bldg:storeysAboveGround>30</bldg:storeysAboveGround>
<bldg:storeysBelowGround>0</bldg:storeysBelowGround>
<bldg:lod0RoofEdge>
<gml:MultiSurface srsName="http://www.opengis.net/def/crs/EPSG/0/6697" srsDimension="3">
<gml:surfaceMember>
<gml:Polygon>
<gml:exterior>
<gml:LinearRing>
<gml:posList>35.6776238077395 139.73526194073756 0 35.67796086096969 139.73496755960164 0 35.677712634087115 139.7345405558477 0 35.677375581798024 139.73483482739047 0 35.6776238077395 139.73526194073756 0</gml:posList>
</gml:LinearRing>
</gml:exterior>
</gml:Polygon>
</gml:surfaceMember>
</gml:MultiSurface>
</bldg:lod0RoofEdge>
<bldg:lod1Solid>
<gml:Solid srsName="http://www.opengis.net/def/crs/EPSG/0/6697" srsDimension="3">
<gml:exterior>
<gml:CompositeSurface>
<gml:surfaceMember>
<gml:Polygon>
<gml:exterior>
<gml:LinearRing>
<gml:posList>35.6776238077395 139.73526194073756 11.11 35.677375581798024 139.73483482739047 11.11 35.677712634087115 139.7345405558477 11.11 35.67796086096969 139.73496755960164 11.11 35.6776238077395 139.73526194073756 11.11</gml:posList>
</gml:LinearRing>
</gml:exterior>
</gml:Polygon>
</gml:surfaceMember>
<gml:surfaceMember>
<gml:Polygon>
<gml:exterior>
<gml:LinearRing>
<gml:posList>35.6776238077395 139.73526194073756 11.11 35.67796086096969 139.73496755960164 11.11 35.67796086096969 139.73496755960164 161.587 35.6776238077395 139.73526194073756 161.587 35.6776238077395 139.73526194073756 11.11</gml:posList>
</gml:LinearRing>
</gml:exterior>
</gml:Polygon>
</gml:surfaceMember>
<gml:surfaceMember>
<gml:Polygon>
<gml:exterior>
<gml:LinearRing>
<gml:posList>35.67796086096969 139.73496755960164 11.11 35.677712634087115 139.7345405558477 11.11 35.677712634087115 139.7345405558477 161.587 35.67796086096969 139.73496755960164 161.587 35.67796086096969 139.73496755960164 11.11</gml:posList>
</gml:LinearRing>
</gml:exterior>
</gml:Polygon>
</gml:surfaceMember>
<gml:surfaceMember>
<gml:Polygon>
<gml:exterior>
<gml:LinearRing>
<gml:posList>35.677712634087115 139.7345405558477 11.11 35.677375581798024 139.73483482739047 11.11 35.677375581798024 139.73483482739047 161.587 35.677712634087115 139.7345405558477 161.587 35.677712634087115 139.7345405558477 11.11</gml:posList>
</gml:LinearRing>
</gml:exterior>
</gml:Polygon>
</gml:surfaceMember>
<gml:surfaceMember>
<gml:Polygon>
<gml:exterior>
<gml:LinearRing>
<gml:posList>35.677375581798024 139.73483482739047 11.11 35.6776238077395 139.73526194073756 11.11 35.6776238077395 139.73526194073756 161.587 35.677375581798024 139.73483482739047 161.587 35.677375581798024 139.73483482739047 11.11</gml:posList>
</gml:LinearRing>
</gml:exterior>
</gml:Polygon>
</gml:surfaceMember>
<gml:surfaceMember>
<gml:Polygon>
<gml:exterior>
<gml:LinearRing>
<gml:posList>35.6776238077395 139.73526194073756 161.587 35.67796086096969 139.73496755960164 161.587 35.677712634087115 139.7345405558477 161.587 35.677375581798024 139.73483482739047 161.587 35.6776238077395 139.73526194073756 161.587</gml:posList>
</gml:LinearRing>
</gml:exterior>
</gml:Polygon>
</gml:surfaceMember>
</gml:CompositeSurface>
</gml:exterior>
</gml:Solid>
</bldg:lod1Solid>
<bldg:lod2Solid>
<gml:Solid srsName="http://www.opengis.net/def/crs/EPSG/0/6697" srsDimension="3">
<gml:exterior>
<gml:CompositeSurface>
<gml:surfaceMember xlink:href="#poly-48a93de3-f733-4f36-bcc6-de02c999fc41"/>
<gml:surfaceMember xlink:href="#poly-dec5e81c-8b19-48e8-be0b-0391efa2b68d"/>
<gml:surfaceMember xlink:href="#poly-da59f143-e89d-46f6-93c7-983e9cadd65e"/>
<gml:surfaceMember xlink:href="#poly-002030f3-9c28-462d-acf8-b69915f025f4"/>
<gml:surfaceMember xlink:href="#poly-d85f7733-7a6e-411e-8c79-cc6abae0de73"/>
<gml:surfaceMember xlink:href="#poly-14e78689-02c7-4ef4-be0e-0ba10dc24e19"/>
</gml:CompositeSurface>
</gml:exterior>
</gml:Solid>
</bldg:lod2Solid>
<bldg:boundedBy>
<bldg:GroundSurface gml:id="surface-48a93de3-f733-4f36-bcc6-de02c999fc41">
<bldg:lod2MultiSurface>
<gml:MultiSurface srsName="http://www.opengis.net/def/crs/EPSG/0/6697" srsDimension="3">
<gml:surfaceMember>
<gml:Polygon gml:id="poly-48a93de3-f733-4f36-bcc6-de02c999fc41">
<gml:exterior>
<gml:LinearRing gml:id="linr-48a93de3-f733-4f36-bcc6-de02c999fc41">
<gml:posList>35.677712634087094 139.7345405558477 11.11 35.67796086096969 139.7349675596016 11.11 35.67762380773951 139.73526194073756 11.11 35.67737558179803 139.73483482739047 11.11 35.677712634087094 139.7345405558477 11.11</gml:posList>
</gml:LinearRing>
</gml:exterior>
</gml:Polygon>
</gml:surfaceMember>
</gml:MultiSurface>
</bldg:lod2MultiSurface>
</bldg:GroundSurface>
</bldg:boundedBy>
<bldg:boundedBy>
<bldg:RoofSurface gml:id="surface-dec5e81c-8b19-48e8-be0b-0391efa2b68d">
<bldg:lod2MultiSurface>
<gml:MultiSurface srsName="http://www.opengis.net/def/crs/EPSG/0/6697" srsDimension="3">
<gml:surfaceMember>
<gml:Polygon gml:id="poly-dec5e81c-8b19-48e8-be0b-0391efa2b68d">
<gml:exterior>
<gml:LinearRing gml:id="linr-dec5e81c-8b19-48e8-be0b-0391efa2b68d">
<gml:posList>35.67796086096969 139.7349675596016 169.8 35.677712634087094 139.7345405558477 169.8 35.67737558179803 139.73483482739047 169.8 35.67762380773951 139.73526194073756 169.8 35.67796086096969 139.7349675596016 169.8</gml:posList>
</gml:LinearRing>
</gml:exterior>
</gml:Polygon>
</gml:surfaceMember>
</gml:MultiSurface>
</bldg:lod2MultiSurface>
</bldg:RoofSurface>
</bldg:boundedBy>
<bldg:boundedBy>
<bldg:WallSurface gml:id="surface-da59f143-e89d-46f6-93c7-983e9cadd65e">
<bldg:lod2MultiSurface>
<gml:MultiSurface srsName="http://www.opengis.net/def/crs/EPSG/0/6697" srsDimension="3">
<gml:surfaceMember>
<gml:Polygon gml:id="poly-da59f143-e89d-46f6-93c7-983e9cadd65e">
<gml:exterior>
<gml:LinearRing gml:id="linr-da59f143-e89d-46f6-93c7-983e9cadd65e">
<gml:posList>35.677712634087094 139.7345405558477 11.11 35.67737558179803 139.73483482739047 11.11 35.67737558179803 139.73483482739047 169.8 35.677712634087094 139.7345405558477 169.8 35.677712634087094 139.7345405558477 11.11</gml:posList>
</gml:LinearRing>
</gml:exterior>
</gml:Polygon>
</gml:surfaceMember>
</gml:MultiSurface>
</bldg:lod2MultiSurface>
</bldg:WallSurface>
</bldg:boundedBy>
<bldg:boundedBy>
<bldg:WallSurface gml:id="surface-002030f3-9c28-462d-acf8-b69915f025f4">
<bldg:lod2MultiSurface>
<gml:MultiSurface srsName="http://www.opengis.net/def/crs/EPSG/0/6697" srsDimension="3">
<gml:surfaceMember>
<gml:Polygon gml:id="poly-002030f3-9c28-462d-acf8-b69915f025f4">
<gml:exterior>
<gml:LinearRing gml:id="linr-002030f3-9c28-462d-acf8-b69915f025f4">
<gml:posList>35.67796086096969 139.7349675596016 11.11 35.677712634087094 139.7345405558477 11.11 35.677712634087094 139.7345405558477 169.8 35.67796086096969 139.7349675596016 169.8 35.67796086096969 139.7349675596016 11.11</gml:posList>
</gml:LinearRing>
</gml:exterior>
</gml:Polygon>
</gml:surfaceMember>
</gml:MultiSurface>
</bldg:lod2MultiSurface>
</bldg:WallSurface>
</bldg:boundedBy>
<bldg:boundedBy>
<bldg:WallSurface gml:id="surface-d85f7733-7a6e-411e-8c79-cc6abae0de73">
<bldg:lod2MultiSurface>
<gml:MultiSurface srsName="http://www.opengis.net/def/crs/EPSG/0/6697" srsDimension="3">
<gml:surfaceMember>
<gml:Polygon gml:id="poly-d85f7733-7a6e-411e-8c79-cc6abae0de73">
<gml:exterior>
<gml:LinearRing gml:id="linr-d85f7733-7a6e-411e-8c79-cc6abae0de73">
<gml:posList>35.67737558179803 139.73483482739047 11.11 35.67762380773951 139.73526194073756 11.11 35.67762380773951 139.73526194073756 169.8 35.67737558179803 139.73483482739047 169.8 35.67737558179803 139.73483482739047 11.11</gml:posList>
</gml:LinearRing>
</gml:exterior>
</gml:Polygon>
</gml:surfaceMember>
</gml:MultiSurface>
</bldg:lod2MultiSurface>
</bldg:WallSurface>
</bldg:boundedBy>
<bldg:boundedBy>
<bldg:WallSurface gml:id="surface-14e78689-02c7-4ef4-be0e-0ba10dc24e19">
<bldg:lod2MultiSurface>
<gml:MultiSurface srsName="http://www.opengis.net/def/crs/EPSG/0/6697" srsDimension="3">
<gml:surfaceMember>
<gml:Polygon gml:id="poly-14e78689-02c7-4ef4-be0e-0ba10dc24e19">
<gml:exterior>
<gml:LinearRing gml:id="linr-14e78689-02c7-4ef4-be0e-0ba10dc24e19">
<gml:posList>35.67762380773951 139.73526194073756 11.11 35.67796086096969 139.7349675596016 11.11 35.67796086096969 139.7349675596016 169.8 35.67762380773951 139.73526194073756 169.8 35.67762380773951 139.73526194073756 11.11</gml:posList>
</gml:LinearRing>
</gml:exterior>
</gml:Polygon>
</gml:surfaceMember>
</gml:MultiSurface>
</bldg:lod2MultiSurface>
</bldg:WallSurface>
</bldg:boundedBy>
<bldg:address>
<core:Address>
<core:xalAddress>
<xAL:AddressDetails>
<xAL:Country>
<xAL:CountryName>日本</xAL:CountryName>
<xAL:Locality>
<xAL:LocalityName Type="Town">東京都港区元赤坂一丁目</xAL:LocalityName>
</xAL:Locality>
</xAL:Country>
</xAL:AddressDetails>
</core:xalAddress>
</core:Address>
</bldg:address>
<uro:buildingIDAttribute>
<uro:BuildingIDAttribute>
<uro:buildingID>13103-bldg-32045</uro:buildingID>
<uro:prefecture codeSpace="../../codelists/Common_localPublicAuthorities.xml">13</uro:prefecture>
<uro:city codeSpace="../../codelists/Common_localPublicAuthorities.xml">13103</uro:city>
</uro:BuildingIDAttribute>
</uro:buildingIDAttribute>
<uro:buildingDetailAttribute>
<uro:BuildingDetailAttribute>
<uro:buildingRoofEdgeArea uom="m2">1809.84755</uro:buildingRoofEdgeArea>
<uro:fireproofStructureType codeSpace="../../codelists/BuildingDetailAttribute_fireproofStructureType.xml">1001</uro:fireproofStructureType>
<uro:urbanPlanType codeSpace="../../codelists/Common_urbanPlanType.xml">21</uro:urbanPlanType>
<uro:areaClassificationType codeSpace="../../codelists/Common_areaClassificationType.xml">22</uro:areaClassificationType>
<uro:districtsAndZonesType codeSpace="../../codelists/Common_districtsAndZonesType.xml">10</uro:districtsAndZonesType>
<uro:landUseType codeSpace="../../codelists/Common_landUseType.xml">211</uro:landUseType>
<uro:detailedUsage codeSpace="../../codelists/BuildingDetailAttribute_detailedUsage.xml">1320</uro:detailedUsage>
<uro:specifiedBuildingCoverageRate>80</uro:specifiedBuildingCoverageRate>
<uro:specifiedFloorAreaRate>700</uro:specifiedFloorAreaRate>
<uro:surveyYear>2021</uro:surveyYear>
</uro:BuildingDetailAttribute>
</uro:buildingDetailAttribute>
<uro:bldgDisasterRiskAttribute>
<uro:RiverFloodingRiskAttribute>
<uro:description codeSpace="../../codelists/RiverFloodingRiskAttribute_description.xml">10</uro:description>
<uro:rank codeSpace="../../codelists/RiverFloodingRiskAttribute_rank.xml">1</uro:rank>
<uro:depth uom="m">0.03</uro:depth>
<uro:adminType codeSpace="../../codelists/RiverFloodingRiskAttribute_adminType.xml">2</uro:adminType>
<uro:scale codeSpace="../../codelists/RiverFloodingRiskAttribute_scale.xml">2</uro:scale>
</uro:RiverFloodingRiskAttribute>
</uro:bldgDisasterRiskAttribute>
<uro:bldgDataQualityAttribute>
<uro:DataQualityAttribute>
<uro:geometrySrcDescLod0 codeSpace="../../codelists/DataQualityAttribute_geometrySrcDesc.xml">000</uro:geometrySrcDescLod0>
<uro:geometrySrcDescLod1 codeSpace="../../codelists/DataQualityAttribute_geometrySrcDesc.xml">000</uro:geometrySrcDescLod1>
<uro:geometrySrcDescLod2 codeSpace="../../codelists/DataQualityAttribute_geometrySrcDesc.xml">000</uro:geometrySrcDescLod2>
<uro:geometrySrcDescLod3 codeSpace="../../codelists/DataQualityAttribute_geometrySrcDesc.xml">999</uro:geometrySrcDescLod3>
<uro:thematicSrcDesc codeSpace="../../codelists/DataQualityAttribute_thematicSrcDesc.xml">201</uro:thematicSrcDesc>
<uro:thematicSrcDesc codeSpace="../../codelists/DataQualityAttribute_thematicSrcDesc.xml">000</uro:thematicSrcDesc>
<uro:thematicSrcDesc codeSpace="../../codelists/DataQualityAttribute_thematicSrcDesc.xml">023</uro:thematicSrcDesc>
<uro:thematicSrcDesc codeSpace="../../codelists/DataQualityAttribute_thematicSrcDesc.xml">400</uro:thematicSrcDesc>
<uro:appearanceSrcDescLod2 codeSpace="../../codelists/DataQualityAttribute_appearanceSrcDesc.xml">1</uro:appearanceSrcDescLod2>
<uro:appearanceSrcDescLod3 codeSpace="../../codelists/DataQualityAttribute_appearanceSrcDesc.xml">99</uro:appearanceSrcDescLod3>
<uro:lodType codeSpace="../../codelists/Building_lodType.xml">2.0</uro:lodType>
<uro:lod1HeightType codeSpace="../../codelists/DataQualityAttribute_lod1HeightType.xml">2</uro:lod1HeightType>
<uro:publicSurveyDataQualityAttribute>
<uro:PublicSurveyDataQualityAttribute>
<uro:srcScaleLod0 codeSpace="../../codelists/PublicSurveyDataQualityAttribute_srcScale.xml">1</uro:srcScaleLod0>
<uro:srcScaleLod1 codeSpace="../../codelists/PublicSurveyDataQualityAttribute_srcScale.xml">1</uro:srcScaleLod1>
<uro:srcScaleLod2 codeSpace="../../codelists/PublicSurveyDataQualityAttribute_srcScale.xml">1</uro:srcScaleLod2>
<uro:publicSurveySrcDescLod0 codeSpace="../../codelists/PublicSurveyDataQualityAttribute_publicSurveySrcDesc.xml">023</uro:publicSurveySrcDescLod0>
<uro:publicSurveySrcDescLod1 codeSpace="../../codelists/PublicSurveyDataQualityAttribute_publicSurveySrcDesc.xml">023</uro:publicSurveySrcDescLod1>
<uro:publicSurveySrcDescLod2 codeSpace="../../codelists/PublicSurveyDataQualityAttribute_publicSurveySrcDesc.xml">012</uro:publicSurveySrcDescLod2>
</uro:PublicSurveyDataQualityAttribute>
</uro:publicSurveyDataQualityAttribute>
</uro:DataQualityAttribute>
</uro:bldgDataQualityAttribute>
<uro:bldgKeyValuePairAttribute>
<uro:KeyValuePairAttribute>
<uro:key codeSpace="../../codelists/KeyValuePairAttribute_key.xml">100</uro:key>
<uro:codeValue codeSpace="../../codelists/KeyValuePairAttribute_key100.xml">11</uro:codeValue>
</uro:KeyValuePairAttribute>
</uro:bldgKeyValuePairAttribute>
<uro:bldgKeyValuePairAttribute>
<uro:KeyValuePairAttribute>
<uro:key codeSpace="../../codelists/KeyValuePairAttribute_key.xml">101</uro:key>
<uro:codeValue codeSpace="../../codelists/KeyValuePairAttribute_key101.xml">1</uro:codeValue>
</uro:KeyValuePairAttribute>
</uro:bldgKeyValuePairAttribute>
<uro:bldgKeyValuePairAttribute>
<uro:KeyValuePairAttribute>
<uro:key codeSpace="../../codelists/KeyValuePairAttribute_key.xml">102</uro:key>
<uro:codeValue codeSpace="../../codelists/KeyValuePairAttribute_key102.xml">0</uro:codeValue>
</uro:KeyValuePairAttribute>
</uro:bldgKeyValuePairAttribute>
<uro:bldgKeyValuePairAttribute>
<uro:KeyValuePairAttribute>
<uro:key codeSpace="../../codelists/KeyValuePairAttribute_key.xml">103</uro:key>
<uro:codeValue codeSpace="../../codelists/KeyValuePairAttribute_key103.xml">0</uro:codeValue>
</uro:KeyValuePairAttribute>
</uro:bldgKeyValuePairAttribute>
<uro:bldgKeyValuePairAttribute>
<uro:KeyValuePairAttribute>
<uro:key codeSpace="../../codelists/KeyValuePairAttribute_key.xml">104</uro:key>
<uro:codeValue codeSpace="../../codelists/KeyValuePairAttribute_key104.xml">0</uro:codeValue>
</uro:KeyValuePairAttribute>
</uro:bldgKeyValuePairAttribute>
<uro:bldgKeyValuePairAttribute>
<uro:KeyValuePairAttribute>
<uro:key codeSpace="../../codelists/KeyValuePairAttribute_key.xml">105</uro:key>
<uro:codeValue codeSpace="../../codelists/KeyValuePairAttribute_key105.xml">9</uro:codeValue>
</uro:KeyValuePairAttribute>
</uro:bldgKeyValuePairAttribute>
<uro:bldgKeyValuePairAttribute>
<uro:KeyValuePairAttribute>
<uro:key codeSpace="../../codelists/KeyValuePairAttribute_key.xml">106</uro:key>
<uro:codeValue codeSpace="../../codelists/KeyValuePairAttribute_key106.xml">10</uro:codeValue>
</uro:KeyValuePairAttribute>
</uro:bldgKeyValuePairAttribute>
</bldg:Building>
</core:cityObjectMember>
<core:cityObjectMember>
<bldg:Building gml:id="bldg_fb14be3f-f9c9-4505-8d78-a821d26d09f3">
<core:creationDate>2024-03-15</core:creationDate>
<gen:stringAttribute name="延べ面積換算係数">
<gen:value>1.00</gen:value>
</gen:stringAttribute>
<gen:stringAttribute name="大字・町コード">
<gen:value>35</gen:value>
</gen:stringAttribute>
<gen:stringAttribute name="13+区市町村コード+大字・町コード+町・丁目コード">
<gen:value>13101035000</gen:value>
</gen:stringAttribute>
<gen:stringAttribute name="地区計画">
<gen:value>紀尾井町地区</gen:value>
</gen:stringAttribute>
<bldg:class codeSpace="../../codelists/Building_class.xml">3002</bldg:class>
<bldg:usage codeSpace="../../codelists/Building_usage.xml">401</bldg:usage>
<bldg:measuredHeight uom="m">48.3</bldg:measuredHeight>
<bldg:storeysAboveGround>9</bldg:storeysAboveGround>
<bldg:storeysBelowGround>0</bldg:storeysBelowGround>
<bldg:lod0RoofEdge>
<gml:MultiSurface srsName="http://www.opengis.net/def/crs/EPSG/0/6697" srsDimension="3">
<gml:surfaceMember>
<gml:Polygon>
<gml:exterior>
<gml:LinearRing>
<gml:posList>35.68246284413516 139.73764292346257 0 35.68256938505984 139.73764147049812 0 35.68272090330927 139.7376386380686 0 35.682717668366415 139.73742464295717 0 35.68273686720259 139.73742417806247 0 35.68273601168758 139.7373686078377 0 35.68271708326276 139.73736907242193 0 35.6827166117045 139.73734288932312 0 35.68264297098059 139.73734452424046 0 35.6826424932493 139.73731060760912 0 35.68235018394867 139.73731736562968 0 35.68235066114947 139.73735061926348 0 35.68228396088497 139.73735213537432 0 35.68228377303609 139.73734263440565 0 35.68225529017173 139.73734322091588 0 35.68225671899713 139.73743955685654 0 35.6822796133655 139.73743897706746 0 35.6822827544566 139.7376483310041 0 35.68246284413516 139.73764292346257 0</gml:posList>
</gml:LinearRing>
</gml:exterior>
</gml:Polygon>
</gml:surfaceMember>
</gml:MultiSurface>
</bldg:lod0RoofEdge>
<bldg:lod1Solid>
<gml:Solid srsName="http://www.opengis.net/def/crs/EPSG/0/6697" srsDimension="3">
<gml:exterior>
<gml:CompositeSurface>
<gml:surfaceMember>
<gml:Polygon>
<gml:exterior>
<gml:LinearRing>
<gml:posList>35.68246284413516 139.73764292346257 28.518156 35.6822827544566 139.7376483310041 28.518156 35.6822796133655 139.73743897706746 28.518156 35.68225671899713 139.73743955685654 28.518156 35.68225529017173 139.73734322091588 28.518156 35.68228377303609 139.73734263440565 28.518156 35.68228396088497 139.73735213537432 28.518156 35.68235066114947 139.73735061926348 28.518156 35.68235018394867 139.73731736562968 28.518156 35.6826424932493 139.73731060760912 28.518156 35.68264297098059 139.73734452424046 28.518156 35.6827166117045 139.73734288932312 28.518156 35.68271708326276 139.73736907242193 28.518156 35.68273601168758 139.7373686078377 28.518156 35.68273686720259 139.73742417806247 28.518156 35.682717668366415 139.73742464295717 28.518156 35.68272090330927 139.7376386380686 28.518156 35.68256938505984 139.73764147049812 28.518156 35.68246284413516 139.73764292346257 28.518156</gml:posList>
</gml:LinearRing>
</gml:exterior>
</gml:Polygon>
</gml:surfaceMember>
<gml:surfaceMember>
<gml:Polygon>
<gml:exterior>
<gml:LinearRing>
<gml:posList>35.68246284413516 139.73764292346257 28.518156 35.68256938505984 139.73764147049812 28.518156 35.68256938505984 139.73764147049812 61.83 35.68246284413516 139.73764292346257 61.83 35.68246284413516 139.73764292346257 28.518156</gml:posList>
</gml:LinearRing>
</gml:exterior>
</gml:Polygon>
</gml:surfaceMember>
<gml:surfaceMember>
<gml:Polygon>
<gml:exterior>
<gml:LinearRing>
<gml:posList>35.68256938505984 139.73764147049812 28.518156 35.68272090330927 139.7376386380686 28.518156 35.68272090330927 139.7376386380686 61.83 35.68256938505984 139.73764147049812 61.83 35.68256938505984 139.73764147049812 28.518156</gml:posList>
</gml:LinearRing>
</gml:exterior>
</gml:Polygon>
</gml:surfaceMember>
<gml:surfaceMember>
<gml:Polygon>
<gml:exterior>
<gml:LinearRing>
<gml:posList>35.68272090330927 139.7376386380686 28.518156 35.682717668366415 139.73742464295717 28.518156 35.682717668366415 139.73742464295717 61.83 35.68272090330927 139.7376386380686 61.83 35.68272090330927 139.7376386380686 28.518156</gml:posList>
</gml:LinearRing>
</gml:exterior>
</gml:Polygon>
</gml:surfaceMember>
<gml:surfaceMember>
<gml:Polygon>
<gml:exterior>
<gml:LinearRing>
<gml:posList>35.682717668366415 139.73742464295717 28.518156 35.68273686720259 139.73742417806247 28.518156 35.68273686720259 139.73742417806247 61.83 35.682717668366415 139.73742464295717 61.83 35.682717668366415 139.73742464295717 28.518156</gml:posList>
</gml:LinearRing>
</gml:exterior>
</gml:Polygon>
</gml:surfaceMember>
<gml:surfaceMember>
<gml:Polygon>
<gml:exterior>
<gml:LinearRing>
<gml:posList>35.68273686720259 139.73742417806247 28.518156 35.68273601168758 139.7373686078377 28.518156 35.68273601168758 139.7373686078377 61.83 35.68273686720259 139.73742417806247 61.83 35.68273686720259 139.73742417806247 28.518156</gml:posList>
</gml:LinearRing>
</gml:exterior>
</gml:Polygon>
</gml:surfaceMember>
<gml:surfaceMember>
<gml:Polygon>
<gml:exterior>
<gml:LinearRing>
<gml:posList>35.68273601168758 139.7373686078377 28.518156 35.68271708326276 139.73736907242193 28.518156 35.68271708326276 139.73736907242193 61.83 35.68273601168758 139.7373686078377 61.83 35.68273601168758 139.7373686078377 28.518156</gml:posList>
</gml:LinearRing>
</gml:exterior>
</gml:Polygon>
</gml:surfaceMember>
<gml:surfaceMember>
<gml:Polygon>
<gml:exterior>
<gml:LinearRing>
<gml:posList>35.68271708326276 139.73736907242193 28.518156 35.6827166117045 139.73734288932312 28.518156 35.6827166117045 139.73734288932312 61.83 35.68271708326276 139.73736907242193 61.83 35.68271708326276 139.73736907242193 28.518156</gml:posList>
</gml:LinearRing>
</gml:exterior>
</gml:Polygon>
</gml:surfaceMember>
<gml:surfaceMember>
<gml:Polygon>
<gml:exterior>
<gml:LinearRing>
<gml:posList>35.6827166117045 139.73734288932312 28.518156 35.68264297098059 139.73734452424046 28.518156 35.68264297098059 139.73734452424046 61.83 35.6827166117045 139.73734288932312 61.83 35.6827166117045 139.73734288932312 28.518156</gml:posList>
</gml:LinearRing>
</gml:exterior>
</gml:Polygon>
</gml:surfaceMember>
<gml:surfaceMember>
<gml:Polygon>
<gml:exterior>
<gml:LinearRing>
<gml:posList>35.68264297098059 139.73734452424046 28.518156 35.6826424932493 139.73731060760912 28.518156 35.6826424932493 139.73731060760912 61.83 35.68264297098059 139.73734452424046 61.83 35.68264297098059 139.73734452424046 28.518156</gml:posList>
</gml:LinearRing>
</gml:exterior>
</gml:Polygon>
</gml:surfaceMember>
<gml:surfaceMember>
<gml:Polygon>
<gml:exterior>
<gml:LinearRing>
<gml:posList>35.6826424932493 139.73731060760912 28.518156 35.68235018394867 139.73731736562968 28.518156 35.68235018394867 139.73731736562968 61.83 35.6826424932493 139.73731060760912 61.83 35.6826424932493 139.73731060760912 28.518156</gml:posList>
</gml:LinearRing>
</gml:exterior>
</gml:Polygon>
</gml:surfaceMember>
<gml:surfaceMember>
<gml:Polygon>
<gml:exterior>
<gml:LinearRing>
<gml:posList>35.68235018394867 139.73731736562968 28.518156 35.68235066114947 139.73735061926348 28.518156 35.68235066114947 139.73735061926348 61.83 35.68235018394867 139.73731736562968 61.83 35.68235018394867 139.73731736562968 28.518156</gml:posList>
</gml:LinearRing>
</gml:exterior>
</gml:Polygon>
</gml:surfaceMember>
<gml:surfaceMember>
<gml:Polygon>
<gml:exterior>
<gml:LinearRing>
<gml:posList>35.68235066114947 139.73735061926348 28.518156 35.68228396088497 139.73735213537432 28.518156 35.68228396088497 139.73735213537432 61.83 35.68235066114947 139.73735061926348 61.83 35.68235066114947 139.73735061926348 28.518156</gml:posList>
</gml:LinearRing>
</gml:exterior>
</gml:Polygon>
</gml:surfaceMember>
<gml:surfaceMember>
<gml:Polygon>
<gml:exterior>
<gml:LinearRing>
<gml:posList>35.68228396088497 139.73735213537432 28.518156 35.68228377303609 139.73734263440565 28.518156 35.68228377303609 139.73734263440565 61.83 35.68228396088497 139.73735213537432 61.83 35.68228396088497 139.73735213537432 28.518156</gml:posList>
</gml:LinearRing>
</gml:exterior>
</gml:Polygon>
</gml:surfaceMember>
<gml:surfaceMember>
<gml:Polygon>
<gml:exterior>
<gml:LinearRing>
<gml:posList>35.68228377303609 139.73734263440565 28.518156 35.68225529017173 139.73734322091588 28.518156 35.68225529017173 139.73734322091588 61.83 35.68228377303609 139.73734263440565 61.83 35.68228377303609 139.73734263440565 28.518156</gml:posList>
</gml:LinearRing>
</gml:exterior>
</gml:Polygon>
</gml:surfaceMember>
<gml:surfaceMember>
<gml:Polygon>
<gml:exterior>
<gml:LinearRing>
<gml:posList>35.68225529017173 139.73734322091588 28.518156 35.68225671899713 139.73743955685654 28.518156 35.68225671899713 139.73743955685654 61.83 35.68225529017173 139.73734322091588 61.83 35.68225529017173 139.73734322091588 28.518156</gml:posList>
</gml:LinearRing>
</gml:exterior>
</gml:Polygon>
</gml:surfaceMember>
<gml:surfaceMember>
<gml:Polygon>
<gml:exterior>
<gml:LinearRing>
<gml:posList>35.68225671899713 139.73743955685654 28.518156 35.6822796133655 139.73743897706746 28.518156 35.6822796133655 139.73743897706746 61.83 35.68225671899713 139.73743955685654 61.83 35.68225671899713 139.73743955685654 28.518156</gml:posList>
</gml:LinearRing>
</gml:exterior>
</gml:Polygon>
</gml:surfaceMember>
<gml:surfaceMember>
<gml:Polygon>
<gml:exterior>
<gml:LinearRing>
<gml:posList>35.6822796133655 139.73743897706746 28.518156 35.6822827544566 139.7376483310041 28.518156 35.6822827544566 139.7376483310041 61.83 35.6822796133655 139.73743897706746 61.83 35.6822796133655 139.73743897706746 28.518156</gml:posList>
</gml:LinearRing>
</gml:exterior>
</gml:Polygon>
</gml:surfaceMember>
<gml:surfaceMember>
<gml:Polygon>
<gml:exterior>
<gml:LinearRing>
<gml:posList>35.6822827544566 139.7376483310041 28.518156 35.68246284413516 139.73764292346257 28.518156 35.68246284413516 139.73764292346257 61.83 35.6822827544566 139.7376483310041 61.83 35.6822827544566 139.7376483310041 28.518156</gml:posList>
</gml:LinearRing>
</gml:exterior>
</gml:Polygon>
</gml:surfaceMember>
<gml:surfaceMember>
<gml:Polygon>
<gml:exterior>
<gml:LinearRing>
<gml:posList>35.68246284413516 139.73764292346257 61.83 35.68256938505984 139.73764147049812 61.83 35.68272090330927 139.7376386380686 61.83 35.682717668366415 139.73742464295717 61.83 35.68273686720259 139.73742417806247 61.83 35.68273601168758 139.7373686078377 61.83 35.68271708326276 139.73736907242193 61.83 35.6827166117045 139.73734288932312 61.83 35.68264297098059 139.73734452424046 61.83 35.6826424932493 139.73731060760912 61.83 35.68235018394867 139.73731736562968 61.83 35.68235066114947 139.73735061926348 61.83 35.68228396088497 139.73735213537432 61.83 35.68228377303609 139.73734263440565 61.83 35.68225529017173 139.73734322091588 61.83 35.68225671899713 139.73743955685654 61.83 35.6822796133655 139.73743897706746 61.83 35.6822827544566 139.7376483310041 61.83 35.68246284413516 139.73764292346257 61.83</gml:posList>
</gml:LinearRing>
</gml:exterior>
</gml:Polygon>
</gml:surfaceMember>
</gml:CompositeSurface>
</gml:exterior>
</gml:Solid>
</bldg:lod1Solid>
<bldg:address>
<core:Address>
<core:xalAddress>
<xAL:AddressDetails>
<xAL:Country>
<xAL:CountryName>日本</xAL:CountryName>
<xAL:Locality>
<xAL:LocalityName Type="Town">東京都千代田区紀尾井町</xAL:LocalityName>
</xAL:Locality>
</xAL:Country>
</xAL:AddressDetails>
</core:xalAddress>
</core:Address>
</bldg:address>
<uro:buildingIDAttribute>
<uro:BuildingIDAttribute>
<uro:buildingID>13101-bldg-5078</uro:buildingID>
<uro:prefecture codeSpace="../../codelists/Common_localPublicAuthorities.xml">13</uro:prefecture>
<uro:city codeSpace="../../codelists/Common_localPublicAuthorities.xml">13101</uro:city>
</uro:BuildingIDAttribute>
</uro:buildingIDAttribute>
<uro:buildingDetailAttribute>
<uro:BuildingDetailAttribute>
<uro:buildingRoofEdgeArea uom="m2">1431.72875</uro:buildingRoofEdgeArea>
<uro:fireproofStructureType codeSpace="../../codelists/BuildingDetailAttribute_fireproofStructureType.xml">1001</uro:fireproofStructureType>
<uro:urbanPlanType codeSpace="../../codelists/Common_urbanPlanType.xml">21</uro:urbanPlanType>
<uro:areaClassificationType codeSpace="../../codelists/Common_areaClassificationType.xml">22</uro:areaClassificationType>
<uro:districtsAndZonesType codeSpace="../../codelists/Common_districtsAndZonesType.xml">6</uro:districtsAndZonesType>
<uro:landUseType codeSpace="../../codelists/Common_landUseType.xml">212</uro:landUseType>
<uro:detailedUsage codeSpace="../../codelists/BuildingDetailAttribute_detailedUsage.xml">1210</uro:detailedUsage>
<uro:specifiedBuildingCoverageRate>60</uro:specifiedBuildingCoverageRate>
<uro:specifiedFloorAreaRate>400</uro:specifiedFloorAreaRate>
<uro:surveyYear>2021</uro:surveyYear>
</uro:BuildingDetailAttribute>
</uro:buildingDetailAttribute>
<uro:bldgDisasterRiskAttribute>
<uro:RiverFloodingRiskAttribute>
<uro:description codeSpace="../../codelists/RiverFloodingRiskAttribute_description.xml">10</uro:description>
<uro:rank codeSpace="../../codelists/RiverFloodingRiskAttribute_rank.xml">1</uro:rank>
<uro:depth uom="m">0.01</uro:depth>
<uro:adminType codeSpace="../../codelists/RiverFloodingRiskAttribute_adminType.xml">2</uro:adminType>
<uro:scale codeSpace="../../codelists/RiverFloodingRiskAttribute_scale.xml">2</uro:scale>
</uro:RiverFloodingRiskAttribute>
</uro:bldgDisasterRiskAttribute>
<uro:bldgDataQualityAttribute>
<uro:DataQualityAttribute>
<uro:geometrySrcDescLod0 codeSpace="../../codelists/DataQualityAttribute_geometrySrcDesc.xml">000</uro:geometrySrcDescLod0>
<uro:geometrySrcDescLod1 codeSpace="../../codelists/DataQualityAttribute_geometrySrcDesc.xml">000</uro:geometrySrcDescLod1>
<uro:geometrySrcDescLod2 codeSpace="../../codelists/DataQualityAttribute_geometrySrcDesc.xml">999</uro:geometrySrcDescLod2>
<uro:geometrySrcDescLod3 codeSpace="../../codelists/DataQualityAttribute_geometrySrcDesc.xml">999</uro:geometrySrcDescLod3>
<uro:thematicSrcDesc codeSpace="../../codelists/DataQualityAttribute_thematicSrcDesc.xml">201</uro:thematicSrcDesc>
<uro:thematicSrcDesc codeSpace="../../codelists/DataQualityAttribute_thematicSrcDesc.xml">000</uro:thematicSrcDesc>
<uro:thematicSrcDesc codeSpace="../../codelists/DataQualityAttribute_thematicSrcDesc.xml">023</uro:thematicSrcDesc>
<uro:thematicSrcDesc codeSpace="../../codelists/DataQualityAttribute_thematicSrcDesc.xml">400</uro:thematicSrcDesc>
<uro:appearanceSrcDescLod2 codeSpace="../../codelists/DataQualityAttribute_appearanceSrcDesc.xml">99</uro:appearanceSrcDescLod2>
<uro:appearanceSrcDescLod3 codeSpace="../../codelists/DataQualityAttribute_appearanceSrcDesc.xml">99</uro:appearanceSrcDescLod3>
<uro:lod1HeightType codeSpace="../../codelists/DataQualityAttribute_lod1HeightType.xml">2</uro:lod1HeightType>
<uro:publicSurveyDataQualityAttribute>
<uro:PublicSurveyDataQualityAttribute>
<uro:srcScaleLod0 codeSpace="../../codelists/PublicSurveyDataQualityAttribute_srcScale.xml">1</uro:srcScaleLod0>
<uro:srcScaleLod1 codeSpace="../../codelists/PublicSurveyDataQualityAttribute_srcScale.xml">1</uro:srcScaleLod1>
<uro:publicSurveySrcDescLod0 codeSpace="../../codelists/PublicSurveyDataQualityAttribute_publicSurveySrcDesc.xml">023</uro:publicSurveySrcDescLod0>
<uro:publicSurveySrcDescLod1 codeSpace="../../codelists/PublicSurveyDataQualityAttribute_publicSurveySrcDesc.xml">023</uro:publicSurveySrcDescLod1>
</uro:PublicSurveyDataQualityAttribute>
</uro:publicSurveyDataQualityAttribute>
</uro:DataQualityAttribute>
</uro:bldgDataQualityAttribute>
<uro:bldgKeyValuePairAttribute>
<uro:KeyValuePairAttribute>
<uro:key codeSpace="../../codelists/KeyValuePairAttribute_key.xml">100</uro:key>
<uro:codeValue codeSpace="../../codelists/KeyValuePairAttribute_key100.xml">11</uro:codeValue>
</uro:KeyValuePairAttribute>
</uro:bldgKeyValuePairAttribute>
<uro:bldgKeyValuePairAttribute>
<uro:KeyValuePairAttribute>
<uro:key codeSpace="../../codelists/KeyValuePairAttribute_key.xml">101</uro:key>
<uro:codeValue codeSpace="../../codelists/KeyValuePairAttribute_key101.xml">1</uro:codeValue>
</uro:KeyValuePairAttribute>
</uro:bldgKeyValuePairAttribute>
<uro:bldgKeyValuePairAttribute>
<uro:KeyValuePairAttribute>
<uro:key codeSpace="../../codelists/KeyValuePairAttribute_key.xml">102</uro:key>
<uro:codeValue codeSpace="../../codelists/KeyValuePairAttribute_key102.xml">0</uro:codeValue>
</uro:KeyValuePairAttribute>
</uro:bldgKeyValuePairAttribute>
<uro:bldgKeyValuePairAttribute>
<uro:KeyValuePairAttribute>
<uro:key codeSpace="../../codelists/KeyValuePairAttribute_key.xml">103</uro:key>
<uro:codeValue codeSpace="../../codelists/KeyValuePairAttribute_key103.xml">0</uro:codeValue>
</uro:KeyValuePairAttribute>
</uro:bldgKeyValuePairAttribute>
<uro:bldgKeyValuePairAttribute>
<uro:KeyValuePairAttribute>
<uro:key codeSpace="../../codelists/KeyValuePairAttribute_key.xml">104</uro:key>
<uro:codeValue codeSpace="../../codelists/KeyValuePairAttribute_key104.xml">0</uro:codeValue>
</uro:KeyValuePairAttribute>
</uro:bldgKeyValuePairAttribute>
<uro:bldgKeyValuePairAttribute>
<uro:KeyValuePairAttribute>
<uro:key codeSpace="../../codelists/KeyValuePairAttribute_key.xml">105</uro:key>
<uro:codeValue codeSpace="../../codelists/KeyValuePairAttribute_key105.xml">9</uro:codeValue>
</uro:KeyValuePairAttribute>
</uro:bldgKeyValuePairAttribute>
<uro:bldgKeyValuePairAttribute>
<uro:KeyValuePairAttribute>
<uro:key codeSpace="../../codelists/KeyValuePairAttribute_key.xml">106</uro:key>
<uro:codeValue codeSpace="../../codelists/KeyValuePairAttribute_key106.xml">10</uro:codeValue>
</uro:KeyValuePairAttribute>
</uro:bldgKeyValuePairAttribute>
</bldg:Building>
</core:cityObjectMember>
<core:cityObjectMember>
<bldg:Building gml:id="bldg_240e3056-ce3a-4646-958f-47688a8f9887">
<core:creationDate>2024-03-15</core:creationDate>
<gen:stringAttribute name="延べ面積換算係数">
<gen:value>1.00</gen:value>
</gen:stringAttribute>
<gen:stringAttribute name="大字・町コード">
<gen:value>35</gen:value>
</gen:stringAttribute>
<gen:stringAttribute name="13+区市町村コード+大字・町コード+町・丁目コード">
<gen:value>13101035000</gen:value>
</gen:stringAttribute>
<gen:stringAttribute name="地区計画">
<gen:value>紀尾井町地区</gen:value>
</gen:stringAttribute>
<gen:stringAttribute name="再開発等促進区を定める地区計画">
<gen:value>紀尾井町南地区</gen:value>
</gen:stringAttribute>
<bldg:class codeSpace="../../codelists/Building_class.xml">3002</bldg:class>
<bldg:usage codeSpace="../../codelists/Building_usage.xml">401</bldg:usage>
<bldg:measuredHeight uom="m">24.3</bldg:measuredHeight>
<bldg:storeysAboveGround>5</bldg:storeysAboveGround>
<bldg:storeysBelowGround>1</bldg:storeysBelowGround>
<bldg:lod0RoofEdge>
<gml:MultiSurface srsName="http://www.opengis.net/def/crs/EPSG/0/6697" srsDimension="3">
<gml:surfaceMember>
<gml:Polygon>
<gml:exterior>
<gml:LinearRing>
<gml:posList>35.680093094323105 139.73679696588874 0 35.68019670304314 139.73673585827797 0 35.68012688389762 139.7365576341265 0 35.68002318513011 139.73661874202276 0 35.680093094323105 139.73679696588874 0</gml:posList>
</gml:LinearRing>
</gml:exterior>
</gml:Polygon>
</gml:surfaceMember>
</gml:MultiSurface>
</bldg:lod0RoofEdge>
<bldg:lod1Solid>
<gml:Solid srsName="http://www.opengis.net/def/crs/EPSG/0/6697" srsDimension="3">
<gml:exterior>
<gml:CompositeSurface>
<gml:surfaceMember>
<gml:Polygon>
<gml:exterior>
<gml:LinearRing>
<gml:posList>35.680093094323105 139.73679696588874 14.899957 35.68002318513011 139.73661874202276 14.899957 35.68012688389762 139.7365576341265 14.899957 35.68019670304314 139.73673585827797 14.899957 35.680093094323105 139.73679696588874 14.899957</gml:posList>
</gml:LinearRing>
</gml:exterior>
</gml:Polygon>
</gml:surfaceMember>
<gml:surfaceMember>
<gml:Polygon>
<gml:exterior>
<gml:LinearRing>
<gml:posList>35.680093094323105 139.73679696588874 14.899957 35.68019670304314 139.73673585827797 14.899957 35.68019670304314 139.73673585827797 33.19 35.680093094323105 139.73679696588874 33.19 35.680093094323105 139.73679696588874 14.899957</gml:posList>
</gml:LinearRing>
</gml:exterior>
</gml:Polygon>
</gml:surfaceMember>
<gml:surfaceMember>
<gml:Polygon>
<gml:exterior>
<gml:LinearRing>
<gml:posList>35.68019670304314 139.73673585827797 14.899957 35.68012688389762 139.7365576341265 14.899957 35.68012688389762 139.7365576341265 33.19 35.68019670304314 139.73673585827797 33.19 35.68019670304314 139.73673585827797 14.899957</gml:posList>
</gml:LinearRing>
</gml:exterior>
</gml:Polygon>
</gml:surfaceMember>
<gml:surfaceMember>
<gml:Polygon>
<gml:exterior>
<gml:LinearRing>
<gml:posList>35.68012688389762 139.7365576341265 14.899957 35.68002318513011 139.73661874202276 14.899957 35.68002318513011 139.73661874202276 33.19 35.68012688389762 139.7365576341265 33.19 35.68012688389762 139.7365576341265 14.899957</gml:posList>
</gml:LinearRing>
</gml:exterior>
</gml:Polygon>
</gml:surfaceMember>
<gml:surfaceMember>
<gml:Polygon>
<gml:exterior>
<gml:LinearRing>
<gml:posList>35.68002318513011 139.73661874202276 14.899957 35.680093094323105 139.73679696588874 14.899957 35.680093094323105 139.73679696588874 33.19 35.68002318513011 139.73661874202276 33.19 35.68002318513011 139.73661874202276 14.899957</gml:posList>
</gml:LinearRing>
</gml:exterior>
</gml:Polygon>
</gml:surfaceMember>
<gml:surfaceMember>
<gml:Polygon>
<gml:exterior>
<gml:LinearRing>
<gml:posList>35.680093094323105 139.73679696588874 33.19 35.68019670304314 139.73673585827797 33.19 35.68012688389762 139.7365576341265 33.19 35.68002318513011 139.73661874202276 33.19 35.680093094323105 139.73679696588874 33.19</gml:posList>
</gml:LinearRing>
</gml:exterior>
</gml:Polygon>
</gml:surfaceMember>
</gml:CompositeSurface>
</gml:exterior>
</gml:Solid>
</bldg:lod1Solid>
<bldg:address>
<core:Address>
<core:xalAddress>
<xAL:AddressDetails>
<xAL:Country>
<xAL:CountryName>日本</xAL:CountryName>
<xAL:Locality>
<xAL:LocalityName Type="Town">東京都千代田区紀尾井町</xAL:LocalityName>
</xAL:Locality>
</xAL:Country>
</xAL:AddressDetails>
</core:xalAddress>
</core:Address>
</bldg:address>
<uro:buildingIDAttribute>
<uro:BuildingIDAttribute>
<uro:buildingID>13101-bldg-4832</uro:buildingID>
<uro:prefecture codeSpace="../../codelists/Common_localPublicAuthorities.xml">13</uro:prefecture>
<uro:city codeSpace="../../codelists/Common_localPublicAuthorities.xml">13101</uro:city>
</uro:BuildingIDAttribute>
</uro:buildingIDAttribute>
<uro:buildingDetailAttribute>
<uro:BuildingDetailAttribute>
<uro:buildingRoofEdgeArea uom="m2">228.3879</uro:buildingRoofEdgeArea>
<uro:fireproofStructureType codeSpace="../../codelists/BuildingDetailAttribute_fireproofStructureType.xml">1001</uro:fireproofStructureType>
<uro:urbanPlanType codeSpace="../../codelists/Common_urbanPlanType.xml">21</uro:urbanPlanType>
<uro:areaClassificationType codeSpace="../../codelists/Common_areaClassificationType.xml">22</uro:areaClassificationType>
<uro:districtsAndZonesType codeSpace="../../codelists/Common_districtsAndZonesType.xml">6</uro:districtsAndZonesType>
<uro:landUseType codeSpace="../../codelists/Common_landUseType.xml">212</uro:landUseType>
<uro:detailedUsage codeSpace="../../codelists/BuildingDetailAttribute_detailedUsage.xml">1210</uro:detailedUsage>
<uro:specifiedBuildingCoverageRate>60</uro:specifiedBuildingCoverageRate>
<uro:specifiedFloorAreaRate>300</uro:specifiedFloorAreaRate>
<uro:surveyYear>2021</uro:surveyYear>
</uro:BuildingDetailAttribute>
</uro:buildingDetailAttribute>
<uro:bldgDataQualityAttribute>
<uro:DataQualityAttribute>
<uro:geometrySrcDescLod0 codeSpace="../../codelists/DataQualityAttribute_geometrySrcDesc.xml">000</uro:geometrySrcDescLod0>
<uro:geometrySrcDescLod1 codeSpace="../../codelists/DataQualityAttribute_geometrySrcDesc.xml">000</uro:geometrySrcDescLod1>
<uro:geometrySrcDescLod2 codeSpace="../../codelists/DataQualityAttribute_geometrySrcDesc.xml">999</uro:geometrySrcDescLod2>
<uro:geometrySrcDescLod3 codeSpace="../../codelists/DataQualityAttribute_geometrySrcDesc.xml">999</uro:geometrySrcDescLod3>
<uro:thematicSrcDesc codeSpace="../../codelists/DataQualityAttribute_thematicSrcDesc.xml">201</uro:thematicSrcDesc>
<uro:thematicSrcDesc codeSpace="../../codelists/DataQualityAttribute_thematicSrcDesc.xml">000</uro:thematicSrcDesc>
<uro:thematicSrcDesc codeSpace="../../codelists/DataQualityAttribute_thematicSrcDesc.xml">023</uro:thematicSrcDesc>
<uro:thematicSrcDesc codeSpace="../../codelists/DataQualityAttribute_thematicSrcDesc.xml">400</uro:thematicSrcDesc>
<uro:appearanceSrcDescLod2 codeSpace="../../codelists/DataQualityAttribute_appearanceSrcDesc.xml">99</uro:appearanceSrcDescLod2>
<uro:appearanceSrcDescLod3 codeSpace="../../codelists/DataQualityAttribute_appearanceSrcDesc.xml">99</uro:appearanceSrcDescLod3>
<uro:lod1HeightType codeSpace="../../codelists/DataQualityAttribute_lod1HeightType.xml">2</uro:lod1HeightType>
<uro:publicSurveyDataQualityAttribute>
<uro:PublicSurveyDataQualityAttribute>
<uro:srcScaleLod0 codeSpace="../../codelists/PublicSurveyDataQualityAttribute_srcScale.xml">1</uro:srcScaleLod0>
<uro:srcScaleLod1 codeSpace="../../codelists/PublicSurveyDataQualityAttribute_srcScale.xml">1</uro:srcScaleLod1>
<uro:publicSurveySrcDescLod0 codeSpace="../../codelists/PublicSurveyDataQualityAttribute_publicSurveySrcDesc.xml">023</uro:publicSurveySrcDescLod0>
<uro:publicSurveySrcDescLod1 codeSpace="../../codelists/PublicSurveyDataQualityAttribute_publicSurveySrcDesc.xml">023</uro:publicSurveySrcDescLod1>
</uro:PublicSurveyDataQualityAttribute>
</uro:publicSurveyDataQualityAttribute>
</uro:DataQualityAttribute>
</uro:bldgDataQualityAttribute>
<uro:bldgKeyValuePairAttribute>
<uro:KeyValuePairAttribute>
<uro:key codeSpace="../../codelists/KeyValuePairAttribute_key.xml">100</uro:key>
<uro:codeValue codeSpace="../../codelists/KeyValuePairAttribute_key100.xml">11</uro:codeValue>
</uro:KeyValuePairAttribute>
</uro:bldgKeyValuePairAttribute>
<uro:bldgKeyValuePairAttribute>
<uro:KeyValuePairAttribute>
<uro:key codeSpace="../../codelists/KeyValuePairAttribute_key.xml">101</uro:key>
<uro:codeValue codeSpace="../../codelists/KeyValuePairAttribute_key101.xml">1</uro:codeValue>
</uro:KeyValuePairAttribute>
</uro:bldgKeyValuePairAttribute>
<uro:bldgKeyValuePairAttribute>
<uro:KeyValuePairAttribute>
<uro:key codeSpace="../../codelists/KeyValuePairAttribute_key.xml">102</uro:key>
<uro:codeValue codeSpace="../../codelists/KeyValuePairAttribute_key102.xml">0</uro:codeValue>
</uro:KeyValuePairAttribute>
</uro:bldgKeyValuePairAttribute>
<uro:bldgKeyValuePairAttribute>
<uro:KeyValuePairAttribute>
<uro:key codeSpace="../../codelists/KeyValuePairAttribute_key.xml">103</uro:key>
<uro:codeValue codeSpace="../../codelists/KeyValuePairAttribute_key103.xml">0</uro:codeValue>
</uro:KeyValuePairAttribute>
</uro:bldgKeyValuePairAttribute>
<uro:bldgKeyValuePairAttribute>
<uro:KeyValuePairAttribute>
<uro:key codeSpace="../../codelists/KeyValuePairAttribute_key.xml">104</uro:key>
<uro:codeValue codeSpace="../../codelists/KeyValuePairAttribute_key104.xml">0</uro:codeValue>
</uro:KeyValuePairAttribute>
</uro:bldgKeyValuePairAttribute>
<uro:bldgKeyValuePairAttribute>
<uro:KeyValuePairAttribute>
<uro:key codeSpace="../../codelists/KeyValuePairAttribute_key.xml">105</uro:key>
<uro:codeValue codeSpace="../../codelists/KeyValuePairAttribute_key105.xml">9</uro:codeValue>
</uro:KeyValuePairAttribute>
</uro:bldgKeyValuePairAttribute>
<uro:bldgKeyValuePairAttribute>
<uro:KeyValuePairAttribute>
<uro:key codeSpace="../../codelists/KeyValuePairAttribute_key.xml">106</uro:key>
<uro:codeValue codeSpace="../../codelists/KeyValuePairAttribute_key106.xml">20</uro:codeValue>
</uro:KeyValuePairAttribute>
</uro:bldgKeyValuePairAttribute>
</bldg:Building>
</core:cityObjectMember>
<core:cityObjectMember>
<bldg:Building gml:id="bldg_dc3e37c3-dd1b-41b8-ae6f-856913179552">
<core:creationDate>2024-03-15</core:creationDate>
<gen:stringAttribute name="延べ面積換算係数">
<gen:value>1.00</gen:value>
</gen:stringAttribute>
<gen:stringAttribute name="大字・町コード">
<gen:value>35</gen:value>
</gen:stringAttribute>
<gen:stringAttribute name="13+区市町村コード+大字・町コード+町・丁目コード">
<gen:value>13101035000</gen:value>
</gen:stringAttribute>
<gen:stringAttribute name="地区計画">
<gen:value>紀尾井町地区</gen:value>
</gen:stringAttribute>
<bldg:class codeSpace="../../codelists/Building_class.xml">3002</bldg:class>
<bldg:usage codeSpace="../../codelists/Building_usage.xml">401</bldg:usage>
<bldg:measuredHeight uom="m">44</bldg:measuredHeight>
<bldg:storeysAboveGround>9</bldg:storeysAboveGround>
<bldg:storeysBelowGround>1</bldg:storeysBelowGround>
<bldg:lod0RoofEdge>
<gml:MultiSurface srsName="http://www.opengis.net/def/crs/EPSG/0/6697" srsDimension="3">
<gml:surfaceMember>
<gml:Polygon>
<gml:exterior>
<gml:LinearRing>
<gml:posList>35.68243399724842 139.73606443106002 0 35.68229911076021 139.73579049633472 0 35.682276900432164 139.7357453374626 0 35.68181927754498 139.73608362702512 0 35.68193032829912 139.73630931034043 0 35.68213614845969 139.7363553517804 0 35.682459547968705 139.7361163252902 0 35.68243399724842 139.73606443106002 0</gml:posList>
</gml:LinearRing>
</gml:exterior>
</gml:Polygon>
</gml:surfaceMember>
</gml:MultiSurface>
</bldg:lod0RoofEdge>
<bldg:lod1Solid>
<gml:Solid srsName="http://www.opengis.net/def/crs/EPSG/0/6697" srsDimension="3">
<gml:exterior>
<gml:CompositeSurface>
<gml:surfaceMember>
<gml:Polygon>
<gml:exterior>
<gml:LinearRing>
<gml:posList>35.68243399724842 139.73606443106002 17.029957 35.682459547968705 139.7361163252902 17.029957 35.68213614845969 139.7363553517804 17.029957 35.68193032829912 139.73630931034043 17.029957 35.68181927754498 139.73608362702512 17.029957 35.682276900432164 139.7357453374626 17.029957 35.68229911076021 139.73579049633472 17.029957 35.68243399724842 139.73606443106002 17.029957</gml:posList>
</gml:LinearRing>
</gml:exterior>
</gml:Polygon>
</gml:surfaceMember>
<gml:surfaceMember>
<gml:Polygon>
<gml:exterior>
<gml:LinearRing>
<gml:posList>35.68243399724842 139.73606443106002 17.029957 35.68229911076021 139.73579049633472 17.029957 35.68229911076021 139.73579049633472 48.46 35.68243399724842 139.73606443106002 48.46 35.68243399724842 139.73606443106002 17.029957</gml:posList>
</gml:LinearRing>
</gml:exterior>
</gml:Polygon>
</gml:surfaceMember>
<gml:surfaceMember>
<gml:Polygon>
<gml:exterior>
<gml:LinearRing>
<gml:posList>35.68229911076021 139.73579049633472 17.029957 35.682276900432164 139.7357453374626 17.029957 35.682276900432164 139.7357453374626 48.46 35.68229911076021 139.73579049633472 48.46 35.68229911076021 139.73579049633472 17.029957</gml:posList>
</gml:LinearRing>
</gml:exterior>
</gml:Polygon>
</gml:surfaceMember>
<gml:surfaceMember>
<gml:Polygon>
<gml:exterior>
<gml:LinearRing>
<gml:posList>35.682276900432164 139.7357453374626 17.029957 35.68181927754498 139.73608362702512 17.029957 35.68181927754498 139.73608362702512 48.46 35.682276900432164 139.7357453374626 48.46 35.682276900432164 139.7357453374626 17.029957</gml:posList>
</gml:LinearRing>
</gml:exterior>
</gml:Polygon>
</gml:surfaceMember>
<gml:surfaceMember>
<gml:Polygon>
<gml:exterior>
<gml:LinearRing>
<gml:posList>35.68181927754498 139.73608362702512 17.029957 35.68193032829912 139.73630931034043 17.029957 35.68193032829912 139.73630931034043 48.46 35.68181927754498 139.73608362702512 48.46 35.68181927754498 139.73608362702512 17.029957</gml:posList>
</gml:LinearRing>
</gml:exterior>
</gml:Polygon>
</gml:surfaceMember>
<gml:surfaceMember>
<gml:Polygon>
<gml:exterior>
<gml:LinearRing>
<gml:posList>35.68193032829912 139.73630931034043 17.029957 35.68213614845969 139.7363553517804 17.029957 35.68213614845969 139.7363553517804 48.46 35.68193032829912 139.73630931034043 48.46 35.68193032829912 139.73630931034043 17.029957</gml:posList>
</gml:LinearRing>
</gml:exterior>
</gml:Polygon>
</gml:surfaceMember>
<gml:surfaceMember>
<gml:Polygon>
<gml:exterior>
<gml:LinearRing>
<gml:posList>35.68213614845969 139.7363553517804 17.029957 35.682459547968705 139.7361163252902 17.029957 35.682459547968705 139.7361163252902 48.46 35.68213614845969 139.7363553517804 48.46 35.68213614845969 139.7363553517804 17.029957</gml:posList>
</gml:LinearRing>
</gml:exterior>
</gml:Polygon>
</gml:surfaceMember>
<gml:surfaceMember>
<gml:Polygon>
<gml:exterior>
<gml:LinearRing>
<gml:posList>35.682459547968705 139.7361163252902 17.029957 35.68243399724842 139.73606443106002 17.029957 35.68243399724842 139.73606443106002 48.46 35.682459547968705 139.7361163252902 48.46 35.682459547968705 139.7361163252902 17.029957</gml:posList>
</gml:LinearRing>
</gml:exterior>
</gml:Polygon>
</gml:surfaceMember>
<gml:surfaceMember>
<gml:Polygon>
<gml:exterior>
<gml:LinearRing>
<gml:posList>35.68243399724842 139.73606443106002 48.46 35.68229911076021 139.73579049633472 48.46 35.682276900432164 139.7357453374626 48.46 35.68181927754498 139.73608362702512 48.46 35.68193032829912 139.73630931034043 48.46 35.68213614845969 139.7363553517804 48.46 35.682459547968705 139.7361163252902 48.46 35.68243399724842 139.73606443106002 48.46</gml:posList>
</gml:LinearRing>
</gml:exterior>
</gml:Polygon>
</gml:surfaceMember>
</gml:CompositeSurface>
</gml:exterior>
</gml:Solid>
</bldg:lod1Solid>
<bldg:address>
<core:Address>
<core:xalAddress>
<xAL:AddressDetails>
<xAL:Country>
<xAL:CountryName>日本</xAL:CountryName>
<xAL:Locality>
<xAL:LocalityName Type="Town">東京都千代田区紀尾井町</xAL:LocalityName>
</xAL:Locality>
</xAL:Country>
</xAL:AddressDetails>
</core:xalAddress>
</core:Address>
</bldg:address>
<uro:buildingIDAttribute>
<uro:BuildingIDAttribute>
<uro:buildingID>13101-bldg-5014</uro:buildingID>
<uro:prefecture codeSpace="../../codelists/Common_localPublicAuthorities.xml">13</uro:prefecture>
<uro:city codeSpace="../../codelists/Common_localPublicAuthorities.xml">13101</uro:city>
</uro:BuildingIDAttribute>
</uro:buildingIDAttribute>
<uro:buildingDetailAttribute>
<uro:BuildingDetailAttribute>
<uro:buildingRoofEdgeArea uom="m2">2191.68265</uro:buildingRoofEdgeArea>
<uro:fireproofStructureType codeSpace="../../codelists/BuildingDetailAttribute_fireproofStructureType.xml">1001</uro:fireproofStructureType>
<uro:urbanPlanType codeSpace="../../codelists/Common_urbanPlanType.xml">21</uro:urbanPlanType>
<uro:areaClassificationType codeSpace="../../codelists/Common_areaClassificationType.xml">22</uro:areaClassificationType>
<uro:districtsAndZonesType codeSpace="../../codelists/Common_districtsAndZonesType.xml">6</uro:districtsAndZonesType>
<uro:landUseType codeSpace="../../codelists/Common_landUseType.xml">212</uro:landUseType>
<uro:detailedUsage codeSpace="../../codelists/BuildingDetailAttribute_detailedUsage.xml">1210</uro:detailedUsage>
<uro:specifiedBuildingCoverageRate>60</uro:specifiedBuildingCoverageRate>
<uro:specifiedFloorAreaRate>400</uro:specifiedFloorAreaRate>
<uro:surveyYear>2021</uro:surveyYear>
</uro:BuildingDetailAttribute>
</uro:buildingDetailAttribute>
<uro:bldgDisasterRiskAttribute>
<uro:RiverFloodingRiskAttribute>
<uro:description codeSpace="../../codelists/RiverFloodingRiskAttribute_description.xml">10</uro:description>
<uro:rank codeSpace="../../codelists/RiverFloodingRiskAttribute_rank.xml">2</uro:rank>
<uro:depth uom="m">1.83</uro:depth>
<uro:adminType codeSpace="../../codelists/RiverFloodingRiskAttribute_adminType.xml">2</uro:adminType>
<uro:scale codeSpace="../../codelists/RiverFloodingRiskAttribute_scale.xml">2</uro:scale>
</uro:RiverFloodingRiskAttribute>
</uro:bldgDisasterRiskAttribute>
<uro:bldgDisasterRiskAttribute>
<uro:LandSlideRiskAttribute>
<uro:description codeSpace="../../codelists/LandSlideRiskAttribute_description.xml">1</uro:description>
<uro:areaType codeSpace="../../codelists/LandSlideRiskAttribute_areaType.xml">2</uro:areaType>
</uro:LandSlideRiskAttribute>
</uro:bldgDisasterRiskAttribute>
<uro:bldgDataQualityAttribute>
<uro:DataQualityAttribute>
<uro:geometrySrcDescLod0 codeSpace="../../codelists/DataQualityAttribute_geometrySrcDesc.xml">000</uro:geometrySrcDescLod0>
<uro:geometrySrcDescLod1 codeSpace="../../codelists/DataQualityAttribute_geometrySrcDesc.xml">000</uro:geometrySrcDescLod1>
<uro:geometrySrcDescLod2 codeSpace="../../codelists/DataQualityAttribute_geometrySrcDesc.xml">999</uro:geometrySrcDescLod2>
<uro:geometrySrcDescLod3 codeSpace="../../codelists/DataQualityAttribute_geometrySrcDesc.xml">999</uro:geometrySrcDescLod3>
<uro:thematicSrcDesc codeSpace="../../codelists/DataQualityAttribute_thematicSrcDesc.xml">201</uro:thematicSrcDesc>
<uro:thematicSrcDesc codeSpace="../../codelists/DataQualityAttribute_thematicSrcDesc.xml">000</uro:thematicSrcDesc>
<uro:thematicSrcDesc codeSpace="../../codelists/DataQualityAttribute_thematicSrcDesc.xml">023</uro:thematicSrcDesc>
<uro:thematicSrcDesc codeSpace="../../codelists/DataQualityAttribute_thematicSrcDesc.xml">400</uro:thematicSrcDesc>
<uro:appearanceSrcDescLod2 codeSpace="../../codelists/DataQualityAttribute_appearanceSrcDesc.xml">99</uro:appearanceSrcDescLod2>
<uro:appearanceSrcDescLod3 codeSpace="../../codelists/DataQualityAttribute_appearanceSrcDesc.xml">99</uro:appearanceSrcDescLod3>
<uro:lod1HeightType codeSpace="../../codelists/DataQualityAttribute_lod1HeightType.xml">2</uro:lod1HeightType>
<uro:publicSurveyDataQualityAttribute>
<uro:PublicSurveyDataQualityAttribute>
<uro:srcScaleLod0 codeSpace="../../codelists/PublicSurveyDataQualityAttribute_srcScale.xml">1</uro:srcScaleLod0>
<uro:srcScaleLod1 codeSpace="../../codelists/PublicSurveyDataQualityAttribute_srcScale.xml">1</uro:srcScaleLod1>
<uro:publicSurveySrcDescLod0 codeSpace="../../codelists/PublicSurveyDataQualityAttribute_publicSurveySrcDesc.xml">023</uro:publicSurveySrcDescLod0>
<uro:publicSurveySrcDescLod1 codeSpace="../../codelists/PublicSurveyDataQualityAttribute_publicSurveySrcDesc.xml">023</uro:publicSurveySrcDescLod1>
</uro:PublicSurveyDataQualityAttribute>
</uro:publicSurveyDataQualityAttribute>
</uro:DataQualityAttribute>
</uro:bldgDataQualityAttribute>
<uro:bldgKeyValuePairAttribute>
<uro:KeyValuePairAttribute>
<uro:key codeSpace="../../codelists/KeyValuePairAttribute_key.xml">100</uro:key>
<uro:codeValue codeSpace="../../codelists/KeyValuePairAttribute_key100.xml">11</uro:codeValue>
</uro:KeyValuePairAttribute>
</uro:bldgKeyValuePairAttribute>
<uro:bldgKeyValuePairAttribute>
<uro:KeyValuePairAttribute>
<uro:key codeSpace="../../codelists/KeyValuePairAttribute_key.xml">101</uro:key>
<uro:codeValue codeSpace="../../codelists/KeyValuePairAttribute_key101.xml">1</uro:codeValue>
</uro:KeyValuePairAttribute>
</uro:bldgKeyValuePairAttribute>
<uro:bldgKeyValuePairAttribute>
<uro:KeyValuePairAttribute>
<uro:key codeSpace="../../codelists/KeyValuePairAttribute_key.xml">102</uro:key>
<uro:codeValue codeSpace="../../codelists/KeyValuePairAttribute_key102.xml">0</uro:codeValue>
</uro:KeyValuePairAttribute>
</uro:bldgKeyValuePairAttribute>
<uro:bldgKeyValuePairAttribute>
<uro:KeyValuePairAttribute>
<uro:key codeSpace="../../codelists/KeyValuePairAttribute_key.xml">103</uro:key>
<uro:codeValue codeSpace="../../codelists/KeyValuePairAttribute_key103.xml">0</uro:codeValue>
</uro:KeyValuePairAttribute>
</uro:bldgKeyValuePairAttribute>
<uro:bldgKeyValuePairAttribute>
<uro:KeyValuePairAttribute>
<uro:key codeSpace="../../codelists/KeyValuePairAttribute_key.xml">104</uro:key>
<uro:codeValue codeSpace="../../codelists/KeyValuePairAttribute_key104.xml">0</uro:codeValue>
</uro:KeyValuePairAttribute>
</uro:bldgKeyValuePairAttribute>
<uro:bldgKeyValuePairAttribute>
<uro:KeyValuePairAttribute>
<uro:key codeSpace="../../codelists/KeyValuePairAttribute_key.xml">105</uro:key>
<uro:codeValue codeSpace="../../codelists/KeyValuePairAttribute_key105.xml">9</uro:codeValue>
</uro:KeyValuePairAttribute>
</uro:bldgKeyValuePairAttribute>
<uro:bldgKeyValuePairAttribute>
<uro:KeyValuePairAttribute>
<uro:key codeSpace="../../codelists/KeyValuePairAttribute_key.xml">106</uro:key>
<uro:codeValue codeSpace="../../codelists/KeyValuePairAttribute_key106.xml">10</uro:codeValue>
</uro:KeyValuePairAttribute>
</uro:bldgKeyValuePairAttribute>
</bldg:Building>
</core:cityObjectMember>
<core:cityObjectMember>
<bldg:Building gml:id="bldg_8f26eb43-d100-48f3-8eec-bfde2cc6898d">
<core:creationDate>2024-03-15</core:creationDate>
<gen:stringAttribute name="延べ面積換算係数">
<gen:value>1.00</gen:value>
</gen:stringAttribute>
<gen:stringAttribute name="大字・町コード">
<gen:value>35</gen:value>
</gen:stringAttribute>
<gen:stringAttribute name="13+区市町村コード+大字・町コード+町・丁目コード">
<gen:value>13101035000</gen:value>
</gen:stringAttribute>
<gen:stringAttribute name="地区計画">
<gen:value>紀尾井町地区</gen:value>
</gen:stringAttribute>
<bldg:class codeSpace="../../codelists/Building_class.xml">3002</bldg:class>
<bldg:usage codeSpace="../../codelists/Building_usage.xml">401</bldg:usage>
<bldg:measuredHeight uom="m">122.9</bldg:measuredHeight>
<bldg:storeysAboveGround>26</bldg:storeysAboveGround>
<bldg:storeysBelowGround>4</bldg:storeysBelowGround>
<bldg:lod0RoofEdge>
<gml:MultiSurface srsName="http://www.opengis.net/def/crs/EPSG/0/6697" srsDimension="3">
<gml:surfaceMember>
<gml:Polygon>
<gml:exterior>
<gml:LinearRing>
<gml:posList>35.68246455102375 139.73695772914613 0 35.68247116569441 139.7368884506994 0 35.68246949802794 139.73660739349077 0 35.6820260264594 139.736611243086 0 35.68202833496125 139.73701724931408 0 35.68246486608266 139.73701352078612 0 35.68246455102375 139.73695772914613 0</gml:posList>
</gml:LinearRing>
</gml:exterior>
</gml:Polygon>
</gml:surfaceMember>
</gml:MultiSurface>
</bldg:lod0RoofEdge>
<bldg:lod1Solid>
<gml:Solid srsName="http://www.opengis.net/def/crs/EPSG/0/6697" srsDimension="3">
<gml:exterior>
<gml:CompositeSurface>
<gml:surfaceMember>
<gml:Polygon>
<gml:exterior>
<gml:LinearRing>
<gml:posList>35.68246455102375 139.73695772914613 21.976657 35.68246486608266 139.73701352078612 21.976657 35.68202833496125 139.73701724931408 21.976657 35.6820260264594 139.736611243086 21.976657 35.68246949802794 139.73660739349077 21.976657 35.68247116569441 139.7368884506994 21.976657 35.68246455102375 139.73695772914613 21.976657</gml:posList>
</gml:LinearRing>
</gml:exterior>
</gml:Polygon>
</gml:surfaceMember>
<gml:surfaceMember>
<gml:Polygon>
<gml:exterior>
<gml:LinearRing>
<gml:posList>35.68246455102375 139.73695772914613 21.976657 35.68247116569441 139.7368884506994 21.976657 35.68247116569441 139.7368884506994 134.58 35.68246455102375 139.73695772914613 134.58 35.68246455102375 139.73695772914613 21.976657</gml:posList>
</gml:LinearRing>
</gml:exterior>
</gml:Polygon>
</gml:surfaceMember>
<gml:surfaceMember>
<gml:Polygon>
<gml:exterior>
<gml:LinearRing>
<gml:posList>35.68247116569441 139.7368884506994 21.976657 35.68246949802794 139.73660739349077 21.976657 35.68246949802794 139.73660739349077 134.58 35.68247116569441 139.7368884506994 134.58 35.68247116569441 139.7368884506994 21.976657</gml:posList>
</gml:LinearRing>
</gml:exterior>
</gml:Polygon>
</gml:surfaceMember>
<gml:surfaceMember>
<gml:Polygon>
<gml:exterior>
<gml:LinearRing>
<gml:posList>35.68246949802794 139.73660739349077 21.976657 35.6820260264594 139.736611243086 21.976657 35.6820260264594 139.736611243086 134.58 35.68246949802794 139.73660739349077 134.58 35.68246949802794 139.73660739349077 21.976657</gml:posList>
</gml:LinearRing>
</gml:exterior>
</gml:Polygon>
</gml:surfaceMember>
<gml:surfaceMember>
<gml:Polygon>
<gml:exterior>
<gml:LinearRing>
<gml:posList>35.6820260264594 139.736611243086 21.976657 35.68202833496125 139.73701724931408 21.976657 35.68202833496125 139.73701724931408 134.58 35.6820260264594 139.736611243086 134.58 35.6820260264594 139.736611243086 21.976657</gml:posList>
</gml:LinearRing>
</gml:exterior>
</gml:Polygon>
</gml:surfaceMember>
<gml:surfaceMember>
<gml:Polygon>
<gml:exterior>
<gml:LinearRing>
<gml:posList>35.68202833496125 139.73701724931408 21.976657 35.68246486608266 139.73701352078612 21.976657 35.68246486608266 139.73701352078612 134.58 35.68202833496125 139.73701724931408 134.58 35.68202833496125 139.73701724931408 21.976657</gml:posList>
</gml:LinearRing>
</gml:exterior>
</gml:Polygon>
</gml:surfaceMember>
<gml:surfaceMember>
<gml:Polygon>
<gml:exterior>
<gml:LinearRing>
<gml:posList>35.68246486608266 139.73701352078612 21.976657 35.68246455102375 139.73695772914613 21.976657 35.68246455102375 139.73695772914613 134.58 35.68246486608266 139.73701352078612 134.58 35.68246486608266 139.73701352078612 21.976657</gml:posList>
</gml:LinearRing>
</gml:exterior>
</gml:Polygon>
</gml:surfaceMember>
<gml:surfaceMember>
<gml:Polygon>
<gml:exterior>
<gml:LinearRing>
<gml:posList>35.68246455102375 139.73695772914613 134.58 35.68247116569441 139.7368884506994 134.58 35.68246949802794 139.73660739349077 134.58 35.6820260264594 139.736611243086 134.58 35.68202833496125 139.73701724931408 134.58 35.68246486608266 139.73701352078612 134.58 35.68246455102375 139.73695772914613 134.58</gml:posList>
</gml:LinearRing>
</gml:exterior>
</gml:Polygon>
</gml:surfaceMember>
</gml:CompositeSurface>
</gml:exterior>
</gml:Solid>
</bldg:lod1Solid>
<bldg:address>
<core:Address>
<core:xalAddress>
<xAL:AddressDetails>
<xAL:Country>
<xAL:CountryName>日本</xAL:CountryName>
<xAL:Locality>
<xAL:LocalityName Type="Town">東京都千代田区紀尾井町</xAL:LocalityName>
</xAL:Locality>
</xAL:Country>
</xAL:AddressDetails>
</core:xalAddress>
</core:Address>
</bldg:address>
<uro:buildingIDAttribute>
<uro:BuildingIDAttribute>
<uro:buildingID>13101-bldg-5046</uro:buildingID>
<uro:prefecture codeSpace="../../codelists/Common_localPublicAuthorities.xml">13</uro:prefecture>
<uro:city codeSpace="../../codelists/Common_localPublicAuthorities.xml">13101</uro:city>
</uro:BuildingIDAttribute>
</uro:buildingIDAttribute>
<uro:buildingDetailAttribute>
<uro:BuildingDetailAttribute>
<uro:buildingRoofEdgeArea uom="m2">1802.1209</uro:buildingRoofEdgeArea>
<uro:fireproofStructureType codeSpace="../../codelists/BuildingDetailAttribute_fireproofStructureType.xml">1001</uro:fireproofStructureType>
<uro:urbanPlanType codeSpace="../../codelists/Common_urbanPlanType.xml">21</uro:urbanPlanType>
<uro:areaClassificationType codeSpace="../../codelists/Common_areaClassificationType.xml">22</uro:areaClassificationType>
<uro:districtsAndZonesType codeSpace="../../codelists/Common_districtsAndZonesType.xml">6</uro:districtsAndZonesType>
<uro:landUseType codeSpace="../../codelists/Common_landUseType.xml">212</uro:landUseType>
<uro:detailedUsage codeSpace="../../codelists/BuildingDetailAttribute_detailedUsage.xml">1210</uro:detailedUsage>
<uro:specifiedBuildingCoverageRate>60</uro:specifiedBuildingCoverageRate>
<uro:specifiedFloorAreaRate>400</uro:specifiedFloorAreaRate>
<uro:surveyYear>2021</uro:surveyYear>
</uro:BuildingDetailAttribute>
</uro:buildingDetailAttribute>
<uro:bldgDisasterRiskAttribute>
<uro:RiverFloodingRiskAttribute>
<uro:description codeSpace="../../codelists/RiverFloodingRiskAttribute_description.xml">10</uro:description>
<uro:rank codeSpace="../../codelists/RiverFloodingRiskAttribute_rank.xml">2</uro:rank>
<uro:depth uom="m">2.2</uro:depth>
<uro:adminType codeSpace="../../codelists/RiverFloodingRiskAttribute_adminType.xml">2</uro:adminType>
<uro:scale codeSpace="../../codelists/RiverFloodingRiskAttribute_scale.xml">2</uro:scale>
</uro:RiverFloodingRiskAttribute>
</uro:bldgDisasterRiskAttribute>
<uro:bldgDataQualityAttribute>
<uro:DataQualityAttribute>
<uro:geometrySrcDescLod0 codeSpace="../../codelists/DataQualityAttribute_geometrySrcDesc.xml">000</uro:geometrySrcDescLod0>
<uro:geometrySrcDescLod1 codeSpace="../../codelists/DataQualityAttribute_geometrySrcDesc.xml">000</uro:geometrySrcDescLod1>
<uro:geometrySrcDescLod2 codeSpace="../../codelists/DataQualityAttribute_geometrySrcDesc.xml">999</uro:geometrySrcDescLod2>
<uro:geometrySrcDescLod3 codeSpace="../../codelists/DataQualityAttribute_geometrySrcDesc.xml">999</uro:geometrySrcDescLod3>
<uro:thematicSrcDesc codeSpace="../../codelists/DataQualityAttribute_thematicSrcDesc.xml">201</uro:thematicSrcDesc>
<uro:thematicSrcDesc codeSpace="../../codelists/DataQualityAttribute_thematicSrcDesc.xml">000</uro:thematicSrcDesc>
<uro:thematicSrcDesc codeSpace="../../codelists/DataQualityAttribute_thematicSrcDesc.xml">023</uro:thematicSrcDesc>
<uro:thematicSrcDesc codeSpace="../../codelists/DataQualityAttribute_thematicSrcDesc.xml">400</uro:thematicSrcDesc>
<uro:appearanceSrcDescLod2 codeSpace="../../codelists/DataQualityAttribute_appearanceSrcDesc.xml">99</uro:appearanceSrcDescLod2>
<uro:appearanceSrcDescLod3 codeSpace="../../codelists/DataQualityAttribute_appearanceSrcDesc.xml">99</uro:appearanceSrcDescLod3>
<uro:lod1HeightType codeSpace="../../codelists/DataQualityAttribute_lod1HeightType.xml">2</uro:lod1HeightType>
<uro:publicSurveyDataQualityAttribute>
<uro:PublicSurveyDataQualityAttribute>
<uro:srcScaleLod0 codeSpace="../../codelists/PublicSurveyDataQualityAttribute_srcScale.xml">1</uro:srcScaleLod0>
<uro:srcScaleLod1 codeSpace="../../codelists/PublicSurveyDataQualityAttribute_srcScale.xml">1</uro:srcScaleLod1>
<uro:publicSurveySrcDescLod0 codeSpace="../../codelists/PublicSurveyDataQualityAttribute_publicSurveySrcDesc.xml">023</uro:publicSurveySrcDescLod0>
<uro:publicSurveySrcDescLod1 codeSpace="../../codelists/PublicSurveyDataQualityAttribute_publicSurveySrcDesc.xml">023</uro:publicSurveySrcDescLod1>
</uro:PublicSurveyDataQualityAttribute>
</uro:publicSurveyDataQualityAttribute>
</uro:DataQualityAttribute>
</uro:bldgDataQualityAttribute>
<uro:bldgKeyValuePairAttribute>
<uro:KeyValuePairAttribute>
<uro:key codeSpace="../../codelists/KeyValuePairAttribute_key.xml">100</uro:key>
<uro:codeValue codeSpace="../../codelists/KeyValuePairAttribute_key100.xml">11</uro:codeValue>
</uro:KeyValuePairAttribute>
</uro:bldgKeyValuePairAttribute>
<uro:bldgKeyValuePairAttribute>
<uro:KeyValuePairAttribute>
<uro:key codeSpace="../../codelists/KeyValuePairAttribute_key.xml">101</uro:key>
<uro:codeValue codeSpace="../../codelists/KeyValuePairAttribute_key101.xml">1</uro:codeValue>
</uro:KeyValuePairAttribute>
</uro:bldgKeyValuePairAttribute>
<uro:bldgKeyValuePairAttribute>
<uro:KeyValuePairAttribute>
<uro:key codeSpace="../../codelists/KeyValuePairAttribute_key.xml">102</uro:key>
<uro:codeValue codeSpace="../../codelists/KeyValuePairAttribute_key102.xml">0</uro:codeValue>
</uro:KeyValuePairAttribute>
</uro:bldgKeyValuePairAttribute>
<uro:bldgKeyValuePairAttribute>
<uro:KeyValuePairAttribute>
<uro:key codeSpace="../../codelists/KeyValuePairAttribute_key.xml">103</uro:key>
<uro:codeValue codeSpace="../../codelists/KeyValuePairAttribute_key103.xml">0</uro:codeValue>
</uro:KeyValuePairAttribute>
</uro:bldgKeyValuePairAttribute>
<uro:bldgKeyValuePairAttribute>
<uro:KeyValuePairAttribute>
<uro:key codeSpace="../../codelists/KeyValuePairAttribute_key.xml">104</uro:key>
<uro:codeValue codeSpace="../../codelists/KeyValuePairAttribute_key104.xml">0</uro:codeValue>
</uro:KeyValuePairAttribute>
</uro:bldgKeyValuePairAttribute>
<uro:bldgKeyValuePairAttribute>
<uro:KeyValuePairAttribute>
<uro:key codeSpace="../../codelists/KeyValuePairAttribute_key.xml">105</uro:key>
<uro:codeValue codeSpace="../../codelists/KeyValuePairAttribute_key105.xml">9</uro:codeValue>
</uro:KeyValuePairAttribute>
</uro:bldgKeyValuePairAttribute>
<uro:bldgKeyValuePairAttribute>
<uro:KeyValuePairAttribute>
<uro:key codeSpace="../../codelists/KeyValuePairAttribute_key.xml">106</uro:key>
<uro:codeValue codeSpace="../../codelists/KeyValuePairAttribute_key106.xml">10</uro:codeValue>
</uro:KeyValuePairAttribute>
</uro:bldgKeyValuePairAttribute>
</bldg:Building>
</core:cityObjectMember>
<core:cityObjectMember>
<bldg:Building gml:id="bldg_7c9042bf-dec3-42a9-a77e-05d2c187c1a3">
<core:creationDate>2024-03-15</core:creationDate>
<gen:stringAttribute name="延べ面積換算係数">
<gen:value>1.00</gen:value>
</gen:stringAttribute>
<gen:stringAttribute name="大字・町コード">
<gen:value>35</gen:value>
</gen:stringAttribute>
<gen:stringAttribute name="13+区市町村コード+大字・町コード+町・丁目コード">
<gen:value>13101035000</gen:value>
</gen:stringAttribute>
<gen:stringAttribute name="地区計画">
<gen:value>紀尾井町地区</gen:value>
</gen:stringAttribute>
<bldg:class codeSpace="../../codelists/Building_class.xml">3002</bldg:class>
<bldg:usage codeSpace="../../codelists/Building_usage.xml">401</bldg:usage>
<bldg:measuredHeight uom="m">15.3</bldg:measuredHeight>
<bldg:storeysAboveGround>3</bldg:storeysAboveGround>
<bldg:storeysBelowGround>0</bldg:storeysBelowGround>
<bldg:lod0RoofEdge>
<gml:MultiSurface srsName="http://www.opengis.net/def/crs/EPSG/0/6697" srsDimension="3">
<gml:surfaceMember>
<gml:Polygon>
<gml:exterior>
<gml:LinearRing>
<gml:posList>35.681074929083024 139.737211067555 0 35.68115280167914 139.73720368264816 0 35.681149514216756 139.7371504364689 0 35.681071641623944 139.73715782142722 0 35.681074929083024 139.737211067555 0</gml:posList>
</gml:LinearRing>
</gml:exterior>
</gml:Polygon>
</gml:surfaceMember>
</gml:MultiSurface>
</bldg:lod0RoofEdge>
<bldg:lod1Solid>
<gml:Solid srsName="http://www.opengis.net/def/crs/EPSG/0/6697" srsDimension="3">
<gml:exterior>
<gml:CompositeSurface>
<gml:surfaceMember>
<gml:Polygon>
<gml:exterior>
<gml:LinearRing>
<gml:posList>35.681074929083024 139.737211067555 29.919356 35.681071641623944 139.73715782142722 29.919356 35.681149514216756 139.7371504364689 29.919356 35.68115280167914 139.73720368264816 29.919356 35.681074929083024 139.737211067555 29.919356</gml:posList>
</gml:LinearRing>
</gml:exterior>
</gml:Polygon>
</gml:surfaceMember>
<gml:surfaceMember>
<gml:Polygon>
<gml:exterior>
<gml:LinearRing>
<gml:posList>35.681074929083024 139.737211067555 29.919356 35.68115280167914 139.73720368264816 29.919356 35.68115280167914 139.73720368264816 42.06 35.681074929083024 139.737211067555 42.06 35.681074929083024 139.737211067555 29.919356</gml:posList>
</gml:LinearRing>
</gml:exterior>
</gml:Polygon>
</gml:surfaceMember>
<gml:surfaceMember>
<gml:Polygon>
<gml:exterior>
<gml:LinearRing>
<gml:posList>35.68115280167914 139.73720368264816 29.919356 35.681149514216756 139.7371504364689 29.919356 35.681149514216756 139.7371504364689 42.06 35.68115280167914 139.73720368264816 42.06 35.68115280167914 139.73720368264816 29.919356</gml:posList>
</gml:LinearRing>
</gml:exterior>
</gml:Polygon>
</gml:surfaceMember>
<gml:surfaceMember>
<gml:Polygon>
<gml:exterior>
<gml:LinearRing>
<gml:posList>35.681149514216756 139.7371504364689 29.919356 35.681071641623944 139.73715782142722 29.919356 35.681071641623944 139.73715782142722 42.06 35.681149514216756 139.7371504364689 42.06 35.681149514216756 139.7371504364689 29.919356</gml:posList>
</gml:LinearRing>
</gml:exterior>
</gml:Polygon>
</gml:surfaceMember>
<gml:surfaceMember>
<gml:Polygon>
<gml:exterior>
<gml:LinearRing>
<gml:posList>35.681071641623944 139.73715782142722 29.919356 35.681074929083024 139.737211067555 29.919356 35.681074929083024 139.737211067555 42.06 35.681071641623944 139.73715782142722 42.06 35.681071641623944 139.73715782142722 29.919356</gml:posList>
</gml:LinearRing>
</gml:exterior>
</gml:Polygon>
</gml:surfaceMember>
<gml:surfaceMember>
<gml:Polygon>
<gml:exterior>
<gml:LinearRing>
<gml:posList>35.681074929083024 139.737211067555 42.06 35.68115280167914 139.73720368264816 42.06 35.681149514216756 139.7371504364689 42.06 35.681071641623944 139.73715782142722 42.06 35.681074929083024 139.737211067555 42.06</gml:posList>
</gml:LinearRing>
</gml:exterior>
</gml:Polygon>
</gml:surfaceMember>
</gml:CompositeSurface>
</gml:exterior>
</gml:Solid>
</bldg:lod1Solid>
<bldg:address>
<core:Address>
<core:xalAddress>
<xAL:AddressDetails>
<xAL:Country>
<xAL:CountryName>日本</xAL:CountryName>
<xAL:Locality>
<xAL:LocalityName Type="Town">東京都千代田区紀尾井町</xAL:LocalityName>
</xAL:Locality>
</xAL:Country>
</xAL:AddressDetails>
</core:xalAddress>
</core:Address>
</bldg:address>
<uro:buildingIDAttribute>
<uro:BuildingIDAttribute>
<uro:buildingID>13101-bldg-4903</uro:buildingID>
<uro:prefecture codeSpace="../../codelists/Common_localPublicAuthorities.xml">13</uro:prefecture>
<uro:city codeSpace="../../codelists/Common_localPublicAuthorities.xml">13101</uro:city>
</uro:BuildingIDAttribute>
</uro:buildingIDAttribute>
<uro:buildingDetailAttribute>
<uro:BuildingDetailAttribute>
<uro:buildingRoofEdgeArea uom="m2">223.04751</uro:buildingRoofEdgeArea>
<uro:fireproofStructureType codeSpace="../../codelists/BuildingDetailAttribute_fireproofStructureType.xml">1001</uro:fireproofStructureType>
<uro:urbanPlanType codeSpace="../../codelists/Common_urbanPlanType.xml">21</uro:urbanPlanType>
<uro:areaClassificationType codeSpace="../../codelists/Common_areaClassificationType.xml">22</uro:areaClassificationType>
<uro:districtsAndZonesType codeSpace="../../codelists/Common_districtsAndZonesType.xml">6</uro:districtsAndZonesType>
<uro:landUseType codeSpace="../../codelists/Common_landUseType.xml">212</uro:landUseType>
<uro:detailedUsage codeSpace="../../codelists/BuildingDetailAttribute_detailedUsage.xml">1210</uro:detailedUsage>
<uro:specifiedBuildingCoverageRate>60</uro:specifiedBuildingCoverageRate>
<uro:specifiedFloorAreaRate>400</uro:specifiedFloorAreaRate>
<uro:surveyYear>2021</uro:surveyYear>
</uro:BuildingDetailAttribute>
</uro:buildingDetailAttribute>
<uro:bldgDisasterRiskAttribute>
<uro:RiverFloodingRiskAttribute>
<uro:description codeSpace="../../codelists/RiverFloodingRiskAttribute_description.xml">10</uro:description>
<uro:rank codeSpace="../../codelists/RiverFloodingRiskAttribute_rank.xml">1</uro:rank>
<uro:depth uom="m">0.08</uro:depth>
<uro:adminType codeSpace="../../codelists/RiverFloodingRiskAttribute_adminType.xml">2</uro:adminType>
<uro:scale codeSpace="../../codelists/RiverFloodingRiskAttribute_scale.xml">2</uro:scale>
</uro:RiverFloodingRiskAttribute>
</uro:bldgDisasterRiskAttribute>
<uro:bldgDataQualityAttribute>
<uro:DataQualityAttribute>
<uro:geometrySrcDescLod0 codeSpace="../../codelists/DataQualityAttribute_geometrySrcDesc.xml">000</uro:geometrySrcDescLod0>
<uro:geometrySrcDescLod1 codeSpace="../../codelists/DataQualityAttribute_geometrySrcDesc.xml">000</uro:geometrySrcDescLod1>
<uro:geometrySrcDescLod2 codeSpace="../../codelists/DataQualityAttribute_geometrySrcDesc.xml">999</uro:geometrySrcDescLod2>
<uro:geometrySrcDescLod3 codeSpace="../../codelists/DataQualityAttribute_geometrySrcDesc.xml">999</uro:geometrySrcDescLod3>
<uro:thematicSrcDesc codeSpace="../../codelists/DataQualityAttribute_thematicSrcDesc.xml">201</uro:thematicSrcDesc>
<uro:thematicSrcDesc codeSpace="../../codelists/DataQualityAttribute_thematicSrcDesc.xml">000</uro:thematicSrcDesc>
<uro:thematicSrcDesc codeSpace="../../codelists/DataQualityAttribute_thematicSrcDesc.xml">023</uro:thematicSrcDesc>
<uro:thematicSrcDesc codeSpace="../../codelists/DataQualityAttribute_thematicSrcDesc.xml">400</uro:thematicSrcDesc>
<uro:appearanceSrcDescLod2 codeSpace="../../codelists/DataQualityAttribute_appearanceSrcDesc.xml">99</uro:appearanceSrcDescLod2>
<uro:appearanceSrcDescLod3 codeSpace="../../codelists/DataQualityAttribute_appearanceSrcDesc.xml">99</uro:appearanceSrcDescLod3>
<uro:lod1HeightType codeSpace="../../codelists/DataQualityAttribute_lod1HeightType.xml">2</uro:lod1HeightType>
<uro:publicSurveyDataQualityAttribute>
<uro:PublicSurveyDataQualityAttribute>
<uro:srcScaleLod0 codeSpace="../../codelists/PublicSurveyDataQualityAttribute_srcScale.xml">1</uro:srcScaleLod0>
<uro:srcScaleLod1 codeSpace="../../codelists/PublicSurveyDataQualityAttribute_srcScale.xml">1</uro:srcScaleLod1>
<uro:publicSurveySrcDescLod0 codeSpace="../../codelists/PublicSurveyDataQualityAttribute_publicSurveySrcDesc.xml">023</uro:publicSurveySrcDescLod0>
<uro:publicSurveySrcDescLod1 codeSpace="../../codelists/PublicSurveyDataQualityAttribute_publicSurveySrcDesc.xml">023</uro:publicSurveySrcDescLod1>
</uro:PublicSurveyDataQualityAttribute>
</uro:publicSurveyDataQualityAttribute>
</uro:DataQualityAttribute>
</uro:bldgDataQualityAttribute>
<uro:bldgKeyValuePairAttribute>
<uro:KeyValuePairAttribute>
<uro:key codeSpace="../../codelists/KeyValuePairAttribute_key.xml">100</uro:key>
<uro:codeValue codeSpace="../../codelists/KeyValuePairAttribute_key100.xml">11</uro:codeValue>
</uro:KeyValuePairAttribute>
</uro:bldgKeyValuePairAttribute>
<uro:bldgKeyValuePairAttribute>
<uro:KeyValuePairAttribute>
<uro:key codeSpace="../../codelists/KeyValuePairAttribute_key.xml">101</uro:key>
<uro:codeValue codeSpace="../../codelists/KeyValuePairAttribute_key101.xml">1</uro:codeValue>
</uro:KeyValuePairAttribute>
</uro:bldgKeyValuePairAttribute>
<uro:bldgKeyValuePairAttribute>
<uro:KeyValuePairAttribute>
<uro:key codeSpace="../../codelists/KeyValuePairAttribute_key.xml">102</uro:key>
<uro:codeValue codeSpace="../../codelists/KeyValuePairAttribute_key102.xml">0</uro:codeValue>
</uro:KeyValuePairAttribute>
</uro:bldgKeyValuePairAttribute>
<uro:bldgKeyValuePairAttribute>
<uro:KeyValuePairAttribute>
<uro:key codeSpace="../../codelists/KeyValuePairAttribute_key.xml">103</uro:key>
<uro:codeValue codeSpace="../../codelists/KeyValuePairAttribute_key103.xml">0</uro:codeValue>
</uro:KeyValuePairAttribute>
</uro:bldgKeyValuePairAttribute>
<uro:bldgKeyValuePairAttribute>
<uro:KeyValuePairAttribute>
<uro:key codeSpace="../../codelists/KeyValuePairAttribute_key.xml">104</uro:key>
<uro:codeValue codeSpace="../../codelists/KeyValuePairAttribute_key104.xml">0</uro:codeValue>
</uro:KeyValuePairAttribute>
</uro:bldgKeyValuePairAttribute>
<uro:bldgKeyValuePairAttribute>
<uro:KeyValuePairAttribute>
<uro:key codeSpace="../../codelists/KeyValuePairAttribute_key.xml">105</uro:key>
<uro:codeValue codeSpace="../../codelists/KeyValuePairAttribute_key105.xml">9</uro:codeValue>
</uro:KeyValuePairAttribute>
</uro:bldgKeyValuePairAttribute>
<uro:bldgKeyValuePairAttribute>
<uro:KeyValuePairAttribute>
<uro:key codeSpace="../../codelists/KeyValuePairAttribute_key.xml">106</uro:key>
<uro:codeValue codeSpace="../../codelists/KeyValuePairAttribute_key106.xml">10</uro:codeValue>
</uro:KeyValuePairAttribute>
</uro:bldgKeyValuePairAttribute>
</bldg:Building>
</core:cityObjectMember>
<core:cityObjectMember>
<bldg:Building gml:id="bldg_6753887e-292e-4a1c-87d7-b8cc0cc7cfbd">
<core:creationDate>2024-03-15</core:creationDate>
<gen:stringAttribute name="延べ面積換算係数">
<gen:value>1.00</gen:value>
</gen:stringAttribute>
<gen:stringAttribute name="説明注記">
<gen:value>トイレ</gen:value>
</gen:stringAttribute>
<gen:stringAttribute name="大字・町コード">
<gen:value>35</gen:value>
</gen:stringAttribute>
<gen:stringAttribute name="13+区市町村コード+大字・町コード+町・丁目コード">
<gen:value>13101035000</gen:value>
</gen:stringAttribute>
<gen:stringAttribute name="地区計画">
<gen:value>紀尾井町地区</gen:value>
</gen:stringAttribute>
<bldg:class codeSpace="../../codelists/Building_class.xml">3001</bldg:class>
<bldg:usage codeSpace="../../codelists/Building_usage.xml">461</bldg:usage>
<bldg:measuredHeight uom="m">6.4</bldg:measuredHeight>
<bldg:storeysAboveGround>1</bldg:storeysAboveGround>
<bldg:storeysBelowGround>0</bldg:storeysBelowGround>
<bldg:lod0RoofEdge>
<gml:MultiSurface srsName="http://www.opengis.net/def/crs/EPSG/0/6697" srsDimension="3">
<gml:surfaceMember>
<gml:Polygon>
<gml:exterior>
<gml:LinearRing>
<gml:posList>35.68094401260879 139.73593090489626 0 35.68095320533729 139.735929347044 0 35.68094258427824 139.7358366696269 0 35.68088887001743 139.73584590456633 0 35.68090384373951 139.73597083594413 0 35.68094791432768 139.7359628280517 0 35.68094401260879 139.73593090489626 0</gml:posList>
</gml:LinearRing>
</gml:exterior>
</gml:Polygon>
</gml:surfaceMember>
</gml:MultiSurface>
</bldg:lod0RoofEdge>
<bldg:lod1Solid>
<gml:Solid srsName="http://www.opengis.net/def/crs/EPSG/0/6697" srsDimension="3">
<gml:exterior>
<gml:CompositeSurface>
<gml:surfaceMember>
<gml:Polygon>
<gml:exterior>
<gml:LinearRing>
<gml:posList>35.68094401260879 139.73593090489626 13.359856 35.68094791432768 139.7359628280517 13.359856 35.68090384373951 139.73597083594413 13.359856 35.68088887001743 139.73584590456633 13.359856 35.68094258427824 139.7358366696269 13.359856 35.68095320533729 139.735929347044 13.359856 35.68094401260879 139.73593090489626 13.359856</gml:posList>
</gml:LinearRing>
</gml:exterior>
</gml:Polygon>
</gml:surfaceMember>
<gml:surfaceMember>
<gml:Polygon>
<gml:exterior>
<gml:LinearRing>
<gml:posList>35.68094401260879 139.73593090489626 13.359856 35.68095320533729 139.735929347044 13.359856 35.68095320533729 139.735929347044 16.53 35.68094401260879 139.73593090489626 16.53 35.68094401260879 139.73593090489626 13.359856</gml:posList>
</gml:LinearRing>
</gml:exterior>
</gml:Polygon>
</gml:surfaceMember>
<gml:surfaceMember>
<gml:Polygon>
<gml:exterior>
<gml:LinearRing>
<gml:posList>35.68095320533729 139.735929347044 13.359856 35.68094258427824 139.7358366696269 13.359856 35.68094258427824 139.7358366696269 16.53 35.68095320533729 139.735929347044 16.53 35.68095320533729 139.735929347044 13.359856</gml:posList>
</gml:LinearRing>
</gml:exterior>
</gml:Polygon>
</gml:surfaceMember>
<gml:surfaceMember>
<gml:Polygon>
<gml:exterior>
<gml:LinearRing>
<gml:posList>35.68094258427824 139.7358366696269 13.359856 35.68088887001743 139.73584590456633 13.359856 35.68088887001743 139.73584590456633 16.53 35.68094258427824 139.7358366696269 16.53 35.68094258427824 139.7358366696269 13.359856</gml:posList>
</gml:LinearRing>
</gml:exterior>
</gml:Polygon>
</gml:surfaceMember>
<gml:surfaceMember>
<gml:Polygon>
<gml:exterior>
<gml:LinearRing>
<gml:posList>35.68088887001743 139.73584590456633 13.359856 35.68090384373951 139.73597083594413 13.359856 35.68090384373951 139.73597083594413 16.53 35.68088887001743 139.73584590456633 16.53 35.68088887001743 139.73584590456633 13.359856</gml:posList>
</gml:LinearRing>
</gml:exterior>
</gml:Polygon>
</gml:surfaceMember>
<gml:surfaceMember>
<gml:Polygon>
<gml:exterior>
<gml:LinearRing>
<gml:posList>35.68090384373951 139.73597083594413 13.359856 35.68094791432768 139.7359628280517 13.359856 35.68094791432768 139.7359628280517 16.53 35.68090384373951 139.73597083594413 16.53 35.68090384373951 139.73597083594413 13.359856</gml:posList>
</gml:LinearRing>
</gml:exterior>
</gml:Polygon>
</gml:surfaceMember>
<gml:surfaceMember>
<gml:Polygon>
<gml:exterior>
<gml:LinearRing>
<gml:posList>35.68094791432768 139.7359628280517 13.359856 35.68094401260879 139.73593090489626 13.359856 35.68094401260879 139.73593090489626 16.53 35.68094791432768 139.7359628280517 16.53 35.68094791432768 139.7359628280517 13.359856</gml:posList>
</gml:LinearRing>
</gml:exterior>
</gml:Polygon>
</gml:surfaceMember>
<gml:surfaceMember>
<gml:Polygon>
<gml:exterior>
<gml:LinearRing>
<gml:posList>35.68094401260879 139.73593090489626 16.53 35.68095320533729 139.735929347044 16.53 35.68094258427824 139.7358366696269 16.53 35.68088887001743 139.73584590456633 16.53 35.68090384373951 139.73597083594413 16.53 35.68094791432768 139.7359628280517 16.53 35.68094401260879 139.73593090489626 16.53</gml:posList>
</gml:LinearRing>
</gml:exterior>
</gml:Polygon>
</gml:surfaceMember>
</gml:CompositeSurface>
</gml:exterior>
</gml:Solid>
</bldg:lod1Solid>
<bldg:address>
<core:Address>
<core:xalAddress>
<xAL:AddressDetails>
<xAL:Country>
<xAL:CountryName>日本</xAL:CountryName>
<xAL:Locality>
<xAL:LocalityName Type="Town">東京都千代田区紀尾井町</xAL:LocalityName>
</xAL:Locality>
</xAL:Country>
</xAL:AddressDetails>
</core:xalAddress>
</core:Address>
</bldg:address>
<uro:buildingIDAttribute>
<uro:BuildingIDAttribute>
<uro:buildingID>13101-bldg-4880</uro:buildingID>
<uro:prefecture codeSpace="../../codelists/Common_localPublicAuthorities.xml">13</uro:prefecture>
<uro:city codeSpace="../../codelists/Common_localPublicAuthorities.xml">13101</uro:city>
</uro:BuildingIDAttribute>
</uro:buildingIDAttribute>
<uro:buildingDetailAttribute>
<uro:BuildingDetailAttribute>
<uro:buildingRoofEdgeArea uom="m2">65.26285</uro:buildingRoofEdgeArea>
<uro:fireproofStructureType codeSpace="../../codelists/BuildingDetailAttribute_fireproofStructureType.xml">1001</uro:fireproofStructureType>
<uro:urbanPlanType codeSpace="../../codelists/Common_urbanPlanType.xml">21</uro:urbanPlanType>
<uro:areaClassificationType codeSpace="../../codelists/Common_areaClassificationType.xml">22</uro:areaClassificationType>
<uro:districtsAndZonesType codeSpace="../../codelists/Common_districtsAndZonesType.xml">6</uro:districtsAndZonesType>
<uro:landUseType codeSpace="../../codelists/Common_landUseType.xml">217</uro:landUseType>
<uro:detailedUsage codeSpace="../../codelists/BuildingDetailAttribute_detailedUsage.xml">0</uro:detailedUsage>
<uro:specifiedBuildingCoverageRate>60</uro:specifiedBuildingCoverageRate>
<uro:specifiedFloorAreaRate>300</uro:specifiedFloorAreaRate>
<uro:surveyYear>2021</uro:surveyYear>
</uro:BuildingDetailAttribute>
</uro:buildingDetailAttribute>
<uro:bldgDisasterRiskAttribute>
<uro:RiverFloodingRiskAttribute>
<uro:description codeSpace="../../codelists/RiverFloodingRiskAttribute_description.xml">10</uro:description>
<uro:rank codeSpace="../../codelists/RiverFloodingRiskAttribute_rank.xml">1</uro:rank>
<uro:depth uom="m">0.08</uro:depth>
<uro:adminType codeSpace="../../codelists/RiverFloodingRiskAttribute_adminType.xml">2</uro:adminType>
<uro:scale codeSpace="../../codelists/RiverFloodingRiskAttribute_scale.xml">2</uro:scale>
</uro:RiverFloodingRiskAttribute>
</uro:bldgDisasterRiskAttribute>
<uro:bldgDataQualityAttribute>
<uro:DataQualityAttribute>
<uro:geometrySrcDescLod0 codeSpace="../../codelists/DataQualityAttribute_geometrySrcDesc.xml">000</uro:geometrySrcDescLod0>
<uro:geometrySrcDescLod1 codeSpace="../../codelists/DataQualityAttribute_geometrySrcDesc.xml">000</uro:geometrySrcDescLod1>
<uro:geometrySrcDescLod2 codeSpace="../../codelists/DataQualityAttribute_geometrySrcDesc.xml">999</uro:geometrySrcDescLod2>
<uro:geometrySrcDescLod3 codeSpace="../../codelists/DataQualityAttribute_geometrySrcDesc.xml">999</uro:geometrySrcDescLod3>
<uro:thematicSrcDesc codeSpace="../../codelists/DataQualityAttribute_thematicSrcDesc.xml">201</uro:thematicSrcDesc>
<uro:thematicSrcDesc codeSpace="../../codelists/DataQualityAttribute_thematicSrcDesc.xml">000</uro:thematicSrcDesc>
<uro:thematicSrcDesc codeSpace="../../codelists/DataQualityAttribute_thematicSrcDesc.xml">023</uro:thematicSrcDesc>
<uro:thematicSrcDesc codeSpace="../../codelists/DataQualityAttribute_thematicSrcDesc.xml">400</uro:thematicSrcDesc>
<uro:appearanceSrcDescLod2 codeSpace="../../codelists/DataQualityAttribute_appearanceSrcDesc.xml">99</uro:appearanceSrcDescLod2>
<uro:appearanceSrcDescLod3 codeSpace="../../codelists/DataQualityAttribute_appearanceSrcDesc.xml">99</uro:appearanceSrcDescLod3>
<uro:lod1HeightType codeSpace="../../codelists/DataQualityAttribute_lod1HeightType.xml">2</uro:lod1HeightType>
<uro:publicSurveyDataQualityAttribute>
<uro:PublicSurveyDataQualityAttribute>
<uro:srcScaleLod0 codeSpace="../../codelists/PublicSurveyDataQualityAttribute_srcScale.xml">1</uro:srcScaleLod0>
<uro:srcScaleLod1 codeSpace="../../codelists/PublicSurveyDataQualityAttribute_srcScale.xml">1</uro:srcScaleLod1>
<uro:publicSurveySrcDescLod0 codeSpace="../../codelists/PublicSurveyDataQualityAttribute_publicSurveySrcDesc.xml">023</uro:publicSurveySrcDescLod0>
<uro:publicSurveySrcDescLod1 codeSpace="../../codelists/PublicSurveyDataQualityAttribute_publicSurveySrcDesc.xml">023</uro:publicSurveySrcDescLod1>
</uro:PublicSurveyDataQualityAttribute>
</uro:publicSurveyDataQualityAttribute>
</uro:DataQualityAttribute>
</uro:bldgDataQualityAttribute>
<uro:bldgKeyValuePairAttribute>
<uro:KeyValuePairAttribute>
<uro:key codeSpace="../../codelists/KeyValuePairAttribute_key.xml">100</uro:key>
<uro:codeValue codeSpace="../../codelists/KeyValuePairAttribute_key100.xml">11</uro:codeValue>
</uro:KeyValuePairAttribute>
</uro:bldgKeyValuePairAttribute>
<uro:bldgKeyValuePairAttribute>
<uro:KeyValuePairAttribute>
<uro:key codeSpace="../../codelists/KeyValuePairAttribute_key.xml">101</uro:key>
<uro:codeValue codeSpace="../../codelists/KeyValuePairAttribute_key101.xml">1</uro:codeValue>
</uro:KeyValuePairAttribute>
</uro:bldgKeyValuePairAttribute>
<uro:bldgKeyValuePairAttribute>
<uro:KeyValuePairAttribute>
<uro:key codeSpace="../../codelists/KeyValuePairAttribute_key.xml">102</uro:key>
<uro:codeValue codeSpace="../../codelists/KeyValuePairAttribute_key102.xml">3</uro:codeValue>
</uro:KeyValuePairAttribute>
</uro:bldgKeyValuePairAttribute>
<uro:bldgKeyValuePairAttribute>
<uro:KeyValuePairAttribute>
<uro:key codeSpace="../../codelists/KeyValuePairAttribute_key.xml">103</uro:key>
<uro:codeValue codeSpace="../../codelists/KeyValuePairAttribute_key103.xml">0</uro:codeValue>
</uro:KeyValuePairAttribute>
</uro:bldgKeyValuePairAttribute>
<uro:bldgKeyValuePairAttribute>
<uro:KeyValuePairAttribute>
<uro:key codeSpace="../../codelists/KeyValuePairAttribute_key.xml">104</uro:key>
<uro:codeValue codeSpace="../../codelists/KeyValuePairAttribute_key104.xml">2</uro:codeValue>
</uro:KeyValuePairAttribute>
</uro:bldgKeyValuePairAttribute>
<uro:bldgKeyValuePairAttribute>
<uro:KeyValuePairAttribute>
<uro:key codeSpace="../../codelists/KeyValuePairAttribute_key.xml">105</uro:key>
<uro:codeValue codeSpace="../../codelists/KeyValuePairAttribute_key105.xml">9</uro:codeValue>
</uro:KeyValuePairAttribute>
</uro:bldgKeyValuePairAttribute>
<uro:bldgKeyValuePairAttribute>
<uro:KeyValuePairAttribute>
<uro:key codeSpace="../../codelists/KeyValuePairAttribute_key.xml">106</uro:key>
<uro:codeValue codeSpace="../../codelists/KeyValuePairAttribute_key106.xml">20</uro:codeValue>
</uro:KeyValuePairAttribute>
</uro:bldgKeyValuePairAttribute>
</bldg:Building>
</core:cityObjectMember>
<core:cityObjectMember>
<bldg:Building gml:id="bldg_e6a125c2-19ba-4cb8-93e2-3bbb75b30141">
<core:creationDate>2024-03-15</core:creationDate>
<gen:stringAttribute name="延べ面積換算係数">
<gen:value>1.00</gen:value>
</gen:stringAttribute>
<gen:stringAttribute name="大字・町コード">
<gen:value>35</gen:value>
</gen:stringAttribute>
<gen:stringAttribute name="13+区市町村コード+大字・町コード+町・丁目コード">
<gen:value>13101035000</gen:value>
</gen:stringAttribute>
<gen:stringAttribute name="地区計画">
<gen:value>紀尾井町地区</gen:value>
</gen:stringAttribute>
<bldg:class codeSpace="../../codelists/Building_class.xml">3002</bldg:class>
<bldg:usage codeSpace="../../codelists/Building_usage.xml">412</bldg:usage>
<bldg:measuredHeight uom="m">19.2</bldg:measuredHeight>
<bldg:storeysAboveGround>6</bldg:storeysAboveGround>
<bldg:storeysBelowGround>0</bldg:storeysBelowGround>
<bldg:lod0RoofEdge>
<gml:MultiSurface srsName="http://www.opengis.net/def/crs/EPSG/0/6697" srsDimension="3">
<gml:surfaceMember>
<gml:Polygon>
<gml:exterior>
<gml:LinearRing>
<gml:posList>35.681865002585965 139.73735097995205 0 35.68189753985777 139.7373481790228 0 35.681892421071566 139.73725902903905 0 35.68172703087352 139.7372733685179 0 35.68173516555055 139.7374144394798 0 35.68186801858057 139.7374030116772 0 35.681865002585965 139.73735097995205 0</gml:posList>
</gml:LinearRing>
</gml:exterior>
</gml:Polygon>
</gml:surfaceMember>
</gml:MultiSurface>
</bldg:lod0RoofEdge>
<bldg:lod1Solid>
<gml:Solid srsName="http://www.opengis.net/def/crs/EPSG/0/6697" srsDimension="3">
<gml:exterior>
<gml:CompositeSurface>
<gml:surfaceMember>
<gml:Polygon>
<gml:exterior>
<gml:LinearRing>
<gml:posList>35.681865002585965 139.73735097995205 29.749956 35.68186801858057 139.7374030116772 29.749956 35.68173516555055 139.7374144394798 29.749956 35.68172703087352 139.7372733685179 29.749956 35.681892421071566 139.73725902903905 29.749956 35.68189753985777 139.7373481790228 29.749956 35.681865002585965 139.73735097995205 29.749956</gml:posList>
</gml:LinearRing>
</gml:exterior>
</gml:Polygon>
</gml:surfaceMember>
<gml:surfaceMember>
<gml:Polygon>
<gml:exterior>
<gml:LinearRing>
<gml:posList>35.681865002585965 139.73735097995205 29.749956 35.68189753985777 139.7373481790228 29.749956 35.68189753985777 139.7373481790228 46.09 35.681865002585965 139.73735097995205 46.09 35.681865002585965 139.73735097995205 29.749956</gml:posList>
</gml:LinearRing>
</gml:exterior>
</gml:Polygon>
</gml:surfaceMember>
<gml:surfaceMember>
<gml:Polygon>
<gml:exterior>
<gml:LinearRing>
<gml:posList>35.68189753985777 139.7373481790228 29.749956 35.681892421071566 139.73725902903905 29.749956 35.681892421071566 139.73725902903905 46.09 35.68189753985777 139.7373481790228 46.09 35.68189753985777 139.7373481790228 29.749956</gml:posList>
</gml:LinearRing>
</gml:exterior>
</gml:Polygon>
</gml:surfaceMember>
<gml:surfaceMember>
<gml:Polygon>
<gml:exterior>
<gml:LinearRing>
<gml:posList>35.681892421071566 139.73725902903905 29.749956 35.68172703087352 139.7372733685179 29.749956 35.68172703087352 139.7372733685179 46.09 35.681892421071566 139.73725902903905 46.09 35.681892421071566 139.73725902903905 29.749956</gml:posList>
</gml:LinearRing>
</gml:exterior>
</gml:Polygon>
</gml:surfaceMember>
<gml:surfaceMember>
<gml:Polygon>
<gml:exterior>
<gml:LinearRing>
<gml:posList>35.68172703087352 139.7372733685179 29.749956 35.68173516555055 139.7374144394798 29.749956 35.68173516555055 139.7374144394798 46.09 35.68172703087352 139.7372733685179 46.09 35.68172703087352 139.7372733685179 29.749956</gml:posList>
</gml:LinearRing>
</gml:exterior>
</gml:Polygon>
</gml:surfaceMember>
<gml:surfaceMember>
<gml:Polygon>
<gml:exterior>
<gml:LinearRing>
<gml:posList>35.68173516555055 139.7374144394798 29.749956 35.68186801858057 139.7374030116772 29.749956 35.68186801858057 139.7374030116772 46.09 35.68173516555055 139.7374144394798 46.09 35.68173516555055 139.7374144394798 29.749956</gml:posList>
</gml:LinearRing>
</gml:exterior>
</gml:Polygon>
</gml:surfaceMember>
<gml:surfaceMember>
<gml:Polygon>
<gml:exterior>
<gml:LinearRing>
<gml:posList>35.68186801858057 139.7374030116772 29.749956 35.681865002585965 139.73735097995205 29.749956 35.681865002585965 139.73735097995205 46.09 35.68186801858057 139.7374030116772 46.09 35.68186801858057 139.7374030116772 29.749956</gml:posList>
</gml:LinearRing>
</gml:exterior>
</gml:Polygon>
</gml:surfaceMember>
<gml:surfaceMember>
<gml:Polygon>
<gml:exterior>
<gml:LinearRing>
<gml:posList>35.681865002585965 139.73735097995205 46.09 35.68189753985777 139.7373481790228 46.09 35.681892421071566 139.73725902903905 46.09 35.68172703087352 139.7372733685179 46.09 35.68173516555055 139.7374144394798 46.09 35.68186801858057 139.7374030116772 46.09 35.681865002585965 139.73735097995205 46.09</gml:posList>
</gml:LinearRing>
</gml:exterior>
</gml:Polygon>
</gml:surfaceMember>
</gml:CompositeSurface>
</gml:exterior>
</gml:Solid>
</bldg:lod1Solid>
<bldg:address>
<core:Address>
<core:xalAddress>
<xAL:AddressDetails>
<xAL:Country>
<xAL:CountryName>日本</xAL:CountryName>
<xAL:Locality>
<xAL:LocalityName Type="Town">東京都千代田区紀尾井町</xAL:LocalityName>
</xAL:Locality>
</xAL:Country>
</xAL:AddressDetails>
</core:xalAddress>
</core:Address>
</bldg:address>
<uro:buildingIDAttribute>
<uro:BuildingIDAttribute>
<uro:buildingID>13101-bldg-5005</uro:buildingID>
<uro:prefecture codeSpace="../../codelists/Common_localPublicAuthorities.xml">13</uro:prefecture>
<uro:city codeSpace="../../codelists/Common_localPublicAuthorities.xml">13101</uro:city>
</uro:BuildingIDAttribute>
</uro:buildingIDAttribute>
<uro:buildingDetailAttribute>
<uro:BuildingDetailAttribute>
<uro:buildingRoofEdgeArea uom="m2">206.88261</uro:buildingRoofEdgeArea>
<uro:fireproofStructureType codeSpace="../../codelists/BuildingDetailAttribute_fireproofStructureType.xml">1001</uro:fireproofStructureType>
<uro:urbanPlanType codeSpace="../../codelists/Common_urbanPlanType.xml">21</uro:urbanPlanType>
<uro:areaClassificationType codeSpace="../../codelists/Common_areaClassificationType.xml">22</uro:areaClassificationType>
<uro:districtsAndZonesType codeSpace="../../codelists/Common_districtsAndZonesType.xml">6</uro:districtsAndZonesType>
<uro:landUseType codeSpace="../../codelists/Common_landUseType.xml">211</uro:landUseType>
<uro:detailedUsage codeSpace="../../codelists/BuildingDetailAttribute_detailedUsage.xml">1320</uro:detailedUsage>
<uro:specifiedBuildingCoverageRate>60</uro:specifiedBuildingCoverageRate>
<uro:specifiedFloorAreaRate>400</uro:specifiedFloorAreaRate>
<uro:surveyYear>2021</uro:surveyYear>
</uro:BuildingDetailAttribute>
</uro:buildingDetailAttribute>
<uro:bldgDisasterRiskAttribute>
<uro:RiverFloodingRiskAttribute>
<uro:description codeSpace="../../codelists/RiverFloodingRiskAttribute_description.xml">10</uro:description>
<uro:rank codeSpace="../../codelists/RiverFloodingRiskAttribute_rank.xml">1</uro:rank>
<uro:depth uom="m">0.07</uro:depth>
<uro:adminType codeSpace="../../codelists/RiverFloodingRiskAttribute_adminType.xml">2</uro:adminType>
<uro:scale codeSpace="../../codelists/RiverFloodingRiskAttribute_scale.xml">2</uro:scale>
</uro:RiverFloodingRiskAttribute>
</uro:bldgDisasterRiskAttribute>
<uro:bldgDataQualityAttribute>
<uro:DataQualityAttribute>
<uro:geometrySrcDescLod0 codeSpace="../../codelists/DataQualityAttribute_geometrySrcDesc.xml">000</uro:geometrySrcDescLod0>
<uro:geometrySrcDescLod1 codeSpace="../../codelists/DataQualityAttribute_geometrySrcDesc.xml">000</uro:geometrySrcDescLod1>
<uro:geometrySrcDescLod2 codeSpace="../../codelists/DataQualityAttribute_geometrySrcDesc.xml">999</uro:geometrySrcDescLod2>
<uro:geometrySrcDescLod3 codeSpace="../../codelists/DataQualityAttribute_geometrySrcDesc.xml">999</uro:geometrySrcDescLod3>
<uro:thematicSrcDesc codeSpace="../../codelists/DataQualityAttribute_thematicSrcDesc.xml">201</uro:thematicSrcDesc>
<uro:thematicSrcDesc codeSpace="../../codelists/DataQualityAttribute_thematicSrcDesc.xml">000</uro:thematicSrcDesc>
<uro:thematicSrcDesc codeSpace="../../codelists/DataQualityAttribute_thematicSrcDesc.xml">023</uro:thematicSrcDesc>
<uro:thematicSrcDesc codeSpace="../../codelists/DataQualityAttribute_thematicSrcDesc.xml">400</uro:thematicSrcDesc>
<uro:appearanceSrcDescLod2 codeSpace="../../codelists/DataQualityAttribute_appearanceSrcDesc.xml">99</uro:appearanceSrcDescLod2>
<uro:appearanceSrcDescLod3 codeSpace="../../codelists/DataQualityAttribute_appearanceSrcDesc.xml">99</uro:appearanceSrcDescLod3>
<uro:lod1HeightType codeSpace="../../codelists/DataQualityAttribute_lod1HeightType.xml">2</uro:lod1HeightType>
<uro:publicSurveyDataQualityAttribute>
<uro:PublicSurveyDataQualityAttribute>
<uro:srcScaleLod0 codeSpace="../../codelists/PublicSurveyDataQualityAttribute_srcScale.xml">1</uro:srcScaleLod0>
<uro:srcScaleLod1 codeSpace="../../codelists/PublicSurveyDataQualityAttribute_srcScale.xml">1</uro:srcScaleLod1>
<uro:publicSurveySrcDescLod0 codeSpace="../../codelists/PublicSurveyDataQualityAttribute_publicSurveySrcDesc.xml">023</uro:publicSurveySrcDescLod0>
<uro:publicSurveySrcDescLod1 codeSpace="../../codelists/PublicSurveyDataQualityAttribute_publicSurveySrcDesc.xml">023</uro:publicSurveySrcDescLod1>
</uro:PublicSurveyDataQualityAttribute>
</uro:publicSurveyDataQualityAttribute>
</uro:DataQualityAttribute>
</uro:bldgDataQualityAttribute>
<uro:bldgKeyValuePairAttribute>
<uro:KeyValuePairAttribute>
<uro:key codeSpace="../../codelists/KeyValuePairAttribute_key.xml">100</uro:key>
<uro:codeValue codeSpace="../../codelists/KeyValuePairAttribute_key100.xml">11</uro:codeValue>
</uro:KeyValuePairAttribute>
</uro:bldgKeyValuePairAttribute>
<uro:bldgKeyValuePairAttribute>
<uro:KeyValuePairAttribute>
<uro:key codeSpace="../../codelists/KeyValuePairAttribute_key.xml">101</uro:key>
<uro:codeValue codeSpace="../../codelists/KeyValuePairAttribute_key101.xml">1</uro:codeValue>
</uro:KeyValuePairAttribute>
</uro:bldgKeyValuePairAttribute>
<uro:bldgKeyValuePairAttribute>
<uro:KeyValuePairAttribute>
<uro:key codeSpace="../../codelists/KeyValuePairAttribute_key.xml">102</uro:key>
<uro:codeValue codeSpace="../../codelists/KeyValuePairAttribute_key102.xml">2</uro:codeValue>
</uro:KeyValuePairAttribute>
</uro:bldgKeyValuePairAttribute>
<uro:bldgKeyValuePairAttribute>
<uro:KeyValuePairAttribute>
<uro:key codeSpace="../../codelists/KeyValuePairAttribute_key.xml">103</uro:key>
<uro:codeValue codeSpace="../../codelists/KeyValuePairAttribute_key103.xml">0</uro:codeValue>
</uro:KeyValuePairAttribute>
</uro:bldgKeyValuePairAttribute>
<uro:bldgKeyValuePairAttribute>
<uro:KeyValuePairAttribute>
<uro:key codeSpace="../../codelists/KeyValuePairAttribute_key.xml">104</uro:key>
<uro:codeValue codeSpace="../../codelists/KeyValuePairAttribute_key104.xml">0</uro:codeValue>
</uro:KeyValuePairAttribute>
</uro:bldgKeyValuePairAttribute>
<uro:bldgKeyValuePairAttribute>
<uro:KeyValuePairAttribute>
<uro:key codeSpace="../../codelists/KeyValuePairAttribute_key.xml">105</uro:key>
<uro:codeValue codeSpace="../../codelists/KeyValuePairAttribute_key105.xml">9</uro:codeValue>
</uro:KeyValuePairAttribute>
</uro:bldgKeyValuePairAttribute>
<uro:bldgKeyValuePairAttribute>
<uro:KeyValuePairAttribute>
<uro:key codeSpace="../../codelists/KeyValuePairAttribute_key.xml">106</uro:key>
<uro:codeValue codeSpace="../../codelists/KeyValuePairAttribute_key106.xml">10</uro:codeValue>
</uro:KeyValuePairAttribute>
</uro:bldgKeyValuePairAttribute>
</bldg:Building>
</core:cityObjectMember>
<core:cityObjectMember>
<bldg:Building gml:id="bldg_15b339d1-24fc-410f-988c-235a1dda20b8">
<core:creationDate>2024-03-15</core:creationDate>
<gen:stringAttribute name="延べ面積換算係数">
<gen:value>1.00</gen:value>
</gen:stringAttribute>
<gen:stringAttribute name="大字・町コード">
<gen:value>35</gen:value>
</gen:stringAttribute>
<gen:stringAttribute name="13+区市町村コード+大字・町コード+町・丁目コード">
<gen:value>13101035000</gen:value>
</gen:stringAttribute>
<gen:stringAttribute name="地区計画">
<gen:value>紀尾井町地区</gen:value>
</gen:stringAttribute>
<bldg:class codeSpace="../../codelists/Building_class.xml">3002</bldg:class>
<bldg:usage codeSpace="../../codelists/Building_usage.xml">412</bldg:usage>
<bldg:measuredHeight uom="m">28.5</bldg:measuredHeight>
<bldg:storeysAboveGround>7</bldg:storeysAboveGround>
<bldg:storeysBelowGround>0</bldg:storeysBelowGround>
<bldg:lod0RoofEdge>
<gml:MultiSurface srsName="http://www.opengis.net/def/crs/EPSG/0/6697" srsDimension="3">
<gml:surfaceMember>
<gml:Polygon>
<gml:exterior>
<gml:LinearRing>
<gml:posList>35.68111711308793 139.73687273520164 0 35.681607754472935 139.73679138521115 0 35.681584510178205 139.73658062112744 0 35.681093868935655 139.73666197238396 0 35.68111711308793 139.73687273520164 0</gml:posList>
</gml:LinearRing>
</gml:exterior>
</gml:Polygon>
</gml:surfaceMember>
</gml:MultiSurface>
</bldg:lod0RoofEdge>
<bldg:lod1Solid>
<gml:Solid srsName="http://www.opengis.net/def/crs/EPSG/0/6697" srsDimension="3">
<gml:exterior>
<gml:CompositeSurface>
<gml:surfaceMember>
<gml:Polygon>
<gml:exterior>
<gml:LinearRing>
<gml:posList>35.68111711308793 139.73687273520164 29.749956 35.681093868935655 139.73666197238396 29.749956 35.681584510178205 139.73658062112744 29.749956 35.681607754472935 139.73679138521115 29.749956 35.68111711308793 139.73687273520164 29.749956</gml:posList>
</gml:LinearRing>
</gml:exterior>
</gml:Polygon>
</gml:surfaceMember>
<gml:surfaceMember>
<gml:Polygon>
<gml:exterior>
<gml:LinearRing>
<gml:posList>35.68111711308793 139.73687273520164 29.749956 35.681607754472935 139.73679138521115 29.749956 35.681607754472935 139.73679138521115 51.35 35.68111711308793 139.73687273520164 51.35 35.68111711308793 139.73687273520164 29.749956</gml:posList>
</gml:LinearRing>
</gml:exterior>
</gml:Polygon>
</gml:surfaceMember>
<gml:surfaceMember>
<gml:Polygon>
<gml:exterior>
<gml:LinearRing>
<gml:posList>35.681607754472935 139.73679138521115 29.749956 35.681584510178205 139.73658062112744 29.749956 35.681584510178205 139.73658062112744 51.35 35.681607754472935 139.73679138521115 51.35 35.681607754472935 139.73679138521115 29.749956</gml:posList>
</gml:LinearRing>
</gml:exterior>
</gml:Polygon>
</gml:surfaceMember>
<gml:surfaceMember>
<gml:Polygon>
<gml:exterior>
<gml:LinearRing>
<gml:posList>35.681584510178205 139.73658062112744 29.749956 35.681093868935655 139.73666197238396 29.749956 35.681093868935655 139.73666197238396 51.35 35.681584510178205 139.73658062112744 51.35 35.681584510178205 139.73658062112744 29.749956</gml:posList>
</gml:LinearRing>
</gml:exterior>
</gml:Polygon>
</gml:surfaceMember>
<gml:surfaceMember>
<gml:Polygon>
<gml:exterior>
<gml:LinearRing>
<gml:posList>35.681093868935655 139.73666197238396 29.749956 35.68111711308793 139.73687273520164 29.749956 35.68111711308793 139.73687273520164 51.35 35.681093868935655 139.73666197238396 51.35 35.681093868935655 139.73666197238396 29.749956</gml:posList>
</gml:LinearRing>
</gml:exterior>
</gml:Polygon>
</gml:surfaceMember>
<gml:surfaceMember>
<gml:Polygon>
<gml:exterior>
<gml:LinearRing>
<gml:posList>35.68111711308793 139.73687273520164 51.35 35.681607754472935 139.73679138521115 51.35 35.681584510178205 139.73658062112744 51.35 35.681093868935655 139.73666197238396 51.35 35.68111711308793 139.73687273520164 51.35</gml:posList>
</gml:LinearRing>
</gml:exterior>
</gml:Polygon>
</gml:surfaceMember>
</gml:CompositeSurface>
</gml:exterior>
</gml:Solid>
</bldg:lod1Solid>
<bldg:address>
<core:Address>
<core:xalAddress>
<xAL:AddressDetails>
<xAL:Country>
<xAL:CountryName>日本</xAL:CountryName>
<xAL:Locality>
<xAL:LocalityName Type="Town">東京都千代田区紀尾井町</xAL:LocalityName>
</xAL:Locality>
</xAL:Country>
</xAL:AddressDetails>
</core:xalAddress>
</core:Address>
</bldg:address>
<uro:buildingIDAttribute>
<uro:BuildingIDAttribute>
<uro:buildingID>13101-bldg-4910</uro:buildingID>
<uro:prefecture codeSpace="../../codelists/Common_localPublicAuthorities.xml">13</uro:prefecture>
<uro:city codeSpace="../../codelists/Common_localPublicAuthorities.xml">13101</uro:city>
</uro:BuildingIDAttribute>
</uro:buildingIDAttribute>
<uro:buildingDetailAttribute>
<uro:BuildingDetailAttribute>
<uro:buildingRoofEdgeArea uom="m2">1057.4288</uro:buildingRoofEdgeArea>
<uro:fireproofStructureType codeSpace="../../codelists/BuildingDetailAttribute_fireproofStructureType.xml">1001</uro:fireproofStructureType>
<uro:urbanPlanType codeSpace="../../codelists/Common_urbanPlanType.xml">21</uro:urbanPlanType>
<uro:areaClassificationType codeSpace="../../codelists/Common_areaClassificationType.xml">22</uro:areaClassificationType>
<uro:districtsAndZonesType codeSpace="../../codelists/Common_districtsAndZonesType.xml">6</uro:districtsAndZonesType>
<uro:landUseType codeSpace="../../codelists/Common_landUseType.xml">211</uro:landUseType>
<uro:detailedUsage codeSpace="../../codelists/BuildingDetailAttribute_detailedUsage.xml">1320</uro:detailedUsage>
<uro:specifiedBuildingCoverageRate>60</uro:specifiedBuildingCoverageRate>
<uro:specifiedFloorAreaRate>300</uro:specifiedFloorAreaRate>
<uro:surveyYear>2021</uro:surveyYear>
</uro:BuildingDetailAttribute>
</uro:buildingDetailAttribute>
<uro:bldgDisasterRiskAttribute>
<uro:RiverFloodingRiskAttribute>
<uro:description codeSpace="../../codelists/RiverFloodingRiskAttribute_description.xml">10</uro:description>
<uro:rank codeSpace="../../codelists/RiverFloodingRiskAttribute_rank.xml">1</uro:rank>
<uro:depth uom="m">0.11</uro:depth>
<uro:adminType codeSpace="../../codelists/RiverFloodingRiskAttribute_adminType.xml">2</uro:adminType>
<uro:scale codeSpace="../../codelists/RiverFloodingRiskAttribute_scale.xml">2</uro:scale>
</uro:RiverFloodingRiskAttribute>
</uro:bldgDisasterRiskAttribute>
<uro:bldgDisasterRiskAttribute>
<uro:LandSlideRiskAttribute>
<uro:description codeSpace="../../codelists/LandSlideRiskAttribute_description.xml">1</uro:description>
<uro:areaType codeSpace="../../codelists/LandSlideRiskAttribute_areaType.xml">1</uro:areaType>
</uro:LandSlideRiskAttribute>
</uro:bldgDisasterRiskAttribute>
<uro:bldgDataQualityAttribute>
<uro:DataQualityAttribute>
<uro:geometrySrcDescLod0 codeSpace="../../codelists/DataQualityAttribute_geometrySrcDesc.xml">000</uro:geometrySrcDescLod0>
<uro:geometrySrcDescLod1 codeSpace="../../codelists/DataQualityAttribute_geometrySrcDesc.xml">000</uro:geometrySrcDescLod1>
<uro:geometrySrcDescLod2 codeSpace="../../codelists/DataQualityAttribute_geometrySrcDesc.xml">999</uro:geometrySrcDescLod2>
<uro:geometrySrcDescLod3 codeSpace="../../codelists/DataQualityAttribute_geometrySrcDesc.xml">999</uro:geometrySrcDescLod3>
<uro:thematicSrcDesc codeSpace="../../codelists/DataQualityAttribute_thematicSrcDesc.xml">201</uro:thematicSrcDesc>
<uro:thematicSrcDesc codeSpace="../../codelists/DataQualityAttribute_thematicSrcDesc.xml">000</uro:thematicSrcDesc>
<uro:thematicSrcDesc codeSpace="../../codelists/DataQualityAttribute_thematicSrcDesc.xml">023</uro:thematicSrcDesc>
<uro:thematicSrcDesc codeSpace="../../codelists/DataQualityAttribute_thematicSrcDesc.xml">400</uro:thematicSrcDesc>
<uro:appearanceSrcDescLod2 codeSpace="../../codelists/DataQualityAttribute_appearanceSrcDesc.xml">99</uro:appearanceSrcDescLod2>
<uro:appearanceSrcDescLod3 codeSpace="../../codelists/DataQualityAttribute_appearanceSrcDesc.xml">99</uro:appearanceSrcDescLod3>
<uro:lod1HeightType codeSpace="../../codelists/DataQualityAttribute_lod1HeightType.xml">2</uro:lod1HeightType>
<uro:publicSurveyDataQualityAttribute>
<uro:PublicSurveyDataQualityAttribute>
<uro:srcScaleLod0 codeSpace="../../codelists/PublicSurveyDataQualityAttribute_srcScale.xml">1</uro:srcScaleLod0>
<uro:srcScaleLod1 codeSpace="../../codelists/PublicSurveyDataQualityAttribute_srcScale.xml">1</uro:srcScaleLod1>
<uro:publicSurveySrcDescLod0 codeSpace="../../codelists/PublicSurveyDataQualityAttribute_publicSurveySrcDesc.xml">023</uro:publicSurveySrcDescLod0>
<uro:publicSurveySrcDescLod1 codeSpace="../../codelists/PublicSurveyDataQualityAttribute_publicSurveySrcDesc.xml">023</uro:publicSurveySrcDescLod1>
</uro:PublicSurveyDataQualityAttribute>
</uro:publicSurveyDataQualityAttribute>
</uro:DataQualityAttribute>
</uro:bldgDataQualityAttribute>
<uro:bldgKeyValuePairAttribute>
<uro:KeyValuePairAttribute>
<uro:key codeSpace="../../codelists/KeyValuePairAttribute_key.xml">100</uro:key>
<uro:codeValue codeSpace="../../codelists/KeyValuePairAttribute_key100.xml">11</uro:codeValue>
</uro:KeyValuePairAttribute>
</uro:bldgKeyValuePairAttribute>
<uro:bldgKeyValuePairAttribute>
<uro:KeyValuePairAttribute>
<uro:key codeSpace="../../codelists/KeyValuePairAttribute_key.xml">101</uro:key>
<uro:codeValue codeSpace="../../codelists/KeyValuePairAttribute_key101.xml">1</uro:codeValue>
</uro:KeyValuePairAttribute>
</uro:bldgKeyValuePairAttribute>
<uro:bldgKeyValuePairAttribute>
<uro:KeyValuePairAttribute>
<uro:key codeSpace="../../codelists/KeyValuePairAttribute_key.xml">102</uro:key>
<uro:codeValue codeSpace="../../codelists/KeyValuePairAttribute_key102.xml">0</uro:codeValue>
</uro:KeyValuePairAttribute>
</uro:bldgKeyValuePairAttribute>
<uro:bldgKeyValuePairAttribute>
<uro:KeyValuePairAttribute>
<uro:key codeSpace="../../codelists/KeyValuePairAttribute_key.xml">103</uro:key>
<uro:codeValue codeSpace="../../codelists/KeyValuePairAttribute_key103.xml">0</uro:codeValue>
</uro:KeyValuePairAttribute>
</uro:bldgKeyValuePairAttribute>
<uro:bldgKeyValuePairAttribute>
<uro:KeyValuePairAttribute>
<uro:key codeSpace="../../codelists/KeyValuePairAttribute_key.xml">104</uro:key>
<uro:codeValue codeSpace="../../codelists/KeyValuePairAttribute_key104.xml">0</uro:codeValue>
</uro:KeyValuePairAttribute>
</uro:bldgKeyValuePairAttribute>
<uro:bldgKeyValuePairAttribute>
<uro:KeyValuePairAttribute>
<uro:key codeSpace="../../codelists/KeyValuePairAttribute_key.xml">105</uro:key>
<uro:codeValue codeSpace="../../codelists/KeyValuePairAttribute_key105.xml">9</uro:codeValue>
</uro:KeyValuePairAttribute>
</uro:bldgKeyValuePairAttribute>
<uro:bldgKeyValuePairAttribute>
<uro:KeyValuePairAttribute>
<uro:key codeSpace="../../codelists/KeyValuePairAttribute_key.xml">106</uro:key>
<uro:codeValue codeSpace="../../codelists/KeyValuePairAttribute_key106.xml">20</uro:codeValue>
</uro:KeyValuePairAttribute>
</uro:bldgKeyValuePairAttribute>
</bldg:Building>
</core:cityObjectMember>
<core:cityObjectMember>
<bldg:Building gml:id="bldg_2e3d0729-9972-4a42-b627-53710270e036">
<core:creationDate>2024-03-15</core:creationDate>
<gen:stringAttribute name="地区計画">
<gen:value>紀尾井町地区</gen:value>
</gen:stringAttribute>
<bldg:class codeSpace="../../codelists/Building_class.xml">3001</bldg:class>
<bldg:usage codeSpace="../../codelists/Building_usage.xml">461</bldg:usage>
<bldg:measuredHeight uom="m">57.1</bldg:measuredHeight>
<bldg:storeysAboveGround>9999</bldg:storeysAboveGround>
<bldg:storeysBelowGround>9999</bldg:storeysBelowGround>
<bldg:lod0RoofEdge>
<gml:MultiSurface srsName="http://www.opengis.net/def/crs/EPSG/0/6697" srsDimension="3">
<gml:surfaceMember>
<gml:Polygon>
<gml:exterior>
<gml:LinearRing>
<gml:posList>35.679224231135926 139.7358633957636 0 35.679276312390876 139.73584112698427 0 35.67918853877294 139.73553234640931 0 35.67913645757465 139.73555461536463 0 35.679224231135926 139.7358633957636 0</gml:posList>
</gml:LinearRing>
</gml:exterior>
</gml:Polygon>
</gml:surfaceMember>
</gml:MultiSurface>
</bldg:lod0RoofEdge>
<bldg:lod1Solid>
<gml:Solid srsName="http://www.opengis.net/def/crs/EPSG/0/6697" srsDimension="3">
<gml:exterior>
<gml:CompositeSurface>
<gml:surfaceMember>
<gml:Polygon>
<gml:exterior>
<gml:LinearRing>
<gml:posList>35.679224231135926 139.7358633957636 13.211256 35.67913645757465 139.73555461536463 13.211256 35.67918853877294 139.73553234640931 13.211256 35.679276312390876 139.73584112698427 13.211256 35.679224231135926 139.7358633957636 13.211256</gml:posList>
</gml:LinearRing>
</gml:exterior>
</gml:Polygon>
</gml:surfaceMember>
<gml:surfaceMember>
<gml:Polygon>
<gml:exterior>
<gml:LinearRing>
<gml:posList>35.679224231135926 139.7358633957636 13.211256 35.679276312390876 139.73584112698427 13.211256 35.679276312390876 139.73584112698427 22.9 35.679224231135926 139.7358633957636 22.9 35.679224231135926 139.7358633957636 13.211256</gml:posList>
</gml:LinearRing>
</gml:exterior>
</gml:Polygon>
</gml:surfaceMember>
<gml:surfaceMember>
<gml:Polygon>
<gml:exterior>
<gml:LinearRing>
<gml:posList>35.679276312390876 139.73584112698427 13.211256 35.67918853877294 139.73553234640931 13.211256 35.67918853877294 139.73553234640931 22.9 35.679276312390876 139.73584112698427 22.9 35.679276312390876 139.73584112698427 13.211256</gml:posList>
</gml:LinearRing>
</gml:exterior>
</gml:Polygon>
</gml:surfaceMember>
<gml:surfaceMember>
<gml:Polygon>
<gml:exterior>
<gml:LinearRing>
<gml:posList>35.67918853877294 139.73553234640931 13.211256 35.67913645757465 139.73555461536463 13.211256 35.67913645757465 139.73555461536463 22.9 35.67918853877294 139.73553234640931 22.9 35.67918853877294 139.73553234640931 13.211256</gml:posList>
</gml:LinearRing>
</gml:exterior>
</gml:Polygon>
</gml:surfaceMember>
<gml:surfaceMember>
<gml:Polygon>
<gml:exterior>
<gml:LinearRing>
<gml:posList>35.67913645757465 139.73555461536463 13.211256 35.679224231135926 139.7358633957636 13.211256 35.679224231135926 139.7358633957636 22.9 35.67913645757465 139.73555461536463 22.9 35.67913645757465 139.73555461536463 13.211256</gml:posList>
</gml:LinearRing>
</gml:exterior>
</gml:Polygon>
</gml:surfaceMember>
<gml:surfaceMember>
<gml:Polygon>
<gml:exterior>
<gml:LinearRing>
<gml:posList>35.679224231135926 139.7358633957636 22.9 35.679276312390876 139.73584112698427 22.9 35.67918853877294 139.73553234640931 22.9 35.67913645757465 139.73555461536463 22.9 35.679224231135926 139.7358633957636 22.9</gml:posList>
</gml:LinearRing>
</gml:exterior>
</gml:Polygon>
</gml:surfaceMember>
</gml:CompositeSurface>
</gml:exterior>
</gml:Solid>
</bldg:lod1Solid>
<uro:buildingIDAttribute>
<uro:BuildingIDAttribute>
<uro:buildingID>13101-bldg-4789</uro:buildingID>
<uro:prefecture codeSpace="../../codelists/Common_localPublicAuthorities.xml">13</uro:prefecture>
<uro:city codeSpace="../../codelists/Common_localPublicAuthorities.xml">13101</uro:city>
</uro:BuildingIDAttribute>
</uro:buildingIDAttribute>
<uro:buildingDetailAttribute>
<uro:BuildingDetailAttribute>
<uro:buildingRoofEdgeArea uom="m2">-9999</uro:buildingRoofEdgeArea>
<uro:fireproofStructureType codeSpace="../../codelists/BuildingDetailAttribute_fireproofStructureType.xml">1011</uro:fireproofStructureType>
<uro:urbanPlanType codeSpace="../../codelists/Common_urbanPlanType.xml">21</uro:urbanPlanType>
<uro:areaClassificationType codeSpace="../../codelists/Common_areaClassificationType.xml">22</uro:areaClassificationType>
<uro:districtsAndZonesType codeSpace="../../codelists/Common_districtsAndZonesType.xml">6</uro:districtsAndZonesType>
<uro:landUseType codeSpace="../../codelists/Common_landUseType.xml">212</uro:landUseType>
<uro:detailedUsage codeSpace="../../codelists/BuildingDetailAttribute_detailedUsage.xml">0</uro:detailedUsage>
<uro:specifiedBuildingCoverageRate>60</uro:specifiedBuildingCoverageRate>
<uro:specifiedFloorAreaRate>300</uro:specifiedFloorAreaRate>
<uro:surveyYear>0001</uro:surveyYear>
</uro:BuildingDetailAttribute>
</uro:buildingDetailAttribute>
<uro:bldgDisasterRiskAttribute>
<uro:LandSlideRiskAttribute>
<uro:description codeSpace="../../codelists/LandSlideRiskAttribute_description.xml">1</uro:description>
<uro:areaType codeSpace="../../codelists/LandSlideRiskAttribute_areaType.xml">1</uro:areaType>
</uro:LandSlideRiskAttribute>
</uro:bldgDisasterRiskAttribute>
<uro:bldgDataQualityAttribute>
<uro:DataQualityAttribute>
<uro:geometrySrcDescLod0 codeSpace="../../codelists/DataQualityAttribute_geometrySrcDesc.xml">000</uro:geometrySrcDescLod0>
<uro:geometrySrcDescLod1 codeSpace="../../codelists/DataQualityAttribute_geometrySrcDesc.xml">000</uro:geometrySrcDescLod1>
<uro:geometrySrcDescLod2 codeSpace="../../codelists/DataQualityAttribute_geometrySrcDesc.xml">999</uro:geometrySrcDescLod2>
<uro:geometrySrcDescLod3 codeSpace="../../codelists/DataQualityAttribute_geometrySrcDesc.xml">999</uro:geometrySrcDescLod3>
<uro:thematicSrcDesc codeSpace="../../codelists/DataQualityAttribute_thematicSrcDesc.xml">201</uro:thematicSrcDesc>
<uro:thematicSrcDesc codeSpace="../../codelists/DataQualityAttribute_thematicSrcDesc.xml">000</uro:thematicSrcDesc>
<uro:thematicSrcDesc codeSpace="../../codelists/DataQualityAttribute_thematicSrcDesc.xml">023</uro:thematicSrcDesc>
<uro:thematicSrcDesc codeSpace="../../codelists/DataQualityAttribute_thematicSrcDesc.xml">400</uro:thematicSrcDesc>
<uro:appearanceSrcDescLod2 codeSpace="../../codelists/DataQualityAttribute_appearanceSrcDesc.xml">99</uro:appearanceSrcDescLod2>
<uro:appearanceSrcDescLod3 codeSpace="../../codelists/DataQualityAttribute_appearanceSrcDesc.xml">99</uro:appearanceSrcDescLod3>
<uro:lod1HeightType codeSpace="../../codelists/DataQualityAttribute_lod1HeightType.xml">2</uro:lod1HeightType>
<uro:publicSurveyDataQualityAttribute>
<uro:PublicSurveyDataQualityAttribute>
<uro:srcScaleLod0 codeSpace="../../codelists/PublicSurveyDataQualityAttribute_srcScale.xml">1</uro:srcScaleLod0>
<uro:srcScaleLod1 codeSpace="../../codelists/PublicSurveyDataQualityAttribute_srcScale.xml">1</uro:srcScaleLod1>
<uro:publicSurveySrcDescLod0 codeSpace="../../codelists/PublicSurveyDataQualityAttribute_publicSurveySrcDesc.xml">023</uro:publicSurveySrcDescLod0>
<uro:publicSurveySrcDescLod1 codeSpace="../../codelists/PublicSurveyDataQualityAttribute_publicSurveySrcDesc.xml">023</uro:publicSurveySrcDescLod1>
</uro:PublicSurveyDataQualityAttribute>
</uro:publicSurveyDataQualityAttribute>
</uro:DataQualityAttribute>
</uro:bldgDataQualityAttribute>
<uro:bldgKeyValuePairAttribute>
<uro:KeyValuePairAttribute>
<uro:key codeSpace="../../codelists/KeyValuePairAttribute_key.xml">100</uro:key>
<uro:codeValue codeSpace="../../codelists/KeyValuePairAttribute_key100.xml">99</uro:codeValue>
</uro:KeyValuePairAttribute>
</uro:bldgKeyValuePairAttribute>
<uro:bldgKeyValuePairAttribute>
<uro:KeyValuePairAttribute>
<uro:key codeSpace="../../codelists/KeyValuePairAttribute_key.xml">101</uro:key>
<uro:codeValue codeSpace="../../codelists/KeyValuePairAttribute_key101.xml">9</uro:codeValue>
</uro:KeyValuePairAttribute>
</uro:bldgKeyValuePairAttribute>
<uro:bldgKeyValuePairAttribute>
<uro:KeyValuePairAttribute>
<uro:key codeSpace="../../codelists/KeyValuePairAttribute_key.xml">102</uro:key>
<uro:codeValue codeSpace="../../codelists/KeyValuePairAttribute_key102.xml">9</uro:codeValue>
</uro:KeyValuePairAttribute>
</uro:bldgKeyValuePairAttribute>
<uro:bldgKeyValuePairAttribute>
<uro:KeyValuePairAttribute>
<uro:key codeSpace="../../codelists/KeyValuePairAttribute_key.xml">103</uro:key>
<uro:codeValue codeSpace="../../codelists/KeyValuePairAttribute_key103.xml">9</uro:codeValue>
</uro:KeyValuePairAttribute>
</uro:bldgKeyValuePairAttribute>
<uro:bldgKeyValuePairAttribute>
<uro:KeyValuePairAttribute>
<uro:key codeSpace="../../codelists/KeyValuePairAttribute_key.xml">104</uro:key>
<uro:codeValue codeSpace="../../codelists/KeyValuePairAttribute_key104.xml">9</uro:codeValue>
</uro:KeyValuePairAttribute>
</uro:bldgKeyValuePairAttribute>
<uro:bldgKeyValuePairAttribute>
<uro:KeyValuePairAttribute>
<uro:key codeSpace="../../codelists/KeyValuePairAttribute_key.xml">105</uro:key>
<uro:codeValue codeSpace="../../codelists/KeyValuePairAttribute_key105.xml">9</uro:codeValue>
</uro:KeyValuePairAttribute>
</uro:bldgKeyValuePairAttribute>
<uro:bldgKeyValuePairAttribute>
<uro:KeyValuePairAttribute>
<uro:key codeSpace="../../codelists/KeyValuePairAttribute_key.xml">106</uro:key>
<uro:codeValue codeSpace="../../codelists/KeyValuePairAttribute_key106.xml">20</uro:codeValue>
</uro:KeyValuePairAttribute>
</uro:bldgKeyValuePairAttribute>
</bldg:Building>
</core:cityObjectMember>
<core:cityObjectMember>
<bldg:Building gml:id="bldg_b87cd978-185c-40e3-8bce-6ede207bda1b">
<core:creationDate>2024-03-15</core:creationDate>
<gen:stringAttribute name="延べ面積換算係数">
<gen:value>1.00</gen:value>
</gen:stringAttribute>
<gen:stringAttribute name="大字・町コード">
<gen:value>35</gen:value>
</gen:stringAttribute>
<gen:stringAttribute name="13+区市町村コード+大字・町コード+町・丁目コード">
<gen:value>13101035000</gen:value>
</gen:stringAttribute>
<gen:stringAttribute name="地区計画">
<gen:value>紀尾井町地区</gen:value>
</gen:stringAttribute>
<bldg:class codeSpace="../../codelists/Building_class.xml">3002</bldg:class>
<bldg:usage codeSpace="../../codelists/Building_usage.xml">401</bldg:usage>
<bldg:measuredHeight uom="m">22.6</bldg:measuredHeight>
<bldg:storeysAboveGround>4</bldg:storeysAboveGround>
<bldg:storeysBelowGround>0</bldg:storeysBelowGround>
<bldg:lod0RoofEdge>
<gml:MultiSurface srsName="http://www.opengis.net/def/crs/EPSG/0/6697" srsDimension="3">
<gml:surfaceMember>
<gml:Polygon>
<gml:exterior>
<gml:LinearRing>
<gml:posList>35.68168330056472 139.73725607586027 0 35.681731161662455 139.73725391939755 0 35.68172310829634 139.73698933370844 0 35.681539776080164 139.73699772946773 0 35.68154597880268 139.73720232722837 0 35.68168145002519 139.73719619891298 0 35.68168330056472 139.73725607586027 0</gml:posList>
</gml:LinearRing>
</gml:exterior>
</gml:Polygon>
</gml:surfaceMember>
</gml:MultiSurface>
</bldg:lod0RoofEdge>
<bldg:lod1Solid>
<gml:Solid srsName="http://www.opengis.net/def/crs/EPSG/0/6697" srsDimension="3">
<gml:exterior>
<gml:CompositeSurface>
<gml:surfaceMember>
<gml:Polygon>
<gml:exterior>
<gml:LinearRing>
<gml:posList>35.68168330056472 139.73725607586027 29.949956 35.68168145002519 139.73719619891298 29.949956 35.68154597880268 139.73720232722837 29.949956 35.681539776080164 139.73699772946773 29.949956 35.68172310829634 139.73698933370844 29.949956 35.681731161662455 139.73725391939755 29.949956 35.68168330056472 139.73725607586027 29.949956</gml:posList>
</gml:LinearRing>
</gml:exterior>
</gml:Polygon>
</gml:surfaceMember>
<gml:surfaceMember>
<gml:Polygon>
<gml:exterior>
<gml:LinearRing>
<gml:posList>35.68168330056472 139.73725607586027 29.949956 35.681731161662455 139.73725391939755 29.949956 35.681731161662455 139.73725391939755 43.28 35.68168330056472 139.73725607586027 43.28 35.68168330056472 139.73725607586027 29.949956</gml:posList>
</gml:LinearRing>
</gml:exterior>
</gml:Polygon>
</gml:surfaceMember>
<gml:surfaceMember>
<gml:Polygon>
<gml:exterior>
<gml:LinearRing>
<gml:posList>35.681731161662455 139.73725391939755 29.949956 35.68172310829634 139.73698933370844 29.949956 35.68172310829634 139.73698933370844 43.28 35.681731161662455 139.73725391939755 43.28 35.681731161662455 139.73725391939755 29.949956</gml:posList>
</gml:LinearRing>
</gml:exterior>
</gml:Polygon>
</gml:surfaceMember>
<gml:surfaceMember>
<gml:Polygon>
<gml:exterior>
<gml:LinearRing>
<gml:posList>35.68172310829634 139.73698933370844 29.949956 35.681539776080164 139.73699772946773 29.949956 35.681539776080164 139.73699772946773 43.28 35.68172310829634 139.73698933370844 43.28 35.68172310829634 139.73698933370844 29.949956</gml:posList>
</gml:LinearRing>
</gml:exterior>
</gml:Polygon>
</gml:surfaceMember>
<gml:surfaceMember>
<gml:Polygon>
<gml:exterior>
<gml:LinearRing>
<gml:posList>35.681539776080164 139.73699772946773 29.949956 35.68154597880268 139.73720232722837 29.949956 35.68154597880268 139.73720232722837 43.28 35.681539776080164 139.73699772946773 43.28 35.681539776080164 139.73699772946773 29.949956</gml:posList>
</gml:LinearRing>
</gml:exterior>
</gml:Polygon>
</gml:surfaceMember>
<gml:surfaceMember>
<gml:Polygon>
<gml:exterior>
<gml:LinearRing>
<gml:posList>35.68154597880268 139.73720232722837 29.949956 35.68168145002519 139.73719619891298 29.949956 35.68168145002519 139.73719619891298 43.28 35.68154597880268 139.73720232722837 43.28 35.68154597880268 139.73720232722837 29.949956</gml:posList>
</gml:LinearRing>
</gml:exterior>
</gml:Polygon>
</gml:surfaceMember>
<gml:surfaceMember>
<gml:Polygon>
<gml:exterior>
<gml:LinearRing>
<gml:posList>35.68168145002519 139.73719619891298 29.949956 35.68168330056472 139.73725607586027 29.949956 35.68168330056472 139.73725607586027 43.28 35.68168145002519 139.73719619891298 43.28 35.68168145002519 139.73719619891298 29.949956</gml:posList>
</gml:LinearRing>
</gml:exterior>
</gml:Polygon>
</gml:surfaceMember>
<gml:surfaceMember>
<gml:Polygon>
<gml:exterior>
<gml:LinearRing>
<gml:posList>35.68168330056472 139.73725607586027 43.28 35.681731161662455 139.73725391939755 43.28 35.68172310829634 139.73698933370844 43.28 35.681539776080164 139.73699772946773 43.28 35.68154597880268 139.73720232722837 43.28 35.68168145002519 139.73719619891298 43.28 35.68168330056472 139.73725607586027 43.28</gml:posList>
</gml:LinearRing>
</gml:exterior>
</gml:Polygon>
</gml:surfaceMember>
</gml:CompositeSurface>
</gml:exterior>
</gml:Solid>
</bldg:lod1Solid>
<bldg:address>
<core:Address>
<core:xalAddress>
<xAL:AddressDetails>
<xAL:Country>
<xAL:CountryName>日本</xAL:CountryName>
<xAL:Locality>
<xAL:LocalityName Type="Town">東京都千代田区紀尾井町</xAL:LocalityName>
</xAL:Locality>
</xAL:Country>
</xAL:AddressDetails>
</core:xalAddress>
</core:Address>
</bldg:address>
<uro:buildingIDAttribute>
<uro:BuildingIDAttribute>
<uro:buildingID>13101-bldg-4980</uro:buildingID>
<uro:prefecture codeSpace="../../codelists/Common_localPublicAuthorities.xml">13</uro:prefecture>
<uro:city codeSpace="../../codelists/Common_localPublicAuthorities.xml">13101</uro:city>
</uro:BuildingIDAttribute>
</uro:buildingIDAttribute>
<uro:buildingDetailAttribute>
<uro:BuildingDetailAttribute>
<uro:buildingRoofEdgeArea uom="m2">406.1406</uro:buildingRoofEdgeArea>
<uro:fireproofStructureType codeSpace="../../codelists/BuildingDetailAttribute_fireproofStructureType.xml">1001</uro:fireproofStructureType>
<uro:urbanPlanType codeSpace="../../codelists/Common_urbanPlanType.xml">21</uro:urbanPlanType>
<uro:areaClassificationType codeSpace="../../codelists/Common_areaClassificationType.xml">22</uro:areaClassificationType>
<uro:districtsAndZonesType codeSpace="../../codelists/Common_districtsAndZonesType.xml">6</uro:districtsAndZonesType>
<uro:landUseType codeSpace="../../codelists/Common_landUseType.xml">212</uro:landUseType>
<uro:detailedUsage codeSpace="../../codelists/BuildingDetailAttribute_detailedUsage.xml">1210</uro:detailedUsage>
<uro:specifiedBuildingCoverageRate>60</uro:specifiedBuildingCoverageRate>
<uro:specifiedFloorAreaRate>400</uro:specifiedFloorAreaRate>
<uro:surveyYear>2021</uro:surveyYear>
</uro:BuildingDetailAttribute>
</uro:buildingDetailAttribute>
<uro:bldgDisasterRiskAttribute>
<uro:RiverFloodingRiskAttribute>
<uro:description codeSpace="../../codelists/RiverFloodingRiskAttribute_description.xml">10</uro:description>
<uro:rank codeSpace="../../codelists/RiverFloodingRiskAttribute_rank.xml">1</uro:rank>
<uro:depth uom="m">0.11</uro:depth>
<uro:adminType codeSpace="../../codelists/RiverFloodingRiskAttribute_adminType.xml">2</uro:adminType>
<uro:scale codeSpace="../../codelists/RiverFloodingRiskAttribute_scale.xml">2</uro:scale>
</uro:RiverFloodingRiskAttribute>
</uro:bldgDisasterRiskAttribute>
<uro:bldgDataQualityAttribute>
<uro:DataQualityAttribute>
<uro:geometrySrcDescLod0 codeSpace="../../codelists/DataQualityAttribute_geometrySrcDesc.xml">000</uro:geometrySrcDescLod0>
<uro:geometrySrcDescLod1 codeSpace="../../codelists/DataQualityAttribute_geometrySrcDesc.xml">000</uro:geometrySrcDescLod1>
<uro:geometrySrcDescLod2 codeSpace="../../codelists/DataQualityAttribute_geometrySrcDesc.xml">999</uro:geometrySrcDescLod2>
<uro:geometrySrcDescLod3 codeSpace="../../codelists/DataQualityAttribute_geometrySrcDesc.xml">999</uro:geometrySrcDescLod3>
<uro:thematicSrcDesc codeSpace="../../codelists/DataQualityAttribute_thematicSrcDesc.xml">201</uro:thematicSrcDesc>
<uro:thematicSrcDesc codeSpace="../../codelists/DataQualityAttribute_thematicSrcDesc.xml">000</uro:thematicSrcDesc>
<uro:thematicSrcDesc codeSpace="../../codelists/DataQualityAttribute_thematicSrcDesc.xml">023</uro:thematicSrcDesc>
<uro:thematicSrcDesc codeSpace="../../codelists/DataQualityAttribute_thematicSrcDesc.xml">400</uro:thematicSrcDesc>
<uro:appearanceSrcDescLod2 codeSpace="../../codelists/DataQualityAttribute_appearanceSrcDesc.xml">99</uro:appearanceSrcDescLod2>
<uro:appearanceSrcDescLod3 codeSpace="../../codelists/DataQualityAttribute_appearanceSrcDesc.xml">99</uro:appearanceSrcDescLod3>
<uro:lod1HeightType codeSpace="../../codelists/DataQualityAttribute_lod1HeightType.xml">2</uro:lod1HeightType>
<uro:publicSurveyDataQualityAttribute>
<uro:PublicSurveyDataQualityAttribute>
<uro:srcScaleLod0 codeSpace="../../codelists/PublicSurveyDataQualityAttribute_srcScale.xml">1</uro:srcScaleLod0>
<uro:srcScaleLod1 codeSpace="../../codelists/PublicSurveyDataQualityAttribute_srcScale.xml">1</uro:srcScaleLod1>
<uro:publicSurveySrcDescLod0 codeSpace="../../codelists/PublicSurveyDataQualityAttribute_publicSurveySrcDesc.xml">023</uro:publicSurveySrcDescLod0>
<uro:publicSurveySrcDescLod1 codeSpace="../../codelists/PublicSurveyDataQualityAttribute_publicSurveySrcDesc.xml">023</uro:publicSurveySrcDescLod1>
</uro:PublicSurveyDataQualityAttribute>
</uro:publicSurveyDataQualityAttribute>
</uro:DataQualityAttribute>
</uro:bldgDataQualityAttribute>
<uro:bldgKeyValuePairAttribute>
<uro:KeyValuePairAttribute>
<uro:key codeSpace="../../codelists/KeyValuePairAttribute_key.xml">100</uro:key>
<uro:codeValue codeSpace="../../codelists/KeyValuePairAttribute_key100.xml">11</uro:codeValue>
</uro:KeyValuePairAttribute>
</uro:bldgKeyValuePairAttribute>
<uro:bldgKeyValuePairAttribute>
<uro:KeyValuePairAttribute>
<uro:key codeSpace="../../codelists/KeyValuePairAttribute_key.xml">101</uro:key>
<uro:codeValue codeSpace="../../codelists/KeyValuePairAttribute_key101.xml">1</uro:codeValue>
</uro:KeyValuePairAttribute>
</uro:bldgKeyValuePairAttribute>
<uro:bldgKeyValuePairAttribute>
<uro:KeyValuePairAttribute>
<uro:key codeSpace="../../codelists/KeyValuePairAttribute_key.xml">102</uro:key>
<uro:codeValue codeSpace="../../codelists/KeyValuePairAttribute_key102.xml">0</uro:codeValue>
</uro:KeyValuePairAttribute>
</uro:bldgKeyValuePairAttribute>
<uro:bldgKeyValuePairAttribute>
<uro:KeyValuePairAttribute>
<uro:key codeSpace="../../codelists/KeyValuePairAttribute_key.xml">103</uro:key>
<uro:codeValue codeSpace="../../codelists/KeyValuePairAttribute_key103.xml">0</uro:codeValue>
</uro:KeyValuePairAttribute>
</uro:bldgKeyValuePairAttribute>
<uro:bldgKeyValuePairAttribute>
<uro:KeyValuePairAttribute>
<uro:key codeSpace="../../codelists/KeyValuePairAttribute_key.xml">104</uro:key>
<uro:codeValue codeSpace="../../codelists/KeyValuePairAttribute_key104.xml">0</uro:codeValue>
</uro:KeyValuePairAttribute>
</uro:bldgKeyValuePairAttribute>
<uro:bldgKeyValuePairAttribute>
<uro:KeyValuePairAttribute>
<uro:key codeSpace="../../codelists/KeyValuePairAttribute_key.xml">105</uro:key>
<uro:codeValue codeSpace="../../codelists/KeyValuePairAttribute_key105.xml">9</uro:codeValue>
</uro:KeyValuePairAttribute>
</uro:bldgKeyValuePairAttribute>
<uro:bldgKeyValuePairAttribute>
<uro:KeyValuePairAttribute>
<uro:key codeSpace="../../codelists/KeyValuePairAttribute_key.xml">106</uro:key>
<uro:codeValue codeSpace="../../codelists/KeyValuePairAttribute_key106.xml">10</uro:codeValue>
</uro:KeyValuePairAttribute>
</uro:bldgKeyValuePairAttribute>
</bldg:Building>
</core:cityObjectMember>
<core:cityObjectMember>
<bldg:Building gml:id="bldg_c09e96c6-3658-43c2-b9e9-ca74f44f4d2d">
<core:creationDate>2024-03-15</core:creationDate>
<gen:stringAttribute name="延べ面積換算係数">
<gen:value>1.00</gen:value>
</gen:stringAttribute>
<gen:stringAttribute name="大字・町コード">
<gen:value>35</gen:value>
</gen:stringAttribute>
<gen:stringAttribute name="13+区市町村コード+大字・町コード+町・丁目コード">
<gen:value>13101035000</gen:value>
</gen:stringAttribute>
<gen:stringAttribute name="地区計画">
<gen:value>紀尾井町地区</gen:value>
</gen:stringAttribute>
<bldg:class codeSpace="../../codelists/Building_class.xml">3002</bldg:class>
<bldg:usage codeSpace="../../codelists/Building_usage.xml">411</bldg:usage>
<bldg:measuredHeight uom="m">19.9</bldg:measuredHeight>
<bldg:storeysAboveGround>4</bldg:storeysAboveGround>
<bldg:storeysBelowGround>0</bldg:storeysBelowGround>
<bldg:lod0RoofEdge>
<gml:MultiSurface srsName="http://www.opengis.net/def/crs/EPSG/0/6697" srsDimension="3">
<gml:surfaceMember>
<gml:Polygon>
<gml:exterior>
<gml:LinearRing>
<gml:posList>35.68126440211525 139.7372170270561 0 35.68131054814198 139.73721177926447 0 35.681297520648734 139.73703922882117 0 35.68122857198675 139.73704704509043 0 35.68123330954645 139.73711012207846 0 35.68122096182935 139.7371114626336 0 35.681231529249736 139.73725109356366 0 35.681266679527404 139.73724707423037 0 35.68126440211525 139.7372170270561 0</gml:posList>
</gml:LinearRing>
</gml:exterior>
</gml:Polygon>
</gml:surfaceMember>
</gml:MultiSurface>
</bldg:lod0RoofEdge>
<bldg:lod1Solid>
<gml:Solid srsName="http://www.opengis.net/def/crs/EPSG/0/6697" srsDimension="3">
<gml:exterior>
<gml:CompositeSurface>
<gml:surfaceMember>
<gml:Polygon>
<gml:exterior>
<gml:LinearRing>
<gml:posList>35.68126440211525 139.7372170270561 30.027456 35.681266679527404 139.73724707423037 30.027456 35.681231529249736 139.73725109356366 30.027456 35.68122096182935 139.7371114626336 30.027456 35.68123330954645 139.73711012207846 30.027456 35.68122857198675 139.73704704509043 30.027456 35.681297520648734 139.73703922882117 30.027456 35.68131054814198 139.73721177926447 30.027456 35.68126440211525 139.7372170270561 30.027456</gml:posList>
</gml:LinearRing>
</gml:exterior>
</gml:Polygon>
</gml:surfaceMember>
<gml:surfaceMember>
<gml:Polygon>
<gml:exterior>
<gml:LinearRing>
<gml:posList>35.68126440211525 139.7372170270561 30.027456 35.68131054814198 139.73721177926447 30.027456 35.68131054814198 139.73721177926447 44.09 35.68126440211525 139.7372170270561 44.09 35.68126440211525 139.7372170270561 30.027456</gml:posList>
</gml:LinearRing>
</gml:exterior>
</gml:Polygon>
</gml:surfaceMember>
<gml:surfaceMember>
<gml:Polygon>
<gml:exterior>
<gml:LinearRing>
<gml:posList>35.68131054814198 139.73721177926447 30.027456 35.681297520648734 139.73703922882117 30.027456 35.681297520648734 139.73703922882117 44.09 35.68131054814198 139.73721177926447 44.09 35.68131054814198 139.73721177926447 30.027456</gml:posList>
</gml:LinearRing>
</gml:exterior>
</gml:Polygon>
</gml:surfaceMember>
<gml:surfaceMember>
<gml:Polygon>
<gml:exterior>
<gml:LinearRing>
<gml:posList>35.681297520648734 139.73703922882117 30.027456 35.68122857198675 139.73704704509043 30.027456 35.68122857198675 139.73704704509043 44.09 35.681297520648734 139.73703922882117 44.09 35.681297520648734 139.73703922882117 30.027456</gml:posList>
</gml:LinearRing>
</gml:exterior>
</gml:Polygon>
</gml:surfaceMember>
<gml:surfaceMember>
<gml:Polygon>
<gml:exterior>
<gml:LinearRing>
<gml:posList>35.68122857198675 139.73704704509043 30.027456 35.68123330954645 139.73711012207846 30.027456 35.68123330954645 139.73711012207846 44.09 35.68122857198675 139.73704704509043 44.09 35.68122857198675 139.73704704509043 30.027456</gml:posList>
</gml:LinearRing>
</gml:exterior>
</gml:Polygon>
</gml:surfaceMember>
<gml:surfaceMember>
<gml:Polygon>
<gml:exterior>
<gml:LinearRing>
<gml:posList>35.68123330954645 139.73711012207846 30.027456 35.68122096182935 139.7371114626336 30.027456 35.68122096182935 139.7371114626336 44.09 35.68123330954645 139.73711012207846 44.09 35.68123330954645 139.73711012207846 30.027456</gml:posList>
</gml:LinearRing>
</gml:exterior>
</gml:Polygon>
</gml:surfaceMember>
<gml:surfaceMember>
<gml:Polygon>
<gml:exterior>
<gml:LinearRing>
<gml:posList>35.68122096182935 139.7371114626336 30.027456 35.681231529249736 139.73725109356366 30.027456 35.681231529249736 139.73725109356366 44.09 35.68122096182935 139.7371114626336 44.09 35.68122096182935 139.7371114626336 30.027456</gml:posList>
</gml:LinearRing>
</gml:exterior>
</gml:Polygon>
</gml:surfaceMember>
<gml:surfaceMember>
<gml:Polygon>
<gml:exterior>
<gml:LinearRing>
<gml:posList>35.681231529249736 139.73725109356366 30.027456 35.681266679527404 139.73724707423037 30.027456 35.681266679527404 139.73724707423037 44.09 35.681231529249736 139.73725109356366 44.09 35.681231529249736 139.73725109356366 30.027456</gml:posList>
</gml:LinearRing>
</gml:exterior>
</gml:Polygon>
</gml:surfaceMember>
<gml:surfaceMember>
<gml:Polygon>
<gml:exterior>
<gml:LinearRing>
<gml:posList>35.681266679527404 139.73724707423037 30.027456 35.68126440211525 139.7372170270561 30.027456 35.68126440211525 139.7372170270561 44.09 35.681266679527404 139.73724707423037 44.09 35.681266679527404 139.73724707423037 30.027456</gml:posList>
</gml:LinearRing>
</gml:exterior>
</gml:Polygon>
</gml:surfaceMember>
<gml:surfaceMember>
<gml:Polygon>
<gml:exterior>
<gml:LinearRing>
<gml:posList>35.68126440211525 139.7372170270561 44.09 35.68131054814198 139.73721177926447 44.09 35.681297520648734 139.73703922882117 44.09 35.68122857198675 139.73704704509043 44.09 35.68123330954645 139.73711012207846 44.09 35.68122096182935 139.7371114626336 44.09 35.681231529249736 139.73725109356366 44.09 35.681266679527404 139.73724707423037 44.09 35.68126440211525 139.7372170270561 44.09</gml:posList>
</gml:LinearRing>
</gml:exterior>
</gml:Polygon>
</gml:surfaceMember>
</gml:CompositeSurface>
</gml:exterior>
</gml:Solid>
</bldg:lod1Solid>
<bldg:address>
<core:Address>
<core:xalAddress>
<xAL:AddressDetails>
<xAL:Country>
<xAL:CountryName>日本</xAL:CountryName>
<xAL:Locality>
<xAL:LocalityName Type="Town">東京都千代田区紀尾井町</xAL:LocalityName>
</xAL:Locality>
</xAL:Country>
</xAL:AddressDetails>
</core:xalAddress>
</core:Address>
</bldg:address>
<uro:buildingIDAttribute>
<uro:BuildingIDAttribute>
<uro:buildingID>13101-bldg-4935</uro:buildingID>
<uro:prefecture codeSpace="../../codelists/Common_localPublicAuthorities.xml">13</uro:prefecture>
<uro:city codeSpace="../../codelists/Common_localPublicAuthorities.xml">13101</uro:city>
</uro:BuildingIDAttribute>
</uro:buildingIDAttribute>
<uro:buildingDetailAttribute>
<uro:BuildingDetailAttribute>
<uro:buildingRoofEdgeArea uom="m2">144.921</uro:buildingRoofEdgeArea>
<uro:fireproofStructureType codeSpace="../../codelists/BuildingDetailAttribute_fireproofStructureType.xml">1001</uro:fireproofStructureType>
<uro:urbanPlanType codeSpace="../../codelists/Common_urbanPlanType.xml">21</uro:urbanPlanType>
<uro:areaClassificationType codeSpace="../../codelists/Common_areaClassificationType.xml">22</uro:areaClassificationType>
<uro:districtsAndZonesType codeSpace="../../codelists/Common_districtsAndZonesType.xml">6</uro:districtsAndZonesType>
<uro:landUseType codeSpace="../../codelists/Common_landUseType.xml">211</uro:landUseType>
<uro:detailedUsage codeSpace="../../codelists/BuildingDetailAttribute_detailedUsage.xml">1310</uro:detailedUsage>
<uro:specifiedBuildingCoverageRate>60</uro:specifiedBuildingCoverageRate>
<uro:specifiedFloorAreaRate>400</uro:specifiedFloorAreaRate>
<uro:surveyYear>2021</uro:surveyYear>
</uro:BuildingDetailAttribute>
</uro:buildingDetailAttribute>
<uro:bldgDisasterRiskAttribute>
<uro:RiverFloodingRiskAttribute>
<uro:description codeSpace="../../codelists/RiverFloodingRiskAttribute_description.xml">10</uro:description>
<uro:rank codeSpace="../../codelists/RiverFloodingRiskAttribute_rank.xml">1</uro:rank>
<uro:depth uom="m">0.07</uro:depth>
<uro:adminType codeSpace="../../codelists/RiverFloodingRiskAttribute_adminType.xml">2</uro:adminType>
<uro:scale codeSpace="../../codelists/RiverFloodingRiskAttribute_scale.xml">2</uro:scale>
</uro:RiverFloodingRiskAttribute>
</uro:bldgDisasterRiskAttribute>
<uro:bldgDataQualityAttribute>
<uro:DataQualityAttribute>
<uro:geometrySrcDescLod0 codeSpace="../../codelists/DataQualityAttribute_geometrySrcDesc.xml">000</uro:geometrySrcDescLod0>
<uro:geometrySrcDescLod1 codeSpace="../../codelists/DataQualityAttribute_geometrySrcDesc.xml">000</uro:geometrySrcDescLod1>
<uro:geometrySrcDescLod2 codeSpace="../../codelists/DataQualityAttribute_geometrySrcDesc.xml">999</uro:geometrySrcDescLod2>
<uro:geometrySrcDescLod3 codeSpace="../../codelists/DataQualityAttribute_geometrySrcDesc.xml">999</uro:geometrySrcDescLod3>
<uro:thematicSrcDesc codeSpace="../../codelists/DataQualityAttribute_thematicSrcDesc.xml">201</uro:thematicSrcDesc>
<uro:thematicSrcDesc codeSpace="../../codelists/DataQualityAttribute_thematicSrcDesc.xml">000</uro:thematicSrcDesc>
<uro:thematicSrcDesc codeSpace="../../codelists/DataQualityAttribute_thematicSrcDesc.xml">023</uro:thematicSrcDesc>
<uro:thematicSrcDesc codeSpace="../../codelists/DataQualityAttribute_thematicSrcDesc.xml">400</uro:thematicSrcDesc>
<uro:appearanceSrcDescLod2 codeSpace="../../codelists/DataQualityAttribute_appearanceSrcDesc.xml">99</uro:appearanceSrcDescLod2>
<uro:appearanceSrcDescLod3 codeSpace="../../codelists/DataQualityAttribute_appearanceSrcDesc.xml">99</uro:appearanceSrcDescLod3>
<uro:lod1HeightType codeSpace="../../codelists/DataQualityAttribute_lod1HeightType.xml">2</uro:lod1HeightType>
<uro:publicSurveyDataQualityAttribute>
<uro:PublicSurveyDataQualityAttribute>
<uro:srcScaleLod0 codeSpace="../../codelists/PublicSurveyDataQualityAttribute_srcScale.xml">1</uro:srcScaleLod0>
<uro:srcScaleLod1 codeSpace="../../codelists/PublicSurveyDataQualityAttribute_srcScale.xml">1</uro:srcScaleLod1>
<uro:publicSurveySrcDescLod0 codeSpace="../../codelists/PublicSurveyDataQualityAttribute_publicSurveySrcDesc.xml">023</uro:publicSurveySrcDescLod0>
<uro:publicSurveySrcDescLod1 codeSpace="../../codelists/PublicSurveyDataQualityAttribute_publicSurveySrcDesc.xml">023</uro:publicSurveySrcDescLod1>
</uro:PublicSurveyDataQualityAttribute>
</uro:publicSurveyDataQualityAttribute>
</uro:DataQualityAttribute>
</uro:bldgDataQualityAttribute>
<uro:bldgKeyValuePairAttribute>
<uro:KeyValuePairAttribute>
<uro:key codeSpace="../../codelists/KeyValuePairAttribute_key.xml">100</uro:key>
<uro:codeValue codeSpace="../../codelists/KeyValuePairAttribute_key100.xml">11</uro:codeValue>
</uro:KeyValuePairAttribute>
</uro:bldgKeyValuePairAttribute>
<uro:bldgKeyValuePairAttribute>
<uro:KeyValuePairAttribute>
<uro:key codeSpace="../../codelists/KeyValuePairAttribute_key.xml">101</uro:key>
<uro:codeValue codeSpace="../../codelists/KeyValuePairAttribute_key101.xml">1</uro:codeValue>
</uro:KeyValuePairAttribute>
</uro:bldgKeyValuePairAttribute>
<uro:bldgKeyValuePairAttribute>
<uro:KeyValuePairAttribute>
<uro:key codeSpace="../../codelists/KeyValuePairAttribute_key.xml">102</uro:key>
<uro:codeValue codeSpace="../../codelists/KeyValuePairAttribute_key102.xml">0</uro:codeValue>
</uro:KeyValuePairAttribute>
</uro:bldgKeyValuePairAttribute>
<uro:bldgKeyValuePairAttribute>
<uro:KeyValuePairAttribute>
<uro:key codeSpace="../../codelists/KeyValuePairAttribute_key.xml">103</uro:key>
<uro:codeValue codeSpace="../../codelists/KeyValuePairAttribute_key103.xml">0</uro:codeValue>
</uro:KeyValuePairAttribute>
</uro:bldgKeyValuePairAttribute>
<uro:bldgKeyValuePairAttribute>
<uro:KeyValuePairAttribute>
<uro:key codeSpace="../../codelists/KeyValuePairAttribute_key.xml">104</uro:key>
<uro:codeValue codeSpace="../../codelists/KeyValuePairAttribute_key104.xml">0</uro:codeValue>
</uro:KeyValuePairAttribute>
</uro:bldgKeyValuePairAttribute>
<uro:bldgKeyValuePairAttribute>
<uro:KeyValuePairAttribute>
<uro:key codeSpace="../../codelists/KeyValuePairAttribute_key.xml">105</uro:key>
<uro:codeValue codeSpace="../../codelists/KeyValuePairAttribute_key105.xml">9</uro:codeValue>
</uro:KeyValuePairAttribute>
</uro:bldgKeyValuePairAttribute>
<uro:bldgKeyValuePairAttribute>
<uro:KeyValuePairAttribute>
<uro:key codeSpace="../../codelists/KeyValuePairAttribute_key.xml">106</uro:key>
<uro:codeValue codeSpace="../../codelists/KeyValuePairAttribute_key106.xml">10</uro:codeValue>
</uro:KeyValuePairAttribute>
</uro:bldgKeyValuePairAttribute>
</bldg:Building>
</core:cityObjectMember>
<core:cityObjectMember>
<bldg:Building gml:id="bldg_350e7668-34f5-464c-94c6-7804d4242859">
<core:creationDate>2024-03-15</core:creationDate>
<gen:stringAttribute name="延べ面積換算係数">
<gen:value>1.00</gen:value>
</gen:stringAttribute>
<gen:stringAttribute name="大字・町コード">
<gen:value>35</gen:value>
</gen:stringAttribute>
<gen:stringAttribute name="13+区市町村コード+大字・町コード+町・丁目コード">
<gen:value>13101035000</gen:value>
</gen:stringAttribute>
<gen:stringAttribute name="地区計画">
<gen:value>紀尾井町地区</gen:value>
</gen:stringAttribute>
<bldg:class codeSpace="../../codelists/Building_class.xml">3002</bldg:class>
<bldg:usage codeSpace="../../codelists/Building_usage.xml">401</bldg:usage>
<bldg:measuredHeight uom="m">27.9</bldg:measuredHeight>
<bldg:storeysAboveGround>6</bldg:storeysAboveGround>
<bldg:storeysBelowGround>0</bldg:storeysBelowGround>
<bldg:lod0RoofEdge>
<gml:MultiSurface srsName="http://www.opengis.net/def/crs/EPSG/0/6697" srsDimension="3">
<gml:surfaceMember>
<gml:Polygon>
<gml:exterior>
<gml:LinearRing>
<gml:posList>35.681164671266686 139.73728089215112 0 35.68118341889309 139.73727976490775 0 35.68118084294774 139.73721447580698 0 35.681071692086675 139.73722101439654 0 35.6810784987177 139.73739213562502 0 35.68116908223495 139.73738672427072 0 35.681164671266686 139.73728089215112 0</gml:posList>
</gml:LinearRing>
</gml:exterior>
</gml:Polygon>
</gml:surfaceMember>
</gml:MultiSurface>
</bldg:lod0RoofEdge>
<bldg:lod1Solid>
<gml:Solid srsName="http://www.opengis.net/def/crs/EPSG/0/6697" srsDimension="3">
<gml:exterior>
<gml:CompositeSurface>
<gml:surfaceMember>
<gml:Polygon>
<gml:exterior>
<gml:LinearRing>
<gml:posList>35.681164671266686 139.73728089215112 29.956457 35.68116908223495 139.73738672427072 29.956457 35.6810784987177 139.73739213562502 29.956457 35.681071692086675 139.73722101439654 29.956457 35.68118084294774 139.73721447580698 29.956457 35.68118341889309 139.73727976490775 29.956457 35.681164671266686 139.73728089215112 29.956457</gml:posList>
</gml:LinearRing>
</gml:exterior>
</gml:Polygon>
</gml:surfaceMember>
<gml:surfaceMember>
<gml:Polygon>
<gml:exterior>
<gml:LinearRing>
<gml:posList>35.681164671266686 139.73728089215112 29.956457 35.68118341889309 139.73727976490775 29.956457 35.68118341889309 139.73727976490775 50.91 35.681164671266686 139.73728089215112 50.91 35.681164671266686 139.73728089215112 29.956457</gml:posList>
</gml:LinearRing>
</gml:exterior>
</gml:Polygon>
</gml:surfaceMember>
<gml:surfaceMember>
<gml:Polygon>
<gml:exterior>
<gml:LinearRing>
<gml:posList>35.68118341889309 139.73727976490775 29.956457 35.68118084294774 139.73721447580698 29.956457 35.68118084294774 139.73721447580698 50.91 35.68118341889309 139.73727976490775 50.91 35.68118341889309 139.73727976490775 29.956457</gml:posList>
</gml:LinearRing>
</gml:exterior>
</gml:Polygon>
</gml:surfaceMember>
<gml:surfaceMember>
<gml:Polygon>
<gml:exterior>
<gml:LinearRing>
<gml:posList>35.68118084294774 139.73721447580698 29.956457 35.681071692086675 139.73722101439654 29.956457 35.681071692086675 139.73722101439654 50.91 35.68118084294774 139.73721447580698 50.91 35.68118084294774 139.73721447580698 29.956457</gml:posList>
</gml:LinearRing>
</gml:exterior>
</gml:Polygon>
</gml:surfaceMember>
<gml:surfaceMember>
<gml:Polygon>
<gml:exterior>
<gml:LinearRing>
<gml:posList>35.681071692086675 139.73722101439654 29.956457 35.6810784987177 139.73739213562502 29.956457 35.6810784987177 139.73739213562502 50.91 35.681071692086675 139.73722101439654 50.91 35.681071692086675 139.73722101439654 29.956457</gml:posList>
</gml:LinearRing>
</gml:exterior>
</gml:Polygon>
</gml:surfaceMember>
<gml:surfaceMember>
<gml:Polygon>
<gml:exterior>
<gml:LinearRing>
<gml:posList>35.6810784987177 139.73739213562502 29.956457 35.68116908223495 139.73738672427072 29.956457 35.68116908223495 139.73738672427072 50.91 35.6810784987177 139.73739213562502 50.91 35.6810784987177 139.73739213562502 29.956457</gml:posList>
</gml:LinearRing>
</gml:exterior>
</gml:Polygon>
</gml:surfaceMember>
<gml:surfaceMember>
<gml:Polygon>
<gml:exterior>
<gml:LinearRing>
<gml:posList>35.68116908223495 139.73738672427072 29.956457 35.681164671266686 139.73728089215112 29.956457 35.681164671266686 139.73728089215112 50.91 35.68116908223495 139.73738672427072 50.91 35.68116908223495 139.73738672427072 29.956457</gml:posList>
</gml:LinearRing>
</gml:exterior>
</gml:Polygon>
</gml:surfaceMember>
<gml:surfaceMember>
<gml:Polygon>
<gml:exterior>
<gml:LinearRing>
<gml:posList>35.681164671266686 139.73728089215112 50.91 35.68118341889309 139.73727976490775 50.91 35.68118084294774 139.73721447580698 50.91 35.681071692086675 139.73722101439654 50.91 35.6810784987177 139.73739213562502 50.91 35.68116908223495 139.73738672427072 50.91 35.681164671266686 139.73728089215112 50.91</gml:posList>
</gml:LinearRing>
</gml:exterior>
</gml:Polygon>
</gml:surfaceMember>
</gml:CompositeSurface>
</gml:exterior>
</gml:Solid>
</bldg:lod1Solid>
<bldg:address>
<core:Address>
<core:xalAddress>
<xAL:AddressDetails>
<xAL:Country>
<xAL:CountryName>日本</xAL:CountryName>
<xAL:Locality>
<xAL:LocalityName Type="Town">東京都千代田区紀尾井町</xAL:LocalityName>
</xAL:Locality>
</xAL:Country>
</xAL:AddressDetails>
</core:xalAddress>
</core:Address>
</bldg:address>
<uro:buildingIDAttribute>
<uro:BuildingIDAttribute>
<uro:buildingID>13101-bldg-4902</uro:buildingID>
<uro:prefecture codeSpace="../../codelists/Common_localPublicAuthorities.xml">13</uro:prefecture>
<uro:city codeSpace="../../codelists/Common_localPublicAuthorities.xml">13101</uro:city>
</uro:BuildingIDAttribute>
</uro:buildingIDAttribute>
<uro:buildingDetailAttribute>
<uro:BuildingDetailAttribute>
<uro:buildingRoofEdgeArea uom="m2">168.1255</uro:buildingRoofEdgeArea>
<uro:fireproofStructureType codeSpace="../../codelists/BuildingDetailAttribute_fireproofStructureType.xml">1001</uro:fireproofStructureType>
<uro:urbanPlanType codeSpace="../../codelists/Common_urbanPlanType.xml">21</uro:urbanPlanType>
<uro:areaClassificationType codeSpace="../../codelists/Common_areaClassificationType.xml">22</uro:areaClassificationType>
<uro:districtsAndZonesType codeSpace="../../codelists/Common_districtsAndZonesType.xml">6</uro:districtsAndZonesType>
<uro:landUseType codeSpace="../../codelists/Common_landUseType.xml">212</uro:landUseType>
<uro:detailedUsage codeSpace="../../codelists/BuildingDetailAttribute_detailedUsage.xml">1210</uro:detailedUsage>
<uro:specifiedBuildingCoverageRate>60</uro:specifiedBuildingCoverageRate>
<uro:specifiedFloorAreaRate>400</uro:specifiedFloorAreaRate>
<uro:surveyYear>2021</uro:surveyYear>
</uro:BuildingDetailAttribute>
</uro:buildingDetailAttribute>
<uro:bldgDisasterRiskAttribute>
<uro:RiverFloodingRiskAttribute>
<uro:description codeSpace="../../codelists/RiverFloodingRiskAttribute_description.xml">10</uro:description>
<uro:rank codeSpace="../../codelists/RiverFloodingRiskAttribute_rank.xml">1</uro:rank>
<uro:depth uom="m">0.11</uro:depth>
<uro:adminType codeSpace="../../codelists/RiverFloodingRiskAttribute_adminType.xml">2</uro:adminType>
<uro:scale codeSpace="../../codelists/RiverFloodingRiskAttribute_scale.xml">2</uro:scale>
</uro:RiverFloodingRiskAttribute>
</uro:bldgDisasterRiskAttribute>
<uro:bldgDataQualityAttribute>
<uro:DataQualityAttribute>
<uro:geometrySrcDescLod0 codeSpace="../../codelists/DataQualityAttribute_geometrySrcDesc.xml">000</uro:geometrySrcDescLod0>
<uro:geometrySrcDescLod1 codeSpace="../../codelists/DataQualityAttribute_geometrySrcDesc.xml">000</uro:geometrySrcDescLod1>
<uro:geometrySrcDescLod2 codeSpace="../../codelists/DataQualityAttribute_geometrySrcDesc.xml">999</uro:geometrySrcDescLod2>
<uro:geometrySrcDescLod3 codeSpace="../../codelists/DataQualityAttribute_geometrySrcDesc.xml">999</uro:geometrySrcDescLod3>
<uro:thematicSrcDesc codeSpace="../../codelists/DataQualityAttribute_thematicSrcDesc.xml">201</uro:thematicSrcDesc>
<uro:thematicSrcDesc codeSpace="../../codelists/DataQualityAttribute_thematicSrcDesc.xml">000</uro:thematicSrcDesc>
<uro:thematicSrcDesc codeSpace="../../codelists/DataQualityAttribute_thematicSrcDesc.xml">023</uro:thematicSrcDesc>
<uro:thematicSrcDesc codeSpace="../../codelists/DataQualityAttribute_thematicSrcDesc.xml">400</uro:thematicSrcDesc>
<uro:appearanceSrcDescLod2 codeSpace="../../codelists/DataQualityAttribute_appearanceSrcDesc.xml">99</uro:appearanceSrcDescLod2>
<uro:appearanceSrcDescLod3 codeSpace="../../codelists/DataQualityAttribute_appearanceSrcDesc.xml">99</uro:appearanceSrcDescLod3>
<uro:lod1HeightType codeSpace="../../codelists/DataQualityAttribute_lod1HeightType.xml">2</uro:lod1HeightType>
<uro:publicSurveyDataQualityAttribute>
<uro:PublicSurveyDataQualityAttribute>
<uro:srcScaleLod0 codeSpace="../../codelists/PublicSurveyDataQualityAttribute_srcScale.xml">1</uro:srcScaleLod0>
<uro:srcScaleLod1 codeSpace="../../codelists/PublicSurveyDataQualityAttribute_srcScale.xml">1</uro:srcScaleLod1>
<uro:publicSurveySrcDescLod0 codeSpace="../../codelists/PublicSurveyDataQualityAttribute_publicSurveySrcDesc.xml">023</uro:publicSurveySrcDescLod0>
<uro:publicSurveySrcDescLod1 codeSpace="../../codelists/PublicSurveyDataQualityAttribute_publicSurveySrcDesc.xml">023</uro:publicSurveySrcDescLod1>
</uro:PublicSurveyDataQualityAttribute>
</uro:publicSurveyDataQualityAttribute>
</uro:DataQualityAttribute>
</uro:bldgDataQualityAttribute>
<uro:bldgKeyValuePairAttribute>
<uro:KeyValuePairAttribute>
<uro:key codeSpace="../../codelists/KeyValuePairAttribute_key.xml">100</uro:key>
<uro:codeValue codeSpace="../../codelists/KeyValuePairAttribute_key100.xml">11</uro:codeValue>
</uro:KeyValuePairAttribute>
</uro:bldgKeyValuePairAttribute>
<uro:bldgKeyValuePairAttribute>
<uro:KeyValuePairAttribute>
<uro:key codeSpace="../../codelists/KeyValuePairAttribute_key.xml">101</uro:key>
<uro:codeValue codeSpace="../../codelists/KeyValuePairAttribute_key101.xml">1</uro:codeValue>
</uro:KeyValuePairAttribute>
</uro:bldgKeyValuePairAttribute>
<uro:bldgKeyValuePairAttribute>
<uro:KeyValuePairAttribute>
<uro:key codeSpace="../../codelists/KeyValuePairAttribute_key.xml">102</uro:key>
<uro:codeValue codeSpace="../../codelists/KeyValuePairAttribute_key102.xml">0</uro:codeValue>
</uro:KeyValuePairAttribute>
</uro:bldgKeyValuePairAttribute>
<uro:bldgKeyValuePairAttribute>
<uro:KeyValuePairAttribute>
<uro:key codeSpace="../../codelists/KeyValuePairAttribute_key.xml">103</uro:key>
<uro:codeValue codeSpace="../../codelists/KeyValuePairAttribute_key103.xml">0</uro:codeValue>
</uro:KeyValuePairAttribute>
</uro:bldgKeyValuePairAttribute>
<uro:bldgKeyValuePairAttribute>
<uro:KeyValuePairAttribute>
<uro:key codeSpace="../../codelists/KeyValuePairAttribute_key.xml">104</uro:key>
<uro:codeValue codeSpace="../../codelists/KeyValuePairAttribute_key104.xml">0</uro:codeValue>
</uro:KeyValuePairAttribute>
</uro:bldgKeyValuePairAttribute>
<uro:bldgKeyValuePairAttribute>
<uro:KeyValuePairAttribute>
<uro:key codeSpace="../../codelists/KeyValuePairAttribute_key.xml">105</uro:key>
<uro:codeValue codeSpace="../../codelists/KeyValuePairAttribute_key105.xml">9</uro:codeValue>
</uro:KeyValuePairAttribute>
</uro:bldgKeyValuePairAttribute>
<uro:bldgKeyValuePairAttribute>
<uro:KeyValuePairAttribute>
<uro:key codeSpace="../../codelists/KeyValuePairAttribute_key.xml">106</uro:key>
<uro:codeValue codeSpace="../../codelists/KeyValuePairAttribute_key106.xml">10</uro:codeValue>
</uro:KeyValuePairAttribute>
</uro:bldgKeyValuePairAttribute>
</bldg:Building>
</core:cityObjectMember>
</core:CityModel>`,
  },
  {
    id: "edinet-xbrl",
    labelJa: "EDINET 有価証券報告書 XBRL（トヨタ自動車）",
    labelEn: "EDINET XBRL Report (Toyota Motor FY2025)",
    filename: "jpcrp030000-asr-001_E02144-000_2025-03-31.xbrl",
    xml: `<?xml version="1.0" encoding="UTF-8"?>
<!-- 出典：金融庁 EDINET 公開有価証券報告書 トヨタ自動車株式会社（EDINETコード E02144・証券コード 72030）第121期（2025年3月期・2025年6月18日提出・書類管理番号 S100VWVY）XBRLインスタンスより DEI 及び主要連結財務数値（IFRS）を抜粋 -->
<xbrli:xbrl xmlns:jpcrp030000-asr_E02144-000="http://disclosure.edinet-fsa.go.jp/jpcrp030000/asr/001/E02144-000/2025-03-31/01/2025-06-18" xmlns:jpcrp_cor="http://disclosure.edinet-fsa.go.jp/taxonomy/jpcrp/2024-11-01/jpcrp_cor" xmlns:jpdei_cor="http://disclosure.edinet-fsa.go.jp/taxonomy/jpdei/2013-08-31/jpdei_cor" xmlns:jpigp_cor="http://disclosure.edinet-fsa.go.jp/taxonomy/jpigp/2024-11-01/jpigp_cor" xmlns:xbrli="http://www.xbrl.org/2003/instance">
  <xbrli:context id="FilingDateInstant">
    <xbrli:entity>
      <xbrli:identifier scheme="http://disclosure.edinet-fsa.go.jp">E02144-000</xbrli:identifier>
    </xbrli:entity>
    <xbrli:period>
      <xbrli:instant>2025-06-18</xbrli:instant>
    </xbrli:period>
  </xbrli:context>
  <xbrli:context id="CurrentYearDuration">
    <xbrli:entity>
      <xbrli:identifier scheme="http://disclosure.edinet-fsa.go.jp">E02144-000</xbrli:identifier>
    </xbrli:entity>
    <xbrli:period>
      <xbrli:startDate>2024-04-01</xbrli:startDate>
      <xbrli:endDate>2025-03-31</xbrli:endDate>
    </xbrli:period>
  </xbrli:context>
  <xbrli:context id="CurrentYearInstant">
    <xbrli:entity>
      <xbrli:identifier scheme="http://disclosure.edinet-fsa.go.jp">E02144-000</xbrli:identifier>
    </xbrli:entity>
    <xbrli:period>
      <xbrli:instant>2025-03-31</xbrli:instant>
    </xbrli:period>
  </xbrli:context>
  <xbrli:context id="Prior1YearDuration">
    <xbrli:entity>
      <xbrli:identifier scheme="http://disclosure.edinet-fsa.go.jp">E02144-000</xbrli:identifier>
    </xbrli:entity>
    <xbrli:period>
      <xbrli:startDate>2023-04-01</xbrli:startDate>
      <xbrli:endDate>2024-03-31</xbrli:endDate>
    </xbrli:period>
  </xbrli:context>
  <xbrli:context id="Prior1YearInstant">
    <xbrli:entity>
      <xbrli:identifier scheme="http://disclosure.edinet-fsa.go.jp">E02144-000</xbrli:identifier>
    </xbrli:entity>
    <xbrli:period>
      <xbrli:instant>2024-03-31</xbrli:instant>
    </xbrli:period>
  </xbrli:context>
  <xbrli:unit id="JPY">
    <xbrli:measure>iso4217:JPY</xbrli:measure>
  </xbrli:unit>
  <xbrli:unit id="JPYPerShares">
    <xbrli:divide>
      <xbrli:unitNumerator>
        <xbrli:measure>iso4217:JPY</xbrli:measure>
      </xbrli:unitNumerator>
      <xbrli:unitDenominator>
        <xbrli:measure>xbrli:shares</xbrli:measure>
      </xbrli:unitDenominator>
    </xbrli:divide>
  </xbrli:unit>
  <xbrli:unit id="pure">
    <xbrli:measure>xbrli:pure</xbrli:measure>
  </xbrli:unit>
  <jpdei_cor:NumberOfSubmissionDEI contextRef="FilingDateInstant" decimals="0" unitRef="pure">1</jpdei_cor:NumberOfSubmissionDEI>
  <jpcrp_cor:ProfitLossBeforeTaxIFRSSummaryOfBusinessResults contextRef="Prior1YearDuration" decimals="-6" unitRef="JPY">6965085000000</jpcrp_cor:ProfitLossBeforeTaxIFRSSummaryOfBusinessResults>
  <jpcrp_cor:ProfitLossBeforeTaxIFRSSummaryOfBusinessResults contextRef="CurrentYearDuration" decimals="-6" unitRef="JPY">6414590000000</jpcrp_cor:ProfitLossBeforeTaxIFRSSummaryOfBusinessResults>
  <jpcrp_cor:ProfitLossAttributableToOwnersOfParentIFRSSummaryOfBusinessResults contextRef="Prior1YearDuration" decimals="-6" unitRef="JPY">4944933000000</jpcrp_cor:ProfitLossAttributableToOwnersOfParentIFRSSummaryOfBusinessResults>
  <jpcrp_cor:ProfitLossAttributableToOwnersOfParentIFRSSummaryOfBusinessResults contextRef="CurrentYearDuration" decimals="-6" unitRef="JPY">4765086000000</jpcrp_cor:ProfitLossAttributableToOwnersOfParentIFRSSummaryOfBusinessResults>
  <jpcrp_cor:ComprehensiveIncomeAttributableToOwnersOfParentIFRSSummaryOfBusinessResults contextRef="Prior1YearDuration" decimals="-6" unitRef="JPY">6999828000000</jpcrp_cor:ComprehensiveIncomeAttributableToOwnersOfParentIFRSSummaryOfBusinessResults>
  <jpcrp_cor:ComprehensiveIncomeAttributableToOwnersOfParentIFRSSummaryOfBusinessResults contextRef="CurrentYearDuration" decimals="-6" unitRef="JPY">4011822000000</jpcrp_cor:ComprehensiveIncomeAttributableToOwnersOfParentIFRSSummaryOfBusinessResults>
  <jpcrp_cor:EquityAttributableToOwnersOfParentIFRSSummaryOfBusinessResults contextRef="Prior1YearInstant" decimals="-6" unitRef="JPY">34220991000000</jpcrp_cor:EquityAttributableToOwnersOfParentIFRSSummaryOfBusinessResults>
  <jpcrp_cor:EquityAttributableToOwnersOfParentIFRSSummaryOfBusinessResults contextRef="CurrentYearInstant" decimals="-6" unitRef="JPY">35924826000000</jpcrp_cor:EquityAttributableToOwnersOfParentIFRSSummaryOfBusinessResults>
  <jpcrp_cor:TotalAssetsIFRSSummaryOfBusinessResults contextRef="Prior1YearInstant" decimals="-6" unitRef="JPY">90114296000000</jpcrp_cor:TotalAssetsIFRSSummaryOfBusinessResults>
  <jpcrp_cor:TotalAssetsIFRSSummaryOfBusinessResults contextRef="CurrentYearInstant" decimals="-6" unitRef="JPY">93601350000000</jpcrp_cor:TotalAssetsIFRSSummaryOfBusinessResults>
  <jpcrp_cor:BasicEarningsLossPerShareIFRSSummaryOfBusinessResults contextRef="Prior1YearDuration" decimals="2" unitRef="JPYPerShares">365.94</jpcrp_cor:BasicEarningsLossPerShareIFRSSummaryOfBusinessResults>
  <jpcrp_cor:BasicEarningsLossPerShareIFRSSummaryOfBusinessResults contextRef="CurrentYearDuration" decimals="2" unitRef="JPYPerShares">359.56</jpcrp_cor:BasicEarningsLossPerShareIFRSSummaryOfBusinessResults>
  <jpcrp_cor:DilutedEarningsLossPerShareIFRSSummaryOfBusinessResults contextRef="Prior1YearDuration" decimals="2" unitRef="JPYPerShares">365.94</jpcrp_cor:DilutedEarningsLossPerShareIFRSSummaryOfBusinessResults>
  <jpcrp_cor:DilutedEarningsLossPerShareIFRSSummaryOfBusinessResults contextRef="CurrentYearDuration" decimals="2" unitRef="JPYPerShares">359.56</jpcrp_cor:DilutedEarningsLossPerShareIFRSSummaryOfBusinessResults>
  <jpcrp_cor:RateOfReturnOnEquityIFRSSummaryOfBusinessResults contextRef="Prior1YearDuration" decimals="3" unitRef="pure">0.158</jpcrp_cor:RateOfReturnOnEquityIFRSSummaryOfBusinessResults>
  <jpcrp_cor:RateOfReturnOnEquityIFRSSummaryOfBusinessResults contextRef="CurrentYearDuration" decimals="3" unitRef="pure">0.136</jpcrp_cor:RateOfReturnOnEquityIFRSSummaryOfBusinessResults>
  <jpcrp_cor:NumberOfEmployees contextRef="CurrentYearInstant" decimals="0" unitRef="pure">383853</jpcrp_cor:NumberOfEmployees>
  <jpigp_cor:CashAndCashEquivalentsIFRS contextRef="Prior1YearInstant" decimals="-6" unitRef="JPY">9412060000000</jpigp_cor:CashAndCashEquivalentsIFRS>
  <jpigp_cor:CashAndCashEquivalentsIFRS contextRef="CurrentYearInstant" decimals="-6" unitRef="JPY">8982404000000</jpigp_cor:CashAndCashEquivalentsIFRS>
  <jpigp_cor:CurrentAssetsIFRS contextRef="Prior1YearInstant" decimals="-6" unitRef="JPY">34714279000000</jpigp_cor:CurrentAssetsIFRS>
  <jpigp_cor:CurrentAssetsIFRS contextRef="CurrentYearInstant" decimals="-6" unitRef="JPY">37078676000000</jpigp_cor:CurrentAssetsIFRS>
  <jpigp_cor:AssetsIFRS contextRef="Prior1YearInstant" decimals="-6" unitRef="JPY">90114296000000</jpigp_cor:AssetsIFRS>
  <jpigp_cor:AssetsIFRS contextRef="CurrentYearInstant" decimals="-6" unitRef="JPY">93601350000000</jpigp_cor:AssetsIFRS>
  <jpigp_cor:LiabilitiesIFRS contextRef="Prior1YearInstant" decimals="-6" unitRef="JPY">54874958000000</jpigp_cor:LiabilitiesIFRS>
  <jpigp_cor:LiabilitiesIFRS contextRef="CurrentYearInstant" decimals="-6" unitRef="JPY">56722437000000</jpigp_cor:LiabilitiesIFRS>
  <jpigp_cor:EquityIFRS contextRef="Prior1YearInstant" decimals="-6" unitRef="JPY">35239338000000</jpigp_cor:EquityIFRS>
  <jpigp_cor:EquityIFRS contextRef="CurrentYearInstant" decimals="-6" unitRef="JPY">36878913000000</jpigp_cor:EquityIFRS>
  <jpcrp030000-asr_E02144-000:TotalNetRevenuesIFRS contextRef="Prior1YearDuration" decimals="-6" unitRef="JPY">45095325000000</jpcrp030000-asr_E02144-000:TotalNetRevenuesIFRS>
  <jpcrp030000-asr_E02144-000:TotalNetRevenuesIFRS contextRef="CurrentYearDuration" decimals="-6" unitRef="JPY">48036704000000</jpcrp030000-asr_E02144-000:TotalNetRevenuesIFRS>
  <jpigp_cor:OperatingProfitLossIFRS contextRef="Prior1YearDuration" decimals="-6" unitRef="JPY">5352934000000</jpigp_cor:OperatingProfitLossIFRS>
  <jpigp_cor:OperatingProfitLossIFRS contextRef="CurrentYearDuration" decimals="-6" unitRef="JPY">4795586000000</jpigp_cor:OperatingProfitLossIFRS>
  <jpigp_cor:ProfitLossBeforeTaxIFRS contextRef="Prior1YearDuration" decimals="-6" unitRef="JPY">6965085000000</jpigp_cor:ProfitLossBeforeTaxIFRS>
  <jpigp_cor:ProfitLossBeforeTaxIFRS contextRef="CurrentYearDuration" decimals="-6" unitRef="JPY">6414590000000</jpigp_cor:ProfitLossBeforeTaxIFRS>
  <jpigp_cor:ProfitLossIFRS contextRef="Prior1YearDuration" decimals="-6" unitRef="JPY">5071421000000</jpigp_cor:ProfitLossIFRS>
  <jpigp_cor:ProfitLossIFRS contextRef="CurrentYearDuration" decimals="-6" unitRef="JPY">4789755000000</jpigp_cor:ProfitLossIFRS>
  <jpigp_cor:ProfitLossAttributableToOwnersOfParentIFRS contextRef="Prior1YearDuration" decimals="-6" unitRef="JPY">4944933000000</jpigp_cor:ProfitLossAttributableToOwnersOfParentIFRS>
  <jpigp_cor:ProfitLossAttributableToOwnersOfParentIFRS contextRef="CurrentYearDuration" decimals="-6" unitRef="JPY">4765086000000</jpigp_cor:ProfitLossAttributableToOwnersOfParentIFRS>
  <jpigp_cor:NetCashProvidedByUsedInOperatingActivitiesIFRS contextRef="Prior1YearDuration" decimals="-6" unitRef="JPY">4206373000000</jpigp_cor:NetCashProvidedByUsedInOperatingActivitiesIFRS>
  <jpigp_cor:NetCashProvidedByUsedInOperatingActivitiesIFRS contextRef="CurrentYearDuration" decimals="-6" unitRef="JPY">3696934000000</jpigp_cor:NetCashProvidedByUsedInOperatingActivitiesIFRS>
  <jpigp_cor:NetCashProvidedByUsedInInvestingActivitiesIFRS contextRef="Prior1YearDuration" decimals="-6" unitRef="JPY">-4998751000000</jpigp_cor:NetCashProvidedByUsedInInvestingActivitiesIFRS>
  <jpigp_cor:NetCashProvidedByUsedInInvestingActivitiesIFRS contextRef="CurrentYearDuration" decimals="-6" unitRef="JPY">-4189736000000</jpigp_cor:NetCashProvidedByUsedInInvestingActivitiesIFRS>
  <jpigp_cor:NetCashProvidedByUsedInFinancingActivitiesIFRS contextRef="Prior1YearDuration" decimals="-6" unitRef="JPY">2497558000000</jpigp_cor:NetCashProvidedByUsedInFinancingActivitiesIFRS>
  <jpigp_cor:NetCashProvidedByUsedInFinancingActivitiesIFRS contextRef="CurrentYearDuration" decimals="-6" unitRef="JPY">197236000000</jpigp_cor:NetCashProvidedByUsedInFinancingActivitiesIFRS>
  <jpcrp030000-asr_E02144-000:SalesRevenuesIFRS contextRef="Prior1YearDuration" decimals="-6" unitRef="JPY">45095325000000</jpcrp030000-asr_E02144-000:SalesRevenuesIFRS>
  <jpcrp030000-asr_E02144-000:SalesRevenuesIFRS contextRef="CurrentYearDuration" decimals="-6" unitRef="JPY">48036704000000</jpcrp030000-asr_E02144-000:SalesRevenuesIFRS>
  <jpdei_cor:EDINETCodeDEI contextRef="FilingDateInstant">E02144</jpdei_cor:EDINETCodeDEI>
  <jpdei_cor:SecurityCodeDEI contextRef="FilingDateInstant">72030</jpdei_cor:SecurityCodeDEI>
  <jpdei_cor:FilerNameInJapaneseDEI contextRef="FilingDateInstant">トヨタ自動車株式会社</jpdei_cor:FilerNameInJapaneseDEI>
  <jpdei_cor:FilerNameInEnglishDEI contextRef="FilingDateInstant">TOYOTA MOTOR CORPORATION</jpdei_cor:FilerNameInEnglishDEI>
  <jpdei_cor:CabinetOfficeOrdinanceDEI contextRef="FilingDateInstant">企業内容等の開示に関する内閣府令</jpdei_cor:CabinetOfficeOrdinanceDEI>
  <jpdei_cor:DocumentTypeDEI contextRef="FilingDateInstant">第三号様式</jpdei_cor:DocumentTypeDEI>
  <jpdei_cor:AccountingStandardsDEI contextRef="FilingDateInstant">IFRS</jpdei_cor:AccountingStandardsDEI>
  <jpdei_cor:WhetherConsolidatedFinancialStatementsArePreparedDEI contextRef="FilingDateInstant">true</jpdei_cor:WhetherConsolidatedFinancialStatementsArePreparedDEI>
  <jpdei_cor:IndustryCodeWhenConsolidatedFinancialStatementsArePreparedInAccordanceWithIndustrySpecificRegulationsDEI contextRef="FilingDateInstant">cte</jpdei_cor:IndustryCodeWhenConsolidatedFinancialStatementsArePreparedInAccordanceWithIndustrySpecificRegulationsDEI>
  <jpdei_cor:IndustryCodeWhenFinancialStatementsArePreparedInAccordanceWithIndustrySpecificRegulationsDEI contextRef="FilingDateInstant">cte</jpdei_cor:IndustryCodeWhenFinancialStatementsArePreparedInAccordanceWithIndustrySpecificRegulationsDEI>
  <jpdei_cor:CurrentFiscalYearStartDateDEI contextRef="FilingDateInstant">2024-04-01</jpdei_cor:CurrentFiscalYearStartDateDEI>
  <jpdei_cor:CurrentPeriodEndDateDEI contextRef="FilingDateInstant">2025-03-31</jpdei_cor:CurrentPeriodEndDateDEI>
  <jpdei_cor:TypeOfCurrentPeriodDEI contextRef="FilingDateInstant">FY</jpdei_cor:TypeOfCurrentPeriodDEI>
  <jpdei_cor:CurrentFiscalYearEndDateDEI contextRef="FilingDateInstant">2025-03-31</jpdei_cor:CurrentFiscalYearEndDateDEI>
  <jpdei_cor:PreviousFiscalYearStartDateDEI contextRef="FilingDateInstant">2023-04-01</jpdei_cor:PreviousFiscalYearStartDateDEI>
  <jpdei_cor:ComparativePeriodEndDateDEI contextRef="FilingDateInstant">2024-03-31</jpdei_cor:ComparativePeriodEndDateDEI>
  <jpdei_cor:PreviousFiscalYearEndDateDEI contextRef="FilingDateInstant">2024-03-31</jpdei_cor:PreviousFiscalYearEndDateDEI>
  <jpdei_cor:AmendmentFlagDEI contextRef="FilingDateInstant">false</jpdei_cor:AmendmentFlagDEI>
  <jpdei_cor:ReportAmendmentFlagDEI contextRef="FilingDateInstant">false</jpdei_cor:ReportAmendmentFlagDEI>
  <jpdei_cor:XBRLAmendmentFlagDEI contextRef="FilingDateInstant">false</jpdei_cor:XBRLAmendmentFlagDEI>
</xbrli:xbrl>`,
  },
  {
    id: "jp-pint",
    labelJa: "JP PINT インボイス（仕様準拠サンプル）",
    labelEn: "JP PINT Invoice (Spec Sample)",
    filename: "jp-pint-invoice.xml",
    xml: `<?xml version="1.0" encoding="UTF-8"?>
<!-- JP PINT v1.2 (urn:peppol:pint:billing-1@jp-1) 仕様準拠テストサンプル（企業間請求書は非公開文書のため架空取引データを使用） -->
<Invoice xmlns="urn:oasis:names:specification:ubl:schema:xsd:Invoice-2"
         xmlns:cac="urn:oasis:names:specification:ubl:schema:xsd:CommonAggregateComponents-2"
         xmlns:cbc="urn:oasis:names:specification:ubl:schema:xsd:CommonBasicComponents-2">
  <cbc:CustomizationID>urn:peppol:pint:billing-1@jp-1</cbc:CustomizationID>
  <cbc:ProfileID>urn:peppol:bis:billing</cbc:ProfileID>
  <cbc:ID>INV-2026-0042</cbc:ID>
  <cbc:IssueDate>2026-12-20</cbc:IssueDate>
  <cbc:DueDate>2027-01-31</cbc:DueDate>
  <cbc:InvoiceTypeCode>380</cbc:InvoiceTypeCode>
  <cbc:DocumentCurrencyCode>JPY</cbc:DocumentCurrencyCode>
  <cac:AccountingSupplierParty>
    <cac:Party>
      <cbc:EndpointID schemeID="0188">1234567890123</cbc:EndpointID>
      <cac:PartyName><cbc:Name>空音オープンソース合同会社（テスト発行者）</cbc:Name></cac:PartyName>
      <cac:PostalAddress>
        <cac:Country><cbc:IdentificationCode>JP</cbc:IdentificationCode></cac:Country>
      </cac:PostalAddress>
      <cac:PartyTaxScheme>
        <cbc:CompanyID>T1234567890123</cbc:CompanyID>
        <cac:TaxScheme><cbc:ID>VAT</cbc:ID></cac:TaxScheme>
      </cac:PartyTaxScheme>
      <cac:PartyLegalEntity>
        <cbc:RegistrationName>空音オープンソース合同会社</cbc:RegistrationName>
      </cac:PartyLegalEntity>
    </cac:Party>
  </cac:AccountingSupplierParty>
  <cac:AccountingCustomerParty>
    <cac:Party>
      <cbc:EndpointID schemeID="0188">3210987654321</cbc:EndpointID>
      <cac:PartyName><cbc:Name>見本市役所 デジタル推進課（テスト受領者）</cbc:Name></cac:PartyName>
      <cac:PostalAddress>
        <cac:Country><cbc:IdentificationCode>JP</cbc:IdentificationCode></cac:Country>
      </cac:PostalAddress>
      <cac:PartyLegalEntity>
        <cbc:RegistrationName>見本市役所</cbc:RegistrationName>
      </cac:PartyLegalEntity>
    </cac:Party>
  </cac:AccountingCustomerParty>
  <cac:TaxTotal>
    <cbc:TaxAmount currencyID="JPY">15000</cbc:TaxAmount>
    <cac:TaxSubtotal>
      <cbc:TaxableAmount currencyID="JPY">150000</cbc:TaxableAmount>
      <cbc:TaxAmount currencyID="JPY">15000</cbc:TaxAmount>
      <cac:TaxCategory>
        <cbc:ID>S</cbc:ID>
        <cbc:Percent>10</cbc:Percent>
        <cac:TaxScheme><cbc:ID>VAT</cbc:ID></cac:TaxScheme>
      </cac:TaxCategory>
    </cac:TaxSubtotal>
  </cac:TaxTotal>
  <cac:LegalMonetaryTotal>
    <cbc:LineExtensionAmount currencyID="JPY">150000</cbc:LineExtensionAmount>
    <cbc:TaxExclusiveAmount currencyID="JPY">150000</cbc:TaxExclusiveAmount>
    <cbc:TaxInclusiveAmount currencyID="JPY">165000</cbc:TaxInclusiveAmount>
    <cbc:PayableAmount currencyID="JPY">165000</cbc:PayableAmount>
  </cac:LegalMonetaryTotal>
  <cac:InvoiceLine>
    <cbc:ID>1</cbc:ID>
    <cbc:InvoicedQuantity unitCode="EA">1</cbc:InvoicedQuantity>
    <cbc:LineExtensionAmount currencyID="JPY">150000</cbc:LineExtensionAmount>
    <cac:Item>
      <cbc:Name>公文書XMLビューア導入支援</cbc:Name>
      <cac:ClassifiedTaxCategory>
        <cbc:ID>S</cbc:ID>
        <cbc:Percent>10</cbc:Percent>
        <cac:TaxScheme><cbc:ID>VAT</cbc:ID></cac:TaxScheme>
      </cac:ClassifiedTaxCategory>
    </cac:Item>
    <cac:Price><cbc:PriceAmount currencyID="JPY">150000</cbc:PriceAmount></cac:Price>
  </cac:InvoiceLine>
</Invoice>`,
  },
  {
    id: "egov-law",
    labelJa: "e-Gov 法令 XML（デジタル庁設置法）",
    labelEn: "e-Gov Law XML (Digital Agency Act)",
    filename: "503AC0000000036_20261102.xml",
    xml: `<?xml version="1.0" encoding="UTF-8"?>
<!-- 出典：e-Gov法令検索（デジタル庁）デジタル庁設置法（令和三年法律第三十六号）2026年11月2日施行（防災庁設置法施行に伴う改正後） / LawRevisionID: 503AC0000000036_20261102_508AC0000000062 -->
<Law Era="Reiwa" Lang="ja" LawType="Act" Num="036" PromulgateDay="19" PromulgateMonth="05" Year="03"><LawNum>令和三年法律第三十六号</LawNum><LawBody><LawTitle Abbrev="" AbbrevKana="" Kana="でじたるちょうせっちほう">デジタル庁設置法</LawTitle><TOC><TOCLabel>目次</TOCLabel><TOCChapter Num="1"><ChapterTitle>第一章　総則</ChapterTitle><ArticleRange>（第一条）</ArticleRange></TOCChapter><TOCChapter Num="2"><ChapterTitle>第二章　デジタル庁の設置並びに任務及び所掌事務</ChapterTitle><ArticleRange>（第二条―第四条）</ArticleRange></TOCChapter><TOCChapter Num="3"><ChapterTitle>第三章　組織</ChapterTitle><TOCSection Num="1"><SectionTitle>第一節　通則</SectionTitle><ArticleRange>（第五条）</ArticleRange></TOCSection><TOCSection Num="2"><SectionTitle>第二節　デジタル庁の長及びデジタル庁に置かれる特別な職</SectionTitle><ArticleRange>（第六条―第十二条）</ArticleRange></TOCSection><TOCSection Num="3"><SectionTitle>第三節　デジタル庁に置かれる職</SectionTitle><ArticleRange>（第十三条）</ArticleRange></TOCSection><TOCSection Num="4"><SectionTitle>第四節　デジタル社会推進会議</SectionTitle><ArticleRange>（第十四条・第十五条）</ArticleRange></TOCSection><TOCSection Num="5"><SectionTitle>第五節　雑則</SectionTitle><ArticleRange>（第十六条）</ArticleRange></TOCSection></TOCChapter><TOCChapter Num="4"><ChapterTitle>第四章　雑則</ChapterTitle><ArticleRange>（第十七条・第十八条）</ArticleRange></TOCChapter><TOCSupplProvision><SupplProvisionLabel>附則</SupplProvisionLabel></TOCSupplProvision></TOC><MainProvision><Chapter Num="1"><ChapterTitle>第一章　総則</ChapterTitle><Article Num="1"><ArticleCaption>（目的）</ArticleCaption><ArticleTitle>第一条</ArticleTitle><Paragraph Num="1"><ParagraphNum /><ParagraphSentence><Sentence Num="1" WritingMode="vertical">この法律は、デジタル庁の設置並びに任務及びこれを達成するため必要となる明確な範囲の所掌事務を定めるとともに、その所掌する行政事務を能率的に遂行するため必要な組織に関する事項を定めることを目的とする。</Sentence></ParagraphSentence></Paragraph></Article></Chapter><Chapter Num="2"><ChapterTitle>第二章　デジタル庁の設置並びに任務及び所掌事務</ChapterTitle><Article Num="2"><ArticleCaption>（設置）</ArticleCaption><ArticleTitle>第二条</ArticleTitle><Paragraph Num="1"><ParagraphNum /><ParagraphSentence><Sentence Num="1" WritingMode="vertical">内閣に、デジタル庁を置く。</Sentence></ParagraphSentence></Paragraph></Article><Article Num="3"><ArticleCaption>（任務）</ArticleCaption><ArticleTitle>第三条</ArticleTitle><Paragraph Num="1"><ParagraphNum /><ParagraphSentence><Sentence Num="1" WritingMode="vertical">デジタル庁は、次に掲げることを任務とする。</Sentence></ParagraphSentence><Item Num="1"><ItemTitle>一</ItemTitle><ItemSentence><Sentence Num="1" WritingMode="vertical">デジタル社会形成基本法（令和三年法律第三十五号）第二章に定めるデジタル社会（同法第二条に規定するデジタル社会をいう。以下同じ。）の形成についての基本理念（次号において「基本理念」という。）にのっとり、デジタル社会の形成に関する内閣の事務を内閣官房と共に助けること。</Sentence></ItemSentence></Item><Item Num="2"><ItemTitle>二</ItemTitle><ItemSentence><Sentence Num="1" WritingMode="vertical">基本理念にのっとり、デジタル社会の形成に関する行政事務の迅速かつ重点的な遂行を図ること。</Sentence></ItemSentence></Item></Paragraph></Article><Article Num="4"><ArticleCaption>（所掌事務）</ArticleCaption><ArticleTitle>第四条</ArticleTitle><Paragraph Num="1"><ParagraphNum /><ParagraphSentence><Sentence Num="1" WritingMode="vertical">デジタル庁は、前条第一号の任務を達成するため、行政各部の施策の統一を図るために必要となる次に掲げる事務をつかさどる。</Sentence></ParagraphSentence><Item Num="1"><ItemTitle>一</ItemTitle><ItemSentence><Sentence Num="1" WritingMode="vertical">デジタル社会の形成のための施策に関する基本的な方針に関する企画及び立案並びに総合調整に関すること。</Sentence></ItemSentence></Item><Item Num="2"><ItemTitle>二</ItemTitle><ItemSentence><Sentence Num="1" WritingMode="vertical">関係行政機関が講ずるデジタル社会の形成のための施策の実施の推進に関すること（サイバーセキュリティ基本法（平成二十六年法律第百四号）第二十五条第一項に掲げる事務のうちサイバーセキュリティに関する施策で重要なものの実施の推進に関するものを除く。）。</Sentence></ItemSentence></Item><Item Num="3"><ItemTitle>三</ItemTitle><ItemSentence><Sentence Num="1" WritingMode="vertical">前二号に掲げるもののほか、デジタル社会の形成のための施策に関する企画及び立案並びに総合調整に関すること。</Sentence></ItemSentence></Item></Paragraph><Paragraph Num="2"><ParagraphNum>２</ParagraphNum><ParagraphSentence><Sentence Num="1" WritingMode="vertical">デジタル庁は、前条第二号の任務を達成するため、次に掲げる事務をつかさどる。</Sentence></ParagraphSentence><Item Num="1"><ItemTitle>一</ItemTitle><ItemSentence><Sentence Num="1" WritingMode="vertical">デジタル社会の形成に関する重点計画（デジタル社会形成基本法第三十九条第一項に規定する重点計画をいう。）の作成及び推進に関すること。</Sentence></ItemSentence></Item><Item Num="2"><ItemTitle>二</ItemTitle><ItemSentence><Sentence Num="1" WritingMode="vertical">官民データ活用推進基本計画（官民データ活用推進基本法（平成二十八年法律第百三号）第八条第一項に規定する官民データ活用推進基本計画をいう。）の作成及び推進に関すること。</Sentence></ItemSentence></Item><Item Num="3"><ItemTitle>三</ItemTitle><ItemSentence><Sentence Num="1" WritingMode="vertical">行政手続における特定の個人又は法人その他の団体を識別するための番号、記号その他の符号の利用に関する総合的かつ基本的な政策の企画及び立案並びに推進に関すること。</Sentence></ItemSentence></Item><Item Num="4"><ItemTitle>四</ItemTitle><ItemSentence><Sentence Num="1" WritingMode="vertical">行政手続における特定の個人を識別するための番号の利用等に関する法律（平成二十五年法律第二十七号）第二条第五項に規定する個人番号、同条第七項に規定する個人番号カード、同条第八項に規定するカード代替電磁的記録及び同条第十六項に規定する法人番号の利用並びに同法第二十一条第一項の規定による情報提供ネットワークシステムの設置及び管理に関すること（他の府省の所掌に属するものを除く。）。</Sentence></ItemSentence></Item><Item Num="5"><ItemTitle>五</ItemTitle><ItemSentence><Sentence Num="1" WritingMode="vertical">公的給付の支給等の迅速かつ確実な実施のための預貯金口座の登録等に関する法律（令和三年法律第三十八号）の規定による公的給付支給等口座登録簿への登録及び特定公的給付の指定に関すること。</Sentence></ItemSentence></Item><Item Num="6"><ItemTitle>六</ItemTitle><ItemSentence><Sentence Num="1" WritingMode="vertical">預貯金者の意思に基づく個人番号の利用による預貯金口座の管理等に関する法律（令和三年法律第三十九号）の規定による預貯金者の意思に基づく個人番号の利用による預貯金口座の管理及び災害時又は相続時における預貯金口座に関する情報の提供に関する制度に関すること（他の府省の所掌に属するものを除く。）。</Sentence></ItemSentence></Item><Item Num="7"><ItemTitle>七</ItemTitle><ItemSentence><Sentence Num="1" WritingMode="vertical">情報通信技術を用いた本人確認に関する総合的かつ基本的な政策の企画及び立案並びに推進に関すること。</Sentence></ItemSentence></Item><Item Num="8"><ItemTitle>八</ItemTitle><ItemSentence><Sentence Num="1" WritingMode="vertical">情報通信技術を用いた本人確認の信頼性の確保及び利用の促進を図る観点からの、商業登記法（昭和三十八年法律第百二十五号）第十二条の二第一項、第三項及び第八項の規定による証明に関すること。</Sentence></ItemSentence></Item><Item Num="9"><ItemTitle>九</ItemTitle><ItemSentence><Sentence Num="1" WritingMode="vertical">電子署名及び認証業務に関する法律（平成十二年法律第百二号）第二条第一項に規定する電子署名に関すること（法務省の所掌に属するものを除く。）。</Sentence></ItemSentence></Item><Item Num="10"><ItemTitle>十</ItemTitle><ItemSentence><Sentence Num="1" WritingMode="vertical">電子署名等に係る地方公共団体情報システム機構の認証業務に関する法律（平成十四年法律第百五十三号）第十七条第四項に規定する署名検証者及び同法第三十六条第二項に規定する利用者証明検証者に関すること（総務省の所掌に属するものを除く。）。</Sentence></ItemSentence></Item><Item Num="11"><ItemTitle>十一</ItemTitle><ItemSentence><Sentence Num="1" WritingMode="vertical">電子委任状の普及の促進に関する法律（平成二十九年法律第六十四号）第二条第一項に規定する電子委任状に関すること（総務省の所掌に属するものを除く。）。</Sentence></ItemSentence></Item><Item Num="12"><ItemTitle>十二</ItemTitle><ItemSentence><Sentence Num="1" WritingMode="vertical">複数の国の行政機関、地方公共団体その他の公共機関及び民間事業者が利用する官民データ（官民データ活用推進基本法第二条第一項に規定する官民データをいう。）に係るデータの標準化（情報通信技術を活用した行政の推進等に関する法律（平成十四年法律第百五十一号）第四条第二項第五号イに規定するデータの標準化をいう。）に係る総合的かつ基本的な政策の企画及び立案並びに推進に関すること。</Sentence></ItemSentence></Item><Item Num="13"><ItemTitle>十三</ItemTitle><ItemSentence><Sentence Num="1" WritingMode="vertical">外部連携機能（情報通信技術を活用した行政の推進等に関する法律第四条第二項第五号ハに規定する外部連携機能をいう。）に関する総合的かつ基本的な政策の企画及び立案並びに推進に関すること。</Sentence></ItemSentence></Item><Item Num="14"><ItemTitle>十四</ItemTitle><ItemSentence><Sentence Num="1" WritingMode="vertical">公的基礎情報データベース（デジタル社会形成基本法第三十一条に規定する公的基礎情報データベースをいう。）の整備及び利用に関する総合的かつ基本的な政策の企画及び立案並びに推進に関すること。</Sentence></ItemSentence></Item><Item Num="15"><ItemTitle>十五</ItemTitle><ItemSentence><Sentence Num="1" WritingMode="vertical">国の行政機関、地方公共団体その他の公共機関及び公共分野の民間事業者の情報システムの整備及び管理の基本的な方針の作成及び推進に関すること。</Sentence></ItemSentence></Item><Item Num="16"><ItemTitle>十六</ItemTitle><ItemSentence><Sentence Num="1" WritingMode="vertical">情報システム整備計画（情報通信技術を活用した行政の推進等に関する法律第四条第一項に規定する情報システム整備計画をいう。第十八号イ及びハにおいて同じ。）の作成及び推進に関すること。</Sentence></ItemSentence></Item><Item Num="17"><ItemTitle>十七</ItemTitle><ItemSentence><Sentence Num="1" WritingMode="vertical">国の行政機関が行う情報システムの整備及び管理に関する行政各部の事業を統括し及び監理すること。</Sentence></ItemSentence></Item><Item Num="18"><ItemTitle>十八</ItemTitle><ItemSentence><Sentence Num="1" WritingMode="vertical">国の行政機関が行う情報システム（国の安全等に関するものその他の政令で定めるものを除く。以下この号において同じ。）の整備及び管理に関する事業を、次に定めるところにより、実施すること。</Sentence></ItemSentence><Subitem1 Num="1"><Subitem1Title>イ</Subitem1Title><Subitem1Sentence><Sentence Num="1" WritingMode="vertical">国の行政機関が行う情報システムの整備及び管理に関する事業に必要な予算を、第十五号の方針及び情報システム整備計画に基づき、一括して要求し、確保すること。</Sentence></Subitem1Sentence></Subitem1><Subitem1 Num="2"><Subitem1Title>ロ</Subitem1Title><Subitem1Sentence><Sentence Num="1" WritingMode="vertical">国の行政機関が行う情報システムの整備及び管理に関する事業の実施に関する計画を定めること。</Sentence></Subitem1Sentence></Subitem1><Subitem1 Num="3"><Subitem1Title>ハ</Subitem1Title><Subitem1Sentence><Sentence Num="1" WritingMode="vertical">国の行政機関が行う情報システムの整備及び管理に関する事業について、第十五号の方針及び情報システム整備計画に基づき当該事業の全部若しくは一部を自ら執行し、又は関係行政機関に、予算を配分するとともに、同号の方針及び情報システム整備計画並びにロの計画その他必要な事項を通知することにより、当該通知の内容に基づき当該事業の全部若しくは一部を当該事業に係る支出負担行為の実施計画に関する書類の作製を含め執行させること。</Sentence></Subitem1Sentence></Subitem1></Item><Item Num="19"><ItemTitle>十九</ItemTitle><ItemSentence><Sentence Num="1" WritingMode="vertical">国の行政機関が共用する情報システムの整備及び管理に関すること。</Sentence></ItemSentence></Item><Item Num="20"><ItemTitle>二十</ItemTitle><ItemSentence><Sentence Num="1" WritingMode="vertical">情報通信技術を活用した行政の推進等に関する法律第十三条第三項の規定による情報交換システムの整備及び管理に関すること。</Sentence></ItemSentence></Item><Item Num="21"><ItemTitle>二十一</ItemTitle><ItemSentence><Sentence Num="1" WritingMode="vertical">情報通信技術を活用した行政の推進等に関する法律第二十三条第二項に規定する共同利用クラウド・コンピューティング・サービスの共同利用に関すること。</Sentence></ItemSentence></Item><Item Num="22"><ItemTitle>二十二</ItemTitle><ItemSentence><Sentence Num="1" WritingMode="vertical">デジタル社会の形成に関する関係行政機関の事務の調整に関すること。</Sentence></ItemSentence></Item><Item Num="23"><ItemTitle>二十三</ItemTitle><ItemSentence><Sentence Num="1" WritingMode="vertical">所掌事務に係る国際協力に関すること。</Sentence></ItemSentence></Item><Item Num="24"><ItemTitle>二十四</ItemTitle><ItemSentence><Sentence Num="1" WritingMode="vertical">前各号に掲げるもののほか、専らデジタル社会の形成を目的とする事務及び事業に関すること。</Sentence></ItemSentence></Item><Item Num="25"><ItemTitle>二十五</ItemTitle><ItemSentence><Sentence Num="1" WritingMode="vertical">前各号に掲げるもののほか、法律（法律に基づく命令を含む。）に基づきデジタル庁に属させられた事務</Sentence></ItemSentence></Item></Paragraph></Article></Chapter><Chapter Num="3"><ChapterTitle>第三章　組織</ChapterTitle><Section Num="1"><SectionTitle>第一節　通則</SectionTitle><Article Num="5"><ArticleCaption>（組織の構成）</ArticleCaption><ArticleTitle>第五条</ArticleTitle><Paragraph Num="1"><ParagraphNum /><ParagraphSentence><Sentence Num="1" WritingMode="vertical">デジタル庁の組織は、任務及びこれを達成するため必要となる明確な範囲の所掌事務を有する行政機関により系統的に構成され、かつ、デジタル社会の形成に関する内閣の課題に弾力的に対応できるものとしなければならない。</Sentence></ParagraphSentence></Paragraph><Paragraph Num="2"><ParagraphNum>２</ParagraphNum><ParagraphSentence><Sentence Num="1" WritingMode="vertical">デジタル庁は、内閣の統轄の下に、その政策について、自ら評価し、企画及び立案を行い、並びに内閣府、防災庁及び国家行政組織法（昭和二十三年法律第百二十号）第一条の国の行政機関と相互の調整を図るとともに、その相互の連絡を図り、全て、一体として、行政機能を発揮しなければならない。</Sentence></ParagraphSentence></Paragraph></Article></Section><Section Num="2"><SectionTitle>第二節　デジタル庁の長及びデジタル庁に置かれる特別な職</SectionTitle><Article Num="6"><ArticleCaption>（デジタル庁の長）</ArticleCaption><ArticleTitle>第六条</ArticleTitle><Paragraph Num="1"><ParagraphNum /><ParagraphSentence><Sentence Num="1" WritingMode="vertical">デジタル庁の長は、内閣総理大臣とする。</Sentence></ParagraphSentence></Paragraph><Paragraph Num="2"><ParagraphNum>２</ParagraphNum><ParagraphSentence><Sentence Num="1" WritingMode="vertical">内閣総理大臣は、デジタル庁に係る事項についての内閣法（昭和二十二年法律第五号）にいう主任の大臣とし、第四条第二項に規定する事務を分担管理する。</Sentence></ParagraphSentence></Paragraph></Article><Article Num="7"><ArticleCaption>（内閣総理大臣の権限）</ArticleCaption><ArticleTitle>第七条</ArticleTitle><Paragraph Num="1"><ParagraphNum /><ParagraphSentence><Sentence Num="1" WritingMode="vertical">内閣総理大臣は、デジタル庁の事務を統括し、職員の服務について統督する。</Sentence></ParagraphSentence></Paragraph><Paragraph Num="2"><ParagraphNum>２</ParagraphNum><ParagraphSentence><Sentence Num="1" WritingMode="vertical">内閣総理大臣は、デジタル庁に係る主任の行政事務について、法律又は政令の制定、改正又は廃止を必要と認めるときは、案をそなえて、閣議を求めなければならない。</Sentence></ParagraphSentence></Paragraph><Paragraph Num="3"><ParagraphNum>３</ParagraphNum><ParagraphSentence><Sentence Num="1" WritingMode="vertical">内閣総理大臣は、デジタル庁に係る主任の行政事務について、法律若しくは政令を施行するため、又は法律若しくは政令の特別の委任に基づいて、デジタル庁の命令としてデジタル庁令を発することができる。</Sentence></ParagraphSentence></Paragraph><Paragraph Num="4"><ParagraphNum>４</ParagraphNum><ParagraphSentence><Sentence Num="1" WritingMode="vertical">デジタル庁令には、法律の委任がなければ、罰則を設け、又は義務を課し、若しくは国民の権利を制限する規定を設けることができない。</Sentence></ParagraphSentence></Paragraph><Paragraph Num="5"><ParagraphNum>５</ParagraphNum><ParagraphSentence><Sentence Num="1" WritingMode="vertical">内閣総理大臣は、デジタル庁の所掌事務について、公示を必要とする場合においては、告示を発することができる。</Sentence></ParagraphSentence></Paragraph><Paragraph Num="6"><ParagraphNum>６</ParagraphNum><ParagraphSentence><Sentence Num="1" WritingMode="vertical">内閣総理大臣は、デジタル庁の所掌事務について、命令又は示達をするため、所管の諸機関及び職員に対し、訓令又は通達を発することができる。</Sentence></ParagraphSentence></Paragraph><Paragraph Num="7"><ParagraphNum>７</ParagraphNum><ParagraphSentence><Sentence Num="1" WritingMode="vertical">内閣総理大臣は、第三条第二号の任務を遂行するため政策について行政機関相互の調整を図る必要があると認めるときは、その必要性を明らかにした上で、関係行政機関の長に対し、必要な資料の提出及び説明を求め、並びに当該関係行政機関の政策に関し意見を述べることができる。</Sentence></ParagraphSentence></Paragraph></Article><Article Num="8"><ArticleCaption>（デジタル大臣）</ArticleCaption><ArticleTitle>第八条</ArticleTitle><Paragraph Num="1"><ParagraphNum /><ParagraphSentence><Sentence Num="1" WritingMode="vertical">デジタル庁に、デジタル大臣を置く。</Sentence></ParagraphSentence></Paragraph><Paragraph Num="2"><ParagraphNum>２</ParagraphNum><ParagraphSentence><Sentence Num="1" WritingMode="vertical">デジタル大臣は、国務大臣をもって充てる。</Sentence></ParagraphSentence></Paragraph><Paragraph Num="3"><ParagraphNum>３</ParagraphNum><ParagraphSentence><Sentence Num="1" WritingMode="vertical">デジタル大臣は、内閣総理大臣を助け、デジタル庁の事務を統括し、職員の服務について統督する。</Sentence></ParagraphSentence></Paragraph><Paragraph Num="4"><ParagraphNum>４</ParagraphNum><ParagraphSentence><Sentence Num="1" WritingMode="vertical">デジタル大臣は、第四条第一項に規定する事務の遂行のため必要があると認めるときは、関係行政機関の長に対し、必要な資料の提出及び説明を求めることができる。</Sentence></ParagraphSentence></Paragraph><Paragraph Num="5"><ParagraphNum>５</ParagraphNum><ParagraphSentence><Sentence Num="1" WritingMode="vertical">デジタル大臣は、第四条第一項に規定する事務の遂行のため特に必要があると認めるときは、関係行政機関の長に対し、勧告することができる。</Sentence><Sentence Num="2" WritingMode="vertical">この場合において、関係行政機関の長は、当該勧告を十分に尊重しなければならない。</Sentence></ParagraphSentence></Paragraph><Paragraph Num="6"><ParagraphNum>６</ParagraphNum><ParagraphSentence><Sentence Num="1" WritingMode="vertical">デジタル大臣は、前項の規定により関係行政機関の長に対し勧告したときは、当該関係行政機関の長に対し、その勧告に基づいてとった措置について報告を求めることができる。</Sentence></ParagraphSentence></Paragraph><Paragraph Num="7"><ParagraphNum>７</ParagraphNum><ParagraphSentence><Sentence Num="1" WritingMode="vertical">デジタル大臣は、第五項の規定により勧告した事項に関し特に必要があると認めるときは、内閣総理大臣に対し、当該事項について内閣法第六条の規定による措置がとられるよう意見を具申することができる。</Sentence></ParagraphSentence></Paragraph></Article><Article Num="9"><ArticleCaption>（副大臣）</ArticleCaption><ArticleTitle>第九条</ArticleTitle><Paragraph Num="1"><ParagraphNum /><ParagraphSentence><Sentence Num="1" WritingMode="vertical">デジタル庁に、副大臣一人を置く。</Sentence></ParagraphSentence></Paragraph><Paragraph Num="2"><ParagraphNum>２</ParagraphNum><ParagraphSentence><Sentence Num="1" WritingMode="vertical">デジタル庁に、前項の副大臣のほか、防災庁又は他省の副大臣の職を占める者をもって充てられる副大臣を置くことができる。</Sentence></ParagraphSentence></Paragraph><Paragraph Num="3"><ParagraphNum>３</ParagraphNum><ParagraphSentence><Sentence Num="1" WritingMode="vertical">副大臣は、デジタル大臣の命を受け、政策及び企画をつかさどり、政務を処理する。</Sentence></ParagraphSentence></Paragraph><Paragraph Num="4"><ParagraphNum>４</ParagraphNum><ParagraphSentence><Sentence Num="1" WritingMode="vertical">各副大臣の行う前項の職務の範囲については、デジタル大臣の定めるところによる。</Sentence></ParagraphSentence></Paragraph><Paragraph Num="5"><ParagraphNum>５</ParagraphNum><ParagraphSentence><Sentence Num="1" WritingMode="vertical">副大臣の任免は、内閣総理大臣の申出により内閣が行い、天皇がこれを認証する。</Sentence></ParagraphSentence></Paragraph><Paragraph Num="6"><ParagraphNum>６</ParagraphNum><ParagraphSentence><Sentence Num="1" WritingMode="vertical">副大臣は、内閣総辞職の場合においては、内閣総理大臣その他の国務大臣が全てその地位を失ったときに、これと同時にその地位を失う。</Sentence></ParagraphSentence></Paragraph></Article><Article Num="10"><ArticleCaption>（大臣政務官）</ArticleCaption><ArticleTitle>第十条</ArticleTitle><Paragraph Num="1"><ParagraphNum /><ParagraphSentence><Sentence Num="1" WritingMode="vertical">デジタル庁に、大臣政務官一人を置く。</Sentence></ParagraphSentence></Paragraph><Paragraph Num="2"><ParagraphNum>２</ParagraphNum><ParagraphSentence><Sentence Num="1" WritingMode="vertical">デジタル庁に、前項の大臣政務官のほか、防災庁又は他省の大臣政務官の職を占める者をもって充てられる大臣政務官を置くことができる。</Sentence></ParagraphSentence></Paragraph><Paragraph Num="3"><ParagraphNum>３</ParagraphNum><ParagraphSentence><Sentence Num="1" WritingMode="vertical">大臣政務官は、デジタル大臣を助け、特定の政策及び企画に参画し、政務を処理する。</Sentence></ParagraphSentence></Paragraph><Paragraph Num="4"><ParagraphNum>４</ParagraphNum><ParagraphSentence><Sentence Num="1" WritingMode="vertical">各大臣政務官の行う前項の職務の範囲については、デジタル大臣の定めるところによる。</Sentence></ParagraphSentence></Paragraph><Paragraph Num="5"><ParagraphNum>５</ParagraphNum><ParagraphSentence><Sentence Num="1" WritingMode="vertical">大臣政務官の任免は、内閣総理大臣の申出により、内閣が行う。</Sentence></ParagraphSentence></Paragraph><Paragraph Num="6"><ParagraphNum>６</ParagraphNum><ParagraphSentence><Sentence Num="1" WritingMode="vertical">前条第六項の規定は、大臣政務官について準用する。</Sentence></ParagraphSentence></Paragraph></Article><Article Num="11"><ArticleCaption>（デジタル監）</ArticleCaption><ArticleTitle>第十一条</ArticleTitle><Paragraph Num="1"><ParagraphNum /><ParagraphSentence><Sentence Num="1" WritingMode="vertical">デジタル庁に、デジタル監一人を置く。</Sentence></ParagraphSentence></Paragraph><Paragraph Num="2"><ParagraphNum>２</ParagraphNum><ParagraphSentence><Sentence Num="1" WritingMode="vertical">デジタル監は、次に掲げる職務を行う。</Sentence></ParagraphSentence><Item Num="1"><ItemTitle>一</ItemTitle><ItemSentence><Sentence Num="1" WritingMode="vertical">デジタル庁の所掌事務に関する重要事項に関し、デジタル大臣に進言し、及びデジタル大臣の命を受けて、デジタル大臣に意見を具申すること。</Sentence></ItemSentence></Item><Item Num="2"><ItemTitle>二</ItemTitle><ItemSentence><Sentence Num="1" WritingMode="vertical">デジタル大臣を助け、庁務を整理し、デジタル庁の各部局及び機関の事務を監督すること。</Sentence></ItemSentence></Item></Paragraph><Paragraph Num="3"><ParagraphNum>３</ParagraphNum><ParagraphSentence><Sentence Num="1" WritingMode="vertical">デジタル監の任免は、内閣総理大臣の申出により、内閣が行う。</Sentence></ParagraphSentence></Paragraph><Paragraph Num="4"><ParagraphNum>４</ParagraphNum><ParagraphSentence><Sentence Num="1" WritingMode="vertical">国家公務員法（昭和二十二年法律第百二十号）第九十六条第一項、第九十八条第一項、第九十九条並びに第百条第一項及び第二項の規定は、デジタル監の服務について準用する。</Sentence></ParagraphSentence></Paragraph><Paragraph Num="5"><ParagraphNum>５</ParagraphNum><ParagraphSentence><Sentence Num="1" WritingMode="vertical">デジタル監は、在任中、内閣総理大臣の許可がある場合を除き、報酬を得て他の職務に従事し、又は営利事業を営み、その他金銭上の利益を目的とする業務を行ってはならない。</Sentence></ParagraphSentence></Paragraph></Article><Article Num="12"><ArticleCaption>（デジタル審議官）</ArticleCaption><ArticleTitle>第十二条</ArticleTitle><Paragraph Num="1"><ParagraphNum /><ParagraphSentence><Sentence Num="1" WritingMode="vertical">デジタル庁に、デジタル審議官一人を置く。</Sentence></ParagraphSentence></Paragraph><Paragraph Num="2"><ParagraphNum>２</ParagraphNum><ParagraphSentence><Sentence Num="1" WritingMode="vertical">デジタル審議官は、命を受け、デジタル庁の所掌事務に係る重要な政策に関する事務を総括整理する。</Sentence></ParagraphSentence></Paragraph></Article></Section><Section Num="3"><SectionTitle>第三節　デジタル庁に置かれる職</SectionTitle><Article Num="13"><ArticleTitle>第十三条</ArticleTitle><Paragraph Num="1"><ParagraphNum /><ParagraphSentence><Sentence Num="1" WritingMode="vertical">デジタル庁には、その所掌事務の能率的な遂行のためその一部を所掌する職を置く。</Sentence></ParagraphSentence></Paragraph><Paragraph Num="2"><ParagraphNum>２</ParagraphNum><ParagraphSentence><Sentence Num="1" WritingMode="vertical">デジタル庁には、前項の職のつかさどる職務の全部又は一部を助ける職を置くことができる。</Sentence></ParagraphSentence></Paragraph><Paragraph Num="3"><ParagraphNum>３</ParagraphNum><ParagraphSentence><Sentence Num="1" WritingMode="vertical">前二項の職の設置、職務及び定数は、政令で定める。</Sentence></ParagraphSentence></Paragraph></Article></Section><Section Num="4"><SectionTitle>第四節　デジタル社会推進会議</SectionTitle><Article Num="14"><ArticleCaption>（設置及び所掌事務）</ArticleCaption><ArticleTitle>第十四条</ArticleTitle><Paragraph Num="1"><ParagraphNum /><ParagraphSentence><Sentence Num="1" WritingMode="vertical">デジタル庁に、デジタル社会推進会議（以下この節において「会議」という。）を置く。</Sentence></ParagraphSentence></Paragraph><Paragraph Num="2"><ParagraphNum>２</ParagraphNum><ParagraphSentence><Sentence Num="1" WritingMode="vertical">会議は、次に掲げる事務をつかさどる。</Sentence></ParagraphSentence><Item Num="1"><ItemTitle>一</ItemTitle><ItemSentence><Sentence Num="1" WritingMode="vertical">デジタル社会の形成のための施策の実施を推進すること。</Sentence></ItemSentence></Item><Item Num="2"><ItemTitle>二</ItemTitle><ItemSentence><Sentence Num="1" WritingMode="vertical">デジタル社会の形成のための施策について必要な関係行政機関相互の調整をすること。</Sentence></ItemSentence></Item></Paragraph></Article><Article Num="15"><ArticleCaption>（組織）</ArticleCaption><ArticleTitle>第十五条</ArticleTitle><Paragraph Num="1"><ParagraphNum /><ParagraphSentence><Sentence Num="1" WritingMode="vertical">会議は、議長、副議長及び議員をもって組織する。</Sentence></ParagraphSentence></Paragraph><Paragraph Num="2"><ParagraphNum>２</ParagraphNum><ParagraphSentence><Sentence Num="1" WritingMode="vertical">議長は、内閣総理大臣をもって充てる。</Sentence></ParagraphSentence></Paragraph><Paragraph Num="3"><ParagraphNum>３</ParagraphNum><ParagraphSentence><Sentence Num="1" WritingMode="vertical">副議長は、内閣官房長官及びデジタル大臣をもって充てる。</Sentence></ParagraphSentence></Paragraph><Paragraph Num="4"><ParagraphNum>４</ParagraphNum><ParagraphSentence><Sentence Num="1" WritingMode="vertical">議員は、次に掲げる者をもって充てる。</Sentence></ParagraphSentence><Item Num="1"><ItemTitle>一</ItemTitle><ItemSentence><Sentence Num="1" WritingMode="vertical">議長及び副議長以外の全ての国務大臣</Sentence></ItemSentence></Item><Item Num="2"><ItemTitle>二</ItemTitle><ItemSentence><Sentence Num="1" WritingMode="vertical">内閣官房副長官、デジタル副大臣若しくは関係府省の副大臣（防災副大臣を含む。）、デジタル大臣政務官若しくは関係府省の大臣政務官（防災大臣政務官を含む。）又は国務大臣以外の関係行政機関の長のうちから、内閣総理大臣が任命する者</Sentence></ItemSentence></Item></Paragraph><Paragraph Num="5"><ParagraphNum>５</ParagraphNum><ParagraphSentence><Sentence Num="1" WritingMode="vertical">会議に、幹事を置く。</Sentence></ParagraphSentence></Paragraph><Paragraph Num="6"><ParagraphNum>６</ParagraphNum><ParagraphSentence><Sentence Num="1" WritingMode="vertical">幹事は、関係行政機関の職員のうちから、内閣総理大臣が任命する。</Sentence></ParagraphSentence></Paragraph><Paragraph Num="7"><ParagraphNum>７</ParagraphNum><ParagraphSentence><Sentence Num="1" WritingMode="vertical">幹事は、会議の所掌事務について、議長、副議長及び議員を助ける。</Sentence></ParagraphSentence></Paragraph><Paragraph Num="8"><ParagraphNum>８</ParagraphNum><ParagraphSentence><Sentence Num="1" WritingMode="vertical">前各項に定めるもののほか、会議の組織及び運営に関し必要な事項は、政令で定める。</Sentence></ParagraphSentence></Paragraph></Article></Section><Section Num="5"><SectionTitle>第五節　雑則</SectionTitle><Article Num="16"><ArticleCaption>（政令への委任）</ArticleCaption><ArticleTitle>第十六条</ArticleTitle><Paragraph Num="1"><ParagraphNum /><ParagraphSentence><Sentence Num="1" WritingMode="vertical">前各節に定めるもののほか、デジタル庁の組織に関し必要な事項は、政令で定める。</Sentence></ParagraphSentence></Paragraph></Article></Section></Chapter><Chapter Num="4"><ChapterTitle>第四章　雑則</ChapterTitle><Article Num="17"><ArticleCaption>（職員）</ArticleCaption><ArticleTitle>第十七条</ArticleTitle><Paragraph Num="1"><ParagraphNum /><ParagraphSentence><Sentence Num="1" WritingMode="vertical">デジタル庁に、デジタル事務官、デジタル技官その他所要の職員を置く。</Sentence></ParagraphSentence></Paragraph><Paragraph Num="2"><ParagraphNum>２</ParagraphNum><ParagraphSentence><Sentence Num="1" WritingMode="vertical">デジタル事務官は、命を受け、事務をつかさどる。</Sentence></ParagraphSentence></Paragraph><Paragraph Num="3"><ParagraphNum>３</ParagraphNum><ParagraphSentence><Sentence Num="1" WritingMode="vertical">デジタル技官は、命を受け、技術をつかさどる。</Sentence></ParagraphSentence></Paragraph></Article><Article Num="18"><ArticleCaption>（国会への報告等）</ArticleCaption><ArticleTitle>第十八条</ArticleTitle><Paragraph Num="1"><ParagraphNum /><ParagraphSentence><Sentence Num="1" WritingMode="vertical">政府は、第十三条第三項の規定により政令で設置される同条第一項の職につき、その新設、改正及び廃止をしたときは、その状況を次の国会に報告しなければならない。</Sentence></ParagraphSentence></Paragraph><Paragraph Num="2"><ParagraphNum>２</ParagraphNum><ParagraphSentence><Sentence Num="1" WritingMode="vertical">政府は、少なくとも毎年一回デジタル庁の組織の一覧表を官報で公示するものとする。</Sentence></ParagraphSentence></Paragraph></Article></Chapter></MainProvision><SupplProvision Extract="true"><SupplProvisionLabel>附　則</SupplProvisionLabel><Article Num="1"><ArticleCaption>（施行期日）</ArticleCaption><ArticleTitle>第一条</ArticleTitle><Paragraph Num="1"><ParagraphNum /><ParagraphSentence><Sentence Function="main" Num="1" WritingMode="vertical">この法律は、令和三年九月一日から施行する。</Sentence><Sentence Function="proviso" Num="2" WritingMode="vertical">ただし、附則第六十条の規定は、公布の日から施行する。</Sentence></ParagraphSentence></Paragraph></Article><Article Num="59"><ArticleCaption>（罰則の適用に関する経過措置）</ArticleCaption><ArticleTitle>第五十九条</ArticleTitle><Paragraph Num="1"><ParagraphNum /><ParagraphSentence><Sentence Num="1" WritingMode="vertical">この法律の施行前にした行為に対する罰則の適用については、なお従前の例による。</Sentence></ParagraphSentence></Paragraph></Article><Article Num="60"><ArticleCaption>（政令への委任）</ArticleCaption><ArticleTitle>第六十条</ArticleTitle><Paragraph Num="1"><ParagraphNum /><ParagraphSentence><Sentence Num="1" WritingMode="vertical">附則第十五条、第十六条、第五十一条及び前三条に定めるもののほか、この法律の施行に関し必要な経過措置（罰則に関する経過措置を含む。）は、政令で定める。</Sentence></ParagraphSentence></Paragraph></Article><Article Num="61"><ArticleCaption>（検討）</ArticleCaption><ArticleTitle>第六十一条</ArticleTitle><Paragraph Num="1"><ParagraphNum /><ParagraphSentence><Sentence Num="1" WritingMode="vertical">政府は、この法律の施行後十年を経過した場合において、この法律の施行の状況及びデジタル社会の形成の状況を勘案し、デジタル庁の在り方について検討を加え、必要があると認めるときは、その結果に基づいて必要な措置を講ずるものとする。</Sentence></ParagraphSentence></Paragraph></Article></SupplProvision><SupplProvision AmendLawNum="令和三年五月一九日法律第三八号" Extract="true"><SupplProvisionLabel>附　則</SupplProvisionLabel><Article Num="1"><ArticleCaption>（施行期日）</ArticleCaption><ArticleTitle>第一条</ArticleTitle><Paragraph Num="1"><ParagraphNum /><ParagraphSentence><Sentence Function="main" Num="1" WritingMode="vertical">この法律は、公布の日から施行する。</Sentence><Sentence Function="proviso" Num="2" WritingMode="vertical">ただし、次の各号に掲げる規定は、当該各号に定める日から施行する。</Sentence></ParagraphSentence><Item Num="1"><ItemTitle>一</ItemTitle><ItemSentence><Column Num="1"><Sentence Num="1" WritingMode="vertical">附則第十三条及び第十四条の規定</Sentence></Column><Column Num="2"><Sentence Num="1" WritingMode="vertical">令和三年九月一日</Sentence></Column></ItemSentence></Item><Item Num="2"><ItemTitle>二</ItemTitle><ItemSentence><Column Num="1"><Sentence Num="1" WritingMode="vertical">第二章（第八条を除く。）並びに附則第七条（住民基本台帳法（昭和四十二年法律第八十一号）別表第一の十三の項の次に次のように加える改正規定を除く。）、第九条及び第十五条の規定</Sentence></Column><Column Num="2"><Sentence Num="1" WritingMode="vertical">公布の日から起算して二年を超えない範囲内において政令で定める日</Sentence></Column></ItemSentence></Item></Paragraph></Article></SupplProvision><SupplProvision AmendLawNum="令和三年五月一九日法律第三九号" Extract="true"><SupplProvisionLabel>附　則</SupplProvisionLabel><Article Num="1"><ArticleCaption>（施行期日）</ArticleCaption><ArticleTitle>第一条</ArticleTitle><Paragraph Num="1"><ParagraphNum /><ParagraphSentence><Sentence Function="main" Num="1" WritingMode="vertical">この法律は、公布の日から起算して三年を超えない範囲内において政令で定める日から施行する。</Sentence><Sentence Function="proviso" Num="2" WritingMode="vertical">ただし、次の各号に掲げる規定は、当該各号に定める日から施行する。</Sentence></ParagraphSentence><Item Num="1"><ItemTitle>一</ItemTitle><ItemSentence><Sentence Num="1" WritingMode="vertical">略</Sentence></ItemSentence></Item><Item Num="2"><ItemTitle>二</ItemTitle><ItemSentence><Column Num="1"><Sentence Num="1" WritingMode="vertical">附則第十一条及び第十二条の規定</Sentence></Column><Column Num="2"><Sentence Num="1" WritingMode="vertical">令和三年九月一日</Sentence></Column></ItemSentence></Item></Paragraph></Article></SupplProvision><SupplProvision AmendLawNum="令和五年六月一六日法律第六三号" Extract="true"><SupplProvisionLabel>附　則</SupplProvisionLabel><Article Num="1"><ArticleCaption>（施行期日）</ArticleCaption><ArticleTitle>第一条</ArticleTitle><Paragraph Num="1"><ParagraphNum /><ParagraphSentence><Sentence Function="main" Num="1" WritingMode="vertical">この法律は、公布の日から起算して一年を超えない範囲内において政令で定める日から施行する。</Sentence><Sentence Function="proviso" Num="2" WritingMode="vertical">ただし、次の各号に掲げる規定は、当該各号に定める日から施行する。</Sentence></ParagraphSentence><Item Num="1"><ItemTitle>一</ItemTitle><ItemSentence><Column Num="1"><Sentence Num="1" WritingMode="vertical">第一条及び第二条の規定並びに附則第七条、第十九条及び第二十条の規定</Sentence></Column><Column Num="2"><Sentence Num="1" WritingMode="vertical">公布の日</Sentence></Column></ItemSentence></Item></Paragraph></Article></SupplProvision><SupplProvision AmendLawNum="令和六年六月七日法律第四六号" Extract="true"><SupplProvisionLabel>附　則</SupplProvisionLabel><Article Num="1"><ArticleCaption>（施行期日）</ArticleCaption><ArticleTitle>第一条</ArticleTitle><Paragraph Num="1"><ParagraphNum /><ParagraphSentence><Sentence Function="main" Num="1" WritingMode="vertical">この法律は、公布の日から起算して一年三月を超えない範囲内において政令で定める日から施行する。</Sentence><Sentence Function="proviso" Num="2" WritingMode="vertical">ただし、次の各号に掲げる規定は、当該各号に定める日から施行する。</Sentence></ParagraphSentence><Item Num="1"><ItemTitle>一</ItemTitle><ItemSentence><Column Num="1"><Sentence Num="1" WritingMode="vertical">第一条の規定（デジタル社会形成基本法第二十二条の改正規定を除く。）並びに第三条中行政手続における特定の個人を識別するための番号の利用等に関する法律の目次の改正規定（「第六条」を「第六条の二」に改める部分に限る。次号において同じ。）及び同法第一章に一条を加える改正規定並びに附則第四条、第六条、第七条及び第十二条の規定並びに附則第十三条中デジタル庁設置法（令和三年法律第三十六号）第四条第二項第一号の改正規定</Sentence></Column><Column Num="2"><Sentence Num="1" WritingMode="vertical">公布の日</Sentence></Column></ItemSentence></Item><Item Num="2"><ItemTitle>二</ItemTitle><ItemSentence><Column Num="1"><Sentence Num="1" WritingMode="vertical">第三条の規定（行政手続における特定の個人を識別するための番号の利用等に関する法律の目次の改正規定、同法第二条第七項の改正規定、同法第一章に一条を加える改正規定並びに同法第十六条にただし書及び各号を加える改正規定（同条ただし書に係る部分に限る。次号において同じ。）を除く。）並びに附則第八条から第十一条までの規定、附則第十三条中デジタル庁設置法第四条第二項第四号の改正規定及び附則第十五条の規定</Sentence></Column><Column Num="2"><Sentence Num="1" WritingMode="vertical">公布の日から起算して一年を超えない範囲内において政令で定める日</Sentence></Column></ItemSentence></Item></Paragraph></Article></SupplProvision><SupplProvision AmendLawNum="令和七年一月八日法律第四号" Extract="true"><SupplProvisionLabel>附　則</SupplProvisionLabel><Article Num="1"><ArticleCaption>（施行期日）</ArticleCaption><ArticleTitle>第一条</ArticleTitle><Paragraph Num="1"><ParagraphNum /><ParagraphSentence><Sentence Function="main" Num="1" WritingMode="vertical">この法律は、公布の日から起算して二月を経過した日から施行する。</Sentence><Sentence Function="proviso" Num="2" WritingMode="vertical">ただし、次条の規定は、公布の日から施行する。</Sentence></ParagraphSentence></Paragraph></Article></SupplProvision><SupplProvision AmendLawNum="令和七年五月二三日法律第四三号" Extract="true"><SupplProvisionLabel>附　則</SupplProvisionLabel><Article Num="1"><ArticleCaption>（施行期日）</ArticleCaption><ArticleTitle>第一条</ArticleTitle><Paragraph Num="1"><ParagraphNum /><ParagraphSentence><Sentence Num="1" WritingMode="vertical">この法律は、重要電子計算機に対する不正な行為による被害の防止に関する法律（令和七年法律第四十二号）の施行の日から施行する。</Sentence></ParagraphSentence></Paragraph></Article></SupplProvision><SupplProvision AmendLawNum="令和八年七月一七日法律第六二号" Extract="true"><SupplProvisionLabel>附　則</SupplProvisionLabel><Article Num="1"><ArticleCaption>（施行期日）</ArticleCaption><ArticleTitle>第一条</ArticleTitle><Paragraph Num="1"><ParagraphNum /><ParagraphSentence><Sentence Function="main" Num="1" WritingMode="vertical">この法律は、防災庁設置法（令和八年法律第六十一号）の施行の日から施行する。</Sentence><Sentence Function="proviso" Num="2" WritingMode="vertical">ただし、次の各号に掲げる規定は、当該各号に定める日から施行する。</Sentence></ParagraphSentence><Item Num="1"><ItemTitle>一</ItemTitle><ItemSentence><Column Num="1"><Sentence Num="1" WritingMode="vertical">附則第八条の規定</Sentence></Column><Column Num="2"><Sentence Num="1" WritingMode="vertical">公布の日</Sentence></Column></ItemSentence></Item></Paragraph></Article><Article Num="2"><ArticleCaption>（処分等に関する経過措置）</ArticleCaption><ArticleTitle>第二条</ArticleTitle><Paragraph Num="1"><ParagraphNum /><ParagraphSentence><Sentence Num="1" WritingMode="vertical">この法律の施行前にこの法律による改正前のそれぞれの法律（これに基づく命令を含む。以下この条及び次条において「旧法令」という。）の規定により従前の国の機関がした認定等の処分又は通知その他の行為は、この法律の施行後は、この法律による改正後のそれぞれの法律（これに基づく命令を含む。以下この条及び次条において「新法令」という。）の相当規定により相当の国の機関がした認定等の処分又は通知その他の行為とみなす。</Sentence></ParagraphSentence></Paragraph><Paragraph Num="2"><ParagraphNum>２</ParagraphNum><ParagraphSentence><Sentence Num="1" WritingMode="vertical">この法律の施行の際現に旧法令の規定により従前の国の機関に対してされている申請、届出その他の行為は、この法律の施行後は、新法令の相当規定により相当の国の機関に対してされた申請、届出その他の行為とみなす。</Sentence></ParagraphSentence></Paragraph><Paragraph Num="3"><ParagraphNum>３</ParagraphNum><ParagraphSentence><Sentence Num="1" WritingMode="vertical">この法律の施行前に旧法令の規定により従前の国の機関に対して申請、届出その他の手続をしなければならない事項で、この法律の施行前に従前の国の機関に対してその手続がされていないものについては、この法律の施行後は、これを、新法令の相当規定により相当の国の機関に対してその手続がされていないものとみなして、新法令の規定を適用する。</Sentence></ParagraphSentence></Paragraph></Article><Article Num="3"><ArticleCaption>（命令の効力に関する経過措置）</ArticleCaption><ArticleTitle>第三条</ArticleTitle><Paragraph Num="1"><ParagraphNum /><ParagraphSentence><Sentence Num="1" WritingMode="vertical">旧法令の規定により発せられた内閣府設置法第七条第三項の内閣府令又は国家行政組織法第十二条第一項の省令は、この法律の施行後は、新法令の相当規定に基づいて発せられた相当の内閣府設置法第七条第三項の内閣府令、防災庁設置法第七条第三項の防災庁令又は国家行政組織法第十二条第一項の省令としての効力を有するものとする。</Sentence></ParagraphSentence></Paragraph></Article><Article Num="8"><ArticleCaption>（政令への委任）</ArticleCaption><ArticleTitle>第八条</ArticleTitle><Paragraph Num="1"><ParagraphNum /><ParagraphSentence><Sentence Num="1" WritingMode="vertical">附則第二条から前条までに定めるもののほか、この法律の施行に関し必要な経過措置（罰則に関する経過措置を含む。）は、政令で定める。</Sentence></ParagraphSentence></Paragraph></Article></SupplProvision></LawBody></Law>`,
  },
  {
    id: "viewer-authenticity-guide",
    labelJa: "解説サンプル: ビューア真正性・Blob 検証の仕組み (XML + XSLT)",
    labelEn: "Guide Sample: Viewer Authenticity & Blob Verification (XML + XSLT)",
    filename: "sorane-viewer-authenticity-guide.xml",
    xml: `<?xml version="1.0" encoding="UTF-8"?>
<ViewerAuthenticityGuide xmlns="https://sorane.dev/schema/viewer-authenticity/v1">
  <Header>
    <Title>soraneSites WASM ビューア真正性・Blob 受け渡し検証ガイド</Title>
    <Schema>sorane-viewer-manifest/1</Schema>
    <HashAlgorithm>SHA-384 (CNSA 2.0) / SHA-256 (SHA256SUMS 互換)</HashAlgorithm>
    <Scope>公文書ビューア（XML / ZIP / PDF 一体型）・独立 @sorane/pdf・soraneDocs 共通モデル</Scope>
    <Summary>soraneSites ページ上で WebAssembly ビューアを呼び出し、機密 Blob の解析や受け渡しを行う際、HTML の SRI からマニフェスト・JS・WASM バイナリ・入出力 Blob までを一貫して検証する 4 層モデルを解説します。</Summary>
  </Header>
  <Layers>
    <Layer>
      <Id>Layer 1</Id>
      <Name>ビルド時マニフェスト生成＆ハッシュピン留め</Name>
      <Mechanism>sorane build / validate 時に viewer-manifest.json (SHA-384/SHA-256) を生成し、strict_viewer は expected_manifest_sha384 / approved_sums_sha256 と全実ファイルを照合して不一致なら fail-closed。</Mechanism>
      <ProtectsAgainst>T1: サプライチェーン・依存アセット改ざん</ProtectsAgainst>
    </Layer>
    <Layer>
      <Id>Layer 2</Id>
      <Name>Verified Bootstrap Chain (実行時 SHA-384 検証)</Name>
      <Mechanism>HTML の link/script SRI を起点に、viewer-manifest.json・loader.mjs・sorane_xml.js・sorane_xml_bg.wasm を fetch(integrity, redirect:error) + SubtleCrypto SHA-384 で二重検証し、WebAssembly.compile 済みの Module のみを初期化（PDF 描画 Worker 含む全経路で強制）。</Mechanism>
      <ProtectsAgainst>T2: CDN・キャッシュ・配信経路での部分差し替え</ProtectsAgainst>
    </Layer>
    <Layer>
      <Id>Layer 3</Id>
      <Name>Pre-handoff Gate &amp; Blob ダイジェスト紐付け</Name>
      <Mechanism>ビューア整合性検証が完了するまで Blob の解析・受け渡しを遮断。受け渡し時は専有 MessageChannel と入力 Blob の SHA-384 を付与し、解析結果と同一入力・同一 WASM であることを照合。</Mechanism>
      <ProtectsAgainst>T4: 未検証ビューアへの漏洩・応答すり替え</ProtectsAgainst>
    </Layer>
    <Layer>
      <Id>Layer 4</Id>
      <Name>独立検証＆オフライン単体 HTML 導線</Name>
      <Mechanism>ホストページ自体の侵害 (T3) はホスト内 JS だけでは防げないため、外部 verify スクリプトによる配備照合と、ローカルで SHA-256 を確認できる単体オフライン viewer.html を併用。</Mechanism>
      <ProtectsAgainst>T3: ホストオリジン侵害に対する独立監査</ProtectsAgainst>
    </Layer>
  </Layers>
  <ExecutionModels>
    <Model>
      <Target>公文書ビューア（Strict-CSP XML/ZIP/PDF 一体型）＆独立 @sorane/pdf（同一オリジン）</Target>
      <Strategy>Same-Origin Verified Bootstrap（HTML SRI → マニフェスト → WASM compile）</Strategy>
      <Note>Strict-CSP は単一 sorane_xml_bg.wasm で XML/ZIP/PDF を一体処理し connect-src 'self' / 'none' で外部送信を遮断</Note>
    </Model>
    <Model>
      <Target>外部・分離ビューア（将来 sorane studio 共通モデル）</Target>
      <Strategy>Pull-and-Verify Opaque Sandbox（sandbox="allow-scripts" + MessageChannel）</Strategy>
      <Note>ホストが CORS 取得・検証後に null オリジン iframe で起動し最小権限のみ委譲</Note>
    </Model>
    <Model>
      <Target>soraneDocs（sorane-dev/docs・WebGPU / OPFS / IndexedDB 利用）</Target>
      <Strategy>Isolated Origin + Contracted Handoff（wasm-loader 検証 + MessageChannel + サーバ側再検証）</Strategy>
      <Note>AGPL 境界を守りつつ ibisoffice-host プロトコル互換で連携。自己申告ハッシュ単独には依存せず外形検証とサーバ検証を重ねる</Note>
    </Model>
  </ExecutionModels>
</ViewerAuthenticityGuide>`,
    xsl: `<?xml version="1.0" encoding="UTF-8"?>
<xsl:stylesheet version="1.0"
  xmlns:xsl="http://www.w3.org/1999/XSL/Transform"
  xmlns:va="https://sorane.dev/schema/viewer-authenticity/v1">
  <xsl:output method="html" encoding="UTF-8"/>
  <xsl:template match="/">
    <html lang="ja">
      <head>
        <style>
          body { font-family: sans-serif; color: #0f172a; padding: 20px; line-height: 1.6; }
          .sheet { max-width: 760px; margin: 0 auto; border: 2px solid #0f172a; padding: 20px; }
          h1 { font-size: 18px; margin: 0 0 10px; border-bottom: 1px solid #94a3b8; padding-bottom: 8px; }
          h2 { font-size: 14px; margin: 16px 0 8px; color: #1e293b; }
          .summary { background: #f0fdf4; border-left: 4px solid #15803d; padding: 10px 12px; margin: 0 0 14px; font-size: 13px; }
          .meta { display: grid; grid-template-columns: 1fr 1fr; gap: 6px 16px; margin-bottom: 14px; font-size: 12.5px; }
          table { width: 100%; border-collapse: collapse; margin-top: 8px; }
          th, td { border: 1px solid #334155; padding: 6px 8px; font-size: 12.5px; text-align: left; vertical-align: top; }
          th { background: #f1f5f9; }
        </style>
      </head>
      <body>
        <div class="sheet">
          <h1><xsl:value-of select="//va:Header/va:Title"/></h1>
          <div class="summary"><xsl:value-of select="//va:Header/va:Summary"/></div>
          <div class="meta">
            <div>スキーマ: <strong><xsl:value-of select="//va:Header/va:Schema"/></strong></div>
            <div>ハッシュ方式: <strong><xsl:value-of select="//va:Header/va:HashAlgorithm"/></strong></div>
            <div>対象範囲: <strong><xsl:value-of select="//va:Header/va:Scope"/></strong></div>
          </div>
          <h2>4 層防御モデル</h2>
          <table>
            <thead>
              <tr><th>層</th><th>名称</th><th>仕組み</th><th>対象脅威</th></tr>
            </thead>
            <tbody>
              <xsl:for-each select="//va:Layers/va:Layer">
                <tr>
                  <td><strong><xsl:value-of select="va:Id"/></strong></td>
                  <td><xsl:value-of select="va:Name"/></td>
                  <td><xsl:value-of select="va:Mechanism"/></td>
                  <td><xsl:value-of select="va:ProtectsAgainst"/></td>
                </tr>
              </xsl:for-each>
            </tbody>
          </table>
          <h2>ビューア種別ごとの実行モデル</h2>
          <table>
            <thead>
              <tr><th>対象ビューア</th><th>方式</th><th>補足</th></tr>
            </thead>
            <tbody>
              <xsl:for-each select="//va:ExecutionModels/va:Model">
                <tr>
                  <td><strong><xsl:value-of select="va:Target"/></strong></td>
                  <td><xsl:value-of select="va:Strategy"/></td>
                  <td><xsl:value-of select="va:Note"/></td>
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
      id: "sorane-viewer-authenticity-guide",
      label: "soraneSites ビューア真正性ガイド XML (xml_view v2)",
      title: "WASM ビューア真正性・Blob 検証ガイド",
      priority: 40,
      fence_languages: ["sorane-viewer-authenticity"],
      title_path: ["Header", "Title"],
      root: {
        namespace_prefix: "https://sorane.dev/schema/viewer-authenticity/",
        names: ["ViewerAuthenticityGuide"],
      },
      entries: [
        { kind: "field", path: ["Header", "Schema"], label: "マニフェストスキーマ", metadata: true },
        { kind: "field", path: ["Header", "HashAlgorithm"], label: "暗号学的ハッシュ", metadata: true },
        { kind: "field", path: ["Header", "Scope"], label: "適用対象", metadata: true },
        { kind: "field", path: ["Header", "Summary"], label: "概要" },
        {
          kind: "table",
          path: ["Layers", "Layer"],
          title: "4 層真正性防御モデル",
          columns: [
            { path: ["Id"], label: "層" },
            { path: ["Name"], label: "名称" },
            { path: ["Mechanism"], label: "検証メカニズム" },
            { path: ["ProtectsAgainst"], label: "対象脅威" },
          ],
        },
        {
          kind: "table",
          path: ["ExecutionModels", "Model"],
          title: "ビューア種別ごとの実行モデル",
          columns: [
            { path: ["Target"], label: "対象ビューア" },
            { path: ["Strategy"], label: "実行・検証方式" },
            { path: ["Note"], label: "運用・境界の要点" },
          ],
        },
      ],
    },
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

const VIEWER_SVG_NS = "http://www.w3.org/2000/svg";
const VIEWER_BLOCKED_HTML_TAGS = new Set([
  "script", "iframe", "object", "embed", "base", "meta", "link",
  "style", "svg", "math", "form", "input", "button", "textarea", "select", "template",
  "audio", "video", "source", "marquee", "xmp", "noscript", "plaintext",
  "frameset", "frame", "applet", "portal", "fencedframe",
]);
const VIEWER_BLOCKED_SVG_TAGS = new Set([
  "script", "foreignobject", "iframe", "object", "embed", "style",
  "animate", "animatetransform", "animatemotion", "animatecolor", "set",
  "tref", "mpath", "audio", "video",
  "handler", "discard", "feimage", "base", "meta", "link", "form", "template",
]);
const VIEWER_SVG_URL_PRESENTATION_ATTRS = new Set([
  "fill", "stroke", "filter", "clip-path", "mask",
  "marker", "marker-start", "marker-mid", "marker-end", "cursor",
]);

function isSafeViewerUrl(raw, allowExternal = true) {
  const str = String(raw ?? "");
  if (/[\x00-\x1f\x7f]/.test(str)) return false;
  const cleaned = str.trim();
  if (!cleaned || cleaned.startsWith("#")) return true;
  if (!allowExternal) return false;
  if (cleaned.startsWith("//") || cleaned.startsWith("/\\") || cleaned.startsWith("\\")) return false;
  if (cleaned.startsWith("/") || cleaned.startsWith("./") || cleaned.startsWith("../")) return true;
  try {
    const parsed = new URL(cleaned);
    return parsed.protocol === "https:" || parsed.protocol === "http:" || parsed.protocol === "mailto:";
  } catch {
    return false;
  }
}

function isSameOriginViewerUrl(url) {
  const origin = globalThis.location?.origin;
  if (!origin || origin === "null") return true;
  try {
    return new URL(url, document.baseURI).origin === origin;
  } catch {
    return false;
  }
}

function isSafeSvgPresentationValue(value) {
  const raw = String(value ?? "");
  if (raw.includes("\\")) return false;
  let text = raw;
  let prev = "";
  while (text !== prev) {
    prev = text;
    text = text.replace(/\/\*[\s\S]*?\*\//g, "");
  }
  if (/\/\*|\*\/|@import\b|expression\s*\(|image-set\s*\(|(?<![a-z0-9_-])src\s*\(/i.test(text)) {
    return false;
  }
  if (!/url\s*\(/i.test(text)) return true;
  const urls = [...text.matchAll(/url\s*\(([^)]*)(\)?)/gi)];
  if (urls.length === 0) return false;
  for (const m of urls) {
    if (!m[2]) return false;
    const target = (m[1] ?? "").trim().replace(/^['"]|['"]$/g, "");
    if (!/^#[A-Za-z0-9._:-]+$/.test(target)) return false;
  }
  return true;
}

/** Belt-and-suspenders DOM sanitizer for HTML fragments returned by `@sorane/xml`. */
const VIEWER_XML_NS = "http://www.w3.org/XML/1998/namespace";

function hasUnsafeSvgXmlConstruct(rawXml) {
  const text = String(rawXml ?? "");
  if (!text) return false;
  if (/^\s*\+(?:\/v[89+\/]|AD[wxyz])/i.test(text)) return true;
  if (/<!(?:DOCTYPE|ENTITY)\b/i.test(text)) return true;
  if (/<\?xml-stylesheet\b/i.test(text)) return true;
  if (/https?:\/\/www\.w3\.org\/200[13]\/XInclude/i.test(text)) return true;
  return false;
}

function toSafeFragment(rawHtml) {
  const parser = new DOMParser();
  const doc = parser.parseFromString(rawHtml, "text/html");
  const walk = (node) => {
    for (const child of [...node.children]) {
      const tag = (child.localName ?? child.tagName).toLowerCase();
      if (VIEWER_BLOCKED_HTML_TAGS.has(tag)) {
        child.remove();
      } else {
        walk(child);
      }
    }
    if (node.attributes) {
      for (const attr of [...node.attributes]) {
        const local = (attr.localName ?? attr.name).toLowerCase();
        const full = attr.name.toLowerCase();
        if (
          local.startsWith("on") ||
          full.startsWith("on") ||
          full === "xml:base" ||
          (attr.namespaceURI === VIEWER_XML_NS && local === "base") ||
          full === "xlink:actuate" ||
          full === "xlink:show" ||
          local === "srcdoc" ||
          local === "style" ||
          local === "srcset" ||
          local === "ping" ||
          local === "codebase" ||
          local === "data" ||
          local === "name" ||
          local === "id"
        ) {
          node.removeAttributeNode(attr);
        } else if (
          (local === "href" ||
            full === "xlink:href" ||
            local === "src" ||
            local === "action" ||
            local === "formaction" ||
            local === "poster" ||
            local === "background") &&
          !isSafeViewerUrl(attr.value, true)
        ) {
          node.removeAttributeNode(attr);
        }
      }
    }
  };
  walk(doc.body);
  const frag = document.createDocumentFragment();
  while (doc.body.firstChild) {
    frag.appendChild(doc.body.firstChild);
  }
  return frag;
}

/** Safely parse a summary SVG returned by `@sorane/xml`. */
function toSafeSvgElement(rawSvg) {
  if (hasUnsafeSvgXmlConstruct(rawSvg)) {
    return null;
  }
  const parser = new DOMParser();
  const doc = parser.parseFromString(rawSvg, "image/svg+xml");
  const svg = doc.documentElement;
  if (
    doc.doctype ||
    !svg ||
    svg.namespaceURI !== VIEWER_SVG_NS ||
    (svg.localName ?? svg.nodeName).toLowerCase() !== "svg" ||
    doc.querySelector("parsererror")
  ) {
    return null;
  }
  const walk = (node) => {
    const nodeTag = (node.localName ?? node.nodeName).toLowerCase();
    for (const child of [...node.children]) {
      const tag = (child.localName ?? child.nodeName).toLowerCase();
      if (child.namespaceURI !== VIEWER_SVG_NS || VIEWER_BLOCKED_SVG_TAGS.has(tag)) {
        child.remove();
      } else {
        walk(child);
      }
    }
    for (const attr of [...node.attributes]) {
      const local = (attr.localName ?? attr.name).toLowerCase();
      const full = attr.name.toLowerCase();
      if (
        local.startsWith("on") ||
        full.startsWith("on") ||
        full === "xml:base" ||
        (attr.namespaceURI === VIEWER_XML_NS && local === "base") ||
        full === "xlink:actuate" ||
        full === "xlink:show" ||
        local === "style" ||
        local === "srcdoc" ||
        local === "srcset" ||
        local === "name"
      ) {
        node.removeAttributeNode(attr);
      } else if (local === "href" || full === "xlink:href" || local === "src") {
        const allowExternal = nodeTag !== "use" && nodeTag !== "image";
        if (!isSafeViewerUrl(attr.value, allowExternal)) {
          node.removeAttributeNode(attr);
        }
      } else if (VIEWER_SVG_URL_PRESENTATION_ATTRS.has(local) && !isSafeSvgPresentationValue(attr.value)) {
        node.removeAttributeNode(attr);
      }
    }
  };
  walk(svg);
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

const SHA384_SRI_RE = /^sha384-[A-Za-z0-9+/]{64}$/;

function bytesToBase64Local(bytes) {
  let binary = "";
  const step = 0x8000;
  for (let i = 0; i < bytes.length; i += step) {
    binary += String.fromCharCode(...bytes.subarray(i, i + step));
  }
  return btoa(binary);
}

async function computeSha384SriBrowser(bytes) {
  const subtle = globalThis.crypto?.subtle;
  if (!subtle) {
    throw new Error("SubtleCrypto is required for viewer SHA-384 verification");
  }
  const digest = new Uint8Array(await subtle.digest("SHA-384", bytes));
  return `sha384-${bytesToBase64Local(digest)}`;
}

function formatShortSri(sri) {
  if (typeof sri === "string" && sri.startsWith("sha384-") && sri.length > 20) {
    const body = sri.slice("sha384-".length);
    return `sha384-${body.slice(0, 8)}…${body.slice(-6)}`;
  }
  return String(sri || "");
}

async function fetchVerifiedBytes(url, expectedSri, label) {
  if (typeof expectedSri !== "string" || !SHA384_SRI_RE.test(expectedSri)) {
    throw new Error(`Invalid expected SHA-384 SRI for ${label}`);
  }
  const res = await fetch(url, {
    integrity: expectedSri,
    credentials: "same-origin",
    redirect: "error",
  });
  if (!res.ok) {
    throw new Error(`Failed to fetch ${label} (HTTP ${res.status})`);
  }
  const bytes = new Uint8Array(await res.arrayBuffer());
  const actual = await computeSha384SriBrowser(bytes);
  if (actual !== expectedSri) {
    throw new Error(`SHA-384 mismatch for ${label} (expected ${expectedSri}, got ${actual})`);
  }
  return bytes;
}

async function mountViewer(root) {
  const lang = root.dataset.lang === "en" ? "en" : "ja";
  const t = STRINGS[lang];
  const loaderUrl = new URL(root.dataset.loaderUrl || "./assets/gov-xml-viewer/wasm/loader.mjs", document.baseURI).href;
  const viewsUrl = root.dataset.viewsUrl ? new URL(root.dataset.viewsUrl, document.baseURI).href : "";
  const docsUrl = root.dataset.docsUrl || "";
  const standaloneViewerUrl = root.dataset.standaloneViewerUrl || "";
  const manifestUrl = root.dataset.manifestUrl
    ? new URL(root.dataset.manifestUrl, document.baseURI).href
    : "";
  const manifestIntegrity = root.dataset.manifestIntegrity || "";
  const authenticityHelpUrl = root.dataset.authenticityHelpUrl || "";

  const dropzone = root.querySelector("[data-gxv-dropzone]");
  const fileInput = root.querySelector("[data-gxv-file-input]");
  const samplesHost = root.querySelector("[data-gxv-samples]");
  const drawersHost = root.querySelector("[data-gxv-drawers]");
  const statusEl = root.querySelector("[data-gxv-status]");
  const noticeEl = root.querySelector("[data-gxv-notice]");
  const workspaceEl = root.querySelector("[data-gxv-workspace]");
  const integrityBadgeEl = root.querySelector("[data-gxv-integrity-badge]");

  let apiPromise = null;
  let integrityPromise = null;
  let integrityLocked = false;
  const state = {
    bundledViews: [],
    userViews: [],
    sampleView: null,
    activeTab: "structured",
    cdrProfile: "gov_document",
    viewerIntegrity: null, // { verified, schema, manifestSha384, wasmSha384, wasmFile }
    current: null, // { name, bytes, isZip, sha256?, inputSha384?, viewerIntegrity?, xslBytes?, xslName?, doc, html, svg, markdown, jsonText, formDocs, matchInfo, sigVerifications, securityAudit, cdrReport?, cdrResult? }
    selectedFormIndex: 0,
  };

  function setStatus(message, isError = false) {
    statusEl.textContent = message;
    statusEl.classList.toggle("is-error", isError);
  }

  function updateIntegrityBadge(mode, detailText = "", titleText = "") {
    if (!integrityBadgeEl) return;
    integrityBadgeEl.classList.remove("is-verified", "is-error");
    if (mode === "verified") {
      integrityBadgeEl.classList.add("is-verified");
    } else if (mode === "error") {
      integrityBadgeEl.classList.add("is-error");
    }
    integrityBadgeEl.textContent = detailText;
    if (titleText) integrityBadgeEl.title = titleText;
  }

  function lockViewerOnIntegrityFailure(detail) {
    integrityLocked = true;
    dropzone?.classList.add("is-locked");
    if (fileInput) fileInput.disabled = true;
    for (const btn of root.querySelectorAll("[data-gxv-sample]")) {
      btn.disabled = true;
    }
    updateIntegrityBadge("error", t.integrityBadgeFailed, detail);
    showNotice(
      t.integrityFailedTitle,
      t.integrityFailedBody(detail),
      authenticityHelpUrl || undefined,
      authenticityHelpUrl ? t.integrityHelpLabel : undefined,
    );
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
    if (linkHref && linkLabel && isSafeViewerUrl(linkHref, true)) {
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

  async function verifyViewerIntegrity() {
    if (!manifestUrl || !manifestIntegrity) return null;
    if (!integrityPromise) {
      integrityPromise = (async () => {
        setStatus(t.verifyingIntegrity);
        if (!isSameOriginViewerUrl(manifestUrl)) {
          throw new Error("viewer-manifest.json must be same-origin");
        }
        const manifestBytes = await fetchVerifiedBytes(
          manifestUrl,
          manifestIntegrity,
          "viewer-manifest.json",
        );
        const manifest = JSON.parse(new TextDecoder("utf-8").decode(manifestBytes));
        if (!manifest || manifest.schema !== "sorane-viewer-manifest/1" || !manifest.files) {
          throw new Error("Invalid viewer-manifest.json schema");
        }
        const assetBaseUrl = new URL("./", manifestUrl);
        const files = manifest.files;
        const loaderEntry = files["wasm/loader.mjs"];
        if (!loaderEntry?.sha384) {
          throw new Error("viewer-manifest.json is missing wasm/loader.mjs integrity");
        }
        const jsRel = files["wasm/full/sorane_xml.js"]
          ? "wasm/full/sorane_xml.js"
          : "wasm/full/sorane_gov_xml.js";
        const wasmRel =
          manifest.wasm_file ||
          (files["wasm/full/sorane_xml_bg.wasm"]
            ? "wasm/full/sorane_xml_bg.wasm"
            : "wasm/full/sorane_gov_xml_bg.wasm");
        const jsEntry = files[jsRel];
        const wasmEntry = files[wasmRel];
        if (!jsEntry?.sha384 || !wasmEntry?.sha384) {
          throw new Error("viewer-manifest.json is missing @sorane/xml runtime integrity entries");
        }

        const expectedLoaderUrl = new URL("wasm/loader.mjs", assetBaseUrl).href;
        // Verify loader.mjs, glue JS, and WASM bytes via SRI + SubtleCrypto SHA-384 before execution.
        const [, , wasmBytes] = await Promise.all([
          fetchVerifiedBytes(expectedLoaderUrl, loaderEntry.sha384, "wasm/loader.mjs"),
          fetchVerifiedBytes(new URL(jsRel, assetBaseUrl).href, jsEntry.sha384, jsRel),
          fetchVerifiedBytes(new URL(wasmRel, assetBaseUrl).href, wasmEntry.sha384, wasmRel),
        ]);
        const wasmModule = await WebAssembly.compile(wasmBytes);
        const info = {
          verified: true,
          schema: manifest.schema,
          manifestSha384: manifestIntegrity,
          wasmSha384: wasmEntry.sha384,
          wasmFile: wasmRel,
          loaderUrl: expectedLoaderUrl,
          viewsSha384: files["views.json"]?.sha384 || "",
          wasmModule,
        };
        state.viewerIntegrity = info;
        updateIntegrityBadge(
          "verified",
          t.integrityBadgeVerified(formatShortSri(info.wasmSha384)),
          `${t.integrityWasmLabel}: ${info.wasmSha384}\n${t.integrityManifestLabel}: ${info.manifestSha384}`,
        );
        return info;
      })().catch((err) => {
        const msg = err instanceof Error ? err.message : String(err);
        lockViewerOnIntegrityFailure(msg);
        throw err;
      });
    }
    return integrityPromise;
  }

  async function ensureApi() {
    if (integrityLocked) {
      throw new Error(t.integrityBadgeFailed);
    }
    if (!apiPromise) {
      setStatus(t.loadingWasm);
      apiPromise = (async () => {
        const verified = await verifyViewerIntegrity();
        if (!isSameOriginViewerUrl(loaderUrl)) {
          throw new Error("Viewer loaderUrl must be same-origin");
        }
        if (verified && loaderUrl !== verified.loaderUrl) {
          throw new Error("Viewer loaderUrl does not match verified viewer-manifest.json asset base");
        }
        const mod = await import(loaderUrl);
        const initFn = mod.initXml ?? mod.initGovXml;
        if (typeof initFn !== "function") {
          throw new Error("Missing @sorane/xml Wasm initializer export");
        }
        if (verified?.wasmModule) {
          await initFn({
            variant: "full",
            wasmModule: verified.wasmModule,
            wasmIntegrity: verified.wasmSha384,
          });
        } else {
          await initFn({ variant: "full" });
        }
        setStatus(t.readyWasm);
        return mod;
      })().catch((err) => {
        apiPromise = null;
        setStatus(`${t.errorPrefix}${err instanceof Error ? err.message : String(err)}`, true);
        throw err;
      });
    }
    return apiPromise;
  }

  // Load site-bundled views.json (with SHA-384 verification when manifest is pinned).
  if (viewsUrl) {
    (async () => {
      try {
        if (!isSameOriginViewerUrl(viewsUrl)) {
          throw new Error("Viewer viewsUrl must be same-origin");
        }
        const verified = await verifyViewerIntegrity();
        let data;
        if (verified) {
          if (!verified.viewsSha384) {
            throw new Error("viewer-manifest.json is missing views.json integrity");
          }
          const bytes = await fetchVerifiedBytes(viewsUrl, verified.viewsSha384, "views.json");
          data = JSON.parse(new TextDecoder("utf-8").decode(bytes));
        } else {
          const res = await fetch(viewsUrl, { credentials: "same-origin", redirect: "error" });
          data = res.ok ? await res.json() : [];
        }
        if (Array.isArray(data)) {
          state.bundledViews = data.filter((v) => v && typeof v === "object");
          renderViewPills();
        }
      } catch {
        // Optional pre-bundled views fetch failure is non-fatal unless manifest verification locked the viewer.
      }
    })();
  } else if (manifestUrl && manifestIntegrity) {
    verifyViewerIntegrity().catch(() => {
      // Failure state is already surfaced via lockViewerOnIntegrityFailure.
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
          v?.xades_signer_certificate?.status === "mismatch" ||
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
      const allMatched =
        verifications.length === sigCount &&
        verifications.every(
          (v) =>
            v?.signature_value?.status === "match" &&
            Array.isArray(v?.references) &&
            v.references.length > 0 &&
            v.references.every((r) => r?.digest?.status === "match") &&
            (!v?.xades_signer_certificate || v.xades_signer_certificate.status === "match") &&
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

      let inputSha384 = null;
      try {
        inputSha384 = await computeSha384SriBrowser(bytes);
      } catch {
        inputSha384 = null;
      }

      state.current = {
        name,
        bytes,
        isZip: zip,
        sha256,
        inputSha384,
        viewerIntegrity: state.viewerIntegrity
          ? {
              schema: state.viewerIntegrity.schema,
              manifest_sha384: state.viewerIntegrity.manifestSha384,
              wasm_sha384: state.viewerIntegrity.wasmSha384,
              wasm_file: state.viewerIntegrity.wasmFile,
            }
          : null,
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
    if (cur.inputSha384) {
      const blobBadge = document.createElement("span");
      blobBadge.className = "gxv-audit-badge gxv-audit-clean";
      blobBadge.dataset.gxvBlobIntegrity = "true";
      blobBadge.textContent = `${t.integrityInputLabel}: ${formatShortSri(cur.inputSha384)}`;
      blobBadge.title = cur.viewerIntegrity
        ? `${t.integrityInputLabel}: ${cur.inputSha384}\n${t.integrityWasmLabel}: ${cur.viewerIntegrity.wasm_sha384}\n${t.integrityManifestLabel}: ${cur.viewerIntegrity.manifest_sha384}`
        : `${t.integrityInputLabel}: ${cur.inputSha384}`;
      meta.appendChild(blobBadge);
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
          const allowedProfiles = new Set(["gov_document", "strict", "ai_ingest"]);
          const requestedProfile = args.profile === undefined ? state.cdrProfile : args.profile;
          if (typeof requestedProfile !== "string" || !allowedProfiles.has(requestedProfile)) {
            return { ok: false, error: "Invalid CDR profile" };
          }
          try {
            const disarmed = await disarmCurrentDocument(requestedProfile);
            renderWorkspace();
            const response = {
              ok: true,
              filename: disarmed.filename,
              kind: disarmed.kind,
              mime_type: disarmed.mimeType,
              extension: disarmed.extension,
              report: disarmed.report ?? null,
            };
            if (
              args.include_output_base64 === true &&
              root.dataset.webmcpAllowExport === "true" &&
              typeof disarmed.output_base64 === "string"
            ) {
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
