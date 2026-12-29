---
type: article
title: WASM ビューアの真正性と Blob 検証の仕組み
description: soraneSites 上で公文書 XML ビューア・PDF ビューア・ibisOffice 等の WebAssembly ビューアを呼び出し、機密 Blob を安全に解析・受け渡しするための 4 層検証モデルを解説します。
profile: sorane-okf/0.1
---

公文書 XML / ZIP や PDF、Office 文書をブラウザ内の WebAssembly（WASM）でローカル処理する場合、**「原本をサーバーへ送らないこと」だけでは不十分**です。もし配信経路やビルド工程でビューアの JS / WASM バイナリ自体が差し替えられていれば、機密 Blob を偽のビューアへ渡してしまうリスクが残ります。

このページでは、**公文書ビューア**（`@sorane/xml`）に実装されたビューア真正性検証の仕組みと、今後の **PDF ビューア**（`@sorane/pdf`）・**ibisOffice** を含む共通アーキテクチャを分かりやすく解説します。

> **この解説文書そのものをビューアのサンプルとして体験できます**
> - [公文書 XML ビューア (`xml-viewer.html`)](xml-viewer.html) を開き、サンプルボタン **「解説サンプル: ビューア真正性・Blob 検証の仕組み (XML + XSLT)」** をクリックすると、この仕組みを構造化ビュー・XSLT 様式プレビュー・Markdown・JSON IR として閲覧できます。
> - Strict-CSP 分割版で試す場合は [サンプル XML (`sorane-viewer-authenticity-guide.xml`)](static/samples/sorane-viewer-authenticity-guide.xml) をダウンロードし、[Strict-CSP ビューア (`xml-viewer-strict.html`)](xml-viewer-strict.html) へドロップしてください（SHA-384 検証済みの `/api/xsl-catalog/manifest.json` から様式が自動適用されます）。

## 1. 何を防ぎ、どこまでをブラウザで証明できるか

偽の安心感を避けるため、脅威を 4 つに分類して対策の境界を明確にしています。

| 脅威 | 想定シナリオ | 担保手段 |
|---|---|---|
| **T1: ビルド時・依存改ざん** | 依存パッケージや `viewer-strict` バンドルの一部が差し替わる | `sorane.yaml` のハッシュピン留め（`expected_manifest_sha384` / `approved_sums_sha256`）と `sorane validate` / `build` 時の fail-closed 照合 |
| **T2: 配信経路での部分差し替え** | HTML は正規だが、CDN やキャッシュ上で `.wasm` や `loader.mjs` だけ改ざんされる | HTML の `link` / `script` 要素への SHA-384 SRI からマニフェスト・JS・WASM を連鎖検証し、検証済みバイト列から `WebAssembly.compile()` したモジュールのみを実行 |
| **T3: ホストページ自体の侵害** | サイト本体の HTML 自体が書き換えられる | ホスト内 JS だけでは防げないため、外部検証ツール（`verify.mjs`）による配備照合と、手元でハッシュを確認できる [単体オフラインビューア (`static/viewer.html`)](static/viewer.html) を併用 |
| **T4: Blob 受け渡し時の漏洩・すり替え** | 未検証ビューアへ Blob を渡す／解析結果と入力の取り違えが起きる | 検証完了まで入力を遮断する **Pre-handoff Gate**、入力 Blob の SHA-384 紐付け、厳格な `connect-src` による外部送信遮断 |

> **クロスオリジン iframe に関する重要な前提**:  
> 別オリジンの `iframe` が `postMessage` で「自分の WASM ハッシュは一致しています」と**自己申告**しても、その相手オリジン自体が侵害されていれば偽の応答を返せます。そのため、公文書・PDF のようなビューアは **「ホスト側でバイト列を検証してから実行する」** 方式を採用し、WebGPU / OPFS / IndexedDB を必要とする `ibisOffice` 等の独立アプリでは **独立配備の外形検証＋ハンドシェイク＋サーバ側再検証** を組み合わせて担保します。

## 2. 4 層検証アーキテクチャの全体像

```mermaid
flowchart TD
  A["Layer 1: ビルド時マニフェスト生成・ピン留め (sorane validate / build)"] --> B["Layer 2: HTML SRI → マニフェスト → WASM 検証 (fetch integrity + SubtleCrypto SHA-384)"]
  B --> C["WebAssembly.compile(verifiedBytes)"]
  C --> D{"Layer 3: Pre-handoff Gate (全アセット一致？)"}
  D -- "一致" --> E["Blob の SHA-384 を計算し検証済み WASM でのみ解析・受け渡し"]
  D -- "不一致" --> F["Fail-Closed: ドロップゾーンと Blob 受け渡しを全面遮断"]
  E --> G["Layer 4: UI 検証バッジ表示・外部 verify / オフライン HTML との併用"]
```

