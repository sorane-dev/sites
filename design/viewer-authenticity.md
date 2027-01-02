---

title: WASM ビューア真正性検証・安全 Blob 受け渡し設計書
description: soraneSites 上で公文書ビューア（XML・ZIP・PDF 一体型）、独立 @sorane/pdf、および soraneDocs（sorane-dev/docs）へ機密 Blob を安全に解析・受け渡しするための 4 層検証アーキテクチャと実行可能仕様。
lang: ja
date: 2026-12-29
updated: 2026-12-29
---

# WASM ビューア真正性検証・安全 Blob 受け渡し設計書

:::lead
本設計書は、**soraneSites** 上でクライアント側 WebAssembly（WASM）ビューア／エディタを呼び出し、機密性・法的証拠性の高いローカル Blob（`File` / `ArrayBuffer`）を解析・無害化（CDR）・編集・受け渡しする際の **ビューア真正性（Viewer Authenticity）** と **入出力 Blob 整合性（Blob Digest Binding）** を定義する実行可能仕様（`sorane-mark` 準拠）です。
:::

[TOC]

## 1. 背景とアーキテクチャ判断（ADR）

「原本をサーバへ送信せずブラウザ内 WASM でローカル処理する」だけでは、配信経路・ビルド工程・キャッシュ上でビューア本体の JS / WASM バイナリが差し替えられた場合に、機密 Blob を偽のビューアへ渡してしまうリスクを塞げません。

- HTML の `<script integrity="sha384-...">`（SRI）は、スクリプト内から実行される動的 `import()`、Web Worker（`new Worker(...)`）、および `fetch("..._bg.wasm")` を保護しない。
- `iframe` + `postMessage` で `event.origin` と `event.source` のみを検査しても、相手オリジン上のビューア改ざんやダウングレードを Blob 送信前に検知できない。
- 署名検証結果（「XMLDSig / PAdES 有効」等）や無害化・編集済みバイト列が、特定の入力 Blob と検証済み WASM バイナリに暗号学的に紐付かない。

```adr
id: ADR-VA-01
title: 公文書ビューア（XML・ZIP・PDF 一体型）と独立 @sorane/pdf の統一検証モデル
status: Accepted
date: 2026-12-29
context: >-
  sorane-dev/xml の Strict-CSP 公文書ビューアは Cargo 依存として sorane-pdf を内包しており、
  単一の sorane_xml_bg.wasm で XML・e-Gov ZIP・PDF（純 Rust SVG 描画・セキュリティ監査・CDR・PAdES 検証）を
  すべて処理する。一方、組み込み版 gov-xml-viewer は UI 上 PDF を単体オフライン版／Strict-CSP 版へ案内し、
  sorane-dev/pdf (@sorane/pdf) は独立 PDF 用途（将来の sorane studio 等）向けに単独 WASM を提供する。
decision: >-
  XML・ZIP・PDF のいずれも同一の CNSA 2.0 SHA-384 マニフェスト形式（sorane-viewer-manifest/1）と
  Verified Bootstrap Chain を適用する。sorane-dev/xml の Strict-CSP Worker では createEngineWorker() で
  全 Worker（通常検証・pdfPageWorker の render_pdf_page / preview_pdf・extractWorker・disarmWorker）の
  postMessage をラップし、pinned wasmIntegrity（SHA-384）を例外なく強制する。
consequences: >-
  Strict-CSP 公文書ビューア上の PDF ページ描画・PAdES 検証と、独立 @sorane/pdf ローダー（wasmIntegrity /
  wasmModule）が同一の信頼モデルで検証可能になり、将来の sorane studio へもそのまま展開できる。
```

```adr
id: ADR-VA-02
title: soraneDocs（sorane-dev/docs）とのライセンス境界遵守およびプロトコル拡張統合
status: Proposed
date: 2026-12-29
context: >-
  sorane-dev/sorane の ADR-0001 により、Layer 0–2（sites / xml / pdf / sorane）は MIT OR Apache-2.0
  を維持し、AGPL-3.0-only の soraneDocs（sorane-dev/docs、ibis-office フォーク）へコード依存を持たない。
  soraneDocs Web 版は ibisoffice-host.ts / host-loader.ts（?host=1 + MessageChannel, IBISOFFICE_HOST_PROTOCOL = 1）
  を継承しており、www/wasm-loader.ts には既にマニフェスト記載の size + sha256（Brotli 単体およびチャンク）
  検証が実装されているが、ホスト側からのマニフェストピン留めとハンドシェイク証明・Blob ダイジェスト照合が未整備である。
decision: >-
  soraneSites と soraneDocs はコード非依存の純粋なプロトコル越し連携を維持する。既存の
  IBISOFFICE_HOST_PROTOCOL = 1 および ?open=blobUrl 互換を壊さず、オプショナルな後方互換拡張として
  (1) connect 応答のアテステーション（product / version / wasmSha256 / manifestSha384）、
  (2) load / saveFile の Blob SHA-384 往復照合、(3) admin-worker 側での SORANE_DOCS_* 設定エイリアス
  （IBIS_OFFICE_* 互換維持）を導入する。
consequences: >-
  upstream ibis-office への追従コスト（backport cost）を最小に保ちつつ、soraneSites の管理画面および
  将来の公開ページ連携（docs_url）で一貫した Pre-handoff Gate と Blob 整合性保証を実現できる。
```

