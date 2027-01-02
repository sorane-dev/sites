import type { OkfConcept, ParsedConcept } from "@sorane/okf";
import { resolveEffectiveType } from "@sorane/okf";
import type { resolveAiDisclosureFlags } from "../opendata/ai-disclosure.ts";
import { parseAiDisclosure } from "../opendata/ai-disclosure.ts";
import type { loadAssetProvenance } from "../opendata/asset-provenance.ts";
import type {
  AiAnswerConfig,
  FeaturedMode,
  resolveSecurityConfig,
  resolveWebMcpConfig,
  SoraneConfig,
  WebMcpConfig,
} from "../config/config.ts";
import type { resolveContact } from "../web/contact.ts";
import type { DiagramRenderMeta } from "../diagrams/diagram-meta.ts";
import { emptyDiagramMeta } from "../diagrams/diagram-meta.ts";
import { renderBodySectionForConfig, type BodySectionOptions } from "../diagrams/render-body-section.ts";
import type { resolveDocsNav } from "../render/docs.ts";
import type { FaqDataEntry } from "../opendata/faq-data.ts";
import type { findabilityFlags, organizationFromSite } from "../opendata/findability.ts";
import type { collectGlossaryReferences } from "../render/glossary-references.ts";
import type { GlossaryTermIndexEntry } from "../render/glossary-term-page.ts";
import type { buildGoogleAnalyticsTag } from "../config/google-analytics.ts";
import type { buildTranslationMap, I18nContext } from "../config/i18n.ts";
import { localeIdFromRelPath, resolvePageLocaleInfo } from "../config/i18n.ts";
import { isNotFoundSource } from "../render/not-found.ts";
import type { resolveBuildOutputs } from "../config/presets.ts";
import { isDraftFrontmatter } from "./preview-banner.ts";
import { isRedirectPage } from "../security/redirects.ts";
import type { resolveSiteLicense } from "../config/site-license.ts";
import type { SiteEntry } from "./site-meta.ts";
import type { loadAndValidateSiteSend } from "../web/sorane-send.ts";
import { extractDescription, isSearchView, sanitizeListDescription, type ArticleListEntry, type ArticleNav } from "../render/ssg.ts";
import type { TopicIndex } from "../render/topics.ts";
import type {
  EffectivePagePolicy,
  PagePolicyEntry,
  resolveSiteUsagePolicy,
  UsagePolicyDirectives,
} from "../opendata/usage-policy.ts";
import type { emitGovXmlViewerAssets, resolveGovXmlViewerConfig } from "../viewer/gov-xml-viewer.ts";
import { isSlideViewerView } from "../viewer/slides-viewer.ts";
import type { EmittedStrictViewerResult } from "../viewer/strict-viewer.ts";
import type { WebMcpListSection } from "../web/webmcp-lists.ts";

export type BuildTopicPage = ReturnType<TopicIndex["pages"]>[number];

export const DEFAULT_LOCALE_ID = "default";

export function slugFromRel(relPath: string): string {
  const base = relPath.replace(/\\/g, "/").split("/").pop() ?? relPath;
  return base.replace(/\.md$/i, "");
}

export function isIndexPage(p: ParsedConcept): boolean {
  return p.concept.type === "index" || slugFromRel(p.relPath) === "index";
}

export function outHtmlRelForParsed(
  p: ParsedConcept,
  config: SoraneConfig,
  i18n: I18nContext,
): string {
  return resolvePageLocaleInfo(p, config, i18n).outRel;
}

export function isSystemPage(concept: ParsedConcept["concept"]): boolean {
  return concept.frontmatter.isSystem === true;
}

export function isBlogArticle(concept: ParsedConcept["concept"], relPath: string): boolean {
  return (
    resolveEffectiveType(concept.type, concept.profile) === "article" &&
    !isSystemPage(concept) &&
    !isNotFoundSource(relPath) &&
    !isSearchView(concept.frontmatter) &&
    !isSlideViewerView(concept.frontmatter) &&
    !isRedirectPage(concept.frontmatter) &&
    concept.frontmatter.excludeFromList !== true
  );
}

