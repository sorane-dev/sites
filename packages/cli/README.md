# `@sorane/cli`

Command-line interface for **空音 (sorane)** — an Open Knowledge Format (OKF) native static site generator.

## Requirements

- Node.js `>=22.18.0` (Node.js 24 LTS recommended)

## Quick Start

```bash
npm install @sorane/cli
npx sorane init my-site --preset okf-site
npx sorane validate --cwd my-site --json
npx sorane build --cwd my-site
npx sorane preview --cwd my-site --watch
```

## Commands

| Command                          | Description                                                                                                      |
| -------------------------------- | ---------------------------------------------------------------------------------------------------------------- |
| `sorane init [dir]`              | Scaffold a starter site (`--preset blog\|okf-site\|gov`, `--title`, `--force`)                                   |
| `sorane validate`                | Validate OKF frontmatter, `sorane.yaml`, links, accessibility, and optional `soraneMark` lint                    |
| `sorane build`                   | Compile Markdown concepts into HTML, `_headers`, feeds, JSON-LD, DCAT-AP, ODRL/TDMRep, OKFC, and offline viewers |
| `sorane preview`                 | Build drafts into `.sorane/preview` and serve locally on `127.0.0.1`                                             |
| `sorane watch`                   | Rebuild on file changes                                                                                          |
| `sorane policy`                  | Inspect resolved `site.usage_policy` directives per URL                                                          |
| `sorane index` / `sorane search` | Build and query local SQLite FTS5 / OKFC search indexes (requires `@sorane/search` or `better-sqlite3`)          |
| `sorane export`                  | Export pages to DOCX or PDF (`sorane-typeset` or Vivliostyle)                                                    |
| `sorane import`                  | Import Movable Type, Hatena Diary, or WordPress WXR exports                                                      |
| `sorane okfc pack`               | Pack standalone `.okfc` SQLite/FTS5 knowledge containers                                                         |
| `sorane office-render`           | Render Office documents via `soraneDocs` CLI                                                                     |

Run `sorane --help` or `sorane --version` for full usage details.

## Optional Feature Packages

```bash
npm install @sorane/search   # local index / search and browser search assets
npm install @sorane/font     # per-page WOFF2 font subsetting
npm install mermaid          # client-side Mermaid diagrams
npm install better-sqlite3   # OKFC packing & SQLite FTS queries
```

## Documentation & Stability

- Product site & docs: <https://sorane.dev/>
- Repository: <https://github.com/sorane-dev/sites>
- Stability policy: [`docs/v1-stability-policy.md`](https://github.com/sorane-dev/sites/blob/main/docs/v1-stability-policy.md)
- License: MIT