---

## 2. 脅威モデルと信頼境界

偽の安心感（security theater）を避けるため、ブラウザ実行環境で防げる範囲と独立検証が必要な範囲を 4 クラスに分離します。

```stride
title: WASM ビューア真正性・Blob 受け渡し STRIDE 脅威モデル
threats:
  - id: T1
    category: Tampering
    target: ビルド成果物・npm 依存・strict_viewer.source_dir
    scenario: 依存パッケージやベンダリング済み WASM / viewer-strict バンドルがビルド前に差し替えられる
    mitigation: sorane.yaml の expected_manifest_sha384 / approved_sums_sha256 ピン留め、validate / build 時の全ファイル実体照合（fail-closed）、SLSA v1 来歴検証
    requirement: REQ-VA-01
  - id: T2
    category: Tampering
    target: CDN・エッジキャッシュ・静的配信アセット（.wasm / .mjs / views.json）
    scenario: HTML は正規だが、配信経路やキャッシュ上で .wasm・loader.mjs・worker.js のみ改ざんされる
    mitigation: HTML SRI → viewer-manifest.json SHA-384 → fetch(integrity, redirect:error) + SubtleCrypto SHA-384 二重検証 → WebAssembly.compile(verifiedBytes)
    requirement: REQ-VA-02
  - id: T3
    category: Spoofing
    target: ホストページ HTML 自体（soraneSites オリジン侵害）
    scenario: サイト本体の HTML 自体が書き換えられ、偽の SRI と偽のマニフェストが同時に配信される
    mitigation: ホスト内 JS だけでは防御不可。独立検証 CLI（sorane verify-viewer）による配備・Strict-CSP・分離署名照合と、手元で SHA-256 を確認できる単体オフライン viewer.html を併用
    requirement: REQ-VA-06
  - id: T4
    category: Information Disclosure
    target: ローカル Blob・URL クエリ（?open=）・iframe postMessage 経路
    scenario: 未検証ビューアへ機密 Blob が渡る、URL クエリに短命チケットが露出する、または解析結果と入力 Blob が取り違えられる
    mitigation: Pre-handoff Gate（検証完了前の入力・転送全面遮断）、専有 MessageChannel、input_sha384 / output_sha384 ダイジェスト紐付け、厳格な connect-src
    requirement: REQ-VA-03
  - id: T5
    category: Elevation of Privilege
    target: クロスオリジン iframe（soraneDocs 等）の自己申告ハッシュ
    scenario: 侵害された外部オリジンの iframe が postMessage でホスト期待のハッシュ値をそのままオウム返し（偽装）する
    mitigation: クロスオリジン自己申告を単独の真正性証明として扱わず、バージョン逸脱検知に限定。独立配備の外形検証・オリジン許可リスト・サーバ側アーカイブ検証（assertSafeOfficeArchive）を重ねる
    requirement: REQ-VA-05
```

:::warning[クロスオリジン iframe における正直な信頼境界]
別オリジンの `iframe` が `postMessage` で「自分の WASM ハッシュは期待値と一致している」と **自己申告** しても、その相手オリジン自体が侵害されていれば任意の期待値を偽装できます。したがって、同一オリジン配信可能な公文書ビューア（XML・ZIP・PDF）では **ホスト側でバイト列を取得・検証してからコンパイル実行する方式（Model A / B）** を採用し、WebGPU / OPFS / IndexedDB を要する `soraneDocs` 等の独立アプリでは **外形検証＋専有チャネル＋サーバ側再検証（Model C）** を組み合わせます。
:::

---

## 3. 規範要求仕様（Normative Requirements）

:::requirement{id=REQ-VA-01 level=MUST component=sites-core profile=build}
`sorane validate` および `sorane build` は、公文書ビューアおよび `strict_viewer` の全構成ファイルを SHA-384（`SHA256SUMS.txt` 互換のため SHA-256 を併記）で計測して `sorane-viewer-manifest/1` 準拠マニフェストを生成し、`expected_manifest_sha384` または `approved_sums_sha256` と 1 バイトでも不一致がある場合はビルドを即時中断（fail-closed）しなければならない。
:::

:::requirement{id=REQ-VA-02 level=MUST component=viewer-runtime profile=web}
組み込み公文書ビューア（`gov-xml-viewer`）、Strict-CSP 公文書ビューア（`viewer-strict` の全 Worker 経路：XML・ZIP・PDF ページ描画・CDR・抽出）、および独立 `@sorane/pdf` ローダーは、`.wasm` バイト列を `fetch(..., { integrity, mode: "same-origin", credentials: "same-origin", redirect: "error" })` と `crypto.subtle.digest("SHA-384", ...)` の二重検証に通し、検証済みバイト列から `WebAssembly.compile()` した `WebAssembly.Module` のみを初期化しなければならない。
:::

:::requirement{id=REQ-VA-03 level=MUST component=viewer-runtime profile=web}
ビューアおよびホストコントローラ（`strict-embed-host.mjs`）は、マニフェストおよび WASM の SHA-384 検証が完了するまで、ローカルファイルのドロップ・ファイル選択・サンプル実行・`iframe` への Blob 転送をすべて遮断する **Pre-handoff Gate** を強制しなければならない。
:::

