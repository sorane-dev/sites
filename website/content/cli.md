---

type: article
title: CLI リファレンス
profile: sorane-okf/0.1
excludeFromList: true
---

すべてのコマンドはプロジェクトルート（`sorane.yaml` があるディレクトリ）を `--cwd` で指定します。例では `npx @sorane/cli`（npm の最新版）を使います。CI でバージョン固定する場合は `@sorane/cli@x.y.z` を付けてください。

## オプショナルパッケージ

| コマンド / 設定                                  | 追加パッケージ   |
| ------------------------------------------------ | ---------------- |
| `index` / `search`（`index.db` 経路）            | `@sorane/search` |
| `fonts.enabled: true`                            | `@sorane/font`   |
| `build.diagrams.enabled: true`（Mermaid client） | `mermaid`        |
| `okfc pack` / `search`（`site.okfc` 経路）       | `better-sqlite3` |

未インストール時は `npm install <pkg>` を表示します（yarn / pnpm は lockfile から自動判定）。対話端末ではインストール確認が出ます。`index` / `search` では `--yes`（または `-y`）で確認なしインストールできます。

```bash
npm install @sorane/cli @sorane/search   # 検索まで使うサイト
```

## 共通オプション & sorane init

```bash
npx @sorane/cli --version      # または -V
npx @sorane/cli --help         # または -h
npx @sorane/cli init [dir] [--preset blog|okf-site|gov] [--title <title>] [--force]
```

`sorane init` は指定ディレクトリに `sorane.yaml`・`content/index.md`・`content/hello.md`・`.gitignore` を生成します。既存の `sorane.yaml` がある場合は `--force` を指定しない限り上書きしません。

## sorane build

静的サイトを生成します。

```bash
npx @sorane/cli build [--cwd <dir>] [--clean] [--skip-c2pa] [--drafts] [--preview]
npx @sorane/cli watch [--cwd <dir>] [--clean] [--drafts] [--preview]
npx @sorane/cli preview [--cwd <dir>] [--port 4321] [--watch]
```

`build` は新しい出力ツリーを生成してから `build.out_dir` を差し替えます（`--clean` も既存スクリプト互換で受理します）。変更を監視して再ビルドするときは `sorane watch` を使います。

### ローカルプレビュー

```bash
npx @sorane/cli preview --cwd . --watch
```

`.sorane/preview` にビルドして `http://127.0.0.1:4321/` で配信します。`--watch` で保存のたびに再ビルドします。プレビューおよび `--drafts` / `--preview` 指定時は `draft: true` の記事も含め、全ページに「ローカルプレビュー」バナーを付け、Google Analytics や WebMCP 登録を抑止します。本番の `build`（CI デプロイ）では `draft: true` は **出力されません**。

`--skip-c2pa` は `build.c2pa.enabled` 時でも静的画像への C2PA 署名を省略します（再現可能な CI スナップショット向け）。

ビルド完了時に `built N page(s) in X.Xs` と所要時間を表示します。

## sorane validate

`sorane.yaml` の構成、frontmatter と OKF プロファイル（`sorane-okf/0.1` / `0.2` / `0.3`）、品質ゲート、任意の `soraneMark` lint、`sorane-xml` ビュー定義、`site.send` 署名ディスクリプタを検証します。

```bash
npx @sorane/cli validate [--cwd <dir>] [--json] \
  [--mark-lint] [--mark-lint-profile <gov-accessible|agent-skill|madr|standards>]
```

- `--json` は AI エージェント向けの構造化レポート（`schema_version: 1`、公式スキーマ `@sorane/core/schemas/validate-report.schema.json`）を stdout に出力します。`ok: false` のとき exit code は非ゼロです。
- `--mark-lint`（または `sorane.yaml` の `build.quality.mark_lint`）は `sorane-render --lint-json` を実行し、`--mark-lint-profile` でプロファイル（`gov-accessible` / `agent-skill` / `madr` / `standards`）を選択できます。

