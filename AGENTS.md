# AGENTS.md — `sorane-dev/sites`

This repository provides `sorane-sites` (OKF-native static site generator, Cloudflare Workers `admin-worker`/`ssg-worker`/`public-worker`, OKFC pack generation, and SHA-384 / Ed25519 / ML-DSA viewer authenticity verification).

- **Conformance Tier**: Tier 2 (`@sorane/*` packages & attestation) / Tier 3 (static site output)
- **License**: `MIT OR Apache-2.0` (clean-room only; never copy code from `AGPL-3.0-only` or CLA-restricted repositories)

## Normative Hierarchy

Follow the `sorane-dev` English-canonical normative hierarchy hosted in [`sorane-dev/sorane`](https://github.com/sorane-dev/sorane):

1. **`SORANE-SEC-GL`**: https://sorane.dev/security/toc.html
2. **`SORANE-ARCH`**: https://sorane.dev/architecture/toc.html
3. **`SORANE-CODE`**: https://sorane.dev/coding-practice/toc.html

## Repository Invariants

- **Strict-CSP & Viewer Authenticity (`CODE-WEB-01`, `CODE-WEB-02`)**: Keep generated sites Strict-CSP compliant (no `'unsafe-inline'` or `'unsafe-eval'`), prohibit unsafe DOM sinks on untrusted inputs, and preserve cryptographic verification in `sorane verify-viewer`.
- **Procedure portal boundary (ADR-0003)**: `sites` owns OKF FAQ/procedure authoring, scheduled rebuilds, and unsigned `.okfc` generation; organizer signing and E2EE collection belong in `sorane-dev/send`.
- **SemVer surface**: Follow [docs/v1-stability-policy.md](docs/v1-stability-policy.md) and keep `tests/public-api-v1-contract.test.ts` and `tests/security*.test.ts` passing.
- **No hand-edited build outputs**: Update generators/templates rather than patching emitted `dist/` artifacts.

## Local Verification

```bash
npm ci
npm test
```