:::requirement{id=REQ-VA-04 level=MUST component=embed-protocol profile=web}
ホストと Strict-CSP ビューア間の Embed Protocol v2 通信は、専有 `MessageChannel`・セッション単位の `sessionNonce`・`expected_wasm_sha384` を用いてハンドシェイクし、送信する Blob ごとに `input_sha384` を付与して受信側で再計算照合し、応答に `viewer_attestation`（`wasm_sha384`・`input_sha384`・`session_nonce`）を紐付けて返却しなければならない。
:::

:::requirement{id=REQ-VA-05 level=SHOULD component=admin-worker profile=office}
`soraneSites` 管理画面（`admin-worker`）および将来の公開ページ連携が `soraneDocs`（`sorane-dev/docs` / `ibisoffice-host` プロトコル互換）と Blob を受け渡す際は、ダウンロード時に `X-Sorane-Blob-SHA384` を送出し、保存ドラフト（`officeDraft`）で `outputSha384` を fail-closed 照合し、可能な環境では URL クエリ（`?open=`）を排した `MessageChannel` 転送と期待バージョン／マニフェスト照合を有効にすること（SHOULD）。
:::

:::requirement{id=REQ-VA-06 level=MUST component=release-ops profile=audit}
ホストページ侵害（T3）に対する独立監査手段として、`site-viewer-manifest.json` に改変前（`upstream_index_sha384`）および改変後（`emitted_index_sha384`）の両ダイジェストを記録し、外部検証ツールによる配備照合および手元でハッシュ検証可能な単体オフライン `viewer.html`（`connect-src 'none'`）の導線を維持しなければならない。
:::

### 要求カタログ自動一覧

:::list-of-requirements

---

## 4. 4 層アーキテクチャとシーケンス

### 4.1 全体フロー（Verified Bootstrap Chain & Pre-handoff Gate）

```mermaid alt="WASM ビューア真正性検証の 4 層アーキテクチャ"
flowchart TD
  L1["Layer 1: sorane validate / build\nviewer-manifest.json / site-viewer-manifest.json 生成\nexpected_manifest_sha384 & approved_sums_sha256 照合"]
  L2["Layer 2: Verified Bootstrap Chain\nHTML link/script SHA-384 SRI\n→ manifest SHA-384 二重検証\n→ JS / WASM fetch(integrity) + SubtleCrypto SHA-384"]
  WC["WebAssembly.compile(verifiedBytes)\n検証済み WebAssembly.Module のみ初期化"]
  G{"Layer 3: Pre-handoff Gate\n全アセット一致？"}
  OK["Blob input_sha384 計算\n専有 MessageChannel / ローカル解析\nviewer_attestation 表示"]
  NG["Fail-Closed 遮断\nドロップゾーン・ファイル入力・サンプル・転送をロック"]
  L4["Layer 4: 独立検証 & オフライン導線\nSLSA v1 来歴 / 外部 verify.mjs / 単体オフライン viewer.html"]

  L1 --> L2
  L2 --> WC
  WC --> G
  G -- "一致 (verified)" --> OK
  G -- "不一致 / 失敗 (blocked)" --> NG
  OK --> L4
```

### 4.2 プロトコル別ハンドシェイク比較

```mermaid alt="Strict-CSP XML/ZIP/PDF ビューア Embed Protocol v2 シーケンス"
sequenceDiagram
  autonumber
  participant Host as soraneSites ホスト<br/>(strict-embed-host.mjs)
  participant Manifest as site-viewer-manifest.json
  participant Frame as viewer-strict iframe<br/>(embed.mjs)
  participant Worker as Strict-CSP Worker<br/>(worker.js + sorane_xml_bg.wasm)

  Host->>Manifest: fetch(same-origin, redirect:error) + SHA-384 照合
  Host->>Frame: sorane:connect { sessionNonce, expected_wasm_sha384 } + MessagePort2
  Frame-->>Host: sorane:connected { protocol: 2, sessionNonce, wasm_sha384 }
  Note over Host: expected_wasm_sha384 と sessionNonce を照合（不一致なら Gate 遮断）
  Host->>Frame: sorane:load { bytes(Transferable), input_sha384 } (over MessagePort1)
  Frame->>Frame: input_sha384 を SubtleCrypto SHA-384 で再計算照合
  Frame->>Worker: postMessage({ ...payload, wasmIntegrity: pinnedWasmIntegrity })
  Note over Worker: XML / ZIP / PDF(render_pdf_page, preview_pdf) 全経路で<br/>fetch(integrity) + SHA-384 + WebAssembly.compile
  Worker-->>Frame: 検証結果・SVG プレビュー・CDR 出力
  Frame-->>Host: sorane:loaded { viewer_attestation: { wasm_sha384, input_sha384, session_nonce } }
```