### Layer 1: 統一マニフェスト（`sorane-viewer-manifest/1`）とビルド時ピン留め

CNSA 2.0 準拠の **SHA-384** を主軸に（`SHA256SUMS.txt` 互換のため SHA-256 も併記）、ビューアを構成するすべてのファイルのハッシュをマニフェストへ記録します。

- 内蔵公文書ビューアでは `assets/gov-xml-viewer/viewer-manifest.json` を自動生成します。
- Strict-CSP 分割版（`strict_viewer`）では、上流バンドルの `manifest.json` と `SHA256SUMS.txt` の全エントリをビルド前・`sorane validate` 時に実ファイルと照合し、配備後の `site-viewer-manifest.json`（改変前後の `index.html` ハッシュを双方記録）を出力します。

### Layer 2: Verified Bootstrap Chain（実行時 SHA-384 検証）

HTML の `script` 要素への `integrity="sha384-..."`（SRI）だけでは、スクリプト内から動的 `import()` されるファイルや `fetch()` される `.wasm` バイナリは保護されません。

公文書ビューアでは以下の連鎖検証を実行します。

1. HTML が `gov-xml-viewer.css`・`gov-xml-viewer.mjs` を **SHA-384 SRI** 付きで読み込み、`data-manifest-integrity` にマニフェストの期待ハッシュを埋め込みます。
2. 起動時に `viewer-manifest.json` を `fetch(..., { integrity, credentials: "same-origin", redirect: "error" })` で取得し、Web Crypto API（`crypto.subtle.digest("SHA-384", ...)`）でも二重検証します。
3. マニフェストに記載された `wasm/loader.mjs`・`sorane_xml.js`・`sorane_xml_bg.wasm`・`views.json` をそれぞれ SHA-384 検証し、`.wasm` は検証済みバイト列から `WebAssembly.compile()` した `WebAssembly.Module` のみを初期化します。

### Layer 3: Pre-handoff Gate と Blob ダイジェスト紐付け

- 検証が完了するまで（または不整合を検知した場合）、ファイルのドロップ・選択・サンプル実行・`strict-embed` iframe への Blob 送信を遮断します（**fail-closed**）。
- 検証を通過すると、画面上部に **「ビューア検証済 (`sha384-...`)」** バッジが表示され、解析した各文書には **入力 Blob の SHA-384** と **検証済み WASM の SHA-384** が紐付けられます。

### Layer 4: 独立検証とオフライン単体 HTML

サイト本体（HTML）自体の侵害まで想定する最高保証の運用では、ブラウザ内スクリプトの検証に加えて以下を併用してください。

- **外部検証**: 公開サイトから配信されている `viewer-strict` ファイル群とヘッダを外部スクリプト（`deployment/viewer/verify.mjs` 等）で承認済み `SHA256SUMS.txt` と照合する。
- **オフライン単体 HTML**: [単体オフラインビューア (`static/viewer.html`)](static/viewer.html) をローカル保存し、端末側で SHA-256 を確認したうえで `connect-src 'none'` 環境で開く。

## 3. `sorane.yaml` での設定例

サイト運営者は `sorane.yaml` に上流リリースのハッシュをピン留めし、ビューアの検証バッジ横にこの解説ページへのヘルプリンクを表示できます。

```yaml
build:
  viewer:
    gov_xml:
      enabled: true
      authenticity_help_url: viewer-authenticity.html
      strict_viewer:
        source_dir: vendor/viewer-strict
        mount_path: viewer-strict
        expected_manifest_sha384: sha384-<64文字のBase64ダイジェスト>
        approved_sums_sha256: <64文字のSHA-256 HEXダイジェスト>
```

ピン留めしたハッシュとバンドル実体が 1 バイトでも異なると、`sorane validate` は `severity: "error"` を返し、`sorane build` は `dist/` へ書き出す前に即座に停止します。

## 4. 関連ページ

- [公文書 XML ビューア（標準組み込み・サンプル体験）](xml-viewer.html)
- [公文書 XML ビューア（Strict-CSP 分割版）](xml-viewer-strict.html)
- [サプライチェーン・リリース検証](supply-chain.html)
- [設定リファレンス](configuration.html)
