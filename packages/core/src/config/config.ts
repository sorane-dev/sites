export interface FontSourceSpec {
  readonly source: string;
  readonly weight?: string;
  readonly embed?: "subset" | "static";
}

export interface FontRoles {
  readonly body: readonly string[];
  readonly heading?: readonly string[];
  readonly code?: readonly string[];
}

export type FeaturedMode = "excerpt" | "full" | "off";

export interface BlogBuildConfig {
  /** 1ページあたりの記事数（page/N.html） */
  readonly page_size?: number;
  /** トップ index のアーカイブ欄に載せる件数（既定 15） */
  readonly index_archive_limit?: number;
  /** トップの最新記事表示: excerpt | full | off */
  readonly featured_mode?: FeaturedMode;
  /** featured_mode: excerpt の最大文字数 */
  readonly excerpt_length?: number;
  /** アーカイブリストに description を出す */
  readonly show_list_descriptions?: boolean;
  /** archive/index.html, archive/YYYY.html 等を生成 */
  readonly archives?: boolean;
  /** tag/slug.html を生成 */
  readonly tags?: boolean;
}

export interface WebMcpConfig {
  /** 本文と目次を別の公開 JSON に含める（既定 false）。 */
  readonly read_page?: boolean;
  /** Project-relative directory of sorane-render .chunks.json files. */
  readonly mark_chunks_dir?: string;
  readonly datasets?: boolean;
  readonly knowledge_packs?: boolean;
  /** 明示的にマークしたフォームの入力補助。送信は行わない。 */
  readonly contact?: boolean;
  /** WebMCP対応ブラウザでステータスバッジとデバッグパネルを表示する（既定 true）。 */
  readonly indicator?: boolean;
}

export interface AiAnswerConfig {
  /** ブラウザ内蔵 Web Prompt API (LanguageModel) で検索結果から回答を要約する（既定 false）。 */
  readonly enabled?: boolean;
  /** 根拠として渡す最大検索件数（既定 5、1〜10）。 */
  readonly max_sources?: number;
  /** ヒット不足時のクエリキーワード拡張（LanguageModel JSON 抽出）を有効にする（既定 true）。 */
  readonly query_expansion?: boolean;
}

export interface SearchConfig {
  /** FTS インデックスの出力先（既定: .sorane/index.db） */
  readonly index?: string;
  /** 対応ブラウザに search_site ツールを公開（既定: false）。 */
  readonly webmcp?: boolean | WebMcpConfig;
  /** ブラウザ内蔵 Web Prompt API で検索結果を要約回答する（既定: false）。 */
  readonly ai_answer?: boolean | AiAnswerConfig;
}

export function resolveAiAnswerConfig(raw: SearchConfig["ai_answer"]) {
  const obj = raw !== null && typeof raw === "object" && !Array.isArray(raw) ? raw : {};
  const enabled = raw === true || (raw !== null && typeof raw === "object" && !Array.isArray(raw) && obj.enabled !== false);
  const rawMax = obj.max_sources;
  const max_sources = typeof rawMax === "number" && Number.isInteger(rawMax)
    ? Math.max(1, Math.min(10, rawMax))
    : 5;
  const query_expansion = obj.query_expansion !== false;
  return { enabled, max_sources, query_expansion };
}

export function resolveWebMcpConfig(raw: SearchConfig["webmcp"]) {
  const enabled = raw === true || (raw !== null && typeof raw === "object" && !Array.isArray(raw));
  const features = enabled && typeof raw === "object" ? raw : {};
  return {
    enabled,
    read_page: features.read_page === true,
    ...(features.mark_chunks_dir !== undefined ? { mark_chunks_dir: features.mark_chunks_dir } : {}),
    datasets: features.datasets === true,
    knowledge_packs: features.knowledge_packs === true,
    contact: features.contact === true,
    ...(features.indicator === false ? { indicator: false } : {}),
  };
}

export type DocsNavSpec =
  | string
  | { readonly href: string; readonly title?: string }
  | { readonly section: string };

export type DocsIndexLayout = "landing" | "hub";

export interface DocsConfig {
  /** ドキュメントサイトのサイドバー順（href は dist 基準、例: getting-started.html） */
  readonly nav?: readonly DocsNavSpec[];
  /**
   * トップ（index）のレイアウト。
   * - `landing`: 製品の顔としてシンプル（サイドバーなし・ドキュメント一覧なし）
   * - `hub`: サイドバー + ニュース + ドキュメント一覧（従来）
   */
  readonly index_layout?: DocsIndexLayout;
}

export type MermaidMode = "client" | "build" | "off";

