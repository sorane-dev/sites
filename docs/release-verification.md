# Verifying a sorane release

Every tagged sorane release (`v*`) ships with **SLSA v1.0 Build-L3 provenance**,
per-artifact **SHA-256** and **SHA-384** sidecars, a **CBOM**, an **SBOM**,
and an attested multi-architecture container image on GHCR. This guide is the
relying-party procedure to confirm that the npm pack tarballs, source archive,
BOM files, or container images you downloaded were built from the tagged sorane
source by the sorane release workflow.

## What a release contains

| Asset                       | What it is                                                                                          |
| --------------------------- | --------------------------------------------------------------------------------------------------- |
| `sorane-*.tgz` (×5)         | npm pack outputs for `@sorane/font`, `@sorane/okf`, `@sorane/search`, `@sorane/core`, `@sorane/cli` |
| `sorane-<tag>.tar.gz`       | tag-pinned source archive                                                                           |
| `cbom.json`                 | Cryptography BOM: in-process cryptographic algorithms and delegated/transport baselines             |
| `sbom.json`                 | Software BOM: third-party npm packages from `package-lock.json`                                     |
| `*.sha256` / `*.sha384`     | SHA-256 and SHA-384 sidecars for every tarball, source archive, `cbom.json`, and `sbom.json`        |
| `sorane-<tag>.intoto.jsonl` | SLSA Build-L3 provenance covering the tarballs, `cbom.json`, and `sbom.json`                        |

> CBOM vs SBOM: the **CBOM** inventories cryptography used in-process (e.g., SHA-256,
> SHA-384, SHA-512, HMAC-SHA-384) along with documented delegated C2PA signing
> (`c2patool`) and edge TLS baselines. The **SBOM** is the npm dependency tree
> sorane is built from.

## Prerequisites

```bash
# slsa-verifier (https://github.com/slsa-framework/slsa-verifier)
go install github.com/slsa-framework/slsa-verifier/v2/cli/slsa-verifier@latest
# plus: gh (GitHub CLI), jq, and sha256sum/sha384sum (coreutils) or shasum (macOS)
```

## Step 1 — download the artifacts

```bash
VERSION=1.0.0   # without the leading v (e.g. 0.16.0 or 1.0.0-rc.1)
gh release download "v$VERSION" --repo sorane-dev/sites \
  --pattern 'sorane-cli-*.tgz*' \
  --pattern 'cbom.json*' \
  --pattern 'sbom.json*' \
  --pattern '*.intoto.jsonl'
```

Add `--pattern` entries for the other `@sorane/*` tarballs and the source archive
(`sorane-v${VERSION}.tar.gz*`) as needed.

## Step 2 — verify SLSA provenance

```bash
slsa-verifier verify-artifact "sorane-cli-${VERSION}.tgz" \
  --provenance-path "sorane-v${VERSION}.intoto.jsonl" \
  --source-uri github.com/sorane-dev/sites \
  --source-tag "v${VERSION}"
```

Repeat for each `@sorane/*` tarball, `cbom.json`, and `sbom.json`.

## Step 3 — verify SHA-256 / SHA-384 sidecars

```bash
sha256sum -c "sorane-cli-${VERSION}.tgz.sha256"
sha384sum -c "sorane-cli-${VERSION}.tgz.sha384"
sha256sum -c cbom.json.sha256
sha256sum -c sbom.json.sha256
```

## Step 4 — verify GitHub BOM & container attestations (optional)

```bash
gh attestation verify cbom.json --repo sorane-dev/sites
gh attestation verify sbom.json --repo sorane-dev/sites
gh attestation verify "oci://ghcr.io/sorane-dev/sites:${VERSION}" --repo sorane-dev/sites
```

## npm registry provenance & prereleases

Tagged releases also publish to npm with `npm publish --provenance` from CI
(OIDC Trusted Publisher). Pre-release tags containing `-` (such as `v1.0.0-rc.1`)
publish under the `next` npm dist-tag (`--tag next`) and are marked as
pre-releases on GitHub without moving the container `:latest` tag. GitHub Release
artifacts remain the canonical SLSA L3 bundle for offline verification.