```mermaid alt="soraneSites 管理画面 ↔ soraneDocs MessageChannel 受け渡しシーケンス"
sequenceDiagram
  autonumber
  participant Admin as soraneSites admin-worker UI
  participant API as /api/sites/:id/office/*
  participant Docs as soraneDocs iframe<br/>(host-loader.ts + wasm-loader.ts)

  Admin->>API: GET /office/blob (認証済みセッション)
  API-->>Admin: 200 OK + X-Sorane-Blob-SHA384: sha384-...
  Admin->>Admin: 受信 ArrayBuffer の SHA-384 をローカル再計算照合
  Admin->>Docs: postMessage({ source: "ibisoffice-host", type: "connect", protocol: 1 }, origin, [port2])
  Docs->>Docs: wasm-loader.ts が manifest 記載の size + sha256 で WASM 検証・コンパイル
  Docs-->>Admin: connected / ready (+ 拡張 attestation: product, version, wasmSha256, manifestSha384)
  Note over Admin: expectedVersion / manifestSha384 を照合（不一致なら保存・転送を遮断）
  Admin->>Docs: load({ name, bytes(Transferable), baseVersion, inputSha384? }) over MessageChannel
  Docs-->>Admin: saveFile({ bytes, baseVersion, outputSha384? }) over MessageChannel
  Admin->>API: POST /office/draft { bytes, outputSha384 }
  API->>API: outputSha384 再計算照合 + assertSafeOfficeArchive (不一致は HTTP 400 fail-closed)
```

---

## 5. 実行可能ルール・状態遷移・CSP 監査

### 5.1 Pre-handoff Gate 判定決定表（FEEL 検証対象）

[[req:REQ-VA-02]]・[[req:REQ-VA-03]]・[[req:REQ-VA-04]] に基づくゲート判定ロジックを、`sorane-mark` の FEEL 検証可能な決定表として定義します。

```decision-table id=DT-HANDOFF-GATE
title: Pre-handoff Gate 実行可否判定
hit_policy: FIRST
inputs: [manifest_verified, wasm_verified, origin_trusted, protocol_mode]
outputs: [gate_action, blob_transfer]
rules:
  - id: R-MANIFEST-FAIL
    when: ["false", "-", "-", "-"]
    then: ["lock_fail_closed", "deny"]
    note: マニフェスト未検証または不一致は即座に全面遮断
  - id: R-WASM-FAIL
    when: ["true", "false", "-", "-"]
    then: ["lock_fail_closed", "deny"]
    note: WASM バイナリの SHA-384 検証失敗は即座に全面遮断
  - id: R-ORIGIN-UNTRUSTED
    when: ["true", "true", "false", "-"]
    then: ["lock_fail_closed", "deny"]
    note: 許可オリジン外への Blob 転送は禁止
  - id: R-SAME-ORIGIN-V2
    when: ["true", "true", "true", "\"same_origin_v2\""]
    then: ["allow_attested", "message_channel_sha384"]
    note: Strict-CSP 公文書ビューア（XML/ZIP/PDF）の推奨経路
  - id: R-SAME-ORIGIN-EMBEDDED
    when: ["true", "true", "true", "\"same_origin_embedded\""]
    then: ["allow_attested", "in_memory_wasm_module"]
    note: 組み込み gov-xml-viewer および独立 @sorane/pdf
  - id: R-SORANEDOCS-CHANNEL
    when: ["true", "true", "true", "\"soranedocs_channel\""]
    then: ["allow_contracted", "message_channel_with_server_reverify"]
    note: soraneDocs 専有チャネル連携（サーバ側再検証併用）
  - id: R-FALLBACK-DENY
    when: ["-", "-", "-", "-"]
    then: ["lock_fail_closed", "deny"]
    note: 未定義プロトコルは既定拒否（fail-closed）
test_cases:
  - id: TC-TAMPERED-MANIFEST
    inputs: [false, true, true, "same_origin_v2"]
    expected: ["lock_fail_closed", "deny"]
  - id: TC-TAMPERED-WASM
    inputs: [true, false, true, "same_origin_embedded"]
    expected: ["lock_fail_closed", "deny"]
  - id: TC-UNTRUSTED-ORIGIN
    inputs: [true, true, false, "soranedocs_channel"]
    expected: ["lock_fail_closed", "deny"]
  - id: TC-STRICT-V2-OK
    inputs: [true, true, true, "same_origin_v2"]
    expected: ["allow_attested", "message_channel_sha384"]
  - id: TC-DOCS-CHANNEL-OK
    inputs: [true, true, true, "soranedocs_channel"]
    expected: ["allow_contracted", "message_channel_with_server_reverify"]
  - id: TC-UNKNOWN-MODE
    inputs: [true, true, true, "legacy_query_unknown"]
    expected: ["lock_fail_closed", "deny"]
```

### 5.2 文書種別・ビューア振り分け決定表（XML / ZIP / PDF / Office）