export interface GovXmlConfig {
  /** Enable `sorane-xml` fence compilation (default: true when object is provided). */
  readonly enabled?: boolean;
  /** Override `sorane-xml` CLI binary path (subject to `build.security.allow_custom_binaries`). */
  readonly binary?: string;
  /** Project-relative directory of custom `xml_view` JSON definitions (`--views-dir`). */
  readonly views_dir?: string;
  /** Project-relative custom `xml_view` JSON file paths (`--view`). */
  readonly views?: readonly string[];
}

export interface DiagramsConfig {
  readonly enabled?: boolean;
  readonly native?: boolean;
  /** Built-in single theme (`"light"` | `"dark"`) or project-relative YAML path for `sorane-render --fences-json`. */
  readonly theme?: string;
  /** Project-relative CSS tokens file (`--theme-tokens-css`, requires a YAML theme file). */
  readonly theme_tokens_css?: string;
  /** Project-relative JSON tokens file (`--theme-tokens-json`, requires a YAML theme file). */
  readonly theme_tokens_json?: string;
  /** Pass `--no-config` to `sorane-render` to prevent ancestor `sorane-mark.toml` (e.g. `theme = "auto"`) from breaking `--fences-json` (default: true). */
  readonly no_config?: boolean;
  /** Japanese official XML (`sorane-xml`) fence rendering & view validation. */
  readonly gov_xml?: boolean | GovXmlConfig;
  readonly mermaid?: {
    readonly mode?: MermaidMode;
    readonly version?: string;
    readonly mmdc?: string;
  };
}

export interface GovXmlStrictViewerTrustedKeyConfig {
  /** Optional signer key identifier (`key_id`) to match in `sorane-viewer-signature/1`. */
  readonly key_id?: string;
  /** Signature algorithm (default: `"Ed25519"`). */
  readonly algorithm?: "Ed25519" | "ML-DSA-65" | "ML-DSA-87";
  /** Inline SPKI PEM public key (`-----BEGIN PUBLIC KEY-----...`). */
  readonly public_key_pem?: string;
  /** Inline base64-encoded SPKI DER public key. */
  readonly public_key_spki_b64?: string;
  /** Project-relative path to a SPKI PEM public key file (confined to project root). */
  readonly public_key_file?: string;
}

export interface GovXmlStrictViewerConfig {
  /** Enable deploying a Strict-CSP split `@sorane/xml` viewer bundle into `dist/<mount_path>/`. */
  readonly enabled?: boolean;
  /** Project-relative source directory containing a built `viewer-strict` bundle (`index.html`, `viewer.mjs`, `viewer.css`, `worker.js`, `sorane_xml.js`, `sorane_xml_bg.wasm`). */
  readonly source_dir?: string;
  /** Output subdirectory relative to `build.out_dir` (default: `"viewer-strict"`). */
  readonly mount_path?: string;
  /** Optional pinned SHA-384 SRI digest (`sha384-...`) of upstream `manifest.json` (fail-closed at validate/build). */
  readonly expected_manifest_sha384?: string;
  /** Optional pinned 64-hex SHA-256 digest of upstream `SHA256SUMS.txt` (`APPROVED_SUMS_SHA256`, fail-closed at validate/build). */
  readonly approved_sums_sha256?: string;
  /** Verify `manifest.json` and `SHA256SUMS.txt` entries against actual bundle files (default: `true`). */
  readonly verify_manifest?: boolean;
  /** Optional detached `sorane-viewer-signature/1` filename inside `source_dir` (default: `"manifest.json.sig.json"` when `trusted_public_keys` is configured). */
  readonly signature_file?: string;
  /** Optional pinned release public keys for fail-closed detached signature verification over upstream `manifest.json` at validate/build. */
  readonly trusted_public_keys?: readonly GovXmlStrictViewerTrustedKeyConfig[];
  /** When true, every unique algorithm declared in `trusted_public_keys` must produce a valid signature (hybrid Ed25519 + ML-DSA enforcement). */
  readonly require_all_algorithms?: boolean;
  /** Optional same-origin path for CRL/OCSP/AIA revocation proxy (e.g. `"/api/revocation"`). */
  readonly revocation_proxy?: string;
  /** Optional same-origin path for hash-only RFC 3161 TSA proxy (e.g. `"/api/tsa"`). */
  readonly tsa_proxy?: string;
  /** Optional same-origin path for static Bunsen Mincho WOFF2 chunk manifest (e.g. `"/fonts/bunsen/bunsen-manifest.json"`). */
  readonly font_bundle?: string;
  /** Optional same-origin path for dynamic `sorane-font` subset proxy (e.g. `"/api/font-subset"`). */
  readonly font_proxy?: string;
  /** Optional same-origin path for signed official XSL / `xml_view` catalog manifest (e.g. `"/api/xsl-catalog/manifest.json"`). */
  readonly xsl_catalog?: string;
  /** Optional same-origin path for zero-content audit telemetry endpoint (e.g. `"/api/audit-telemetry"`). */
  readonly audit_telemetry?: string;
  /** Optional parent HTTPS origin allowed to embed this viewer via `embed-sdk.mjs` (`frame-ancestors`). */
  readonly embed_parent_origin?: string;
}

