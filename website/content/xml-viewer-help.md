---

type: article
title: 公文書 XML ビューア 使い方・サンプル案内
description: 公文書 XML ビューアの基本操作、XSLT 様式プレビュー・カスタム xml_view の使い方、および検証用サンプルデータの入手先を案内します。
profile: sorane-okf/0.1
---

[公文書 XML ビューア](xml-viewer.html)および [Strict-CSP 分割版ビューア](xml-viewer-strict.html)の基本的な使い方と、手元で試せるサンプルデータの入手先をまとめています。

組み込みビューアの実行ファイルサイズを軽量に保つため、埋め込みサンプルデータはビューア本体から分離しました。体験・検証には下記のサンプルファイルや単体オフラインビューアをご利用ください。

## 基本的な使い方

1. **ファイルの読み込み**: ビューアのドロップ領域へ XML / SVG / ZIP / XSL ファイルをドラッグ＆ドロップするか、「ファイルを選択」から開きます。すべての解析はブラウザ内の WebAssembly（`@sorane/xml`）のみで完結し、外部サーバーへ送信されません。
2. **XSLT 様式プレビュー**: XML ファイルに対応する `.xsl` / `.xslt` ファイルを同時にドロップ（または「様式プレビュー (XSLT)」タブから選択）すると、`sandbox=""` で隔離された iframe 内にサニタイズ済みの様式プレビューを表示します。
3. **独自フォーマット定義（`xml_view` v2 JSON）**: 「カスタム xml_view JSON」ドロワーへ定義 JSON を貼り付けるか `.json` ファイルをドロップすると、自治体・組織独自の XML も構造化表示できます。設定方法は [設定リファレンス](configuration.html) を参照してください。
4. **セキュリティ監査・無害化（CDR）・出力**: XXE / XInclude / XSLT 危険関数 / XSW の静的監査結果と XMLDSig / RFC 3161 タイムスタンプ検証結果を確認でき、「無害化 (CDR) 保存」でプロファイル別（`gov_document` / `strict` / `ai_ingest`）に無害化したファイルや SARIF レポートを保存できます。

## サンプルデータの入手先・体験方法

### 1. ワンクリック体験ができるビューア（サンプル内蔵）

- [単体オフラインビューア (`static/viewer.html`)](static/viewer.html) — 気象庁 防災情報 XML、法務局 登記所備付地図 XML、PLATEAU 3D 都市モデル、J-LandXML 1.2、基盤地図情報 DEM10B、ハイブリッド PDF/A-3 適格請求書などの体験サンプルを内蔵しています。
- [Strict-CSP 分割版ビューア (`xml-viewer-strict.html`)](xml-viewer-strict.html) — `'unsafe-inline'` ゼロ・SHA-384 SRI 検証済みの分割版で同じサンプルをオフライン体験できます。

### 2. 個別ダウンロードして試せるサンプル XML

- [ビューア真正性ガイド XML (`static/samples/sorane-viewer-authenticity-guide.xml`)](static/samples/sorane-viewer-authenticity-guide.xml) — ビューア本体へドロップして構造化表示・XSL 様式プレビューの動作を確認できます。

### 3. 公的オープンデータ・標準フォーマットの入手先

- **e-Gov 法令 XML**: [e-Gov 法令検索](https://laws.e-gov.go.jp/)（各法令ページの XML ダウンロード）
- **気象庁 防災情報 XML**: [気象庁 防災情報 XML フォーマット 情報提供ページ](https://www.data.jma.go.jp/developer/xml/index.html)
- **法務局 登記所備付地図 XML**: [G空間情報センター（法務省 登記所備付地図データ）](https://front.geospatial.jp/moj-chizu-xml-readme/)
- **PLATEAU 3D 都市モデル (CityGML)**: [G空間情報センター（国土交通省 Project PLATEAU）](https://www.geospatial.jp/ckan/organization/mlit-plateau)
- **EDINET 有価証券報告書 XBRL**: [金融庁 EDINET](https://disclosure2.edinet-fsa.go.jp/)

## サイト運営者向け設定（`help_url`）

`sorane.yaml` の `build.viewer.gov_xml.help_url` に相対パスまたは `https://` URL を指定すると、ビューア上部のバッジ横およびドロップ領域にヘルプページへのリンクが表示されます。

```yaml
build:
  viewer:
    gov_xml:
      enabled: true
      authenticity_help_url: viewer-authenticity.html
      help_url: xml-viewer-help.html
```

## 関連ページ

- [公文書 XML ビューア (`xml-viewer.html`)](xml-viewer.html)
- [Strict-CSP 分割版ビューア (`xml-viewer-strict.html`)](xml-viewer-strict.html)
- [WASM ビューアの真正性と Blob 検証の仕組み (`viewer-authenticity.html`)](viewer-authenticity.html)
- [公式 JSON Schema 一覧 (`schemas/index.json`)](schemas/index.json)
