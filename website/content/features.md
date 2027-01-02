---

type: article
title: 機能
profile: sorane-okf/0.1
excludeFromList: true
---

空音は **OKF（Open Knowledge Format）ネイティブ**の静的サイトジェネレータです。Markdown を書くだけで、人間向け HTML とエージェント・オープンデータポータル向けの機械可読出力を同じビルドから得られます。

## プリセット（軽量 vs フル OKF）

```yaml
preset: blog # 軽量 SSG（既定に近い）
preset: okf-site # sorane.dev 相当のフル出力
preset: gov # 行政向け + 厳格 validate & 厳格セキュリティ/CSP 既定
```

| 出力                                                                            | `blog` / 既定 | `okf-site` | `gov`                       |
| ------------------------------------------------------------------------------- | ------------- | ---------- | --------------------------- |
| HTML + `feed` / `sitemap` / `robots` / `_headers`                               | on            | on         | on（strict CSP）            |
| 各ページ `.md` / `catalog.jsonld` / `llms.txt` / `okf/bundle` / `okf/site.okfc` | off           | on         | on                          |
| 図表・ブログ archive/tag                                                        | off           | on         | on（Mermaid build モード）  |
| 厳格品質ゲート・セキュリティ検査                                                | 既定          | 既定       | 強化（`heading: error` 等） |