export interface GovXmlXslCatalogConfig {
  /** Project-relative source directory containing `.xsl`/`.xslt` (with optional `.meta.json`) and `xml_view` v2 `.json` files. */
  readonly source_dir: string;
  /** Output directory relative to `build.out_dir` (default: `"api/xsl-catalog"`). */
  readonly out_dir?: string;
}

export interface GovXmlFontBundleConfig {
  /** Project-relative source directory containing `bunsen-manifest.json` (or `manifest.json`) and `.woff2` font chunks. */
  readonly source_dir: string;
  /** Output directory relative to `build.out_dir` (default: `"fonts/bunsen"`). */
  readonly out_dir?: string;
}

export interface GovXmlViewerConfig {
  /** Enable the client-side `@sorane/xml` WebAssembly viewer (auto-enabled when any page sets `view: gov-xml-viewer`). */
  readonly enabled?: boolean;
  /** Project-relative directory of custom `xml_view` JSON definitions pre-bundled into `assets/gov-xml-viewer/views.json`. */
  readonly views_dir?: string;
  /** Project-relative custom `xml_view` JSON file paths pre-bundled into `assets/gov-xml-viewer/views.json`. */
  readonly views?: readonly string[];
  /** Optional project-relative directory overriding the bundled `@sorane/xml` Wasm (`loader.mjs` + `full/`). */
  readonly wasm_dir?: string;
  /** Optional Office viewer URL shown when a user drops DOCX/XLSX/PPTX/JTD/VSDX (default: `"https://docs.sorane.dev/"`, or `false` to hide). */
  readonly docs_url?: string | false;
  /** Optional site-relative or https:// help link explaining viewer authenticity verification (shown next to the verified badge). */
  readonly authenticity_help_url?: string;
  /** Optional site-relative or https:// help link for viewer usage and external sample guides. */
  readonly help_url?: string;
  /** Optional Strict-CSP split `@sorane/xml` viewer deployment (`viewer-strict`) with zero `'unsafe-inline'` and same-origin cooperation hooks. */
  readonly strict_viewer?: boolean | GovXmlStrictViewerConfig;
  /** Optional static signed XSL / `xml_view` catalog built with deterministic SHA-384 SRI `manifest.json`. */
  readonly xsl_catalog?: GovXmlXslCatalogConfig;
  /** Optional static Bunsen Mincho WOFF2 chunk bundle (`bunsen-manifest.json` + SHA-384 verified chunks) for full-document IVS rendering. */
  readonly font_bundle?: GovXmlFontBundleConfig;
  /** Emit the 8 official `@sorane/xml` Draft 2020-12 JSON Schemas to `dist/schemas/` (or custom `out_dir`) with CORS headers. */
  readonly emit_schemas?: boolean | { readonly out_dir?: string };
}

export interface SlideDeckConfig {
  /** Project-relative path to a Marp-compatible Markdown slide deck. */
  readonly source: string;
  /** Output path relative to `build.out_dir` (must end with `.html`, e.g. `"slides/index.html"`). */
  readonly out_path: string;
  readonly title?: string;
  readonly lang?: string;
  /** Built-in theme (`"dads"`, `"light"`, `"dark"`) or project-relative YAML theme path. */
  readonly theme?: string;
  readonly brand?: string;
  readonly doc_id?: string;
  readonly classification?: string;
  readonly status?: string;
  readonly draft?: boolean;
  readonly home_href?: string;
  readonly home_label?: string;
  readonly doc_href?: string;
  readonly doc_label?: string;
  readonly edit_href?: string;
  readonly edit_label?: string;
  readonly pdf_href?: string;
  readonly pdf_label?: string;
  /** Site-relative external stylesheet paths loaded before `slides.css` (e.g. Fontsource CSS). */
  readonly extra_stylesheets?: readonly string[];
}

export interface SlidesViewerConfig {
  /** Enable the Strict-CSP 16:9 interactive HTML slide viewer (auto-enabled when decks or `view: slides` pages exist). */
  readonly enabled?: boolean;
  /** Default built-in theme (`"dads"`, `"light"`, `"dark"`) or project-relative YAML theme path. */
  readonly theme?: string;
  /** Default site-relative external stylesheet paths loaded before `slides.css`. */
  readonly extra_stylesheets?: readonly string[];
  /** Slide decks rendered directly from project-relative Markdown sources outside `content/`. */
  readonly decks?: readonly SlideDeckConfig[];
}

export interface ViewerConfig {
  /** Client-side Japanese official XML / ZIP viewer powered by `@sorane/xml` WebAssembly. */
  readonly gov_xml?: boolean | GovXmlViewerConfig;
  /** Strict-CSP 16:9 interactive HTML slide deck viewer powered by `sorane-render --slides-json`. */
  readonly slides?: boolean | SlidesViewerConfig;
}

