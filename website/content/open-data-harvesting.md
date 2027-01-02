---

type: article
title: Open Data Portal 連携
profile: sorane-okf/0.1
excludeFromList: true
---

空音の静的サイトは **単一オリジンのデータカタログ** として機能します。全国ポータル（[data.europa.eu](https://data.europa.eu)）や CKAN インスタンスへ載せるには、ビルド成果物を **外部ハーベスターが取り込める形** にしておきます。

## 空音が出すファイル

| ファイル                  | 用途                                                                                             |
| ------------------------- | ------------------------------------------------------------------------------------------------ |
| `catalog.jsonld`          | schema.org カタログ（全ページ）                                                                  |
| `catalog-dcat.jsonld`     | DCAT-AP 3.0 形状の JSON-LD（`type: dataset` のみ、opt-in）                                       |
| `catalog-dcat.ttl`        | DCAT-AP 3.0 W3C Turtle 1.1（`dcat_catalog: true` 時に既定で併設、`dcat_turtle: false` で抑止可） |
| `datapackage.json`        | Frictionless Data Package v2（`datapackage: true` 時）                                           |
| `csvw/*-metadata.json`    | W3C CSV on the Web テーブルスキーマ（`csvw: true` 時）                                           |
| `policy.odrl.jsonld`      | W3C ODRL 2.2 利用条件オファー（`site.usage_policy` 設定時）                                      |
| `.well-known/tdmrep.json` | W3C TDM Reservation Protocol（`site.usage_policy` 設定時）                                       |
| `*.html` / `*.md`         | 人間・エージェント向けランディング（`<link rel="alternate">` で DCAT / ODRL へ誘導）             |
| `llms.txt`                | サイト全体の機械可読ガイド                                                                       |

DCAT カタログを有効にする:

```yaml
site:
  open_data:
    dcat_catalog: true
```

例: [examples/open-data](https://github.com/sorane-dev/sites/tree/main/examples/open-data)

## CKAN への手動取り込み

空音は CKAN API や Solr を実装しません。運用者が **CKAN のデータセット UI** でメタデータを登録し、`distributions[].accessURL` を空音の静的ファイル URL に合わせます。

| CKAN フィールド | 空音 OKF / ビルド                                                  |
| --------------- | ------------------------------------------------------------------ |
| Title           | frontmatter `title`                                                |
| Description     | `description`                                                      |
| License         | `license`（SPDX 推奨）                                             |
| Tags            | `tags` + `theme:`（dataset 検索タグ）                              |
| Organization    | `publisher.name`（サイト単位; CKAN Organization は手動で対応付け） |
| Resource name   | `distributions[].title`                                            |
| Resource format | `distributions[].format`（`text/csv` 等）                          |
| Resource URL    | `distributions[].accessURL`（`static/` 配下の絶対 URL）            |

**手順（概要）**

1. `sorane build` で `dist/` を公開（HTTPS 必須）。
2. `catalog-dcat.jsonld` を開き、対象 dataset の `dct:title` / `dct:description` / `dcat:distribution` を確認。
3. CKAN で新規 Dataset を作成し、上表どおりフィールドを転記。
4. 各 Resource の URL を `accessURL` と一致させる（CSV は `static/data/…` など）。
5. 更新時は `updated` frontmatter と `catalog-dcat.jsonld` の `dct:modified` を揃え、CKAN 側も再公開。

## data.europa.eu 品質チェックリスト（対応表）

[data.europa.eu](https://data.europa.eu) のハーベストは **DCAT-AP カタログフィード** を前提とします。空音単体はポータル準拠の RDF ストアではありませんが、`catalog-dcat.jsonld` とランディングページで次の項目を満たしやすくします。

| 品質観点                   | 空音での対応                                                                                                                                                           |
| -------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| データセットの発見可能性   | `catalog-dcat.jsonld` / `catalog-dcat.ttl` + HTML `<link rel="alternate">` + `llms.txt`                                                                                |
| タイトル・説明             | OKF `title` / `description` → DCAT `dct:title` / `dct:description`、`dcat:landingPage`                                                                                 |
| ライセンス・権利・利用方針 | `license` → `dct:license`（URI 推奨）、`rights` → `dct:rights`、`site.usage_policy` → `odrl:hasPolicy`                                                                 |
| 連絡窓口                   | `contactPoint` / `publisher.email` / `site.contact` → `dcat:contactPoint`（`vcard:Kind`）                                                                              |
| 配布形式の明示             | `distributions[].format` → `dcat:mediaType`、`conformsTo` → `dct:conformsTo`                                                                                           |
| ダウンロード URL・検証     | `distributions[].accessURL` → `dcat:downloadURL`、`checksum` → `spdx:checksum`（`spdx:Checksum`）                                                                      |
| 発行・更新日・更新頻度     | `timestamp` / `updated` → `dct:issued` / `dct:modified`、`accrualPeriodicity` → `dct:accrualPeriodicity`                                                               |
| テーマ・キーワード分類     | `theme` → `dcat:theme`（EU `data-theme` URI）、`tags` → `dcat:keyword`                                                                                                 |
| 機械可読メタデータ         | DCAT-AP 3.0 JSON-LD & W3C Turtle 1.1（`catalog-dcat.ttl`）、`datapackage.json`、CSVW                                                                                   |
| 系列・API・レコード・HVD   | `series` → `dcat:DatasetSeries`、`data_services` → `dcat:DataService`、`catalog_records` → `dcat:CatalogRecord`、`applicableLegislation` / `hvdCategory` → DCAT-AP HVD |
| 複数言語                   | `site.i18n` + `translation_key`（DCAT では `@language` 配列 / `@lang` リテラルへ統合）                                                                                 |
| API エンドポイント         | `data_services` 宣言および `distributions[].accessService`（実行自体は外部）                                                                                           |

**運用上の注意**

- 全国ポータルは通常 **組織の DCAT-AP フィード URL** を登録します。空音サイトの `catalog-dcat.jsonld` / `catalog-dcat.ttl` を登録するか、Workers または Cloudflare Pages Functions（`@sorane/core/pages-adapter`）の Content Negotiation（`Accept: text/turtle` 等）と公開承認時 Webhook / WebSub 通知を組み合わせて連携できます。
- SHACL 検証の完全自動保証はスコープ外です（[OKF 0.3 設計](https://github.com/sorane-dev/sites/blob/main/design/okf-profile-0.3-draft.md)）。

## Workers / Pages 連携チェックリスト

既存の Cloudflare Workers 版管理サイトを更新する場合は、デプロイ前に D1 マイグレーションを順番に適用してください。静的な Cloudflare Pages 単体で Content Negotiation と読み取り専用 `POST /_mcp` を使う場合は、`templates/cloudflare/functions/_middleware.ts` を配置します。

1. `0012_publish_webhooks.sql` — 公開 Webhook / WebSub ポリシーおよび配信アウトボックス（`publish_webhook_policy` / `publish_webhook_delivery`）を追加。
2. `0013_governance_summary.sql` — `build_job.governance_summary` 列を追加し、承認レビュー画面でプロトコル差分を表示。
3. `0014_webhook_audit_actions.sql` — `admin_operation.action` 制約に `webhook.set` / `webhook.remove` を許可。

設定項目と CLI 補助:

- `site.usage_policy` — サイト既定・パス別ルール・`research_exception`・`valid_from` / `valid_until`・`spatial`・`show_badge`。
- `site.mcp.enabled: true` — 公開 Workers 上で読み取り専用 MCP（`/_mcp`）と `Link: rel="service-desc"` / `llms.txt` 記載を有効化。
- `site.websub_hub` — `feed.xml` と `_headers` へ W3C WebSub `rel="hub"` リンクを出力。
- `sorane policy --cwd <dir> [--path <url>] [--json]` — 実効ポリシー・P0-1 クランプ状態・C2PA / IPTC マッピングを事前点検。

## 関連ドキュメント

- [OKF プロファイル](okf-profile.html) — `type: dataset` とビルド出力
- [設定（YAML）](configuration.html#オープンデータdcat-カタログ) — `site.open_data`
- [CLI リファレンス](cli.html) — `sorane build` / `sorane validate`
