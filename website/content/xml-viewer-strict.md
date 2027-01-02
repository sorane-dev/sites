---

type: article
title: 公文書 XML ビューア（Strict-CSP 分割版）
description: "'unsafe-inline' ゼロ・SHA-384 SRI 検証済みの Strict-CSP 分割版 viewer-strict を同一オリジン iframe 経由で実行します。"
profile: sorane-okf/0.1
view: gov-xml-viewer
embed_mode: strict-embed
---

このページは、`@sorane/xml` v1.0.0 の **Strict-CSP 分割版（`viewer-strict`）** を `embed_mode: strict-embed` で埋め込んだドッグフーディングページです。

- **ゼロ `'unsafe-inline'` CSP**: `/viewer-strict/index.html` には `default-src 'none'; script-src 'self' 'wasm-unsafe-eval'; worker-src 'self'; connect-src 'self'; frame-ancestors 'self'` が `_headers` 経由で付与され、外部 `.css` / `.mjs` は SHA-384 SRI で検証されます。
- **純 Rust ブラウザ非依存 PDF→SVG 描画＆ハイブリッド PDF/A-3**: Strict-CSP 下でもブラウザの PDF プラグインに依存せず、純 Rust でページを SVG 描画し、PDF 静的セキュリティ監査・PDF CDR 無害化・埋込 XML 切替・PAdES 検証を行えます。
- **署名付き静的 XSL / `xml_view` カタログ連携＆サーバーハンドオフ**: [`/api/xsl-catalog/manifest.json`](api/xsl-catalog/manifest.json) から様式定義を SHA-384 照合付きで自動補完し、`sorane.handoff.v1` JSON ハンドオフ出力・WebMCP 10 ツールにも対応します（文書本文は明示操作なしに外部送信しません）。
- **ワンクリック体験サンプル 8 本**: 気象庁 防災情報 XML（実データ）・法務局 登記所備付地図 XML（千代田区紀尾井町1番・実データ）・PLATEAU 3D 都市モデル（紀尾井町・実データ・3D 回転＆GLB/OBJ）・J-LandXML 1.2（紀尾井坂・3D 線形＆サーフェス）・基盤地図情報 DEM10B（富士山・3D 標高メッシュ）・ハイブリッド PDF/A-3 適格請求書（純 Rust SVG 描画＆埋込 JP PINT XML）・PII 仮名化＆行政事務標準文字 IVS テスト・デジタル庁設置法 改正前後 2 文書意味差分（実データ）をオフラインで即座に試せます。
- 関連: [標準組み込みビューア・単体オフライン版 (`xml-viewer.html`)](xml-viewer.html) / [ビューア真正性と Blob 検証の仕組み (`viewer-authenticity.html`)](viewer-authenticity.html) / [仕組み解説サンプル XML (`sorane-viewer-authenticity-guide.xml`)](static/samples/sorane-viewer-authenticity-guide.xml) / [公式 JSON Schema 一覧 (`schemas/index.json`)](schemas/index.json)