export const DEFAULT_DIAGRAMS_CONFIG: DiagramsConfig & {
  readonly enabled: boolean;
  readonly native: boolean;
  readonly mermaid: Required<NonNullable<DiagramsConfig["mermaid"]>>;
} = {
  enabled: false,
  native: false,
  no_config: true,
  mermaid: { mode: "client", version: "~12.4.1", mmdc: "mmdc" },
};

import type { BuildOutputsConfig, PresetLayer } from "./presets.ts";
import type { OkfcBuildConfig } from "./okfc-config.ts";
import type { PwaConfig } from "../build/pwa.ts";

export type { BuildOutputsConfig, SoranePreset } from "./presets.ts";
export type {
  OkfcBuildConfig,
  OkfcUnitConfig,
  OkfcUnitMatch,
  ResolvedOkfcBuildConfig,
} from "./okfc-config.ts";
export { resolveOkfcBuildConfig } from "./okfc-config.ts";

export interface ImageMetadataConfig {
  readonly enabled?: boolean;
  readonly exiftool?: string;
  /** 既定: content/asset-provenance.yaml */
  readonly manifest?: string;
}

export type C2paAlgorithm = "es256" | "es384" | "es512" | "ed25519" | "ps256" | "ps384" | "ps512";

export interface C2paConfig {
  readonly enabled?: boolean;
  /** 既定 true（埋め込み）。false は sidecar .c2pa（開発用） */
  readonly embed?: boolean;
  readonly binary?: string;
  readonly certificate_path?: string;
  readonly private_key_path?: string;
  readonly settings_path?: string;
  readonly algorithm?: C2paAlgorithm;
  readonly tsa_url?: string;
  /** 対象拡張子リスト（既定: jpg, jpeg, png, webp, avif, svg, pdf） */
  readonly formats?: readonly string[];
  /** true の場合、c2patool 不在・認証情報不足・署名失敗時にビルドを即時中断（fail-closed） */
  readonly fail_on_error?: boolean;
  /** true の場合、`dist/provenance-manifest.json`（sorane-provenance-manifest/1、SHA-384 + C2PA + 出所一覧）を出力 */
  readonly emit_manifest?: boolean;
  /** C2PA claim_generator_info に記録する生成ツール名（既定: "sorane-sites"） */
  readonly claim_generator?: string;
}

export type QualityGateSeverity = "warn" | "error";

export type CspProfile = "standard" | "strict";

export interface SecurityTxtConfig {
  readonly enabled?: boolean;
  readonly contact?: string | readonly string[];
  readonly expires?: string;
  readonly preferred_languages?: readonly string[];
  readonly canonical?: string | readonly string[];
  readonly policy?: string;
  readonly encryption?: string | readonly string[];
  readonly acknowledgments?: string;
  readonly hiring?: string;
}

export interface SecurityConfig {
  /** iframe/embed/object を HTML から除外（gov 既定: true） */
  readonly strict_html?: boolean;
  /** レガシー HTML の埋め込みを許可（strict_html が false のときのみ有効） */
  readonly allow_embeds?: boolean;
  /** search-index.json に chunk 全文を含めない */
  readonly search_snippet_only?: boolean;
  /** リダイレクト先を site.base_url と同一オリジンに限定 */
  readonly redirect_same_origin?: boolean;
  /** sorane.yaml で外部バイナリパスを上書き可能 */
  readonly allow_custom_binaries?: boolean;
  /** dist/_headers に CSP 等を出力 */
  readonly emit_security_headers?: boolean;
  /** CSP 厳格度（既定: strict） */
  readonly csp_profile?: CspProfile;
  /** Markdown / HTML 内リンクのスキーム検査 */
  readonly link_scheme_check?: boolean | QualityGateSeverity;
  /** RFC 9116 /.well-known/security.txt 自動生成設定 */
  readonly security_txt?: SecurityTxtConfig | boolean;
}

export type ResolvedSecurityConfig = Required<Omit<SecurityConfig, "security_txt">> & {
  readonly security_txt?: SecurityTxtConfig | boolean;
};

export const DEFAULT_SECURITY_CONFIG: ResolvedSecurityConfig = {
  strict_html: true,
  allow_embeds: false,
  search_snippet_only: false,
  redirect_same_origin: false,
  allow_custom_binaries: true,
  emit_security_headers: true,
  csp_profile: "strict",
  link_scheme_check: "warn",
};