export function includePageInBuild(
  concept: ParsedConcept["concept"],
  includeDrafts: boolean,
): boolean {
  if (!includeDrafts && isDraftFrontmatter(concept.frontmatter)) return false;
  return true;
}

export function frontmatterString(
  frontmatter: Record<string, unknown>,
  key: string,
): string | undefined {
  const v = frontmatter[key];
  return typeof v === "string" && v.length > 0 ? v : undefined;
}

/** index.md 本文がタイトルと同じ見出しだけなら intro を出さない。 */
export async function introHtmlFromBodyWithMeta(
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

export function syntheticConcept(title: string, description?: string): OkfConcept {
  return {
    type: "index",
    title,
    body: "",
    frontmatter: {},
    warnings: [],
    description,
  };
}

export function localeBlogPathPrefix(localeId: string, i18n: I18nContext): string {
  if (localeId === DEFAULT_LOCALE_ID) return "";
  return `${i18n.locales[localeId]!.path_prefix}/`;
}

export function articleSummariesForLocale(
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

export function articleNavFor(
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

export interface CatalogInput {
  readonly slug: string;
  readonly url: string;
  readonly concept: ParsedConcept["concept"];
  readonly localeId: string;
  readonly groupKey: string;
  readonly lang: string;
}

export interface GeneratedListEntry {
  readonly outRel: string;
  readonly title: string;
  readonly lang: string;
  readonly toolSections: WebMcpListSection[];
}

export interface DirectoryIndexBundleRow {
  readonly path: string;
  readonly content: string;
}

export interface BlogBuildOptions {
  readonly page_size: number;
  readonly index_archive_limit: number;
  readonly featured_mode: FeaturedMode;
  readonly excerpt_length: number;
  readonly show_list_descriptions: boolean;
  readonly archives: boolean;
  readonly tags: boolean;
}

export interface PageEmitBase {
  readonly previewMode: boolean;
  readonly markStylesheet?: string;
  readonly designSystemStylesheet?: string;
  readonly pwa?: SoraneConfig["build"]["pwa"];
  readonly analytics?: ReturnType<typeof buildGoogleAnalyticsTag>;
  readonly dcatCatalogLinks?: { readonly jsonld: boolean; readonly turtle: boolean };
  readonly usagePolicyMeta?: {
    readonly tdmReservation?: 0 | 1;
    readonly tdmPolicy?: string;
    readonly odrlHref?: string;
  };
  readonly usagePolicyFooterHtml?: string;
}

export interface SyntheticListPageInput {
  readonly outRel: string;
  readonly title: string;
  readonly bodyHtml: string;
  readonly fontLang: string;
  readonly lang?: string;
  readonly localeId?: string;
  readonly recordList?: boolean;
}

export interface BuildContext {
  readonly cwd: string;
  readonly config: SoraneConfig;
  readonly contentDir: string;
  readonly outDir: string;
  readonly staticDirName: string;
  readonly staticSrc: string;
  readonly staticDirForMeta?: string;
  readonly baseUrl: string;
  readonly includeDrafts: boolean;
  readonly previewMode: boolean;
  readonly buildOutputs: ReturnType<typeof resolveBuildOutputs>;
  readonly i18n: I18nContext;
  readonly translationMap: ReturnType<typeof buildTranslationMap>;
  readonly parsed: readonly ParsedConcept[];
  readonly contentPages: readonly ParsedConcept[];
  readonly reservedFiles: readonly { readonly rel: string; readonly source: string }[];
  readonly indexParsed?: ParsedConcept;
  readonly articleSummaries: readonly ArticleListEntry[];
  readonly parsedByHref: ReadonlyMap<string, ParsedConcept>;
  readonly docsNav: ReturnType<typeof resolveDocsNav>;
  readonly docsMode: boolean;
  readonly docsIndexLayout: "hub" | "landing";
  readonly docsHrefSet: ReadonlySet<string>;
  readonly blogOpts: BlogBuildOptions;
  readonly siteOrganization: ReturnType<typeof organizationFromSite>;
  readonly siteLicense: ReturnType<typeof resolveSiteLicense>;
  readonly siteLicenseUrl?: string;
  readonly siteUsagePolicy: ReturnType<typeof resolveSiteUsagePolicy>;
  readonly siteOdrlHref?: string;
  readonly sitePolicyUri?: string;
  readonly siteTdmReservation?: 0 | 1;
  readonly siteTdmPolicy?: string;
  readonly siteContentSignal?: string;
  readonly siteFindability: ReturnType<typeof findabilityFlags>;
  readonly siteAiFlags: ReturnType<typeof resolveAiDisclosureFlags>;
  readonly siteSend: ReturnType<typeof loadAndValidateSiteSend>;
  readonly contact: ReturnType<typeof resolveContact>;
  readonly dcatCatalogEnabled: boolean;
  readonly dcatTurtleEnabled: boolean;
  readonly dcatCatalogLinks?: { readonly jsonld: boolean; readonly turtle: boolean };
  readonly autoDistributionMeta: boolean;
  readonly datapackageEnabled: boolean;
  readonly csvwEnabled: boolean;
  readonly diagramConfig: NonNullable<SoraneConfig["build"]["diagrams"]>;
  readonly security: ReturnType<typeof resolveSecurityConfig>;
  readonly pageEmitBase: PageEmitBase;
  readonly pwa?: SoraneConfig["build"]["pwa"];
  readonly webmcp: WebMcpConfig | boolean | undefined;
  readonly webmcpFeatures: ReturnType<typeof resolveWebMcpConfig>;
  readonly webmcpEnabled: boolean;
  readonly aiAnswer: AiAnswerConfig | boolean | undefined;
  readonly searchHeadOptions: {
    readonly offlineServiceWorker: boolean;
    readonly webmcp: WebMcpConfig | boolean | undefined;
    readonly lang: string;
  };
  readonly searchPageRel?: string;
  readonly headerSearchEnabled: boolean;
  readonly searchPackageAvailable: boolean;
  readonly searchNavPath?: string;
  readonly showArchiveInHeader: boolean;
  readonly sourceToUrl: ReadonlyMap<string, string>;
  readonly govXmlViewerConfig: ReturnType<typeof resolveGovXmlViewerConfig>;
  readonly govXmlViewerEmitted?: ReturnType<typeof emitGovXmlViewerAssets>;
  readonly emittedStrictViewer?: EmittedStrictViewerResult;
  readonly sendReceiptVerifierRel?: string;
  readonly glossary: ReturnType<typeof collectGlossaryReferences>;
  readonly assetProvenance: ReturnType<typeof loadAssetProvenance>;
  readonly topics?: TopicIndex;
  readonly faqData?: FaqDataEntry[];

  // Mutable accumulators across build phases
  builtPages: number;
  contactRendered: boolean;
  hasSameOriginStrictEmbed: boolean;
  readonly viewerPagePaths: string[];
  readonly siteEntries: SiteEntry[];
  readonly catalogInputs: CatalogInput[];
  readonly pagePolicyEntries: PagePolicyEntry[];
  readonly pagePolicyByUrl: Map<string, { slug: string; effective: EffectivePagePolicy }>;
  readonly usagePolicyBySource: Map<string, UsagePolicyDirectives>;
  readonly glossaryTermEntries: GlossaryTermIndexEntry[];
  readonly generatedLists: GeneratedListEntry[];

  // Shared phase helpers bound to build configuration
  readonly bodySectionOpts: (rootPrefix: string) => BodySectionOptions;
  readonly relatedHtmlForPage: (
    concept: OkfConcept,
    outRel: string,
    pageLang: string,
    includeSectionPeers: boolean,
  ) => string;
  readonly headerSearchFor: (
    rootPrefix: string,
    page: { readonly docsLayout?: boolean; readonly isSearch?: boolean },
  ) => { readonly headerSearchHtml?: string; readonly extraHead?: string[] };
  readonly fontCssFor: (
    concept: ParsedConcept["concept"],
    rootPrefix: string,
    pageLang: string,
    renderedHtml?: string,
  ) => Promise<string | undefined>;
  readonly recordGeneratedList: (
    outRel: string,
    title: string,
    lang: string,
    html: string,
  ) => void;
  readonly emitSyntheticListPage: (page: SyntheticListPageInput) => Promise<void>;
}
