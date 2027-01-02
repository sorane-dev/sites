// SPDX-License-Identifier: MIT

export interface XslAuditSummary {
  readonly stripped_elements?: number;
  readonly stripped_attributes?: number;
  readonly quirks_mode?: boolean;
}

export interface ViewMatchSummary {
  readonly status?: string;
  readonly id?: string;
  readonly ids?: readonly string[];
}

export interface ViewerStrings {
  readonly pasteSummary: string;
  readonly pastePlaceholder: string;
  readonly pasteRun: string;
  readonly viewsSummary: string;
  readonly viewsHint: string;
  readonly viewsPlaceholder: string;
  readonly viewsApply: string;
  readonly viewsClear: string;
  readonly viewsBundled: string;
  readonly viewsUser: string;
  readonly formatsSummary: string;
  readonly formatsLoading: string;
  readonly colPriority: string;
  readonly colId: string;
  readonly colKind: string;
  readonly colLabel: string;
  readonly loadingWasm: string;
  readonly readyWasm: string;
  readonly parsing: string;
  readonly loadedSummary: (name: string, kind: string, sigSummary: string) => string;
  readonly sigNone: string;
  readonly sigPresent: (n: number) => string;
  readonly sigVerified: (n: number, tsCount: number) => string;
  readonly sigMismatch: (n: number) => string;
  readonly sigReportTitle: string;
  readonly sigReportNote: string;
  readonly auditClean: string;
  readonly auditFindings: (n: number) => string;
  readonly auditBlocked: string;
  readonly auditReportTitle: string;
  readonly auditReportNote: string;
  readonly auditEncoding: (enc: string) => string;
  readonly cdrClean: string;
  readonly cdrActions: (stripped: number, rewritten: number, invalidated: boolean) => string;
  readonly cdrReportTitle: string;
  readonly cdrProfileLabel: string;
  readonly cdrSignatureInvalidated: string;
  readonly btnDisarm: string;
  readonly btnSarif: string;
  readonly disarmSaved: (filename: string, stripped: number, rewritten: number) => string;
  readonly tabStructured: string;
  readonly tabForm: string;
  readonly tabSvg: string;
  readonly tabMarkdown: string;
  readonly tabJson: string;
  readonly tabSource: string;
  readonly btnPrint: string;
  readonly btnPrintableHtml: string;
  readonly btnCopy: string;
  readonly btnCopied: string;
  readonly btnDownload: string;
  readonly btnClear: string;
  readonly btnDownloadFormHtml: string;
  readonly xslAttachPrompt: string;
  readonly xslPickBtn: string;
  readonly xslAudit: (s: XslAuditSummary) => string;
  readonly officeTitle: (name: string) => string;
  readonly officeBody: string;
  readonly officeOpen: string;
  readonly pdfTitle: (name: string) => string;
  readonly pdfBody: string;
  readonly pdfOpen: string;
  readonly viewValidated: (count: number, ids: readonly string[]) => string;
  readonly viewMatched: (m: ViewMatchSummary) => string;
  readonly zipSourceNote: (n: number) => string;
  readonly sourceTruncated: string;
  readonly emptyPaste: string;
  readonly emptyView: string;
  readonly errorPrefix: string;
  readonly verifyingIntegrity: string;
  readonly integrityBadgePending: string;
  readonly integrityBadgeVerified: (fp: string) => string;
  readonly integrityBadgeFailed: string;
  readonly integrityHelpLabel: string;
  readonly integrityFailedTitle: string;
  readonly integrityFailedBody: (detail: string) => string;
  readonly integrityWasmLabel: string;
  readonly integrityManifestLabel: string;
  readonly integrityInputLabel: string;
}