詳細は [設定（プリセット）](configuration.html#プリセット)。

## OKF と機械可読出力

`preset: okf-site`（または `build.outputs`）で有効になる主な成果物:

| 出力                                                       | 用途                                                            |
| ---------------------------------------------------------- | --------------------------------------------------------------- |
| HTML + `.md` 代替                                          | 人間の閲覧とエージェントのテキスト取得                          |
| `*.ai.md`（opt-in）                                        | `sorane-render --ai-markdown` による AI 向け最適化 Markdown     |
| `catalog.jsonld`                                           | サイト全体の構造化カタログ（schema.org）                        |
| `llms.txt`                                                 | LLM / エージェント向けサイト要約とリンク                        |
| `okf/bundle.tar.gz`                                        | OKF v0.3 準拠のコンテンツバンドル                               |
| `okf/site.okfc` / `okf/units/*.okfc` / `okf/registry.json` | OKFC（SQLite + FTS5）— エージェント向け単一・まとまり単位パック |
| `data/faq.json` / `data/faq.csv`（opt-in）                 | 公開 FAQ の構造化データ配布                                     |
| `okf/glossary.tar.gz`（opt-in）                            | 単一用語ページの OKF バンドル                                   |
| `sitemap.xml` / `robots.txt` / `feed.xml`                  | 検索エンジン・購読                                              |

OKF v0.3 ベースのプロファイル（`sorane-okf/0.1`〜`0.3`）で `article` / `index` に加え `dataset`・`reference`・`glossary`・`glossary-term`・`faq` と trust / lifecycle フィールドを検証・出力できます（[OKF プロファイル](okf-profile.html)）。さらに `build.topics` の [共有トピック](https://github.com/sorane-dev/sites/blob/main/docs/shared-topics.md) で記事・個別 FAQ 回答・参照文書・用語を固定 ID で横断リンクできます。

## オープンデータと利用ポリシー

- **DCAT-AP 3.0.1 / EU HVD / Turtle 1.1** — `site.open_data` で `catalog-dcat.jsonld` と `catalog-dcat.ttl`（`DatasetSeries` / `DataService` / `CatalogRecord` / HVD / 多言語 `@language` リテラル / `spdx:checksum`）を出力
- **表形式スキーマ** — Frictionless Data Package v2（`datapackage.json`）と W3C CSVW（`csvw/*-metadata.json`）を `static/` 内 CSV から自動補完生成（[Open Data Portal 連携](open-data-harvesting.html)）
- **Usage Policy IR（`site.usage_policy`）** — TDM・AI 学習・推論入力・検索・商用利用・学術研究例外・帰属表示を一箇所で宣言し、ODRL 2.2（`policy.odrl.jsonld`）、W3C TDMRep（`.well-known/tdmrep.json` + HTTP/HTML ヘッダ）、`Content-Signal`、可視フッターバッジ、C2PA / IPTC 画像メタデータへ一貫展開。`sorane policy` で事前点検可能

## エージェントと Git ワークフロー

- 管理画面なし — `content/` と `sorane.yaml` を Git で編集
- `sorane validate --json` — 構造化レポート（OKF エラー + 品質 warning + 任意の `--mark-lint`）
- `sorane export` / `sorane import` — DOCX / Pure Rust PDF（`sorane-typeset`・PDF/A-2b・PDF/UA-1）出力、および Movable Type / はてなダイアリー / WordPress WXR からの移行
- [`template/site/`](https://github.com/sorane-dev/sites/tree/main/template/site) に `AGENTS.md` と CI テンプレート付属

AI アシスタント向けの手順は [AI 向け解説](ai-onboarding.html)。

## 公的サイト・発見性（Findability）

組織サイトや政府系サイト向けに、検索・エージェント・構造化データをまとめて強化できます。

- **発行主体・運営案内** — `site.organization` / `contact` / `footer` → JSON-LD・フッター・`llms.txt`
- **パンくず・サイト内検索** — `BreadcrumbList`、`SearchAction`（`search.html?q=`）
- **記事メタ** — `identifier` / `subject` / `audience` / `coverage` / `updated`
- **多言語** — `site.i18n`、ロケール別 `content/`・アーカイブ、`hreflang` / `og:locale:alternate`
- **運用** — 全ページ緊急バナー（`site.emergency`）、記事の改訂履歴（`revisions`）、`_redirects` 出力
- **品質ゲート・セキュリティ** — 画像 alt・リンク文言・表ヘッダー・日付・見出し階層・日英混在の validate、`strict_html`・パス別厳格 CSP（`_headers`）

設定の詳細は [設定（YAML）](configuration.html)。

## 検索・WebMCP・オンデバイス要約

- **FTS5（標準）** — SQLite ベースのキーワード検索。モデル・サーバー不要で Service Worker によるオフライン検索にも対応
- **ヘッダー検索 & 専用ページ** — `sorane index` 後の全ページ検索ボックスと、`content/search.md`（`view: search`）による種別・生成元ファセット付き検索および `site.okfc` ダウンロード
- **WebMCP（実験的）** — `search_site` のタグ・言語・更新日フィルターとカナ表記ゆれ対応に加え、`read_page` / `find_passages`（`mark_chunks_dir` 対応）・`get_dataset` / `get_knowledge_pack` / `prepare_contact` を個別に有効化可能（[設定（WebMCP）](configuration.html#webmcp実験的)）
- **オンデバイス AI 要約（opt-in）** — `search.ai_answer` によりブラウザ内蔵 Web Prompt API（`LanguageModel`）で検索結果をローカル要約

`index` / `search` コマンドは `@sorane/search`（OKFC 経路は `better-sqlite3`）を別途インストールします（[CLI（オプショナルパッケージ）](cli.html#オプショナルパッケージ)）。

## 図表・`soraneMark`・公文書 XML

既定は off（`preset: okf-site` で on）。ソースは常に Markdown のコードフェンスに残り、HTML はプレゼンテーション層です。

- **Mermaid** — クライアント描画（既定、`mermaid` パッケージ）またはビルド時 SVG（`mmdc`）
- **`soraneMark` ネイティブフェンス** — `diagrams.native: true` と `sorane-render` により、プロンプト・パケット図・構造化プレビュー・セキュリティコールアウト等をビルド時描画し `assets/sorane-mark.css` を同梱（クライアント Mermaid 不要）
- **`sorane-xml` 73 言語フェンス** — `build.diagrams.gov_xml` で e-Gov・e-Tax・納税証明書／電子委任状・政治資金・電子車検証・e-Stat/SDMX・年金／ハローワーク・JP-CLINS・法務局地図・EDINET XBRL・PMDA・PLATEAU・CycloneDX/SPDX・JATS・DCAT・SAML 等の XML フェンスを静的 HTML/SVG へ変換

[図表](diagrams.html) を参照。

## プライバシー重視の組み込みビューと `soraneSend`

- **公文書 XML / ZIP ビューア（`view: gov-xml-viewer`）** — 同梱 `@sorane/xml` v0.14.0 WebAssembly でブラウザ内だけで動作する完全ローカルビューア。統合ワンショットパイプラインによる構造化表示、法務局地図・地理空間 SVG プレビュー、オフライン XXE / XSLT / XSW 静的セキュリティ監査、CDR 無害化（無害化ファイル・SARIF 保存）、PII 検出・仮名化、意味差分、WebMCP ツール連携、XMLDSig / XAdES・PAdES LTV + RFC 3161 タイムスタンプ検証、純 Rust XSLT 1.0 様式プレビュー、印刷用 HTML 出力に対応（[公文書 XML ビューア](xml-viewer.html)）
- **`soraneSend` 組織ディスカバリ・PQC E2EE 問い合わせ** — `site.send` で署名済み `/.well-known/sorane-send.json` と `/.well-known/webfinger` を検証・配信し、`site.contact.form.transport: "sorane-send"` でブラウザ完結型ポスト量子 E2EE（`X-Wing` + `ML-DSA-65`）問い合わせフォームと受領証ダウンロードを提供
- **オフライン PQC 受領証検証ビュー（`view: send-receipt-verifier`）** — 3 層 `sorane.delivery.receipt_bundle.v1` バンドルおよび単体 L1/L2/L3 W3C クレデンシャルを通信ゼロの厳格 CSP 下でオフライン検証し、原文 `doc_sha256` 照合・組織 DID クロスチェック・証明書出力を実行

## AI コンテンツ開示

`profile: sorane-okf/0.2` または `0.3` で、IPTC / schema.org 準拠の開示メタデータを扱えます。

- 記事 frontmatter → HTML バッジ + `digitalSourceType`（JSON-LD / 検索 / カタログ / Atom）
- 静的画像 — IPTC XMP 埋め込み（ExifTool）、C2PA 署名（`c2patool`、opt-in）
- `associatedMedia` でインライン画像・外部 hotlink と開示情報を JSON-LD に連携

[AI 開示](ai-disclosure.html)。

## デザインシステム・フォント・PWA

- **共有デザインシステム（`design_system`）** — `DesignSystems/<name>/tokens.yaml`（`soraneDocs` と共有）から CSS トークンと `--sm-*` 変数を自動反映
- **フォントサブセット** — ページ単位の WOFF2 サブセット埋め込み（`@sorane/font`、bunsen WASM）
- **PWA（`build.pwa`）** — インストール可能なマニフェストとスコープ限定 Service Worker を自動生成
- **アクセシビリティ・ブログ** — スキップリンク、セマンティック HTML、カスタム `404.md`、アーカイブ・タグ

## ホスティング・Workers 連携

- **Cloudflare Pages 運用メタ** — `dist/ops/cloudflare.json`・任意で Logpush → R2（監査用アクセスログ）
- **Pages Functions アダプタ（`@sorane/core/pages-adapter`）** — 静的 Pages 上で RFC 9110 `Accept` Content Negotiation と読み取り専用 Remote MCP（`POST /_mcp`）を有効化
- **ネイティブ問い合わせ & Workers パイプライン** — 同一オリジン `/_contact` 受付 Worker・Mikaki OIDC 管理受信箱、および Cloudflare Artifacts + R2 による実験的ビルド・承認公開パイプライン

[デプロイ](deployment.html)。

## 次のステップ

- [はじめに](getting-started.html) — インストールと最初のビルド
- [CLI リファレンス](cli.html) — コマンド一覧
- [設定（YAML）](configuration.html) — 詳細リファレンス
- [リリースと配布](releases.html) — npm パッケージとバージョン
