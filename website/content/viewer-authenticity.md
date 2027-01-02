---

type: article
title: WASM ビューアの真正性と Blob 検証の仕組み
description: soraneSites 上で公文書ビューア（XML・ZIP・PDF 一体型）、独立 @sorane/pdf、および soraneDocs 等の WebAssembly ビューアを呼び出し、機密 Blob を安全に解析・受け渡しするための 4 層検証モデルを解説します。
profile: sorane-okf/0.1
---

公文書 XML / e-Gov ZIP や PDF、Office 文書をブラウザ内の WebAssembly（WASM）でローカル処理する場合、**「原本をサーバーへ送らないこと」だけでは不十分**です。もし配信経路やビルド工程でビューアの JS / WASM バイナリ自体が差し替えられていれば、機密 Blob を偽のビューアへ渡してしまうリスクが残ります。

このページでは、**Strict-CSP 公文書ビューア（XML・ZIP・PDF 一体型）** と **組み込み公文書ビューア** に実装されたビューア真正性検証の仕組み、独立 **`@sorane/pdf`** ローダー、および **`soraneDocs`（`sorane-dev/docs`）** との統合モデルを、[`sorane-mark`](https://github.com/sorane-dev/mark) の構造化仕様ブロック（STRIDE・決定表・状態遷移・CSP 監査・JSON Schema・適合マトリクス・トレーサビリティ）を用いて解説します。

> **この解説文書そのものをビューアのサンプルとして体験できます**
> - [公文書 XML ビューア (`xml-viewer.html`)](xml-viewer.html) を開き、サンプルボタン **「解説サンプル: ビューア真正性・Blob 検証の仕組み (XML + XSLT)」** をクリックすると、この仕組みを構造化ビュー・XSLT 様式プレビュー・Markdown・JSON IR として閲覧できます。
> - Strict-CSP 分割版で試す場合は [サンプル XML (`sorane-viewer-authenticity-guide.xml`)](static/samples/sorane-viewer-authenticity-guide.xml) をダウンロードし、[Strict-CSP ビューア (`xml-viewer-strict.html`)](xml-viewer-strict.html) へドロップしてください（SHA-384 検証済みの `/api/xsl-catalog/manifest.json` から様式が自動適用されます）。

## 1. 公文書ビューア・PDF ビューア・soraneDocs の関係

`sorane` エコシステムでは、文書形式と実行要件に応じて 3 つのビューア層が同じ SHA-384 検証モデルを共有します。

- **Strict-CSP 公文書ビューア（XML・ZIP・PDF 一体型）**: `@sorane/xml` の `viewer-strict` は `sorane-pdf` を内包した **単一の `sorane_xml_bg.wasm`** で動作し、XML・e-Gov ZIP に加えて **PDF（純 Rust SVG ページ描画・静的セキュリティ監査・CDR 無害化・PDF/A-3 埋込 XML 切替・PAdES 署名検証）** まで一体で処理します。組み込み版 `gov-xml-viewer` は XML / e-Gov ZIP をその場で開き、PDF がドロップされた場合は Strict-CSP 版または単体オフライン版へ案内します。
- **独立 PDF ローダー（`@sorane/pdf`）**: `sorane-xml` を介さず PDF 機能だけを組み込む用途（将来の `sorane studio` 等）向けに、同一の SHA-384 `wasmIntegrity` + `WebAssembly.compile` ゲートを提供します。
- **`soraneDocs`（`sorane-dev/docs`, `https://docs.sorane.dev/`）**: DOCX / XLSX / PPTX / 一太郎（JTD）/ Visio（VSDX）等を扱う WebGPU + WASM Office スイートです。`AGPL-3.0-only` のライセンス境界を守るため `soraneSites` とはコード依存を持たず、`MessageChannel` プロトコル越しに連携します（既存の `ibisoffice-host` プロトコル互換を維持）。

```conformance
title: ビューア種別ごとの対応形式・検証モデル適合一覧
items:
  - id: VIEWER-BUILTIN
    viewer: 組み込み gov-xml-viewer (soraneSites)
    formats: XML / e-Gov ZIP（PDF は Strict/単体版へ、Office は soraneDocs へ案内）
    model: Model A (Same-Origin Verified Bootstrap)
    integrity: HTML SRI → viewer-manifest.json → JS/WASM SHA-384 + WebAssembly.compile
    blob_binding: inputSha384 表示 + Pre-handoff Gate
  - id: VIEWER-STRICT
    viewer: Strict-CSP 公文書ビューア (viewer-strict / @sorane/xml)
    formats: XML / e-Gov ZIP / PDF（SVG 描画・CDR・PAdES 検証を単一 WASM で一体提供）
    model: Model A (Strict-CSP Worker + Embed Protocol v2)
    integrity: sorane.yaml ピン留め + 全 Worker 経路（PDF 描画含む）で SHA-384 強制
    blob_binding: MessageChannel + sessionNonce + input_sha384 + viewer_attestation
  - id: VIEWER-PDF
    viewer: 独立 @sorane/pdf ローダー (sorane-dev/pdf)
    formats: PDF（検査・SVG 描画・CDR・PDF/A-3・PAdES）
    model: Model A (Same-Origin Verified Bootstrap)
    integrity: wasmIntegrity (SHA-384) + verifyBytesSha384 + pre-compiled wasmModule
    blob_binding: ホスト側 Pre-handoff Gate と連携
  - id: VIEWER-DOCS
    viewer: soraneDocs Web (sorane-dev/docs)
    formats: DOCX / XLSX / PPTX / JTD / VSDX / ODF
    model: Model C (Isolated Origin + Contracted Handoff)
    integrity: 既存 wasm-loader.ts (size+sha256) + ホスト側マニフェスト／バージョン照合
    blob_binding: X-Sorane-Blob-SHA384 + outputSha384 (fail-closed) + MessageChannel 転送
```

## 2. 脅威モデルとブラウザの信頼境界

偽の安心感を避けるため、脅威を 5 つに分類して「ブラウザ内で証明できる範囲」と「独立検証が必要な範囲」を明確にしています。

```stride
title: WASM ビューア真正性・Blob 受け渡し STRIDE 脅威モデル
threats:
  - id: T1
    category: Tampering
    target: ビルド成果物・依存パッケージ・strict_viewer バンドル
    scenario: 依存パッケージや viewer-strict バンドルの一部がビルド前に差し替わる
    mitigation: sorane.yaml の expected_manifest_sha384 / approved_sums_sha256 ピン留めと sorane validate / build 時の fail-closed 照合
  - id: T2
    category: Tampering
    target: CDN・エッジキャッシュ・配信アセット（.wasm / .mjs / views.json）
    scenario: HTML は正規だが、配信経路やキャッシュ上で .wasm や loader.mjs だけ改ざんされる
    mitigation: HTML link / script の SHA-384 SRI からマニフェスト・JS・WASM を連鎖検証し WebAssembly.compile 済みモジュールのみ実行
  - id: T3
    category: Spoofing
    target: ホストページ HTML 自体（サイトオリジン侵害）
    scenario: サイト本体の HTML 自体が書き換えられ、偽の SRI と偽のマニフェストが同時に配信される
    mitigation: ホスト内 JS だけでは防御不可。外部検証（verify.mjs / SLSA v1 来歴）と手元で SHA-256 を確認できる単体オフライン viewer.html を併用
  - id: T4
    category: Information Disclosure
    target: ローカル Blob・URL クエリ・iframe postMessage 経路
    scenario: 未検証ビューアへ Blob を渡す、URL クエリにチケットが露出する、または解析結果と入力が取り違えられる
    mitigation: 検証完了まで入力を遮断する Pre-handoff Gate、専有 MessageChannel、input_sha384 / output_sha384 紐付け、厳格な connect-src
  - id: T5
    category: Elevation of Privilege
    target: クロスオリジン iframe（soraneDocs 等）の自己申告ハッシュ
    scenario: 侵害された外部オリジンの iframe が postMessage でホスト期待のハッシュ値を偽装して返す
    mitigation: クロスオリジン自己申告はバージョン逸脱検知に限定し、独立配備の外形検証・オリジン許可リスト・サーバ側再検証を重ねる
```

> **クロスオリジン iframe に関する重要な前提**:  
> 別オリジンの iframe が `postMessage` で「自分の WASM ハッシュは一致しています」と**自己申告**しても、その相手オリジン自体が侵害されていれば偽の応答を返せます。そのため、公文書（XML / ZIP / PDF）のようなビューアは **「ホスト側でバイト列を検証してから実行する」** 方式を採用し、WebGPU / OPFS / IndexedDB を必要とする `soraneDocs` 等の独立アプリでは **独立配備の外形検証＋専有チャネル＋サーバ側再検証** を組み合わせて担保します。

## 3. 4 層検証アーキテクチャと実行フロー

```mermaid alt="WASM ビューア真正性の 4 層検証フロー"
flowchart TD
  A["Layer 1: ビルド時マニフェスト生成・ピン留め\n(sorane validate / build)"] --> B["Layer 2: Verified Bootstrap Chain\nHTML SRI → マニフェスト → JS / WASM SHA-384 二重検証"]
  B --> C["WebAssembly.compile(verifiedBytes)"]
  C --> D{"Layer 3: Pre-handoff Gate\n(全アセット一致？)"}
  D -- "一致" --> E["Blob の SHA-384 を計算し検証済み WASM でのみ解析・受け渡し"]
  D -- "不一致" --> F["Fail-Closed: ドロップゾーン・ファイル選択・転送を全面遮断"]
  E --> G["Layer 4: UI 検証バッジ表示・外部 verify / オフライン HTML 併用"]
```

### 3.1 Strict-CSP 公文書ビューア（XML・ZIP・PDF）の Embed Protocol v2

```mermaid alt="Strict-CSP 公文書ビューア Embed Protocol v2 ハンドシェイク"
sequenceDiagram
  autonumber
  participant Host as soraneSites ホスト (strict-embed-host.mjs)
  participant Manifest as site-viewer-manifest.json
  participant Frame as viewer-strict iframe
  participant Worker as Strict-CSP Worker (sorane_xml_bg.wasm)

  Host->>Manifest: fetch(same-origin, redirect:error) + SHA-384 照合
  Host->>Frame: sorane:connect { sessionNonce, expected_wasm_sha384 } + MessagePort2
  Frame-->>Host: sorane:connected { protocol: 2, sessionNonce, wasm_sha384 }
  Host->>Frame: sorane:load { bytes(Transferable), input_sha384 }
  Frame->>Frame: input_sha384 を SubtleCrypto SHA-384 で照合
  Frame->>Worker: postMessage({ ...payload, wasmIntegrity })
  Note over Worker: XML / ZIP / PDF(render_pdf_page, preview_pdf) 全経路で SHA-384 + WebAssembly.compile
  Worker-->>Frame: 検証結果・SVG プレビュー・CDR 出力
  Frame-->>Host: sorane:loaded { viewer_attestation }
```

### 3.2 `soraneDocs` との `MessageChannel` 統合シーケンス

`soraneDocs`（`sorane-dev/docs`）は既に `www/wasm-loader.ts` 側でマニフェスト記載の `size` + `sha256` 検証を行っており、`soraneSites` 側（`admin-worker` や将来の `docs_url` 連携）と次のシーケンスで安全に結合します。

```mermaid alt="soraneSites と soraneDocs の MessageChannel Blob 受け渡し"
sequenceDiagram
  autonumber
  participant Admin as soraneSites ホスト UI
  participant API as /api/sites/:id/office/*
  participant Docs as soraneDocs iframe (host-loader.ts)

  Admin->>API: GET /office/blob
  API-->>Admin: 200 OK + X-Sorane-Blob-SHA384: sha384-...
  Admin->>Admin: 受信バイト列の SHA-384 を再計算照合
  Admin->>Docs: connect (protocol: 1, MessageChannel port2)
  Docs->>Docs: wasm-loader.ts が manifest の size + sha256 で WASM 検証・コンパイル
  Docs-->>Admin: connected / ready (version / 拡張 attestation)
  Admin->>Docs: load({ name, bytes(Transferable), baseVersion }) over MessageChannel
  Docs-->>Admin: saveFile({ bytes, baseVersion }) over MessageChannel
  Admin->>API: POST /office/draft { bytes, outputSha384 }
  API->>API: outputSha384 照合 + アーカイブ安全性検証（不一致は 400 fail-closed）
```

## 4. ゲート判定ルール・状態遷移・CSP 設計

### 4.1 Pre-handoff Gate 判定表（FEEL 検証可能）

```decision-table id=DT-SITE-HANDOFF
title: Pre-handoff Gate 実行可否判定
hit_policy: FIRST
inputs: [manifest_verified, wasm_verified, origin_trusted, protocol_mode]
outputs: [gate_action, blob_transfer]
rules:
  - id: R-MANIFEST-FAIL
    when: ["false", "-", "-", "-"]
    then: ["lock_fail_closed", "deny"]
    note: マニフェスト不一致・取得失敗は即座に全面遮断
  - id: R-WASM-FAIL
    when: ["true", "false", "-", "-"]
    then: ["lock_fail_closed", "deny"]
    note: WASM の SHA-384 不一致は即座に全面遮断
  - id: R-ORIGIN-UNTRUSTED
    when: ["true", "true", "false", "-"]
    then: ["lock_fail_closed", "deny"]
    note: 許可オリジン外への Blob 転送を禁止
  - id: R-STRICT-V2
    when: ["true", "true", "true", "\"same_origin_v2\""]
    then: ["allow_attested", "message_channel_sha384"]
    note: Strict-CSP 公文書ビューア（XML・ZIP・PDF）の推奨経路
  - id: R-BUILTIN
    when: ["true", "true", "true", "\"same_origin_embedded\""]
    then: ["allow_attested", "in_memory_wasm_module"]
    note: 組み込み gov-xml-viewer / 独立 @sorane/pdf
  - id: R-DOCS-CHANNEL
    when: ["true", "true", "true", "\"soranedocs_channel\""]
    then: ["allow_contracted", "message_channel_with_server_reverify"]
    note: soraneDocs 専有チャネル連携
  - id: R-DEFAULT-DENY
    when: ["-", "-", "-", "-"]
    then: ["lock_fail_closed", "deny"]
    note: 未定義モードは既定拒否
test_cases:
  - id: TC-FAIL-MANIFEST
    inputs: [false, true, true, "same_origin_v2"]
    expected: ["lock_fail_closed", "deny"]
  - id: TC-FAIL-WASM
    inputs: [true, false, true, "same_origin_embedded"]
    expected: ["lock_fail_closed", "deny"]
  - id: TC-ALLOW-STRICT
    inputs: [true, true, true, "same_origin_v2"]
    expected: ["allow_attested", "message_channel_sha384"]
  - id: TC-ALLOW-DOCS
    inputs: [true, true, true, "soranedocs_channel"]
    expected: ["allow_contracted", "message_channel_with_server_reverify"]
```

### 4.2 起動・検証・遮断の状態遷移

```state-table
title: ビューア起動と Pre-handoff Gate の状態遷移
states:
  - state: INIT
    event: page_load
    next: VERIFYING_MANIFEST
    guard: data-manifest-url / data-manifest-integrity を検出
    action: ドロップゾーン・ファイル選択・サンプル実行をロックして manifest 取得を開始
  - state: VERIFYING_MANIFEST
    event: manifest_sha384_ok
    next: VERIFYING_WASM
    guard: fetch(integrity) と SubtleCrypto SHA-384 が一致
    action: JS・WASM・カタログを個別検証し WebAssembly.compile() を実行
  - state: VERIFYING_MANIFEST
    event: manifest_mismatch
    next: BLOCKED_FAIL_CLOSED
    guard: ハッシュ不一致またはリダイレクト異常
    action: 警告バッジを表示し全入力と Blob 転送を恒久ロック
  - state: VERIFYING_WASM
    event: wasm_verified
    next: VERIFIED_READY
    guard: WebAssembly.Module 構築完了（Strict-Embed は sessionNonce / wasm_sha384 一致）
    action: 「ビューア検証済」バッジを表示し Pre-handoff Gate を開放
  - state: VERIFYING_WASM
    event: wasm_mismatch
    next: BLOCKED_FAIL_CLOSED
    guard: SHA-384 不一致または Worker 異常終了
    action: Worker を破棄し全入力を恒久ロック
  - state: VERIFIED_READY
    event: blob_selected
    next: ANALYZING_BOUND_BLOB
    guard: 入力 Blob の SHA-384 算出完了
    action: input_sha384 を付与して検証済み WASM へ引き渡し
```

### 4.3 Strict-CSP ポリシー（ページ HTML と Worker の分離）

Strict-CSP 公文書ビューアでは、HTML ページ側に `'wasm-unsafe-eval'` を与えず、WASM コンパイル権限を `worker.js` だけに隔離しています。

```csp preview title="Strict-CSP 公文書ビューア HTML 側 CSP（/viewer-strict/index.html）"
Content-Security-Policy:
  default-src 'none';
  script-src 'self';
  style-src 'self';
  img-src 'self' data: blob:;
  worker-src 'self';
  connect-src 'self';
  frame-ancestors 'self';
  base-uri 'none';
  object-src 'none';
  form-action 'none'
```

## 5. 統一マニフェストと HTTP 整合性ヘッダ

CNSA 2.0 準拠の **SHA-384** を主軸に（`SHA256SUMS.txt` 互換のため SHA-256 も併記）、すべてのビューア構成ファイルを `sorane-viewer-manifest/1` として記録します。

```json-schema title="sorane-viewer-manifest/1 スキーマ概要"
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "title": "SoraneViewerManifestV1",
  "type": "object",
  "required": ["schema", "viewer_id", "mode", "protocol_version", "wasm_file", "wasm_sha384", "files"],
  "properties": {
    "schema": { "type": "string", "const": "sorane-viewer-manifest/1" },
    "viewer_id": { "type": "string" },
    "mode": { "type": "string", "enum": ["embedded", "strict-viewer", "standalone", "isolated-origin"] },
    "protocol_version": { "type": "integer", "enum": [1, 2] },
    "wasm_file": { "type": "string" },
    "wasm_sha384": { "type": "string", "pattern": "^sha384-[A-Za-z0-9+/]{64}$" },
    "provenance": {
      "type": "object",
      "properties": {
        "repo": { "type": "string" },
        "upstream_manifest_sha384": { "type": "string" },
        "upstream_index_sha384": { "type": "string" },
        "emitted_index_sha384": { "type": "string" },
        "approved_sums_sha256": { "type": "string" }
      }
    },
    "files": {
      "type": "object",
      "additionalProperties": {
        "type": "object",
        "required": ["bytes", "sha384", "sha256"],
        "properties": {
          "bytes": { "type": "integer", "minimum": 0 },
          "sha384": { "type": "string" },
          "sha256": { "type": "string" }
        }
      }
    }
  }
}
```

管理画面（`admin-worker`）から `soraneDocs` へ Office 文書を受け渡す際は、`X-Sorane-Blob-SHA384` と保存時の `outputSha384` で往復整合性を検証します。

```http-exchange preview title="admin-worker ↔ soraneDocs Blob 整合性ヘッダ交換"
GET /api/sites/demo/office/blob?path=reports/q4.docx HTTP/1.1
Host: admin.sorane.example
Authorization: Bearer secret-session-token

HTTP/1.1 200 OK
Content-Type: application/vnd.openxmlformats-officedocument.wordprocessingml.document
X-Sorane-Blob-SHA384: sha384-reAfj9wNru6RJlR1Mm8tLKEhnyR/CnSQbKifW9EMomKzzSayanbE9dGHMYORmcgc
Access-Control-Expose-Headers: X-Sorane-Blob-SHA384
Cache-Control: no-store
```

## 6. `sorane.yaml` での設定例

サイト運営者は `sorane.yaml` に上流リリースのハッシュをピン留めし、ビューアの検証バッジ横にこの解説ページへのヘルプリンクを表示できます。Office 形式の案内先は既定で `https://docs.sorane.dev/`（`soraneDocs`）です。

```yaml
build:
  viewer:
    gov_xml:
      enabled: true
      authenticity_help_url: viewer-authenticity.html
      docs_url: https://docs.sorane.dev/
      strict_viewer:
        source_dir: vendor/viewer-strict
        mount_path: viewer-strict
        expected_manifest_sha384: sha384-<64文字のBase64ダイジェスト>
        approved_sums_sha256: <64文字のSHA-256 HEXダイジェスト>
        # オプション: 上流 manifest.json の分離署名（manifest.json.sig.json）を公開鍵ピン留めで検証
        trusted_public_keys:
          - key_id: sorane-release-2026
            algorithm: Ed25519
            public_key_file: keys/sorane-release-ed25519.pub.pem
```

ピン留めしたハッシュや公開鍵署名とバンドル実体が 1 バイトでも異なると、`sorane validate` は `severity: "error"` を返し、`sorane build` は `dist/` へ書き出す前に即座に停止します。また、`sorane build` が出力する `_headers` では `/viewer-strict/index.html` から `'wasm-unsafe-eval'` を完全に除外し、`/viewer-strict/worker.js` にのみ WASM コンパイル権限を隔離します。

サイト本体（HTML）自体の侵害（T3）まで想定する最高保証の運用では、独立 CLI の `sorane verify-viewer` で配備済みマニフェスト・全アセット・Strict-CSP ヘッダ（ライブ HTTP 応答およびローカル `dist/_headers` の双方）・分離署名（`sorane-viewer-signature/1`、Ed25519 / ML-DSA-87 ハイブリッド対応）を外部検証し、あわせて [単体オフラインビューア (`static/viewer.html`)](static/viewer.html) のローカル SHA-256 確認を併用してください。

```bash
# 公開サイトまたはローカル dist/ のビューア配備・Strict-CSP ヘッダ・分離署名を独立検証
npx @sorane/cli verify-viewer https://sorane.dev \
  --expected-manifest-sha384 sha384-<64文字のBase64ダイジェスト> \
  --public-key release-ed25519.pub.pem --json
```

## 7. 用語集

```terms
- term: Verified Bootstrap Chain
  definition: HTML の link / script SHA-384 SRI からマニフェスト・JS・WASM を連鎖検証し、WebAssembly.compile() 済みモジュールのみを実行する起動方式。
- term: Pre-handoff Gate
  definition: ビューアの整合性検証が完了するまで、ファイルのドロップ・選択・サンプル実行・iframe 転送を全面遮断する fail-closed ゲート。
- term: Strict-CSP 公文書ビューア
  definition: sorane-pdf を内包した単一 sorane_xml_bg.wasm により、XML・e-Gov ZIP・PDF（SVG 描画・CDR・PAdES 検証）を 'unsafe-inline' ゼロで処理する分割版ビューア。
- term: soraneDocs
  definition: sorane-dev/docs（AGPL-3.0-only）として開発される Rust + GPUI / WebGPU Office スイート。soraneSites とはコード非依存の MessageChannel プロトコルで連携する。
```

## 8. 関連ページ

- [公文書 XML ビューア（標準組み込み・サンプル体験）](xml-viewer.html)
- [公文書 XML ビューア（Strict-CSP 分割版・XML / ZIP / PDF）](xml-viewer-strict.html)
- [図表・soraneMark・公文書 XML](diagrams.html)
- [サプライチェーン・リリース検証](supply-chain.html)
- [設定リファレンス](configuration.html)