export function resolveSecurityConfig(
  config: { readonly build: { readonly security?: SecurityConfig } },
): ResolvedSecurityConfig {
  const raw = config.build.security ?? {};
  const strictHtml = raw.strict_html ?? DEFAULT_SECURITY_CONFIG.strict_html;
  const allowEmbeds = raw.allow_embeds ?? DEFAULT_SECURITY_CONFIG.allow_embeds;
  return {
    strict_html: strictHtml,
    allow_embeds: allowEmbeds && !strictHtml,
    search_snippet_only: raw.search_snippet_only ?? DEFAULT_SECURITY_CONFIG.search_snippet_only,
    redirect_same_origin:
      raw.redirect_same_origin ?? DEFAULT_SECURITY_CONFIG.redirect_same_origin,
    allow_custom_binaries:
      raw.allow_custom_binaries ?? DEFAULT_SECURITY_CONFIG.allow_custom_binaries,
    emit_security_headers:
      raw.emit_security_headers ?? DEFAULT_SECURITY_CONFIG.emit_security_headers,
    csp_profile: raw.csp_profile ?? DEFAULT_SECURITY_CONFIG.csp_profile,
    link_scheme_check: raw.link_scheme_check ?? DEFAULT_SECURITY_CONFIG.link_scheme_check,
    ...(raw.security_txt !== undefined ? { security_txt: raw.security_txt } : {}),
  };
}

export type MarkLintProfile = "gov-accessible" | "agent-skill" | "madr" | "standards";

export interface MarkLintConfig {
  readonly enabled?: boolean;
  readonly profile?: MarkLintProfile;
  readonly config?: string;
  /** Escalate soraneMark `error` issues to validate errors (default: false -> warnings). */
  readonly fail_on_errors?: boolean;
  /** Also run `--verify-decisions-json` on files containing decision-table/feel/dmn fences. */
  readonly verify_decisions?: boolean;
}

export interface QualityGateConfig {
  /** 本文画像の alt 欠落（既定: true） */
  readonly image_alt?: boolean;
  /** 非説明的リンクテキスト（既定: true） */
  readonly link_text?: boolean;
  /** GFM 表のヘッダー行・区切り行（既定: true） */
  readonly table_headers?: boolean;
  /** timestamp / updated の形式・順序（既定: true） */
  readonly dates?: boolean;
  /** 見出し階層（既定: warn）。`error` で validate が失敗、`false` で無効 */
  readonly heading?: boolean | QualityGateSeverity;
  /** 本文の言語混在・`lang` 属性（既定: true） */
  readonly lang_mixing?: boolean;
  /** soraneMark (`sorane-render --lint-json`) のオプトイン連携 */
  readonly mark_lint?: boolean | MarkLintConfig;
}

export interface AiDisclosureConfig {
  readonly enabled?: boolean;
  readonly badges?: boolean;
  readonly json_ld?: boolean;
  readonly machine_readable?: boolean;
  readonly atom?: boolean;
  readonly show_on_lists?: boolean;
  readonly policy_url?: string;
}

export interface FontConfigInput {
  readonly enabled?: boolean;
  readonly cache_dir?: string;
  readonly skip_key?: string;
  readonly roles?: FontRoles;
  readonly sources?: Readonly<Record<string, FontSourceSpec>>;
}

import type {
  SiteContactConfig,
  SiteFindabilityConfig,
  SiteOrganizationConfig,
} from "../opendata/findability.ts";
import type { SiteI18nConfig } from "./i18n.ts";
import type { SiteEmergencyConfig } from "../render/emergency-banner.ts";
import type { SiteFooterConfig } from "./site-footer.ts";
import type { SiteHostingConfig } from "./hosting-cloudflare.ts";

export type {
  OrganizationKind,
  SiteContactConfig,
  SiteFindabilityConfig,
  SiteOrganizationConfig,
} from "../opendata/findability.ts";
export type { LocaleConfig, SiteI18nConfig } from "./i18n.ts";
export type { SiteFooterConfig } from "./site-footer.ts";
export type {
  EmergencyMessageSpec,
  EmergencySeverity,
  SiteEmergencyConfig,
} from "../render/emergency-banner.ts";
export type { RevisionEntry } from "../render/revision-history.ts";
export type {
  SiteHostingConfig,
  SiteHostingCloudflareConfig,
  SiteHostingLogpushConfig,
} from "./hosting-cloudflare.ts";

import type { OkfConfig } from "./okf-config.ts";
import type { ContactPointRef } from "../opendata/open-data.ts";
import type { SiteUsagePolicyConfig } from "../opendata/usage-policy.ts";

export type { OkfConfig, UnknownTypePolicy } from "./okf-config.ts";
export type {
  FrontmatterPolicyOverrideMode,
  PolicyDecision,
  SiteUsagePolicyConfig,
  UsagePolicyDirectives,
  UsagePolicyRuleConfig,
} from "../opendata/usage-policy.ts";

export interface OpenDataSeriesConfig {
  readonly id: string;
  readonly title: string;
  readonly description?: string;
  readonly url?: string;
  readonly contactPoint?: ContactPointRef;
}