```decision-table id=DT-VIEWER-ROUTING
title: 文書形式別ビューア・検証モデル選定
hit_policy: FIRST
inputs: [file_kind, site_mode]
outputs: [target_viewer, execution_model]
rules:
  - id: R-XML-STRICT
    when: ["\"xml\", \"egov_zip\"", "\"strict_embed\""]
    then: ["viewer_strict_unified", "Model_A_SameOrigin_Protocol_v2"]
    note: 単一 sorane_xml_bg.wasm による Strict-CSP Worker 実行
  - id: R-PDF-STRICT
    when: ["\"pdf\"", "\"strict_embed\""]
    then: ["viewer_strict_unified", "Model_A_SameOrigin_Protocol_v2"]
    note: sorane_xml_bg.wasm 内包の sorane-pdf で SVG 描画・PAdES 検証
  - id: R-XML-BUILTIN
    when: ["\"xml\", \"egov_zip\"", "\"builtin_viewer\""]
    then: ["gov_xml_viewer", "Model_A_SameOrigin_Bootstrap"]
    note: 組み込みビューア（HTML SRI + viewer-manifest.json）
  - id: R-PDF-BUILTIN
    when: ["\"pdf\"", "\"builtin_viewer\""]
    then: ["redirect_to_strict_or_offline", "Layer4_Offline_or_Strict"]
    note: 組み込み UI は単体オフライン版／Strict-CSP 版へ案内
  - id: R-PDF-STANDALONE
    when: ["\"pdf\"", "\"standalone_pdf\""]
    then: ["sorane_pdf_loader", "Model_A_SameOrigin_Bootstrap"]
    note: 独立 @sorane/pdf ローダー（wasmIntegrity + wasmModule）
  - id: R-OFFICE-DOCS
    when: ["\"docx\", \"xlsx\", \"pptx\", \"jtd\", \"vsdx\"", "-"]
    then: ["soraneDocs", "Model_C_IsolatedOrigin_Channel"]
    note: soraneDocs（sorane-dev/docs）へ独立オリジン＋契約チャネルで連携
  - id: R-UNSUPPORTED
    when: ["-", "-"]
    then: ["reject", "none"]
    note: 未対応形式は処理しない
test_cases:
  - id: TC-PDF-IN-STRICT
    inputs: ["pdf", "strict_embed"]
    expected: ["viewer_strict_unified", "Model_A_SameOrigin_Protocol_v2"]
  - id: TC-PDF-IN-BUILTIN
    inputs: ["pdf", "builtin_viewer"]
    expected: ["redirect_to_strict_or_offline", "Layer4_Offline_or_Strict"]
  - id: TC-PDF-IN-STUDIO
    inputs: ["pdf", "standalone_pdf"]
    expected: ["sorane_pdf_loader", "Model_A_SameOrigin_Bootstrap"]
  - id: TC-DOCX-TO-DOCS
    inputs: ["docx", "builtin_viewer"]
    expected: ["soraneDocs", "Model_C_IsolatedOrigin_Channel"]
```

### 5.3 Pre-handoff Gate 状態遷移表

```state-table
title: ビューア起動・Pre-handoff Gate 状態遷移
states:
  - state: INIT
    event: DOMContentLoaded
    next: VERIFYING_MANIFEST
    guard: data-manifest-url と data-manifest-integrity が存在
    action: ドロップゾーン・ファイル選択・サンプル実行を disabled に固定し manifest を取得
  - state: VERIFYING_MANIFEST
    event: manifest_sha384_ok
    next: VERIFYING_WASM
    guard: fetch(integrity) と SubtleCrypto SHA-384 が一致
    action: JS グルー・WASM・カタログを個別 SHA-384 検証し WebAssembly.compile() 実行
  - state: VERIFYING_MANIFEST
    event: manifest_error
    next: BLOCKED_FAIL_CLOSED
    guard: 1 バイト以上の不一致または HTTP/リダイレクト異常
    action: エラーバッジ表示・全入力と Blob 転送を恒久ロック
  - state: VERIFYING_WASM
    event: wasm_compiled_ok
    next: VERIFIED_READY
    guard: WebAssembly.Module 生成成功（Protocol v2 では sessionNonce + wasm_sha384 一致）
    action: 検証済バッジ表示・Pre-handoff Gate を開放
  - state: VERIFYING_WASM
    event: wasm_integrity_error
    next: BLOCKED_FAIL_CLOSED
    guard: SHA-384 不一致・未署名 Worker・タイムアウト
    action: Worker 終了・入力ゲート恒久ロック
  - state: VERIFIED_READY
    event: blob_selected
    next: ANALYZING_BOUND_BLOB
    guard: 入力バイト列の SHA-384 算出完了
    action: input_sha384 を付与して検証済み WASM / 専有 MessageChannel へ引き渡し
```

### 5.4 Strict-CSP 静的監査比較（`csp preview`）

Strict-CSP 公文書ビューアのページ側 HTML は `'wasm-unsafe-eval'` すら持たず、WASM コンパイル権限を `worker.js` にのみ隔離します。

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

```csp preview title="Strict-CSP 公文書ビューア Worker 側 CSP（/viewer-strict/worker.js）"
Content-Security-Policy:
  default-src 'none';
  script-src 'self' 'wasm-unsafe-eval';
  connect-src 'self';
  object-src 'none'
```

---

## 6. マニフェストスキーマ・HTTP 交換・来歴

### 6.1 統一マニフェスト `sorane-viewer-manifest/1`（`json-schema`）

```json-schema title="sorane-viewer-manifest/1 スキーマ定義"
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "$id": "https://sorane.dev/schemas/viewer-manifest.v1.schema.json",
  "title": "SoraneViewerManifestV1",
  "type": "object",
  "required": ["schema", "viewer_id", "mode", "protocol_version", "wasm_file", "wasm_sha384", "files"],
  "properties": {
    "schema": { "type": "string", "const": "sorane-viewer-manifest/1" },
    "viewer_id": { "type": "string", "description": "ビューア識別子（例: @sorane/xml-viewer, @sorane/pdf-viewer, sorane-docs）" },
    "mode": { "type": "string", "enum": ["embedded", "strict-viewer", "standalone", "isolated-origin"] },
    "protocol_version": { "type": "integer", "enum": [1, 2] },
    "wasm_file": { "type": "string", "description": "検証対象 WASM の相対パス" },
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

### 6.2 `admin-worker` ↔ `soraneDocs` Blob 整合性 HTTP 交換

```http-exchange preview title="Office Blob 取得（X-Sorane-Blob-SHA384）とドラフト保存検証"
GET /api/sites/demo/office/blob?path=reports/q4.docx HTTP/1.1
Host: admin.sorane.example
Authorization: Bearer secret-session-token

