---

type: article
title: 設定（YAML）
profile: sorane-okf/0.1
excludeFromList: true
---

## 最小構成

```yaml
site:
  title: My Site
  description: Site description
  base_url: https://example.pages.dev
  lang: ja
  og_image: /assets/og-default.png # 任意。要 base_url

build:
  content_dir: content
  out_dir: dist
  permalink: "{{slug}}.html"
```

記事ごとに `og_image` frontmatter で上書きできます（絶対 URL またはサイトルート相対パス）。

## サイト運営者と問い合わせ窓口

`site.organization` に公開する運営者名とURLを設定します。法人・団体は `Organization`、行政機関は `GovernmentOrganization`、個人は `Person` を指定します。`site.footer` で運営者名、運営案内ページ、問い合わせ先をフッターに表示できます。

公開GitHub Issuesや外部フォームで受け付ける場合は、問い合わせを受け付けるページを `site.contact.url` に設定します。

```yaml
site:
  organization:
    name: Example Editorial Team
    url: https://example.org/
    type: Organization
  contact:
    url: https://github.com/example/project/issues/new/choose
  footer:
    show_organization: true
    about_page: about.html
    show_contact: true
```

`footer.about_page` には、編集方針や連絡先を説明する既存のページの出力パスを指定します。サイト内に問い合わせ案内を置く場合は `site.contact.page` を設定し、そのページから窓口を案内できます。両方の問い合わせ先を設定した場合、フッターからはサイト内の案内ページを開けます。

### サイト内の問い合わせフォーム

`site.contact.form.enabled: true` を指定すると、`site.contact.page` の本文の後に Sorane の問い合わせフォームを生成します。問い合わせページの Markdown はサイト側で用意します。受付には Sorane の受付・管理 Worker と D1 が必要です。Pages 配信では同一オリジンの `/_contact` に専用 Worker を接続でき、静的配信を継続できます。

```yaml
site:
  contact:
    page: contact.html
    form:
      enabled: true
      privacy_notice: 入力内容は問い合わせへの対応に使用し、受付から30日後に削除します。
  footer:
    show_contact: true
```

所有者は管理画面の問い合わせ受信箱で確認し、未対応・対応中・対応済みを切り替えられます。Pages 用 Worker では、運用者が通知先とメール送信を設定すると新着通知を受け取れます。メールには受信箱のリンクを載せ、問い合わせ本文や送信者情報は含めません。受付を明示的に有効にした本番サイトだけが問い合わせを保存でき、プレビューホストは受付対象に含めません。`prepare_contact` を有効にした WebMCP は下書き入力までを行い、送信と同意は利用者が行います。