export interface OpenDataServiceConfig {
  readonly id: string;
  readonly title: string;
  readonly description?: string;
  readonly endpointURL: string;
  readonly endpointDescription?: string;
  readonly license?: string;
  readonly servesDataset?: readonly string[];
  readonly applicableLegislation?: string | readonly string[];
  readonly hvdCategory?: string | readonly string[];
}

export interface SiteOpenDataConfig {
  /** Emit `dist/catalog-dcat.jsonld` (DCAT-AP JSON-LD for `type: dataset` only). */
  readonly dcat_catalog?: boolean;
  /** Emit `dist/catalog-dcat.ttl` alongside `catalog-dcat.jsonld` (default: true when `dcat_catalog: true`). */
  readonly dcat_turtle?: boolean;
  /** Fallback `dct:license` when a dataset omits `license`. */
  readonly default_license?: string;
  /** Auto-fill missing local distribution `byteSize` and `sha256` checksum from `static/` (default: true). */
  readonly auto_distribution_meta?: boolean;
  /** Emit Frictionless Data Package v2 (`dist/datapackage.json`). */
  readonly datapackage?: boolean;
  /** Emit W3C CSVW metadata (`dist/csvw/*-metadata.json`). */
  readonly csvw?: boolean;
  /** Emit `dcat:CatalogRecord` entries in DCAT catalog output. */
  readonly catalog_records?: boolean;
  /** DCAT 3 `dcat:DatasetSeries` definitions. */
  readonly series?: readonly OpenDataSeriesConfig[];
  /** DCAT 3 `dcat:DataService` definitions. */
  readonly data_services?: readonly OpenDataServiceConfig[];
}

export interface SiteMcpConfig {
  /** Enable read-only Remote MCP endpoint (`/_mcp`) on Workers public site. */
  readonly enabled?: boolean;
}

export interface WebPubPublicationEditionLink {
  readonly label: string;
  /** Path relative to the mounted publication root (e.g. `sorane-security-standard.pdf`, `slides/`) or absolute URL. */
  readonly href: string;
  readonly format?: string;
}

export interface WebPubPublicationConfig {
  /** Stable publication ID (e.g. `security`, `manual`). */
  readonly id: string;
  /** Directory containing a built `sorane-render --spec-suite` WebPub bundle (`publication.json` / `toc.html`). */
  readonly source_dir?: string;
  /** Environment variable name overriding `source_dir` (e.g. `SORANE_SECURITY_DIR`). */
  readonly source_env?: string;
  /** Optional safe relative subdirectory under `source_env` / `source_dir` (e.g. `ja` for a bilingual bundle). */
  readonly source_subdir?: string;
  /** Output mount path under `build.out_dir` (default: `id`). */
  readonly mount_path?: string;
  /** Link back to the publication overview/landing page (e.g. `/security.html`). */
  readonly landing_href?: string;
  /** Optional title override (falls back to `publication.json` / `spec-ir.json`). */
  readonly title?: string;
  /** Optional document code badge (falls back to `spec-ir.json` `suite_id`). */
  readonly code?: string;
  /** Optional version badge (falls back to `spec-ir.json` `version`). */
  readonly version?: string;
  /** Optional status badge (e.g. `draft`, `living`, `stable`). */
  readonly status?: string;
  /** Optional TLP classification badge (e.g. `TLP:CLEAR`). */
  readonly tlp?: string;
  /** Optional edition switcher links (PDF, EPUB, Slides); auto-discovered if omitted. */
  readonly editions?: readonly WebPubPublicationEditionLink[];
  /** Skip gracefully if `source_dir` is absent (default: `true` when `source_env` is set). */
  readonly optional?: boolean;
  /** Index chapters into `search-index.json` and WebMCP (default: `true`). */
  readonly index_search?: boolean;
}

export interface RedirectRuleConfig {
  /** 旧 URL パス（`/old.html` または `old.html`）。ホスト付き URL も可（Cloudflare Pages `_redirects`）。 */
  readonly from: string;
  /** 転送先（絶対 URL または `/new.html`）。 */
  readonly to: string;
  /** HTTP ステータス（既定 301）。301 / 302 / 303 / 307 / 308。 */
  readonly status?: number;
}