export const STRINGS: Readonly<Record<"ja" | "en", ViewerStrings>> = {
  ja: {
    pasteSummary: "XML テキストを直接貼り付け",
    pastePlaceholder: '<?xml version="1.0" encoding="UTF-8"?>...',
    pasteRun: "貼り付けた XML を表示",
    viewsSummary: "カスタム xml_view JSON（独自フォーマット定義）",
    viewsHint:
      "xml_view v1/v2 形式の JSON を追加すると、自治体独自の通知 XML 等も構造化表示できます。",
    viewsPlaceholder: '{"version": 2, "id": "custom-notice", ...}',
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
    sigReportNote:
      "暗号学的ダイジェスト・署名値・タイムスタンプインプリントの整合性のみ検証しています（信頼アンカー未指定のため signer_trust: not_evaluated）。",
    auditClean: "セキュリティ監査: 問題なし",
    auditFindings: (n) => `セキュリティ監査: ${n}件のリスクを検出`,
    auditBlocked: "厳格パーサによりブロック",
    auditReportTitle: "オフライン XML 静的セキュリティ監査（XXE / XInclude / XSLT / ZIP / XSW）",
    auditReportNote:
      "ファイル内の DOCTYPE/外部エンティティ・XInclude・XSLT 危険関数・エンコーディング・ZIP 異常・XML 署名ラッピング（XSW）をローカルで静的検査しました。",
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
    xslAttachPrompt:
      "この XML に対応する XSL スタイルシート（.xsl）を選択すると、純 Rust XSLT 1.0 エンジンで様式プレビューを生成できます。",
    xslPickBtn: "XSL ファイルを選択",
    xslAudit: (s) =>
      `サニタイズ済み iframe (sandbox="") / 除外要素: ${s.stripped_elements ?? 0} / 除外属性: ${s.stripped_attributes ?? 0}${s.quirks_mode ? " / Quirks Mode 保持" : ""}`,
    officeTitle: (name) => `${name} は Office / 文書形式のファイルです。`,
    officeBody:
      "公文書 XML ビューアは XML / e-Gov ZIP 専用です。DOCX・XLSX・PPTX・一太郎 (JTD)・Visio (VSDX) 等の閲覧・編集は soraneDocs をご利用ください。",
    officeOpen: "soraneDocs で開く",
    pdfTitle: (name) => `${name} は PDF ファイルです。`,
    pdfBody:
      "PDF（PAdES 署名・RFC 3161 タイムスタンプ・公的トラストアンカー検証）および ZIP 内 PDF の署名検証には、単体オフライン版「公文書ビューア」をご利用ください。",
    pdfOpen: "単体オフラインビューアを開く",
    viewValidated: (count, ids) => `カスタムビュー ${count}件を登録しました: ${ids.join(", ")}`,
    viewMatched: (m) => {
      if (m.status === "unique") return `一致したカスタムビュー: ${m.id}`;
      if (m.status === "multiple") return `複数のカスタムビューが一致: ${(m.ids || []).join(", ")}`;
      return "";
    },
    zipSourceNote: (n) =>
      `ZIP パッケージ（${n} エントリ）。各ファイルは構造化ビューおよび様式プレビューで確認できます。`,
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
    pasteSummary: "Paste XML text directly",
    pastePlaceholder: '<?xml version="1.0" encoding="UTF-8"?>...',
    pasteRun: "Inspect pasted XML",
    viewsSummary: "Custom xml_view JSON definitions",
    viewsHint:
      "Add declarative xml_view v1/v2 JSON definitions to format custom municipal or domain XML.",
    viewsPlaceholder: '{"version": 2, "id": "custom-notice", ...}',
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
    sigReportNote:
      "Verifies cryptographic digest, signature value, and RFC 3161 timestamp imprint integrity locally without evaluating CA trust chains (signer_trust: not_evaluated).",
    auditClean: "Security audit: clean",
    auditFindings: (n) => `Security audit: ${n} finding(s)`,
    auditBlocked: "Blocked by strict parser",
    auditReportTitle: "Offline XML static security audit (XXE / XInclude / XSLT / ZIP / XSW)",
    auditReportNote:
      "Statically scans the input locally for DOCTYPE/external entities, XInclude, dangerous XSLT calls, encoding tricks, ZIP anomalies, and XML Signature Wrapping (XSW).",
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
    xslAttachPrompt:
      "Choose a matching .xsl stylesheet to render an isolated XSLT 1.0 form preview locally.",
    xslPickBtn: "Choose XSL file",
    xslAudit: (s) =>
      `Sanitized iframe (sandbox="") · stripped elements: ${s.stripped_elements ?? 0} · stripped attrs: ${s.stripped_attributes ?? 0}${s.quirks_mode ? " · Quirks Mode preserved" : ""}`,
    officeTitle: (name) => `${name} is an Office / desktop document format.`,
    officeBody:
      "This viewer handles official XML and e-Gov ZIP packages locally. To view or edit DOCX, XLSX, PPTX, JTD, or VSDX files, open them in soraneDocs.",
    officeOpen: "Open soraneDocs",
    pdfTitle: (name) => `${name} is a PDF file.`,
    pdfBody:
      "For PDF (PAdES signature, RFC 3161 timestamp, and official trust-anchor verification) and ZIP-embedded PDF verification, open the standalone offline viewer.",
    pdfOpen: "Open standalone offline viewer",
    viewValidated: (count, ids) => `Registered ${count} custom view(s): ${ids.join(", ")}`,
    viewMatched: (m) => {
      if (m.status === "unique") return `Matched custom view: ${m.id}`;
      if (m.status === "multiple")
        return `Multiple custom views matched: ${(m.ids || []).join(", ")}`;
      return "";
    },
    zipSourceNote: (n) =>
      `ZIP package (${n} entries). Inspect contents in Structured and Form (XSLT) tabs.`,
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