設定と運用の詳細は [問い合わせ受付の手順](https://github.com/sorane-dev/sites/blob/main/docs/native-contact.md) を参照してください。

### soraneSend 組織ディスカバリ・PQC E2EE 問い合わせ・受領証検証

[soraneSend](https://github.com/sorane-dev/send) と連携すると、署名済みの組織宛先情報（`/.well-known/sorane-send.json` / `/.well-known/webfinger`）の検証・配信に加え、D1 に平文を保存しないブラウザ完結型ポスト量子 E2EE（`X-Wing` + `ML-DSA-65`）問い合わせフォームとオフライン受領証検証ビューを有効化できます。

```yaml
site:
  send:
    descriptor: static/.well-known/sorane-send.json # 署名済み sorane.delivery.wellknown.v1 JSON
    webfinger: true # RFC 7033 /.well-known/webfinger を出力（既定 true）
    # acct: acct:send@example.go.jp                    # 任意
    # portal_pointer: static/.well-known/sorane-portal.json  # 署名済みポータルポインタ（単体指定も可）
    # portal_min_seq: 1                                      # ビルド時のロールバック防止下限（seq >= portal_min_seq）
  contact:
    page: contact.html
    form:
      enabled: true
      transport: sorane-send # PQC E2EE リレー送信
      # department: privacy                            # 任意の部署 ID
      # allow_attachments: true                        # 任意のファイル添付
      privacy_notice: 入力内容はブラウザ内で暗号化して送信します。
```

- `sorane validate` / `sorane build` は `did:jwk` と `key_hash` の対応、部署設定、HTTPS リレー URL、COSE_Sign1 署名を検証し、`_headers` にスコープ限定の CORS / `connect-src` CSP ルールを自動出力します。
- `portal_pointer` を設定すると、`/.well-known/sorane-portal.json` の正規化 JSON / COSE_Sign1 署名・`okfc_url` と `okfc_sha256` の組・任意の下限 `portal_min_seq` を検証して配信し、`_headers` と Cloudflare Workers `public-worker` の双方で `/.well-known/sorane-portal.json`・`/data/faq.json`・`/okf/site.okfc` に `Access-Control-Allow-Origin: *` / `Cross-Origin-Resource-Policy: cross-origin` / `Cache-Control: public, max-age=300` を付与します（Remote MCP の `resources/list` / `resources/read` からも `sorane://<siteId>/.well-known/sorane-portal.json` および `data/faq.json` を参照できます）。
- `okf/site.okfc` の生成は Linux ビルドプロファイル（CLI / GitHub Actions）で行います（`ssg-worker` は `portal_pointer` 検証と `.well-known/sorane-portal.json` 配信に対応し、`outputs.okfc` は対象外です）。
- `site.published` Webhook（`portal_pointer_url` / `faq_data_url` / `okfc_url` を含む）を受けて `sorane-dev/send` の `pack-procedure-portal.mjs --seq <n+1>` でポータルポインタを自動更新するワークフロー例は [docs/examples/portal-pointer-sync.yml](https://github.com/sorane-dev/sites/blob/main/docs/examples/portal-pointer-sync.yml) を参照してください。
- フロントマターに `view: send-receipt-verifier` を指定したページを作成すると、3 層 `sorane.delivery.receipt_bundle.v1` JSON バンドルおよび単体 L1/L2/L3 クレデンシャルをネットワーク通信ゼロの厳格 CSP 下で検証するオフライン受領証検証ビューを生成します（`transport: "sorane-send"` の問い合わせページから自動リンクされます）。

## プリセット

サイトの規模に合わせた既定値をまとめて適用します。`sorane.yaml` の先頭に書きます。

```yaml
preset: blog # 軽量 SSG（preset 省略時と同じ系統）
preset: okf-site # 機械可読出力・図表・アーカイブ（sorane.dev / open-data 向け）
preset: gov # okf-site + 厳格な validate 品質ゲート & セキュリティ/CSP 既定
```

| 項目                                                                            | 省略 / `blog` | `okf-site` | `gov`                                                     |
| ------------------------------------------------------------------------------- | ------------- | ---------- | --------------------------------------------------------- |
| `build.blog.archives` / `tags`                                                  | `false`       | `true`     | `true`                                                    |
| `build.diagrams.enabled`                                                        | `false`       | `true`     | `true`（`mermaid.mode: build`）                           |
| `catalog.jsonld` / `llms.txt` / `okf/bundle` / `okf/site.okfc` / 各ページ `.md` | off           | on         | on                                                        |
| `feed.xml` / `sitemap.xml` / `robots.txt`                                       | on            | on         | on                                                        |
| `build.quality` / `build.security`                                              | 既定          | 既定       | 品質ゲート強化（`heading: error`）・`csp_profile: strict` |

既存の本番サイトで v0.4 以降に出力が減った場合は `preset: okf-site` を追加するか、下記 `build.outputs` で個別に有効化してください。

### `build.redirects`（サイト移行）

旧 URL から新 URL へ転送するルール。ビルド時に `dist/_redirects` を出力します（Cloudflare Pages / Netlify 互換）。詳細は [デプロイ](deployment.html#リダイレクトサイト移行) を参照してください。

```yaml
build:
  redirects:
    - from: /old-slug.html # または old-slug.html
      to: https://new.example/new-slug.html
      status: 301 # 省略時 301
```

記事 frontmatter の `redirect` / `redirect_status` でも同様のルールを追加できます。同一 `from` が重なる場合は **後勝ち**（frontmatter が config より後）。`sorane validate` は重複を error にします。

### `build.outputs`（個別上書き）

```yaml
build:
  outputs:
    md_alternate: true # 各 HTML と並ぶ .md 代替
    ai_markdown: false # sorane-render --ai-markdown による *.ai.md（明示的に有効化）
    okf_bundle: true # okf/bundle.tar.gz
    okfc: true # okf/site.okfc（OKFC: SQLite + FTS）
    catalog: true # catalog.jsonld
    llms_txt: true
    feed: true
    sitemap: true
    robots: true
    faq_data: false # data/faq.json と data/faq.csv（明示的に有効化）
    glossary_bundle: false # okf/glossary.tar.gz（単一用語ページのバンドル、明示的に有効化）
```

未指定のキーは lite 既定（`feed` / `sitemap` / `robots` のみ on）です。`preset: okf-site` は `ai_markdown`・`faq_data`・`glossary_bundle` を除く上表の出力をまとめて有効にします。

`faq_data: true` で、公開する `type: faq` の質問と回答をCSVとJSONに出力します。URLには、原稿の質問見出しで指定した `{#id}` があれば含めます。下書き表示を有効にしたビルドやプレビューでは生成しません。

`okfc: true` のとき、公開 concept を共有・配布用の **OKF Container Format**（OKFC）SQLite パックにします（概念 id は `{type}/{slug}`、本文 **FTS5**、見出しチャンク）。これは `sorane index` が管理するローカル作業 DB `.sorane/index.db` とは別の出力です。`better-sqlite3` が無い場合は警告してスキップします。

### デザインシステム

```yaml
design_system: service-guide
```

サイト直下の `DesignSystems/service-guide/tokens.yaml` を読み込みます。同じファイルをsoraneDocsの原稿フォルダーでも使えます。Sitesでは文字色・リンク色・背景色・フォーカス色、書体、見出しと本文の文字サイズ・行高・段落余白をCSSに反映します（`soraneMark` の `--sm-*` 変数へも自動マッピングします）。単位のないサイズはDocsと同じくポイントとして解釈し、Webでは `rem` に変換します。指定したトークンが見つからない場合や値が不正な場合は、検証とビルドでエラーを返します。

[FAQサイトの構成例](https://github.com/sorane-dev/sites/tree/main/examples/faq-site)では、フォーム、検索、CSV・JSONとFAQ用のOKFCを同じサイトから生成します。

### 共有トピック（`build.topics`）

記事・個別 FAQ 回答・参照文書・用語をサイト共通の固定タグ ID で横断接続し、`topics/index.html` と `topics/<id>.html` を生成します。詳細は [共有トピックの手順](https://github.com/sorane-dev/sites/blob/main/docs/shared-topics.md) を参照してください。

### インストール可能な PWA とオフラインページ（`build.pwa`）

HTTPS で配信する静的サイトでマニフェストとスコープ限定 Service Worker を生成できます。

```yaml
build:
  pwa:
    short_name: Example
    theme_color: "#14583f"
    background_color: "#ffffff"
    icon_192: static/icon-192.png
    icon_512: static/icon-512.png
    precache:
      - faq.html
```

### `build.okfc`（まとまり単位・registry）

`outputs.okfc: true` のときの詳細。省略時は **サイト全体** `okf/site.okfc` + **サブディレクトリ自動ユニット** + `okf/registry.json` です。

```yaml
build:
  outputs:
    okfc: true
  okfc:
    site: true # okf/site.okfc（既定 true）
    auto_directories: true # content 配下のサブdir（≥ min_entries）ごとに unit（既定 true）
    min_entries: 2
    units_dir: okf/units # ユニット出力先（out_dir 相対）
    registry: true # okf/registry.json（既定 true）
    units: # 明示ユニット（任意）
      - id: open-data
        title: オープンデータ
        bundle_type: schema-bundle
        match:
          dirs: [datasets] # content 相対ディレクトリ接頭辞
          types: [dataset, reference]
        # out: okf/units/open-data.okfc  # 省略時 units_dir/id.okfc
```

| 出力                  | 内容                                            |
| --------------------- | ----------------------------------------------- |
| `okf/site.okfc`       | 全公開 concept（FTS）                           |
| `okf/units/{id}.okfc` | まとまり単位                                    |
| `okf/registry.json`   | エージェント向けバンドル一覧（`search: "fts"`） |

CLI:

```bash
npx @sorane/cli okfc pack --cwd .
npx @sorane/cli okfc pack --cwd . --unit open-data
npx @sorane/cli search "検索語" --cwd . --okfc dist/okf/site.okfc --k 10
```

## オプショナル npm パッケージ

`@sorane/cli` 単体で `build` / `validate` / `watch` / `export` / `import` は動きます。次は **使う機能のときだけ** 追加インストールします。

| パッケージ       | 用途                                                                  |
| ---------------- | --------------------------------------------------------------------- |
| `@sorane/search` | `sorane index` / `sorane search`、検索ページ用 `search-index.json` 等 |
| `@sorane/font`   | `fonts.enabled: true` の WOFF2 サブセット                             |
| `mermaid`        | `build.diagrams.enabled: true` かつ Mermaid client モード             |

未インストール時は `npm install <pkg>`（lockfile に応じて yarn / pnpm）を表示し、TTY ではインストール確認を出します。`sorane index --yes` / `sorane search --yes` で非対話インストールできます。

## 発見性（findability）

公的サイト向けに JSON-LD・サイトマップ・`llms.txt` を強化します。

```yaml
site:
  organization:
    name: Example Agency
    url: https://www.example.go.jp/
    type: GovernmentOrganization
  contact:
    page: contact.html
    email: info@example.go.jp
  findability:
    breadcrumbs: true
    search_action: true
    disallow:
      - /assets/search/lib/
```

- `organization` … `WebSite` / 記事 JSON-LD / `catalog.jsonld` / `llms.txt` の発行主体
- `contact` … `llms.txt` の問い合わせ先。フッターの表示は `site.footer.show_contact` で設定
- `kototoi` … Passkey 問い合わせフォーム（[kototoi 運用](kototoi.html)）
- `findability.search_action` … 検索ページがあるとき `SearchAction`（`search.html?q=`）を出力
- 記事 frontmatter（任意）: `identifier`, `subject`, `audience`, `coverage`, `updated`（サイトマップ `lastmod` に反映）

詳細: [design/findability-pack.md](https://github.com/sorane-dev/sites/blob/main/design/findability-pack.md)

## kototoi（問い合わせフォーム）

静的サイトに [kototoi](https://github.com/masanork/kototoi) を埋め込むときは `kototoi:` 節を追加します。API は別ホスト（例: `ask.sorane.dev`）でも、フォーム JS は空音の `dist/` に同梱します。

```yaml
kototoi:
  endpoint: https://ask.sorane.dev
  site_id: "<uuid>"
  form:
    title: お問い合わせ
    fields: [...]
```

ビルド後スクリプト・CI・クライアント更新・`site sync`・管理者招待などの運用は [kototoi 問い合わせフォーム](kototoi.html) にまとめています。

## サイト全体のライセンス

ドキュメントサイトやブログの **コンテンツ**（`article` / `reference` 等）に適用するライセンスを `sorane.yaml` で宣言できます。`type: dataset` の `license:`（データセット単位）とは別です。

```yaml
site:
  license: MIT # SPDX id または HTTPS URI
  license_page: license.html # 任意。説明ページ（dist 相対）
  copyright_since: 2023 # 任意。初出年（ビルド年と異なれば 2023–2026 と表示）
  copyright_holder: Example Corp # 任意。著作権者名
  # copyright: "2023–2026 Example Corp"  # 上記の代わりに全文を固定でも可
```

- 全 HTML ページのフッターに `rel="license"` リンクと著作権行を出します
- `copyright_since` / `copyright_holder` はビルド時の UTC 年と組み合わせて範囲を自動生成します（Git 不要）
- トップの WebSite JSON-LD と各記事の CreativeWork JSON-LD に `license` を付与します
- `llms.txt` に License セクションを追加します
- `license_page` を省略したときは `license` の URI（SPDX なら解決後 URL）へリンクします

sorane.dev の例: [license.html](license.html)（`site.license: MIT`）。

### ドキュメントナビ（`docs.nav`）

サイドバーとトップの「ドキュメント」欄の順序です。`section:` で見出しを挟めます（ニュース欄とは別）。

```yaml
docs:
  nav:
    - section: はじめに
    - getting-started.html
    - features.html
    - section: リファレンス
    - cli.html
    # ...
```

ブログ記事（`excludeFromList` なしの `article`）はナビに載せず、トップのニュース欄と `archive/` に出ます。

### 下書き（`draft`）

```yaml
---
type: article
title: 未公開の告知
draft: true
---
```

`sorane preview`（`--drafts --preview`）でのみ HTML 化されます。通常の `build` / CI デプロイでは出力・feed・サイトマップから除外されます。

## オープンデータ（DCAT カタログ）

`type: dataset` ページ向けに、ポータル連携用の DCAT-AP 3.0 JSON-LD と W3C Turtle 1.1 を追加出力できます（schema.org の `catalog.jsonld` とは別ファイル）。

```yaml
site:
  open_data:
    dcat_catalog: true # dist/catalog-dcat.jsonld（+ 既定で catalog-dcat.ttl）を生成
    dcat_turtle: true # false にすると Turtle 出力のみ抑止
    default_license: CC-BY-4.0 # 任意。dataset に license が無いときのフォールバック
    auto_distribution_meta: true # static/ 実ファイルから byteSize / sha256 を自動補完（既定: true）
    datapackage: true # dist/datapackage.json（Frictionless Data Package v2）を生成
    csvw: true # dist/csvw/*-metadata.json（W3C CSVW）を生成
    catalog_records: true # dcat:CatalogRecord を出力
    series: # dcat:DatasetSeries（各 dataset は frontmatter の inSeries で参照）
      - id: annual-budget
        title: 年度別予算シリーズ
    data_services: # dcat:DataService（distributions[].accessService で参照）
      - id: budget-api
        title: 予算 API
        endpointURL: https://api.example.gov/budget
        servesDataset: [budget-2026]
```

- 有効時、`type: dataset` が 1 件以上あるビルドだけ `catalog-dcat.jsonld` と `catalog-dcat.ttl` を書き出します
- `distributions[].checksum` は `spdx:checksum`（`spdx:Checksum`）、`contactPoint` は `dcat:contactPoint`（`vcard:Kind`）、`tags` は `dcat:keyword`、`accrualPeriodicity` は `dct:accrualPeriodicity` に変換されます
- `site.i18n` で翻訳された `dataset` は `translation_key` 単位で統合し、`dct:title` / `dct:description` を `@language` 付き多言語リテラルとして出力します
- `sorane validate` は `# Schema` 表（または frontmatter `schema`）と `static/` 内 CSV ヘッダ列の不一致を warning として報告します
- HTML `<head>` の `<link rel="alternate">` と `llms.txt` に DCAT / Data Package / CSVW へのリンクが追加されます
- 実例: [examples/open-data/](https://github.com/sorane-dev/sites/tree/main/examples/open-data)

## Workers 公開連携（Content Negotiation / Remote MCP / Publish Webhooks）

```yaml
site:
  mcp:
    enabled: true # public-worker で /<site>/_mcp（読み取り専用 JSON-RPC 2.0）を有効化
  websub_hub: https://hub.example.org/ # 任意（https://）。feed.xml と HTTP Link に rel="hub" を出力
```

- **Content Negotiation（`public-worker`）**: ブラウザの通常 `Accept: text/html,...` には HTML を返し、`Accept: text/markdown` / `text/turtle` / `application/ld+json` を優先指定したクライアントには対応する代替表現（`.md` / `catalog-dcat.ttl` / `catalog-dcat.jsonld` / `llms.txt`）と `Vary: Accept`・RFC 8288 `Link` ヘッダ（`site.mcp.enabled: true` 時は `rel="service-desc"`、`feed.xml` で `websub_hub` 指定時は `rel="hub"`）を返します
- **Remote MCP（`POST / OPTIONS /<site>/_mcp`）**: `site.mcp.enabled: true` のとき、`list_pages`, `get_page`, `list_datasets`, `get_usage_policy`, `search_content` ツールと `resources/list` / `resources/read` を提供する読み取り専用 MCP エンドポイント（`MCP-Protocol-Version: 2025-03-26`・CORS プリフライト対応、`llms.txt` にも記載）を公開します（プレビュー URL では無効）。`search_content` は `assets/search-index.json`（1 MiB 上限）を優先し、未存在時は `catalog.jsonld` へフォールバックします。Worker 本体にレート制限は設けていないため、公開運用時は Cloudflare WAF / Rate Limiting での保護を推奨します
- **Publish Webhooks / WebSub（`admin-worker`）**: 管理画面の「設定」または owner 限定 API（`/api/sites/<site>/webhooks`・`/webhooks/ping`・`/webhooks/retry`）から登録した HTTPS エンドポイント（プライベート IP / localhost 拒否、任意で `X-Sorane-Signature-256` HMAC 署名または WebSub 形式）に対し、公開承認と同一トランザクションで通知をキューイングし配信します。設定画面からテスト送信・失敗配信の手動再送も行え、公開確認画面では候補のガバナンス構成（TDM / Content-Signal / ODRL / DCAT / MCP）と現行公開版との差分を確認できます

## 利用ポリシー（ODRL / TDMRep / Content-Signal）

サイト全体およびパス単位・ページ単位の機械利用条件（TDM・AI 学習・RAG 推論入力・検索インデックス・商用利用・帰属表示）を一箇所で宣言し、複数プロトコルへ同時出力できます。

```yaml
site:
  usage_policy:
    tdm: deny # allow | deny（W3C TDMRep / ODRL tdm:mine）
    ai_training: deny # allow | deny（ODRL dpv-ai:Training / Content-Signal ai-train）
    ai_input: allow # allow | deny（ODRL dpv-ai:Inference / Content-Signal ai-input）
    search: allow # allow | deny（ODRL odrl:index / Content-Signal search）
    commercial: allow # allow | deny（ODRL odrl:commercialize）
    research_exception: allow # allow | deny（ODRL dpv:AcademicResearch）
    attribution: true # ODRL odrl:attribute
    share_alike: false # ODRL odrl:shareAlike
    valid_from: 2026-01-01 # ODRL odrl:dateTime >=
    valid_until: 2027-12-31 # ODRL odrl:dateTime <=
    spatial: JP # ODRL odrl:spatial（国コードまたは URI）
    show_badge: true # 全ページフッターに人間向け利用条件リンクを表示
    policy_url: https://example.gov/tdm-policy.html # 任意（https:// または / 相対）
    frontmatter_override: restrict-only # restrict-only（既定）| allow-override | disabled
    rules:
      - location: /datasets/*
        tdm: allow
        ai_training: allow
```

- **出力先**: `policy.odrl.jsonld`（W3C ODRL 2.2 Offer）、`.well-known/tdmrep.json`（W3C TDMRep）、`robots.txt` の `Content-Signal`、HTML `<head>`（`<meta name="tdm-reservation">` / `<meta name="tdm-policy">` / `<link rel="describedby">`）、`catalog.jsonld` の `usageInfo`、`catalog-dcat.*` の `odrl:hasPolicy`、`llms.txt`。さらに `build.c2pa.enabled` / `build.image_metadata.enabled` 利用時は C2PA (`c2pa.training-mining`) および IPTC/PLUS (`XMP-plus:DataMining`) へも自動反映します（記事内インライン画像は当該記事の実効ポリシーを優先）。事前確認は `sorane policy`（[CLI](cli.html#sorane-policy)）で行えます
- **HTTP ヘッダ**: `build.security.emit_security_headers: true`（`preset: gov` で既定有効）時は `_headers` にパス単位ルールを含む `TDM-Reservation` / `TDM-Policy` / `Content-Signal` / `Link` を出力します。Workers 公開パス（`public-worker`）でも承認済みマニフェストから同じパス別レスポンスヘッダを返します
- **信頼境界（P0-1）**: 既定 `frontmatter_override: restrict-only` では、ページ frontmatter の `usage_policy` でサイト既定・パスルールより厳格化（`allow` → `deny` 等）できますが、緩和（`deny` → `allow`）は `sorane validate` が warning を出し無視します

## OKF サイト既定（`okf`）

全ページの frontmatter に `profile` を書かなくても、サイト既定の OKF プロファイルで検証・ビルドします。

```yaml
okf:
  default_profile: sorane-okf/0.3
  unknown_type: warn # warn | error（0.3 の未知 type のみ）
```

- `default_profile` — frontmatter の `profile` 省略時に適用（未設定時は `sorane-okf/0.1`）
- `unknown_type: warn` — 0.3 で未知 `type` は warning のみ（ビルドは `article` 扱い、既定）
- `unknown_type: error` — 未知 `type` を validate エラーに（厳格サイト向け）

## 品質ゲート（validate）

`validate --json` は OKF に加え、公的サイト向けの **warning** を出します（ビルドは継続）。

| category  | 内容                                                           |
| --------- | -------------------------------------------------------------- |
| `image`   | 本文 `![](path)` の alt 欠落                                   |
| `link`    | 「こちら」「here」など非説明的リンクテキスト                   |
| `table`   | GFM 表のヘッダー区切り行・空ヘッダセル                         |
| `date`    | `timestamp` / `updated` の形式、`updated` \< `timestamp`       |
| `diagram` | 図表フェンスの alt 欠落                                        |
| `heading` | 見出し階層の飛び・本文 h1（`heading: error` で validate 失敗） |
| `lang`    | 本文の日英混在・`lang` 属性の形式                              |

```yaml
build:
  quality:
    image_alt: true
    link_text: true
    table_headers: true
    dates: true
    heading: warn # warn（既定）| error | false
    lang_mixing: true
    # mark_lint:       # sorane-render --lint-json 連携（オプトイン）
    #   enabled: true
    #   profile: gov-accessible   # gov-accessible | agent-skill | madr | standards
    #   fail_on_errors: false
    #   verify_decisions: false
```

`image_alt` などを `false` にすると該当チェックを省略します。

## セキュリティ設定（`build.security`）

HTML サニタイズ、`_headers` の CSP プロファイル、リダイレクト・リンクスキーム検査を制御します。`preset: gov` では厳格な既定値がまとめて適用されます。

```yaml
build:
  security:
    strict_html: true # iframe/embed/object を除外（既定 true）
    allow_embeds: false # strict_html: false 時のみ有効
    search_snippet_only: false # true で search-index.json から本文全文を除外
    redirect_same_origin: false # リダイレクト先を site.base_url と同一オリジンに限定
    allow_custom_binaries: true # sorane.yaml での外部バイナリパス上書き許可（gov は false）
    emit_security_headers: true # dist/_headers に CSP 等を出力（既定 true）
    csp_profile: standard # standard | strict（gov は strict）
    link_scheme_check: warn # warn | error | false（gov は error）
```

## 多言語（i18n）

`site.i18n` でロケール別のコンテンツパスと `hreflang` を出力します。

```yaml
site:
  lang: ja
  base_url: https://www.example.go.jp/
  i18n:
    default: ja
    locales:
      en:
        lang: en
        path_prefix: en
```

- **既定ロケール** … `content/` 直下（例: `content/about.md` → `about.html`）
- **その他** … `content/{path_prefix}/` に同じ相対パスを置く（例: `content/en/about.md` → `en/about.html`）
- ファイル名が異なる場合は frontmatter の `translation_key` で翻訳ペアをグループ化
- ページごとの `lang` frontmatter で `<html lang>` を上書き可能
- アーカイブ・タグ・ページネーションはロケール別（例: `en/archive/index.html`, `en/tag/slug.html`）
- `validate --json` の `i18n` category で `translation_key` の欠落・不整合を warning

詳細: [design/i18n.md](https://github.com/sorane-dev/sites/blob/main/design/i18n.md)

## 緊急バナー

サイト全体のお知らせを全ページのヘッダー直前に表示します（`role="alert"`）。

```yaml
site:
  emergency:
    message: ただいまメンテナンス中です。
    severity: warning # info | warning | emergency
    href: https://status.example.go.jp/
    link_text: 状況ページ
    locales:
      en:
        message: Scheduled maintenance in progress.
        href: https://status.example.go.jp/en
        link_text: Status page
```

`message` を省略または空にするとバナーは出ません。`locales` のキーは `site.i18n.locales` の ID と一致させます。

## 改訂履歴

記事 frontmatter の `revisions` でページ下部に更新履歴テーブルを出せます。

```yaml
revisions:
  - date: 2025-06-15
    summary: 誤字を修正
  - date: 2025-06-01
    summary: 初版公開
```

`validate --json` の `revision` category は配列形式・日付・要約・新しい順を warning で確認します（`note` / `updated` はエイリアス可）。

## Cloudflare ホスティング

Pages デプロイ向けの運用メタをビルドに含めます（HTML にトラッキング JS は埋め込みません）。

```yaml
site:
  hosting:
    provider: cloudflare
    cloudflare:
      pages_project: my-site
      zone_name: www.example.go.jp
      web_analytics: true
      logpush:
        destination: r2
        r2_bucket: my-site-access-logs
        exclude_paths:
          - /assets/search/lib/
```

| 項目                        | 用途                                                                                                                                                                             |
| --------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `web_analytics: true`       | **Pages Web Analytics**（Workers & Pages → Metrics → Enable）の運用メモ。無料で PV 等が取れるが、デプロイ時に Cloudflare がビーコンを注入する（空音は Markdown/HTML に書かない） |
| （参考）ゾーン HTTP Traffic | エッジの Requests / Unique visitors は無料。Page views・Visits の詳細は **Pro 以上**（ダッシュボードの Upgrade 表示はこちら）                                                    |
| `logpush`                   | 監査向け生ログを R2 に保存（任意・解析だけなら不要）                                                                                                                             |

`sorane build` で `dist/ops/cloudflare.json` と `llms.txt` の Access logs 節が出力されます。`logpush.exclude_paths` は `site.findability.disallow` とマージされます。

### Google Analytics（GA4・任意）

公開静的ページで GA4 を有効にする場合は `site.google_analytics_id` を指定します。ビルド時にタグのオリジンと初期化スクリプトのハッシュが `_headers` の CSP に自動反映され、プレビューおよび下書きビルドではタグを出力しません。

```yaml
site:
  google_analytics_id: G-XXXXXXXXXX
```

## 404 ページ

ビルドは常に `404.html` を `out_dir` 直下に出力します。`content/404.md` で本文をカスタムできます（詳細は [デプロイ](deployment.html)）。

## ブログ機能

```yaml
build:
  blog:
    page_size: 50
    index_archive_limit: 15
    featured_mode: excerpt # excerpt | full | off
    excerpt_length: 400
    archives: false # 既定（preset: okf-site で true）
    tags: false
```

`preset: okf-site` または `gov` では `archives` / `tags` が `true` になります。

## フォントサブセット

ページごとに WOFF2 サブセットを埋め込みます（bunsen WASM）。

```yaml
fonts:
  enabled: true
  cache_dir: .sorane/cache/fonts
  skip_key: noFontEmbedding
  roles:
    body: ["Noto Sans JP"]
  sources:
    "Noto Sans JP":
      source: assets/fonts/NotoSansJP-VF.ttf
      weight: "100 900"
```

frontmatter で `noFontEmbedding: true` を指定したページはシステムフォントを使います。

## 検索

標準は SQLite FTS5 によるキーワード検索です。モデル不要で軽量です。

```yaml
search:
  index: .sorane/index.db
  webmcp: false # true またはオブジェクトで実験的な WebMCP ツールを公開
  ai_answer: false # true または { max_sources: 5, query_expansion: true } でブラウザ内蔵 Web Prompt API 要約を有効化
```

### 検索 UI（ヘッダー vs 専用ページ）

|      | ヘッダー検索                                  | `content/search.md`（`view: search`）       |
| ---- | --------------------------------------------- | ------------------------------------------- |
| いつ | `sorane index` 後、全ページ（専用ページ除く） | コンテンツがある限り常に `search.html`      |
| UI   | コンパクト（種別 facet なし）                 | フル UI（記事 / dataset / FAQ… の facet）   |
| 用途 | どのページからでもさっと検索                  | 絞り込み・説明文・`SearchAction` の安定 URL |

`view: search` の記事があるか、ローカル検索インデックスが存在するとき、検索アセット（`search-index.json` 等）を dist に出力します。`sorane index` を実行したサイトはヘッダー検索を有効にし、ビルド時に現在のコンテンツから検索データを作ります。小さなブログは `search.md` を省略してヘッダー検索のみでも構いません。open-data / 行政向けでは専用ページを残すのが一般的です。

### WebMCP（実験的）

`search.webmcp: true` にすると、検索 UI があるページで、対応ブラウザのエージェントに `search_site` ツールを公開します。既定は `false` で、プリセットでは自動的に有効になりません。空音の製品サイトでは試験的に有効にしています。

ツールは既存の公開検索インデックスを使い、人間の検索と同じ結果を画面に表示します。バックエンドや AI モデルの追加は不要です。WebMCP が使えないブラウザでも通常の検索を利用できます。

| 入力                               | 用途                                                                             |
| ---------------------------------- | -------------------------------------------------------------------------------- |
| `query`                            | 必須。空白だけの文字列を除く、1〜512 文字の検索キーワード                        |
| `type`                             | 任意。`article` / `dataset` / `reference` / `glossary` / `glossary-term` / `faq` |
| `source`                           | 任意。`ai-generated` / `human` / `disclosed`                                     |
| `limit`                            | 任意。1〜20 の整数。既定 10。見出し単位の検索結果数                              |
| `tags`                             | 任意。タグの配列（最大 10 個、各 64 文字）。すべてのタグを持つページに絞る       |
| `lang`                             | 任意。`ja` / `en` などの言語コードと完全一致                                     |
| `updated_after` / `updated_before` | 任意。`YYYY-MM-DD` の更新日範囲（両端を含む）。日付のないページは除外            |

`type` / `source` は省略または空文字列で絞り込みを解除します。ツールを呼ぶたびに適用し、専用ページでは選択欄、ヘッダーでは検索結果の状態表示に反映します。

応答は `query`、適用した `type` / `source`、返した件数 `count`、`results` のオブジェクトです。各結果にはタイトル `title`、絶対 URL `url`（見出しがあればアンカー付き）、見出し `heading`、抜粋 `snippet`、種別 `doc_type`、ソースパス `source`、スコア `score` が含まれます。開示情報がある場合は `digital_source_type` も返します。該当なしは空配列、索引の読み込み失敗や不正な入力は呼び出しエラーになります。

本番ビルドで除外した下書きは検索対象に入りません。`build.security.search_snippet_only` を有効にしたサイトでは、ツールも同じ抜粋用インデックスを使います。

タグ・言語・更新日は専用検索ページの「詳しい絞り込み」にも反映します。検索は Unicode NFKC、英字の大小、ひらがな／カタカナを正規化します。日本語の同義語や漢字の読みの変換は行いません。結果には利用可能な `tags`、`lang`、`updated` も含めます。更新日はコンテンツの `updated`、なければ `timestamp` を使い、ビルド時刻で補いません。

### WebMCP の追加ツール

`true` は検索だけを公開します。追加機能はオブジェクトで個別に有効化できます。各項目の既定は `false` です。

```yaml
search:
  webmcp:
    read_page: true
    datasets: true
    knowledge_packs: true
    contact: true
```

| ツール               | 入力と応答                                                                                                                                                                                                                           |
| -------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `read_page`          | 必須 `url`、任意 `section`（見出しアンカー）。本文または指定節、`toc`、公開日 `timestamp`、更新日 `updated`、出典 `sources`、検証履歴 `verified`、生成情報 `generated`、利用可能な AI 開示を返す。URL のフラグメントでも節を指定可能 |
| `get_dataset`        | 必須 `url`。データセットの配布 URL、形式、MIME 型、サイズ、チェックサム、ライセンス、発行者を返す。ファイル自体は取得しない                                                                                                          |
| `get_knowledge_pack` | 任意 `url`。生成済み OKFC のダウンロード URL、収録ページ・種別・タグ・言語を返す。ページを指定すると、そのページを収録するパックだけを小さい順に提示                                                                                 |
| `prepare_contact`    | 必須 `fields`（フィールド名と文字列のオブジェクト）、任意 `overwrite`。表示中の問い合わせフォームに下書きを入力する。既存の値の上書きは既定で拒否し、送信は利用者が行う                                                              |

読み取り系の URL は検索結果から渡せます。サイト内の公開ページだけを対象とし、未公開ページや別オリジンは拒否します。取得結果はページ内にも表示します。`get_knowledge_pack` の利用には `build.outputs.okfc: true` が必要です。パックが未生成の場合は空配列を返します。

`read_page: true` を有効にすると、トップページからも `find_passages` でサイト全体の公開本文を検索できます。既定では Knowledge IR の段落を使い、`mark_chunks_dir` に対応ファイルがあるページは soraneMark の段落を優先します。重複ページなどはフロントマターの `webmcp_passages: false` で段落検索の対象外にできます。

追加データは公開対象の Knowledge IR から `assets/webmcp-content.json` に生成します。**本文の公開には `read_page: true` が必要です。** `search_snippet_only: true` でもこの明示設定を行うと、別 JSON に本文を含めます。抜粋だけを公開したいサイトでは `read_page` を有効にしないでください。`datasets` / `knowledge_packs` だけでは本文を含めません。AI 開示は `build.ai_disclosure.machine_readable` に従います。

問い合わせ補助は、フォームまたはその親要素に `data-webmcp-contact` を付けて利用します。編集可能な表示中の text / email / tel / url 入力欄と textarea だけを扱い、隠し項目、ログイン、送信処理には触れません。動的にフォームが現れると登録し、消えると解除します。空音の製品サイトでは Kototoi の埋め込み先をマークし、ログイン後の新規問い合わせフォームで利用できます。

WebMCP は変更のあるドラフト仕様です。現在は `document.modelContext.registerTool()` を使います。手元で試す場合は Chrome の `chrome://flags/#enable-webmcp-testing` を有効にし、対応エージェントまたはツール検査機能で `search_site` を呼び出してください。[Chrome 公式ガイド](https://developer.chrome.com/docs/ai/webmcp)

## 図表

Markdown のコードフェンスで図を書けます。ソースは `.md` 代替ファイルと OKF バンドルにそのまま残ります。

既定は `build.diagrams.enabled: false`（`preset: okf-site` で `true`）。有効化時は `mermaid` パッケージが必要です（client モード）。`native: true` を有効にすると `sorane-render`（`SORANE_MARKUP_BIN`）でネイティブフェンスを描画し、`assets/sorane-mark.css` を同梱してクライアント側 Mermaid アセットのコピーを抑止します。

```yaml
build:
  diagrams:
    enabled: true
    # native: true
    # theme: light             # "light" / "dark" / プロジェクト内 YAML パス
    # no_config: true          # 既定 true（親ディレクトリの sorane-mark.toml を無視）
    # gov_xml:                 # sorane-xml（SORANE_XML_BIN）による公文書 XML フェンス描画
    #   enabled: true
    #   views_dir: views       # 任意の xml_view v2 JSON 定義ディレクトリ（sorane validate で検証）
    mermaid:
      mode: client # client | build | off
      mmdc: mmdc # mermaid.mode: build 時の CLI（既定は @mermaid-js/mermaid-cli）
```

- ` ```mermaid ` … `mode: client`（既定）ではクライアント描画（`sorane-mermaid-loader.mjs` を条件付き読み込み）
- `mermaid.mode: build` … `@mermaid-js/mermaid-cli`（mmdc + Chromium）でビルド時 SVG（`assets/diagrams/mermaid/{hash}.svg`）。クライアント loader は不要
- `gov_xml` … `gov-xml` / `egov-xml` / `egov-law-xml` / `akn-xml` / `etax` / `tax-cert` / `etax-poa` / `crs-xml` / `cbcr-xml` / `jp-clins` / `e2b-r3` / `pmda-icsr` / `seijishikin` / `shakensho-xml` / `sdmx-xml` / `eegs-xml` / `nenkin-xml` / `jp-pint` / `cii-xml` / `eforms-xml` / `dcndl` / `moj-touki` / `moj-map` / `edinet-xbrl` / `ixbrl` / `pmda-xml` / `plateau-gml` / `gsi-gml` / `landxml` / `boring-xml` / `cyclonedx-xml` / `spdx-xml` / `jats-xml` / `dcat-xml` / `saml-xml` / `jma-xml` 等の 122 言語と `views_dir` で定義した独自 `fence_languages` をビルド時に静的 HTML・SVG へ変換し、`assets/sorane-mark.css` を同梱します（`layout=table|svg|markdown|source`、`source=full` 対応。XSLT `layout=form` の sandbox `<iframe>` 出力は `build.security.strict_html: false` かつ `allow_embeds: true` 時のみ有効、それ以外は `layout=table` へフォールバック）
- `alt="..."` を info string に付けるか、`%% alt: 説明` コメントで代替テキストを指定
- client モードではブラウザー描画、build モードでは mmdc による静的 SVG

詳細と例は [図表](diagrams.html) を参照してください。`sorane validate` は alt 欠落の図表フェンスを warning で報告し、`gov_xml.views_dir` / `views` 指定時は `sorane-xml validate-view` でビュー定義を検証します。

## 公文書 XML / ZIP ビューア（WebAssembly）

ページのフロントマターに `view: gov-xml-viewer` を指定すると、同梱の `@sorane/xml` v1.1.0 WebAssembly を用いた **完全ローカル処理（サーバー送信なし）の公文書 XML / ZIP ビューア** を静的ページとして生成します（ライブデモ: [公文書 XML ビューア](xml-viewer.html) / 単体オフライン版: [viewer.html](static/viewer.html)）。

```yaml
---
type: article
title: 公文書 XML ビューア
description: e-Gov・e-Tax・法務局地図 XML・EDINET XBRL・インボイス等の公文書 XML / ZIP をブラウザ内だけで閲覧できます。
view: gov-xml-viewer
---
```

任意で `sorane.yaml` に `build.viewer.gov_xml` を指定すると、サイト独自の `xml_view` v2 JSON 定義を `assets/gov-xml-viewer/views.json` として事前同梱したり、Strict-CSP 分割配備版（`viewer-strict`）・署名付き XSL / `xml_view` カタログ（SHA-384 SRI `manifest.json`）・文泉明朝静的 WOFF2 チャンク（`bunsen-manifest.json`）を一括配備できます。

```yaml
build:
  viewer:
    gov_xml:
      views_dir: views # 任意の xml_view v2 JSON ディレクトリを事前同梱
      # help_url: xml-viewer-help.html  # 使い方・サンプル案内ページへのリンク（相対パスまたは https://）
      # authenticity_help_url: viewer-authenticity.html  # 真正性検証の解説ページへのリンク
      # docs_url: https://docs.sorane.dev/  # Office 形式ドロップ時の案内先（false で無効）
      # wasm_dir: custom-wasm           # プロジェクト内の独自 Wasm ディレクトリで上書き（既定は optional な @sorane/xml-viewer-assets）
      # emit_schemas: true              # 公式 Draft 2020-12 JSON Schema 9 本を dist/schemas/ へ出力（CORS 付き）
      # xsl_catalog:                    # 静的 .xsl / xml_view v2 カタログ（SHA-384 SRI manifest.json 自動生成）
      #   source_dir: xml-catalog
      #   out_dir: api/xsl-catalog
      # font_bundle:                    # 文泉明朝 WOFF2 チャンク群（SHA-384 照合＆自動補完）
      #   source_dir: fonts-bunsen
      #   out_dir: fonts/bunsen
      # strict_viewer:                  # Strict-CSP 分割版 viewer-strict（'unsafe-inline' ゼロ）配備＆ _headers 自動生成
      #   source_dir: vendor/viewer-strict
      #   mount_path: viewer-strict
      #   revocation_proxy: /api/revocation   # 任意（public-worker のオプトイン環境変数設定時に応答）
      #   tsa_proxy: /api/tsa                 # 任意（ハッシュ限定 RFC 3161 TSA プロキシ）
      #   embed_parent_origin: https://portal.example.go.jp  # 任意（frame-ancestors 限定許可）
```

ビューアページが存在する場合のみ `dist/assets/gov-xml-viewer/` と `assets/sorane-mark.css` が出力され、`dist/_headers` には **ビューアページのパス限定** で `! Content-Security-Policy` による専用 CSP（`'wasm-unsafe-eval'`・`connect-src 'self'`・`frame-src 'self' blob:`）が付与されます。`strict_viewer` を有効にした上でページの frontmatter に `embed_mode: strict-embed` を指定すると、そのページは同一オリジンの `<iframe>` 経由で `'unsafe-inline'` ゼロの分割版 `viewer-strict` を埋め込み、`_headers` 側でも `frame-ancestors 'self'` と `X-Frame-Options: SAMEORIGIN` を自動設定します。文泉明朝フォントの静的チャンク分割は `node scripts/build-font-bundle.ts --from-font BunsenMincho-VF.otc --out-dir fonts-bunsen` で生成でき、既定の `--strategy jis-tiered` により JIS X 0208 第1水準漢字（2,965 字）を単一のキャッシュ可能チャンクに集約します（`cmap` format 14 の IVS 異体字まで保持したい場合は `--subsetter hb-subset` または `pyftsubset` を指定してください）。また `static/viewer.html` またはルート `viewer.html` に公式の単体オフライン `viewer.html` を配置した場合も、該当パス限定で厳格なオフライン CSP（`default-src 'none'; connect-src 'none'; worker-src blob:; script-src 'unsafe-inline' 'wasm-unsafe-eval'`）が自動付与され、他ページの厳格な CSP には影響しません。

## AI 開示

`profile: sorane-okf/0.2` と frontmatter で IPTC / schema.org 準拠の開示ができます。詳細は [AI 開示](ai-disclosure.html) を参照してください。

## 静的画像 IPTC XMP

```yaml
build:
  image_metadata:
    enabled: false
    exiftool: exiftool
    manifest: asset-provenance.yaml # content/ からの相対（既定）
```

`content/asset-provenance.yaml` と組み合わせて `static/` 内の JPEG/PNG/WebP に IPTC Extension XMP を埋め込みます。詳細は [AI 開示](ai-disclosure.html) を参照してください。

## 静的画像 C2PA

```yaml
build:
  c2pa:
    enabled: false
    embed: true
    binary: c2patool
```

`content/asset-provenance.yaml` と組み合わせて `static/` 内の JPEG/PNG に署名します。`sorane build --skip-c2pa` で CI スナップショット向けに署名を省略できます。
