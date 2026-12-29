# WASM Viewer Authenticity & Safe Blob Handoff

| Field | Value |
|-------|-------|
| **Status** | Phase 1 implemented (`sorane-dev/sites` 公文書 XML ビューア / `strict_viewer`); Phase 2 planned (`sorane-dev/xml` Worker/Protocol v2, `@sorane/pdf`, `ibisOffice`) |
| **Date** | 2026-12-29 |
| **Related** | [trust-boundaries-and-export-matrix.md](./trust-boundaries-and-export-matrix.md), [../docs/release-verification.md](../docs/release-verification.md), [../supply-chain/hash-algorithms.ts](../supply-chain/hash-algorithms.ts) |

---

## 1. Motivation

`soraneSites` pages increasingly invoke client-side WebAssembly viewers and editors—starting with the Japanese official document viewer (`@sorane/xml`), followed by `@sorane/pdf` and `ibisOffice`—to inspect, audit, disarm (CDR), or edit sensitive local Blobs (`ArrayBuffer` / `File`) without uploading raw documents to a server.

However, **"100% local in-browser processing" alone is insufficient if the viewer binary itself can be swapped or downgraded.** Without end-to-end viewer authenticity:

- Dynamic `import()` calls, Web Workers (`new Worker(...)`), and `fetch("..._bg.wasm")` bypass HTML `<script integrity>` SRI.
- `iframe` + `postMessage` bridges that check only `event.origin` and `event.source` cannot detect a tampered or downgraded viewer on that origin before handing over a confidential Blob.
- Results returned from a viewer (such as "XMLDSig valid" or disarmed/edited bytes) are not cryptographically tied to the exact input Blob and verified WASM binary.

---

## 2. Threat Model & Browser Trust Boundaries

To avoid security theater, threats are separated into four explicit classes:

| Threat | Scenario | Primary Defense |
|---|---|---|
| **T1: Build / Supply-Chain Tampering** | Compromised npm package, vendored WASM asset, or `strict_viewer.source_dir` drift | Build-time & `sorane validate` pinning (`expected_manifest_sha384`, `approved_sums_sha256`), full `manifest.json` / `SHA256SUMS.txt` verification, SLSA L3 provenance (fail-closed) |
| **T2: Delivery / Partial Asset Tampering** | CDN, edge cache, or static host serves a modified `.wasm`, `loader.mjs`, `worker.js`, or `views.json` while HTML remains intact | **Verified Bootstrap Chain**: HTML `<link>` / `<script>` SHA-384 SRI → `viewer-manifest.json` SHA-384 → `fetch(..., { integrity, redirect: "error" })` + SubtleCrypto SHA-384 double-check → `WebAssembly.compile(verifiedBytes)` |
| **T3: Compromised Host Page** | The `soraneSites` HTML page itself is altered on the origin/CDN | Cannot be proven solely by JS inside the compromised page; addressed by external deployment verifiers (`verify.mjs` / CLI), transparency/pin records, and the downloadable standalone offline `viewer.html` |
| **T4: Blob Handoff Exfiltration / Substitution** | Sending sensitive Blobs to an unverified viewer, URL-query leakage (`?open=...`), or forged analysis/handoff payloads | **Pre-handoff Gate** (lock input/handoff until viewer integrity passes) + dedicated `MessageChannel` + `input_sha384` / `output_sha384` digest binding + strict `connect-src` |

> **Honest boundary for cross-origin iframes:**  
> A cross-origin `<iframe src="https://external-viewer/...">` self-reporting its own WASM hash over `postMessage` does **not** prove authenticity against a compromised remote origin (malicious code on that origin can echo any expected hash). Cross-origin self-attestation only detects accidental version skew or downgrade; strong cryptographic enforcement requires either **Host Pull-and-Verify into an isolated sandbox** (Models A/B) or **independent origin verification + server-side re-validation** (Model C).

---

## 3. Four-Layer Architecture

### Layer 1: Unified `sorane-viewer-manifest/1` (CNSA 2.0 SHA-384)

Aligned with [supply-chain/hash-algorithms.ts](../supply-chain/hash-algorithms.ts), SHA-384 (`sha384-<64 base64 chars>`) is the primary integrity digest, with SHA-256 retained for `SHA256SUMS.txt` compatibility.

```json
{
  "schema": "sorane-viewer-manifest/1",
  "viewer_id": "@sorane/xml-viewer",
  "mode": "embedded",
  "protocol_version": 1,
  "wasm_file": "wasm/full/sorane_xml_bg.wasm",
  "wasm_sha384": "sha384-...",
  "provenance": {
    "repo": "sorane-dev/xml",
    "upstream_manifest_sha384": "sha384-...",
    "upstream_index_sha384": "sha384-...",
    "emitted_index_sha384": "sha384-...",
    "approved_sums_sha256": "..."
  },
  "files": {
    "gov-xml-viewer.mjs": { "bytes": 0, "sha384": "sha384-...", "sha256": "..." }
  }
}
```

