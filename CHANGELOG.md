# Changelog

All notable changes to sorane are documented here. Versioning follows [SemVer](https://semver.org/).

## [1.1.1] - 2027-01-02

Patch release across all lockstep `@sorane/*` workspaces fixing downstream `npm ci` compatibility for `@sorane/core`.

### Fixed

- **Optional `@sorane/xml-viewer-assets` as `peerDependencies` (`optional: true`)** — Moved `@sorane/xml-viewer-assets` from `@sorane/core`'s `optionalDependencies` to `peerDependencies` with `peerDependenciesMeta.optional = true`, preventing strict `npm ci` (`Missing: @sorane/xml-viewer-assets@ from lock file`) failures on downstream sites that do not install the XML viewer Wasm runtime.

## [1.1.0] - 2027-01-02

Feature, security-hardening, and architectural-health release across all 6 lockstep npm workspaces (`@sorane/cli`, `@sorane/core`, `@sorane/okf`, `@sorane/search`, `@sorane/font`, and the new optional `@sorane/xml-viewer-assets`).

### Added

- **Native 3-column WebPub Book / Standard Reader (`build.publications`) & 16:9 Strict-CSP Slide Deck Viewer** — Added built-in 3-column publication reader with chapter full-text search & WebMCP integration (`PR #120`), DADS v2.1 web reading typography & publication landing pages, and a zero-`unsafe-inline` 16:9 slide deck viewer (`PR #127`).
- **Cryptographic Viewer Authenticity (`sorane verify-viewer`, SHA-384 / Ed25519 / ML-DSA)** — Added SHA-384 `viewer-manifest.json` verification, detached Ed25519 & FIPS 204 ML-DSA-65/87 manifest signing/verification, Strict-CSP HTML/worker header split, `@sorane/xml` v1.4.1 runtime & fail-closed `wasm/manifest.json` forwarding (`PR #140`, `PR #143`), and Pre-handoff Gate attestation for `soraneDocs`.
- **Signed `.well-known/sorane-portal.json`, CMS Publication Bundles & Procedure Portal OKFC** — Added portal pointer validation/emission with CORS/CORP parity in `public-worker` (`PR #126`, `PR #130`), atomic publication bundle management with side-by-side Web/PDF/Slide preview in `admin-worker` (`PR #123`), optional `answer_markdown` in `data/faq.json` (`PR #131`), and procedure/portal OKFC packing.
- **Dedicated Viewer Help Page & `build.viewer.gov_xml.help_url`** — Added configurable `help_url` (site-relative or `https://`, also overridable per-page via frontmatter) and a dedicated help & sample guide page (`website/content/xml-viewer-help.md`) replacing inline sample payloads inside the embedded viewer.
- **Optional `@sorane/xml-viewer-assets` Workspace Package & Zero-`node:*` Worker Subpaths** — Extracted the 8.0 MiB `@sorane/xml` Wasm runtime out of `@sorane/core` into optional `@sorane/xml-viewer-assets` (cutting `packages/core/assets` from 9.5 MiB to 780 KiB), and added formal `@sorane/core/workers`, `@sorane/core/ssg-runtime`, and `@sorane/okf/frontmatter` subpaths.
- **C2PA 2.1 + PQC Co-signed Provenance Manifest & 9 Official XML Schemas** — Upgraded C2PA 2.1 assertions with PQC co-signing, synced all 9 official `@sorane/xml` Draft 2020-12 JSON Schemas including `external_xml_base` and `external_xlink_reference` (`PR #135`), and added Biome 2 formatting/linting (`npm run lint` / `npm run format`) in CI.

### Changed

- **Modularized `gov-xml-viewer` in TypeScript & Removed Inline `SAMPLES`** — Rebuilt `gov-xml-viewer.mjs` from modular typed sources under `packages/core/src/viewer/browser/` without the 4,258-line inline `SAMPLES` array, shrinking `gov-xml-viewer.mjs` by ~89% (810 KB → 86 KB).
- **Reorganized `@sorane/core` into Domain Subdirectories & Cleaned Worker Boundaries** — Grouped 95 flat `packages/core/src/` modules into cohesive domain directories (`build/`, `config/`, `opendata/`, `publications/`, `render/`, `security/`, `validate/`, `web/`), replaced all cross-package `../../` relative imports across `admin-worker`/`ssg-worker`/`public-worker` with formal workspace exports, and extracted `admin-worker/src/ui.ts` CSS/JS into `packages/admin-worker/assets/admin.{css,js}`.
- **Performance & Build Pipeline Deduplication** — Eliminated redundant Markdown/YAML parsing and file reads, fixed HTML entity decoding, and optimized search & worker hot paths (`PR #150`).
- **Expanded Typecheck, CBOM & Coverage Gates** — Included `scripts/**/*.ts` and `supply-chain/**/*.ts` in `npm run typecheck`, extended `scripts/cbom-check.ts` to scan browser asset scripts (`packages/*/assets`, `packages/xml-viewer-assets/wasm`), unified repository license metadata to `MIT`, and raised `.c8rc.json` thresholds (`branches: 75`, `functions: 85`).
- **Dependencies & Container Runtime** — Upgraded `mermaid` to `13.0.0`, `iconv-lite` to `1.1.0`, `ws` override to `^8.23.4`, and bumped Docker base image to `node:26-bookworm-slim` (`PR #139`, `PR #141`).

### Security

- **SORANE-SEC-GL Hardening (Wave 0–4.4) & Security CI Triad (`CODE-CI-02`)** — Applied comprehensive security audit remediations, OOXML ZIP/symlink/XML checks, browser `DOMParser` SVG/HTML DTD/XInclude/`xml:base`/XLink hardening (`PR #121`, `PR #138`, `PR #149`), `WEBHOOK_ALLOWED_ORIGINS` allowlist (`PR #124`), CodeQL + Gitleaks + zizmor + OSV CI gates (`PR #134`), and real-browser OIDC PKCE/`private_key_jwt`/backchannel-logout E2E verification (`PR #136`).

## [1.0.0] - 2026-12-28

First stable `1.x` release of **sorane** (`@sorane/cli`, `@sorane/core`, `@sorane/okf`, `@sorane/search`, `@sorane/font`), establishing the SemVer stability contract in [`docs/v1-stability-policy.md`](docs/v1-stability-policy.md) and bundling all improvements since `1.0.0-rc.2`.

### Added

- **Expanded Japanese public XML formats (`@sorane/xml` v1.1.0, 122 built-in fence languages)** — Synced Group A & B Japanese public XML formats, official schemas, Wasm bundles, and viewer assets (`PR #102`, `PR #103`).

### Changed

- **Ecosystem `1.x` alignment & dependency refresh** — Pinned `.github/workflows/soranemark.yml` to `sorane-dev/mark` `v1.0.0`, `sorane-dev/typeset` `v1.0.0`, and `sorane-dev/xml` `v1.1.0`; refreshed npm, GitHub Actions, `actionlint`, and `c2patool` dependencies (`PR #104`, `PR #107`).
- **Modularized `packages/core/src/build.ts`** — Extracted path-policy header collection, standalone/strict viewer CSP discovery, and `_headers` emission into `packages/core/src/build-security-headers.ts`, unified synthetic list-page generation, and deduplicated `@sorane/search` dynamic imports (`PR #107`).

### Fixed

- **PDF viewer toolbar, Adobe-Japan1 text extraction & ZIP-attached PDF SVG rendering** — Synced viewer pagination bundles, PDF toolbar cleanup, Adobe-Japan1 text extraction, and ZIP-attached PDF SVG rendering fixes (`PR #105`, `PR #106`).

## [1.0.0-rc.2] - 2026-12-27

### Security

- **Hardened YAML parsing & prototype pollution guards (`@sorane/okf`, `@sorane/cli`)** — Blocked all YAML 1.2 alias forms (including non-ASCII/punctuation anchors), enforced nesting depth (`MAX_YAML_DEPTH=32`), node expansion (`MAX_YAML_NODES=10_000`), and cycle limits in `parseYaml`, stripped dangerous own keys (`__proto__`, `constructor`, `prototype`) in `parseYaml` / `normalizeConcept` / `conceptFrontmatterJson`, and switched `@sorane/cli` config loading to `@sorane/okf`'s hardened `parseYaml` (removing direct `js-yaml` dependency from `@sorane/cli`).
- **Unified SSRF IP/hostname guard (`packages/core/src/ip-guard.ts`)** — Blocked trailing-dot hostnames, cloud metadata hosts (`metadata.goog`, `metadata.google.internal`), non-canonical numeric IPv4 literals (hex/octal/integer/short-form), and special IPv6 ranges (`::/96`, `::ffff:0:0/96`, `::ffff:0:0:0/96`, `64:ff9b::/96`, `64:ff9b:1::/48`, `100::/64`, `2001::/32`, `2001:2::/48`, `2001:db8::/32`, `2002::/16`, `fc00::/7`, `fe80::/10`, `fec0::/10`, `ff00::/8`) across `fetch-url-guard.ts`, `sorane-send.ts`, `admin-worker` webhooks (also restricting to default port 443 with 8s timeouts and body cancel), and `public-worker` revocation/TSA proxy. Stripped sensitive auth/cookie headers on cross-origin 30x redirects.
- **Filesystem confinement & symlink-escape hardening (`@sorane/core`, `@sorane/okf`, `@sorane/cli`, `@sorane/font`)** — Added `canonicalFilesystemPath`, `resolveConfinedPath`, and `assertFileConfined` in `safe-path.ts`; replaced blind `cpSync` in `static-assets.ts` and all 7 Markdown directory walkers with symlink-confined, loop-safe traversal (`walkMarkdown`); confined `build.out_dir`, `emitPage`, `resolvePermalink`, `theme-assets` ancestor lookup (bounded to enclosing `.git` root), `asset-provenance`, `open-data-package`, `run-import`, `compile-gov-xml`, `strict-viewer`, `gov-xml-viewer`, and `@sorane/font` `cache_dir`.
- **Cryptographic COSE_Sign1 verification & client/HTML sanitization** — Enforced real EC P-256 (`ES256`, RFC 9052 `Sig_structure`) signature verification and protected-header `alg` binding in `sorane-send.ts`; hardened `pandoc-to-html.ts` raw HTML sanitization, `security-headers.ts` Link header validation (`odrlPolicyUrl`), `redirects.ts` status allowlisting, `site-meta.ts` `robots.txt` CRLF filtering, `preview-server.ts` Host DNS-rebinding & `405` guards, `search.ts` quoted FTS5 fallback queries, and browser DOM/SVG sanitizers in `sorane-mermaid-loader.mjs` / `gov-xml-viewer.mjs`.
- **Cloudflare Workers, OOXML archive, CI & Docker hardening** — Hardened `ssg-worker` `draft-input.ts` ZIP parsing (duplicate entry rejection, LFH/CD cross-check, DTD/XML entity decoding in `.rels`, full inflation budget across all deflated entries) and enforced async OOXML validation on `admin-worker` `POST /drafts`; added streaming body limits and early Origin/cookie checks in `admin-worker` form CSRF verification, pre-checked office target existence before minting D1 blob tickets, blocked same-origin `IBIS_OFFICE_ORIGIN`; added same-origin/Content-Type guards, streaming byte caps, aggregate response caps, and OCSP deduplication in `revocation-proxy.ts`; forwarded `CONTACT_IP_PEPPER` in `pages-contact.ts`; hardened `ssg-worker` `content-type.ts` via `Map`-backed basename lookup; replaced `npx @cyclonedx/cdxgen` with built-in `npm sbom` in `.github/workflows/release.yml`, added `--ignore-scripts` to `project-stats` in `.github/workflows/test.yml`, validated semver in `scripts/update-homebrew-formula.ts`, and excluded `.env`/`.dev.vars`/key files in `.dockerignore`.
- **Regression test suite (`tests/security-rc2-hardening.test.ts`, `tests/office-admin.test.ts`)** — Added targeted regression tests covering every security fix above.

### Changed

- **Eliminated cross-package duplication & unified Web Standards modules** — Consolidated `pages-adapter` and `public-worker` Remote MCP JSON-RPC 2.0 + RFC 9110 negotiation into shared zero-`node:*` modules (`mcp-protocol.ts`, `accept-negotiate.ts`, `html-escape.ts`, `mime-types.ts`, `ip-guard.ts`), deduplicated `@sorane/okf` chunking (`chunk-utils.ts`), SQLite loading (`sqlite-loader.ts`), TAR serialization (`tarEntries`), Markdown directory walking (`walkMarkdown`), fence-aware Markdown line scanning (`markdown-lines.ts`), rehype post-processing (`attachRehypePostPlugins`), article summary/body helpers, and `admin-worker` `officeDraft` helpers.
- **Node 22 / npm 12 tooling compatibility** — Fixed `scripts/test-coverage.ts` to select `--experimental-test-isolation=none` on Node 22 (`>=22.18.0` baseline) and `--test-isolation=none` on Node 23+, and updated `scripts/verify-packed-faq.ts` to accept both npm 11 array and npm 12 workspace-keyed `npm pack --json` output.

## [1.0.0-rc.1] - 2026-12-27

### Added

- **Compiled ESM `.js` + `.d.ts` npm distribution (`scripts/build-packages.ts`)** — All 5 publishable workspaces (`@sorane/font`, `@sorane/okf`, `@sorane/search`, `@sorane/core`, `@sorane/cli`) now compile to ESM JavaScript and TypeScript declarations under `dist/` with `"sorane-source"` dev conditions, enabling plain Node.js `import` (including `@sorane/core/pages-adapter`) and CLI execution without requiring `tsx` at runtime.
- **Official Draft 2020-12 JSON Schemas for `sorane.yaml` and `validate --json`** — Added [`packages/core/schemas/sorane-config.schema.json`](packages/core/schemas/sorane-config.schema.json) and [`packages/core/schemas/validate-report.schema.json`](packages/core/schemas/validate-report.schema.json) (exported via `@sorane/core/schemas/*`), plus [`validateSoraneYamlConfig`](packages/core/src/validate-config.ts) (`category: "config"`) catching unknown top-level keys, invalid `preset` values, and malformed section types.
- **CLI v1 UX (`--version`, `--help`, `sorane init`)** — Added `-V` / `--version`, `-h` / `--help` (exit `0`), complete subcommand help (`office-render` included), and [`sorane init`](packages/cli/src/init-cmd.ts) to scaffold starter sites (`--preset blog|okf-site|gov`).
- **v1.0 stability policy, contract tests, OSS governance & package READMEs** — Added [`docs/v1-stability-policy.md`](docs/v1-stability-policy.md), [`tests/public-api-v1-contract.test.ts`](tests/public-api-v1-contract.test.ts), [`SECURITY.md`](SECURITY.md), [`CONTRIBUTING.md`](CONTRIBUTING.md), dedicated `README.md` files for all 5 npm workspaces, and [`scripts/check-schemas-sync.ts`](scripts/check-schemas-sync.ts) / [`scripts/update-homebrew-formula.ts`](scripts/update-homebrew-formula.ts).
- **`@sorane/xml` v1.0.0 sync, 8 real-data viewer samples, unified 3D viewer & pure-Rust PDF rendering (PR #96–#99)** — Replaced synthetic XML samples with real Japanese open data (JMA, MOJ Map, PLATEAU Kioicho 3D, J-LandXML Kioizaka 3D, GSI DEM10B Mt. Fuji 3D, Hybrid PDF/A-3 + JP PINT, PII/IVS, Digital Agency Act diff), pure-Rust PDF-to-SVG rendering / security audit / CDR, WebMCP 10th tool & server handoff (`sorane.handoff.v1`).

### Changed

- **Node.js 24 LTS baseline (`engines.node: ">=22.18.0"`) & prerelease pipeline** — Unified CI and Docker on Node 24 LTS; updated `.github/workflows/release.yml` so hyphenated prerelease tags publish to npm under `--tag next` and set `prerelease: true` on GitHub Releases; updated `.github/workflows/soranemark.yml` pins to `sorane-dev/mark` v0.16.0, `sorane-dev/xml` v1.0.0, and `sorane-dev/typeset` v0.4.0.
- **Modularized core build helpers** — Extracted `tarBytes` (`packages/core/src/tar.ts`) and `emitThemeAssets` (`packages/core/src/theme-assets.ts`) from `packages/core/src/build.ts`, and moved shared `heading-slug` helpers into `@sorane/okf`.

### Fixed

- **Bundled default-theme & search assets in standalone npm/Docker installs** — Bundled `templates/default/assets/*` (`main.css`, `print.css`, `sorane-mark.css`, `ai-labels/*.svg`, `diagrams/sorane-mermaid-loader.mjs`) inside `@sorane/core/assets/default-theme/` with `workerd`-safe fallback resolution; fixed `@sorane/search` `vendor-web.ts` asset resolution outside the monorepo; eliminated cross-package relative imports in `@sorane/search` and `@sorane/cli`.
- **Schema drift, Dockerfile label, CLI `prepublishOnly`, and CI coverage stats** — Synced `website/static/profile/sorane-okf-0.3.schema.json` with `packages/okf/profile/sorane-okf-0.3.schema.json`; fixed `Dockerfile` `org.opencontainers.image.source` URL; moved `prepublishOnly` inside `scripts` in `packages/cli/package.json`; fixed `coverage-lcov` artifact download path in `.github/workflows/test.yml`.

## [0.16.0] - 2026-12-27

### Added

- **`sorane-dev/xml` v0.15.1–v0.16.0 の新規国内外公文書 XML フェンス 20 言語を追加（計 93 言語）** — [compile-gov-xml.ts](packages/core/src/diagrams/compile-gov-xml.ts) に EEGS（`eegs-xml`, `ontai-xml`, `ghg-xml`）、国立国会図書館 DC-NDL（`dcndl`, `dcndl-xml`, `ndl-rdf`）、PMDA/ICH E2B(R3) ICSR（`e2b-r3`, `icsr-xml`, `pmda-icsr`）、OECD 国際税務交換（`crs-xml`, `cbcr-xml`, `oecd-tax-xml`）、EU eForms（`eforms-xml`, `ted-eforms`）、UN/CEFACT CII（`cii-xml`, `xrechnung-cii`, `facturx-xml`）、OASIS Akoma Ntoso（`akn-xml`, `akoma-ntoso`, `legaldocml`）の 20 言語を追加。
- **Strict-CSP 分割配備ビューア（`viewer-strict`）・署名付き XSL カタログ・文泉明朝静的フォントバンドル・`embed_mode: strict-embed`・公式 JSON Schema 配信のビルド統合** — [strict-viewer.ts](packages/core/src/viewer/strict-viewer.ts) / [gov-xml-viewer.ts](packages/core/src/viewer/gov-xml-viewer.ts) / [security-headers.ts](packages/core/src/security-headers.ts) / [build.ts](packages/core/src/build.ts) により、`strict_viewer`（`'unsafe-inline'` ゼロ）・`xsl_catalog`（SHA-384 SRI `manifest.json` 自動生成）・`font_bundle`・`emit_schemas`（Draft 2020-12 公式 JSON Schema 8 本＋CORS 付き `/schemas/*` 配信）・frontmatter `embed_mode: strict-embed`（同一オリジン `<iframe>`＋`frame-ancestors 'self'` / `X-Frame-Options: SAMEORIGIN`）を実装し、[strict-viewer.spec.ts](tests/e2e/strict-viewer.spec.ts) で Chromium Playwright E2E を追加。あわせて `website/` 自身で `viewer-strict`・`xsl_catalog`・`/schemas/` をドッグフーディング配備。
- **文選明朝 TTF/OTF/OTC からの JIS X 0208 階層 WOFF2 チャンク分割（`--strategy jis-tiered`）とサンプル XSL カタログ** — [build-font-bundle.ts](scripts/build-font-bundle.ts) に OpenType `cmap`（format 4/12/14）パーサー・JIS X 0208 第 1/2 水準自動分類（`TextDecoder("euc-jp")` ゼロ依存）・`@sorane/font` Wasm / `hb-subset` / `pyftsubset` サブセット分割を追加（実フォント `BunsenMincho-VF.otc` 69 MB で 1 文書あたり 35〜50 チャンク → 2〜3 チャンクへ削減）。あわせて `examples/xml-catalog/` に初期 `xml_view` v2 / XSL サンプルを追加。
- **`@sorane/public-worker` へのオプトイン失効・ハッシュ限定 TSA プロキシ v2 統合** — [revocation-proxy.ts](packages/public-worker/src/revocation-proxy.ts) を追加し、`worker.ts` および `pages-contact.ts` でホワイトリスト環境変数が明示設定された場合のみ同一オリジン `/api/revocation`（CRL/OCSP/AIA・時刻）・`/api/tsa`（RFC 3161）へ安全に応答（未設定時は従来通り 404）。
- **Cloudflare WAF Skip 連携用デプロイ検証トークン（`SORANE_DEPLOY_VERIFY_TOKEN`）** — [pages-publication.ts](scripts/pages-publication.ts) / [deploy-pages.ts](scripts/deploy-pages.ts) / `.github/workflows/pages.yml` で、設定時のみ本番カスタムドメイン検証リクエストへ `X-Sorane-Deploy-Verify` ヘッダを送信（`*.pages.dev` には送らず、`curl --config -` 経由で引数露出も防止）。

### Changed

- **`sorane-dev/xml` v0.16.0 および `sorane-dev/typeset` v0.3.2 追随** — `.github/workflows/soranemark.yml` の固定コミットおよび同梱 `@sorane/xml` Wasm・単体オフライン `viewer.html`（1 クリック体験サンプル 4 本搭載）を公式 `v0.16.0`（`e8f7c23`）へ、`sorane-typeset` を `v0.3.2`（`b605283`）へ更新。
- **Pages デプロイ検証の非機密診断強化と伝播待ち余裕拡張** — [pages-publication.ts](scripts/pages-publication.ts) / [deploy-pages.ts](scripts/deploy-pages.ts) の `verifyPublishedForm` で `published_form_mismatch` 発生時に本文・認証情報を含まない診断メタデータ（オリジン・HTTP ステータス・`cf-mitigated`・ダイジェスト先頭・試行回数）を出力し、本番デプロイ時のリトライ上限を 10 回へ拡張。

## [0.15.0] - 2026-12-27

### Added

- **`sorane-dev/xml` v0.14.0 の新規公文書・統計 XML フェンス 12 言語を追加（計 73 言語）** — [compile-gov-xml.ts](packages/core/src/diagrams/compile-gov-xml.ts) の組み込み XML フェンス言語を 61 から 73 へ拡張（`tax-cert`, `etax-poa`, `jp-clins`, `seijishikin`, `political-funds`, `shakensho-xml`, `oss-xml`, `sdmx-xml`, `estat-xml`, `nenkin-xml`, `hellowork-xml`, `shaho-xml`）。

### Changed

- **`sorane-dev/xml` v0.14.0 追随および同梱 Wasm・単体オフライン `viewer.html` 更新** — `.github/workflows/soranemark.yml` の `sorane-dev/xml` 固定コミットを `a4f477e42a5127c40bf5d2d8d17f8d3e9d182ab1`（`v0.14.0`）へ更新し、同梱 `@sorane/xml` Wasm（`extractFontCoverageXmlJson` / `extractFontCoverageHtmlJson` / `redactDocumentJson` / `diffXmlJson` / `buildLtvUpgradeRequestJson` 追加）および単体オフライン `viewer.html`（`SHA256SUMS.txt` 照合済み。新規 6 行政・統計フォーマット、文書全体の文泉明朝フォント統合・IVS カバレッジ、2 文書意味差分 UI、PII 仮名化エクスポート UI、オフライン LTV 証拠バンドル検証＆ゼロアップロード LTV リクエスト、WebMCP 9 ツール対応）へ差し替え。
- **単体オフライン `viewer.html` 用 CSP に `font-src data:` を追加** — [security-headers.ts](packages/core/src/security-headers.ts) の `buildStandaloneOfflineViewerContentSecurityPolicy()` を `viewer.html` v0.14.0 のメタ CSP と整合させ、データ URI 埋め込み／ローカル選択の文泉明朝フォント読み込みを許可（`default-src 'none'; connect-src 'none'` は維持）。

## [0.14.0] - 2026-12-26

### Changed

- **統合版 `sorane-dev/xml` v0.13.0（`sorane-xml` / `@sorane/xml` 統合）対応** — `sorane-gov-xml` クレート統合に伴い、CLI 解決を `SORANE_XML_BIN` / `sorane-xml` 優先（従来の `SORANE_GOV_XML_BIN` / `sorane-gov-xml` も後方互換で許容）、組み込みビューア Wasm 解決を `full/sorane_xml.{js,_bg.wasm}`・`initXml` 優先（従来の `full/sorane_gov_xml.*`・`initGovXml` も後方互換サポート）へ移行し、`.github/workflows/soranemark.yml` の `sorane-dev/xml` 固定コミットを `9b53a9bcfc09392d48ee81a3468b08ca78ca9c06`（`v0.13.0`）へ更新。
- **同梱 `@sorane/xml` Wasm および単体オフライン `viewer.html` を v0.13.0 へ更新** — 公式 `v0.13.0` リリース成果物（`SHA256SUMS.txt` 照合済み。ZIP 埋め込み PDF 署名検証・添付プレビュー、PDF 署名メタデータ `/Name`/`/Reason`/`/Location`/`/M`/`/DocMDP` 表示、A4 検証レポート印刷、XSLT 1.0 拡張・日本語採番、HTML5 サニタイザ強化）へ差し替え。

## [0.13.1] - 2026-12-25

### Added

- **組み込み XML ビューアの 16 MiB XMLDSig 検証対応および XAdES / PAdES-LTV プロファイル表示（PR #84）** — [gov-xml-viewer.mjs](packages/core/assets/gov-xml-viewer/gov-xml-viewer.mjs) の署名検証上限を 16 MiB へ引き上げ、XAdES / PAdES-LTV プロファイル情報を表示。

### Changed

- **独立リポジトリ `sorane-dev/xml` v0.12.1（`sorane-xml` v0.12.1 / `sorane-gov-xml` v0.12.1）へ移行・追随** — `.github/workflows/soranemark.yml` の `sorane-gov-xml` ビルド元を `sorane-dev/xml` 固定コミット `d2b86a02ea52b23caedbcd6360e79e43e9989f24`（`v0.12.1`）へ切り替え、公式 e-Gov ZIP 判定整合（#2）および実世界 PDF / CMS 署名検証強化（空ユーザーパスワード権限保護 PDF・BER→DER CMS 正規化・RSASSA-PSS / ECDSA・`%PDF-` スニッフィング・署名エラー時詳細自動展開・`applyPrintFit` / iframe ドロップ保護、#3）を取り込み。
- **同梱 `@sorane/gov-xml` Wasm および単体オフライン `viewer.html` を `sorane-dev/xml` v0.12.1 へ更新** — 公式 `v0.12.1` リリース成果物（`SHA256SUMS.txt` 照合済み）へ差し替え。

## [0.13.0] - 2026-12-25

### Changed

- **`soraneMark` v0.14.0 / `sorane-xml` v0.12.0 / `sorane-gov-xml` v0.12.0 追随** — `.github/workflows/soranemark.yml` の `sorane-dev/mark` 固定コミットを `5113f04296c4a7d038802af3c9b59fe945d3e893`（`v0.14.0`）へ更新し、e-Gov 公文書対応強化（XML 署名入力上限 16 MiB / C14N・ZIP メタデータ 32 MiB、XAdES/PAdES LTV 検出および埋め込み CRL/OCSP/証明書オフライン検証、#135）および地理空間 GML 混在リング解決・FGD/LandXML/CityGML パリティ強化（#133）を取り込み。
- **同梱 `@sorane/gov-xml` Wasm および単体オフライン `viewer.html` を v0.12.0 へ更新** — 公式 `v0.14.0` リリース成果物（`SHA256SUMS.txt` 照合済み。複数ファイル／フォルダ選択・再帰フォルダドロップ、A4 自動フィット印刷、XAdES/PAdES LTV 署名カード表示、スキップリンク・`prefers-reduced-motion`・`forced-colors` 対応）へ差し替え。

## [0.12.1] - 2026-12-25

### Added

- **組み込み XML ビューアのワンショットパイプライン・CDR 無害化・SARIF・WebMCP ツール連携（PR #80）** — [gov-xml-viewer.mjs](packages/core/assets/gov-xml-viewer/gov-xml-viewer.mjs) に `processDocumentJson`・`disarmDocumentJson`（無害化ファイル／CDR JSON／SARIF 出力）・WebMCP ツール連携を配線。

### Changed

- **`soraneMark` v0.13.1 / `sorane-xml` v0.11.1 / `sorane-gov-xml` v0.11.1 / `sorane-typeset` v0.3.1 追随（PR #81）** — `.github/workflows/soranemark.yml` の `sorane-dev/mark` 固定コミットを `c3f1ce2edbefe7adad5c9ae2137f85bad9c8d932`（`v0.13.1`）へ更新し、XML / ZIP / SVG / XSLT / サンドボックス処理のセキュリティ強化と [gov-xml-viewer.mjs](packages/core/assets/gov-xml-viewer/gov-xml-viewer.mjs) の監査警告（caution）と改ざん検知の区別改善を取り込み。
- **同梱 `@sorane/gov-xml` Wasm および単体オフライン `viewer.html` を v0.11.1 へ更新** — 公式 `v0.13.1` リリース成果物（`SHA256SUMS.txt` 照合済み）へ差し替え。

## [0.12.0] - 2026-12-25

### Changed

- **`soraneMark` v0.13.0 / `sorane-xml` v0.11.0 / `sorane-gov-xml` v0.11.0 追随** — `.github/workflows/soranemark.yml` の `sorane-dev/mark` 固定コミットを `f8e79c4b59725ab65276286831a35dd4054ec17f`（`v0.13.0`）へ更新し、実験的 PQC 検証・X.509 OID・CBOM 対応・RFC 9964 JWT/JWKS（#124）、地理空間パースオプション・DEM/FGD/CityGML/LandXML 拡張・`split_slides`（#125/#127）、CDR 無害化・ワンショット WASM パイプライン・サンドボックス強化（#128）を取り込み。
- **同梱 `@sorane/gov-xml` Wasm および単体オフライン `viewer.html` を v0.11.0 へ更新** — `packages/core/assets/gov-xml-viewer/wasm/`（`disarmDocumentJson` / `processDocumentJson` 追加）と `website/static/viewer.html`（署名ステータス色・アイコン付き詳細ボタン、無害化 CDR・SARIF/AI Markdown 出力、WebMCP ビューアツール搭載）を公式 `v0.13.0` ビルドへ差し替え。

## [0.11.1] - 2026-12-24

### Changed

- **`soraneMark` v0.12.0 / `sorane-xml` v0.10.0 / `sorane-gov-xml` v0.10.0 追随** — `.github/workflows/soranemark.yml` の `sorane-dev/mark` 固定コミットを `d02733c59d31c6c24fb98df25bfabf4badce6061`（`v0.12.0`）へ更新し、CDDL の `=` ルール定義認識修正（#117）、気象庁 XML 汎用警報の `Areas/Area` 地域名抽出修正（#118）、デフォルト名前空間を継承する `<Signature>` 検出修正（#119）、DEM / CityGML / FGD / LandXML / Marp 拡張（#120）を取り込み。
- **同梱 `@sorane/gov-xml` Wasm および単体オフライン `viewer.html` を v0.10.0 へ更新** — `packages/core/assets/gov-xml-viewer/wasm/` と `website/static/viewer.html` を `v0.12.0` 公式リリース成果物（デジタル庁デザインシステム DADS v2 スタイル・インライン SVG ファビコン適用、`SHA256SUMS.txt` 照合済み）へ差し替え。

## [0.11.0] - 2026-12-24

### Added

- **オフライン PQC 受領証検証ビュー（`view: send-receipt-verifier`）** — `sorane.delivery.receipt_bundle.v1` 3 層バンドルおよび単体 L1/L2/L3 W3C 受領証クレデンシャル（`ML-DSA-65` / `gov-pqc-2027` + PQC タイムスタンプ、原文 `doc_sha256` 照合、`site.send` 組織 DID クロスチェック、Markdown / 印刷用 HTML 証明書出力）をネットワーク通信ゼロの厳格 CSP 下で検証する組み込みビューアページを追加（`transport: "sorane-send"` 問い合わせページからの自動リンク付き）。
- **組み込み XML ビューアでのオフライン静的セキュリティ監査 UI（`auditXmlSecurityJson`）** — [gov-xml-viewer.mjs](packages/core/assets/gov-xml-viewer/gov-xml-viewer.mjs) / [gov-xml-viewer.css](packages/core/assets/gov-xml-viewer/gov-xml-viewer.css) でパース前に `auditXmlSecurityJson` をローカル実行し、安全バッジおよび XXE・内部 DTD サブセット・XInclude・危険な XSLT・エンコーディング・ZIP 異常・XML 署名ラッピング（XSW）の検出レポート（重要度・ルールコード・位置・テキスト抜粋）を表示するよう強化（厳格パーサによりブロックされた XXE 入力でも監査結果を確認可能）。
- **`sorane-gov-xml` 61 言語フェンス拡張 & Wave A/B 31 フォーマット対応** — `GOV_XML_FENCE_LANGUAGES` を 25 → 61 言語へ拡大（地理空間・ボーリング・PMDA・セキュリティ/SBOM・学術出版・BIM/IFC・データカタログ・認証ポリシー・Office・RSS/Atom 系 36 言語を追加）し、組み込みビューアの受け入れ拡張子も拡大。
- **`soraneMark` v0.11.0 `standards` lint プロファイル対応** — `sorane validate --mark-lint-profile standards` / `build.quality.mark_lint` に `standards` プロファイルを追加。

### Changed

- **`soraneMark` v0.11.0 / `sorane-gov-xml` v0.9.0（コア `sorane-xml` 0.9.0）追随** — `.github/workflows/soranemark.yml` の `sorane-dev/mark` 固定コミットを `165d15d399e82d1e994b99b33e03a1ce7c3b5a17`（`gov-xml-v0.9.0`）へ更新し、同梱 `@sorane/gov-xml` Wasm バンドル（`packages/core/assets/gov-xml-viewer/wasm/`）および単体オフライン版 `website/static/viewer.html` を公式 `v0.9.0` 成果物へ更新（`印刷 / PDF`・`PDFを保存` ボタン配置改善、ZIP 内リンク遷移、XSLT フォント補正デフォルト OFF 修正を含む）。

## [0.10.1] - 2026-12-23

### Added

- **RFC 3161 タイムスタンプ検証・署名者証明書属性表示（`sorane-gov-xml` v0.5.0）** — [gov-xml-viewer.mjs](packages/core/assets/gov-xml-viewer/gov-xml-viewer.mjs) で `verifyXmlSignaturesJson` が返す XAdES RFC 3161 タイムスタンプ（`timestamps`: インプリント検証状態・UTC 生成時刻／精度区間・TSA 証明書属性・`tsa_trust`）および埋め込み署名者証明書属性（`embedded_certificates`・`xades_signer_certificate`）を表示するよう強化。
- **単体オフライン「公文書ビューア 0.5.0」配置および専用オフライン CSP 自動付与** — `sorane-gov-xml v0.5.0` 公式の単体オフライン `viewer.html`（XML / XTX / e-Gov ZIP / PDF 署名検証・GPKI/LGPKI トラストアンカー同梱）を `website/static/viewer.html` に配置。`packages/core/src/security-headers.ts` と `packages/core/src/build.ts` に `buildStandaloneOfflineViewerContentSecurityPolicy` / `isStandaloneOfflineViewerHtmlHead` / `standaloneViewerPaths` を追加し、自己完結オフライン CSP メタ宣言を持つ `viewer.html` / `static/viewer.html` に限定して `dist/_headers` へ厳格なオフライン CSP（`default-src 'none'; connect-src 'none'; worker-src blob:; script-src 'unsafe-inline' 'wasm-unsafe-eval'; frame-ancestors 'none'`、`Referrer-Policy: no-referrer`、`Cache-Control: no-transform`）を自動出力。
- **soraneSend 組織ディスカバリ・PQC E2EE 問い合わせフォーム統合** — `site.send` による署名済み `/.well-known/sorane-send.json` / `/.well-known/webfinger` 出力・検証と、`site.contact.form.transport: "sorane-send"` によるブラウザ完結型ポスト量子 E2EE（`X-Wing` + `ML-DSA-65`）問い合わせ送信・受領証ダウンロード・リレーオリジン限定 CSP に対応。

### Changed

- **`soraneMark` v0.10.3 / `sorane-gov-xml` v0.5.0 追随** — `.github/workflows/soranemark.yml` の `sorane-dev/mark` 固定コミットを `537d6ba7fcd6c1959d08809fbc8f4db4547233d9`（`v0.10.3`）へ更新し、同梱 `@sorane/gov-xml` Wasm バンドル（`packages/core/assets/gov-xml-viewer/wasm/`）を `v0.5.0` へ差し替え。

## [0.10.0] - 2026-12-22

### Added

- **クライアント完結型 公文書 XML / ZIP ビューア（`view: gov-xml-viewer`）** — フロントマターに `view: gov-xml-viewer` を指定するだけで、同梱の `@sorane/gov-xml` v0.4.0 WebAssembly（`packages/core/assets/gov-xml-viewer/`）による完全ローカル処理（サーバー送信なし）の公文書 XML / ZIP ビューアページを生成。構造化ビュー、法務局地図 XML の北上 SVG 筆界図描画、EDINET XBRL 対応、オフライン XMLDSig 署名整合性検証（`verifyXmlSignaturesJson`、信頼チェーン未評価時は `signer_trust: not_evaluated` を明示）、印刷用単体 HTML エクスポート（`inspectXmlPrintableHtml` / `inspectXmlWithViewsPrintableHtml`）、純 Rust XSLT 1.0 サニタイズ済み様式プレビュー（`sandbox=""` iframe）、SVG / Markdown / JSON IR タブ、カスタム `xml_view` v2 JSON（`build.viewer.gov_xml` による事前同梱およびブラウザ内追加）、Office 形式ドロップ時の `soraneDocs` 案内を搭載。
- **ビューアパス限定 CSP オーバーライド** — `buildViewerContentSecurityPolicy` と `dist/_headers` のパス別 `! Content-Security-Policy` により、ビューアページ（`.html` および Cloudflare Pretty URL）にのみ `'wasm-unsafe-eval'`・`connect-src 'self'`・`frame-src 'self' blob:` を付与し、他ページの厳格な `/*` CSP（`script-src 'self'`・`frame-src 'none'`）を維持。
- **`sorane-gov-xml` v0.4.0 CLI 統合（`build.diagrams.gov_xml`）** — `SORANE_GOV_XML_BIN` により 25 の組み込みフェンス言語（`gov-xml` / `egov-xml` / `egov-law-xml` / `etax` / `eltax` / `tax-deduction` / `moj-touki` / `moj-map` / `chizu-xml` / `edinet-xbrl` / `xbrl-xml` / `myna-xml` / `fhir-xml` / `jp-pint` / `jma-xml` / `jpo-xml` / `iso20022` / `cals-xml` 等）とカスタム `xml_view` の `fence_languages` をビルド時に静的 HTML・SVG へ変換（`layout=table|svg|markdown|source`・`source=full`、XSLT `layout=form` は `strict_html: false && allow_embeds: true` 時のみ有効）。`sorane validate` で `views_dir` / `views` JSON を `sorane-gov-xml validate-view` 検証。
- **公式サイトに公文書 XML ビューアを追加** — `website/content/xml-viewer.md` を追加し、`website/sorane.yaml` のナビゲーションへ掲載。

### Changed

- **`soraneMark` v0.10.2 / `sorane-gov-xml` v0.4.0 追随** — `.github/workflows/soranemark.yml` の `sorane-dev/mark` 固定コミットを `1c0292672cc14420856d48bdc190e5207d217c06`（`v0.10.2`）へ更新し、`sorane-gov-xml` CLI のビルド・統合テストを追加。
- **Bundled `sorane-mark.css` 同期** — `packages/core/src/diagrams/sorane-mark.css` と `templates/default/assets/sorane-mark.css` を `soraneMark v0.10.2`（`.sorane-gov-*` スタイル含む）と同期。

## [0.9.1] - 2026-12-20

### Changed

- **`soraneMark` v0.8.0追随** — `.github/workflows/soranemark.yml` の `sorane-dev/mark` 固定コミットを `d087b3300c3bf20414458abfa02316404f701ca4` から `109499c9956beaacb5806c0c791407070cff78a5`（`v0.8.0`）へ更新（Pure Rust PlantUML、`sorane-typeset` 機能強化、`soraneDocs` 互換修正を含む）。
- **Bundled `sorane-mark.css` 同期** — `packages/core/src/diagrams/sorane-mark.css` と `templates/default/assets/sorane-mark.css` を `soraneMark v0.8.0` の `assets/sorane-mark.css` と同期（`.sorane-finding-summary`、`.sorane-ioc`、`.sorane-timeline`、`.sorane-security-header` のスタイルを追加）。

### Fixed

- **`extractLocalStylesheets` の symlink/realpath 解決修正** — `distDir` 側と同様に HTML の親ディレクトリも `realpathSync` で解決するようにし、macOS（`/var` → `/private/var`）など symlink 経由のパスで相対スタイルシートが誤って除外される不具合を修正。

## [0.9.0] - 2026-12-20

### Added

- **`soraneMark` v0.7.0 & `sorane-typeset` wiring** — updated `soranemark.yml` CI pin to `d087b3300c3bf20414458abfa02316404f701ca4` (`--features standard-fences` plus `sorane-typeset --features cli`), defaulted `sorane-render --fences-json` to `--no-config` with confined single-theme (`light`/`dark`/project-relative YAML) and token-file options (`build.diagrams.theme`, `theme_tokens_css`, `theme_tokens_json`, `no_config`).
- **Bundled `sorane-mark.css` & `--sm-*` token mapping** — emits `assets/sorane-mark.css` when `diagrams.native: true` (overridable via `templates/default/assets/sorane-mark.css`, bundled fallback in `@sorane/core`) and maps `DesignSystems/<name>/tokens.yaml` tokens to `--sm-*` custom properties.
- **Pure Rust `sorane-typeset` PDF export backend** — `sorane export --format pdf --engine <auto|typeset|vivliostyle> [--pdf-standard default|pdf-a2b|pdf-ua1|pdf-a2b-ua1]` with confined local stylesheet extraction passed via `--extra-css`.
- **Opt-in `soraneMark` lint & AI-ready Markdown** — `sorane validate --mark-lint [--mark-lint-profile gov-accessible|agent-skill|madr]` (or `build.quality.mark_lint`, including `--verify-decisions-json`), and `build.outputs.ai_markdown: true` emitting `*.ai.md` alongside intact OKF `*.md` alternates.
- **WebMCP `mark_chunks_dir` metadata** — propagates optional `policy_refs` and `entity_refs` from `.chunks.json` and updates docs to batch `--out-dir` export.

### Fixed

- **Native-mode Mermaid asset skip** — omits client-side Mermaid loader script and asset copying when `diagrams.native: true`.
- **Container image provenance attestation** — switched `actions/attest@v2` to `actions/attest-build-provenance@v4.2.2` in `.github/workflows/release.yml` (fixes `predicate-type must be provided` failure on `v0.8.0`).

## [0.8.0] - 2026-12-18

### Added

- **DCAT-AP 3.0.1 / EU HVD / RDF Turtle 1.1** — `catalog-dcat.ttl` serializer (`dcat:DatasetSeries`, `dcat:DataService`, `dcat:CatalogRecord`), EU HVD metadata (`dcatap:applicableLegislation`, `dcatap:hvdCategory`), `@language` literals via `i18n`, `spdx:checksum` (`sha256`/`sha384`/`sha512`), and HVD validation checks.
- **Usage Policy IR (`site.usage_policy`)** — single configuration compiled to ODRL 2.2 (`policy.odrl.jsonld`, academic `research_exception`, temporal/spatial constraints), W3C TDMRep (`.well-known/tdmrep.json` + HTTP/HTML headers), `Content-Signal` (`robots.txt` + `_headers`), optional visible footer badge, `sorane policy` CLI diagnostic, and static image mapping to C2PA (`c2pa.training-mining`) and IPTC (`XMP-plus:DataMining`).
- **Tabular open-data packages** — Frictionless Data Package v2 (`datapackage.json`) and W3C CSVW (`csvw/*-metadata.json`) with CSV header/byte-size/SHA-256 enrichment from `static/`.
- **Workers Content Negotiation, Remote MCP & Publish Webhooks** — RFC 9110 `Accept` negotiation, RFC 8288 `Link` discovery headers, read-only JSON-RPC 2.0 MCP endpoint (`POST /<site>/_mcp` with `search_content`), and publication-approval HMAC-SHA256 webhooks / W3C WebSub notifications (SSRF guard, D1 migrations `0012`–`0014`, test ping & retry UI).
- **Cloudflare Pages Functions adapter (`@sorane/core/pages-adapter`)** — zero-`node:*` Web Standards middleware (`createPagesMiddleware` / `handlePagesRequest`, `templates/cloudflare/functions/_middleware.ts`) enabling RFC 9110 Content Negotiation, discovery `Link` headers, and read-only `POST /_mcp` on static Cloudflare Pages.
- **Dogfooding on `sorane.dev`** — enabled `site.usage_policy` in `website/sorane.yaml` so the product site emits `policy.odrl.jsonld`, `.well-known/tdmrep.json`, `Content-Signal`, headers, and footer attribution.

## [0.7.0] - 2026-12-18

### Added

- **Installable PWA static sites & theme-independent WebMCP** — static PWA manifest/service worker generation, `list_pages` / `read_page` tools, WebMCP status badge & debug inspector, and native Playwright WebMCP E2E coverage.
- **Native `soraneMark` fences & site features** — `sorane-render` integration, shared topics, glossary linkability, site operator contact, and Google Analytics support.
- **Opt-in Web Prompt API on-device AI answer** — `@sorane/search/assets/ai-answer.mjs` summarizes grounded search results in browsers with `LanguageModel`.
- **Public package exports** — exported `MergeConfigInput` from `@sorane/core` and `./assets/{ai-answer.mjs,search.mjs,webmcp.css,webmcp.mjs}` from `@sorane/search`.

## [0.6.0] - 2026-12-13

### Added

- **Design systems shared with soraneDocs** — `design_system` loads project-local `DesignSystems/<name>/tokens.yaml` and applies colors, typography and spacing in a versioned stylesheet.
- **FAQ site starter** — the public FAQ pages can emit CSV and JSON from the same answers. The release check installs the npm tarballs in a fresh site and verifies an FAQ revision in HTML, search, CSV, JSON and OKFC.

- **Experimental native WebMCP** — `search.webmcp: true` exposes `search_site`; an object can independently opt in to `read_page`, dataset metadata, OKFC pack discovery and contact draft preparation. Search shares the human UI's ranking, tags/language/date filters and normalized width/kana matching. Content tools project the public Knowledge IR; full bodies require explicit opt-in. Contact preparation preserves existing text by default and requires manual submission. Native Chromium E2E covers workflows, cancellation, offline reload, subpath URLs, publication gates and fallback. Cache versions include all runtime and data contents.
- **Homebrew + GHCR distribution** — Homebrew formula and an amd64/arm64 container release workflow with registry provenance.
- **Unified knowledge index (U0–U4) + OKFC hybrid** — shared chunking + Knowledge IR; OKFC pack with optional `vec_chunks`; `embedKnowledgeIr` by `text_hash`; search index via IR; **`sorane search` prefers `dist/okf/site.okfc`** (`--okfc`, `--prefer-index`); hybrid RRF when OKFC has vectors + model (`queryOkfcHybrid`). Config: `build.knowledge.embeddings: off \| auto \| on`. Design: `design/knowledge-index-unified.md`.
- **Offline browser FTS + OKFC download** — root `sw.js` precaches `search.mjs` / `search-index.json` (and the search page); search UI shows offline hint and **Download site.okfc** (same pack as CLI) when `outputs.okfc` is on.
- **OKFC multi-unit + FTS complete** — `build.outputs.okfc` + `build.okfc` (`site`, `auto_directories`, explicit `units`, `registry`) emit `okf/site.okfc`, `okf/units/*.okfc`, `okf/registry.json` (FTS5 Definition Profile; no vectors yet). APIs: `packOkfc`, `queryOkfcFts`, `buildOkfcRegistry`. CLI: `sorane okfc pack|query`. Enabled by default on `preset: okf-site` / `gov`. Requires `better-sqlite3`.
- **OKF v0.2 trust signals** — optional frontmatter `generated`, `verified`, `sources`, `usage_window`, `status`, `stale_after` on all `sorane-okf/0.x` profiles; shape validation; `generated.at` → effective timestamp when `timestamp` is absent; trust tier helper; HTML meta + `catalog.jsonld` keywords / `citation`; design note `design/okf-v0.2-trust.md`.
- **PlantUML via Kroki** — `build.diagrams.plantuml.enabled` + `kroki_url` (default `https://kroki.io`); ` ```plantuml ` / ` ```puml ` fences compile to `assets/diagrams/plantuml/{hash}.svg` with SSRF-guarded HTTP.
- **Search source facet** — browser search page filters by IPTC `digital_source_type` (`AI生成・合成` / `人間作成` / `開示あり`).
- **Hotlink `associatedMedia`** — external Markdown images (`![](https://…)`) with matching `asset-provenance.yaml` URL keys emit JSON-LD `associatedMedia`.

### Changed

- Nested OKFC concept IDs now include their content-relative path, preventing collisions between same-named pages in different directories or languages. Existing packs should be rebuilt with their search assets.
- Profile schema descriptions: base is upstream **OKF v0.2** (not v0.1); docs clarify `sorane-okf/0.2` ≠ OKF v0.2.
- README Distribution: GitHub Release tags documented as available (`v0.5.0`).
- Design docs status refresh (content-import, diagram-formats, AI disclosure remaining gaps).

### Removed

- **Astro integration and dedicated backend** — the next release contains only the CLI, core, OKF, search, and font packages. No compatibility layer or migration path is maintained.

### Fixed

- **`isBlockedIpAddress`** — non-IP hostnames were incorrectly treated as blocked (broke `guardedFetch` for any domain, including import image fetch and Kroki).

## [0.5.0] - 2026-07-09

### Added

- **Native hybrid search embeddings** — `rust/sorane-astro-backend/src/search_ruri.rs` runs ruri-v3-30m via `ort` + `tokenizers` (no Node `embed-batch` bridge).
- **Hybrid native parity tests** — `tests/astro-backend-native-parity.test.ts` compares TS and native `assets/search-index.json`; CI runs `npm run fetch-model` after `cargo build`.
- **Shared int8 embed contract** — `packages/search/src/int8-encode.ts`; Rust `quantize_embedding_component` in `search.rs`. Parity asserts bit-identical `vectors_b64` and min per-chunk cosine ≥ 0.99.
- **Native `sorane index`** — `sorane-astro-backend index` subcommand; `@sorane/cli` `index` prefers native when built (`SORANE_INDEX_NATIVE=0` opts out).
- **Native `sorane search` query embed** — `sorane-astro-backend embed` subcommand; `@sorane/cli` `search` prefers native ONNX when built (`SORANE_EMBED_NATIVE=0` opts out).
- **npm `sorane-astro-backend` bin** — prefers Rust JSON CLI when built; `SORANE_ASTRO_BACKEND_NATIVE=0` falls back to TypeScript (`packages/astro/src/backend-bin.ts`).
- **`buildSoraneAstroArtifacts`** — canonical TypeScript artifact builder in `backend-artifacts.ts`; `backend-ts.ts` is fallback/reference + optional validation.
- **`@sorane/search` `chunk_vectors` interop** — `IndexStore` reads Rust SQLite vector blobs for hybrid export and KNN when `vec_chunks` is absent.
- **Astro TS fallback CI guard** — job `astro-ts-fallback` runs without `cargo build`.
- **Astro TS search path** — `search-backend.ts` prefers native `index` when the CLI is built.

### Changed

- Astro CI job runs `tests/cli-direct.test.ts` (native index/search) after `cargo build` and `fetch-model`.
- `resolveSoraneAstroBackend` and npm bin respect `SORANE_ASTRO_BACKEND_NATIVE=0`.
- Documented native CLI env vars, WASM FTS-only hybrid policy, and Astro validation ownership (`design/astro-rust-backend.md`, `website/content/cli.md`, `website/content/astro-integration.md`).
- Integration tests guard validation deduplication (`validate: false` on artifact backends).
- README / `website/content/configuration.md` — native CLI hybrid routing and env opt-outs.
- Native `model_available` requires `onnx/model_quantized.onnx` and `tokenizer.json`.
- Removed unused `packages/search/scripts/embed-batch.mjs`.
- Hybrid embedding SLA: bit-identical `vectors_b64` when aligned; min per-chunk cosine ≥ 0.99.

## [0.4.0] - 2026-06-21

### Added

- **`preset:` in `sorane.yaml`** — `blog` | `okf-site` | `gov` for site archetype defaults (blog/archives, diagrams, quality gates, machine-readable outputs)
- **`build.outputs`** — per-artifact toggles: `md_alternate`, `okf_bundle`, `catalog`, `llms_txt`, `feed`, `sitemap`, `robots`
- **Optional npm packages** — `@sorane/search`, `@sorane/font`, `mermaid` install on demand; CLI shows `npm install <pkg>` (or yarn/pnpm from lockfile) and prompts on TTY; `sorane index|search --yes` for non-interactive install
- Core helpers: `requireOptionalModule`, `resolveBuildOutputs`, `presetPartial` (exported from `@sorane/core`)

### Changed

- **Breaking — lighter defaults** (no `preset:`): `build.diagrams.enabled: false`, `build.blog.archives/tags: false`, lite `build.outputs` (feed/sitemap/robots on; catalog / llms.txt / okf bundle / sibling `.md` off)
- **Migration:** production OKF/agent sites should add `preset: okf-site` (or set `build.outputs` / `build.diagrams` explicitly). `website/`, `examples/open-data/`, and `template/site/` are updated
- `@sorane/cli` — `@sorane/search` is `optionalDependencies`; `index` / `search` commands load search lazily at runtime
- `@sorane/core` — font, search, mermaid are optional; conditional emit for catalog, llms.txt, okf bundle, md alternates, diagram assets, search assets
- `SlugLedger` / `slugifyHeading` live in `@sorane/core` (`heading-slug.ts`); `@sorane/search` re-exports for compatibility

### Removed

- `@sorane/cli-lite` workspace package (single `@sorane/cli` product; optional deps instead of a second CLI)

### Fixed

- Build continues when optional packages are missing, with install hints instead of opaque module errors

## [0.3.0] - 2026-06-21

### Added

- FAQ page template (`type: faq`): `##` Q/A sections, `.faq-*` CSS, `FAQPage` JSON-LD with `mainEntity`
- Glossary page template (`type: glossary`): `##` term sections or `terms:` frontmatter, `.glossary-*` CSS, `DefinedTermSet` JSON-LD with `hasDefinedTerm`
- **Glossary term page (`type: glossary-term`):** one term per file, `DefinedTerm` JSON-LD, auto `glossary/terms/index.html` when ≥1 term; search / validate integration
- Reference page template (`type: reference`): source metadata block, table-friendly `.reference-*` CSS, `TechArticle` JSON-LD with `isBasedOn`
- Search integration for OKF 0.3 types: `faq` / `glossary` / `glossary-term` section chunking, `reference` table text, `dataset` overview + `license:` / `format:` tags; UI and CLI `--type` facets for all types
- `validate --json` categories `faq`, `glossary`, `reference`, and `dataset` for structure / open-data warnings (`glossary-term` under `glossary`)
- `examples/open-data/` polish: README, AGENTS.md, landing index, `search.md`, `glossary/terms/*.md`, and agent doc updates (`template/site/AGENTS.md`, sorane-content skill)
- Opt-in `catalog-dcat.jsonld` DCAT-AP export (`site.open_data.dcat_catalog`) for `type: dataset` pages; `llms.txt` link when enabled
- **i18n Phase 2:** per-locale blog archives, tags, and pagination (`en/archive/`, `en/tag/`, etc.); `validate --json` category `i18n` for `translation_key` warnings
- **`okf` site config:** `okf.default_profile` and `okf.unknown_type` (`warn` | `error`) in `sorane.yaml` for site-wide OKF validation and build defaults

### Changed

- Workspace packages aligned to `0.3.0`

## [0.2.8] - 2026-06-21

### Added

- **Findability pack (public-sector sites):**
  - `site.organization`, `site.contact`, `site.findability` — `GovernmentOrganization` / `SearchAction` / `BreadcrumbList` JSON-LD; sitemap `lastmod` from `updated`; `robots.txt` `Disallow`; `llms.txt` publisher/contact; article fields `identifier` / `subject` / `audience` / `coverage`; search page `?q=` for SearchAction
  - **Quality gates:** `validate --json` categories `image`, `link`, `table`, `date`; `build.quality` toggles in `sorane.yaml`
  - **i18n:** `site.i18n.locales`, locale-prefixed `content/{prefix}/`, `translation_key`, `hreflang` / `og:locale:alternate`, per-page `lang`
  - **Emergency banner:** `site.emergency` on all pages (`role="alert"`), per-locale overrides
  - **Revision history:** `revisions` frontmatter → accessible table; `validate` category `revision`
  - **Cloudflare hosting hooks:** `site.hosting.provider: cloudflare` → `dist/ops/cloudflare.json`, `llms.txt` Access logs section; `templates/cloudflare/` for optional Logpush → R2
- `npm run stats` / `stats:json` — monorepo LOC, test ratio, workspace breakdown (`scripts/project-stats.ts`)
- CI `project-stats` job: append `stats/history.jsonl`, regenerate `stats/trend.md` on `main`
- sorane.dev **機能** page and refreshed docs navigation
- Broad unit/integration test suite; `npm run test:coverage` line gate **90%** (overall ~98% with `--test-isolation=none`)

### Changed

- Workspace packages aligned to `0.2.8`
- sorane.dev doc examples use `npx @sorane/cli` without version pin (CI pin remains optional)

### Fixed

- `validate` now parses frontmatter YAML via `parseYaml` (was treating YAML as object)
- Custom `404.md` with empty title uses `site.lang` for the fallback heading (was always Japanese)
- OKF bundle tar: reject paths longer than 100 bytes instead of silent truncation
- `sorane search --type article <query>` no longer treats the type value as the query
- CI: authenticate d2 install on Pages deploy; isolate `GITHUB_SHA` in stats-history tests; `npm ci --ignore-scripts` for image-metadata job

## [0.2.7] - 2026-06-21

### Added

- `sorane-okf/0.3` profile: `dataset`, `reference`, `glossary`, `faq` concept types
- Open-data frontmatter (`license`, `publisher`, `distributions`, …) and dataset landing page template
- Default theme CSS for `.dataset-*` landing layout
- `examples/open-data/` minimal dataset site
- Profile helpers in `@sorane/okf` (`resolveEffectiveType`, `isBuildableContentType`, …)
- `sorane migrate --bump-profile 0.3`

### Changed

- **`catalog.jsonld` breaking:** `type: dataset` pages go to `dataset[]`; other content pages go to `hasPart[]` as `BlogPosting` / `TechArticle` / `FAQPage` / `DefinedTermSet` (no legacy combined shape)
- Page JSON-LD: docs → `TechArticle`, blog → `BlogPosting`, `reference` → `TechArticle`, overridable via `creativeWorkType`
- `sorane-okf/0.3`: unknown `type` → warning + build treats as `article` (0.1/0.2 unchanged: error)
- Workspace packages aligned to `0.2.7`

### Fixed

- `@sorane/font` republished with npm provenance (Trusted Publisher + Node 24 publish job)

## [0.2.6] - 2026-06-21

### Added

- CI `npm publish --provenance` on tag release
- `website/content/supply-chain.md` and `/cbom.json` on sorane.dev
- `scripts/install-c2patool.sh` for CI (c2patool `.tar.gz` layout)

### Changed

- Workspace packages aligned to `0.2.6`
- Coverage gate: exclude `packages/search/**`, thresholds match current suite (50/65/60)

## [0.2.5] - 2026-06-21

### Added

- SLSA v1.0 Build-L3 tag release workflow (`.github/workflows/release.yml`)
- `cbom.json` + `npm run cbom-check` drift gate for in-process hash algorithms
- CI: `cbom-check`, `npm audit`, `release.yml` actionlint
- `docs/release-verification.md` for relying parties

### Fixed

- mmdc integration tests skip when Chromium unavailable in CI
- CBOM attestation via `actions/attest@v2` (crypto-only CycloneDX)

## [0.2.4] - 2026-06-21

### Added

- `sorane validate --json` — structured validation report (`schema_version: 1`) for AI agents
- `template/site/AGENTS.md` agent contract and `sorane-content` Grok skill
- `.grok/skills/sorane-agent` for monorepo development

### Fixed

- Bundle OKF profile schemas in `@sorane/okf` so `validate` works from npm installs

## [0.2.0] - 2026-06-21

### Added

- `sorane-okf/0.2` profile with IPTC / schema.org AI content disclosure (frontmatter, JSON-LD, catalog, search index, Atom)
- `content/asset-provenance.yaml` for static raster images; optional IPTC XMP (`build.image_metadata`) and C2PA signing (`build.c2pa`, `--skip-c2pa`)
- Markdown inline images (`![](path)`) resolved from `static/` and `content/`; provenance, XMP, and C2PA apply after copy to `dist/`
- `BlogPosting` JSON-LD `associatedMedia` (`ImageObject` + `digitalSourceType`) from inline images
- `sorane watch` / `sorane build --watch` for content hot-rebuild
- Static `404.html` (custom `content/404.md`, `static/404.html`, or default)
- OG / Twitter meta (`site.og_image`, per-page `og_image`)
- `sorane validate` warnings for diagram alt and heading hierarchy
- Search UI `aria-live` for screen readers
- Build duration summary (`built N page(s) in X.Xs`)
- `sorane migrate --bump-profile 0.2`
- Skip link on all pages; docs `<main>` landmark fix
- `website/content/ai-disclosure.md` user guide
- Playwright E2E: a11y smoke, 404 page, OG meta, search a11y
- Product site (`website/`) at sorane.dev (ssg.sorane.dev mirror; Cloudflare Pages)
- `excludeFromList` frontmatter to omit pages from blog index/archive lists
- Docs UX: `docs.nav` sidebar, page TOC, prev/next pager, heading anchors
- `sorane.yaml` `docs.nav` for documentation site navigation order
- npm workspace packages (`@sorane/cli`, `@sorane/core`, `@sorane/okf`, `@sorane/search`, `@sorane/font`) prepared for publish

## [0.1.0] - 2026-06-20

### Added

- OKF-native SSG (`sorane-okf/0.1` profile)
- CLI: `build`, `validate`, `migrate`, `index`, `search`
- Per-page font subsetting (bunsen WASM)
- Hybrid search (FTS5 + ruri-v3-30m embeddings)
- Blog layout: archives, tags, pagination
- Test infrastructure with coverage gate (~90% lines)

[Unreleased]: https://github.com/masanork/sorane/compare/v0.5.0...main
[0.5.0]: https://github.com/masanork/sorane/compare/v0.4.0...v0.5.0
[0.4.0]: https://github.com/masanork/sorane/compare/v0.3.0...v0.4.0
[0.3.0]: https://github.com/masanork/sorane/compare/v0.2.8...v0.3.0
[0.2.8]: https://github.com/masanork/sorane/compare/v0.2.7...v0.2.8
[0.2.7]: https://github.com/masanork/sorane/compare/v0.2.6...v0.2.7
[0.2.6]: https://github.com/masanork/sorane/compare/v0.2.5...v0.2.6
[0.2.5]: https://github.com/masanork/sorane/compare/v0.2.4...v0.2.5
[0.2.4]: https://github.com/masanork/sorane/compare/v0.2.0...v0.2.4
[0.2.0]: https://github.com/masanork/sorane/compare/v0.1.0...v0.2.0
[0.1.0]: https://github.com/masanork/sorane/releases/tag/v0.1.0
