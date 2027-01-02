---
type: article
title: リリースと配布
profile: sorane-okf/0.1
excludeFromList: true
---

## 最新安定版 v1.1.1

| 手段 | 状態 | 用途 |
|------|------|------|
| `npx @sorane/cli` | **利用可能**（安定版 `1.1.1`） | サイトビルド・検証（検索は `@sorane/search`、XML ビューア Wasm は optional peer な `@sorane/xml-viewer-assets`） |
| git clone + `npm ci` | **利用可能** | 空音本体の開発 |
| GitHub Release タグ | **v1.1.1** | バージョン固定・SLSA 成果物 |
| Homebrew | **利用可能** | `sorane-dev/sites` formula |
| Docker / GHCR | **利用可能** | `ghcr.io/sorane-dev/sites`（amd64 / arm64） |
| Bunsen フォント資産 | **利用可能** | [bunsen-fonts-v1](https://github.com/sorane-dev/sites/releases/tag/bunsen-fonts-v1) |

npm パッケージ: `@sorane/cli`, `@sorane/core`, `@sorane/okf`, `@sorane/search`, `@sorane/font`, `@sorane/xml-viewer-assets`（optional peer）

### v1.1.1 の主な変更

- **下流 `npm ci` 互換修正（`@sorane/xml-viewer-assets` の optional `peerDependencies` 化）** — `@sorane/core` が `@sorane/xml-viewer-assets` を `optionalDependencies` ではなく `peerDependencies`（`peerDependenciesMeta.optional: true`）として宣言するように変更し、XML ビューア Wasm を導入しない下流サイトでも厳格な `npm ci` ロックファイル検証が通るように修正。

### v1.1.0 の主な変更

- **WebPub 3 カラムリーダー・16:9 Strict-CSP スライドビューア・CMS 出版物バンドル管理** — `build.publications` による書籍／仕様書 3 カラムリーダーと章別全文検索・WebMCP 連携、ゼロ `'unsafe-inline'` スライドビューア、`.well-known/sorane-portal.json` 署名配信、および `admin-worker` の出版物バンドル＆並列比較プレビューを追加。
- **ビューア真正性検証（`sorane verify-viewer`）・`@sorane/xml` v1.4.1・サンプル分離とヘルプページ新設** — SHA-384 / Ed25519 / ML-DSA 署名検証と fail-closed `wasm/manifest.json` 転送を実装。組み込みビューアから 4,258 行のインラインサンプルを廃止して [`xml-viewer-help.html`](xml-viewer-help.html) と `build.viewer.gov_xml.help_url` 設定を新設し、`gov-xml-viewer.mjs` を TypeScript モジュール分割（810 KB → 86 KB）。
- **`@sorane/xml-viewer-assets` 分離・`@sorane/core` ドメイン整理・Workers 境界と Biome 導入** — 8.0 MiB の XML Wasm ランタイムを optional パッケージへ分離して `@sorane/core` 資産を 92% 削減、`packages/core/src/` をドメイン別ディレクトリへ整理、Workers 間の相対直参照をワークスペース正式 export 経由へ統一し、Biome によるフォーマット・lint チェックを CI に追加。
- **SORANE-SEC-GL 多層セキュリティ強化 & CI ゲート拡充** — Wave 0–4.4 セキュリティ強化、OOXML / ブラウザ DOMParser サニタイザ強化、Security CI Triad（Gitleaks / zizmor / OSV / CodeQL）、`scripts/` 型チェック・ブラウザ資産 CBOM スキャン・カバレッジ閾値引き上げを統合。

### v1.0.0 の主な変更

- **正式 1.0.0 安定版リリース（SemVer 安定性ポリシー確定）** — 公開 5 パッケージの ESM `.js` + `.d.ts` 配布（Node.js `>=22.18.0` / Node 24 LTS ベースライン）、公式 Draft 2020-12 JSON Schema、`v1.0.0-rc.1`・`rc.2` の多層セキュリティ強化、および `sorane-dev/mark` `v1.0.0`・`sorane-dev/typeset` `v1.0.0`・`sorane-dev/xml` `v1.1.0` 連携を統合して安定版として公開。
- **`@sorane/xml` v1.1.0 同期・公文書 XML 122 言語拡張・PDF ビューア改善** — 日本の公文書 XML フォーマット（Group A / B）の追加により組み込み XML フェンスを 122 言語へ拡張し、Adobe-Japan1 PDF テキスト抽出・ZIP 添付 PDF SVG 描画・ビューアツールバーとページネーションの修正を反映。
- **ビルドエンジン整理・依存最新化** — `packages/core/src/build.ts` からセキュリティヘッダ・パスポリシー生成（`build-security-headers.ts`）と合成リストページ出力を整理し、npm / GitHub Actions / `actionlint` / `c2patool` 依存を最新化。

### v1.0.0-rc.2（プレリリース）の主な変更

- **本番リリース前の包括的セキュリティ監査と多層防御の強化** — YAML エイリアス爆弾・循環参照・プロトタイプ汚染対策、`ip-guard.ts` による統一 SSRF 検証（IPv6 遷移レンジ・非正規 IPv4・末尾ドット・メタデータホスト遮断）、全ファイル探索・静的資産コピー・出力先パスでの symlink 脱出防止、`soraneSend` の実 EC P-256 COSE_Sign1 署名検証、OOXML ZIP/LFH/CD 整合・XML エンティティ復号・展開サイズ上限検査、Workers CSRF/同一オリジン/ストリーミング上限強化、CI SBOM 生成の `npm sbom` 化・`.dockerignore` 強化および回帰テスト一式を追加。
- **パッケージ横断の重複実装解消と Web Standards 共通基盤の整理** — `pages-adapter` と `public-worker` の Remote MCP / Content Negotiation / HTML エスケープ / MIME 判定をゼロ `node:*` 共通モジュールへ統合し、Markdown 走査（`walkMarkdown`）・チャンク分割・SQLite ローダー・TAR 生成・フェンス対応行スキャン・rehype 後処理の重複を解消。Node 22 / npm 12 環境でのカバレッジ・tarball 検証互換も修正。

### v1.0.0-rc.1（プレリリース）の主な変更

- **公開 5 パッケージの ESM `.js` + `.d.ts` ビルド配布 & 既定テーマ／検索資産同梱** — `@sorane/cli` / `@sorane/core` / `@sorane/okf` / `@sorane/search` / `@sorane/font` をビルド済み ESM + 型定義として配布し、`tsx` なしの素の Node.js（Node 24 LTS / `>=22.18.0`）から直接 `import`・実行できるよう改善。モノレポ外インストール時の `main.css`・`print.css`・AI 開示アイコン・Mermaid ローダー・検索スクリプト欠落バグを解消。
- **公式 JSON Schema（`sorane.yaml` / `validate --json`）・CLI UX（`--version` / `--help` / `sorane init`）・v1 安定性ポリシー** — Draft 2020-12 スキーマ 2 本（`@sorane/core/schemas/*`）と未知キー・不正 `preset` 検査、スターター生成コマンド `sorane init`、`docs/v1-stability-policy.md`・`SECURITY.md`・`CONTRIBUTING.md`・全パッケージ README・v1 契約テストを追加。
- **`@sorane/xml` v1.0.0 追随（実データサンプル 8 本・統一 3D ビューア・純 Rust PDF→SVG / 監査 / CDR・WebMCP 10 ツール）** — PLATEAU 紀尾井町・J-LandXML 紀尾井坂・基盤地図情報 DEM10B 富士山の 3D 表示とハイブリッド PDF/A-3（JP PINT 埋込）を含む実データサンプルおよび Strict-CSP ビューアを同期し、CI 外部ピンを `sorane-dev/mark` v0.16.0 / `sorane-dev/xml` v1.0.0 / `sorane-dev/typeset` v0.4.0 へ更新。

### v0.16.0 の主な変更

- **`sorane-dev/xml` v0.16.0・組み込み XML フェンス 93 言語・公式 JSON Schema 配信対応** — 固定先を `v0.16.0`（`e8f7c23`）へ、`sorane-typeset` を `v0.3.2`（`b605283`）へ更新し、国内外公文書 7 形式の 20 言語を追加（計 93 言語）。同梱 `@sorane/xml` Wasm および [`viewer.html`](static/viewer.html)（ワンクリック体験サンプル 4 本搭載）を `v0.16.0` へ更新し、`emit_schemas: true` による Draft 2020-12 公式 JSON Schema 8 本の [`/schemas/`](schemas/index.json) 配信（CORS 付き）を追加。
- **Strict-CSP 分割ビューア（`viewer-strict`）・`embed_mode: strict-embed`・署名付き XSL カタログ・JIS 階層文泉明朝チャンク分割** — `'unsafe-inline'` ゼロの `strict_viewer`、`xsl_catalog`、`font_bundle`、および [`xml-viewer-strict.html`](xml-viewer-strict.html)（`embed_mode: strict-embed`）の自動結線・`_headers` 生成・Playwright E2E を統合。`scripts/build-font-bundle.ts` で JIS X 0208 階層分割（`--strategy jis-tiered`）を既定化。
- **オプトイン失効・ハッシュ限定 TSA プロキシ v2 & WAF デプロイ検証トークン** — `@sorane/public-worker` に環境変数オプトインの `/api/revocation`・`/api/tsa` プロキシを統合し、Pages デプロイ検証に `SORANE_DEPLOY_VERIFY_TOKEN`（`X-Sorane-Deploy-Verify`）と非機密診断ログを追加。

### v0.15.0 の主な変更

- **`sorane-dev/xml` v0.14.0 追随・組み込み XML フェンス 73 言語対応** — 固定先を `v0.14.0`（`a4f477e`）へ更新し、納税証明書／電子委任状・政治資金収支報告書・電子車検証・e-Stat / SDMX・年金／ハローワーク社会保険通知・厚労省 JP-CLINS の 12 フェンス言語を追加（計 73 言語）。
- **公文書ビューア v0.14.0 更新・`font-src data:` CSP 整合** — 同梱 `@sorane/xml` Wasm および単体オフライン [`viewer.html`](static/viewer.html) を公式 `v0.14.0` ビルド（文書全体の文泉明朝フォント統合＆IVS カバレッジ、2 文書意味差分 UI、PII 検出・仮名化エクスポート UI、オフライン LTV 証拠バンドル検証＆ゼロアップロード LTV リクエスト、WebMCP 9 ツール対応）へ更新し、単体ビューア用 `_headers` CSP に `font-src data:` を追加。

### v0.14.0 の主な変更

- **統合版 `sorane-dev/xml` v0.13.0（`sorane-xml` / `@sorane/xml`）対応** — `sorane-gov-xml` の統合に伴い CLI（`SORANE_XML_BIN` / `sorane-xml`、旧 `sorane-gov-xml` 互換維持）および組み込みビューア Wasm（`@sorane/xml` `full/sorane_xml.{js,_bg.wasm}`・`initXml`、旧レイアウト互換維持）を `v0.13.0`（`9b53a9b`）へ移行。
- **公文書ビューア v0.13.0（ZIP 埋め込み PDF 署名検証・添付プレビュー・検証レポート印刷）更新** — 同梱 `@sorane/xml` Wasm および単体オフライン [`viewer.html`](static/viewer.html) を公式 `v0.13.0` ビルド（ZIP 内 PDF 署名検証＆添付プレビュー、PDF 署名メタデータ `/Name`/`/Reason`/`/Location`/`/M`/`/DocMDP` 表示、A4 検証レポート印刷、XSLT 1.0 拡張・日本語採番）へ更新。

### v0.13.1 の主な変更

- **組み込み XML ビューアの 16 MiB XMLDSig 検証・XAdES / PAdES-LTV 表示（PR #84）** — [公文書 XML ビューア](xml-viewer.html) で 16 MiB XML 署名検証および XAdES / PAdES-LTV プロファイル表示に対応。
- **独立リポジトリ `sorane-dev/xml` v0.12.1 への移行・追随** — `sorane-gov-xml` の統合元を `sorane-dev/xml`（`v0.12.1` / `d2b86a0`）へ切り替え、同梱 Wasm および単体オフライン [`viewer.html`](static/viewer.html) を公式 `v0.12.1` ビルド（実世界 PDF / CMS 署名検証強化・公式 e-Gov ZIP 判定整合・iframe ドロップ保護）へ更新。

### v0.13.0 の主な変更

- **`soraneMark` v0.14.0 / `sorane-xml` v0.12.0 / `sorane-gov-xml` v0.12.0 統合** — CI 固定先を `v0.14.0`（`5113f04`）へ更新し、XML 署名入力上限 16 MiB / C14N 32 MiB、XAdES（B/T/C/XL/A）・PAdES（B/T/LT/LTA）LTV 検出と埋め込み CRL/OCSP/証明書によるオフライン検証、および GML 混在リング解決・FGD/LandXML/CityGML パリティ強化を取り込み。
- **公文書ビューア v0.12.0（LTV・フォルダドロップ・A4 自動フィット印刷）更新** — 同梱 `@sorane/gov-xml` Wasm および単体オフライン [`viewer.html`](static/viewer.html) を、複数ファイル／フォルダ選択・再帰ドロップ、A4 自動フィット印刷レイアウト、XAdES/PAdES LTV 署名カード表示、アクセシビリティ改善（スキップリンク・`prefers-reduced-motion`・`forced-colors`）を搭載した `v0.12.0` 公式ビルドへ更新。

### v0.12.1 の主な変更

- **組み込み XML ビューアの CDR 無害化・SARIF・WebMCP ツール統合** — [公文書 XML ビューア](xml-viewer.html) に `processDocumentJson` / `disarmDocumentJson`（無害化ファイル・CDR JSON・SARIF 出力）および WebMCP ツール連携を配線。
- **`soraneMark` v0.13.1 / `sorane-xml` v0.11.1 / `sorane-gov-xml` v0.11.1 / `sorane-typeset` v0.3.1 追随** — XML / ZIP / SVG / XSLT / サンドボックス処理のセキュリティ強化およびビューアでの監査警告と改ざん検知の区別改善を取り込み、同梱 Wasm と単体オフライン [`viewer.html`](static/viewer.html) を `v0.11.1` 公式ビルドへ更新。

### v0.12.0 の主な変更

- **`soraneMark` v0.13.0 / `sorane-xml` v0.11.0 / `sorane-gov-xml` v0.11.0 統合** — CI 固定先を `v0.13.0`（`f8e79c4`）へ更新し、実験的 PQC 検証・X.509 OID・CBOM・RFC 9964 JWT/JWKS 対応、地理空間パースオプション・`split_slides`、および CDR 無害化・ワンショット WASM パイプライン（`disarmDocumentJson` / `processDocumentJson`）を取り込み。
- **公文書ビューア v0.11.0（CDR 無害化・WebMCP・署名ステータス表示）更新** — 同梱 `@sorane/gov-xml` Wasm および単体オフライン [`viewer.html`](static/viewer.html) を、無害化（CDR）・SARIF / AI 向け Markdown 出力・WebMCP ツール・署名ステータス色／アイコン付き詳細ボタンを搭載した `v0.11.0` 公式ビルドへ更新。

### v0.11.1 の主な変更

- **`soraneMark` v0.12.0 / `sorane-xml` v0.10.0 / `sorane-gov-xml` v0.10.0 統合** — CI 固定先を `v0.12.0`（`d02733c`）へ更新し、CDDL ルール検証・気象庁 XML 地域名抽出・デフォルト名前空間 `<Signature>` 検出・DEM/CityGML/FGD/LandXML/Marp IR 拡張を取り込み。
- **公文書ビューア v0.10.0（DADS v2）更新** — 同梱 `@sorane/gov-xml` Wasm および単体オフライン [`viewer.html`](static/viewer.html) をデジタル庁デザインシステム（DADS v2）＋インライン SVG ファビコン適用の `v0.10.0` 公式ビルドへ更新。

### v0.11.0 の主な変更

- **オフライン PQC 受領証検証ビュー（`view: send-receipt-verifier`）** — 3 層 `sorane.delivery.receipt_bundle.v1` JSON バンドルおよび単体 L1/L2/L3 W3C 受領証クレデンシャル（`ML-DSA-65` / `gov-pqc-2027` + PQC タイムスタンプ・原文 `doc_sha256` 照合・`site.send` 組織 DID 照合・Markdown / 印刷用 HTML 証明書出力）を厳格 CSP 下でオフライン検証する組み込みビューを追加。
- **`soraneMark` v0.11.0 / `sorane-gov-xml` v0.9.0（`sorane-xml` 0.9.0）統合** — `standards` lint プロファイル対応、61 言語の組み込み XML フェンス対応（Wave A/B 31 フォーマット）、同梱 `@sorane/gov-xml` v0.9.0 Wasm・単体オフライン [`viewer.html`](static/viewer.html)（`印刷 / PDF`・ZIP 内リンク遷移・XSLT フォント補正デフォルト OFF）へ更新。
- **組み込み XML ビューアでのオフライン静的セキュリティ監査表示** — [公文書 XML ビューア](xml-viewer.html) に `auditXmlSecurityJson` による XXE / XInclude / XSLT / エンコーディング / ZIP / XML 署名ラッピング（XSW）の静的セキュリティ監査バッジ・検出詳細レポート（厳格パーサによるブロック時の詳細表示含む）を追加。

### v0.10.1 の主な変更

- **`soraneMark` v0.10.3 / `sorane-gov-xml` v0.5.0 取り込み** — 同梱 Wasm を `@sorane/gov-xml` v0.5.0 へ更新し、ビューア UI で **RFC 3161 タイムスタンプ検証結果（生成時刻・インプリント整合性・TSA 証明書）** と **埋め込み署名者証明書属性** の表示に対応。
- **単体オフライン「公文書ビューア 0.5.0」配置と専用 CSP 対応** — PDF 署名・e-Gov ZIP 署名・GPKI/LGPKI 公式トラストアンカーを同梱した単体オフライン [`viewer.html`](static/viewer.html) を配置し、`sorane build` 時に該当パス限定の厳格オフライン CSP（`default-src 'none'; connect-src 'none'`）を `_headers` へ自動出力するよう対応。
- **soraneSend 連携（`site.send` / E2EE 問い合わせフォーム）** — `/.well-known/sorane-send.json`・WebFinger 配信とポスト量子 E2EE 問い合わせトランスポートに対応。

### v0.10.0 の主な変更

- **公文書 XML / ZIP ビューア（`view: gov-xml-viewer`）** — 同梱 `@sorane/gov-xml` v0.4.0 WebAssembly による完全ローカル処理のブラウザビューアを追加（[公文書 XML ビューア](xml-viewer.html)）。構造化表示、法務局地図 XML の北上 SVG 描画、EDINET XBRL、オフライン XMLDSig 署名整合性検証、印刷用単体 HTML 出力、純 Rust XSLT 1.0 様式プレビュー（`sandbox=""` iframe）、カスタム `xml_view` v2 JSON、パス限定 CSP オーバーライドに対応。
- **`soraneMark` v0.10.2・`sorane-gov-xml` v0.4.0 統合** — CI 固定先を `v0.10.2`（`1c02926`）へ更新し、`build.diagrams.gov_xml` で 25 の公文書 XML フェンス言語およびカスタム `xml_view` 定義のビルド時描画・`validate-view` 検証に対応。`sorane-mark.css` も `.sorane-gov-*` スタイルを含め同期。

### v0.9.1 の主な変更

- **`soraneMark` v0.8.0 追随** — CI 固定先を `v0.8.0`（`109499c`）へ更新し、Pure Rust PlantUML・`sorane-typeset` 強化・`soraneDocs` 互換修正に対応。
- **`sorane-mark.css` 同期** — セキュリティ系ブロック（`.sorane-finding-summary`、`.sorane-ioc`、`.sorane-timeline`、`.sorane-security-header`）のスタイルを同梱 CSS に反映。
- **`extractLocalStylesheets` 修正** — macOS 等 symlink 経由パスでも相対スタイルシートが正しく解決されるよう `realpathSync` 処理を修正。

### v0.9.0 の主な変更

- **`soraneMark` v0.7.0 配線・スタイル統合** — `sorane-render` の既定 `--no-config` 化と単一テーマ／トークンファイル指定、`assets/sorane-mark.css` 同梱と `--sm-*` トークンマッピング、`diagrams.native: true` 時のクライアント Mermaid アセット抑止。
- **Pure Rust `sorane-typeset` PDF バックエンド** — `sorane export --format pdf --engine <auto|typeset|vivliostyle> [--pdf-standard ...]` によるブラウザ不要の PDF 出力（ローカル CSS 境界抽出対応）。
- **オプトイン Lint / AI-Ready Markdown / WebMCP 拡張** — `sorane validate --mark-lint [--mark-lint-profile ...]`、`build.outputs.ai_markdown: true` による `*.ai.md` 併設出力、`mark_chunks_dir` の `policy_refs` / `entity_refs` 引き継ぎ。
- **リリース修正** — `release.yml` のコンテナ provenance 生成を `actions/attest-build-provenance@v4.2.2` に更新。

### v0.8.0 の主な変更

- **DCAT-AP 3.0.1 / HVD / Turtle 1.1** — `catalog-dcat.ttl`（RDF/Turtle）、`dcat:DatasetSeries`、`dcat:DataService`、`dcat:CatalogRecord`、EU HVD（`dcatap:applicableLegislation` / `dcatap:hvdCategory`）、多言語 `@language` リテラルに対応。
- **AI 時代のコンテンツ権利・利用ポリシー（Usage Policy IR）** — 単一設定 `site.usage_policy` から ODRL 2.2（`policy.odrl.jsonld`、学術研究例外・期間/地域制約対応）、W3C TDMRep（`.well-known/tdmrep.json` + HTTP ヘッダ）、`Content-Signal`、可視フッター、`sorane policy` CLI、静的画像の C2PA (`c2pa.training-mining`) / IPTC (`XMP-plus:DataMining`) マッピングまでを一貫生成。公式サイト `sorane.dev` でもドッグフーディングを有効化。
- **表形式データの自動補完・スキーマ出力** — Frictionless Data Package v2（`datapackage.json`）および W3C CSVW（`csvw/*-metadata.json`）。
- **Workers・Pages Functions 連携・発見性** — RFC 9110 `Accept` Content Negotiation、読み取り専用 Remote MCP（`/_mcp`、`search_content` 対応）、Pages Functions 向け `@sorane/core/pages-adapter`、公開承認時の HMAC Webhook / WebSub ハブ通知・テスト送信・再送 UI。

### v0.7.0 の主な変更

- **PWA 静的サイトとテーマ非依存 WebMCP** — 静的 PWA manifest / Service Worker、`list_pages` / `read_page` ツール、WebMCP 状態バッジ・デバッグインスペクタ。
- **Native `soraneMark` フェンス・共有トピック・Contact / GA** — `sorane-render` 統合、用語集リンク、ブラウザ側オンデバイス要約 `@sorane/search/assets/ai-answer.mjs`。

### v0.6.0 の主な変更

- **Design Systems 共有・FAQ スターター** — `DesignSystems/<name>/tokens.yaml` と CSV/JSON/OKFC 出力。
- **WebMCP・統一ナレッジインデックス（U0–U4）・OKFC マルチユニット** — `okf/site.okfc` / `okf/units/*.okfc` のオフライン検索と OKF v0.2 トラストシグナル。
- **Homebrew + GHCR 配布** — マルチアーキテクチャコンテナと provenance に対応（Astro 統合・専用バックエンドは削除）。

## 公開済みアーカイブ（v0.5.0 以前）

v0.5.0 以前の変更履歴は公開当時の内容です。v0.6.0 以降では Astro 統合と専用バックエンドを削除し、CLI・Core・OKF・Search・Font・Cloudflare Workers に一本化しています。

### 使い方

```bash
npm install @sorane/cli
npx sorane validate --cwd ./my-site --json
npx sorane build --cwd ./my-site --clean
# 検索まで使う場合:
npm install @sorane/search
npx sorane index --cwd ./my-site --force
```

本番 CI でビルドの再現性が必要なときだけ `@sorane/cli@x.y.z` で pin します（任意）。

パッケージ一覧: https://www.npmjs.com/org/sorane

### v0.5.0 の主な変更

- **Native hybrid search** — Rust `sorane-astro-backend` が ruri-v3-30m を ONNX で実行（`ort` + `tokenizers`）。TS と per-chunk cosine ≥ 0.99 / 整合時は `vectors_b64` bit-identical
- **Native `sorane index` / `search`** — CLI がビルド済み native を優先（`SORANE_INDEX_NATIVE=0` / `SORANE_EMBED_NATIVE=0` でオプトアウト）
- **`@sorane/astro` / `@sorane/astro-backend-wasm`** — Astro 統合と WASM バックエンド（WASM は FTS-only）を npm 公開
- **`buildSoraneAstroArtifacts`** — TS 成果物ビルダを分離。integration 層が validation を所有
- npm bin `sorane-astro-backend` — native CLI 優先、未ビルド時は TypeScript fallback

### v0.4.0 の主な変更

- **`preset:`** — `blog` / `okf-site` / `gov` でサイト規模に応じた既定値
- **`build.outputs`** — 機械可読成果物の個別 on/off
- **軽量既定（breaking）** — 図表 off、アーカイブ/tag off、lite outputs。既存本番サイトは `preset: okf-site` を推奨
- **オプショナル npm** — `@sorane/search` / `@sorane/font` / `mermaid` を必要時インストール（CLI が案内・`--yes` 対応）
- `@sorane/cli-lite` 廃止（単一 CLI に統合）

### v0.3.0 の主な変更

- OKF 0.3 テンプレート一式（`dataset` / `reference` / `glossary` / `glossary-term` / `faq`）、DCAT カタログ、i18n Phase 2
- `okf.default_profile` / `okf.unknown_type` サイト設定
- `examples/open-data/` デモ拡充

### v0.2.8 の主な変更

- 公的サイト向け **Findability pack**（組織 JSON-LD、品質ゲート、i18n / hreflang、緊急バナー、改訂履歴、Cloudflare ホスティング hooks）
- `validate` category `revision`、frontmatter YAML パース修正
- ssg.sorane.dev [機能](features.html) ページ

### v0.2.7 の主な変更

- `sorane-okf/0.3` プロファイル（`dataset`, `reference`, `glossary`, `faq`）
- `catalog.jsonld` の `dataset[]` / `hasPart[]` 分離（breaking）
- `examples/open-data/`、dataset ランディング CSS、`migrate --bump-profile 0.3`

### v0.2 の主な変更

- `sorane-okf/0.2` プロファイルと AI コンテンツ開示
- 静的画像の IPTC XMP / C2PA
- `BlogPosting` JSON-LD `associatedMedia`
- `sorane watch`、静的 `404.html`、OG メタ、a11y 改善
- `validate --json` によるエージェント向け検証レポート

詳細はリポジトリの `CHANGELOG.md` を参照してください。

## 配布の形

**公式サイト** — 空音リポジトリ内の `website/` を dogfooding:

```
sorane-dev/sites
├── packages/*
└── website/
```

**コンテンツ分離** — サイト repo から npm で空音 CLI を呼び出す:

```yaml
- run: npx @sorane/cli@0.11.0 build --cwd . --clean
```

## サプライチェーン

詳細は [サプライチェーン](supply-chain.html) を参照してください。

`v*` タグで GitHub Release に次を添付します。

- npm pack tarball（`@sorane/*` ×5）
- source tarball、`sbom.json`、`cbom.json`（`.sha256` / `.sha384` 付き）
- SLSA Build-L3 provenance（`.intoto.jsonl`）

検証手順はリポジトリの [`docs/release-verification.md`](https://github.com/sorane-dev/sites/blob/main/docs/release-verification.md) を参照してください。

## ロードマップ

- [x] プロダクトサイト `sorane.dev`（`ssg.sorane.dev`）
- [x] `CHANGELOG.md` と SemVer タグ
- [x] npm 配布（`@sorane/cli` ほか）
- [x] SLSA L3 + SBOM/CBOM（タグリリース workflow）
- [x] CI から `npm publish --provenance`
- [x] optional dependencies の整理（v0.4.0）
- [x] Native hybrid / Astro backend 収束（v0.5.0）→ CLI / Core / Workers へ一本化（v0.6.0）
- [x] GitHub Releases に Bunsen フォント資産（[bunsen-fonts-v1](https://github.com/sorane-dev/sites/releases/tag/bunsen-fonts-v1)）
- [x] Homebrew formula + GHCR マルチアーキテクチャコンテナイメージ公開（`ghcr.io/sorane-dev/sites`）