### Layer 2: Execution Models by Viewer Type

| Model | Target Viewers | Mechanism |
|---|---|---|
| **A. Same-Origin Verified Bootstrap** | `@sorane/xml` (built-in & `viewer-strict`), `@sorane/pdf` | HTML SRI pins entry JS/CSS and `viewer-manifest.json`; runtime verifies every JS/WASM/view asset with `fetch({ integrity, redirect: "error" })` + `crypto.subtle.digest("SHA-384")` and initializes only from `WebAssembly.compile(verifiedBytes)`. |
| **B. Pull-and-Verify Opaque Sandbox** | Future portable XML / PDF viewers (including CDN distribution) | Host fetches & verifies manifest + assets over CORS, then instantiates inside `<iframe sandbox="allow-scripts">` (opaque `null` origin, zero `allow-same-origin`, `connect-src 'none'`) and exposes capabilities only over a dedicated `MessageChannel`. |
| **C. Isolated Origin + Contracted Handoff** | `ibisOffice` (requires WebGPU / OPFS / IndexedDB) | Dedicated isolated origin + external deployment verification + `MessageChannel` handshake verifying `version` / `wasm_sha384` + `Transferable ArrayBuffer` handoff (replacing URL query `?open=`) + server-side archive validation (`assertSafeOfficeArchive`). |

### Layer 3: Pre-handoff Gate & Blob Digest Binding

1. **Pre-handoff Gate**: The viewer UI and `strict-embed` host controller refuse to load or transfer any Blob until manifest and WASM SHA-384 checks pass; on mismatch, dropzone, file inputs, and samples lock (fail-closed).
2. **Digest Binding**: Before passing a Blob, the host computes `input_sha384` (SHA-384 SRI) and binds it alongside `manifest_sha384` and `wasm_sha384` in the inspection summary and handoff envelope.

### Layer 4: Independent Verification & Offline Fallback

- Build-time `site-viewer-manifest.json` preserves both `upstream_index_sha384` (before `data-*` hook wiring) and `emitted_index_sha384` so external auditors can trace the exact diff back to upstream `SHA256SUMS.txt` / SLSA L3 releases.
- High-assurance / air-gapped workflows keep the standalone single-file offline `viewer.html` (`connect-src 'none'`), whose file hash the user can verify locally before opening.

---

## 4. Implementation Status & Next Steps

- **Phase 1 (Implemented in `sorane-dev/sites`)**:
  - `packages/core/src/viewer/viewer-integrity.ts` (`sorane-viewer-manifest/1`, SHA-384/SHA-256 verification, `verifyStrictViewerSourceBundle`)
  - Built-in `gov-xml-viewer`: `viewer-manifest.json` emission, `<link>`/`<script>` SRI, fail-closed `WebAssembly.compile` bootstrap, verified UI badge, help link, and built-in guide sample XML
  - `strict_viewer` & `strict-embed`: `expected_manifest_sha384` / `approved_sums_sha256` pinning in `validate` & `build`, `site-viewer-manifest.json` emission, and SRI-verified `strict-embed-host.mjs`
- **Phase 2 (Implemented across `sorane-dev/xml`, `sorane-dev/pdf`, and `sorane-dev/sites`)**:
  - `sorane-dev/xml`: `data-wasm-integrity` pinning in `assemble.mjs` & `deployment/viewer/prepare.mjs`, fail-closed SHA-384 `fetch` + `WebAssembly.compile` inside Strict-CSP `worker.js`, Embed Protocol v2 (`MessageChannel` + `sessionNonce` + `input_sha384` + `viewer_attestation`) in `modules/embed.mjs` & `sdk/embed-sdk.mjs`, and `wasmIntegrity`/`wasmModule` in `wasm/loader.mjs`
  - `sorane-dev/pdf`: `computeBytesSha384Sri`, `verifyBytesSha384`, `wasmModule`, and fail-closed `wasmIntegrity` in `@sorane/pdf` `wasm/loader.mjs` & `loader.d.mts`
  - `sorane-dev/sites`: Protocol v2 auto-upgrade in `strict-embed-host.mjs`, plus `X-Sorane-Blob-SHA384` header, `outputSha384` verification in `officeDraft`, `IBIS_OFFICE_EXPECTED_VERSION`, and `IBIS_OFFICE_HANDOFF_MODE=channel` (`MessageChannel` zero-query-ticket handoff) in `packages/admin-worker`
- **Phase 3 (Future)**:
  - Detached manifest signatures (Ed25519 / ML-DSA) for cross-origin Pull-and-Verify (Model B)
  - Independent CLI verifier (`sorane verify-viewer <url>`) unifying live deployment checks across XML, PDF, and ibisOffice