HTTP/1.1 200 OK
Content-Type: application/vnd.openxmlformats-officedocument.wordprocessingml.document
X-Sorane-Blob-SHA384: sha384-reAfj9wNru6RJlR1Mm8tLKEhnyR/CnSQbKifW9EMomKzzSayanbE9dGHMYORmcgc
Access-Control-Expose-Headers: X-Sorane-Blob-SHA384
Cache-Control: no-store

POST /api/sites/demo/office/draft HTTP/1.1
Host: admin.sorane.example
Content-Type: application/json
Authorization: Bearer secret-session-token

{"path":"reports/q4.docx","outputSha384":"sha384-reAfj9wNru6RJlR1Mm8tLKEhnyR/CnSQbKifW9EMomKzzSayanbE9dGHMYORmcgc","contentBase64":"UEsDB..."}

HTTP/1.1 200 OK
Content-Type: application/json

{"ok":true,"sha384":"sha384-reAfj9wNru6RJlR1Mm8tLKEhnyR/CnSQbKifW9EMomKzzSayanbE9dGHMYORmcgc"}
```

### 6.3 ビルド来歴連携（SLSA v1）

```slsa preview title="サイト配備マニフェスト（viewer-strict 含む）の SLSA v1 来歴"
{
  "_type": "https://in-toto.io/Statement/v1",
  "subject": [
    {
      "name": "build-evidence/site-manifest.json",
      "digest": { "sha256": "56321522527c84f0490388ba406046708f2789fe15b7b346587ea92c918b2d42" }
    }
  ],
  "predicateType": "https://slsa.dev/provenance/v1",
  "predicate": {
    "buildDefinition": {
      "buildType": "https://actions.github.io/buildtypes/workflow/v1",
      "resolvedDependencies": [
        { "uri": "git+https://github.com/sorane-dev/sites@refs/heads/main" },
        { "uri": "git+https://github.com/sorane-dev/xml@refs/tags/v1.0.0" }
      ]
    },
    "runDetails": {
      "builder": { "id": "https://github.com/slsa-framework/slsa-github-generator/.github/workflows/generator_generic_slsa3.yml" }
    }
  }
}
```

---

## 7. 適合マトリクスと統合設定

### 7.1 ビューア別適合マトリクス（`conformance`）

```conformance
title: sorane エコシステム WASM ビューア真正性適合マトリクス
items:
  - id: CONF-BUILTIN-XML
    viewer: 組み込み gov-xml-viewer (sorane-dev/sites)
    formats: XML / e-Gov ZIP（PDF は Strict/単体版へ案内、Office は soraneDocs へ案内）
    model: Model A (Same-Origin Verified Bootstrap)
    manifest_pin: viewer-manifest.json (SHA-384) + HTML SRI
    wasm_compile_gate: Implemented
    blob_digest_binding: Implemented (inputSha384 + UI badge)
    channel_attestation: N/A (同一ウィンドウ内実行)
  - id: CONF-STRICT-UNIFIED
    viewer: Strict-CSP 公文書ビューア (viewer-strict / sorane-dev/xml)
    formats: XML / e-Gov ZIP / PDF（純 Rust SVG 描画・CDR・PAdES 検証を単一 WASM で一体提供）
    model: Model A (Same-Origin Strict-CSP Worker + Embed Protocol v2)
    manifest_pin: expected_manifest_sha384 + approved_sums_sha256 + site-viewer-manifest.json
    wasm_compile_gate: Implemented (全 Worker 経路：XML/ZIP/PDF/CDR/抽出)
    blob_digest_binding: Implemented (Protocol v2 input_sha384 + viewer_attestation)
    channel_attestation: Implemented (MessageChannel + sessionNonce)
  - id: CONF-STANDALONE-PDF
    viewer: 独立 @sorane/pdf ローダー (sorane-dev/pdf)
    formats: PDF（検査・SVG 描画・CDR・PDF/A-3・PAdES）
    model: Model A (Same-Origin Verified Bootstrap)
    manifest_pin: wasmIntegrity (SHA-384 SRI)
    wasm_compile_gate: Implemented (verifyBytesSha384 + wasmModule)
    blob_digest_binding: Host-delegated
    channel_attestation: Planned (sorane studio 共通ホスト)
  - id: CONF-SORANEDOCS
    viewer: soraneDocs Web (sorane-dev/docs, AGPL-3.0-only)
    formats: DOCX / XLSX / PPTX / JTD / VSDX / ODF
    model: Model C (Isolated Origin + Contracted Handoff)
    manifest_pin: wasm-loader.ts / chunked-fetch.ts (SHA-384 manifest + SHA-256 WASM) + SORANE_DOCS_EXPECTED_* ピン留め
    wasm_compile_gate: Implemented (wasm-loader.ts 検証 + host-loader.ts Pre-handoff Gate)
    blob_digest_binding: Implemented (X-Sorane-Blob-SHA384 / load inputSha384 / saveFile & officeDraft outputSha384)
    channel_attestation: Implemented (MessageChannel + attestationPin + ready attestation 照合)
  - id: CONF-STUDIO
    viewer: sorane studio (sorane-dev/sorane, 将来統合ワークベンチ)
    formats: Markdown / OKF / XML / PDF / Typeset / soraneDocs 連携
    model: Model A + Model B (Pull-and-Verify Opaque Sandbox) + Model C
    manifest_pin: sorane-viewer-manifest/1 + 署名付きマニフェスト (Ed25519 / ML-DSA)
    wasm_compile_gate: Planned
    blob_digest_binding: Planned
    channel_attestation: Planned
