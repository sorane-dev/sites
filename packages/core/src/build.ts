import { authoredRouteConflicts } from "./authored-routes.ts";
import { TopicIndex } from "./topics.ts";
import { splitMarkdownOnH2 } from "./markup/mdast-section-split.ts";
import { plainTextFromHtml } from "./plain-text.ts";
import { createHash } from "node:crypto";
import { readDesignSystemCss } from "./design-system.ts";
import { emitFaqData, type FaqDataEntry } from "./faq-data.ts";
import { resolveContact, renderContactForm, contactStyleHead, loadContactSendScript, CONTACT_SCRIPT, CONTACT_SCRIPT_FILE, CONTACT_CSS, CONTACT_CSS_FILE } from "./contact.ts";
import { renderSiteFooterInfo } from "./site-footer.ts";
import {
  collectAllRedirectRules,
  formatRedirectsFile,
  isRedirectPage,
  redirectValidationOptions,
  validateRedirectConfigRules,
  validateRedirectFrontmatter,
} from "./redirects.ts";
import { assertBinaryAllowed } from "./validate-config-security.ts";
import { isPathInside, resolveSafeUnderDir } from "./safe-path.ts";
import { resolveBuildOutputs } from "./presets.ts";
import {
  parseConcept,
  extract,
  parseYaml,
  buildBundleEntries,
  buildOkfBundle,
  buildBundleRootIndex,
  isBuildableContentType,
  isOkfNonConceptReservedFile,
  resolveEffectiveType,
  packOkfcFromIr,
  buildKnowledgeIr,
  sliceKnowledgeIr,
  conceptIdFor,
  buildOkfcRegistry,
  okfcRegistryToJson,
  type ParsedConcept,
  type OkfcRegistryBundle,
} from "@sorane/okf";
import { resolveOkfcBuildConfig } from "./okfc-config.ts";
import { resolveOkfcPackPlans, toOkfcEligible } from "./okfc-units.ts";
import {
  copyFileSync,
  cpSync,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { gzipSync } from "node:zlib";
import { dirname, join, parse, relative, resolve } from "node:path";
import {
  buildAiBadgeHtml,
  parseAiDisclosure,
  resolveAiDisclosureFlags,
} from "./ai-disclosure.ts";
import {
  buildCatalogDcatJsonLd,
  buildCatalogDcatTurtle,
  hasDcatCatalogDatasets,
} from "./catalog-dcat.ts";
import {
  buildCsvwFiles,
  buildFrictionlessDataPackage,
} from "./open-data-package.ts";
import {
  ODRL_POLICY_FILENAME,
  TDMREP_WELL_KNOWN_PATH,
  buildOdrlPolicyJsonLd,
  buildTdmRepJson,
  formatContentSignal,
  llmsUsagePolicySection,
  policyUriForPage,
  policyUriForSite,
  resolveEffectivePagePolicy,
  resolveExplicitPolicyUrl,
  resolveSiteUsagePolicy,
  resolveTdmPolicyUrl,
  resolveTdmReservation,
  usagePolicyFooterHtml,
  type EffectivePagePolicy,
  type PagePolicyEntry,
  type UsagePolicyDirectives,
} from "./usage-policy.ts";
import {
  SORANE_SEND_WELL_KNOWN_PATH,
  WEBFINGER_WELL_KNOWN_PATH,
  loadAndValidateSiteSend,
} from "./sorane-send.ts";
import { buildCatalogJsonLd, buildDatasetPageJsonLd } from "./catalog.ts";
import { resolveCatalogCreativeWorkType } from "./creative-work-type.ts";
import { renderDatasetPageBody } from "./dataset-page.ts";
import {
  buildFaqPageJsonLd,
  parseFaqBody,
  renderFaqPageBody,
} from "./faq-page.ts";
import {
  buildGlossaryPageJsonLd,
  resolveGlossaryTerms,
  renderGlossaryPageBody,
} from "./glossary-page.ts";
import {
  buildGlossaryTermJsonLd,
  renderGlossaryTermIndexBody,
  renderGlossaryTermPageBody,
  resolveGlossaryTermMeta,
  type GlossaryTermIndexEntry,
} from "./glossary-term-page.ts";
import { collectGlossaryReferences } from "./glossary-references.ts";
import { buildGlossaryLinkIndex } from "./markup/glossary-link-index.ts";
import {
  discoverDirectoryIndexes,
  directoryIndexBundlePath,
  directoryIndexOkfMarkdown,
  directoryIndexOutRel,
  humanizeDirectoryLabel,
  renderDirectoryIndexBody,
} from "./directory-index.ts";
import { rubyCharsetExtraFromBody } from "./ruby/ruby-font-extra.ts";
import {
  buildReferencePageJsonLd,
  renderReferencePageBody,
} from "./reference-page.ts";
import { escapeHtml, serializeJsonLdScript, stripDuplicateTitleHeading } from "./render.ts";
import {
  DEFAULT_DIAGRAMS_CONFIG,
  mergeConfig,
  resolvePermalink,
  resolveSecurityConfig,
  resolveWebMcpConfig,
  type SoraneConfig,
} from "./config.ts";
import { webMcpGeneratedList, type WebMcpListSection } from "./webmcp-lists.ts";
import { loadMarkPassages } from "./webmcp-passages.ts";
import { buildWebMcpContent, webMcpUpdated, type WebMcpPack } from "./webmcp-content.ts";
import { buildGoogleAnalyticsTag } from "./google-analytics.ts";
import {
  buildSecurityHeadersFile,
  extractStrictViewerEmbedOrigin,
  isStandaloneOfflineViewerHtmlHead,
  isStrictCspViewerHtmlHead,
  type PathPolicyHeaders,
} from "./security-headers.ts";
import {
  breadcrumbItemsForPage,
  buildBreadcrumbJsonLd,
  findabilityFlags,
  llmsContactSection,
  organizationFromSite,
  resolveSitemapLastmod,
} from "./findability.ts";
import {
  buildCloudflareOpsManifest,
  llmsHostingSection,
} from "./hosting-cloudflare.ts";
import {
  buildCreativeWorkJsonLd,
  extractDescription,
  renderArticleBodyWithMetaForConfig,
  renderBlogIndexBody,
  renderIndexBody,
  buildSearchMount,
  buildSearchHead,
  isSearchView,
  renderFeaturedExcerpt,
  sanitizeListDescription,
  buildWebSiteJsonLd,
  rootPrefixFromRel,
  relLinkFrom,
  type ArticleListEntry,
  type ArticleNav,
} from "./ssg.ts";
import type { FeaturedMode } from "./config.ts";
import {
  groupByTag,
  groupByYear,
  groupByYearMonth,
  paginate,
  renderArchiveListBody,
  renderMonthListForYear,
  renderYearArchiveIndexBody,
  slugifyTag,
} from "./blog-pages.ts";
import { emitPage } from "./emit-page.ts";
import { emitPwaAssets, removePwaAssets } from "./pwa.ts";
import { siteChromeText, siteLabels } from "./site-labels.ts";
import type { OkfConcept } from "@sorane/okf";
import {
  buildAtomFeed,
  buildLlmsTxt,
  buildRobotsTxt,
  buildSitemapXml,
  type FeedEntry,
  type SiteEntry,
} from "./site-meta.ts";
import { llmsLicenseSection, resolveSiteLicense } from "./site-license.ts";
import { isDraftFrontmatter } from "./preview-banner.ts";
import {
  diagramHeadForPage,
  emptyDiagramMeta,
  mergeDiagramMeta,
} from "./diagrams/diagram-meta.ts";
import {
  contentHasMermaidFences,
  emitDiagramAssets,
} from "./diagrams/emit-diagram-assets.ts";
import {
  renderBodySectionForConfig,
  type BodySectionOptions,
} from "./diagrams/render-body-section.ts";
import { isMermaidBuildEnabled } from "./diagrams/compile-mermaid.ts";
import { isNativeFenceCompileEnabled } from "./diagrams/compile-native-fences.ts";
import { isGovXmlEnabled, resolveGovXmlConfig } from "./diagrams/compile-gov-xml.ts";
import {
  buildGovXmlViewerHead,
  buildGovXmlViewerMount,
  buildStrictEmbedViewerMount,
  emitGovXmlViewerAssets,
  isGovXmlViewerView,
  isStrictEmbedViewerMode,
  resolveGovXmlViewerConfig,
} from "./viewer/gov-xml-viewer.ts";
import {
  emitFontBundle,
  emitStrictViewerBundle,
  emitXmlSchemas,
  emitXslCatalog,
  type EmittedStrictViewerResult,
} from "./viewer/strict-viewer.ts";
import {
  buildSendReceiptVerifierHead,
  buildSendReceiptVerifierMount,
  emitSendReceiptVerifierAssets,
  isSendReceiptVerifierView,
} from "./viewer/send-receipt-verifier.ts";
import { resolveThemeAssetDir } from "./theme-assets.ts";
import {
  docsNavFor,
  docsNavLinks,
  docsSidebarHtml,
  renderDocsArticleFromConceptWithMetaForConfig,
  renderDocsIndexBody,
  resolveDocsNav,
} from "./docs.ts";
import {
  docsLandingCtas,
  renderArticleRelatedHtml,
  resolveRelatedLinks,
} from "./article-related.ts";
import type { DiagramRenderMeta } from "./diagrams/diagram-meta.ts";
import { buildAssociatedMediaForArticle } from "./associated-media.ts";
import { loadAssetProvenance } from "./asset-provenance.ts";
import { extractExternalMarkdownImages } from "./markdown-external-images.ts";
import {
  collectMarkdownImageRefs,
  dedupeMarkdownImageRefs,
} from "./markdown-image-refs.ts";
import { processStaticAssets } from "./static-assets.ts";
import {
  isNotFoundSource,
  notFoundBodySource,
  notFoundLabels,
  renderCustomNotFoundBody,
  renderDefaultNotFoundBody,
} from "./not-found.ts";
import {
  buildTranslationMap,
  translationGroupKey,
  hreflangAlternatesForPage,
  langForLocale,
  localeIdFromRelPath,
  ogLocaleAlternatesForPage,
  resolveI18nContext,
  resolvePageLocaleInfo,
  type I18nContext,
} from "./i18n.ts";
import { okfValidateOptions } from "./okf-config.ts";

export interface BuildOptions {
  readonly offlineSearch?: boolean;
  readonly cwd: string;
  readonly config: Partial<SoraneConfig>;
  readonly clean?: boolean;
  /** CI スナップショット用: C2PA 署名をスキップ */
  readonly skipC2pa?: boolean;
  /** `draft: true` のページも出力（`sorane preview` 用） */
  readonly includeDrafts?: boolean;
  /** 全ページにローカルプレビューバナーを付与 */
  readonly preview?: boolean;
}

export interface BuildResult {
  readonly pages: number;
  readonly errors: number;
  readonly durationMs: number;
  readonly pathPolicies?: readonly PathPolicyHeaders[];
}

function walkMarkdown(root: string): string[] {
  const out: string[] = [];
  function visit(dir: string): void {
    for (const name of readdirSync(dir).sort()) {
      const abs = join(dir, name);
      if (statSync(abs).isDirectory()) visit(abs);
      else if (name.endsWith(".md")) out.push(abs);
    }
  }
  visit(root);
  return out;
}

function slugFromRel(relPath: string): string {
  const base = relPath.replace(/\\/g, "/").split("/").pop() ?? relPath;
  return base.replace(/\.md$/i, "");
}

function isIndexPage(p: ParsedConcept): boolean {
  return p.concept.type === "index" || slugFromRel(p.relPath) === "index";
}

function outHtmlRelForParsed(
  p: ParsedConcept,
  config: SoraneConfig,
  i18n: I18nContext,
): string {
  return resolvePageLocaleInfo(p, config, i18n).outRel;
}

function isSystemPage(concept: ParsedConcept["concept"]): boolean {
  return concept.frontmatter.isSystem === true;
}

function isBlogArticle(concept: ParsedConcept["concept"], relPath: string): boolean {
  return (
    resolveEffectiveType(concept.type, concept.profile) === "article" &&
    !isSystemPage(concept) &&
    !isNotFoundSource(relPath) &&
    !isSearchView(concept.frontmatter) &&
    !isRedirectPage(concept.frontmatter) &&
    concept.frontmatter.excludeFromList !== true
  );
}

function includePageInBuild(
  concept: ParsedConcept["concept"],
  includeDrafts: boolean,
): boolean {
  if (!includeDrafts && isDraftFrontmatter(concept.frontmatter)) return false;
  return true;
}

function frontmatterString(
  frontmatter: Record<string, unknown>,
  key: string,
): string | undefined {
  const v = frontmatter[key];
  return typeof v === "string" && v.length > 0 ? v : undefined;
}

/** index.md 本文がタイトルと同じ見出しだけなら intro を出さない。 */
async function introHtmlFromBodyWithMeta(
  body: string,
  title: string,
  sectionOpts: BodySectionOptions,
): Promise<{ readonly introHtml?: string; readonly diagrams: DiagramRenderMeta }> {
  const trimmed = body.trim();
  if (!trimmed) return { diagrams: emptyDiagramMeta() };
  const onlyH1 = /^#\s+(.+?)\s*$/s.exec(trimmed);
  if (onlyH1 && onlyH1[1]!.trim() === title.trim()) {
    return { diagrams: emptyDiagramMeta() };
  }
  const section = await renderBodySectionForConfig(body, sectionOpts);
  return { introHtml: section.html, diagrams: section.diagrams };
}

function syntheticConcept(title: string, description?: string): OkfConcept {
  return {
    type: "index",
    title,
    body: "",
    frontmatter: {},
    warnings: [],
    description,
  };
}

const DEFAULT_LOCALE_ID = "default";

function localeBlogPathPrefix(localeId: string, i18n: I18nContext): string {
  if (localeId === DEFAULT_LOCALE_ID) return "";
  return `${i18n.locales[localeId]!.path_prefix}/`;
}

function articleSummariesForLocale(
  parsed: readonly ParsedConcept[],
  config: SoraneConfig,
  i18n: I18nContext,
  localeId: string,
): ArticleListEntry[] {
  return parsed
    .filter(
      (p) =>
        isBlogArticle(p.concept, p.relPath) &&
        localeIdFromRelPath(p.relPath, i18n) === localeId,
    )
    .map((p) => {
      const outRel = resolvePageLocaleInfo(p, config, i18n).outRel;
      const rawDesc =
        p.concept.description ?? extractDescription(p.concept.body) ?? undefined;
      const aiDisclosure = parseAiDisclosure(p.concept.frontmatter) ?? undefined;
      return {
        title: p.concept.title,
        href: outRel,
        timestamp: p.concept.timestamp,
        updated: frontmatterString(p.concept.frontmatter, "updated"),
        author: frontmatterString(p.concept.frontmatter, "author"),
        description: rawDesc ? sanitizeListDescription(rawDesc) : undefined,
        tags: p.concept.tags,
        aiDisclosure,
      };
    })
    .sort((a, b) => (b.timestamp ?? "").localeCompare(a.timestamp ?? ""));
}

function articleNavFor(
  href: string,
  summaries: readonly ArticleListEntry[],
): ArticleNav | undefined {
  const i = summaries.findIndex((s) => s.href === href);
  if (i < 0) return undefined;
  const prev =
    i > 0
      ? { href: summaries[i - 1]!.href, title: summaries[i - 1]!.title }
      : undefined;
  const next =
    i < summaries.length - 1
      ? { href: summaries[i + 1]!.href, title: summaries[i + 1]!.title }
      : undefined;
  if (!prev && !next) return undefined;
  return { prev, next };
}

/** @internal Exported for unit tests (OKF bundle tar header limits). */
export function tarBytes(entries: Array<{ path: string; content: string }>): Buffer {
  const blocks: Buffer[] = [];
  for (const entry of entries) {
    if (
      /[\x00-\x1f\x7f]/.test(entry.path) ||
      entry.path.startsWith("/") ||
      entry.path.includes("\\") ||
      entry.path.split("/").includes("..")
    ) {
      throw new Error(`unsafe bundle tar entry path: ${entry.path}`);
    }
    if (Buffer.byteLength(entry.path, "utf8") > 100) {
      throw new Error(`bundle path exceeds tar name limit (100): ${entry.path}`);
    }
    const content = Buffer.from(entry.content, "utf8");
    const header = Buffer.alloc(512, 0);
    header.write(entry.path, 0, "utf8");
    header.write("0000644\0", 100, "ascii");
    header.write("0000000\0", 108, "ascii");
    header.write("0000000\0", 116, "ascii");
    header.write(content.length.toString(8).padStart(11, "0") + "\0", 124, "ascii");
    header.write("0".padStart(11, "0") + "\0", 136, "ascii");
    header.write("        ", 148, "ascii");
    header.write("ustar\0", 257, "ascii");
    let checksum = 0;
    for (let i = 0; i < 512; i++) checksum += header[i]!;
    header.write(checksum.toString(8).padStart(6, "0") + "\0 ", 148, "ascii");
    blocks.push(header, content);
    const pad = (512 - (content.length % 512)) % 512;
    if (pad > 0) blocks.push(Buffer.alloc(pad, 0));
  }
  blocks.push(Buffer.alloc(1024, 0));
  return Buffer.concat(blocks);
}

/** サイト cwd または親ディレクトリからテーマ CSS を探す（monorepo の website/ 等）。 */
function resolveThemeAssetFile(cwd: string, filename: string): string | null {
  const rel = join("templates", "default", "assets", filename);
  let dir = resolve(cwd);
  for (let depth = 0; depth < 6; depth++) {
    const candidate = join(dir, rel);
    if (existsSync(candidate)) return candidate;
    const parent = dirname(dir);
    if (parent === dir) break;
    dir = parent;
  }
  return null;
}

export function resolveThemeCss(cwd: string): string | null {
  return resolveThemeAssetFile(cwd, "main.css");
}

const DEFAULT_CSS = `/* sorane default */
:root { color-scheme: light; --text: #1a1a1a; --muted: #555; --link: #0b57d0; }
body { font-family: system-ui, sans-serif; line-height: 1.7; max-width: 42rem; margin: 2rem auto; padding: 0 1rem; color: var(--text); }
a { color: var(--link); }
h1 { line-height: 1.25; }
.article-meta { color: var(--muted); font-size: 0.9rem; }
.article-list { padding-left: 1.25rem; }
article pre { overflow-x: auto; }
`;

export async function runBuild(opts: BuildOptions): Promise<BuildResult> {
  const startedAt = performance.now();
  const { cwd } = opts;
  const config = mergeConfig(opts.config);
  const siteSend = loadAndValidateSiteSend(cwd, config);
  const contact = resolveContact(config, siteSend);
  let contactRendered = false;
  const includeDrafts = opts.includeDrafts === true;
  const previewMode = opts.preview === true;
  const buildOutputs = resolveBuildOutputs(config.build.outputs);
  const designSystemCss = readDesignSystemCss(cwd, config.design_system);
  const designSystemStylesheet = designSystemCss
    ? `assets/design-system-${createHash("sha256").update(designSystemCss).digest("hex").slice(0, 12)}.css`
    : undefined;
  const pwa = previewMode || includeDrafts ? undefined : config.build.pwa;
  const webmcp = previewMode || includeDrafts ? false : config.search.webmcp;
  const aiAnswer = previewMode || includeDrafts ? false : config.search.ai_answer;
  const webmcpFeatures = resolveWebMcpConfig(webmcp);
  const webmcpEnabled = webmcpFeatures.enabled;
  const generatedLists: { outRel: string; title: string; lang: string; toolSections: WebMcpListSection[] }[] = [];
  function recordGeneratedList(outRel: string, title: string, lang: string, html: string) {
    if (webmcpFeatures.read_page) {
      generatedLists.push({ outRel, title, lang, toolSections: [webMcpGeneratedList(html, title)] });
    }
  }
  const searchHeadOptions = {
    offlineServiceWorker: !pwa && opts.offlineSearch !== false && !previewMode && !includeDrafts,
    webmcp,
    lang: config.site.lang,
  };
  const analytics = previewMode || includeDrafts
    ? undefined
    : buildGoogleAnalyticsTag(config.site.google_analytics_id);
  const faqData: FaqDataEntry[] | undefined = buildOutputs.faq_data && !previewMode && !includeDrafts ? [] : undefined;
  const okfOpts = okfValidateOptions(config);
  const contentDir = resolve(cwd, config.build.content_dir);
  const outDir = resolve(cwd, config.build.out_dir);

  if (!existsSync(contentDir)) {
    throw new Error(`content directory not found: ${contentDir}`);
  }

  if (opts.clean && existsSync(outDir)) {
    const cwdAbs = resolve(cwd);
    if (outDir === parse(outDir).root || outDir === cwdAbs || isPathInside(outDir, cwdAbs, { allowEqual: true })) {
      throw new Error(`refusing to clean unsafe out_dir: ${outDir}`);
    }
    rmSync(outDir, { recursive: true, force: true });
  }
  if (buildOutputs.okf_bundle || buildOutputs.okfc) {
    mkdirSync(join(outDir, "okf"), { recursive: true });
  }
  mkdirSync(join(outDir, "assets"), { recursive: true });
  if (!pwa) removePwaAssets(outDir);

  const mdFiles = walkMarkdown(contentDir);
  const validated: ParsedConcept[] = [];
  const reservedFiles: Array<{ rel: string; source: string }> = [];
  let errors = 0;

  for (const abs of mdFiles) {
    const rel = relative(contentDir, abs);
    const source = readFileSync(abs, "utf8");
    if (isOkfNonConceptReservedFile(rel, source)) {
      const { frontmatter } = extract(source);
      if (!includeDrafts && frontmatter && isDraftFrontmatter(parseYaml(frontmatter) as Record<string, unknown> ?? {}))
        continue;
      reservedFiles.push({ rel: rel.replace(/\\/g, "/"), source });
      continue;
    }
    const p = parseConcept(abs, rel, source, okfOpts);
    validated.push(p);
    if (!p.validation.ok) {
      errors += p.validation.issues.length;
      for (const issue of p.validation.issues) {
        process.stderr.write(`[sorane] ${rel}: ${issue.message}\n`);
      }
    }
    for (const w of p.validation.warnings) {
      process.stderr.write(`[sorane] ${rel}: warning: ${w}\n`);
    }
  }

  if (errors > 0) {
    throw new Error(`build aborted: ${errors} validation error(s)`);
  }

  const parsed = validated.filter(({ concept }) => includePageInBuild(concept, includeDrafts));
  const baseUrl = config.site.base_url.replace(/\/$/, "");
  const i18n = resolveI18nContext(config.site);
  const conflicts = authoredRouteConflicts(parsed, config, i18n, includeDrafts);
  if (conflicts.length) throw new Error(conflicts.join("\n"));
  const translationMap = buildTranslationMap(parsed, config, i18n);
  const siteOrganization = organizationFromSite(config.site);
  const siteLicense = resolveSiteLicense(config.site);
  const siteLicenseUrl = siteLicense?.url;
  const siteUsagePolicy = resolveSiteUsagePolicy(config.site);
  const dcatCatalogEnabled = config.site.open_data?.dcat_catalog === true;
  const dcatTurtleEnabled =
    dcatCatalogEnabled && config.site.open_data?.dcat_turtle !== false;
  const hasDcatDatasets =
    dcatCatalogEnabled &&
    buildOutputs.catalog &&
    parsed.some(
      (p) =>
        isBuildableContentType(p.concept.type, p.concept.profile) &&
        !isSystemPage(p.concept) &&
        !isNotFoundSource(p.relPath) &&
        includePageInBuild(p.concept, includeDrafts) &&
        p.concept.type === "dataset",
    );
  const dcatCatalogLinks = hasDcatDatasets
    ? { jsonld: true, turtle: dcatTurtleEnabled }
    : undefined;
  const siteOdrlHref =
    siteUsagePolicy.enabled && siteUsagePolicy.emitOdrl
      ? ODRL_POLICY_FILENAME
      : resolveExplicitPolicyUrl(baseUrl, siteUsagePolicy.policyUrl);
  const staticDirName = config.build.static_dir ?? "static";
  const staticSrc = resolve(cwd, staticDirName);
  const staticDirForMeta = existsSync(staticSrc) ? staticSrc : undefined;
  const autoDistributionMeta = config.site.open_data?.auto_distribution_meta !== false;
  const datapackageEnabled = config.site.open_data?.datapackage === true;
  const csvwEnabled = config.site.open_data?.csvw === true;
  const sitePolicyUri = siteUsagePolicy.enabled
    ? policyUriForSite(baseUrl, siteUsagePolicy)
    : undefined;
  const siteTdmReservation = siteUsagePolicy.enabled
    ? resolveTdmReservation(siteUsagePolicy.site)
    : undefined;
  const siteTdmPolicy = siteUsagePolicy.enabled
    ? resolveTdmPolicyUrl(baseUrl, siteUsagePolicy, {
        directives: siteUsagePolicy.site,
        overridden: false,
        warnings: [],
      })
    : undefined;
  const siteContentSignal = siteUsagePolicy.enabled
    ? formatContentSignal(siteUsagePolicy.site)
    : undefined;
  const defaultUsagePolicyMeta = siteUsagePolicy.enabled
    ? {
        tdmReservation: siteTdmReservation,
        tdmPolicy: siteTdmPolicy,
        odrlHref: siteOdrlHref,
      }
    : undefined;
  const defaultUsagePolicyFooterHtml =
    siteUsagePolicy.enabled && siteUsagePolicy.showBadge
      ? usagePolicyFooterHtml({
          directives: siteUsagePolicy.site,
          lang: config.site.lang,
          odrlHref: siteOdrlHref,
          rootPrefix: "./",
        })
      : undefined;
  const diagramConfig = config.build.diagrams ?? DEFAULT_DIAGRAMS_CONFIG;
  const govXmlEnabled = isGovXmlEnabled(diagramConfig);
  const markStylesheet =
    isNativeFenceCompileEnabled(diagramConfig) || govXmlEnabled
      ? "assets/sorane-mark.css"
      : undefined;
  const pageEmitBase = {
    previewMode,
    markStylesheet,
    designSystemStylesheet,
    pwa,
    analytics,
    dcatCatalogLinks,
    usagePolicyMeta: defaultUsagePolicyMeta,
    usagePolicyFooterHtml: defaultUsagePolicyFooterHtml,
  };
  const siteFindability = findabilityFlags(config.site);
  const mermaidOutDir = join(outDir, "assets", "diagrams", "mermaid");
  if (isMermaidBuildEnabled(diagramConfig)) {
    assertBinaryAllowed(
      config,
      "build.diagrams.mermaid.mmdc",
      diagramConfig.mermaid?.mmdc,
      ["mmdc"],
    );
    mkdirSync(mermaidOutDir, { recursive: true });
  }
  if (govXmlEnabled) {
    assertBinaryAllowed(
      config,
      "build.diagrams.gov_xml.binary",
      resolveGovXmlConfig(diagramConfig).binary,
      ["sorane-xml", "sorane-gov-xml"],
    );
  }
  const contentPages = parsed.filter(({ concept, relPath }) =>
    isBuildableContentType(concept.type, concept.profile) &&
    !isSystemPage(concept) && !isNotFoundSource(relPath) &&
    !isRedirectPage(concept.frontmatter));
  const govXmlViewerConfig = resolveGovXmlViewerConfig(config.build);
  const hasGovXmlViewerPages = contentPages.some(
    (p) =>
      resolveEffectiveType(p.concept.type, p.concept.profile) === "article" &&
      isGovXmlViewerView(p.concept.frontmatter),
  );
  const govXmlViewerEmitted =
    hasGovXmlViewerPages || govXmlViewerConfig.enabled
      ? emitGovXmlViewerAssets({ cwd, outDir, config: govXmlViewerConfig })
      : undefined;
  const rawGovXmlViewerCfg =
    typeof config.build.viewer?.gov_xml === "object" && config.build.viewer.gov_xml !== null
      ? config.build.viewer.gov_xml
      : undefined;
  const emittedXslCatalog = rawGovXmlViewerCfg?.xsl_catalog
    ? emitXslCatalog({ projectDir: cwd, outDir, config: rawGovXmlViewerCfg.xsl_catalog })
    : undefined;
  const emittedFontBundle = rawGovXmlViewerCfg?.font_bundle
    ? emitFontBundle({ projectDir: cwd, outDir, config: rawGovXmlViewerCfg.font_bundle })
    : undefined;
  const emittedXmlSchemas = rawGovXmlViewerCfg?.emit_schemas
    ? emitXmlSchemas({
        outDir,
        outSubdir:
          typeof rawGovXmlViewerCfg.emit_schemas === "object"
            ? rawGovXmlViewerCfg.emit_schemas.out_dir
            : undefined,
      })
    : undefined;
  const strictViewerCfg =
    typeof rawGovXmlViewerCfg?.strict_viewer === "object" && rawGovXmlViewerCfg.strict_viewer !== null
      ? rawGovXmlViewerCfg.strict_viewer
      : undefined;
  const emittedStrictViewer: EmittedStrictViewerResult | undefined =
    strictViewerCfg && strictViewerCfg.enabled !== false && strictViewerCfg.source_dir
      ? emitStrictViewerBundle({
          projectDir: cwd,
          outDir,
          config: strictViewerCfg,
          autoFontBundlePath: emittedFontBundle?.manifestWebPath,
          autoXslCatalogPath: emittedXslCatalog?.manifestWebPath,
        })
      : undefined;
  const sendReceiptVerifierPage = contentPages.find(
    (p) =>
      resolveEffectiveType(p.concept.type, p.concept.profile) === "article" &&
      isSendReceiptVerifierView(p.concept.frontmatter),
  );
  const sendReceiptVerifierRel = sendReceiptVerifierPage
    ? outHtmlRelForParsed(sendReceiptVerifierPage, config, i18n)
    : undefined;
  if (sendReceiptVerifierPage) {
    emitSendReceiptVerifierAssets(outDir);
  }
  const viewerPagePaths: string[] = [];
  let hasSameOriginStrictEmbed = false;
  const glossaryLinkIndex = buildGlossaryLinkIndex(contentPages, config, i18n);
  const glossary = collectGlossaryReferences(contentPages.map((source) => ({
    source, outRel: outHtmlRelForParsed(source, config, i18n), slug: slugFromRel(source.relPath),
  })), glossaryLinkIndex);
  // Term hrefs in the global index are relative to the site root.
  const indexesByPrefix = new Map([["./", glossaryLinkIndex]]);
  function glossaryIndexFor(rootPrefix: string) {
    let index = indexesByPrefix.get(rootPrefix);
    if (!index) {
      index = new Map([...glossaryLinkIndex].map(([id, term]) =>
        [id, { ...term, href: rootPrefix + term.href }]));
      indexesByPrefix.set(rootPrefix, index);
    }
    return index;
  }
  const security = resolveSecurityConfig(config);
  const sanitizeOpts = { strictHtml: security.strict_html || !security.allow_embeds };
  const bodySectionOpts = (rootPrefix: string): BodySectionOptions => ({
    cwd,
    diagrams: diagramConfig,
    glossaryIndex: glossaryIndexFor(rootPrefix),
    sanitize: sanitizeOpts,
    rootPrefix,
    mermaidOutDir,
    onDiagramWarning: (message) => process.stderr.write(`[sorane] ${message}\n`),
  });

  const hasAnyDisclosure = parsed.some(
    (p) => parseAiDisclosure(p.concept.frontmatter) !== null,
  );
  const siteAiFlags = resolveAiDisclosureFlags(
    config.build.ai_disclosure,
    hasAnyDisclosure,
  );

  const blogOpts = {
    page_size: config.build.blog?.page_size ?? 50,
    index_archive_limit: config.build.blog?.index_archive_limit ?? 15,
    featured_mode: (config.build.blog?.featured_mode ?? "excerpt") as FeaturedMode,
    excerpt_length: config.build.blog?.excerpt_length ?? 400,
    show_list_descriptions: config.build.blog?.show_list_descriptions ?? false,
    archives: config.build.blog?.archives ?? true,
    tags: config.build.blog?.tags ?? true,
  };

  const articleSummaries: ArticleListEntry[] = parsed
    .filter(
      (p) =>
        isBlogArticle(p.concept, p.relPath) &&
        localeIdFromRelPath(p.relPath, i18n) === "default",
    )
    .map((p) => {
      const outRel = resolvePageLocaleInfo(p, config, i18n).outRel;
      const rawDesc =
        p.concept.description ?? extractDescription(p.concept.body) ?? undefined;
      const aiDisclosure = parseAiDisclosure(p.concept.frontmatter) ?? undefined;
      return {
        title: p.concept.title,
        href: outRel,
        timestamp: p.concept.timestamp,
        updated: frontmatterString(p.concept.frontmatter, "updated"),
        author: frontmatterString(p.concept.frontmatter, "author"),
        description: rawDesc ? sanitizeListDescription(rawDesc) : undefined,
        tags: p.concept.tags,
        aiDisclosure,
      };
    })
    .sort((a, b) => (b.timestamp ?? "").localeCompare(a.timestamp ?? ""));

  const parsedByHref = new Map<string, ParsedConcept>();
  for (const p of parsed) {
    if (!isBlogArticle(p.concept, p.relPath)) continue;
    if (localeIdFromRelPath(p.relPath, i18n) !== "default") continue;
    parsedByHref.set(resolvePageLocaleInfo(p, config, i18n).outRel, p);
  }

  const indexParsed = parsed.find(
    (p) => isIndexPage(p) && localeIdFromRelPath(p.relPath, i18n) === "default",
  );

  const titleByHref = new Map<string, string>();
  for (const p of parsed) {
    titleByHref.set(resolvePageLocaleInfo(p, config, i18n).outRel, p.concept.title);
  }
  const docsNav = resolveDocsNav(config.docs?.nav, titleByHref);
  const docsMode = docsNav.length > 0;
  const docsIndexLayout = config.docs?.index_layout ?? "hub";
  const docsHrefSet = new Set(docsNavLinks(docsNav).map((item) => item.href));

  const relatedHtmlForPage = (
    concept: OkfConcept,
    outRel: string,
    pageLang: string,
    includeSectionPeers: boolean,
  ): string => {
    let links = resolveRelatedLinks({
      frontmatter: concept.frontmatter,
      currentHref: outRel,
      titleByHref,
      docsNav: includeSectionPeers ? docsNav : undefined,
      includeSectionPeers,
    });
    if (!includeSectionPeers && docsMode && links.length === 0) {
      links = docsNavLinks(docsNav).slice(0, 3);
    }
    return renderArticleRelatedHtml(links, outRel, pageLang);
  };

  type FontProcessorType = {
    fontCssForPage: (opts: {
      body: string;
      title: string;
      extraText: string;
      frontmatter: Record<string, unknown>;
      rootPrefix: string;
    }) => Promise<string | undefined>;
  };
  let fontProcessor: FontProcessorType | null = null;
  if (config.fonts.enabled) {
    try {
      const { createFontProcessor } = await import("@sorane/font");
      fontProcessor = await createFontProcessor(cwd, config.fonts, outDir);
    } catch (err) {
      const { isOptionalModuleMissing, warnOptionalPackageMissing } = await import(
        "./optional-dep.ts"
      );
      if (isOptionalModuleMissing(err)) {
        warnOptionalPackageMissing(
          { packageName: "@sorane/font", feature: "font embedding (fonts.enabled)" },
          cwd,
        );
        process.stderr.write("[sorane] skipping font embedding\n");
      } else {
        throw err;
      }
    }
  }

  const sourceToUrl = new Map<string, string>();
  let searchPageRel: string | undefined;
  for (const p of parsed) {
    const rel = p.relPath.replace(/\\/g, "/");
    const outRel = resolvePageLocaleInfo(p, config, i18n).outRel;
    if (!isSystemPage(p.concept) && !isNotFoundSource(rel)) {
      sourceToUrl.set(rel, outRel);
    }
    if (isSearchView(p.concept.frontmatter) && p.concept.type === "article") {
      searchPageRel = outRel;
    }
  }

  const indexDbPath = resolve(cwd, config.search.index);
  const headerSearchOptedIn = existsSync(indexDbPath);
  let searchPackageAvailable = false;
  if (headerSearchOptedIn || webmcpEnabled) {
    try {
      await import("@sorane/search");
      searchPackageAvailable = true;
    } catch (err) {
      const { isOptionalModuleMissing, warnOptionalPackageMissing } = await import(
        "./optional-dep.ts"
      );
      if (!isOptionalModuleMissing(err)) throw err;
      warnOptionalPackageMissing(
        { packageName: "@sorane/search", feature: "header search" },
        cwd,
      );
    }
  }
  const headerSearchEnabled = headerSearchOptedIn && searchPackageAvailable;
  const searchNavPath = headerSearchEnabled ? undefined : searchPageRel;
  const showArchiveInHeader =
    Boolean(indexParsed) && blogOpts.archives && !headerSearchEnabled;

  function headerSearchFor(
    rootPrefix: string,
    page: { readonly docsLayout?: boolean; readonly isSearch?: boolean },
  ): { readonly headerSearchHtml?: string; readonly extraHead?: string[] } {
    if (page.isSearch || (!headerSearchEnabled && !(webmcpEnabled && searchPackageAvailable))) return {};
    return {
      headerSearchHtml: headerSearchEnabled ? buildSearchMount(rootPrefix, {
        offlineServiceWorker: searchHeadOptions.offlineServiceWorker || Boolean(pwa),
        variant: "header",
        lang: config.site.lang,
        webmcp,
      }) : undefined,
      extraHead: buildSearchHead(rootPrefix, searchHeadOptions),
    };
  }

  const siteEntries: SiteEntry[] = [];
  const catalogInputs: Array<{
    slug: string;
    url: string;
    concept: ParsedConcept["concept"];
    localeId: string;
    groupKey: string;
    lang: string;
  }> = [];
  const pagePolicyEntries: PagePolicyEntry[] = [];
  const pagePolicyByUrl = new Map<string, { slug: string; effective: EffectivePagePolicy }>();
  const usagePolicyBySource = new Map<string, UsagePolicyDirectives>();
  let builtPages = 0;

  async function fontCssFor(
    concept: ParsedConcept["concept"],
    rootPrefix: string,
    pageLang: string,
    renderedHtml?: string,
  ): Promise<string | undefined> {
    if (!fontProcessor) return undefined;
    const chrome = siteChromeText(
      pageLang,
      config.site.title,
      Boolean(searchNavPath),
    );
    const extraText =
      (renderedHtml ? plainTextFromHtml(renderedHtml) : "") +
      plainTextFromHtml(renderSiteFooterInfo(config.site, rootPrefix, pageLang)) +
      chrome +
      rubyCharsetExtraFromBody(concept.body);
    return fontProcessor.fontCssForPage({
      body: concept.body,
      title: concept.title,
      extraText,
      frontmatter: {
        ...concept.frontmatter,
        type: concept.type,
        noFontEmbedding: concept.frontmatter.noFontEmbedding,
      },
      rootPrefix,
    });
  }

  const assetProvenance = loadAssetProvenance(
    contentDir,
    config.build.image_metadata?.manifest,
  );

  const topics = config.build.topics === undefined ? undefined : new TopicIndex(config.build.topics);
  const glossaryTermEntries: GlossaryTermIndexEntry[] = [];

  // --- Phase A: content pages（article, dataset, reference, glossary, glossary-term, faq）---
  for (const source of contentPages) {
    const body = glossary.htmlBodies.get(source);
    const p = body === undefined ? source : { ...source, concept: { ...source.concept, body } };
    const effectiveType = resolveEffectiveType(p.concept.type, p.concept.profile);
    const pageLocale = resolvePageLocaleInfo(p, config, i18n);
    const { outRel, lang: pageLang } = pageLocale;
    const groupKey = translationGroupKey(p, i18n);
    const pageHreflang = hreflangAlternatesForPage(
      groupKey,
      pageLocale.localeId,
      translationMap,
      baseUrl,
      i18n,
    );
    const pageOgLocaleAlternates = ogLocaleAlternatesForPage(
      groupKey,
      pageLang,
      translationMap,
      i18n,
    );
    const slug = slugFromRel(pageLocale.logicalRelPath);
    const depth = outRel.replace(/\\/g, "/").split("/").length - 1;
    const rootPrefix = depth > 0 ? "../".repeat(depth) : "./";
    const isSearch =
      effectiveType === "article" && isSearchView(p.concept.frontmatter);
    const isGovXmlViewer =
      effectiveType === "article" && isGovXmlViewerView(p.concept.frontmatter);
    const isSendReceiptVerifier =
      effectiveType === "article" && isSendReceiptVerifierView(p.concept.frontmatter);
    const isDocsPage = docsMode && docsHrefSet.has(outRel);
    const nav = isSearch
      ? undefined
      : isDocsPage
        ? docsNavFor(outRel, docsNav)
        : articleNavFor(outRel, articleSummaries);
    const aiDisclosure = parseAiDisclosure(p.concept.frontmatter);
    const pageAiFlags = resolveAiDisclosureFlags(
      config.build.ai_disclosure,
      aiDisclosure !== null,
    );
    const badgeHtml =
      pageAiFlags.badges && aiDisclosure
        ? buildAiBadgeHtml(aiDisclosure, {
            lang: pageLang,
            rootPrefix,
            policyUrl: pageAiFlags.policyUrl,
          })
        : "";
    let pageDiagrams = emptyDiagramMeta();
    let bodyHtml: string;
    let faqJsonLdItems: ReturnType<typeof parseFaqBody> | undefined;
    let faqAnswerHtmls: string[] | undefined;
    let glossaryResolved: ReturnType<typeof resolveGlossaryTerms> | undefined;
    let glossaryDefinitionHtmls: string[] | undefined;
    let termDefinitionHtml: string | undefined;
    let glossaryTermMeta: ReturnType<typeof resolveGlossaryTermMeta> | undefined;
    const canonicalUrl = baseUrl.length > 0 ? `${baseUrl}/${outRel}` : undefined;
    if (topics && !isSearch && effectiveType !== "reference" && effectiveType !== "faq") {
      topics.collect(p.concept, effectiveType, outRel);
    }
    if (effectiveType === "dataset") {
      const section = await renderBodySectionForConfig(
        p.concept.body,
        bodySectionOpts(rootPrefix),
      );
      pageDiagrams = section.diagrams;
      bodyHtml = renderDatasetPageBody(p.concept, section.html, {
        pageUrl: canonicalUrl ?? outRel,
        baseUrl,
      });
    } else if (effectiveType === "faq") {
      const parsedFaq = parseFaqBody(p.concept.body);
      topics?.collect(p.concept, effectiveType, outRel, parsedFaq.items.map(i => ({
        anchorId: i.anchorId, label: i.question,
      })));
      faqJsonLdItems = parsedFaq;
      const answerSections = await Promise.all(
        parsedFaq.items.map((item) =>
          item.answerMarkdown.length > 0
            ? renderBodySectionForConfig(item.answerMarkdown, bodySectionOpts(rootPrefix))
            : Promise.resolve({ html: "", diagrams: emptyDiagramMeta() }),
        ),
      );
      for (const s of answerSections) {
        pageDiagrams = mergeDiagramMeta(pageDiagrams, s.diagrams);
      }
      faqAnswerHtmls = answerSections.map((s) => s.html);
      const introSection =
        parsedFaq.preambleMarkdown.length > 0
          ? await renderBodySectionForConfig(
              parsedFaq.preambleMarkdown,
              bodySectionOpts(rootPrefix),
            )
          : undefined;
      if (introSection) {
        pageDiagrams = mergeDiagramMeta(pageDiagrams, introSection.diagrams);
      }
      bodyHtml = renderFaqPageBody(
        p.concept,
        parsedFaq.items,
        faqAnswerHtmls,
        introSection?.html,
        anchor => topics?.links(anchor ? outRel + "#" + anchor : outRel) ?? "",
      );
    } else if (effectiveType === "glossary") {
      const resolved = resolveGlossaryTerms(p.concept.body, p.concept.frontmatter);
      glossaryResolved = resolved;
      const definitionSections = await Promise.all(
        resolved.items.map((term) =>
          term.definitionMarkdown.length > 0
            ? renderBodySectionForConfig(
                term.definitionMarkdown,
                bodySectionOpts(rootPrefix),
              )
            : Promise.resolve({ html: "", diagrams: emptyDiagramMeta() }),
        ),
      );
      for (const s of definitionSections) {
        pageDiagrams = mergeDiagramMeta(pageDiagrams, s.diagrams);
      }
      glossaryDefinitionHtmls = definitionSections.map((s) => s.html);
      const introSection =
        resolved.source === "body" && resolved.preambleMarkdown.length > 0
          ? await renderBodySectionForConfig(
              resolved.preambleMarkdown,
              bodySectionOpts(rootPrefix),
            )
          : undefined;
      if (introSection) {
        pageDiagrams = mergeDiagramMeta(pageDiagrams, introSection.diagrams);
      }
      bodyHtml = renderGlossaryPageBody(
        p.concept,
        resolved.items,
        glossaryDefinitionHtmls,
        introSection?.html,
      );
    } else if (effectiveType === "glossary-term") {
      glossaryTermMeta = resolveGlossaryTermMeta(p.concept.frontmatter);
      const section = await renderBodySectionForConfig(
        stripDuplicateTitleHeading(p.concept.body, p.concept.title),
        bodySectionOpts(rootPrefix),
      );
      pageDiagrams = section.diagrams;
      termDefinitionHtml = section.html;
      bodyHtml = renderGlossaryTermPageBody(p.concept, section.html, glossaryTermMeta, {
        rootPrefix, lang: pageLang, badgeHtml,
        topicLinksHtml: topics?.links(outRel),
        references: [...(glossary.references.get(outRel)?.values() ?? [])],
      });
      const rawDesc =
        p.concept.description ?? extractDescription(p.concept.body) ?? undefined;
      glossaryTermEntries.push({
        title: p.concept.title,
        href: outRel,
        termId: glossaryTermMeta.termId,
        parentHref: glossaryTermMeta.inDefinedTermSet,
        description: rawDesc ? sanitizeListDescription(rawDesc) : undefined,
      });
    } else if (effectiveType === "reference") {
      const markdown = stripDuplicateTitleHeading(p.concept.body, p.concept.title);
      const sections = topics && p.concept.frontmatter.section_tags !== undefined
        ? splitMarkdownOnH2(markdown).sections : [];
      topics?.collect(p.concept, effectiveType, outRel, sections);
      const parts = [topics?.links(outRel) ?? ""];
      const renderPart = async (source: string) => {
        if (!source.trim()) return;
        const block = await renderBodySectionForConfig(source, bodySectionOpts(rootPrefix));
        pageDiagrams = mergeDiagramMeta(pageDiagrams, block.diagrams);
        parts.push(block.html);
      };
      if (sections.length && topics) {
        // Keep the original Markdown (including tables and link destinations).
        const lines = markdown.split("\n");
        await renderPart(lines.slice(0, sections[0]!.line - 1).join("\n"));
        for (const [i, section] of sections.entries()) {
          const { anchorId, line, label } = section;
          const end = (sections[i + 1]?.line ?? lines.length + 1) - 1;
          if (!anchorId) {
            await renderPart(lines.slice(line - 1, end).join("\n"));
            continue;
          }
          parts.push(`<section class="reference-entry" id="${escapeHtml(anchorId)}"><h2>${escapeHtml(label)}</h2>`);
          await renderPart(lines.slice(line, end).join("\n"));
          parts.push(topics.links(outRel + "#" + anchorId), "</section>");
        }
      } else {
        await renderPart(markdown);
      }
      bodyHtml = renderReferencePageBody(p.concept, parts.join(""));
    } else if (isSearch) {
      const searchIntro = p.concept.body.trim()
        ? await renderBodySectionForConfig(p.concept.body, bodySectionOpts(rootPrefix))
        : undefined;
      pageDiagrams = searchIntro?.diagrams ?? emptyDiagramMeta();
      bodyHtml =
        buildSearchMount(rootPrefix, {
          offlineServiceWorker: searchHeadOptions.offlineServiceWorker || Boolean(pwa),
          lang: pageLang,
          webmcp,
          aiAnswer,
          okfcHref: buildOutputs.okfc ? "okf/site.okfc" : undefined,
        }) +
        (searchIntro
          ? `<div class="search-intro">${searchIntro.html}</div>`
          : "");
    } else if (isGovXmlViewer) {
      const introSection = p.concept.body.trim()
        ? await renderBodySectionForConfig(
            stripDuplicateTitleHeading(p.concept.body, p.concept.title),
            bodySectionOpts(rootPrefix),
          )
        : undefined;
      pageDiagrams = introSection?.diagrams ?? emptyDiagramMeta();
      const rawPageDocsUrl = p.concept.frontmatter.viewer_docs_url;
      const pageDocsUrl =
        rawPageDocsUrl === false
          ? false
          : typeof rawPageDocsUrl === "string"
            ? rawPageDocsUrl
            : govXmlViewerConfig.docs_url;
      let standaloneViewerUrl: string | undefined;
      if (staticDirForMeta) {
        const candidate = join(staticDirForMeta, "viewer.html");
        try {
          if (
            existsSync(candidate) &&
            statSync(candidate).isFile() &&
            isStandaloneOfflineViewerHtmlHead(readFileSync(candidate, "utf8").slice(0, 2048))
          ) {
            standaloneViewerUrl = `${rootPrefix}${staticDirName}/viewer.html`;
          }
        } catch {
          // Optional standalone viewer detection is non-fatal.
        }
      }
      const useStrictEmbed = isStrictEmbedViewerMode(p.concept.frontmatter) && Boolean(emittedStrictViewer);
      if (useStrictEmbed) {
        hasSameOriginStrictEmbed = true;
      }
      const mountHtml = useStrictEmbed && emittedStrictViewer
        ? buildStrictEmbedViewerMount(rootPrefix, {
            strictViewerMountPath: emittedStrictViewer.mountPath,
            lang: pageLang,
          })
        : buildGovXmlViewerMount(rootPrefix, {
            lang: pageLang,
            hasBundledViews: govXmlViewerEmitted?.hasBundledViews === true,
            docsUrl: pageDocsUrl,
            ...(standaloneViewerUrl ? { standaloneViewerUrl } : {}),
          });
      bodyHtml =
        `<article class="article">` +
        `<header class="article-header"><h1>${escapeHtml(p.concept.title)}</h1>` +
        (p.concept.description
          ? `<p class="article-description">${escapeHtml(p.concept.description)}</p>`
          : "") +
        `</header>` +
        mountHtml +
        (introSection ? `<div class="gov-xml-viewer-guide">${introSection.html}</div>` : "") +
        `</article>`;
      viewerPagePaths.push(`/${outRel.replace(/^\/+/, "")}`);
    } else if (isSendReceiptVerifier) {
      const introSection = p.concept.body.trim()
        ? await renderBodySectionForConfig(
            stripDuplicateTitleHeading(p.concept.body, p.concept.title),
            bodySectionOpts(rootPrefix),
          )
        : undefined;
      pageDiagrams = introSection?.diagrams ?? emptyDiagramMeta();
      const mountHtml = buildSendReceiptVerifierMount(rootPrefix, {
        lang: pageLang,
        siteTitle: config.site.title,
        ...(siteSend.descriptor ? { sendDid: siteSend.descriptor.did, sendKeyHash: siteSend.descriptor.key_hash } : {}),
      });
      bodyHtml =
        `<article class="article">` +
        `<header class="article-header"><h1>${escapeHtml(p.concept.title)}</h1>` +
        (p.concept.description
          ? `<p class="article-description">${escapeHtml(p.concept.description)}</p>`
          : "") +
        `</header>` +
        mountHtml +
        (introSection ? `<div class="srv-guide">${introSection.html}</div>` : "") +
        `</article>`;
    } else if (isDocsPage) {
      const doc = await renderDocsArticleFromConceptWithMetaForConfig(
        p.concept,
        nav,
        pageLang,
        {
          badgeHtml,
          relatedHtml: relatedHtmlForPage(p.concept, outRel, pageLang, true),
          ...bodySectionOpts(rootPrefix),
        },
      );
      bodyHtml = doc.bodyHtml;
      pageDiagrams = doc.diagrams;
    } else {
      const article = await renderArticleBodyWithMetaForConfig(p.concept, nav, {
        badgeHtml,
        topicLinksHtml: topics?.links(outRel),
        relatedHtml: relatedHtmlForPage(
          p.concept,
          outRel,
          pageLang,
          false,
        ),
        lang: pageLang,
        ...bodySectionOpts(rootPrefix),
      });
      bodyHtml = article.bodyHtml;
      pageDiagrams = article.diagrams;
    }
    if (contact && outRel === contact.page) {
      const verifierHref =
        sendReceiptVerifierRel && sendReceiptVerifierRel !== outRel
          ? `${rootPrefix}${sendReceiptVerifierRel}`
          : undefined;
      bodyHtml += renderContactForm(contact, rootPrefix, { verifierHref });
      contactRendered = true;
    }
    const diagramHead = diagramHeadForPage(
      pageDiagrams,
      rootPrefix,
      diagramConfig,
    );

    const updated = frontmatterString(p.concept.frontmatter, "updated");
    if (faqData && faqJsonLdItems && faqAnswerHtmls) {
      for (const [index, item] of faqJsonLdItems.items.entries()) {
        if (!item.answerMarkdown.trim()) continue;
        const anchor = item.anchorId ? `#${encodeURIComponent(item.anchorId)}` : "";
        faqData.push({
          page: p.concept.title,
          question: item.question,
          answer: plainTextFromHtml(faqAnswerHtmls[index]).trim() || item.answerMarkdown,
          url: (canonicalUrl ?? outRel) + anchor,
          lang: pageLang,
          updated: updated ?? p.concept.timestamp ?? "",
        });
      }
    }
    const author = frontmatterString(p.concept.frontmatter, "author");
    const pageImageRefs = collectMarkdownImageRefs({
      body: p.concept.body,
      sourceMdRel: p.relPath,
      outHtmlRel: outRel,
      contentDir,
      cwd,
      staticDirName,
    });
    const externalImageRefs = extractExternalMarkdownImages(p.concept.body);
    const associatedMedia =
      pageAiFlags.jsonLd && !isSearch
        ? buildAssociatedMediaForArticle({
            refs: pageImageRefs,
            externalRefs: externalImageRefs,
            provenance: assetProvenance,
            baseUrl,
          })
        : [];

    const jsonLd = isSearch
      ? ""
      : effectiveType === "dataset"
        ? buildDatasetPageJsonLd(
            { slug, url: canonicalUrl ?? outRel, concept: p.concept },
            pageAiFlags.jsonLd,
          )
        : effectiveType === "faq" && faqJsonLdItems && faqAnswerHtmls
          ? buildFaqPageJsonLd({
              title: p.concept.title,
              description:
                p.concept.description ?? extractDescription(p.concept.body) ?? undefined,
              url: canonicalUrl ?? outRel,
              datePublished: p.concept.timestamp,
              dateModified: updated ?? p.concept.timestamp,
              author,
              siteTitle: config.site.title,
              lang: pageLang,
              items: faqJsonLdItems.items,
              answerHtmls: faqAnswerHtmls,
              aiDisclosure:
                pageAiFlags.jsonLd && aiDisclosure ? aiDisclosure : undefined,
              associatedMedia: associatedMedia.length > 0 ? associatedMedia : undefined,
              organization: siteOrganization,
              frontmatter: p.concept.frontmatter,
            })
          : effectiveType === "glossary" && glossaryResolved && glossaryDefinitionHtmls
            ? buildGlossaryPageJsonLd({
                title: p.concept.title,
                description:
                  p.concept.description ?? extractDescription(p.concept.body) ?? undefined,
                url: canonicalUrl ?? outRel,
                datePublished: p.concept.timestamp,
                dateModified: updated ?? p.concept.timestamp,
                author,
                siteTitle: config.site.title,
                lang: pageLang,
                terms: glossaryResolved.items,
                definitionHtmls: glossaryDefinitionHtmls,
                aiDisclosure:
                  pageAiFlags.jsonLd && aiDisclosure ? aiDisclosure : undefined,
                associatedMedia: associatedMedia.length > 0 ? associatedMedia : undefined,
                organization: siteOrganization,
                frontmatter: p.concept.frontmatter,
              })
            : effectiveType === "glossary-term" && glossaryTermMeta
              ? buildGlossaryTermJsonLd({
                  title: p.concept.title,
                  description:
                    p.concept.description ?? extractDescription(p.concept.body) ?? undefined,
                  url: canonicalUrl ?? outRel,
                  datePublished: p.concept.timestamp,
                  dateModified: updated ?? p.concept.timestamp,
                  author,
                  siteTitle: config.site.title,
                  lang: pageLang,
                  termId: glossaryTermMeta.termId,
                  inDefinedTermSet: glossaryTermMeta.inDefinedTermSet && baseUrl && !/^(?:[a-z]+:|\/)/i.test(glossaryTermMeta.inDefinedTermSet)
                    ? `${baseUrl}/${glossaryTermMeta.inDefinedTermSet}` : glossaryTermMeta.inDefinedTermSet,
                  definitionHtml: termDefinitionHtml ?? "",
                  definitionMarkdown: p.concept.body,
                  seeAlso: glossaryTermMeta.seeAlso,
                  aiDisclosure:
                    pageAiFlags.jsonLd && aiDisclosure ? aiDisclosure : undefined,
                  associatedMedia: associatedMedia.length > 0 ? associatedMedia : undefined,
                  organization: siteOrganization,
                  frontmatter: p.concept.frontmatter,
                })
              : effectiveType === "reference"
              ? buildReferencePageJsonLd({
                  title: p.concept.title,
                  description:
                    p.concept.description ?? extractDescription(p.concept.body) ?? undefined,
                  url: canonicalUrl ?? outRel,
                  resource: p.concept.resource,
                  datePublished: p.concept.timestamp,
                  dateModified: updated ?? p.concept.timestamp,
                  author,
                  siteTitle: config.site.title,
                  lang: pageLang,
                  tags: p.concept.tags,
                  aiDisclosure:
                    pageAiFlags.jsonLd && aiDisclosure ? aiDisclosure : undefined,
                  associatedMedia: associatedMedia.length > 0 ? associatedMedia : undefined,
                  organization: siteOrganization,
                  frontmatter: p.concept.frontmatter,
                })
              : buildCreativeWorkJsonLd({
            workType: resolveCatalogCreativeWorkType(p.concept, docsMode),
            title: p.concept.title,
            description:
              p.concept.description ?? extractDescription(p.concept.body) ?? undefined,
            url: canonicalUrl ?? outRel,
            datePublished: p.concept.timestamp,
            dateModified: updated ?? p.concept.timestamp,
            author,
            siteTitle: config.site.title,
            lang: pageLang,
            aiDisclosure:
              pageAiFlags.jsonLd && aiDisclosure ? aiDisclosure : undefined,
            associatedMedia: associatedMedia.length > 0 ? associatedMedia : undefined,
            organization: siteOrganization,
            frontmatter: p.concept.frontmatter,
            licenseUrl: siteLicenseUrl,
          });

    const breadcrumbJsonLd =
      siteFindability.breadcrumbs &&
      !isSearch &&
      effectiveType !== "index" &&
      canonicalUrl
        ? buildBreadcrumbJsonLd({
            items: breadcrumbItemsForPage({
              baseUrl,
              homeTitle: config.site.title,
              pageTitle: p.concept.title,
              pageUrl: canonicalUrl,
            }),
          })
        : "";

    const fontCss = await fontCssFor(p.concept, rootPrefix, pageLang, bodyHtml);
    const headerSearch = headerSearchFor(rootPrefix, {
      docsLayout: isDocsPage,
      isSearch,
    });
    const extraHead = isSearch
      ? [
          ...buildSearchHead(rootPrefix, searchHeadOptions),
          ...(diagramHead ? [diagramHead] : []),
        ]
      : [
          ...(jsonLd ? [jsonLd] : []),
          ...(breadcrumbJsonLd ? [breadcrumbJsonLd] : []),
          ...(headerSearch.extraHead ?? []),
          ...(diagramHead ? [diagramHead] : []),
        ];
    if (isGovXmlViewer) extraHead.push(...buildGovXmlViewerHead(rootPrefix));
    if (isSendReceiptVerifier) extraHead.push(...buildSendReceiptVerifierHead(rootPrefix));
    if (contact && outRel === contact.page) extraHead.push(contactStyleHead(rootPrefix));
    const pagePolicy = siteUsagePolicy.enabled
      ? resolveEffectivePagePolicy(siteUsagePolicy, outRel, p.concept.frontmatter.usage_policy)
      : undefined;
    if (pagePolicy) {
      for (const w of pagePolicy.warnings) {
        process.stderr.write(`[sorane] ${p.relPath}: warning: ${w}\n`);
      }
      pagePolicyEntries.push({
        slug,
        outRel,
        pageUrl: canonicalUrl ?? outRel,
        effective: pagePolicy,
      });
      pagePolicyByUrl.set(canonicalUrl ?? outRel, { slug, effective: pagePolicy });
      if (pagePolicy.overridden) {
        usagePolicyBySource.set(p.relPath.replace(/\\/g, "/"), pagePolicy.directives);
      }
    }
    const pageUsagePolicyMeta =
      siteUsagePolicy.enabled && pagePolicy
        ? {
            tdmReservation: resolveTdmReservation(pagePolicy.directives),
            tdmPolicy: resolveTdmPolicyUrl(baseUrl, siteUsagePolicy, pagePolicy, slug),
            odrlHref: siteUsagePolicy.emitOdrl
              ? `${rootPrefix}${ODRL_POLICY_FILENAME}`
              : siteOdrlHref,
          }
        : undefined;
    const pageUsagePolicyFooterHtml =
      siteUsagePolicy.enabled && siteUsagePolicy.showBadge && pagePolicy
        ? usagePolicyFooterHtml({
            directives: pagePolicy.directives,
            lang: pageLang,
            odrlHref: siteUsagePolicy.emitOdrl
              ? `${rootPrefix}${ODRL_POLICY_FILENAME}`
              : siteOdrlHref,
            rootPrefix,
          })
        : undefined;
    emitPage({
      ...pageEmitBase,
      ...(isGovXmlViewer && !pageEmitBase.markStylesheet
        ? { markStylesheet: "assets/sorane-mark.css" }
        : {}),
      cwd,
      config,
      outDir,
      outRel,
      concept: p.concept,
      bodyHtml,
      baseUrl,
      fontCss,
      lang: pageLang,
      localeId: pageLocale.localeId,
      hreflangAlternates: pageHreflang.length > 0 ? pageHreflang : undefined,
      ogLocaleAlternates:
        pageOgLocaleAlternates.length > 0 ? pageOgLocaleAlternates : undefined,
      extraHead: extraHead.length > 0 ? extraHead : undefined,
      showArchiveNav: showArchiveInHeader,
      searchPath: searchNavPath,
      docsLayout: isDocsPage,
      docsSidebarHtml: isDocsPage ? docsSidebarHtml(docsNav, outRel, outRel) : undefined,
      headerSearchHtml: headerSearch.headerSearchHtml,
      dcatCatalogLinks,
      usagePolicyMeta: pageUsagePolicyMeta,
      usagePolicyFooterHtml: pageUsagePolicyFooterHtml,
    });
    builtPages += 1;

    siteEntries.push({
      url: outRel,
      lastmod: resolveSitemapLastmod(p.concept.timestamp, updated),
      isIndex: false,
    });
    catalogInputs.push({
      slug,
      url: canonicalUrl ?? outRel,
      concept: p.concept,
      localeId: pageLocale.localeId,
      groupKey: translationGroupKey(p, i18n),
      lang: pageLang,
    });
  }

  if (glossaryTermEntries.length > 0) {
    const termsIndexRel = "glossary/terms/index.html";
    const bundlePath = "okf/glossary.tar.gz";
    const exportTerms = buildOutputs.glossary_bundle && !previewMode && !includeDrafts;
    if (exportTerms) {
      const entries = glossary.terms.map(({ source, slug }) => ({
        slug,
        concept: { ...source.concept, body: glossary.bundleBodies.get(source) ?? source.concept.body },
      }));
      if (new Set(entries.map((entry) => entry.slug)).size !== entries.length) {
        throw new Error("glossary_bundle requires unique glossary-term filenames");
      }
      mkdirSync(join(outDir, "okf"), { recursive: true });
      writeFileSync(join(outDir, bundlePath), await buildOkfBundle(entries, {
        title: config.site.title + (config.site.lang.startsWith("ja") ? " 用語集" : " Glossary"),
      }));
    }
    const termsIndexHtml = renderGlossaryTermIndexBody(
      config.site.title,
      glossaryTermEntries,
      {
        fromRel: termsIndexRel,
        lang: config.site.lang,
        topicsHtml: topics?.glossaryLinks(termsIndexRel, config.site.lang),
        bundleHref: exportTerms ? relLinkFrom(termsIndexRel, bundlePath) : undefined,
      },
    );
    const termsIndexConcept = syntheticConcept(
      `${config.site.title} — ${config.site.lang.startsWith("ja") ? "用語一覧" : "Glossary terms"}`,
    );
    const termsIndexRoot = rootPrefixFromRel(termsIndexRel);
    const termsIndexFontCss = await fontCssFor(
      termsIndexConcept,
      termsIndexRoot,
      i18n.defaultLang,
      termsIndexHtml,
    );
    const termsJsonLd = serializeJsonLdScript({
      "@context": "https://schema.org",
      "@type": "DefinedTermSet",
      name: termsIndexConcept.title,
      url: baseUrl ? `${baseUrl}/${termsIndexRel}` : "index.html",
      hasDefinedTerm: glossaryTermEntries.map(({ href, title, termId }) => {
        const url = baseUrl ? `${baseUrl}/${href}` : relLinkFrom(termsIndexRel, href);
        return {
          "@type": "DefinedTerm", name: title, url,
          ...(termId ? { "@id": `${url}#${termId}`, termCode: termId } : {}),
        };
      }),
    });
    const termsIndexChrome = headerSearchFor(termsIndexRoot, { isSearch: false });
    emitPage({
      ...pageEmitBase,
      cwd,
      config,
      outDir,
      outRel: termsIndexRel,
      concept: termsIndexConcept,
      bodyHtml: termsIndexHtml,
      baseUrl,
      fontCss: termsIndexFontCss,
      showArchiveNav: showArchiveInHeader,
      searchPath: searchNavPath,
      headerSearchHtml: termsIndexChrome.headerSearchHtml,
      extraHead: [termsJsonLd, ...(termsIndexChrome.extraHead ?? [])],
    });
    builtPages += 1;
    siteEntries.push({ url: termsIndexRel, lastmod: undefined, isIndex: false });
    recordGeneratedList(termsIndexRel, termsIndexConcept.title, config.site.lang, termsIndexHtml);
  }

  const directoryIndexes = discoverDirectoryIndexes(parsed, config, i18n, {
    reservedRelPaths: reservedFiles.map((f) => f.rel),
  });
  const directoryIndexBundleRows: Array<{ path: string; content: string }> = [];
  for (const spec of directoryIndexes) {
    const outRel = directoryIndexOutRel(spec);
    const indexLang =
      spec.localeId === "default"
        ? config.site.lang
        : (i18n.locales[spec.localeId]?.lang ?? config.site.lang);
    const bodyHtml = renderDirectoryIndexBody(spec, config.site.title, indexLang);
    const indexConcept = syntheticConcept(
      `${config.site.title} — ${humanizeDirectoryLabel(spec.dirRel)}`,
    );
    const indexRoot = rootPrefixFromRel(outRel);
    const indexChrome = headerSearchFor(indexRoot, { isSearch: false });
    const indexFontCss = await fontCssFor(
      indexConcept,
      indexRoot,
      indexLang,
      bodyHtml,
    );
    emitPage({
      ...pageEmitBase,
      cwd,
      config,
      outDir,
      outRel,
      concept: indexConcept,
      bodyHtml,
      baseUrl,
      fontCss: indexFontCss,
      lang: indexLang,
      localeId: spec.localeId,
      showArchiveNav: showArchiveInHeader,
      searchPath: searchNavPath,
      headerSearchHtml: indexChrome.headerSearchHtml,
      extraHead: indexChrome.extraHead,
    });
    builtPages += 1;
    siteEntries.push({ url: outRel, lastmod: undefined, isIndex: false });
    recordGeneratedList(outRel, indexConcept.title, indexLang, bodyHtml);
    directoryIndexBundleRows.push({
      path: directoryIndexBundlePath(spec),
      content: directoryIndexOkfMarkdown(spec),
    });
  }

  // --- Phase B: index（任意 — content/index.md がある場合のみ）---
  const listForPagination = indexParsed && articleSummaries[0]
    ? articleSummaries.slice(1)
    : articleSummaries;
  const archivePages = paginate(listForPagination, blogOpts.page_size);

  if (indexParsed) {
    const p = indexParsed;
    const indexLocale = resolvePageLocaleInfo(p, config, i18n);
    const indexLang = indexLocale.lang;
    const indexGroupKey = translationGroupKey(p, i18n);
    const indexHreflang = hreflangAlternatesForPage(
      indexGroupKey,
      indexLocale.localeId,
      translationMap,
      baseUrl,
      i18n,
    );
    const indexOgLocaleAlternates = ogLocaleAlternatesForPage(
      indexGroupKey,
      indexLang,
      translationMap,
      i18n,
    );
    const latest = articleSummaries[0];
    const latestParsed = latest ? parsedByHref.get(latest.href) : undefined;
    const useBlogLayout = p.concept.type === "index";

    let bodyHtml: string;
    let indexDiagrams = emptyDiagramMeta();
    const indexTitle = p.concept.title || config.site.title;
    const intro = await introHtmlFromBodyWithMeta(
      p.concept.body,
      indexTitle,
      bodySectionOpts("./"),
    );
    indexDiagrams = mergeDiagramMeta(indexDiagrams, intro.diagrams);

    const indexUsesDocsLayout = docsMode && docsIndexLayout === "hub";
    if (docsMode && useBlogLayout) {
      bodyHtml = renderDocsIndexBody({
        siteTitle: indexTitle,
        description: p.concept.description ?? config.site.description,
        profileUrl: frontmatterString(p.concept.frontmatter, "profileUrl"),
        githubUrl: frontmatterString(p.concept.frontmatter, "githubUrl"),
        introHtml: intro.introHtml,
        docsNav,
        recentArticles: articleSummaries,
        newsLimit:
          docsIndexLayout === "landing"
            ? Math.min(blogOpts.index_archive_limit, 3)
            : blogOpts.index_archive_limit,
        archiveHref: blogOpts.archives ? "archive/index.html" : undefined,
        lang: indexLang,
        layout: docsIndexLayout,
        landingCtas:
          docsIndexLayout === "landing" ? docsLandingCtas(docsNav) : undefined,
      });
    } else if (useBlogLayout) {
      const featuredMode = blogOpts.featured_mode;
      let featuredBody = "";
      if (latestParsed && featuredMode !== "off") {
        if (featuredMode === "full") {
          const featured = await renderBodySectionForConfig(
            latestParsed.concept.body,
            bodySectionOpts("./"),
          );
          featuredBody = featured.html;
          indexDiagrams = mergeDiagramMeta(indexDiagrams, featured.diagrams);
        } else {
          featuredBody = renderFeaturedExcerpt(
            latestParsed.concept,
            blogOpts.excerpt_length,
          );
        }
      }
      bodyHtml = renderBlogIndexBody({
        siteTitle: indexTitle,
        description: p.concept.description ?? config.site.description,
        showHeaderTitle: false,
        profileUrl: frontmatterString(p.concept.frontmatter, "profileUrl"),
        githubUrl: frontmatterString(p.concept.frontmatter, "githubUrl"),
        introHtml: intro.introHtml,
        lang: indexLang,
        latestArticle:
          latestParsed && featuredMode !== "off" && featuredBody
            ? {
                title: latestParsed.concept.title,
                href: latest!.href,
                timestamp: latestParsed.concept.timestamp,
                updated: frontmatterString(latestParsed.concept.frontmatter, "updated"),
                author: frontmatterString(latestParsed.concept.frontmatter, "author"),
                bodyHtml: featuredBody,
                aiDisclosure: latest.aiDisclosure,
              }
            : undefined,
        articles: archivePages[0] ?? [],
        archiveLimit: blogOpts.index_archive_limit,
        showListDescriptions: blogOpts.show_list_descriptions,
        showOnLists: siteAiFlags.showOnLists,
        listRootPrefix: "./",
        moreArticlesHref: archivePages.length > 1 ? "page/2.html" : undefined,
        yearArchiveHref: blogOpts.archives ? "archive/index.html" : undefined,
      });
    } else {
      bodyHtml = renderIndexBody(config.site.title, archivePages[0] ?? articleSummaries);
    }

    const fontCss = await fontCssFor(p.concept, "./", indexLang, bodyHtml);
    const indexCanonical =
      baseUrl.length > 0 ? `${baseUrl}/index.html` : undefined;
    const searchActionUrl =
      siteFindability.searchAction && searchPageRel && baseUrl.length > 0
        ? `${baseUrl}/${searchPageRel}`
        : undefined;
    const indexJsonLd = buildWebSiteJsonLd({
      title: p.concept.title || config.site.title,
      description: p.concept.description ?? config.site.description,
      url: indexCanonical,
      lang: indexLang,
      organization: siteOrganization,
      searchUrl: searchActionUrl,
      licenseUrl: siteLicenseUrl,
    });
    const indexHeaderSearch = headerSearchFor("./", {
      docsLayout: indexUsesDocsLayout,
    });
    const indexDiagramHead = diagramHeadForPage(
      indexDiagrams,
      "./",
      diagramConfig,
    );
    const indexExtraHead = [
      indexJsonLd,
      ...(indexHeaderSearch.extraHead ?? []),
      ...(indexDiagramHead ? [indexDiagramHead] : []),
    ];
    emitPage({
      ...pageEmitBase,
      cwd,
      config,
      outDir,
      outRel: indexLocale.outRel,
      concept: p.concept,
      bodyHtml,
      baseUrl,
      fontCss,
      lang: indexLang,
      localeId: indexLocale.localeId,
      hreflangAlternates: indexHreflang.length > 0 ? indexHreflang : undefined,
      ogLocaleAlternates:
        indexOgLocaleAlternates.length > 0 ? indexOgLocaleAlternates : undefined,
      isIndex: true,
      pageKind: "website",
      extraHead: indexExtraHead,
      showArchiveNav: showArchiveInHeader,
      searchPath: searchNavPath,
      docsLayout: indexUsesDocsLayout,
      docsSidebarHtml: indexUsesDocsLayout
        ? docsSidebarHtml(docsNav, indexLocale.outRel, indexLocale.outRel)
        : undefined,
      headerSearchHtml: indexHeaderSearch.headerSearchHtml,
    });
    builtPages += 1;
    siteEntries.push({ url: indexLocale.outRel, lastmod: undefined, isIndex: true });
  }

  // --- Phase B2: 非既定ロケールの index（content/en/index.md 等）---
  if (i18n.enabled) {
    for (const localeId of Object.keys(i18n.locales)) {
      const localeIndex = parsed.find(
        (p) => isIndexPage(p) && localeIdFromRelPath(p.relPath, i18n) === localeId,
      );
      if (!localeIndex) continue;

      const pageLocale = resolvePageLocaleInfo(localeIndex, config, i18n);
      const localeArticles: ArticleListEntry[] = parsed
        .filter(
          (p) =>
            isBlogArticle(p.concept, p.relPath) &&
            localeIdFromRelPath(p.relPath, i18n) === localeId,
        )
        .map((p) => {
          const outRel = resolvePageLocaleInfo(p, config, i18n).outRel;
          const rawDesc =
            p.concept.description ?? extractDescription(p.concept.body) ?? undefined;
          const aiDisclosure = parseAiDisclosure(p.concept.frontmatter) ?? undefined;
          return {
            title: p.concept.title,
            href: outRel,
            timestamp: p.concept.timestamp,
            updated: frontmatterString(p.concept.frontmatter, "updated"),
            author: frontmatterString(p.concept.frontmatter, "author"),
            description: rawDesc ? sanitizeListDescription(rawDesc) : undefined,
            tags: p.concept.tags,
            aiDisclosure,
          };
        })
        .sort((a, b) => (b.timestamp ?? "").localeCompare(a.timestamp ?? ""));

      const rootPrefix = rootPrefixFromRel(pageLocale.outRel);
      const indexTitle = localeIndex.concept.title || config.site.title;
      const intro = await introHtmlFromBodyWithMeta(
        localeIndex.concept.body,
        indexTitle,
        bodySectionOpts(rootPrefix),
      );
      const useBlogLayout = localeIndex.concept.type === "index";
      const listForLocalePagination =
        localeArticles.length > 0 ? localeArticles.slice(1) : [];
      const localeArchivePages = paginate(listForLocalePagination, blogOpts.page_size);
      let bodyHtml: string;
      if (useBlogLayout) {
        bodyHtml = renderBlogIndexBody({
          siteTitle: indexTitle,
          description: localeIndex.concept.description ?? config.site.description,
          showHeaderTitle: false,
          introHtml: intro.introHtml,
          lang: pageLocale.lang,
          articles: localeArchivePages[0] ?? localeArticles,
          archiveLimit: blogOpts.index_archive_limit,
          showListDescriptions: blogOpts.show_list_descriptions,
          showOnLists: siteAiFlags.showOnLists,
          listRootPrefix: rootPrefix,
          moreArticlesHref:
            localeArchivePages.length > 1 ? "page/2.html" : undefined,
          yearArchiveHref: blogOpts.archives ? "archive/index.html" : undefined,
        });
      } else {
        bodyHtml = renderIndexBody(indexTitle, localeArticles);
      }

      const groupKey = translationGroupKey(localeIndex, i18n);
      const localeHreflang = hreflangAlternatesForPage(
        groupKey,
        pageLocale.localeId,
        translationMap,
        baseUrl,
        i18n,
      );
      const localeOgAlternates = ogLocaleAlternatesForPage(
        groupKey,
        pageLocale.lang,
        translationMap,
        i18n,
      );
      const localeCanonical =
        baseUrl.length > 0 ? `${baseUrl}/${pageLocale.outRel}` : undefined;
      const localeJsonLd = buildWebSiteJsonLd({
        title: localeIndex.concept.title || config.site.title,
        description: localeIndex.concept.description ?? config.site.description,
        url: localeCanonical,
        lang: pageLocale.lang,
        organization: siteOrganization,
        licenseUrl: siteLicenseUrl,
      });
      const localeDiagramHead = diagramHeadForPage(
        intro.diagrams,
        rootPrefix,
        diagramConfig,
      );
      const localeHeaderSearch = headerSearchFor(rootPrefix, { docsLayout: false });
      const localeFontCss = await fontCssFor(
        localeIndex.concept,
        rootPrefix,
        pageLocale.lang,
        bodyHtml,
      );
      emitPage({
        ...pageEmitBase,
        cwd,
        config,
        outDir,
        outRel: pageLocale.outRel,
        concept: localeIndex.concept,
        bodyHtml,
        baseUrl,
        fontCss: localeFontCss,
        lang: pageLocale.lang,
        localeId: pageLocale.localeId,
        hreflangAlternates: localeHreflang.length > 0 ? localeHreflang : undefined,
        ogLocaleAlternates:
          localeOgAlternates.length > 0 ? localeOgAlternates : undefined,
        isIndex: true,
        pageKind: "website",
        extraHead: [
          localeJsonLd,
          ...(localeHeaderSearch.extraHead ?? []),
          ...(localeDiagramHead ? [localeDiagramHead] : []),
        ],
        showArchiveNav: showArchiveInHeader,
        searchPath: searchNavPath,
        headerSearchHtml: localeHeaderSearch.headerSearchHtml,
      });
      builtPages += 1;
      siteEntries.push({
        url: pageLocale.outRel,
        lastmod: undefined,
        isIndex: true,
      });
    }
  }

  // --- Phase C: 派生ブログページ（index がある場合、ロケール別）---
  if (indexParsed) {
    const localesToEmit: Array<{ localeId: string; lang: string }> = [
      { localeId: DEFAULT_LOCALE_ID, lang: i18n.defaultLang },
    ];
    if (i18n.enabled) {
      for (const localeId of Object.keys(i18n.locales)) {
        localesToEmit.push({ localeId, lang: langForLocale(localeId, i18n) });
      }
    }

    for (const { localeId, lang } of localesToEmit) {
      const pathPrefix = localeBlogPathPrefix(localeId, i18n);
      const localeArticles = articleSummariesForLocale(
        parsed,
        config,
        i18n,
        localeId,
      );
      if (localeArticles.length === 0) continue;

      const localeIndex =
        localeId === DEFAULT_LOCALE_ID
          ? indexParsed
          : parsed.find(
              (p) =>
                isIndexPage(p) && localeIdFromRelPath(p.relPath, i18n) === localeId,
            );
      const listForLocalePagination =
        localeIndex && localeArticles[0] ? localeArticles.slice(1) : localeArticles;
      const localeArchivePages = paginate(listForLocalePagination, blogOpts.page_size);
      const labels = siteLabels(lang);

      for (let i = 1; i < localeArchivePages.length; i++) {
        const pageNum = i + 1;
        const outRel = `${pathPrefix}page/${pageNum}.html`;
        const bodyHtml = renderArchiveListBody(
          `${config.site.title} — ${labels.pageNumber} ${pageNum}`,
          undefined,
          localeArchivePages[i]!,
          {
            fromRel: outRel,
            page: pageNum,
            totalPages: localeArchivePages.length,
            showOnLists: siteAiFlags.showOnLists,
            lang,
          },
        );
        const concept = syntheticConcept(
          `${config.site.title} — ${labels.pageNumber} ${pageNum}`,
        );
        const rootPrefix = rootPrefixFromRel(outRel);
        const fontCss = await fontCssFor(concept, rootPrefix, lang, bodyHtml);
        const pageChrome = headerSearchFor(rootPrefix, { isSearch: false });
        emitPage({
          ...pageEmitBase,
          cwd,
          config,
          outDir,
          outRel,
          concept,
          bodyHtml,
          baseUrl,
          fontCss,
          lang,
          localeId,
          showArchiveNav: showArchiveInHeader,
          searchPath: searchNavPath,
          headerSearchHtml: pageChrome.headerSearchHtml,
          extraHead: pageChrome.extraHead,
        });
        builtPages += 1;
        siteEntries.push({ url: outRel, lastmod: undefined, isIndex: false });
        recordGeneratedList(outRel, concept.title, lang, bodyHtml);
      }

      if (blogOpts.archives) {
        const byYear = groupByYear(localeArticles);
        const byMonth = groupByYearMonth(localeArticles);
        const archiveIndexRel = `${pathPrefix}archive/index.html`;

        const archiveIndexHtml = renderYearArchiveIndexBody(
          config.site.title,
          byYear,
          archiveIndexRel,
          lang,
        );
        const archiveIndexConcept = syntheticConcept(
          `${config.site.title} — ${labels.yearArchiveIndex}`,
        );
        const archiveIndexFontCss = await fontCssFor(
          archiveIndexConcept,
          rootPrefixFromRel(archiveIndexRel),
          lang,
          archiveIndexHtml,
        );
        const archiveIndexChrome = headerSearchFor(rootPrefixFromRel(archiveIndexRel), {
          isSearch: false,
        });
        emitPage({
          ...pageEmitBase,
          cwd,
          config,
          outDir,
          outRel: archiveIndexRel,
          concept: archiveIndexConcept,
          bodyHtml: archiveIndexHtml,
          baseUrl,
          fontCss: archiveIndexFontCss,
          lang,
          localeId,
          showArchiveNav: showArchiveInHeader,
          searchPath: searchNavPath,
          headerSearchHtml: archiveIndexChrome.headerSearchHtml,
          extraHead: archiveIndexChrome.extraHead,
        });
        builtPages += 1;
        siteEntries.push({ url: archiveIndexRel, lastmod: undefined, isIndex: false });
        recordGeneratedList(archiveIndexRel, archiveIndexConcept.title, lang, archiveIndexHtml);

        for (const year of [...byYear.keys()].sort((a, b) => b.localeCompare(a))) {
          const yearOutRel = `${pathPrefix}archive/${year}.html`;
          const yearHtml = renderMonthListForYear(year, byMonth, yearOutRel, lang);
          const yearTitle = lang.startsWith("ja") ? `${year}年` : year;
          const yearConcept = syntheticConcept(yearTitle);
          const yearFontCss = await fontCssFor(
            yearConcept,
            rootPrefixFromRel(yearOutRel),
            lang,
            yearHtml,
          );
          const yearChrome = headerSearchFor(rootPrefixFromRel(yearOutRel), { isSearch: false });
          emitPage({
            ...pageEmitBase,
            cwd,
            config,
            outDir,
            outRel: yearOutRel,
            concept: yearConcept,
            bodyHtml: yearHtml,
            baseUrl,
            fontCss: yearFontCss,
            lang,
            localeId,
            showArchiveNav: showArchiveInHeader,
            searchPath: searchNavPath,
            headerSearchHtml: yearChrome.headerSearchHtml,
            extraHead: yearChrome.extraHead,
          });
          builtPages += 1;
          siteEntries.push({ url: yearOutRel, lastmod: undefined, isIndex: false });
          recordGeneratedList(yearOutRel, yearConcept.title, lang, yearHtml);
        }

        for (const ym of [...byMonth.keys()].sort((a, b) => b.localeCompare(a))) {
          const monthArticles = byMonth.get(ym)!;
          const [y, m] = ym.split("-");
          const monthOutRel = `${pathPrefix}archive/${ym}.html`;
          const monthTitle = lang.startsWith("ja") ? `${y}年${m}月` : `${y}-${m}`;
          const bodyHtml = renderArchiveListBody(monthTitle, undefined, monthArticles, {
            fromRel: monthOutRel,
            showOnLists: siteAiFlags.showOnLists,
            lang,
          });
          const monthConcept = syntheticConcept(monthTitle);
          const monthFontCss = await fontCssFor(
            monthConcept,
            rootPrefixFromRel(monthOutRel),
            lang,
            bodyHtml,
          );
          const monthChrome = headerSearchFor(rootPrefixFromRel(monthOutRel), { isSearch: false });
          emitPage({
            ...pageEmitBase,
            cwd,
            config,
            outDir,
            outRel: monthOutRel,
            concept: monthConcept,
            bodyHtml,
            baseUrl,
            fontCss: monthFontCss,
            lang,
            localeId,
            showArchiveNav: showArchiveInHeader,
            searchPath: searchNavPath,
            headerSearchHtml: monthChrome.headerSearchHtml,
            extraHead: monthChrome.extraHead,
          });
          builtPages += 1;
          siteEntries.push({ url: monthOutRel, lastmod: undefined, isIndex: false });
          recordGeneratedList(monthOutRel, monthConcept.title, lang, bodyHtml);
        }
      }

      if (blogOpts.tags) {
        const byTag = groupByTag(topics ? localeArticles.map(a => ({
          ...a, tags: topics.archiveTags(a.tags),
        })) : localeArticles);
        for (const [tagSlug, tagged] of byTag) {
          const label = tagged[0]?.tags?.find((t) => slugifyTag(t) === tagSlug) ?? tagSlug;
          const tagOutRel = `${pathPrefix}tag/${tagSlug}.html`;
          const bodyHtml = renderArchiveListBody(
            `${labels.tagTitle}: ${label}`,
            undefined,
            tagged,
            {
              fromRel: tagOutRel,
              showOnLists: siteAiFlags.showOnLists,
              lang,
            },
          );
          const tagConcept = syntheticConcept(`${labels.tagTitle}: ${label}`);
          const tagFontCss = await fontCssFor(
            tagConcept,
            rootPrefixFromRel(tagOutRel),
            lang,
            bodyHtml,
          );
          const tagChrome = headerSearchFor(rootPrefixFromRel(tagOutRel), { isSearch: false });
          emitPage({
            ...pageEmitBase,
            cwd,
            config,
            outDir,
            outRel: tagOutRel,
            concept: tagConcept,
            bodyHtml,
            baseUrl,
            fontCss: tagFontCss,
            lang,
            localeId,
            showArchiveNav: showArchiveInHeader,
            searchPath: searchNavPath,
            headerSearchHtml: tagChrome.headerSearchHtml,
            extraHead: tagChrome.extraHead,
          });
          builtPages += 1;
          siteEntries.push({ url: tagOutRel, lastmod: undefined, isIndex: false });
          recordGeneratedList(tagOutRel, tagConcept.title, lang, bodyHtml);
        }
      }
    }
  }

  const topicPages = topics?.pages(config.site.lang) ?? [];
  for (const { title, outRel, bodyHtml } of topicPages) {
    if (siteEntries.some(entry => entry.url === outRel)) throw new Error("Topic URL collision: " + outRel);
    const concept = syntheticConcept(title);
    const root = rootPrefixFromRel(outRel);
    const chrome = headerSearchFor(root, { isSearch: false });
    emitPage({
      ...pageEmitBase, cwd, config, outDir, outRel, concept, bodyHtml, baseUrl,
      fontCss: await fontCssFor(concept, root, config.site.lang, bodyHtml),
      showArchiveNav: showArchiveInHeader, searchPath: searchNavPath,
      headerSearchHtml: chrome.headerSearchHtml, extraHead: chrome.extraHead,
    });
    builtPages += 1;
    siteEntries.push({ url: outRel, lastmod: undefined, isIndex: false });
  }

  const aiLabeledCount = articleSummaries.filter((a) => a.aiDisclosure).length;
  const feedEntries: FeedEntry[] = articleSummaries.slice(0, 30).map((a) => {
    const absUrl = baseUrl.length > 0 ? `${baseUrl}/${a.href}` : a.href;
    const ts = a.timestamp ?? new Date().toISOString();
    const pageFlags = resolveAiDisclosureFlags(
      config.build.ai_disclosure,
      a.aiDisclosure !== undefined,
    );
    return {
      title: a.title,
      url: absUrl,
      id: absUrl,
      updated: ts.includes("T") ? ts : `${ts}T00:00:00Z`,
      summary: a.description,
      digitalSourceCode:
        pageFlags.atom && a.aiDisclosure
          ? a.aiDisclosure.digitalSourceCode
          : undefined,
    };
  });
  if (buildOutputs.feed) {
    writeFileSync(
      join(outDir, "feed.xml"),
      buildAtomFeed(feedEntries, {
        siteTitle: config.site.title,
        siteDescription: config.site.description,
        baseUrl,
        websubHub: config.site.websub_hub,
      }),
      "utf8",
    );
  }

  if (buildOutputs.robots) {
    writeFileSync(
      join(outDir, "robots.txt"),
      buildRobotsTxt(baseUrl, {
        disallow: siteFindability.disallow,
        contentSignal:
          siteUsagePolicy.enabled && siteUsagePolicy.emitContentSignal
            ? siteContentSignal
            : undefined,
      }),
      "utf8",
    );
  }
  if (buildOutputs.sitemap) {
    writeFileSync(
      join(outDir, "sitemap.xml"),
      buildSitemapXml(siteEntries, baseUrl),
      "utf8",
    );
  }
  if (siteUsagePolicy.enabled && siteUsagePolicy.emitOdrl) {
    writeFileSync(
      join(outDir, ODRL_POLICY_FILENAME),
      buildOdrlPolicyJsonLd({
        baseUrl,
        sitePolicy: siteUsagePolicy,
        pageEntries: pagePolicyEntries,
      }),
      "utf8",
    );
  }
  if (siteUsagePolicy.enabled && siteUsagePolicy.emitTdmrep) {
    const tdmrepPath = join(outDir, TDMREP_WELL_KNOWN_PATH);
    mkdirSync(dirname(tdmrepPath), { recursive: true });
    writeFileSync(
      tdmrepPath,
      buildTdmRepJson({
        baseUrl,
        sitePolicy: siteUsagePolicy,
        pageEntries: pagePolicyEntries,
      }),
      "utf8",
    );
  }
  if (siteSend.enabled) {
    const sendErrors = siteSend.findings.filter((f) => f.severity === "error");
    if (sendErrors.length > 0) {
      throw new Error(sendErrors.map((e) => e.message).join("; "));
    }
    if (siteSend.descriptorJson) {
      const sendDescPath = join(outDir, SORANE_SEND_WELL_KNOWN_PATH);
      mkdirSync(dirname(sendDescPath), { recursive: true });
      writeFileSync(sendDescPath, siteSend.descriptorJson, "utf8");
      process.stdout.write(`[sorane] send descriptor → ${SORANE_SEND_WELL_KNOWN_PATH}\n`);
    }
    if (siteSend.webfingerJson) {
      const wfPath = join(outDir, WEBFINGER_WELL_KNOWN_PATH);
      mkdirSync(dirname(wfPath), { recursive: true });
      writeFileSync(wfPath, siteSend.webfingerJson, "utf8");
      process.stdout.write(`[sorane] webfinger → ${WEBFINGER_WELL_KNOWN_PATH}\n`);
    }
  }
  const csvwOutputs =
    csvwEnabled && buildOutputs.catalog && hasDcatCatalogDatasets(catalogInputs)
      ? buildCsvwFiles(catalogInputs, {
          baseUrl,
          defaultLicense: config.site.open_data?.default_license,
          defaultLang: config.site.lang,
          staticDir: staticDirForMeta,
        })
      : [];
  const csvwRelPaths = csvwOutputs.map((c) => c.relPath);
  for (const csvwOut of csvwOutputs) {
    const absPath = join(outDir, csvwOut.relPath);
    mkdirSync(dirname(absPath), { recursive: true });
    writeFileSync(absPath, csvwOut.content, "utf8");
  }

  let datapackageWritten = false;
  if (datapackageEnabled && buildOutputs.catalog && hasDcatCatalogDatasets(catalogInputs)) {
    const dpJson = buildFrictionlessDataPackage(catalogInputs, {
      siteTitle: config.site.title,
      siteDescription: config.site.description,
      baseUrl,
      defaultLicense: config.site.open_data?.default_license,
      publisher: siteOrganization
        ? {
            name: siteOrganization.name,
            url: siteOrganization.url,
            type: siteOrganization.type,
          }
        : undefined,
      staticDir: staticDirForMeta,
      autoDistributionMeta,
    });
    if (dpJson) {
      writeFileSync(join(outDir, "datapackage.json"), dpJson, "utf8");
      datapackageWritten = true;
    }
  }

  const llmsExtraSections = [
    siteLicense ? llmsLicenseSection(siteLicense, baseUrl).join("\n") : "",
    siteUsagePolicy.enabled
      ? llmsUsagePolicySection({ baseUrl, sitePolicy: siteUsagePolicy }).join("\n")
      : "",
    llmsContactSection({
      contact: config.site.contact,
      organization: siteOrganization,
      baseUrl,
    }).join("\n"),
    llmsHostingSection(config.site, baseUrl).join("\n"),
  ].filter((s) => s.length > 0);
  if (buildOutputs.llms_txt) {
    writeFileSync(
      join(outDir, "llms.txt"),
      buildLlmsTxt({
        siteTitle: config.site.title,
        siteDescription: config.site.description,
        baseUrl,
        aiLabeledCount: siteAiFlags.machineReadable ? aiLabeledCount : undefined,
        diagramsEnabled: diagramConfig.enabled !== false,
        dcatCatalog: dcatCatalogEnabled,
        dcatTurtle: dcatTurtleEnabled,
        datapackage: datapackageWritten,
        csvwFiles: csvwRelPaths,
        mcpEnabled: config.site.mcp?.enabled === true,
        okfc: buildOutputs.okfc,
        extraSections: llmsExtraSections,
      }),
      "utf8",
    );
  }

  const cloudflareOps = buildCloudflareOpsManifest(config.site);
  if (cloudflareOps) {
    const opsDir = join(outDir, "ops");
    mkdirSync(opsDir, { recursive: true });
    writeFileSync(
      join(opsDir, "cloudflare.json"),
      `${JSON.stringify(cloudflareOps, null, 2)}\n`,
      "utf8",
    );
  }
  const catalogPageUsageInfoUrl = siteUsagePolicy.enabled
    ? (entry: { readonly slug: string; readonly url: string }) => {
        const info = pagePolicyByUrl.get(entry.url);
        if (info && info.effective.overridden) {
          return policyUriForPage(baseUrl, info.slug, info.effective, siteUsagePolicy);
        }
        return sitePolicyUri;
      }
    : undefined;
  if (buildOutputs.catalog) {
    writeFileSync(
      join(outDir, "catalog.jsonld"),
      buildCatalogJsonLd(catalogInputs, config.site.title, baseUrl, {
        machineReadable: siteAiFlags.machineReadable,
        docsMode,
        translationMap,
        publisher: siteOrganization
          ? {
              name: siteOrganization.name,
              url: siteOrganization.url,
              type: siteOrganization.type,
            }
          : undefined,
        usageInfoUrl: sitePolicyUri,
        pageUsageInfoUrl: catalogPageUsageInfoUrl,
        staticDir: staticDirForMeta,
        autoDistributionMeta,
      }),
      "utf8",
    );
  }
  if (dcatCatalogEnabled && buildOutputs.catalog && hasDcatCatalogDatasets(catalogInputs)) {
    const siteContactPoint =
      config.site.contact?.email || siteOrganization
        ? {
            name: siteOrganization?.name,
            email: config.site.contact?.email,
            url: siteOrganization?.url,
          }
        : undefined;
    const dcatOpts = {
      siteDescription: config.site.description,
      defaultLicense: config.site.open_data?.default_license,
      publisher: siteOrganization
        ? {
            name: siteOrganization.name,
            url: siteOrganization.url,
            type: siteOrganization.type,
          }
        : undefined,
      contactPoint: siteContactPoint,
      catalogPolicyUri: sitePolicyUri,
      datasetPolicyUri: catalogPageUsageInfoUrl,
      staticDir: staticDirForMeta,
      autoDistributionMeta,
      catalogRecords: config.site.open_data?.catalog_records === true,
      series: config.site.open_data?.series,
      dataServices: config.site.open_data?.data_services,
      translationMap,
    };
    const dcatJson = buildCatalogDcatJsonLd(
      catalogInputs,
      config.site.title,
      baseUrl,
      dcatOpts,
    );
    if (dcatJson) {
      writeFileSync(join(outDir, "catalog-dcat.jsonld"), dcatJson, "utf8");
    }
    if (dcatTurtleEnabled) {
      const dcatTtl = buildCatalogDcatTurtle(
        catalogInputs,
        config.site.title,
        baseUrl,
        dcatOpts,
      );
      if (dcatTtl) {
        writeFileSync(join(outDir, "catalog-dcat.ttl"), dcatTtl, "utf8");
      }
    }
  }
  if (aiLabeledCount > 0) {
    process.stdout.write(
      `[sorane] AI disclosure: ${aiLabeledCount} labeled article(s)\n`,
    );
  }

  // Same publish gate as HTML / OKFC: draft: true is not a public corpus entry.
  const bundleConcepts = parsed
    .filter(
      (p) =>
        p.concept.type !== "index" &&
        slugFromRel(p.relPath) !== "index" &&
        !isNotFoundSource(p.relPath),
    )
    .map((p) => ({
      concept: glossary.bundleBodies.has(p)
        ? { ...p.concept, body: glossary.bundleBodies.get(p)! }
        : p.concept,
      slug: slugFromRel(p.relPath),
    }));
  const conceptBundleEntries = buildBundleEntries(bundleConcepts);
  const rootIndexEntry = buildBundleRootIndex(bundleConcepts, {
    title: config.site.title,
    description: config.site.description,
    license: config.site.open_data?.default_license,
  });
  const reservedBundlePaths = new Set(reservedFiles.map((f) => f.rel));
  const bundleEntries = [
    rootIndexEntry,
    ...conceptBundleEntries,
    ...reservedFiles.map((f) => ({ path: f.rel, content: f.source })),
    ...directoryIndexBundleRows
      .filter((row) => !reservedBundlePaths.has(row.path))
      .map((row) => ({
        path: row.path,
        content: row.content,
      })),
  ].sort((a, b) => a.path.localeCompare(b.path));
  if (buildOutputs.okf_bundle) {
    writeFileSync(join(outDir, "okf/bundle.tar.gz"), gzipSync(tarBytes(bundleEntries)));
  }

  const okfcPackPlans: {
    path: string;
    id: string;
    title?: string;
  }[] = [];
  if (contact) {
    if (!contactRendered) throw new Error("contact_page_not_built");
    if (contact.transport === "sorane-send") {
      const { script, fileName } = loadContactSendScript();
      writeFileSync(join(outDir, "assets", fileName), script, "utf8");
    } else {
      writeFileSync(join(outDir, "assets", CONTACT_SCRIPT_FILE), CONTACT_SCRIPT, "utf8");
    }
    writeFileSync(join(outDir, "assets", CONTACT_CSS_FILE), CONTACT_CSS, "utf8");
  }
  const webmcpPacks: WebMcpPack[] = [];
  if (buildOutputs.okfc) {
    const okfcCfg = resolveOkfcBuildConfig(config.build.okfc, true);
    const eligible = toOkfcEligible(parsed, {
      includeDrafts,
      includePageInBuild,
      isNotFoundSource,
      slugFromRel,
      conceptSlugFromRel: (source) => source.replace(/\\/g, "/").replace(/\.md$/i, ""),
    });
    // U1/U3: one Knowledge IR for the site (+ optional embed once), then slice per unit.
    const pathById = new Map<string, string>();
    for (const e of eligible) {
      pathById.set(conceptIdFor(e.concept.type, e.slug), e.relPath);
    }
    let siteIr = buildKnowledgeIr(
      eligible.map((e) => ({ concept: e.concept, slug: e.slug })),
      { sourcePathByConceptId: pathById },
    );
    const plans = resolveOkfcPackPlans(eligible, okfcCfg, {
      siteTitle: config.site.title,
      siteDescription: config.site.description,
      baseUrl,
      packTool: "tool:sorane/okfc-pack@0.5",
    });
    const registryBundles: OkfcRegistryBundle[] = [];
    for (const plan of plans) {
      try {
        const dbPath = resolveSafeUnderDir(outDir, plan.outRel, "okfc output");
        mkdirSync(dirname(dbPath), { recursive: true });
        const planIds = new Set(
          plan.concepts.map((c) => conceptIdFor(c.concept.type, c.slug)),
        );
        const ir =
          plan.id === "site" ? siteIr : sliceKnowledgeIr(siteIr, planIds);
        const okfcResult = await packOkfcFromIr({
          dbPath,
          ir,
          meta: plan.meta,
          fresh: true,
        });
        process.stdout.write(
          `[sorane] OKFC: ${okfcResult.conceptCount} concept(s), ${okfcResult.chunkCount} chunk(s) → ${plan.outRel}\n`,
        );
        okfcPackPlans.push({
          path: plan.outRel,
          id: plan.id,
          title: plan.meta.title,
        });
        webmcpPacks.push({
          id: plan.id, path: plan.outRel, title: plan.meta.title,
          description: plan.meta.description, concept_count: okfcResult.conceptCount,
          pages: eligible.filter((entry) => plan.concepts.some((item) => item.concept === entry.concept))
            .map((entry) => sourceToUrl.get(entry.relPath)).filter((url): url is string => url !== undefined),
        });
        registryBundles.push({
          id: plan.id,
          path: plan.outRel,
          title: plan.meta.title,
          description: plan.meta.description,
          bundle_type: plan.meta.bundle_type,
          bundle_uri: plan.meta.bundle_uri,
          concept_count: okfcResult.conceptCount,
          chunk_count: okfcResult.chunkCount,
          packed_at: okfcResult.packedAt,
          search: okfcResult.search,
        });
      } catch (e) {
        const msg = e instanceof Error ? e.message : String(e);
        process.stderr.write(
          `[sorane] warning: OKFC pack failed for ${plan.outRel}: ${msg}\n`,
        );
      }
    }
    if (okfcCfg.registry && registryBundles.length > 0) {
      const registry = buildOkfcRegistry(registryBundles);
      writeFileSync(
        join(outDir, "okf/registry.json"),
        okfcRegistryToJson(registry),
        "utf8",
      );
    }
    // Refresh llms.txt with unit OKFC links (written earlier without unit list).
    if (buildOutputs.llms_txt) {
      writeFileSync(
        join(outDir, "llms.txt"),
        buildLlmsTxt({
          siteTitle: config.site.title,
          siteDescription: config.site.description,
          baseUrl,
          aiLabeledCount: siteAiFlags.machineReadable ? aiLabeledCount : undefined,
          diagramsEnabled: diagramConfig.enabled !== false,
          dcatCatalog: dcatCatalogEnabled,
          dcatTurtle: dcatTurtleEnabled,
          datapackage: datapackageWritten,
          csvwFiles: csvwRelPaths,
          mcpEnabled: config.site.mcp?.enabled === true,
          okfc: true,
          okfcBundles: okfcPackPlans,
          extraSections: llmsExtraSections,
        }),
        "utf8",
      );
    }
  }

  const templateCss = resolveThemeCss(cwd);
  if (templateCss) {
    copyFileSync(templateCss, join(outDir, "assets/main.css"));
  } else {
    writeFileSync(join(outDir, "assets/main.css"), DEFAULT_CSS, "utf8");
  }
  const emittedMarkStylesheet =
    markStylesheet ?? (hasGovXmlViewerPages ? "assets/sorane-mark.css" : undefined);
  if (emittedMarkStylesheet) {
    const templateMarkCss = resolveThemeAssetFile(cwd, "sorane-mark.css");
    const markCssDest = join(outDir, emittedMarkStylesheet);
    if (templateMarkCss) {
      copyFileSync(templateMarkCss, markCssDest);
    } else {
      const bundledMarkCss = readFileSync(
        new URL("./diagrams/sorane-mark.css", import.meta.url),
        "utf8",
      );
      writeFileSync(markCssDest, bundledMarkCss, "utf8");
    }
  }
  if (designSystemStylesheet) {
    writeFileSync(join(outDir, designSystemStylesheet), designSystemCss + "\n", "utf8");
  }
  const templatePrintCss = resolveThemeAssetFile(cwd, "print.css");
  if (templatePrintCss) {
    copyFileSync(templatePrintCss, join(outDir, "assets/print.css"));
  }

  if (hasAnyDisclosure) {
    const aiLabelsSrc = resolveThemeAssetDir(cwd, "ai-labels");
    if (aiLabelsSrc) {
      cpSync(aiLabelsSrc, join(outDir, "assets/ai-labels"), { recursive: true });
    }
  }

  emitDiagramAssets({
    cwd,
    outDir,
    config: diagramConfig,
    contentHasMermaid: contentHasMermaidFences(parsed.map(page => page.file)),
    onProgress: (message) => process.stdout.write(`[sorane] ${message}\n`),
  });

  // --- 404.html（Cloudflare Pages 等のエラーページ）---
  const notFoundParsed = parsed.find((p) => isNotFoundSource(p.relPath));
  const staticNotFoundHtml = join(staticSrc, "404.html");

  if (notFoundParsed) {
    const rootPrefix = "./";
    const section = await renderBodySectionForConfig(
      notFoundBodySource(notFoundParsed.concept),
      bodySectionOpts(rootPrefix),
    );
    const bodyHtml = renderCustomNotFoundBody(
      notFoundParsed.concept,
      section.html,
      config.site.lang,
    );
    const fontCss = await fontCssFor(
      notFoundParsed.concept,
      rootPrefix,
      i18n.defaultLang,
      bodyHtml,
    );
    const notFoundChrome = headerSearchFor("./", { isSearch: false });
    emitPage({
      ...pageEmitBase,
      cwd,
      config,
      outDir,
      outRel: "404.html",
      concept: notFoundParsed.concept,
      bodyHtml,
      baseUrl,
      fontCss,
      showArchiveNav: showArchiveInHeader,
      searchPath: searchNavPath,
      pageKind: "website",
      headerSearchHtml: notFoundChrome.headerSearchHtml,
      extraHead: notFoundChrome.extraHead,
    });
    builtPages += 1;
  } else if (existsSync(staticNotFoundHtml)) {
    copyFileSync(staticNotFoundHtml, join(outDir, "404.html"));
    builtPages += 1;
  } else {
    const concept = syntheticConcept(
      notFoundLabels(config.site.lang).heading,
      config.site.description,
    );
    const bodyHtml = renderDefaultNotFoundBody(config.site.lang);
    const defaultNotFoundChrome = headerSearchFor("./", { isSearch: false });
    emitPage({
      ...pageEmitBase,
      cwd,
      config,
      outDir,
      outRel: "404.html",
      concept,
      bodyHtml,
      baseUrl,
      showArchiveNav: showArchiveInHeader,
      searchPath: searchNavPath,
      pageKind: "website",
      headerSearchHtml: defaultNotFoundChrome.headerSearchHtml,
      extraHead: defaultNotFoundChrome.extraHead,
    });
    builtPages += 1;
  }

  const inlineImageCandidates = parsed.flatMap((p) =>
    collectMarkdownImageRefs({
      body: p.concept.body,
      sourceMdRel: p.relPath,
      outHtmlRel: outHtmlRelForParsed(p, config, i18n),
      contentDir,
      cwd,
      staticDirName,
    }),
  );
  const inlineImages = dedupeMarkdownImageRefs(inlineImageCandidates);

  await processStaticAssets({
    cwd,
    staticSrc,
    outDir,
    staticDirName,
    contentDir,
    c2pa: config.build.c2pa,
    imageMetadata: config.build.image_metadata,
    security,
    skipC2pa: opts.skipC2pa,
    inlineImages,
    usagePolicy: siteUsagePolicy.enabled ? siteUsagePolicy.site : undefined,
    usagePolicyBySource: usagePolicyBySource.size > 0 ? usagePolicyBySource : undefined,
    onWarning: (message) => process.stderr.write(`[sorane] ${message}\n`),
    onProgress: (message) => process.stdout.write(`[sorane] ${message}\n`),
  });
  if (faqData) emitFaqData(outDir, faqData);

  const redirectOpts = redirectValidationOptions(config);
  const redirectFindings = [
    ...validateRedirectConfigRules(config.build.redirects, redirectOpts),
    ...parsed.flatMap((p) =>
      validateRedirectFrontmatter(p.concept.frontmatter, redirectOpts),
    ),
  ].filter((f) => f.severity === "error");
  if (redirectFindings.length > 0) {
    throw new Error(`unsafe redirect rule: ${redirectFindings[0]!.message}`);
  }
  const { rules: redirectRules } = collectAllRedirectRules(parsed, config, i18n);
  if (redirectRules.length > 0) {
    writeFileSync(join(outDir, "_redirects"), formatRedirectsFile(redirectRules), "utf8");
    process.stdout.write(`[sorane] redirects: ${redirectRules.length} rule(s) → _redirects\n`);
  }

  const computedPathPolicies: PathPolicyHeaders[] = [];
  if (siteUsagePolicy.enabled) {
    const seenLocations = new Set<string>();
    const addPolicy = (item: PathPolicyHeaders) => {
      if (seenLocations.has(item.location)) return;
      if (
        item.tdmReservation === undefined &&
        !item.tdmPolicy &&
        !item.contentSignal
      ) {
        return;
      }
      seenLocations.add(item.location);
      computedPathPolicies.push(item);
    };
    for (const p of pagePolicyEntries) {
      if (!p.effective.overridden) continue;
      addPolicy({
        location: p.outRel.startsWith("/") ? p.outRel : `/${p.outRel}`,
        tdmReservation: siteUsagePolicy.emitTdmrep
          ? resolveTdmReservation(p.effective.directives)
          : undefined,
        tdmPolicy: siteUsagePolicy.emitTdmrep
          ? resolveTdmPolicyUrl(baseUrl, siteUsagePolicy, p.effective, p.slug)
          : undefined,
        contentSignal: siteUsagePolicy.emitContentSignal
          ? formatContentSignal(p.effective.directives)
          : undefined,
      });
    }
    for (const r of siteUsagePolicy.rules) {
      const eff = resolveEffectivePagePolicy(siteUsagePolicy, r.location, undefined);
      addPolicy({
        location: r.location,
        tdmReservation: siteUsagePolicy.emitTdmrep
          ? resolveTdmReservation(eff.directives)
          : undefined,
        tdmPolicy: siteUsagePolicy.emitTdmrep
          ? resolveTdmPolicyUrl(baseUrl, siteUsagePolicy, eff)
          : undefined,
        contentSignal: siteUsagePolicy.emitContentSignal
          ? formatContentSignal(eff.directives)
          : undefined,
      });
    }
  }

  if (security.emit_security_headers) {
    const standaloneViewerPaths: string[] = [];
    for (const rel of ["viewer.html", `${staticDirName}/viewer.html`]) {
      const candidate = join(outDir, rel);
      if (!existsSync(candidate)) continue;
      try {
        if (!statSync(candidate).isFile()) continue;
        const head = readFileSync(candidate, "utf8").slice(0, 2048);
        if (isStandaloneOfflineViewerHtmlHead(head)) {
          standaloneViewerPaths.push(`/${rel.replaceAll("\\", "/")}`);
        }
      } catch {
        // Ignore unreadable candidates; standard CSP remains in effect.
      }
    }

    const strictViewerPaths: { path: string; embedParentOrigin?: string }[] = [];
    const strictSeen = new Set<string>();
    const strictCandidates = [
      ...(emittedStrictViewer ? [emittedStrictViewer.indexWebPath.slice(1)] : []),
      "viewer-strict/index.html",
      `${staticDirName}/viewer-strict/index.html`,
    ];
    for (const rel of strictCandidates) {
      const webPath = `/${rel.replaceAll("\\", "/")}`;
      if (strictSeen.has(webPath)) continue;
      const candidate = join(outDir, rel);
      if (!existsSync(candidate)) continue;
      try {
        if (!statSync(candidate).isFile()) continue;
        const head = readFileSync(candidate, "utf8").slice(0, 4096);
        if (isStrictCspViewerHtmlHead(head)) {
          strictSeen.add(webPath);
          const embedParentOrigin =
            emittedStrictViewer?.indexWebPath === webPath
              ? emittedStrictViewer.embedParentOrigin ??
                extractStrictViewerEmbedOrigin(head) ??
                (hasSameOriginStrictEmbed ? "'self'" : undefined)
              : extractStrictViewerEmbedOrigin(head);
          strictViewerPaths.push({
            path: webPath,
            ...(embedParentOrigin ? { embedParentOrigin } : {}),
          });
        }
      } catch {
        // Ignore unreadable candidates; standard CSP remains in effect.
      }
    }

    const headersPath = join(outDir, "_headers");
    const hasSendDescriptor = existsSync(join(outDir, SORANE_SEND_WELL_KNOWN_PATH));
    const hasSendWebFinger = existsSync(join(outDir, WEBFINGER_WELL_KNOWN_PATH));
    const sendWellKnown =
      hasSendDescriptor || hasSendWebFinger
        ? { descriptor: hasSendDescriptor, webfinger: hasSendWebFinger }
        : undefined;
    const contactSendPage =
      contact?.transport === "sorane-send"
        ? {
            path: `/${contact.page.replace(/^\/+/, "")}`,
            relayOrigins: contact.send.relayOrigins,
          }
        : undefined;
    const policyHeaderOpts = siteUsagePolicy.enabled
      ? {
          googleAnalyticsScriptHash: analytics?.scriptHash,
          tdmReservation: siteUsagePolicy.emitTdmrep ? siteTdmReservation : undefined,
          tdmPolicy: siteUsagePolicy.emitTdmrep ? siteTdmPolicy : undefined,
          contentSignal: siteUsagePolicy.emitContentSignal ? siteContentSignal : undefined,
          odrlPolicyUrl: siteUsagePolicy.emitOdrl
            ? baseUrl.length > 0
              ? `${baseUrl}/${ODRL_POLICY_FILENAME}`
              : `/${ODRL_POLICY_FILENAME}`
            : resolveExplicitPolicyUrl(baseUrl, siteUsagePolicy.policyUrl),
          websubHub: config.site.websub_hub,
          pathPolicies: computedPathPolicies,
          ...(viewerPagePaths.length > 0 ? { viewerPaths: viewerPagePaths } : {}),
          ...(standaloneViewerPaths.length > 0 ? { standaloneViewerPaths } : {}),
          ...(strictViewerPaths.length > 0 ? { strictViewerPaths } : {}),
          ...(emittedXmlSchemas ? { xmlSchemasOutDir: emittedXmlSchemas.outDirRel } : {}),
          ...(sendWellKnown ? { sendWellKnown } : {}),
          ...(contactSendPage ? { contactSendPage } : {}),
        }
      : {
          googleAnalyticsScriptHash: analytics?.scriptHash,
          ...(config.site.websub_hub ? { websubHub: config.site.websub_hub } : {}),
          ...(viewerPagePaths.length > 0 ? { viewerPaths: viewerPagePaths } : {}),
          ...(standaloneViewerPaths.length > 0 ? { standaloneViewerPaths } : {}),
          ...(strictViewerPaths.length > 0 ? { strictViewerPaths } : {}),
          ...(emittedXmlSchemas ? { xmlSchemasOutDir: emittedXmlSchemas.outDirRel } : {}),
          ...(sendWellKnown ? { sendWellKnown } : {}),
          ...(contactSendPage ? { contactSendPage } : {}),
        };
    const headers = buildSecurityHeadersFile(security, policyHeaderOpts);
    writeFileSync(headersPath, headers, "utf8");
    process.stdout.write("[sorane] security headers → _headers\n");
  }

  // An incremental build may no longer emit a search UI at all.
  rmSync(join(outDir, "assets/webmcp-content.json"), { force: true });
  if (searchPageRel || headerSearchEnabled || (webmcpEnabled && searchPackageAvailable)) {
    try {
      const { emitSearchAssets } = await import("@sorane/search");
      const emitted = new Set(siteEntries.map(entry => entry.url));
      const searchEligible = parsed.filter((p) =>
        !isSystemPage(p.concept) && !isNotFoundSource(p.relPath) && !isRedirectPage(p.concept.frontmatter) &&
        emitted.has(outHtmlRelForParsed(p, config, i18n)));
      const searchPathById = new Map<string, string>();
      const metadataBySource = new Map<string, { lang: string; updated?: string }>();
      for (const p of searchEligible) {
        const source = p.relPath.replace(/\\/g, "/");
        searchPathById.set(
          conceptIdFor(p.concept.type, source.replace(/\.md$/i, "")),
          source,
        );
        metadataBySource.set(source, { lang: resolvePageLocaleInfo(p, config, i18n).lang, updated: webMcpUpdated(p.concept) });
      }
      const searchIr = buildKnowledgeIr(
        searchEligible.map((p) => ({
          concept: p.concept,
          slug: p.relPath.replace(/\\/g, "/").replace(/\.md$/i, ""),
        })),
        { sourcePathByConceptId: searchPathById },
      );
      const { searchChunksFromKnowledgeIr } = await import("@sorane/search");
      const webmcpContent = webmcpFeatures.read_page || webmcpFeatures.datasets || webmcpFeatures.knowledge_packs || webmcpFeatures.mark_chunks_dir
        ? buildWebMcpContent(searchIr, {
          webmcp, metadataBySource,
          markPassages: webmcpFeatures.mark_chunks_dir
            ? loadMarkPassages(cwd, webmcpFeatures.mark_chunks_dir, metadataBySource.keys())
            : undefined,
          generatedPages: [...topicPages, ...generatedLists], siteLang: config.site.lang,
          topicIds: topics ? href => topics.ids(href) : undefined,
          sourceToUrl: (source) => sourceToUrl.get(source) ?? source.replace(/\.md$/i, ".html"),
          machineReadable: siteAiFlags.machineReadable,
          defaultLicense: config.site.open_data?.default_license,
          publisher: config.site.organization,
          packs: webmcpPacks,
        }) : undefined;
      await emitSearchAssets({
        outDir,
        chunks: searchChunksFromKnowledgeIr(searchIr).map(chunk => {
          const url = sourceToUrl.get(chunk.source);
          return topics && url
            ? { ...chunk, tags: topics.searchTags(url, chunk.headingSlug, chunk.tags) }
            : chunk;
        }),
        contentDir,
        machineReadable: siteAiFlags.machineReadable,
        snippetOnly: security.search_snippet_only,
        metadataBySource,
        webmcpContent,
        navigationPages: webmcpContent?.pages,
        searchPageRel,
        offlineServiceWorker: searchHeadOptions.offlineServiceWorker,
        sourceToUrl: (source) => sourceToUrl.get(source) ?? source.replace(/\.md$/i, ".html"),
        onProgress: (message) => process.stdout.write(`[sorane] ${message}\n`),
      });
    } catch (err) {
      const { isOptionalModuleMissing, warnOptionalPackageMissing } = await import(
        "./optional-dep.ts"
      );
      if (isOptionalModuleMissing(err)) {
        warnOptionalPackageMissing(
          { packageName: "@sorane/search", feature: "search page assets" },
          cwd,
        );
        process.stderr.write("[sorane] skipping search assets\n");
      } else {
        throw err;
      }
    }
  }

  if (pwa) emitPwaAssets(outDir, config, searchPageRel ? [searchPageRel] : []);
  return {
    pages: builtPages,
    errors: 0,
    durationMs: performance.now() - startedAt,
    ...(computedPathPolicies.length > 0 ? { pathPolicies: computedPathPolicies } : {}),
  };
}