export interface SoraneConfig {
  /** A project-local DesignSystems/<name>/tokens.yaml shared with soraneDocs. */
  readonly design_system?: string;
  readonly site: {
    readonly title: string;
    readonly description: string;
    readonly base_url: string;
    readonly lang: string;
    /** 既定の OGP 画像（絶対 URL またはサイトルート相対パス。要 base_url） */
    readonly og_image?: string;
    /** ファビコンの URL またはサイトルート相対パス（例: `/favicon.ico`, `static/favicon.png`） */
    readonly favicon?: string;
    /** Optional GA4 measurement ID (G-...) for public static builds. */
    readonly google_analytics_id?: string;
    /** 発行主体（GovernmentOrganization 等）。JSON-LD / catalog / llms.txt に反映 */
    readonly organization?: SiteOrganizationConfig;
    readonly contact?: SiteContactConfig;
    readonly footer?: SiteFooterConfig;
    readonly findability?: SiteFindabilityConfig;
    /** 多言語（hreflang）。`locales` があるときのみ有効 */
    readonly i18n?: SiteI18nConfig;
    /** 全ページ上部の緊急告知バナー */
    readonly emergency?: SiteEmergencyConfig;
    /** ホスティング連携（Cloudflare Logpush 等） */
    readonly hosting?: SiteHostingConfig;
    /** オープンデータ出力（DCAT-AP カタログ等） */
    readonly open_data?: SiteOpenDataConfig;
    /** サイト利用ポリシー（ODRL 2.2 / W3C TDMRep / Content-Signal） */
    readonly usage_policy?: SiteUsagePolicyConfig;
    /** soraneSend 組織宛先発見（`.well-known/sorane-send.json` / `.well-known/webfinger`） */
    readonly send?: import("../web/sorane-send.ts").SiteSendConfig;
    /** 公開 Workers サイトでの読み取り専用 Remote MCP (`/_mcp`) */
    readonly mcp?: SiteMcpConfig;
    /** W3C WebSub Hub URL（https://）。feed.xml と _headers に rel="hub" を出力 */
    readonly websub_hub?: string;
    /** サイト全体のコンテンツライセンス（SPDX id または HTTPS URI）。フッター・JSON-LD・llms.txt に反映。 */
    readonly license?: string;
    /** ライセンス説明ページ（dist 相対、例: `license.html`）。未設定時は `license` の URI へリンク。 */
    readonly license_page?: string;
    /** フッターの著作権表示（`copyright_since` / `copyright_holder` より優先）。 */
    readonly copyright?: string;
    /** 初出年。ビルド年と異なれば `2023–2026` のように範囲化（`copyright` 未設定時）。 */
    readonly copyright_since?: number;
    /** 著作権者名（`copyright` 未設定時は `copyright_since` と組み合わせ）。 */
    readonly copyright_holder?: string;
  };
  readonly build: {
    readonly content_dir: string;
    readonly out_dir: string;
    readonly permalink: string;
    /** 存在すれば out_dir へ再帰コピーする静的資産ディレクトリ（例: static/）。 */
    readonly static_dir?: string;
    /** インストールとオフライン表示を有効化する公開サイト設定。 */
    readonly pwa?: PwaConfig;
    readonly blog?: BlogBuildConfig;
    /** Opt-in controlled vocabulary for page and anchored section tags. */
    readonly topics?: import("../render/topics.ts").TopicRegistry;
    readonly ai_disclosure?: AiDisclosureConfig;
    readonly diagrams?: DiagramsConfig;
    readonly viewer?: ViewerConfig;
    readonly image_metadata?: ImageMetadataConfig;
    readonly c2pa?: C2paConfig;
    /** `validate` の公的品質ゲート（warning のみ、ビルドは継続） */
    readonly quality?: QualityGateConfig;
    /** 機械可読・フィード等の出力（`preset` と併用可） */
    readonly outputs?: BuildOutputsConfig;
    /** OKFC packing policy (units / auto directories / registry). */
    readonly okfc?: OkfcBuildConfig;
    /** WebPub / `sorane-render --spec-suite` multi-chapter publications mounted with 3-column Book Reader chrome. */
    readonly publications?: readonly WebPubPublicationConfig[];
    /**
     * サイト移行用リダイレクト。ビルド時に `dist/_redirects`（Cloudflare Pages / Netlify 形式）を出力する。
     * 記事 frontmatter の `redirect` と併用可（同一 `from` は後勝ち）。
     */
    readonly redirects?: readonly RedirectRuleConfig[];
    readonly security?: SecurityConfig;
  };
  readonly fonts: {
    readonly enabled: boolean;
    readonly cache_dir: string;
    readonly skip_key: string;
    readonly roles?: FontRoles;
    readonly sources?: Readonly<Record<string, FontSourceSpec>>;
  };
  readonly search: SearchConfig & {
    readonly index: string;
  };
  readonly docs?: DocsConfig;
  /** OKF プロファイル既定・未知 type ポリシー */
  readonly okf?: OkfConfig;
}

