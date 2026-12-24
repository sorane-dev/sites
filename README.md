# 空音 (sorane)

OKF-native static site generator. Markdown concepts with YAML frontmatter become a static site with machine-readable outputs for agents and search tools.

[Shared topics](docs/shared-topics.md) connect articles, individual FAQ answers, references and glossary terms through stable tag IDs.

## soraneMark fences

To render rich Markdown fences in a static build, install `sorane-render` from
[soraneMark](https://github.com/sorane-dev/mark) or set `SORANE_MARKUP_BIN` to the
binary path, then enable native fences in `sorane.yaml`.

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

The native renderer handles its supported fences, including prompts, packet
diagrams and structured data previews, and automatically emits and links
`assets/sorane-mark.css` (overridable via `templates/default/assets/sorane-mark.css`).
Ordinary code remains selectable code. The `mermaid.mode: off` setting still
leaves Mermaid source as code. When `native: true`, client-side Mermaid assets
are skipped. The static build embeds the rendered markup and keeps the renderer
out of the browser.

Optional integrations with `soraneMark` v0.11.0+ / `sorane-typeset` / `sorane-gov-xml` v0.9.0+:

- `sorane export --format pdf --engine <auto|typeset|vivliostyle> [--pdf-standard pdf-a2b|pdf-ua1|pdf-a2b-ua1]` uses `sorane-typeset` (`SORANE_TYPESET_BIN`) for browserless Pure Rust PDF export.
- `sorane validate --mark-lint [--mark-lint-profile gov-accessible|agent-skill|madr|standards]` (or `build.quality.mark_lint`) runs `sorane-render --lint-json`.
- `build.outputs.ai_markdown: true` emits `*.ai.md` via `sorane-render --ai-markdown` while leaving OKF `*.md` alternates intact.
- `build.diagrams.gov_xml` (`true` or `{ views_dir, views, binary }`) integrates `sorane-gov-xml` (`SORANE_GOV_XML_BIN`) to render official and structured XML fences (61 built-in languages including `gov-xml`, `egov-xml`, `egov-law-xml`, `etax`, `eltax`, `tax-deduction`, `moj-touki`, `moj-map`, `edinet-xbrl`, `ixbrl`, `pmda-xml`, `myna-xml`, `fhir-xml`, `jp-pint`, `peppol-ubl`, `iso20022`, `jma-xml`, `cap-xml`, `jpo-xml`, `boring-xml`, `cals-xml`, `landxml`, `gsi-gml`, `plateau-gml`, `kml`, `gpx-xml`, `cyclonedx-xml`, `spdx-xml`, `jvn-xml`, `scap-xml`, `jats-xml`, `epub-opf`, `tei-xml`, `ifc-xml`, `dcat-xml`, `saml-xml`, `xacml-xml`, `ooxml-xml`, `odf-xml`, `rss-xml`, `atom-xml`, plus custom `xml_view` `fence_languages`) with `layout=table|svg|markdown|source` (`layout=form` requires `build.security.strict_html: false` and `allow_embeds: true`) and `source=full`, and validates configured `views_dir`/`views` JSON definitions during `sorane validate`.
- `view: gov-xml-viewer` in page frontmatter (plus optional `build.viewer.gov_xml` config) emits a 100% local, privacy-first Japanese official XML / ZIP browser viewer powered by bundled `@sorane/gov-xml` v0.9.0 WebAssembly (`assets/gov-xml-viewer/`), complete with structured inspection, geospatial/cadastral SVG previews (MOJ map, GSI/FGD GML, PLATEAU CityGML, LandXML, KML/GPX, borehole logs), EDINET XBRL/iXBRL, PMDA package inserts, security/SBOM/publishing/enterprise XML (CycloneDX, SPDX, JVN, SCAP/OVAL/XCCDF, JATS, EPUB, TEI, IFCXML, DCAT, SAML/XACML, OOXML/ODF, RSS/Atom), offline XXE/XSLT/XSW static security audit (`auditXmlSecurityJson`), offline XMLDSig + RFC 3161 timestamp verification and embedded signer/TSA certificate display, standalone printable HTML export, pure-Rust XSLT 1.0 sandboxed form preview, SVG/Markdown/JSON IR tabs, custom `xml_view` v2 JSON support, and scoped per-path CSP overrides in `_headers` (including automatic offline `default-src 'none'; connect-src 'none'` CSP for self-contained `viewer.html`).
- `site.send` (`{ descriptor, webfinger, acct }`) integrates [soraneSend](https://github.com/sorane-dev/send) organization discovery: validates signed `sorane.delivery.wellknown.v1` descriptors (`did:jwk` ↔ `key_hash` binding, department bindings, HTTPS relay SSRF guard, COSE_Sign1 proof payload match) during `sorane validate` and `sorane build`, emits `/.well-known/sorane-send.json` and RFC 7033 `/.well-known/webfinger`, and appends scoped CORS / `Cross-Origin-Resource-Policy: cross-origin` / `Content-Type` rules in `_headers`.
- `site.contact.form.transport: "sorane-send"` (with optional `department` and `allow_attachments: true`) turns the static contact page into a zero-knowledge, browser-side post-quantum E2EE (`X-Wing` + ephemeral `ML-DSA-65`) submission form backed by `site.send`: pins the organization/department `key_hash`, `did`, and HTTPS relay URL from the verified descriptor, emits the CSP-strict client bundle (`assets/contact-send-*.mjs`), allows downloading the signed L1 `SubmissionReceiptCredential` JSON, avoids D1 plaintext storage, and emits a scoped per-path `connect-src` CSP override in `_headers` for only the pinned relay origin(s).
- `view: send-receipt-verifier` in page frontmatter emits a 100% offline, strict-CSP in-browser PQC receipt verifier (`assets/send-receipt-verifier/`) for 3-layer `sorane.delivery.receipt_bundle.v1` JSON bundles and standalone L1/L2/L3 W3C receipt credentials (`ML-DSA-65` / `gov-pqc-2027` + PQC timestamp verification, optional local original-document `doc_sha256` matching, automatic site organization DID cross-check when `site.send` is enabled, and `soraneMark`-compatible Markdown / printable HTML certificate export) with zero external network calls and automatic linking from `transport: "sorane-send"` contact pages.

Japanese product name: **空音** (sorane). CLI and npm packages keep the `sorane` identifier.

- **Product site:** https://sorane.dev/ (built from `website/` in this repo; also available at https://ssg.sorane.dev/)

## Requirements

- Node.js >= 23.6 (TypeScript sources run natively; no compile step)

## Quick start

```bash
npm install
npm test
npm run build -- --cwd examples/minimal --clean
npm run stats                  # project size / test ratio snapshot
```

Or install the CLI from npm:

```bash
npm install @sorane/cli
npx sorane build --cwd ./my-site --clean
```

Optional feature packages (install when needed):

```bash
npm install @sorane/search   # local sorane index / search + search page assets
npm install @sorane/font       # fonts.enabled in sorane.yaml
npm install mermaid            # build.diagrams.enabled (client mode)
```

If a command needs a missing package, sorane prints `npm install <pkg>` and may prompt to install (TTY). Use `--yes` on `index` / `search` to install non-interactively.

## New site (AI-assisted)

Copy [`template/site/`](template/site/) into your own GitHub repo. It includes **AGENTS.md** (Cursor, Claude Code, Antigravity, Codex, …), Cursor rules, and a sample CI workflow. See [AI onboarding](https://ssg.sorane.dev/ai-onboarding.html).

## CLI

An experimental [management Worker](packages/admin-worker/README.md) reuses
Mikaki OIDC authentication with site-specific roles. Its
[Workers pipeline](packages/ssg-worker/README.md) reads Artifacts commits, runs
sorane validation/builds, previews immutable R2 candidates and publishes the
exact approved files. A dedicated [Artifacts / Mikaki development environment](docs/artifacts-mikaki-development.md)
is deployed and qualified with real Passkey login, site authorization, a remote
Artifacts/Queue build, R2 preview and exact-candidate publication. The
[published sample](https://sorane-dev-public.masanork.workers.dev/demo/) is live.
Repository-scoped Artifacts push notifications can now create proposals and
build automatically. [Manuscript drafts](packages/admin-worker/README.md#manuscript-drafts)
can overlay generated Markdown on a pinned Artifacts commit for validation,
preview and exact approval. Publication still requires human approval;
independent AI execution and repository-write delegation remain unconnected.

```bash
npx @sorane/cli build [--cwd <dir>] [--clean] [--skip-c2pa]
npx @sorane/cli watch [--cwd <dir>] [--clean]
npx @sorane/cli validate [--cwd <dir>]
npx @sorane/cli index [--cwd <dir>] [--index <path>] [--force] [--yes]
npx @sorane/cli search <query> [--cwd <dir>] [--type article] [--tag <slug>] [--json] [--yes]
```

The CLI builds a fresh output tree and replaces `build.out_dir` after a successful build. Put files that should be copied into the site's static source directory. `--clean` remains accepted for existing scripts. `preview` and builds with `--drafts` or `--preview` use `.sorane/preview` inside the project.

Site projects keep content in a separate directory and configure the build with `sorane.yaml`.

### Presets

```yaml
preset: blog        # lightweight SSG (default behaviour if omitted)
preset: okf-site    # full machine-readable outputs, diagrams, archives/tags
preset: gov         # okf-site + strict validate quality gates
```

See [configuration](https://ssg.sorane.dev/configuration.html#プリセット) on ssg.sorane.dev.

## OKF profile

空音 implements [Open Knowledge Format (OKF) v0.2](https://github.com/GoogleCloudPlatform/open-knowledge-format/blob/main/SPEC.md) with profiles `sorane-okf/0.1` through `0.3` (extended types and open-data metadata in `0.3`).

**Note:** profile string `sorane-okf/0.2` means “AI disclosure validation”, not “only OKF v0.2”. Upstream OKF v0.2 trust fields (`generated`, `verified`, `sources`, `status`, `stale_after`) are optional on every profile. When `timestamp` is absent, `generated.at` supplies the content date.

Supported concept types:

- `article` — blog posts
- `index` — site landing page

Required OKF field: `type`. Profile adds `title` for all supported types.

Example article with AI disclosure (`sorane-okf/0.2` profile) and OKF trust signals:

```yaml
---
type: article
title: Hello OKF
tags: [sorane]
profile: sorane-okf/0.2
generated: { by: human:author, at: 2025-01-01T00:00:00Z }
verified: { by: human:author, at: 2025-01-02T00:00:00Z }
digitalSourceType: compositeWithTrainedAlgorithmicMedia
aiDisclosureNote: Draft edited with an LLM; facts verified by the author.
---

Body markdown here.
```

See [OKF profile](https://ssg.sorane.dev/okf-profile.html) and [AI content disclosure](https://ssg.sorane.dev/ai-disclosure.html) for image provenance (IPTC XMP, C2PA) and `content/asset-provenance.yaml`.

## Google Analytics

Set the GA4 measurement ID in `sorane.yaml` to enable the Google tag on generated public pages.

```yaml
site:
  google_analytics_id: G-XXXXXXXXXX
```

The build includes the tag's script origin and initialization hash in the generated
`_headers` Content Security Policy. Preview builds and builds that include drafts omit the tag.

## Build outputs

Lite defaults (no `preset:` or `preset: blog`) emit HTML, `feed.xml`, `sitemap.xml`, and `robots.txt`. Full OKF/agent outputs require `preset: okf-site` or explicit `build.outputs`:

| Path | Purpose | Lite default |
|---|---|---|
| `*.html` | Human-readable pages | on |
| `feed.xml` / `sitemap.xml` / `robots.txt` | Syndication / crawlers | on |
| `*.md` | OKF native alternate source | off |
| `catalog.jsonld` | schema.org site catalog | off |
| `llms.txt` | LLM site guide | off |
| `okf/bundle.tar.gz` | OKF bundle `{type}/{slug}.md` | off |
| `okf/site.okfc` | OKFC site pack (SQLite + FTS5) | off |
| `okf/units/*.okfc` | OKFC content units (`build.okfc`) | off |
| `okf/registry.json` | Multi-OKFC index for agents | off |

## Font subsetting

bunsen WASM (allsorts) per-page WOFF2 subsetting. Configure in `sorane.yaml`:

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

Pages with `noFontEmbedding: true` in frontmatter use system fonts.

## Search

Search uses SQLite FTS5 trigram indexes. It needs no embedding model or external runtime.

```bash
npx @sorane/cli index --cwd examples/minimal --force   # update local .sorane/index.db
npx @sorane/cli search "OKF" --cwd examples/minimal   # search OKFC pack if present, else local index
npx @sorane/cli build --cwd examples/minimal --clean
```

`sorane index` maintains the local working index. `sorane build` regenerates browser search data from the current content, while OKFC is the pack created for sharing and distribution. `sorane search` uses the OKFC pack when present; pass `--prefer-index` to search the local working index.

Search uses two UI layers:

- **Header search** (all pages after `sorane index`) — compact box, no type facet
- **Dedicated page** (`content/search.md` with `view: search`) — full UI with OKF type facets, intro copy, `SearchAction` JSON-LD target

See `examples/minimal/content/search.md`. Header-only sites can omit `search.md`; open-data / gov sites usually keep it.

Opt in to experimental native WebMCP:

```yaml
search:
  webmcp: true
```

Supported browsers discover a single `search_site` tool with this setting. It accepts `query`,
optional `type` / `source`, `tags` (all must match), `lang`, and inclusive
`updated_after` / `updated_before` date filters, and `limit` (1–20; default 10). It displays
results when a search form exists and returns titles, absolute heading URLs,
excerpts, and applied filters. A filter can be used by itself with the query omitted.
Filtered browsing without keywords sorts dated results newest first. Set
`group_by_page: true` to return one matching section per page, and pass back
`next_offset` as `offset` to continue with the same query and filters. It uses the existing public search index; no
server, model, or polyfill is required. The default is off, and ordinary search
works when WebMCP is unavailable. Custom themes can omit the search form and
keep the generated `search.mjs` module and its attributes in the head to expose
the same tools. Preview and draft builds omit tool registration. Published WebMCP navigation
pages are indexed alongside authored content. Postprocessors can call
`indexPublicNavigation` from `@sorane/search` on the final manifest before offline
assets are generated. A search index may set `faq_ranker` to a sibling module
filename exporting `rankFaq(query, { signal })` and returning ordered
`page.html#anchor` keys. It is used for queries filtered to FAQ and only ranks
entries already present in the public index.

Enable additional tools independently as your site needs them:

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

- `read_page({url, section?})`: full content or a heading section, TOC, updated
  date, sources, verification history and available AI disclosure. Generated topic
  pages are readable. Authors can set `section_sources` to a map from heading
  anchors to arrays of OKF source entries for section-specific citations.
  Archive, tag, pagination, directory and glossary lists include structured
  `items` with absolute URLs in tool results. Static build postprocessors can
  use `webMcpListSection` (or `webMcpGeneratedList` for a rendered public list)
  and `extendWebMcpLists` to append lists to existing pages. Use actual published
  anchor IDs and persist the manifest before generating offline assets.
- `find_passages({query?, current_page?, limit?})`: retrieve cited passages
  from across the website, including from the homepage. It is enabled by
  `read_page: true` and uses the same public Knowledge IR as search. When
  soraneMark chunks are present for a page, they take precedence. Set
  `current_page: true` only to restrict retrieval to the current page. Without
  a query it prioritizes the active URL fragment. Set `webmcp_passages: false`
  on duplicate or navigational pages to omit them from passage retrieval while
  keeping them readable.
- `get_dataset({url})`: distribution links, formats, sizes, checksums, license
  and publisher, without downloading files.
- `get_knowledge_pack({url?})`: emitted OKFC download links and scope; with a page
  URL, lists only matching packs, smallest first. Requires `build.outputs.okfc`.
- `prepare_contact({fields, overwrite?})`: prepares a visible form explicitly
  marked `data-webmcp-contact` (on the form or its container). Registers only
  while editable fields are available, preserves existing text by default and
  leaves submission to the user. The product site's Kototoi integration marks
  its form container; login stays in the normal UI.

With `mark_chunks_dir`, place each public soraneMark RAG export at the
same relative path as its Markdown page, replacing `.md` with
`.chunks.json`. You can export an entire directory in parallel with `--out-dir`:

```sh
sorane-render --no-config --target rag --chunks-json --attach-footnotes \
  --repeat-table-headers --expand-fences --out-dir .work/passages content/
```

Include only content intended for public retrieval in this export. Sites loads
only files that match emitted, search-eligible pages, publishes only the passage
text, heading, ID, policy IDs, policy refs and entity refs, and takes citations
from the published page and its `section_sources`. When a heading cannot be
uniquely matched, the tool links to the page. Preview and draft builds omit WebMCP.

Additional content comes from the same Knowledge IR as search/OKFC, in
`assets/webmcp-content.json`. Full bodies are included **only** with an explicit
`read_page: true`, including when the search index is snippet-only. Other tools
do not implicitly expose bodies. Search normalizes full/half width, case and
hiragana/katakana variants. Calls update visible results or a review panel;
unavailable WebMCP leaves the normal page and forms usable.

The implementation follows `document.modelContext.registerTool()` in the
[WebMCP draft](https://webmachinelearning.github.io/webmcp/). For local browser
testing, enable `chrome://flags/#enable-webmcp-testing`. The Playwright suite
launches Chromium with `--enable-features=WebMCP` and exercises native discovery,
execution, cancellation, offline search, and fallback:

```bash
npm run test:e2e -- tests/e2e/webmcp-*.spec.ts
```

## Installable site and offline pages

For a static site served over HTTPS, enable PWA output in `sorane.yaml`:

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

Place two square PNG icons in the static assets and use output-relative paths
for the icons and additional offline files. The build emits a manifest and a
scope-specific service worker. The home page, stylesheet, icons, and browser
search assets are included. Add the pages and their custom assets that should
open offline to `precache`. The site fetches navigation online first and shows
an offline page for paths outside the cache. The browser handles installation
and the local cache after the first successful online visit.

If a custom build rewrites the generated site, call
`emitPwaAssets(outDir, config, additionalFiles)` from `@sorane/core` after those
changes to version the final offline files. Custom themes keep the emitted
manifest and `pwa-register.mjs` head entries. PWA output is available in the CLI
and Linux build profile.

**OKF 0.3 open-data demo** (`dataset`, `reference`, `glossary`, `faq`, search facets):

```bash
npx @sorane/cli validate --cwd examples/open-data --json
npx @sorane/cli index --cwd examples/open-data --force
npx @sorane/cli build --cwd examples/open-data --clean
```

See [examples/open-data/README.md](examples/open-data/README.md).

```yaml
search:
  index: .sorane/index.db
```

## Image metadata and C2PA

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

Requires `content/asset-provenance.yaml` and external tools (`exiftool`, `c2patool`) when enabled. Use `sorane build --skip-c2pa` to omit signing in CI snapshots.

## Docs site

The product site lives in `website/` and is built with 空音 itself:

```bash
npm run build -- --cwd website --clean
```

Cloudflare Pages serves `website/dist` at **sorane.dev** and **ssg.sorane.dev** (see `.github/workflows/pages.yml`). The canonical URL is **sorane.dev**. The kototoi board and contact embed are currently inactive on the product site; their code and stored data are retained for possible future use.

## Distribution

| Method | Status |
|--------|--------|
| `git clone` + `npm ci` | Available |
| `npx @sorane/cli` | Published (`@sorane/cli@0.5.0`) |
| GitHub Release tags | Available (`v0.5.0` — npm packs, SBOM/CBOM, SLSA provenance) |
| Homebrew | Formula available (`masanork/sorane`) |
| Docker | GHCR image is published on the next version tag |

Install with Homebrew:

```bash
brew tap masanork/sorane https://github.com/masanork/sorane
brew install sorane
```

After the next version tag publishes the container image, build a mounted site directory with:

```bash
docker run --rm --user "$(id -u):$(id -g)" \
  -v "$PWD:/workspace" ghcr.io/masanork/sorane:latest \
  build --cwd /workspace --clean
```

The container includes the CLI, FTS search, and font package. Mermaid diagram integrations require installing the optional Mermaid packages.

Publish workspace packages (maintainers):

```bash
npm run publish:workspaces
```

Packages: `@sorane/cli`, `@sorane/core`, `@sorane/okf`, `@sorane/search`, `@sorane/font`.

## Development checks

```bash
npm test
npm run typecheck
npm run workers:check
npm run test:coverage
npm run test:e2e
```

Coverage uses one configuration, `.c8rc.json`, for the gate, LCOV and JSON summary.
The thresholds remain 90% lines, 65% branches and 60% functions. One test run
produces `coverage/lcov.info` and `coverage/coverage-summary.json`; the
`test:coverage:lcov` command is an alias for the same run.

`scripts/test-coverage.ts` preloads the existing tsx ESM loader in both tests and
child CLIs, including commands that change directory, and keeps them on the
same Node executable. The CLI imports the cached loader instead of registering
it again. Mixing native type stripping with tsx, or registering tsx twice, gives
the same source file different generated offsets. Merging those profiles with
one source map caused the previous unstable results. The collector now rejects
missing source maps and mixed transforms before accepting a report.

The coverage regression test exercises parent tests and a child CLI, checks the
original TypeScript line numbers, and confirms that untested code fails the gate.
See [tsx entry-point registration](https://tsx.hirok.io/dev-api/entry-point) and
[c8 source-map support](https://github.com/bcoe/c8#source-map-support).

## Roadmap

- SemVer tags and GitHub Releases (fonts tarball)

### 静的成果物の照合

`scripts/artifact-digest.mjs` の `await artifactDigest("dist")` は、各階層でファイル名順に走査し、相対パスと内容の SHA-256 を収めた JSON 配列を1行ずつ連結して SHA-256 を計算します。空のツリーとシンボリックリンクは拒否します。時刻、権限、空ディレクトリは対象外です。結果は配信対象の外に保管してください。`npm run test:packed-faq` でも生成物の変更を検査します。
