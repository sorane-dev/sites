import { createHash } from "node:crypto";
import { existsSync, lstatSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { isAbsolute, join, parse, relative, resolve } from "node:path";
import {
  extract,
  isBuildableContentType,
  isOkfNonConceptReservedFile,
  parseConcept,
  parseYaml,
  resolveEffectiveType,
  walkMarkdown,
  type OkfConcept,
  type ParsedConcept,
} from "@sorane/okf";
import { parseAiDisclosure, resolveAiDisclosureFlags } from "../opendata/ai-disclosure.ts";
import { renderArticleRelatedHtml, resolveRelatedLinks } from "../render/article-related.ts";
import { loadAssetProvenance } from "../opendata/asset-provenance.ts";
import { authoredRouteConflicts } from "./authored-routes.ts";
import { emitContentPages } from "./build-content-pages.ts";
import {
  articleSummariesForLocale,
  includePageInBuild,
  isBlogArticle,
  isIndexPage,
  isSystemPage,
  outHtmlRelForParsed,
  slugFromRel,
  syntheticConcept,
  type BuildContext,
  type CatalogInput,
  type GeneratedListEntry,
  type SyntheticListPageInput,
} from "./build-context.ts";
import { emitDerivedBlogAndTopicPages, emitNotFoundPage } from "./build-derived-pages.ts";
import {
  collectPathPolicyHeaders,
  emitSiteSecurityHeaders,
} from "../security/build-security-headers.ts";
import { emitSiteFeedsAndCatalogs, emitSiteSearchAssets } from "./build-site-artifacts.ts";
import { emitIndexPages } from "./build-index-pages.ts";
import { emitWebPubPublications } from "../publications/webpub-reader.ts";
import {
  DEFAULT_DIAGRAMS_CONFIG,
  mergeConfig,
  resolveSecurityConfig,
  resolveWebMcpConfig,
  type FeaturedMode,
  type SoraneConfig,
} from "../config/config.ts";
import { resolveContact } from "../web/contact.ts";
import { readDesignSystemCss } from "../config/design-system.ts";
import { isGovXmlEnabled, resolveGovXmlConfig } from "../diagrams/compile-gov-xml.ts";
import { isMermaidBuildEnabled } from "../diagrams/compile-mermaid.ts";
import { isNativeFenceCompileEnabled } from "../diagrams/compile-native-fences.ts";
import { bodiesHaveMermaidFences, emitDiagramAssets } from "../diagrams/emit-diagram-assets.ts";
import type { BodySectionOptions } from "../diagrams/render-body-section.ts";
import { docsNavLinks, resolveDocsNav } from "../render/docs.ts";
import { emitPage } from "./emit-page.ts";
import { emitFaqData, type FaqDataEntry } from "../opendata/faq-data.ts";
import { findabilityFlags, organizationFromSite } from "../opendata/findability.ts";
import { collectGlossaryReferences } from "../render/glossary-references.ts";
import type { GlossaryTermIndexEntry } from "../render/glossary-term-page.ts";
import { buildGoogleAnalyticsTag } from "../config/google-analytics.ts";
import {
  buildTranslationMap,
  localeIdFromRelPath,
  resolveI18nContext,
  resolvePageLocaleInfo,
} from "../config/i18n.ts";
import {
  collectMarkdownImageRefs,
  dedupeMarkdownImageRefs,
} from "../render/markdown-image-refs.ts";
import { buildGlossaryLinkIndex } from "../markup/glossary-link-index.ts";
import { isNotFoundSource } from "../render/not-found.ts";
import { okfValidateOptions } from "../config/okf-config.ts";
import { plainTextFromHtml } from "../render/plain-text.ts";
import { resolveBuildOutputs } from "../config/presets.ts";
import { isDraftFrontmatter } from "./preview-banner.ts";
import { emitPwaAssets, removePwaAssets } from "./pwa.ts";
import {
  collectAllRedirectRules,
  formatRedirectsFile,
  isRedirectPage,
  redirectValidationOptions,
  validateRedirectConfigRules,
  validateRedirectFrontmatter,
} from "../security/redirects.ts";
import { rubyCharsetExtraFromBody } from "../ruby/ruby-font-extra.ts";
import { isPathInside } from "../security/safe-path.ts";
import type { PathPolicyHeaders } from "../security/security-headers.ts";
import { emitSecurityTxt } from "../security/security-txt.ts";
import { injectSiteSubresourceIntegrity } from "../security/sri.ts";
import { renderSiteFooterInfo } from "../config/site-footer.ts";
import { siteChromeText } from "../config/site-labels.ts";
import { resolveSiteLicense } from "../config/site-license.ts";
import type { SiteEntry } from "./site-meta.ts";
import { loadAndValidateSiteSend } from "../web/sorane-send.ts";
import {
  buildSearchHead,
  buildSearchMount,
  isSearchView,
  rootPrefixFromRel,
  type ArticleListEntry,
} from "../render/ssg.ts";
import { processStaticAssets } from "./static-assets.ts";
import { tarBytes } from "./tar.ts";
import { emitThemeAssets, resolveThemeCss } from "./theme-assets.ts";
import { TopicIndex } from "../render/topics.ts";
import {
  ODRL_POLICY_FILENAME,
  formatContentSignal,
  policyUriForSite,
  resolveExplicitPolicyUrl,
  resolveSiteUsagePolicy,
  resolveTdmPolicyUrl,
  resolveTdmReservation,
  usagePolicyFooterHtml,
  type EffectivePagePolicy,
  type PagePolicyEntry,
  type UsagePolicyDirectives,
} from "../opendata/usage-policy.ts";
import { assertBinaryAllowed } from "../validate/validate-config-security.ts";
import {
  emitGovXmlViewerAssets,
  isGovXmlViewerView,
  resolveGovXmlViewerConfig,
} from "../viewer/gov-xml-viewer.ts";
import {
  emitSendReceiptVerifierAssets,
  isSendReceiptVerifierView,
} from "../viewer/send-receipt-verifier.ts";
import { emitConfiguredSlideDecks, resetSlidesViewerEmitCache } from "../viewer/slides-viewer.ts";
import {
  emitFontBundle,
  emitStrictViewerBundle,
  emitXmlSchemas,
  emitXslCatalog,
  type EmittedStrictViewerResult,
} from "../viewer/strict-viewer.ts";
import { webMcpGeneratedList } from "../web/webmcp-lists.ts";

export { tarBytes, resolveThemeCss };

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

export async function runBuild(opts: BuildOptions): Promise<BuildResult> {
  const startedAt = performance.now();
  const { cwd } = opts;
  const config = mergeConfig(opts.config);
  const siteSend = loadAndValidateSiteSend(cwd, config);
  const contact = resolveContact(config, siteSend);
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
  const generatedLists: GeneratedListEntry[] = [];
  function recordGeneratedList(outRel: string, title: string, lang: string, html: string) {
    if (webmcpFeatures.read_page) {
      generatedLists.push({
        outRel,
        title,
        lang,
        toolSections: [webMcpGeneratedList(html, title)],
      });
    }
  }
  const searchHeadOptions = {
    offlineServiceWorker: !pwa && opts.offlineSearch !== false && !previewMode && !includeDrafts,
    webmcp,
    lang: config.site.lang,
  };
  const analytics =
    previewMode || includeDrafts
      ? undefined
      : buildGoogleAnalyticsTag(config.site.google_analytics_id);
  const faqData: FaqDataEntry[] | undefined =
    buildOutputs.faq_data && !previewMode && !includeDrafts ? [] : undefined;
  const okfOpts = okfValidateOptions(config);
  const contentDir = resolve(cwd, config.build.content_dir);
  const outDir = resolve(cwd, config.build.out_dir);

  if (!existsSync(contentDir)) {
    throw new Error(`content directory not found: ${contentDir}`);
  }

  if (opts.clean && existsSync(outDir)) {
    const cwdAbs = resolve(cwd);
    const outStat = lstatSync(outDir);
    const outIsRelative = !isAbsolute(config.build.out_dir);
    const tmpRoot = resolve(tmpdir());
    const homeRoot = resolve(homedir());
    if (
      outStat.isSymbolicLink() ||
      outDir === parse(outDir).root ||
      outDir === cwdAbs ||
      outDir === tmpRoot ||
      outDir === homeRoot ||
      (outIsRelative && !isPathInside(cwdAbs, outDir, { realpath: true, allowEqual: false })) ||
      isPathInside(outDir, cwdAbs, { realpath: true, allowEqual: true }) ||
      isPathInside(outDir, contentDir, { realpath: true, allowEqual: true }) ||
      isPathInside(contentDir, outDir, { realpath: true, allowEqual: true })
    ) {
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
      if (
        !includeDrafts &&
        frontmatter &&
        isDraftFrontmatter((parseYaml(frontmatter) as Record<string, unknown>) ?? {})
      )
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
  const dcatTurtleEnabled = dcatCatalogEnabled && config.site.open_data?.dcat_turtle !== false;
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
    assertBinaryAllowed(config, "build.diagrams.mermaid.mmdc", diagramConfig.mermaid?.mmdc, [
      "mmdc",
    ]);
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
  const contentPages = parsed.filter(
    ({ concept, relPath }) =>
      isBuildableContentType(concept.type, concept.profile) &&
      !isSystemPage(concept) &&
      !isNotFoundSource(relPath) &&
      !isRedirectPage(concept.frontmatter),
  );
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
    typeof rawGovXmlViewerCfg?.strict_viewer === "object" &&
    rawGovXmlViewerCfg.strict_viewer !== null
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
  const glossaryLinkIndex = buildGlossaryLinkIndex(contentPages, config, i18n);
  const glossary = collectGlossaryReferences(
    contentPages.map((source) => ({
      source,
      outRel: outHtmlRelForParsed(source, config, i18n),
      slug: slugFromRel(source.relPath),
    })),
    glossaryLinkIndex,
  );
  // Term hrefs in the global index are relative to the site root.
  const indexesByPrefix = new Map([["./", glossaryLinkIndex]]);
  function glossaryIndexFor(rootPrefix: string) {
    let index = indexesByPrefix.get(rootPrefix);
    if (!index) {
      index = new Map(
        [...glossaryLinkIndex].map(([id, term]) => [id, { ...term, href: rootPrefix + term.href }]),
      );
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
    security,
    rootPrefix,
    mermaidOutDir,
    onDiagramWarning: (message) => process.stderr.write(`[sorane] ${message}\n`),
  });

  const hasAnyDisclosure = parsed.some((p) => parseAiDisclosure(p.concept.frontmatter) !== null);
  const siteAiFlags = resolveAiDisclosureFlags(config.build.ai_disclosure, hasAnyDisclosure);

  const blogOpts = {
    page_size: config.build.blog?.page_size ?? 50,
    index_archive_limit: config.build.blog?.index_archive_limit ?? 15,
    featured_mode: (config.build.blog?.featured_mode ?? "excerpt") as FeaturedMode,
    excerpt_length: config.build.blog?.excerpt_length ?? 400,
    show_list_descriptions: config.build.blog?.show_list_descriptions ?? false,
    archives: config.build.blog?.archives ?? true,
    tags: config.build.blog?.tags ?? true,
  };

  const articleSummaries: ArticleListEntry[] = articleSummariesForLocale(
    parsed,
    config,
    i18n,
    "default",
  );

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
        "../config/optional-dep.ts"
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
        "../config/optional-dep.ts"
      );
      if (!isOptionalModuleMissing(err)) throw err;
      warnOptionalPackageMissing({ packageName: "@sorane/search", feature: "header search" }, cwd);
    }
  }
  const headerSearchEnabled = headerSearchOptedIn && searchPackageAvailable;
  const searchNavPath = headerSearchEnabled ? undefined : searchPageRel;
  const showArchiveInHeader = Boolean(indexParsed) && blogOpts.archives && !headerSearchEnabled;

  function headerSearchFor(
    rootPrefix: string,
    page: { readonly docsLayout?: boolean; readonly isSearch?: boolean },
  ): { readonly headerSearchHtml?: string; readonly extraHead?: string[] } {
    if (page.isSearch || (!headerSearchEnabled && !(webmcpEnabled && searchPackageAvailable)))
      return {};
    return {
      headerSearchHtml: headerSearchEnabled
        ? buildSearchMount(rootPrefix, {
            offlineServiceWorker: searchHeadOptions.offlineServiceWorker || Boolean(pwa),
            variant: "header",
            lang: config.site.lang,
            webmcp,
          })
        : undefined,
      extraHead: buildSearchHead(rootPrefix, searchHeadOptions),
    };
  }

  async function fontCssFor(
    concept: ParsedConcept["concept"],
    rootPrefix: string,
    pageLang: string,
    renderedHtml?: string,
  ): Promise<string | undefined> {
    if (!fontProcessor) return undefined;
    const chrome = siteChromeText(pageLang, config.site.title, Boolean(searchNavPath));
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

  const assetProvenance = loadAssetProvenance(contentDir, config.build.image_metadata?.manifest);
  const topics =
    config.build.topics === undefined ? undefined : new TopicIndex(config.build.topics);

  const siteEntries: SiteEntry[] = [];
  const catalogInputs: CatalogInput[] = [];
  const pagePolicyEntries: PagePolicyEntry[] = [];
  const pagePolicyByUrl = new Map<string, { slug: string; effective: EffectivePagePolicy }>();
  const usagePolicyBySource = new Map<string, UsagePolicyDirectives>();
  const viewerPagePaths: string[] = [];
  const glossaryTermEntries: GlossaryTermIndexEntry[] = [];

  const ctx: BuildContext = {
    cwd,
    config,
    contentDir,
    outDir,
    staticDirName,
    staticSrc,
    staticDirForMeta,
    baseUrl,
    includeDrafts,
    previewMode,
    buildOutputs,
    i18n,
    translationMap,
    parsed,
    contentPages,
    reservedFiles,
    indexParsed,
    articleSummaries,
    parsedByHref,
    docsNav,
    docsMode,
    docsIndexLayout,
    docsHrefSet,
    blogOpts,
    siteOrganization,
    siteLicense,
    siteLicenseUrl,
    siteUsagePolicy,
    siteOdrlHref,
    sitePolicyUri,
    siteTdmReservation,
    siteTdmPolicy,
    siteContentSignal,
    siteFindability,
    siteAiFlags,
    siteSend,
    contact,
    dcatCatalogEnabled,
    dcatTurtleEnabled,
    dcatCatalogLinks,
    autoDistributionMeta,
    datapackageEnabled,
    csvwEnabled,
    diagramConfig,
    security,
    pageEmitBase,
    pwa,
    webmcp,
    webmcpFeatures,
    webmcpEnabled,
    aiAnswer,
    searchHeadOptions,
    searchPageRel,
    headerSearchEnabled,
    searchPackageAvailable,
    searchNavPath,
    showArchiveInHeader,
    sourceToUrl,
    govXmlViewerConfig,
    govXmlViewerEmitted,
    emittedStrictViewer,
    sendReceiptVerifierRel,
    glossary,
    assetProvenance,
    topics,
    faqData,
    builtPages: 0,
    contactRendered: false,
    hasSameOriginStrictEmbed: false,
    viewerPagePaths,
    siteEntries,
    catalogInputs,
    pagePolicyEntries,
    pagePolicyByUrl,
    usagePolicyBySource,
    glossaryTermEntries,
    generatedLists,
    bodySectionOpts,
    relatedHtmlForPage,
    headerSearchFor,
    fontCssFor,
    recordGeneratedList,
    emitSyntheticListPage: async (page: SyntheticListPageInput): Promise<void> => {
      const concept = syntheticConcept(page.title);
      const rootPrefix = rootPrefixFromRel(page.outRel);
      const fontCss = await fontCssFor(concept, rootPrefix, page.fontLang, page.bodyHtml);
      const chrome = headerSearchFor(rootPrefix, { isSearch: false });
      emitPage({
        ...pageEmitBase,
        cwd,
        config,
        outDir,
        outRel: page.outRel,
        concept,
        bodyHtml: page.bodyHtml,
        baseUrl,
        fontCss,
        ...(page.lang !== undefined ? { lang: page.lang } : {}),
        ...(page.localeId !== undefined ? { localeId: page.localeId } : {}),
        showArchiveNav: showArchiveInHeader,
        searchPath: searchNavPath,
        headerSearchHtml: chrome.headerSearchHtml,
        extraHead: chrome.extraHead,
      });
      ctx.builtPages += 1;
      ctx.siteEntries.push({ url: page.outRel, lastmod: undefined, isIndex: false });
      if (page.recordList && page.lang) {
        recordGeneratedList(page.outRel, concept.title, page.lang, page.bodyHtml);
      }
    },
  };

  // Phase A: content pages, glossary terms index, directory indexes
  resetSlidesViewerEmitCache();
  const directoryIndexBundleRows = await emitContentPages(ctx);
  // Phase A2: configured Strict-CSP slide decks (build.viewer.slides.decks)
  const authoredOutRels = new Set(ctx.siteEntries.map((entry) => entry.url));
  const emittedSlideDecks = await emitConfiguredSlideDecks({
    cwd,
    outDir,
    config,
    authoredOutRels,
  });
  for (const deck of emittedSlideDecks) {
    ctx.builtPages += 1;
    ctx.siteEntries.push({ url: deck.outRel, lastmod: undefined, isIndex: false });
    process.stdout.write(`[sorane] slides: ${deck.slideCount} slide(s) → ${deck.outRel}\n`);
  }
  // Phase B & B2: default and locale index pages
  await emitIndexPages(ctx);
  // Phase C: derived blog pagination, archives, tags, and topic pages
  const topicPages = await emitDerivedBlogAndTopicPages(ctx);
  // Phase D: WebPub / spec-suite 3-column Book Reader mounts (before sitemap & search index)
  const webpubMounts = emitWebPubPublications(ctx);
  const webpubSearchChunks = webpubMounts.flatMap((m) => m.searchChunks);
  // Feeds, robots, sitemap, ODRL/TDMRep, catalogs, OKF/OKFC bundles, contact assets
  const { webmcpPacks, siteIr } = await emitSiteFeedsAndCatalogs(ctx, directoryIndexBundleRows);

  emitThemeAssets({
    cwd,
    outDir,
    markStylesheet,
    hasGovXmlViewerPages,
    designSystemStylesheet,
    designSystemCss: designSystemCss ?? undefined,
    hasAnyDisclosure,
  });

  emitDiagramAssets({
    cwd,
    outDir,
    config: diagramConfig,
    contentHasMermaid: bodiesHaveMermaidFences(parsed.map((page) => page.concept.body)),
    onProgress: (message) => process.stdout.write(`[sorane] ${message}\n`),
  });

  // 404.html
  await emitNotFoundPage(ctx);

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
    siteMetadata: {
      title: config.site.title,
      baseUrl: config.site.base_url,
      copyrightHolder: config.site.copyright_holder,
      license: config.site.license,
    },
    skipC2pa: opts.skipC2pa,
    inlineImages,
    usagePolicy: siteUsagePolicy.enabled ? siteUsagePolicy.site : undefined,
    usagePolicyBySource: usagePolicyBySource.size > 0 ? usagePolicyBySource : undefined,
    onWarning: (message) => process.stderr.write(`[sorane] ${message}\n`),
    onProgress: (message) => process.stdout.write(`[sorane] ${message}\n`),
  });
  if (faqData) emitFaqData(outDir, faqData);

  const contactPageUrl =
    baseUrl && contact?.page
      ? `${baseUrl.replace(/\/$/, "")}/${contact.page.replace(/^\/+/, "")}`
      : undefined;
  const preferredLanguages = i18n.enabled
    ? [i18n.defaultLang, ...Object.values(i18n.locales).map((l) => l.lang)]
    : config.site.lang
      ? [config.site.lang]
      : [];
  const emittedSecTxt = emitSecurityTxt({
    outDir,
    securityTxt: security.security_txt,
    baseUrl,
    organizationEmail: config.site.contact?.email,
    contactPageUrl,
    preferredLanguages,
  });
  if (emittedSecTxt) {
    process.stdout.write("[sorane] security.txt → .well-known/security.txt\n");
  }

  const redirectOpts = redirectValidationOptions(config);
  const redirectFindings = [
    ...validateRedirectConfigRules(config.build.redirects, redirectOpts),
    ...parsed.flatMap((p) => validateRedirectFrontmatter(p.concept.frontmatter, redirectOpts)),
  ].filter((f) => f.severity === "error");
  if (redirectFindings.length > 0) {
    throw new Error(`unsafe redirect rule: ${redirectFindings[0]!.message}`);
  }
  const { rules: redirectRules } = collectAllRedirectRules(parsed, config, i18n);
  if (redirectRules.length > 0) {
    writeFileSync(join(outDir, "_redirects"), formatRedirectsFile(redirectRules), "utf8");
    process.stdout.write(`[sorane] redirects: ${redirectRules.length} rule(s) → _redirects\n`);
  }

  const computedPathPolicies = collectPathPolicyHeaders({
    siteUsagePolicy,
    pagePolicyEntries,
    baseUrl,
  });

  emitSiteSecurityHeaders({
    outDir,
    staticDirName,
    baseUrl,
    security,
    siteUsagePolicy,
    computedPathPolicies,
    siteTdmReservation,
    siteTdmPolicy,
    siteContentSignal,
    googleAnalyticsScriptHash: analytics?.scriptHash,
    websubHub: config.site.websub_hub,
    viewerPagePaths,
    emittedStrictViewer,
    hasSameOriginStrictEmbed: ctx.hasSameOriginStrictEmbed,
    emittedXmlSchemas,
    contact,
    onProgress: (message) => process.stdout.write(`[sorane] ${message}\n`),
  });

  await emitSiteSearchAssets(ctx, topicPages, webmcpPacks, webpubSearchChunks, siteIr);

  injectSiteSubresourceIntegrity(outDir);

  if (pwa) emitPwaAssets(outDir, config, searchPageRel ? [searchPageRel] : []);
  return {
    pages: ctx.builtPages,
    errors: 0,
    durationMs: performance.now() - startedAt,
    ...(computedPathPolicies.length > 0 ? { pathPolicies: computedPathPolicies } : {}),
  };
}
