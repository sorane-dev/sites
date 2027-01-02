---

type: article
title: サプライチェーン
profile: sorane-okf/0.1
excludeFromList: true
---

空音のタグ付きリリース（`v*`）には SLSA v1.0 Build-L3 provenance、SBOM、CBOM が含まれます。

## 現在の状態

<!-- supply-chain-status:auto -->
| 項目            | 値                                                                  |
| --------------- | ------------------------------------------------------------------- |
| バージョン      | `1.1.0`                                                             |
| リリースタグ    | [`v1.1.0`](https://github.com/sorane-dev/sites/releases/tag/v1.1.0) |
| SLSA            | Build-L3（`.intoto.jsonl`）                                         |
| npm provenance  | あり（Trusted Publisher / OIDC）                                    |
| 生成日時（UTC） | 2027-01-02T11:42:19.600Z                                            |

### 公開 npm パッケージ

- `@sorane/cli`
- `@sorane/core`
- `@sorane/font`
- `@sorane/okf`
- `@sorane/search`

### プロセス内ハッシュ（CBOM）

| アルゴリズム              | 用途                                | OID                       | 説明                                                                                                                                                                                 |
| ------------------------- | ----------------------------------- | ------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| SHA-256                   | integrity                           | `2.16.840.1.101.3.4.2.1`  | Node.js crypto.createHash('sha256') and Web Crypto SHA-256 for font cache keys, search/artifact integrity, CSRF digests, and PKCE.                                                   |
| SHA-384                   | integrity-cnsa2                     | `2.16.840.1.101.3.4.2.2`  | CNSA 2.0 compliant SHA-384 for dataset checksum verification and release digest sidecars (.sha384).                                                                                  |
| SHA-512                   | integrity-cnsa2                     | `2.16.840.1.101.3.4.2.3`  | High-margin SHA-512 for dataset distribution checksum verification.                                                                                                                  |
| HMAC-SHA-384              | pseudonymization                    | `1.2.840.113549.2.10`     | HMAC-SHA-384 (CONTACT_IP_PEPPER) for privacy-preserving rate-limit bucket hashing in public-worker.                                                                                  |
| ECDSA-P256-SHA256         | oidc-auth-legacy-quantum-vulnerable | `1.2.840.10045.4.3.2`     | ES256 JWS assertion & ID-token verification in vendored masanork/mikaki OIDC client (NIST IR 8547 deprecation track).                                                                |
| SHA-1                     | legacy-interoperability-exempted    | `1.3.14.3.2.26`           | Quarantined Git object framing (40-hex SHA-1 tree/blob IDs) strictly scoped to Cloudflare Workers Git Artifacts compatibility.                                                       |
| TLS 1.3 + X25519MLKEM768  | transport-pqc-hybrid                | `—`                       | Cloudflare Edge HTTPS transport configured for TLS 1.3 minimum, HSTS, and hybrid post-quantum key agreement (X25519MLKEM768), audited via Logpush ClientSSLProtocol/ClientSSLCipher. |
| C2PA (delegated c2patool) | provenance-delegated                | `—`                       | Optional media Content Credentials delegated to external SHA-256-pinned c2patool; sorane holds no signing keys in-process.                                                           |
| Ed25519                   | viewer-manifest-signature           | `1.3.101.112`             | Detached Ed25519 signing and verification for sorane-viewer-signature/1 viewer manifests (pairable with ML-DSA-65/87 in hybrid envelopes).                                           |
| ML-DSA-65                 | manifest-signature-pqc              | `2.16.840.1.101.3.4.3.18` | Algorithm-agile FIPS 204 ML-DSA-65 detached viewer & provenance manifest signature envelope and keygen support via native Node 24+ crypto or custom verifier.                        |
| ML-DSA-87                 | viewer-manifest-signature-pqc       | `2.16.840.1.101.3.4.3.19` | Algorithm-agile FIPS 204 ML-DSA-87 (CNSA 2.0) detached viewer & provenance manifest signature envelope and keygen support via native Node 24+ crypto or custom verifier.             |

機械可読: [supply-chain.json](/supply-chain.json) · [cbom.json](/cbom.json)
<!-- /supply-chain-status:auto -->

## 部品表

| 種類       | 内容                                                                                        | Web / 取得                                                                           |
| ---------- | ------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------ |
| ステータス | バージョン・リリース・CBOM 概要                                                             | [supply-chain.json](/supply-chain.json)                                              |
| CBOM       | プロセス内ハッシュ（SHA-256 / SHA-384 / SHA-512 / HMAC-SHA-384 等）と委譲・TLS ベースライン | [cbom.json](/cbom.json)                                                              |
| SBOM       | npm 依存ツリー                                                                              | [GitHub Release](https://github.com/sorane-dev/sites/releases/latest) の `sbom.json` |

CBOM は C2PA 署名を **外部 `c2patool`** に委譲する前提です。空音本体は署名鍵を持ちません。

## リリース成果物

`v*` タグの GitHub Release には次があります。

- `@sorane/*` の npm pack tarball ×5（`font` / `okf` / `search` / `core` / `cli`）
- source tarball（`sorane-vX.Y.Z.tar.gz`）
- `cbom.json` / `sbom.json` と SHA-256・SHA-384 サイドカー
- `sorane-vX.Y.Z.intoto.jsonl`（SLSA Build-L3 provenance）
- GHCR マルチアーキテクチャコンテナイメージ（`ghcr.io/sorane-dev/sites`、ビルド来歴アテステーション付き）

npm から入れる場合は CI で provenance 付き publish します。認証は次のいずれかです。

1. **npm Trusted Publisher** — 各 `@sorane/*` パッケージの Settings で GitHub Actions を登録（`sorane-dev/sites`、`release.yml`）
2. **GitHub secret `NPM_TOKEN`** — npm の Granular Access Token（Publish 権限）

## 検証手順

リポジトリの [release-verification.md](https://github.com/sorane-dev/sites/blob/main/docs/release-verification.md) に、`slsa-verifier` と `gh attestation verify` を使った手順があります。