| `findings[].severity` | 意味                                                                                           |
| --------------------- | ---------------------------------------------------------------------------------------------- |
| `error`               | 修正必須（OKF / frontmatter / `sorane.yaml` 不正プリセット・設定セキュリティ・`site.send` 等） |
| `warning`             | 推奨修正（下表の `category`）                                                                  |

| `findings[].category` | 内容                                                                    |
| --------------------- | ----------------------------------------------------------------------- |
| `config`              | `sorane.yaml` の未知トップレベルキー・不正な `preset`・セクション型不備 |
| `okf`                 | プロファイル・必須 frontmatter                                          |
| `diagram`             | 図表フェンスの alt 欠落                                                 |
| `heading`             | 見出し階層の飛び・本文 h1                                               |
| `image`               | 本文画像の alt 欠落                                                     |
| `link`                | 非説明的リンクテキスト・危険なリンクスキーム                            |
| `table`               | GFM 表のヘッダー不備                                                    |
| `date`                | `timestamp` / `updated` の形式・順序                                    |
| `revision`            | `revisions` 配列の形式・日付・要約・並び                                |
| `faq`                 | `type: faq` の `##` 質問見出し・回答の構造                              |
| `glossary`            | `type: glossary` / `glossary-term` の構造・推奨 frontmatter             |
| `reference`           | `type: reference` の `description` / `resource` 推奨・GFM 表            |
| `dataset`             | `type: dataset` のライセンス・distribution URL・CSV スキーマ整合性      |
| `i18n`                | `translation_key` と `site.i18n` ロケールの整合性                       |
| `lang`                | 本文の言語混在・`lang` 属性の形式                                       |