```

### 7.2 設定・プロトコル統合例

:::tabs
:::tab[sorane.yaml（Strict-CSP ピン留め） active]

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
        expected_manifest_sha384: sha384-reAfj9wNru6RJlR1Mm8tLKEhnyR/CnSQbKifW9EMomKzzSayanbE9dGHMYORmcgc
        approved_sums_sha256: 56321522527c84f0490388ba406046708f2789fe15b7b346587ea92c918b2d42
        trusted_public_keys:
          - key_id: sorane-release-2026
            algorithm: Ed25519
            public_key_file: keys/sorane-release-ed25519.pub.pem
```
:::
:::tab[Strict-CSP Embed Protocol v2]

```json
{
  "type": "sorane:connect",
  "protocol": 2,
  "session_nonce": "nonce-9f8e7d6c5b4a",
  "expected_wasm_sha384": "sha384-..."
}
```
:::
:::tab[soraneDocs 後方互換拡張（IBISOFFICE_HOST_PROTOCOL = 1）]

```json
{
  "event": {
    "type": "ready",
    "attestation": {
      "product": "soraneDocs",
      "version": "0.8.14-sorane.1",
      "manifestSha384": "sha384-...",
      "wasmSha256": "<64-hex>"
    }
  }
}
```
:::
:::

---

## 8. トレーサビリティと用語集

### 8.1 要求・設計・検証トレーサビリティ（`traceability`）

```traceability
title: ビューア真正性 要求–設計–検証トレーサビリティ
requirements:
  - id: REQ-VA-01
    title: ビルド・検証時 SHA-384 マニフェスト生成とピン留め（fail-closed）
    decisions: ["ADR-VA-01"]
    tests: ["tests/strict-viewer.test.ts", "tests/gov-xml-viewer.test.ts"]
    status: verified
    owner: sites-core
    notes: viewer-integrity.ts / strict-viewer.ts で validate & build 双方のハッシュ＋分離署名ピン留めを検証
  - id: REQ-VA-02
    title: 実行時 SHA-384 二重検証と WebAssembly.compile ゲート（XML・ZIP・PDF 全経路）
    decisions: ["ADR-VA-01", "DT-HANDOFF-GATE"]
    tests: ["tests/gov-xml-viewer.test.ts", "sorane-dev/xml:scripts/test-viewer-assemble.mjs", "sorane-dev/pdf:scripts/test-pdf-wasm.mjs"]
    status: verified
    owner: xml-pdf-sites
    notes: createEngineWorker() が pdfPageWorker 含む全 Worker 呼び出しへ wasmIntegrity を強制注入
  - id: REQ-VA-03
    title: Pre-handoff Gate（検証完了前の入力・転送遮断）
    decisions: ["DT-HANDOFF-GATE", "DT-VIEWER-ROUTING"]
    tests: ["tests/gov-xml-viewer.test.ts", "tests/strict-viewer.test.ts"]
    status: verified
    owner: sites-core
    notes: 不整合時はドロップゾーン・ファイル選択・サンプル・iframe 転送を恒久ロック
  - id: REQ-VA-04
    title: Embed Protocol v2（MessageChannel + sessionNonce + input_sha384 + viewer_attestation）
    decisions: ["ADR-VA-01", "DT-HANDOFF-GATE"]
    tests: ["sorane-dev/xml:scripts/test-server-cooperation.mjs", "tests/strict-viewer.test.ts"]
    status: verified
    owner: xml-sites
    notes: v1 フォールバック互換を維持しつつ自動アップグレード・site-viewer-manifest.json protocol_version 自動検出
  - id: REQ-VA-05
    title: soraneDocs Blob SHA-384 整合性・MessageChannel 転送・バージョン／マニフェストピン留め
    decisions: ["ADR-VA-02", "DT-HANDOFF-GATE", "DT-VIEWER-ROUTING"]
    tests: ["tests/office-integrity.test.ts", "tests/admin-editor-ui.test.ts", "sorane-dev/docs:www/test/host.test.ts"]
    status: verified
    owner: admin-worker-docs
    notes: admin-worker の SORANE_DOCS_* ピン留め＋Pre-handoff Gate と sorane-dev/docs host-loader.ts / ibisoffice-host.ts 拡張アテステーション双方で検証済
  - id: REQ-VA-06
    title: 独立監査用マニフェスト（改変前後ダイジェスト）・分離署名・独立検証 CLI・Strict-CSP ヘッダ分離・単体オフライン HTML 導線
    decisions: ["ADR-VA-01"]
    tests: ["tests/strict-viewer.test.ts", "tests/verify-viewer.test.ts", "tests/e2e/strict-viewer.spec.ts"]
    status: verified
    owner: release-ops
    notes: site-viewer-manifest.json（upstream/emitted 双方）＋ sorane-viewer-signature/1（Ed25519 / ML-DSA-65/87）＋ _headers HTML/Worker CSP 分離＋ sorane verify-viewer CLI & CI ゲート
```

