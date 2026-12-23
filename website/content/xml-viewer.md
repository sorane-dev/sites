---
type: article
title: 公文書 XML ビューア
description: e-Gov・e-Tax・法務局地図 XML・EDINET XBRL・JP PINT 等の公文書 XML / ZIP をブラウザ内だけで安全に閲覧できます。
profile: sorane-okf/0.1
view: gov-xml-viewer
---

`@sorane/gov-xml` v0.7.0 の WebAssembly エンジンをブラウザ内だけで実行し、行政・公共・金融・地理空間系の XML / ZIP / GML / KML / GPX ファイルを外部送信せずに閲覧・変換・印刷できます。

> **単体オフライン版「公文書ビューア 0.7.0」（PDF 署名・e-Gov ZIP 署名・GPKI/LGPKI 公式トラストアンカー・PLATEAU / LandXML / 基盤地図情報 GML / PMDA 対応）**
> - [単体オフラインビューアを開く (`static/viewer.html`)](static/viewer.html)（ファイルを保存すれば完全オフラインのローカル HTML としても利用できます）

## 主な機能

- **完全ローカル処理**: ドロップまたは選択したファイルはブラウザ内の WebAssembly だけで解析され、ネットワーク送信は行われません（ページ専用 CSP で `connect-src 'self'`、単体オフライン版は `connect-src 'none'` を維持）。
- **日本の公文書・地理空間フォーマットに対応**: e-Gov 公文書 ZIP/XML、e-Tax (`.xtx`)・控除証明書、登記・法務局地図 XML（北上 SVG 筆界図描画）、マイナポータル CDA / JP Core FHIR、PMDA 医療用医薬品電子添文、JP PINT / Peppol UBL、EDINET XBRL / Inline XBRL、e-Gov 法令 XML、気象庁・L アラート / OASIS CAP XML、ISO 20022、ボーリング柱状図（KuniJiban）、LandXML / J-LandXML、国土地理院 基盤地図情報・DEM GML、PLATEAU CityGML、KML/GPX、CALS/EC 等。
- **オフライン XMLDSig 署名・RFC 3161 タイムスタンプ検証**: XML 署名を含む文書では、ダイジェスト値・署名値、XAdES `SigningCertificateV2` バインディング、埋め込み署名者証明書属性、および RFC 3161 タイムスタンプ（インプリント検証・生成時刻・TSA 証明書属性）をブラウザ内でオフライン検証して表示します（信頼アンカー未指定時は `signer_trust: not_evaluated` として明示）。
- **純 Rust XSLT 1.0 様式プレビュー**: `.xsl` を同時ドロップまたは追加選択すると、`sandbox=""` で隔離された iframe 内にサニタイズ済み様式プレビューを生成します。
- **印刷用 HTML / SVG / Markdown / JSON IR 出力**: 単体で印刷できる `@page` 付き HTML、サマリー／地図 SVG、Markdown、構造化 JSON IR をその場でコピー・ダウンロードできます。
- **独自 `xml_view` v2 JSON 対応**: 自治体・組織独自の XML フォーマット定義 JSON を貼り付けまたはドロップして即時適用できます。設定方法は [設定リファレンス](configuration.html) を参照してください。
