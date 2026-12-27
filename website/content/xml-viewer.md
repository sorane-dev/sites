---
type: article
title: 公文書 XML ビューア
description: e-Gov・e-Tax・法務局地図 XML・EDINET XBRL・JP PINT 等の公文書 XML / ZIP をブラウザ内だけで安全に閲覧できます。
profile: sorane-okf/0.1
view: gov-xml-viewer
---

`@sorane/xml` v0.16.0（旧 `@sorane/gov-xml` 統合版）の WebAssembly エンジンをブラウザ内だけで実行し、行政・公共・金融・地理空間・セキュリティ・学術出版系の XML / ZIP / PDF ファイルを外部送信せずに閲覧・静的セキュリティ監査・無害化（CDR）・変換・印刷できます。

> **単体オフライン版「公文書ビューア 0.16.0」（デジタル庁デザインシステム DADS v2・ワンクリック体験サンプル 4 本［政治資金収支報告書／法務局地図 SVG／PII 仮名化＆IVS／法令 2 文書意味差分］・公式 Draft 2020-12 JSON Schema 8 本・国内外新規 7 公文書フォーマット［EEGS 環境・エネルギー報告・国立国会図書館 DC-NDL・PMDA/ICH E2B(R3) ICSR・OECD 国際税務交換 CRS/CbCR/Pillar Two・EU eForms・UN/CEFACT CII・OASIS Akoma Ntoso］および 6 行政／統計フォーマット［納税証明書／電子委任状・政治資金収支報告書・電子車検証・e-Stat/SDMX・年金／ハローワーク通知・JP-CLINS］・文書全体の文泉明朝フォント統合＆IVS 解析・2 文書意味差分 UI・PII 仮名化エクスポート・オフライン LTV 証拠バンドル検証＆ゼロアップロード LTV リクエスト・ZIP 埋め込み PDF 署名検証＆添付プレビュー・検証レポート A4 印刷・無害化 CDR / SARIF・WebMCP 9 ツール・XXE/XSLT/XSW 静的セキュリティ監査・GPKI/LGPKI/法務省商業登記/JPKI 公式トラストアンカー・16 MiB XML 署名対応）**
> - [単体オフラインビューアを開く (`static/viewer.html`)](static/viewer.html)（ファイルを保存すれば完全オフラインのローカル HTML としても利用できます）
> - [Strict-CSP 分割版ビューアを開く (`xml-viewer-strict.html`)](xml-viewer-strict.html)（`'unsafe-inline'` ゼロ・SHA-384 SRI・静的 XSL カタログ連携の埋め込みデモ / [単独タブ `viewer-strict/`](viewer-strict/index.html)）

## 主な機能

- **完全ローカル処理**: ドロップまたは選択したファイルはブラウザ内の WebAssembly だけで解析され、ネットワーク送信は行われません（ページ専用 CSP で `connect-src 'self'`、単体オフライン版は `connect-src 'none'`、Strict-CSP 分割版 `viewer-strict` は `'unsafe-inline'` ゼロを維持）。
- **公文書・国際標準・地理空間・セキュリティ・出版 XML に対応**: e-Gov 公文書 ZIP/XML、e-Tax (`.xtx`)・納税証明書／電子委任状・控除証明書、OECD 国際税務交換（CRS/CbCR/GIR/DPI）、政治資金収支報告書、電子車検証、EEGS 環境・エネルギー報告、年金・ハローワーク社会保険通知、e-Stat / SDMX-ML、登記・法務局地図 XML（北上 SVG 筆界図描画）、マイナポータル CDA / JP Core FHIR / JP-CLINS、PMDA 電子添文・ICH E2B(R3) ICSR、JP PINT / Peppol UBL / UN/CEFACT CII / EU eForms、EDINET XBRL / iXBRL、e-Gov 法令 XML / OASIS Akoma Ntoso、国立国会図書館 DC-NDL、気象庁 XML（地震・震度・津波・火山・台風詳細）/ CAP、ISO 20022、CALS/EC、PLATEAU CityGML・基盤地図情報 GML・LandXML・ボーリング柱状図 XML・KML/GPX、CycloneDX/SPDX/JVN/SCAP・JATS/EPUB/TEI・IFCXML・DCAT RDF/XML・SAML/XACML・OOXML/ODF・RSS/Atom 等。
- **オフライン XXE / XSLT / XSW 静的セキュリティ監査・XMLDSig / RFC 3161 検証**: XXE・内部 DTD サブセット・危険な XSLT・XML 署名ラッピング（XSW）をブラウザ内で静的監査しつつ、XML 署名を含む文書ではダイジェスト値・署名値、XAdES `SigningCertificateV2` バインディング、埋め込み署名者証明書属性、および RFC 3161 タイムスタンプをオフライン検証して表示します（信頼アンカー未指定時は `signer_trust: not_evaluated` として明示）。
- **純 Rust XSLT 1.0 様式プレビュー**: `.xsl` を同時ドロップまたは追加選択すると、`sandbox=""` で隔離された iframe 内にサニタイズ済み様式プレビューを生成します。
- **印刷用 HTML / SVG / Markdown / JSON IR 出力**: 単体で印刷できる `@page` 付き HTML、サマリー／地図 SVG、Markdown、構造化 JSON IR をその場でコピー・ダウンロードできます。
- **独自 `xml_view` v2 JSON 対応**: 自治体・組織独自の XML フォーマット定義 JSON を貼り付けまたはドロップして即時適用できます。設定方法は [設定リファレンス](configuration.html) を参照してください。

## 公式 JSON Schema（Draft 2020-12）

`sorane-xml` v0.16.0 の入出力・マニフェスト契約スキーマを `/schemas/` から CORS 対応（`application/schema+json`）で配信しています（[一覧 `schemas/index.json`](schemas/index.json)）。

- [`gov-document.schema.json`](schemas/gov-document.schema.json) — `GovDocument` 構造化 IR（全 45 `DocKind`）
- [`verification-report.schema.json`](schemas/verification-report.schema.json) — XMLDSig / XAdES / PAdES / e-Gov ZIP 検証レポート
- [`ltv-evidence-bundle.schema.json`](schemas/ltv-evidence-bundle.schema.json) — ゼロアップロード LTV リクエスト＆オフライン証拠バンドル v1
- [`cdr-disarm-report.schema.json`](schemas/cdr-disarm-report.schema.json) — 無害化（CDR）レポート＆静的セキュリティ監査結果
- [`semantic-diff.schema.json`](schemas/semantic-diff.schema.json) — 2 文書セマンティック XML 差分レポート
- [`xsl-catalog-manifest.schema.json`](schemas/xsl-catalog-manifest.schema.json) — SHA-384 署名付き XSL / `xml_view` カタログマニフェスト
- [`font-bundle-manifest.schema.json`](schemas/font-bundle-manifest.schema.json) — 文泉明朝 WOFF2 チャンクバンドルマニフェスト
- [`xml-view.schema.json`](schemas/xml-view.schema.json) — 宣言的 `xml_view` v2 フォーマット定義