### 8.2 用語集（`terms`）

```terms
- term: Verified Bootstrap Chain
  definition: HTML の link/script SHA-384 SRI を信頼の起点とし、マニフェスト・JS グルー・WASM バイナリを fetch(integrity) と SubtleCrypto SHA-384 で連鎖検証したうえで WebAssembly.compile() 済みのモジュールのみを実行する起動方式。
- term: Pre-handoff Gate
  definition: ビューア側の全アセット検証とハンドシェイク照合が完了するまで、ローカル Blob の選択・ドロップ・解析・iframe 転送をすべて遮断する fail-closed ゲート。
- term: Strict-CSP 公文書ビューア（viewer-strict）
  definition: sorane-dev/xml からビルドされる 'unsafe-inline' ゼロの分割版ビューア。sorane-pdf を内包した単一の sorane_xml_bg.wasm により XML・e-Gov ZIP・PDF を一体で解析・SVG 描画・署名検証する。
- term: soraneDocs
  definition: sorane-dev/docs（AGPL-3.0-only）として開発される Rust + GPUI + WebGPU/WASM ベースの Office スイート。soraneSites とはコード依存を持たず MessageChannel プロトコル越しに連携する。
- term: Cross-Origin Self-Attestation Boundary
  definition: クロスオリジン iframe が postMessage で返す自己申告ハッシュは侵害済み外部オリジンに対して単独では偽造可能であり、バージョン逸脱検知には有効だが完全な改ざん防止には外形検証やサーバ再検証の併用が不可欠であるという設計原則。
```

---

## 9. 実装状況とロードマップ

:::steps 段階的実装ロードマップ

1. **Phase 1（完了 — `sorane-dev/sites` PR #111・#112 マージ済）**: `viewer-integrity.ts`（`sorane-viewer-manifest/1`）・組み込み `gov-xml-viewer` の SHA-384 検証＋Pre-handoff Gate＋ヘルプ兼サンプル XML・`strict_viewer` ピン留め・`strict-embed-host.mjs`・`admin-worker` の `X-Sorane-Blob-SHA384` / `outputSha384` / `MessageChannel` モード・`sorane-mark` 実行可能設計書。
2. **Phase 2（完了 — `sorane-dev/xml` PR #47・`sorane-dev/pdf` PR #5 マージ済）**: Strict-CSP 全 Worker 経路（XML / ZIP / PDF）での SHA-384 検証強制・Embed Protocol v2（`MessageChannel` + `sessionNonce` + `input_sha384` + `viewer_attestation`）・独立 `@sorane/pdf` ローダーの `wasmIntegrity` / `wasmModule`。
3. **Phase 3（完了 — `sorane-dev/sites` PR #113 マージ済・`sorane-dev/docs` PR #637）**: `sorane-dev/docs` の `wasm-loader.ts` / `chunked-fetch.ts` / `host-loader.ts` / `ibisoffice-host.ts` における後方互換 `ViewerAttestation`・`inputSha384` / `outputSha384` 検証、および `sorane-dev/sites` `admin-worker` の `SORANE_DOCS_*` エイリアス＋マニフェスト／WASM ピン留め Pre-handoff Gate。
4. **Phase 4（完了 — `sorane-dev/sites` PR #114 マージ済）**: アルゴリズムアジャイル分離署名（`sorane-viewer-signature/1`、Ed25519 ネイティブ＋ML-DSA-65/87 ハイブリッド対応、CBOM 登録済）および独立配備検証 CLI `sorane verify-viewer <url-or-dir>`（全アセット照合・ピン留め・分離署名検証・Strict-CSP ヘッダ監査）。
5. **Phase 5（完了 — `sorane-dev/sites` PR #115 マージ済）**: `_headers` で `viewer-strict/index.html`（`script-src 'self'`）と `viewer-strict/worker.js`（`'wasm-unsafe-eval'` 隔離）の Strict-CSP を厳密分離し、`sorane.yaml` の `strict_viewer.trusted_public_keys` / `signature_file` による `validate`・`build` fail-closed 署名検証、`protocol_version: 2` 自動検出、ローカル `dist/_headers` 監査、および GitHub Actions CI 検証ゲートを統合。
6. **Phase 6（実装完了 — C2PA 2.1 データ出所強化・PQC 二層来歴マニフェスト・受領証検証器 SRI）**: C2PA 対象形式を WebP / AVIF / SVG / PDF へ拡張し、`asset-provenance.yaml` の一次出所 URL・`ingredients`・`aiSystems` から C2PA 2.1 リッチアサーション（`c2pa.actions`・`stds.schema-org.CreativeWork`・`org.sorane.provenance`）と構造化検査 `inspectC2paManifest`・`fail_on_error` を実装。さらに全資産の SHA-384 と C2PA 状態をまとめた `sorane-provenance-manifest/1`（Ed25519 + ML-DSA-65/87 ハイブリッド連署＋`sorane verify-provenance` CLI）、`sorane verify-viewer --keygen`、およびブラウザ内 PQC 受領証検証器 `send-receipt-verifier` の SHA-384 SRI＋`viewer-manifest.json` 保護を追加。
   :::
