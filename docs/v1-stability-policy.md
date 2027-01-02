# Sorane `v1.0` Stability & SemVer Policy

This document defines the compatibility contract for **`sorane-dev/sites` `1.x`** across CLI, configuration, schemas, programmatic packages, and experimental components.

---

## 1. Versioning & Runtime Baseline

- All five published npm workspaces (`@sorane/cli`, `@sorane/core`, `@sorane/okf`, `@sorane/search`, `@sorane/font`) are versioned in lockstep following [SemVer 2.0.0](https://semver.org/).
- **Supported Node.js baseline for `1.x`**: **Node.js `>=22.18.0`** (CI and official release validation target **Node.js 24 LTS**; container images run on `node:26-bookworm-slim`).
- Published npm packages ship compiled **ESM JavaScript (`.js`) and TypeScript declarations (`.d.ts`)** under `dist/`, so both the `sorane` CLI and programmatic `import` work in plain Node.js without requiring `tsx` or a TypeScript loader.

---

## 2. Stable `1.x` Surfaces (SemVer-Guaranteed)

Within the `1.x` major line, no breaking changes will be introduced to the following surfaces:

### 2.1 CLI (`@sorane/cli` / `sorane`)

- Core commands and exit-code semantics:
  - `sorane --version` / `-V` and `sorane --help` / `-h` (exit `0`)
  - `sorane init`, `sorane build`, `sorane validate`, `sorane policy`, `sorane watch`, `sorane preview`
  - `sorane index`, `sorane search`, `sorane export`, `sorane import`, `sorane okfc pack`, `sorane office-render`
- `--json` output formats for `sorane validate --json`, `sorane policy --json`, and `sorane search --json` (additive fields only; existing field names and types remain stable).

### 2.2 Configuration & Content Formats

- `sorane.yaml` schema ([`packages/core/schemas/sorane-config.schema.json`](../packages/core/schemas/sorane-config.schema.json)), including `preset: blog | okf-site | gov`.
- `validate --json` report schema ([`packages/core/schemas/validate-report.schema.json`](../packages/core/schemas/validate-report.schema.json), `schema_version: 1`).
- OKF profiles `sorane-okf/0.1`, `sorane-okf/0.2`, and `sorane-okf/0.3` ([`packages/okf/profile/`](../packages/okf/profile/)).
- Standard build outputs: HTML, `_headers`, `_redirects`, `feed.xml`, `sitemap.xml`, `robots.txt`, `*.md`, `catalog.jsonld`, `catalog-dcat.jsonld`, `catalog-dcat.ttl`, `datapackage.json`, `csvw/*-metadata.json`, `policy.odrl.jsonld`, `.well-known/tdmrep.json`, `llms.txt`, `okf/bundle.tar.gz`, `okf/site.okfc`, `data/faq.{json,csv}`.
- Security guarantees for `preset: gov` (strict HTML sanitization, SSRF guards, strict CSP generation, path confinement, draft exclusion from public outputs).

### 2.3 Programmatic Package Contracts

The following entrypoints and core APIs are covered by `tests/public-api-v1-contract.test.ts`:

- **`@sorane/core`**:
  - Build & validation: `runBuild`, `validateSiteContent`, `VALIDATE_JSON_SCHEMA_VERSION`, `mergeConfig`, `DEFAULT_CONFIG`, `presetPartial`, `resolveBuildOutputs`, `resolvePermalink`
  - Rendering & utilities: `buildPage`, `renderMarkdown`, `escapeHtml`, `isSafeUrl`, `emitPwaAssets`
  - Export & import: `runDocxExport`, `runPdfExport`, `runImport`
  - Policy & security: `buildSecurityHeadersFile`, `resolveSiteUsagePolicy`, `resolveEffectivePagePolicy`, `buildOdrlPolicyJsonLd`, `buildTdmRepJson`
  - Open data & catalogs: `buildCatalogJsonLd`, `buildCatalogDcatJsonLd`, `buildCatalogDcatTurtle`, `buildFrictionlessDataPackage`, `buildCsvwFiles`
  - Viewers & schemas: `emitGovXmlViewerAssets`, `emitStrictViewerBundle`, `emitXmlSchemas`, `emitXslCatalog`, `emitFontBundle`
- **`@sorane/core/pages-adapter`**:
  - Zero-`node:*` Web Standards Cloudflare Pages middleware: `createPagesMiddleware`, `handlePagesRequest`
- **`@sorane/okf`**:
  - `extract`, `stripFrontmatter`, `parseYaml`, `dumpYaml`, `normalizeConcept`, `parseConcept`, `validateSource`, `validateProfileFormat`, `buildKnowledgeIr`, `packOkfc`, `packOkfcFromIr`, `queryOkfcFts`, `buildOkfcRegistry`
- **`@sorane/search`**:
  - `buildSearchIndex`, `search`, `searchFts`, `IndexStore`, `emitSearchAssets`, `deriveWebIndexFromChunks`, `indexPublicNavigation`, and browser asset subpaths `./assets/{search.mjs,webmcp.mjs,webmcp.css,ai-answer.mjs}`
- **`@sorane/font`**:
  - `createFontProcessor`, `extractCharset`, `plainTextFromHtml`, `buildFontStackCss`, `subsetWoff2`

> **Internal helper exports:** Additional low-level helpers re-exported from `@sorane/core` for monorepo tests and sibling tools are considered **secondary APIs**. Prefer the primary contracts listed above; any future removal of secondary helpers will be preceded by a deprecation notice and deferred until `2.0.0`.

---

## 3. Experimental & Private Surfaces (Excluded from `1.x` SemVer Lock)

The following components are explicitly **opt-in / experimental** or **private** and may evolve in minor releases (always documented in `CHANGELOG.md`):

| Component                                                             | Status                           | Notes                                                                                         |
| --------------------------------------------------------------------- | -------------------------------- | --------------------------------------------------------------------------------------------- |
| `search.webmcp` (`document.modelContext.registerTool`)                | Experimental                     | Tracks the upstream W3C Web Machine Learning WebMCP draft specification.                      |
| `search.ai_answer` (Web Prompt API `LanguageModel`)                   | Experimental                     | Depends on browser-native Prompt API availability.                                            |
| `@sorane/admin-worker`, `@sorane/ssg-worker`, `@sorane/public-worker` | Private (`0.x`, `private: true`) | Reference Cloudflare Workers CMS / Artifacts / Mikaki deployment stack; not published to npm. |
| `site.send` / `view: send-receipt-verifier`                           | Opt-in / Tracking `soraneSend`   | Tracks `sorane-dev/send` PQC delivery protocol schemas (`sorane.delivery.*.v1`).              |

---

## 4. Legacy Compatibility & Deprecations in `1.x`

To avoid unnecessary breakage for existing `0.x` users upgrading to `1.0.0`, the following legacy aliases remain supported throughout `1.x` (marked deprecated for `2.0.0`):

| Legacy Name                                                              | Canonical `1.x` Name             | Status                                                       |
| ------------------------------------------------------------------------ | -------------------------------- | ------------------------------------------------------------ |
| `SORANE_GOV_XML_BIN` / `sorane-gov-xml` binary                           | `SORANE_XML_BIN` / `sorane-xml`  | Deprecated alias (kept in `1.x`, planned removal in `2.0.0`) |
| `initGovXml` Wasm entrypoint                                             | `initXml` (`@sorane/xml` v1.0.0) | Deprecated fallback (kept in `1.x`)                          |
| `build.diagrams.gov_xml`, `build.viewer.gov_xml`, `view: gov-xml-viewer` | Retained as stable `1.x` keys    | Supported throughout `1.x` for backward compatibility        |

---

## 5. Release Channels & Pre-releases

- Stable tags (`vX.Y.Z`) publish to npm under the `latest` dist-tag, tag GHCR container images as `:X.Y.Z`, `:X.Y`, and `:latest`, and publish a non-prerelease GitHub Release with SLSA Build-L3 provenance, CBOM, and SBOM.
- Pre-release tags (`vX.Y.Z-rc.N`, `vX.Y.Z-beta.N`) publish to npm under `--tag next`, do **not** move the container `:latest` tag, and mark the GitHub Release as `prerelease: true`.
