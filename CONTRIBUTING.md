# Contributing to 空音 (sorane)

Thank you for your interest in contributing to **sorane-dev/sites**.

## Prerequisites

- **Node.js 24 LTS** (or `>=22.18`; CI and releases run on Node 24 LTS)
- `git` and `npm`

## Setup

```bash
git clone https://github.com/sorane-dev/sites.git
cd sites
npm ci
npm run build:packages
```

## Development Checks

Run the standard verification suite before opening a pull request:

```bash
npm run build:packages      # Compile ESM .js + .d.ts for @sorane/* workspaces
npm run typecheck           # Root TypeScript check
npm run workers:types       # Cloudflare Workers env types
npm run workers:check       # Cloudflare Workers typecheck
npm test                    # Unit & integration tests
npm run test:coverage       # Coverage gate (.c8rc.json)
npm run test:packed-faq     # Install packed npm tarballs & verify end-to-end
npm run cbom-check          # Cryptographic BOM drift check
npm run schemas:check       # Profile & config schema sync check
```

For browser E2E tests (requires Playwright Chromium):

```bash
npx playwright install chromium --with-deps
npm run test:e2e
```

## Guidelines

- Follow the SemVer guarantees in [`docs/v1-stability-policy.md`](docs/v1-stability-policy.md) for all `1.x` changes.
- Keep `packages/core/assets/default-theme/` in sync with `templates/default/assets/` and `website/static/profile/` in sync with `packages/okf/profile/`.
- Never hand-edit generated `dist/` build outputs in sites; commit source changes under `packages/`, `website/content/`, or `docs/`.
- When adding or modifying cryptographic operations, update `supply-chain/hash-algorithms.ts` and `cbom.json` and ensure `npm run cbom-check` passes.
- Add regression tests under `tests/` for every bug fix and new feature.

## Pull Requests

1. Branch off `main` with a descriptive name (`feat/...`, `fix/...`, `docs/...`).
2. Keep commits focused and follow Conventional Commits (`feat:`, `fix:`, `docs:`, `chore:`, `security:`).
3. Ensure all required CI checks pass before requesting review.
