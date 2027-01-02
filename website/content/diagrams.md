---
type: article
title: 図表・soraneMark・公文書 XML
profile: sorane-okf/0.1
excludeFromList: true
---

空音では Markdown のコードフェンスで図表や構造化ブロックを記述します。ソースは常に Markdown と OKF バンドルに残り、HTML 表示では設定したレンダラーが描画します。

図には `alt` を指定してください。フェンスの info string に書く方法と、本文に `%% alt:` コメントを加える方法があります。

```mermaid alt="AI 開示のデータフロー"
flowchart LR
  FM[YAML frontmatter] --> PARSE[parseAiDisclosure]
  PARSE --> JSONLD[BlogPosting JSON-LD]
  PARSE --> HTML[EU バッジ]
  JSONLD --> AGENTS[エージェント]
  HTML --> HUMAN[読者]
```

```mermaid
%% alt: ビルドパイプライン
sequenceDiagram
  participant MD as content/*.md
  participant BUILD as runBuild
  participant DIST as dist/
  MD->>BUILD: parse + render
  BUILD->>DIST: HTML + diagram assets
```

## Mermaid の表示モード

既定の `client` モードはブラウザーで描画します。Mermaid のアセットはページ内に図がある場合だけ出力されます。

```yaml
build:
  diagrams:
    enabled: true
    mermaid:
      mode: client
```

`mode: build` を選ぶと `@mermaid-js/mermaid-cli`（`mmdc`）でビルド時に SVG を生成します。CI では Chromium が必要です。

```yaml
build:
  diagrams:
    enabled: true
    mermaid:
      mode: build
```

`mode: off` を選ぶと Mermaid フェンスはそのままコードブロックとして出力されます。

## soraneMark ネイティブフェンス

[soraneMark](https://github.com/sorane-dev/mark)（`sorane-render` v0.11.0+ / 環境変数 `SORANE_MARKUP_BIN`）を導入し `native: true` を有効にすると、プロンプト・パケット図・構造化データプレビュー・セキュリティコールアウト等の対応フェンスをビルド時に静的 HTML / SVG へ変換できます。

```yaml
build:
  diagrams:
    enabled: true
    native: true
    # theme: light                       # "light" / "dark" / プロジェクト内 YAML パス
    # theme_tokens_css: tokens/dads.css  # YAML テーマ指定時のみ
    # no_config: true                    # 既定 true（親ディレクトリの sorane-mark.toml を無視）
```

- ビルド時に `assets/sorane-mark.css` を自動出力・リンクします（`templates/default/assets/sorane-mark.css` で上書き可能、`design_system` のトークンも `--sm-*` へ自動マッピング）
- `native: true` のときはクライアント側 Mermaid アセットのコピーとローダー出力を抑止し、ブラウザへ描画ランタイムを送りません

## 公文書・構造化 XML フェンス（`sorane-xml`）

`build.diagrams.gov_xml` を有効にすると、`sorane-xml` v0.14.0+（`SORANE_XML_BIN`、旧 `SORANE_GOV_XML_BIN` 互換）を使って 73 の組み込み XML 言語フェンス（`gov-xml`, `egov-xml`, `egov-law-xml`, `etax`, `eltax`, `tax-cert`, `etax-poa`, `jp-clins`, `seijishikin`, `political-funds`, `shakensho-xml`, `sdmx-xml`, `estat-xml`, `nenkin-xml`, `hellowork-xml`, `shaho-xml`, `moj-touki`, `moj-map`, `edinet-xbrl`, `ixbrl`, `pmda-xml`, `jp-pint`, `peppol-ubl`, `iso20022`, `jma-xml`, `plateau-gml`, `gsi-gml`, `landxml`, `boring-xml`, `cyclonedx-xml`, `spdx-xml`, `jats-xml`, `dcat-xml`, `saml-xml` 等）および `views_dir` で定義した独自 `xml_view` 言語をビルド時に静的 HTML / SVG へ描画します。

```yaml
build:
  diagrams:
    enabled: true
    gov_xml:
      enabled: true
      views_dir: views   # 任意の xml_view v2 JSON 定義（sorane validate で検証）
```

ブラウザ上でファイルをドロップして閲覧する対話型ビューアについては [公文書 XML ビューア](xml-viewer.html) を、詳細なオプションは [設定（図表）](configuration.html#図表) と [デプロイ](deployment.html) を参照してください。
