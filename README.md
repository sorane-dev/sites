# 空音 (sorane)

OKF-native static site generator written in TypeScript. Markdown concepts with YAML frontmatter compile into an accessible static site alongside machine-readable outputs for search tools, open-data portals, and AI agents.

Japanese product name: **空音** (sorane). CLI and npm packages keep the `sorane` identifier.

- **Product & documentation site:** https://sorane.dev/ (built from [`website/`](website/) in this repository; mirror at https://ssg.sorane.dev/)
- **Current release:** `v1.0.0` (`npm install @sorane/cli`) ([Releases](https://github.com/sorane-dev/sites/releases) · [Changelog](CHANGELOG.md))

## Highlights

- **OKF v0.3 & `sorane-okf/0.1`–`0.3`** — Supports `article`, `index`, `dataset`, `reference`, `glossary`, `glossary-term`, and `faq` with trust/lifecycle metadata, AI content disclosure, shared topics, and structured `validate --json` checks.
- **Machine-readable outputs** — Per-page `.md` alternates, AI-ready `*.ai.md`, `catalog.jsonld`, `llms.txt`, OKF bundles, SQLite/FTS5 **OKFC** knowledge packs (`okf/site.okfc`, `okf/units/*.okfc`, `okf/registry.json`), and FAQ CSV/JSON exports.
- **Open data & usage policy** — DCAT-AP 3.0.1 / EU HVD (`catalog-dcat.jsonld`, `catalog-dcat.ttl`), Frictionless Data Package v2 (`datapackage.json`), W3C CSVW, and single-source Usage Policy IR (`site.usage_policy` → ODRL 2.2, W3C TDMRep, `Content-Signal`, C2PA/IPTC).
- **Rich diagrams, typesetting & official XML** — Optional `soraneMark` v1.0.0+ native fences (`sorane-render`), browserless Pure Rust PDF export (`sorane-typeset` v1.0.0+, `sorane-dev/typeset`), Mermaid, and `sorane-xml` v1.1.0 (`sorane-dev/xml`, 122 built-in XML fence languages + official Draft 2020-12 JSON Schemas).
- **Privacy-first in-browser views & `soraneSend`** — Built-in WebAssembly official XML/ZIP/PDF viewer (`view: gov-xml-viewer`, Strict-CSP `viewer-strict`, `embed_mode: strict-embed`, signed XSL catalog, JIS-tiered Bunsen font bundle) with offline XXE/XSLT/XSW/PDF security audit, CDR disarming, and XMLDSig/XAdES/PAdES/RFC 3161 verification, plus `soraneSend` PQC E2EE contact discovery & forms (`site.send`) and offline 3-layer PQC receipt verification (`view: send-receipt-verifier`).
- **Search, WebMCP, PWA & fonts** — Zero-backend FTS5 search with offline Service Worker support, experimental native WebMCP tools, opt-in on-device AI answers, installable PWA output, per-page WOFF2 font subsetting, and shared Design Systems (`tokens.yaml`).
- **Cloudflare hosting & Workers** — Strict `_headers` / CSP generation, Cloudflare Pages Functions adapter (`@sorane/core/pages-adapter`) for RFC 9110 Content Negotiation and read-only Remote MCP (`/_mcp`), native contact inbox, and an experimental Artifacts/Mikaki Workers build pipeline.

## Requirements

- **Node.js `>=22.18.0`** (**Node.js 24 LTS** recommended; published `@sorane/*` npm packages ship compiled ESM `.js` + `.d.ts` and work in plain Node.js without `tsx`)

## Quick start

### Install from npm

```bash
npm install @sorane/cli
npx sorane init my-site --preset okf-site
npx sorane validate --cwd ./my-site --json
npx sorane build --cwd ./my-site --clean
```

Optional feature packages (install only when needed):

```bash
npm install @sorane/search   # local sorane index / search + browser search assets
npm install @sorane/font     # fonts.enabled in sorane.yaml
npm install mermaid          # build.diagrams.enabled (client mode)
npm install better-sqlite3   # okfc pack / query and CLI search against site.okfc
```

If a command needs a missing optional package, sorane prints the install command (detecting `npm`/`yarn`/`pnpm` from lockfiles) and prompts in interactive terminals. Pass `--yes` to `index` or `search` to install non-interactively.

### Develop from source

```bash
git clone https://github.com/sorane-dev/sites.git
cd sites
npm ci
npm run build:packages
npm test
npm run build -- --cwd examples/minimal --clean
npm run stats                  # project size / test ratio snapshot
```

The [Test workflow](https://github.com/sorane-dev/sites/actions/workflows/test.yml) publishes `latest.json`, `history.jsonl` and `trend.md` in the `project-stats` artifact on each push to `main`. The job summary shows the last 30 observations. Pull requests publish an isolated `project-stats-preview`.

CI restores up to 400 observations from earlier Test runs on `main`. If the artifacts have expired, collection resumes from the [checked-in history](stats/history.jsonl). To refresh that checkpoint, copy the latest main report's `history.jsonl` into `stats/`, run `npm run stats:trend` and submit both files in a PR.

### Start a new site (AI-assisted)

Run `npx sorane init my-site` for a clean starter, or copy [`template/site/`](template/site/) into your repository for AI-assisted authoring (`AGENTS.md`, `CLAUDE.md`, `GEMINI.md`, `/sorane-content` skill instructions, and a sample CI workflow). See [AI onboarding](https://sorane.dev/ai-onboarding.html).

## CLI

Site projects keep Markdown content under `content/` and configure builds with `sorane.yaml`.

```bash
npx @sorane/cli --version
npx @sorane/cli --help
npx @sorane/cli init [dir] [--preset blog|okf-site|gov] [--title <title>] [--force]
npx @sorane/cli build [--cwd <dir>] [--clean] [--skip-c2pa] [--drafts] [--preview]
npx @sorane/cli watch [--cwd <dir>] [--clean] [--drafts] [--preview]
npx @sorane/cli preview [--cwd <dir>] [--port 4321] [--watch]
npx @sorane/cli validate [--cwd <dir>] [--json] [--mark-lint] [--mark-lint-profile <gov-accessible|agent-skill|madr|standards>]
npx @sorane/cli policy [--cwd <dir>] [--path <url-or-file>] [--json]
npx @sorane/cli index [--cwd <dir>] [--index <path>] [--force] [--drafts] [--yes]
npx @sorane/cli search <query> [--cwd <dir>] [--okfc <path>] [--prefer-index] [--index <path>] [--type <type>] [--tag <slug>] [--k 10] [--json]
npx @sorane/cli export --format <docx|pdf> --cwd <dir> --out <file|dir> [--file <rel.md>] [--html <rel.html>] [--engine <auto|typeset|vivliostyle>] [--pdf-standard <default|pdf-a2b|pdf-ua1|pdf-a2b-ua1>]
npx @sorane/cli import --input <file> --cwd <dir> [--format auto|mt|hatena-diary|wordpress] [--out content/article] [--encoding auto] [--dry-run] [--fetch-images] [--glyph-map <tsv>] [--no-normalize-html]
npx @sorane/cli okfc pack [--cwd <dir>] [--unit <id>] [--out <path>] [--drafts]
npx @sorane/cli office-render <file.docx|xlsx|pptx> [--format pdf|png|pdf-image] [--out <dir>] [--width <px>] [--slides <range>]
```

- `build` generates a fresh output tree and replaces `build.out_dir` on success. Static files belong in `build.static_dir` (default `static/`). `--clean` remains accepted for existing scripts.
- `preview` and builds with `--drafts` or `--preview` write into `.sorane/preview` inside the project and include `draft: true` pages with a preview banner.
- Full CLI documentation: [CLI reference](https://sorane.dev/cli.html).

### Presets

```yaml
preset: blog # lightweight SSG (default behaviour if omitted)
preset: okf-site # full machine-readable outputs, diagrams, archives/tags
preset: gov # okf-site + strict validate quality gates & strict security/CSP defaults
```

See [Configuration — Presets](https://sorane.dev/configuration.html#プリセット).

## OKF profile & content types

空音 implements [Open Knowledge Format (OKF) v0.3](https://github.com/open-knowledge-format/open-knowledge-format/blob/main/SPEC.md) with profiles `sorane-okf/0.1` through `0.3`.

> **Note:** Profile string `sorane-okf/0.2` means "AI disclosure validation" (not "only OKF v0.2"). Upstream OKF v0.3 trust/lifecycle fields (`generated`, `verified`, `sources`, `usage_window`, `status`, `superseded_by`, `stale_after`) are optional on every profile. When `timestamp` is absent, `generated.at` supplies the content date.

Supported concept types (`0.1`/`0.2` support `article` and `index`; `0.3` adds the extended types):

- `article` — blog posts and documentation pages
- `index` — site landing page
- `dataset` — open-data landing page (distributions, license, publisher, DCAT-AP / Frictionless / CSVW)
- `reference` — tabular specifications, code lists, and field references
- `glossary` — multi-term glossary page
- `glossary-term` — standalone single-term page (auto-generates `glossary/terms/index.html`)
- `faq` — Q&A page with `FAQPage` JSON-LD and optional CSV/JSON export

Required OKF fields: `type` and `title`. [Shared topics](docs/shared-topics.md) (`build.topics` + `section_tags`) connect articles, individual FAQ answers, references, and glossary terms through stable tag IDs.

Example article with AI disclosure (`sorane-okf/0.2` or `0.3`) and OKF trust signals:

```yaml
---
type: article
title: Hello OKF
tags: [sorane]
profile: sorane-okf/0.3
generated: { by: human:author, at: 2025-01-01T00:00:00Z }
verified: { by: human:author, at: 2025-01-02T00:00:00Z }
digitalSourceType: compositeWithTrainedAlgorithmicMedia
aiDisclosureNote: Draft edited with an LLM; facts verified by the author.
---
Body markdown here.
```

See [OKF profile](https://sorane.dev/okf-profile.html) and [AI content disclosure](https://sorane.dev/ai-disclosure.html).

## Build outputs

Lite defaults (no `preset:` or `preset: blog`) emit HTML, `feed.xml`, `sitemap.xml`, `robots.txt`, and `_headers` (when `build.security.emit_security_headers` is enabled, which defaults to `true`). Full OKF/agent outputs are enabled by `preset: okf-site` / `gov` or explicit config:

| Path                                                     | Purpose                                                              | Lite default | `okf-site` / `gov` |
| -------------------------------------------------------- | -------------------------------------------------------------------- | ------------ | ------------------ |
| `*.html`                                                 | Human-readable pages (plus `404.html`)                               | on           | on                 |
| `feed.xml` / `sitemap.xml` / `robots.txt`                | Syndication & crawlers                                               | on           | on                 |
| `_headers` / `_redirects`                                | Security/CSP/policy headers & redirect rules                         | on / opt-in  | on / opt-in        |
| `*.md`                                                   | OKF native alternate source                                          | off          | on                 |
| `*.ai.md`                                                | AI-ready Markdown (`build.outputs.ai_markdown`, via `sorane-render`) | off          | opt-in             |
| `catalog.jsonld`                                         | schema.org site catalog (`dataset[]` / `hasPart[]`)                  | off          | on                 |
| `catalog-dcat.jsonld` / `catalog-dcat.ttl`               | DCAT-AP 3.0.1 / EU HVD catalog (`site.open_data.dcat_catalog`)       | off          | opt-in             |
| `datapackage.json` / `csvw/*-metadata.json`              | Frictionless Data Package v2 & W3C CSVW (`site.open_data`)           | off          | opt-in             |
| `policy.odrl.jsonld` / `.well-known/tdmrep.json`         | ODRL 2.2 & W3C TDMRep (`site.usage_policy`)                          | off          | opt-in             |
| `.well-known/sorane-send.json` / `.well-known/webfinger` | `soraneSend` signed organization discovery (`site.send`)             | off          | opt-in             |
| `llms.txt`                                               | LLM site guide                                                       | off          | on                 |
| `okf/bundle.tar.gz`                                      | OKF bundle `{type}/{slug}.md`                                        | off          | on                 |
| `okf/site.okfc`                                          | OKFC site pack (SQLite + FTS5)                                       | off          | on                 |
| `okf/units/*.okfc` / `okf/registry.json`                 | Multi-unit OKFC packs & registry (`build.okfc`)                      | off          | on                 |
| `okf/glossary.tar.gz`                                    | Standalone glossary term bundle (`build.outputs.glossary_bundle`)    | off          | opt-in             |
| `data/faq.json` / `data/faq.csv`                         | Public FAQ dataset (`build.outputs.faq_data`)                        | off          | opt-in             |

## Key features

### Usage policy & content rights (`site.usage_policy`)

Declare machine-readable rights (TDM, AI training, AI inference input, search, commercial use, academic research exception, attribution, temporal/spatial constraints, and path/page overrides) once in `sorane.yaml`. sorane compiles it consistently to:

- W3C ODRL 2.2 (`policy.odrl.jsonld`)
- W3C TDMRep (`.well-known/tdmrep.json`, HTML `<meta>`, HTTP `TDM-Reservation` / `TDM-Policy` headers)
- `Content-Signal` (`robots.txt` and `_headers`)
- Optional visible footer badge (`show_badge: true`)
- Static image metadata mapping for C2PA (`c2pa.training-mining`) and IPTC (`XMP-plus:DataMining`)

Inspect effective rules per URL with `sorane policy --cwd <dir> [--path <url>] [--json]`.

### Open data & DCAT-AP 3.0 (`site.open_data`)

Sites with `type: dataset` pages can emit DCAT-AP 3.0.1 JSON-LD and W3C Turtle 1.1 (`catalog-dcat.ttl`) including `dcat:DatasetSeries`, `dcat:DataService`, `dcat:CatalogRecord`, EU HVD (`applicableLegislation` / `hvdCategory`), `@language` i18n literals, and `spdx:checksum` (`sha256`/`sha384`/`sha512`), alongside Frictionless Data Package v2 (`datapackage.json`) and W3C CSVW (`csvw/*-metadata.json`) enriched from `static/` CSV files.

Try the open-data example:

```bash
npx @sorane/cli validate --cwd examples/open-data --json
npx @sorane/cli index --cwd examples/open-data --force
npx @sorane/cli build --cwd examples/open-data --clean
```

See [`examples/open-data/README.md`](examples/open-data/README.md) and [Open Data Portal harvesting](https://sorane.dev/open-data-harvesting.html).

### `soraneMark`, diagrams, typesetting & `sorane-xml`

To render rich Markdown fences in a static build, install `sorane-render` from [soraneMark](https://github.com/sorane-dev/mark) or set `SORANE_MARKUP_BIN` to the binary path, then enable native fences in `sorane.yaml`:

```yaml
build:
  diagrams:
    enabled: true
    native: true
    # Optional single theme: "light", "dark", or project-relative YAML path.
    # theme: light
    # theme_tokens_css: tokens/dads.css   # requires a YAML theme file
    # no_config: true                     # default: prevents ancestor sorane-mark.toml dual-theme errors
```

The native renderer handles its supported fences (prompts, packet diagrams, structured data previews, security callouts, etc.) and emits `assets/sorane-mark.css` (overridable via `templates/default/assets/sorane-mark.css`). Ordinary code remains selectable code; `mermaid.mode: off` keeps Mermaid as source; when `native: true`, client-side Mermaid assets are skipped so no diagram runtime ships to the browser.

Optional integrations with `soraneMark` v1.0.0+ / `sorane-typeset` v1.0.0+ (`sorane-dev/typeset`) / `sorane-xml` v1.1.0 (`sorane-dev/xml`):

- **Pure Rust PDF export**: `sorane export --format pdf --engine <auto|typeset|vivliostyle> [--pdf-standard pdf-a2b|pdf-ua1|pdf-a2b-ua1]` uses `sorane-typeset` (`SORANE_TYPESET_BIN`) for browserless PDF export.
- **Document linting**: `sorane validate --mark-lint [--mark-lint-profile gov-accessible|agent-skill|madr|standards]` (or `build.quality.mark_lint`) runs `sorane-render --lint-json` (and optional `--verify-decisions-json`).
- **AI-ready Markdown**: `build.outputs.ai_markdown: true` emits `*.ai.md` via `sorane-render --ai-markdown` while leaving OKF `*.md` alternates intact.
- **Official & structured XML fences**: `build.diagrams.gov_xml` (`true` or `{ views_dir, views, binary }`) integrates `sorane-xml` (`SORANE_XML_BIN`, with legacy `SORANE_GOV_XML_BIN` fallback) to render **122 built-in XML fence languages** (`gov-xml`, `egov-xml`, `egov-law-xml`, `etax`, `eltax`, `tax-cert`, `etax-poa`, `tax-deduction`, `jp-clins`, `seijishikin`, `political-funds`, `shakensho-xml`, `oss-xml`, `sdmx-xml`, `estat-xml`, `nenkin-xml`, `hellowork-xml`, `shaho-xml`, `eegs-xml`, `dcndl`, `e2b-r3`, `crs-xml`, `cbcr-xml`, `eforms-xml`, `cii-xml`, `akn-xml`, `moj-touki`, `moj-map`, `edinet-xbrl`, `ixbrl`, `pmda-xml`, `myna-xml`, `fhir-xml`, `jp-pint`, `peppol-ubl`, `iso20022`, `jma-xml`, `cap-xml`, `jpo-xml`, `boring-xml`, `cals-xml`, `landxml`, `gsi-gml`, `plateau-gml`, `kml`, `gpx-xml`, `cyclonedx-xml`, `spdx-xml`, `jvn-xml`, `scap-xml`, `jats-xml`, `epub-opf`, `tei-xml`, `ifc-xml`, `dcat-xml`, `saml-xml`, `xacml-xml`, `ooxml-xml`, `odf-xml`, `rss-xml`, `atom-xml`, plus custom `xml_view` `fence_languages`) with `layout=table|svg|markdown|source` (`layout=form` requires `build.security.strict_html: false` and `allow_embeds: true`) and `source=full`, and validates configured `views_dir`/`views` definitions during `sorane validate`.

### Built-in privacy-first views & `soraneSend`

- **Official XML / ZIP / PDF viewer (`view: gov-xml-viewer`, `viewer-strict`, `embed_mode: strict-embed`)**: Page frontmatter `view: gov-xml-viewer` (plus optional `build.viewer.gov_xml` config) emits a 100% local, privacy-first browser viewer powered by bundled `@sorane/xml` v1.1.0 WebAssembly (`assets/gov-xml-viewer/`). Features include structured inspection across 46 official/statistical/enterprise/PDF formats, interactive 3D & 2D geospatial/cadastral previews (MOJ map, GSI/FGD GML & DEM, PLATEAU CityGML, J-LandXML, KML/GPX, borehole logs), pure-Rust PDF-to-SVG rendering & PDF security audit/CDR, EDINET XBRL/iXBRL, PMDA/E2B(R3), OECD/EU/OASIS formats, offline XXE/XSLT/XSW static security audit (`auditXmlSecurityJson`), CDR disarming (`disarmDocumentJson`), PII redaction (`redactDocumentJson`), semantic XML diff (`diffXmlJson`), full-document Bunsen Mincho / IVS coverage (`extractFontCoverageXmlJson`), offline XMLDSig / XAdES・PAdES LTV + RFC 3161 timestamp verification, standalone printable HTML export, pure-Rust XSLT 1.0 sandboxed form preview, WebMCP 10 tools & server handoff (`sorane.handoff.v1`), Strict-CSP split deployment (`strict_viewer`), signed XSL catalog (`xsl_catalog`), JIS-tiered Bunsen font bundles (`font_bundle`), official Draft 2020-12 JSON Schema hosting (`emit_schemas`), and scoped per-path CSP overrides in `_headers`.
- **`soraneSend` organization discovery (`site.send`)**: Integrates [soraneSend](https://github.com/sorane-dev/send) (`{ descriptor, webfinger, acct }`): validates signed `sorane.delivery.wellknown.v1` descriptors (`did:jwk` ↔ `key_hash` binding, department bindings, HTTPS relay SSRF guard, COSE_Sign1 proof payload match) during `sorane validate` and `sorane build`, emits `/.well-known/sorane-send.json` and RFC 7033 `/.well-known/webfinger`, and appends scoped CORS / `Cross-Origin-Resource-Policy: cross-origin` / `Content-Type` rules in `_headers`.
- **PQC E2EE contact form (`site.contact.form.transport: "sorane-send"`)**: With optional `department` and `allow_attachments: true`, turns the static contact page into a zero-knowledge, browser-side post-quantum E2EE (`X-Wing` + ephemeral `ML-DSA-65`) submission form backed by `site.send`. Pins organization/department `key_hash`, `did`, and HTTPS relay URL from the verified descriptor, emits the CSP-strict client bundle (`assets/contact-send-*.mjs`), allows downloading the signed L1 `SubmissionReceiptCredential` JSON, avoids D1 plaintext storage, and emits a scoped per-path `connect-src` CSP override in `_headers` for only the pinned relay origin(s).
- **Offline PQC receipt verifier (`view: send-receipt-verifier`)**: Emits a 100% offline, strict-CSP in-browser PQC receipt verifier (`assets/send-receipt-verifier/`) for 3-layer `sorane.delivery.receipt_bundle.v1` JSON bundles and standalone L1/L2/L3 W3C receipt credentials (`ML-DSA-65` / `gov-pqc-2027` + PQC timestamp verification, optional local original-document `doc_sha256` matching, automatic site organization DID cross-check when `site.send` is enabled, and `soraneMark`-compatible Markdown / printable HTML certificate export) with zero external network calls and automatic linking from `transport: "sorane-send"` contact pages.

### Search, offline FTS, WebMCP & on-device AI answers

Search uses SQLite FTS5 trigram indexes with no embedding model or external server runtime:

```bash
npx @sorane/cli index --cwd examples/minimal --force   # update local .sorane/index.db
npx @sorane/cli search "OKF" --cwd examples/minimal    # search OKFC pack if present, else local index
npx @sorane/cli build --cwd examples/minimal --clean
```

`sorane index` maintains the local working index. `sorane build` regenerates browser search data from current content, while OKFC is the pack created for sharing and distribution. `sorane search` uses `dist/okf/site.okfc` when present; pass `--prefer-index` to query the local working index.

Search uses two UI layers:

- **Header search** (all pages after `sorane index`) — compact box without type facets
- **Dedicated page** (`content/search.md` with `view: search`) — full UI with OKF type & provenance facets, intro copy, `SearchAction` JSON-LD target, offline Service Worker FTS, and `site.okfc` download link

Opt-in browser-side AI summarization (`search.ai_answer: true` or `{ max_sources, query_expansion }`) uses the browser's built-in Web Prompt API (`LanguageModel`) via `@sorane/search/assets/ai-answer.mjs` to summarize grounded search results locally.

#### Experimental native WebMCP

Opt in to native WebMCP (`document.modelContext.registerTool()` per the [WebMCP draft](https://webmachinelearning.github.io/webmcp/)):

```yaml
search:
  webmcp:
    read_page: true
    # Optional: project-relative sorane-render chunk output.
    mark_chunks_dir: .work/passages
    datasets: true
    knowledge_packs: true
    contact: true
```

Setting `search.webmcp: true` exposes only `search_site` (`query`, optional `type`/`source`, `tags`, `lang`, inclusive `updated_after`/`updated_before`, `group_by_page`, `offset`, `limit` 1–20; supports filter-only browsing sorted newest-first, normalized full/half width, case, and hiragana/katakana). Postprocessors can call `indexPublicNavigation` from `@sorane/search` on the final manifest before generating offline assets, and a search index may set `faq_ranker` to a sibling module exporting `rankFaq(query, { signal })`.

Additional tools are enabled independently:

- `read_page({url, section?})`: full content or heading section, TOC, dates, sources, verification history, and AI disclosure (supports `section_sources` and structured `items` for archives/tags/glossary; postprocessors can use `webMcpListSection`, `webMcpGeneratedList`, and `extendWebMcpLists`).
- `find_passages({query?, current_page?, limit?})`: enabled by `read_page: true`; retrieves cited passages from the public Knowledge IR (or `mark_chunks_dir` `.chunks.json` exports when present). Set `webmcp_passages: false` on duplicate/navigational pages to omit them from passage retrieval while keeping them readable.
- `get_dataset({url})`: distribution links, formats, sizes, checksums, license, and publisher without downloading files.
- `get_knowledge_pack({url?})`: emitted OKFC download links and scope (requires `build.outputs.okfc`).
- `prepare_contact({fields, overwrite?})`: fills a visible form marked `data-webmcp-contact`, preserves existing text by default, and leaves submission to the user.

Batch-export soraneMark RAG chunks for `mark_chunks_dir`:

```bash
sorane-render --no-config --target rag --chunks-json --attach-footnotes \
  --repeat-table-headers --expand-fences --out-dir .work/passages content/
```

Additional content is written to `assets/webmcp-content.json`. Full page bodies are included **only** when `read_page: true` is explicitly set (even if `search_snippet_only: true`). Preview and draft builds omit WebMCP registration. Custom themes can omit the search form and keep the generated `search.mjs` module and its `<head>` attributes to expose the same tools.

For local browser testing, enable `chrome://flags/#enable-webmcp-testing` or run the Playwright suite:

```bash
npm run test:e2e -- tests/e2e/webmcp-*.spec.ts
```

### Design systems, font subsetting, PWA & analytics

- **Shared Design Systems (`design_system`)**: Loads project-local `DesignSystems/<name>/tokens.yaml` (shared with `soraneDocs`) into a versioned stylesheet and maps tokens to `--sm-*` custom properties for `soraneMark`. See [`examples/faq-site/`](examples/faq-site/).
- **Font subsetting (`@sorane/font`)**: Per-page WOFF2 subsetting via bunsen WASM (allsorts). Pages with `noFontEmbedding: true` fall back to system fonts:

  ```yaml
  fonts:
    enabled: true
    cache_dir: .sorane/cache/fonts
    skip_key: noFontEmbedding
    roles:
      body: ["Noto Sans JP"]
    sources:
      "Noto Sans JP":
        source: assets/fonts/NotoSansJP-VF.ttf
        weight: "100 900"
  ```
- **Installable PWA & offline pages (`build.pwa`)**: Emits a manifest and scope-specific service worker for HTTPS sites. Place two square PNG icons under `static/` and list additional offline files in `precache`. Custom postprocessors should call `emitPwaAssets(outDir, config, additionalFiles)` from `@sorane/core` after rewriting output files so offline cache versions stay accurate.

  ```yaml
  build:
    pwa:
      short_name: Example
      theme_color: "#14583f"
      background_color: "#ffffff"
      icon_192: static/icon-192.png
      icon_512: static/icon-512.png
      precache:
        - faq.html
  ```
- **Google Analytics (`site.google_analytics_id`)**: Optional GA4 measurement ID (`G-XXXXXXXXXX`) for public static builds; automatically adds the tag origin and initialization hash to `_headers` CSP, and omits the tag on preview/draft builds.

### Image metadata & C2PA

Optional passes for raster images under `static/` and inline Markdown images:

```yaml
build:
  image_metadata:
    enabled: false
    exiftool: exiftool
    manifest: asset-provenance.yaml
  c2pa:
    enabled: false
    embed: true
    binary: c2patool
```

Requires `content/asset-provenance.yaml` and external tools (`exiftool`, `c2patool`) when enabled. Use `sorane build --skip-c2pa` to omit signing in reproducible CI snapshots.

## Cloudflare hosting & Workers

- **Cloudflare Pages Functions adapter (`@sorane/core/pages-adapter`)**: Zero-`node:*` Web Standards middleware (`templates/cloudflare/functions/_middleware.ts`) adding RFC 9110 `Accept` Content Negotiation (`text/markdown`, `text/turtle`, `application/ld+json`), discovery `Link` headers, and read-only JSON-RPC 2.0 Remote MCP (`POST /_mcp`) to static Cloudflare Pages sites.
- **Cloudflare access logs & TLS baseline**: See [`templates/cloudflare/README.md`](templates/cloudflare/README.md) for optional Logpush → R2, Pages Web Analytics, and TLS 1.3 / PQC baseline settings.
- **Native contact forms & inbox**: See [`docs/native-contact.md`](docs/native-contact.md) for Sorane-generated forms, `/_contact` Worker routes, D1 storage with 30-day retention, and optional owner email notifications.
- **Experimental Workers CMS / build pipeline**: An experimental [management Worker](packages/admin-worker/README.md) reuses Mikaki OIDC authentication with site-specific roles. Its [Workers pipeline](packages/ssg-worker/README.md) reads Cloudflare Artifacts commits, runs sorane validation/builds, previews immutable R2 candidates via the [public Worker](packages/public-worker/README.md), and publishes the exact approved files (plus publication-approval HMAC webhooks / WebSub notifications and Content Negotiation / Remote MCP). See [`docs/artifacts-mikaki-development.md`](docs/artifacts-mikaki-development.md) for the qualified development deployment ([published sample](https://sorane-dev-public.masanork.workers.dev/demo/)). Publication requires explicit human approval; independent AI execution and repository-write delegation remain unconnected.

## Product & docs site

The product site lives in [`website/`](website/) and is built with 空音 itself:

```bash
npm run build -- --cwd website --clean
```

Cloudflare Pages serves `website/dist` at **https://sorane.dev/** (canonical) and **https://ssg.sorane.dev/** (see `.github/workflows/pages.yml`).

## Distribution & supply chain

| Method                 | Status                                             | Reference                                                                                      |
| ---------------------- | -------------------------------------------------- | ---------------------------------------------------------------------------------------------- |
| `npx @sorane/cli`      | Published (`1.0.0`, npm provenance)                | `@sorane/cli`, `@sorane/core`, `@sorane/okf`, `@sorane/search`, `@sorane/font`                 |
| GitHub Releases        | Available (`v1.0.0`)                               | 5 npm tarballs, source archive, SBOM, CBOM, `.sha256`/`.sha384`, SLSA Build-L3 `.intoto.jsonl` |
| Docker / GHCR          | Published (`amd64` / `arm64`, provenance attested) | `ghcr.io/sorane-dev/sites:latest` (and `:1.0.0`)                                               |
| Homebrew               | Formula in repo                                    | [`Formula/sorane.rb`](Formula/sorane.rb)                                                       |
| `git clone` + `npm ci` | Available                                          | https://github.com/sorane-dev/sites                                                            |

Run the container image against a mounted site directory:

```bash
docker run --rm --user "$(id -u):$(id -g)" \
  -v "$PWD:/workspace" ghcr.io/sorane-dev/sites:latest \
  build --cwd /workspace --clean
```

The container includes the CLI, FTS search, and font package. Client/build Mermaid diagram integrations require installing the optional Mermaid packages.

To verify release artifacts, SLSA Build-L3 provenance, SHA-256/SHA-384 sidecars, and BOM attestations, follow [`docs/release-verification.md`](docs/release-verification.md).

Publish workspace packages (maintainers):

```bash
npm run publish:workspaces
```

## Development checks

```bash
npm run build:packages
npm test
npm run typecheck
npm run workers:types
npm run workers:check
npm run test:coverage
npm run test:e2e
npm run cbom-check
npm run schemas:check
npm run test:packed-faq
```

Coverage uses one configuration, `.c8rc.json`, for the gate, LCOV, and JSON summary (thresholds: 90% lines, 65% branches, 60% functions). One test run produces `coverage/lcov.info` and `coverage/coverage-summary.json`; `test:coverage:lcov` is an alias for the same run.

`scripts/test-coverage.ts` preloads the existing `tsx` ESM loader in both tests and child CLIs (including commands that change directory) on the same Node executable, and rejects missing source maps or mixed transforms before accepting a report. See [tsx entry-point registration](https://tsx.hirok.io/dev-api/entry-point) and [c8 source-map support](https://github.com/bcoe/c8#source-map-support).

### Static artifact digest verification

`await artifactDigest("dist")` in `scripts/artifact-digest.mjs` walks directories in lexicographical filename order, serializes each file's relative path and content SHA-256 into a newline-delimited JSON array stream, and computes an overall SHA-256 digest. Empty trees and symlinks are rejected; timestamps, permissions, and empty directories are excluded. Store digests outside the published directory. `npm run test:packed-faq` also verifies generated artifact integrity.

## Documentation index

- **User docs (`sorane.dev`)**: [`website/content/`](website/content/) (`getting-started.md`, `features.md`, `cli.md`, `configuration.md`, `diagrams.md`, `xml-viewer.md`, `xml-viewer-strict.md`, `okf-profile.md`, `open-data-harvesting.md`, `ai-disclosure.md`, `ai-onboarding.md`, `deployment.md`, `releases.md`, `supply-chain.md`)
- **Governance & stability**: [`docs/v1-stability-policy.md`](docs/v1-stability-policy.md) · [`SECURITY.md`](SECURITY.md) · [`CONTRIBUTING.md`](CONTRIBUTING.md)
- **Topic guides (`docs/`)**: [`shared-topics.md`](docs/shared-topics.md) · [`native-contact.md`](docs/native-contact.md) · [`release-verification.md`](docs/release-verification.md) · [`artifacts-mikaki-development.md`](docs/artifacts-mikaki-development.md)
- **Workers & hosting**: [`packages/admin-worker/README.md`](packages/admin-worker/README.md) · [`packages/ssg-worker/README.md`](packages/ssg-worker/README.md) · [`packages/public-worker/README.md`](packages/public-worker/README.md) · [`templates/cloudflare/README.md`](templates/cloudflare/README.md) · [`deployment/production/README.md`](deployment/production/README.md)
- **Templates & examples**: [`template/site/`](template/site/) · [`examples/minimal/`](examples/minimal/) · [`examples/open-data/`](examples/open-data/) · [`examples/faq-site/`](examples/faq-site/)
