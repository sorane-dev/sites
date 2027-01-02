# Security Policy

## Supported Versions

Security fixes are provided for the latest release line:

| Version | Supported                     |
| ------- | ----------------------------- |
| `1.x`   | Yes (current GA release line) |
| `< 1.0` | No (upgrade to `1.x`)         |

## Reporting a Vulnerability

**Please do not report security vulnerabilities in public GitHub issues.**

Report suspected vulnerabilities privately via one of the following channels:

1. **GitHub Security Advisories (preferred):** open a private advisory at
   <https://github.com/sorane-dev/sites/security/advisories/new>.
2. **Direct contact:** use the official contact channel listed on
   <https://sorane.dev/contact.html> (PQC E2EE `soraneSend` transport supported).

Please include:

- Affected package(s) and version (`sorane --version` or `@sorane/*` version).
- Reproduction steps, minimal `sorane.yaml` / Markdown input, or proof of concept.
- Expected security boundary (e.g., HTML sanitization, CSP header emission, SSRF guard, path confinement, or Workers approval gate).

We aim to acknowledge reports within 3 business days and coordinate disclosure once a fix and regression test are released.

## Security Architecture & Supply Chain

- Static build security defaults and threat model: [`design/security-remediation-report.md`](design/security-remediation-report.md) and [`design/trust-boundaries-and-export-matrix.md`](design/trust-boundaries-and-export-matrix.md).
- Release artifact verification (SLSA Build-L3 provenance, SHA-256/SHA-384 sidecars, CBOM, SBOM, container attestations): [`docs/release-verification.md`](docs/release-verification.md).
- Cryptographic inventory and drift gate (`npm run cbom-check`): [`cbom.json`](cbom.json).