`build.quality` で `image_alt` / `link_text` / `table_headers` / `dates` / `lang_mixing` の warning を個別に無効化できます。`heading: error` で見出し階層を error に昇格できます（[設定（品質ゲート）](configuration.html#品質ゲートvalidate)）。

`template/site/AGENTS.md` と `.grok/skills/sorane-content/SKILL.md` がこの JSON 契約を前提にしています。

## sorane policy

サイト全体および各ページの `site.usage_policy`（ODRL 2.2 / W3C TDMRep / Content-Signal）、P0-1 上書きクランプ状態、静的画像向け C2PA (`c2pa.training-mining`) / IPTC (`XMP-plus:DataMining`) マッピングを事前確認します。

```bash
npx @sorane/cli policy [--cwd <dir>] [--path <url-or-file>] [--json]
```

- `--path` を省略するとサイト全体の設定・ルール・プロトコル有効状態・ページ単位上書き一覧を表示します。
- `--path /articles/hello.html`（またはコンテンツ相対パス）を指定すると、該当パスの実効ディレクティブ・HTTP レスポンスヘッダ値・C2PA/IPTC マッピングを確認できます。

## sorane index

`.sorane/index.db` にローカル作業用の SQLite FTS5 検索インデックスを構築・更新します。`sorane search` のローカル検索に使い、ビルド時にはヘッダー検索を有効にする目印にもなります。公開用ブラウザー検索データはこの DB からではなく、ビルド時の現在のコンテンツから生成します。

```bash
npx @sorane/cli index [--cwd <dir>] [--index <path>] [--force] [--drafts] [--yes]
```

要 `@sorane/search`（未導入時は上記オプショナルパッケージの案内）。

`draft: true` のページは既定で索引に入りません（本番で公開しないコンテンツ）。ローカル確認だけ含めたいときは `--drafts` を付けます（`build --drafts` と同じ意味）。

## sorane search

ローカルで検索します。既定では配布用の `{out_dir}/okf/site.okfc` があればそれを検索し、無ければ作業用の `.sorane/index.db` を使います。作業中の最新コンテンツを検索するときは `--prefer-index`、配布パックを確認するときは `--okfc <path>` を指定してください。

```bash
npx @sorane/cli search <query> [--cwd <dir>] \
  [--okfc <path>] [--prefer-index] [--index <path>] \
  [--type article|dataset|reference|glossary|glossary-term|faq] \
  [--tag <slug>] [--k 10] [--json]
```

| フラグ           | 意味                                                                   |
| ---------------- | ---------------------------------------------------------------------- |
| （既定）         | `{out_dir}/okf/site.okfc` があれば OKFC FTS、なければ作業用 `index.db` |
| `--okfc <path>`  | 指定した配布用 OKFC パックを検索                                       |
| `--prefer-index` | 作業用 `index.db` を優先                                               |
| `--index <path>` | 作業用 `index.db` のパスを指定                                         |

役割は、`sorane index` が作業中のローカル DB を更新し、`sorane okfc pack` または `sorane build` が共有・配布用パックを生成します。OKFC 経路は `better-sqlite3`（`@sorane/okf` の optional）で FTS 検索し、`index.db` 経路は `@sorane/search` を使います。

サイトの検索ページでは、一度索引を読み込めば **Service Worker によりオフライン FTS** が使えます。`outputs.okfc` が有効なときは **site.okfc のダウンロード**リンクも出ます（CLI と同じ知識パック）。

## sorane okfc pack

公開コンテンツから配布用の **OKF Container Format**（`.okfc`、SQLite + FTS5）と `okf/registry.json` を単独で生成します。

```bash
npx @sorane/cli okfc pack [--cwd <dir>] [--unit <id>] [--out <path>] [--drafts]
```

- `--unit <id>` で特定ユニット（`site` または `build.okfc.units` の ID）だけを出力できます。
- `--out <path>` は単一ユニット出力時のファイル先を上書きします。
- 生成パックの検索には `sorane search <query> --okfc <file.okfc>` を使います。

## sorane export

サイトの Markdown コンテンツまたはビルド済み HTML を DOCX / PDF として書き出します。

```bash
npx @sorane/cli export --format <docx|pdf> --cwd <dir> --out <file|dir> \
  [--file <rel.md>] [--html <rel.html>] \
  [--engine <auto|typeset|vivliostyle>] \
  [--pdf-standard <default|pdf-a2b|pdf-ua1|pdf-a2b-ua1>]
```

- `--format docx`: Markdown ページを Word（`.docx`）へ変換します。
- `--format pdf`: PDF へ変換します。`--engine typeset`（または `auto` で `sorane-typeset` / `SORANE_TYPESET_BIN` が利用可能な場合）はブラウザ不要の Pure Rust 組版エンジンを使用し、`--pdf-standard` で `pdf-a2b` / `pdf-ua1` / `pdf-a2b-ua1` を指定できます。`--engine vivliostyle` は Vivliostyle CLI を使用します。
- `--file <rel.md>` で単一原稿、`--html <rel.html>`（PDF のみ）でビルド済み HTML を対象にできます。

## sorane import

既存ブログのエクスポートファイルから OKF 準拠の Markdown 原稿を取り込みます。

```bash
npx @sorane/cli import --input <file> --cwd <dir> \
  [--format auto|mt|hatena-diary|wordpress] \
  [--out content/article] [--encoding auto] \
  [--dry-run] [--include-drafts] [--fetch-images] \
  [--glyph-map <tsv>] [--no-normalize-html] [--strict-html]
```

- Movable Type（`mt`）、はてなダイアリー Atom（`hatena-diary`）、WordPress WXR（`wordpress`）に対応し、既定の `auto` で自動判定します。
- `--fetch-images` を付けると本文中の外部画像を SSRF ガード付きで `static/` へ取り込み、Markdown 参照を書き換えます。

## sorane office-render

Office 文書（`.docx` / `.xlsx` / `.pptx`）を PDF や画像へ変換する補助コマンドです。

```bash
npx @sorane/cli office-render <file.docx|xlsx|pptx> \
  [--format pdf|png|pdf-image] [--out <dir>] [--width <px>] [--slides <range>]
```

## sorane verify-viewer

公開サイト（URL）またはビルド済みディレクトリ（`dist/`）上の WASM ビューア配備（`viewer-manifest.json` / `site-viewer-manifest.json` / `assets/send-receipt-verifier/viewer-manifest.json`）を外部から独立検証します。ホストページ侵害（T3）に対する独立監査と、ハイブリッド PQC 分離署名（`sorane-viewer-signature/1`、Ed25519 + ML-DSA-65 / ML-DSA-87 対応）の鍵生成・発行・照合を 1 コマンドで行えます。

```bash
# 公開 URL またはローカル dist/ の全アセット・SHA-384 ピン・Strict-CSP ヘッダ・ハイブリッド署名を検証
npx @sorane/cli verify-viewer <url-or-dir> \
  [--manifest <path-or-url>] \
  [--expected-manifest-sha384 <sri>] \
  [--expected-wasm-sha384 <sri>] \
  [--approved-sums-sha256 <64-hex>] \
  [--signature <path-or-url>] \
  [--public-key <pub.pem>] [--key-alg Ed25519|ML-DSA-65|ML-DSA-87] \
  [--pqc-public-key <pqc-pub.pem>] [--pqc-alg ML-DSA-65|ML-DSA-87] \
  [--require-alg Ed25519 --require-alg ML-DSA-87] \
  [--no-csp-check] [--json]

# Ed25519 / ML-DSA-65 / ML-DSA-87 / hybrid（Ed25519 + ML-DSA-87）鍵ペアを生成
npx @sorane/cli verify-viewer --keygen hybrid --out-dir keys/ --key-id sorane-release-2026

# マニフェストへハイブリッド分離署名サイドカー（*.sig.json）を発行
npx @sorane/cli verify-viewer --sign dist/viewer-strict/site-viewer-manifest.json \
  --sign-key keys/sorane-release-2026-ed25519.priv.pem --key-id sorane-release-2026 \
  --pqc-sign-key keys/sorane-release-2026-ml-dsa-87.priv.pem --pqc-alg ML-DSA-87
```

- マニフェスト記載の全ファイルのサイズ・SHA-384・SHA-256 を実体照合し、1 バイトでも不一致があれば終了コード `1`（fail-closed）で停止します。
- `strict-csp` 対象では、ライブ HTTP(S) 応答およびローカル `dist/_headers` の双方について `index.html`（`'unsafe-inline'`・`'unsafe-eval'`・`'wasm-unsafe-eval'` 禁止、`default-src 'none'`・`object-src 'none'` 必須）および `worker.js`（`default-src 'none'`・`object-src 'none'`・`'wasm-unsafe-eval'` 隔離）の `Content-Security-Policy` ヘッダも同時に監査します。
- 詳細は [WASM ビューアの真正性と Blob 検証の仕組み](viewer-authenticity.html) を参照してください。

## sorane verify-provenance

`build.c2pa.emit_manifest: true` で出力された二層来歴マニフェスト（`dist/provenance-manifest.json`、`sorane-provenance-manifest/1`）と各メディア／文書アセット（JPEG / PNG / WebP / AVIF / SVG / PDF）、およびハイブリッド PQC 分離署名（Ed25519 + ML-DSA-65 / ML-DSA-87）・埋め込み C2PA マニフェストを独立検証します。

```bash
# 公開サイトまたはローカル dist/ の来歴マニフェスト・SHA-384・ハイブリッド PQC 署名・C2PA を検証
npx @sorane/cli verify-provenance <url-or-dir> \
  [--manifest <path-or-url>] \
  [--expected-manifest-sha384 <sri>] \
  [--signature <path-or-url>] \
  [--public-key <ed25519-pub.pem>] \
  [--pqc-public-key <mldsa87-pub.pem>] [--pqc-alg ML-DSA-87] \
  [--require-alg Ed25519 --require-alg ML-DSA-87] \
  [--verify-c2pa] [--json]
```

- C2PA 規格本体で ML-DSA が標準化されるまでの移行期においても、埋め込み C2PA 2.1（出所 URL・IPTC `digitalSourceType`・`aiSystems`・`ingredients`）と CNSA 2.0 SHA-384 ＋ ハイブリッド PQC 連署マニフェストの二層で耐量子なデータ出所検証を今すぐ運用できます。
