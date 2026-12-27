---
type: article
title: 公文書 XML ビューア（Strict-CSP 分割版）
description: "'unsafe-inline' ゼロ・SHA-384 SRI 検証済みの Strict-CSP 分割版 viewer-strict を同一オリジン iframe 経由で実行します。"
profile: sorane-okf/0.1
view: gov-xml-viewer
embed_mode: strict-embed
---

このページは、`@sorane/xml` v0.16.0 の **Strict-CSP 分割版（`viewer-strict`）** を `embed_mode: strict-embed` で埋め込んだドッグフーディングページです。

- **ゼロ `'unsafe-inline'` CSP**: `/viewer-strict/index.html` には `default-src 'none'; script-src 'self' 'wasm-unsafe-eval'; worker-src 'self'; connect-src 'self'; frame-ancestors 'self'` が `_headers` 経由で付与され、外部 `.css` / `.mjs` は SHA-384 SRI で検証されます。
- **署名付き静的 XSL / `xml_view` カタログ連携**: [`/api/xsl-catalog/manifest.json`](api/xsl-catalog/manifest.json) から様式定義を SHA-384 照合付きで自動補完します（文書本文は外部送信しません）。
- **ワンクリック体験サンプル 5 本**: 気象庁 防災情報 XML（実データ）・法務局 登記所備付地図 XML（千代田区紀尾井町1番・実データ）・PLATEAU 3D 都市モデル（紀尾井町・実データ・インタラクティブ 3D 回転＆GeoJSON/GLB/OBJ 書き出し）・PII 仮名化＆行政事務標準文字 IVS テスト・デジタル庁設置法 改正前後 2 文書意味差分（実データ）をオフラインで即座に試せます。
- 関連: [標準組み込みビューア・単体オフライン版 (`xml-viewer.html`)](xml-viewer.html) / [公式 JSON Schema 一覧 (`schemas/index.json`)](schemas/index.json)