export const DEFAULT_CONFIG: SoraneConfig = {
  site: {
    title: "Sorane Site",
    description: "OKF-native static site",
    base_url: "",
    lang: "ja",
  },
  build: {
    content_dir: "content",
    out_dir: "dist",
    permalink: "{{slug}}.html",
    blog: {
      page_size: 50,
      index_archive_limit: 15,
      featured_mode: "excerpt",
      excerpt_length: 400,
      show_list_descriptions: false,
      archives: false,
      tags: false,
    },
    ai_disclosure: {},
    diagrams: DEFAULT_DIAGRAMS_CONFIG,
    image_metadata: {},
    c2pa: { enabled: false, embed: true, binary: "c2patool" },
    quality: {},
    security: {},
    outputs: {
      md_alternate: false,
      okf_bundle: false,
      okfc: false,
      catalog: false,
      llms_txt: false,
      feed: true,
      sitemap: true,
      robots: true,
    },
  },
  fonts: {
    enabled: false,
    cache_dir: ".sorane/cache/fonts",
    skip_key: "noFontEmbedding",
  },
  search: {
    index: ".sorane/index.db",
    webmcp: false,
  },
};

import {
  mergeOutputsConfig,
  presetPartial,
  type SoranePreset,
} from "./presets.ts";

export type MergeConfigInput = Omit<Partial<SoraneConfig>, "search"> & {
  readonly search?: SearchConfig;
  readonly preset?: SoranePreset;
};

export function mergeConfig(partial: MergeConfigInput = {}): SoraneConfig {
  const { preset, ...rest } = partial;
  const presetLayer: PresetLayer = preset ? presetPartial(preset) : {};
  const site = { ...DEFAULT_CONFIG.site, ...rest.site };
  const buildPartial = { ...presetLayer.build, ...rest.build };
  return {
    site,
    ...(rest.design_system !== undefined ? { design_system: rest.design_system } : {}),
    build: {
      ...DEFAULT_CONFIG.build,
      ...buildPartial,
      blog: {
        ...DEFAULT_CONFIG.build.blog,
        ...presetLayer.build?.blog,
        ...rest.build?.blog,
      },
      ai_disclosure: buildPartial.ai_disclosure
        ? { ...DEFAULT_CONFIG.build.ai_disclosure, ...buildPartial.ai_disclosure }
        : DEFAULT_CONFIG.build.ai_disclosure,
      diagrams: buildPartial.diagrams
        ? {
            ...DEFAULT_DIAGRAMS_CONFIG,
            ...buildPartial.diagrams,
            mermaid: {
              ...DEFAULT_DIAGRAMS_CONFIG.mermaid,
              ...buildPartial.diagrams.mermaid,
            },
          }
        : DEFAULT_DIAGRAMS_CONFIG,
      image_metadata: buildPartial.image_metadata
        ? { ...DEFAULT_CONFIG.build.image_metadata, ...buildPartial.image_metadata }
        : DEFAULT_CONFIG.build.image_metadata,
      c2pa: buildPartial.c2pa
        ? { ...DEFAULT_CONFIG.build.c2pa, ...buildPartial.c2pa }
        : DEFAULT_CONFIG.build.c2pa,
      quality: buildPartial.quality
        ? { ...DEFAULT_CONFIG.build.quality, ...buildPartial.quality }
        : DEFAULT_CONFIG.build.quality,
      security: buildPartial.security
        ? { ...DEFAULT_CONFIG.build.security, ...buildPartial.security }
        : DEFAULT_CONFIG.build.security,
      outputs: mergeOutputsConfig(
        mergeOutputsConfig(DEFAULT_CONFIG.build.outputs, presetLayer.build?.outputs),
        rest.build?.outputs,
      ),
      okfc: rest.build?.okfc
        ? {
            ...rest.build.okfc,
            units: rest.build.okfc.units ? [...rest.build.okfc.units] : undefined,
          }
        : undefined,
    },
    fonts: { ...DEFAULT_CONFIG.fonts, ...rest.fonts },
    search: { ...DEFAULT_CONFIG.search, ...rest.search },
    docs: rest.docs
      ? {
          nav: rest.docs.nav,
          ...(rest.docs.index_layout ? { index_layout: rest.docs.index_layout } : {}),
        }
      : undefined,
    okf: rest.okf,
  };
}



/** permalink テンプレートから出力 HTML ファイル名を決める。 */
export function resolvePermalink(
  template: string,
  slug: string,
  timestamp?: string,
): string {
  const dateMatch = typeof timestamp === "string" ? /^(\d{4}-\d{2}-\d{2})/.exec(timestamp) : null;
  const date = dateMatch ? dateMatch[1]! : "";
  const resolved = template
    .replace(/\{\{slug\}\}/g, slug)
    .replace(/\{\{date\}\}/g, date);
  if (
    /[\x00-\x1f\x7f]/.test(resolved) ||
    resolved.startsWith("/") ||
    resolved.includes("\\") ||
    resolved.split("/").some((seg) => seg === "..")
  ) {
    throw new Error(`unsafe permalink resolved: ${resolved}`);
  }
  return resolved;
}
