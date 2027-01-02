import type { OkfConcept } from "@sorane/okf";
import { deriveTrustTier, resolveEffectiveType } from "@sorane/okf";
import type { TranslationEntry } from "../config/i18n.ts";
import type { OrganizationKind } from "./findability.ts";
import { parseAiDisclosure } from "./ai-disclosure.ts";
import {
  isDatasetCatalogEntry,
  resolveCatalogCreativeWorkType,
} from "./creative-work-type.ts";
import {
  parseDistributions,
  parsePublisher,
  resolveDistributionUrl,
  resolveLicenseUrl,
  resolveMediaType,
} from "./open-data.ts";
import { serializeJsonLdScript } from "../render/render.ts";
import { enrichDistributionsFromStaticDir } from "./open-data-package.ts";

export interface CatalogEntry {
  readonly slug: string;
  readonly url: string;
  readonly concept: OkfConcept;
  readonly localeId?: string;
  readonly groupKey?: string;
  readonly lang?: string;
}

export interface CatalogPublisher {
  readonly name: string;
  readonly url?: string;
  readonly type?: OrganizationKind;
}

export interface BuildCatalogOptions {
  readonly machineReadable?: boolean;
  readonly docsMode?: boolean;
  readonly publisher?: CatalogPublisher;
  readonly translationMap?: ReadonlyMap<string, ReadonlyMap<string, TranslationEntry>>;
  readonly usageInfoUrl?: string;
  readonly pageUsageInfoUrl?: (entry: CatalogEntry) => string | undefined;
  readonly staticDir?: string;
  readonly autoDistributionMeta?: boolean;
}

function markdownDistribution(pageUrl: string): Record<string, unknown> {
  return {
    "@type": "DataDownload",
    encodingFormat: "text/markdown",
    contentUrl: pageUrl.replace(/\.html$/, ".md"),
  };
}

function applyAiDisclosure(
  target: Record<string, unknown>,
  concept: OkfConcept,
  machineReadable: boolean,
): void {
  const disclosure = machineReadable ? parseAiDisclosure(concept.frontmatter) : null;
  if (!disclosure) return;
  target.digitalSourceType = disclosure.digitalSourceType;
  if (disclosure.systems?.length) {
    const kw = (target.keywords as string[] | undefined) ?? [];
    target.keywords = [
      ...kw,
      ...disclosure.systems.map((s) => `ai-system:${s.name}`),
    ];
  }
}

/** OKF v0.3 trust / lifecycle signals as catalog keywords (+ dateModified from generated). */
function applyOkfTrustSignals(
  target: Record<string, unknown>,
  concept: OkfConcept,
): void {
  const kw = (target.keywords as string[] | undefined) ?? [];
  const extra: string[] = [];
  if (concept.status) extra.push(`status:${concept.status}`);
  if (concept.superseded_by) extra.push(`superseded_by:${concept.superseded_by}`);
  if (concept.stale_after) extra.push(`stale_after:${concept.stale_after}`);
  const tier = deriveTrustTier(concept.verified, concept.generated);
  if (tier !== "unverified") extra.push(`trust:${tier}`);
  if (concept.generated?.by) extra.push(`generated_by:${concept.generated.by}`);
  if (extra.length > 0) {
    target.keywords = [...kw, ...extra];
  }
  if (!target.dateModified && concept.generated?.at) {
    target.dateModified = concept.generated.at;
  }
  if (concept.sources && concept.sources.length > 0) {
    target.citation = concept.sources.map((s) => {
      const node: Record<string, unknown> = {
        "@type": "CreativeWork",
        url: s.resource,
      };
      if (s.title) node.name = s.title;
      if (s.author) node.author = s.author;
      return node;
    });
  }
}

function buildDatasetNode(
  e: CatalogEntry,
  machineReadable: boolean,
  baseUrl: string,
  translationMap?: ReadonlyMap<string, ReadonlyMap<string, TranslationEntry>>,
  opts?: { readonly staticDir?: string; readonly autoDistributionMeta?: boolean },
): Record<string, unknown> {
  const concept = e.concept;
  const dataset: Record<string, unknown> = {
    "@type": "Dataset",
    "@id": e.url,
    name: concept.title,
    keywords: [resolveEffectiveType(concept.type, concept.profile), ...(concept.tags ?? [])],
  };
  if (concept.description) dataset.description = concept.description;
  if (concept.timestamp) dataset.dateModified = concept.timestamp;
  if (concept.resource) dataset.url = concept.resource;

  const identifier = concept.frontmatter.identifier;
  if (typeof identifier === "string" && identifier.length > 0) {
    dataset.identifier = identifier;
  }
  const language = concept.frontmatter.language;
  if (typeof language === "string" && language.length > 0) {
    dataset.inLanguage = language;
  }
  const theme = concept.frontmatter.theme;
  if (typeof theme === "string" && theme.length > 0) {
    const kw = (dataset.keywords as string[]) ?? [];
    dataset.keywords = [...kw, `theme:${theme}`];
  }

  const licenseRaw = concept.frontmatter.license;
  if (typeof licenseRaw === "string" && licenseRaw.length > 0) {
    dataset.license = resolveLicenseUrl(licenseRaw);
  }

  const publisher = parsePublisher(concept.frontmatter.publisher);
  if (publisher) {
    const org: Record<string, unknown> = {
      "@type": "Organization",
      name: publisher.name,
    };
    if (publisher.url) org.url = publisher.url;
    dataset.publisher = org;
  }

  const rawDistributions = parseDistributions(concept.frontmatter.distributions);
  const distributions =
    opts?.staticDir && opts.autoDistributionMeta !== false
      ? enrichDistributionsFromStaticDir(rawDistributions, opts.staticDir)
      : rawDistributions;
  const downloads: Record<string, unknown>[] = distributions.map((d) => {
    const contentUrl = resolveDistributionUrl(d.accessURL, "", e.url);
    const node: Record<string, unknown> = {
      "@type": "DataDownload",
      name: d.title,
      encodingFormat: resolveMediaType(d.format),
      contentUrl,
    };
    if (d.byteSize !== undefined) node.contentSize = d.byteSize;
    return node;
  });
  downloads.push(markdownDistribution(e.url));
  dataset.distribution = downloads;

  applyAiDisclosure(dataset, concept, machineReadable);
  applyOkfTrustSignals(dataset, concept);
  applyTranslationLinks(dataset, e, baseUrl, translationMap);
  return dataset;
}

function catalogAbsoluteUrl(baseUrl: string, relOrAbs: string): string {
  if (/^https?:\/\//i.test(relOrAbs)) return relOrAbs;
  if (baseUrl.length === 0) return relOrAbs;
  return `${baseUrl.replace(/\/$/, "")}/${relOrAbs.replace(/^\//, "")}`;
}

function applyTranslationLinks(
  node: Record<string, unknown>,
  e: CatalogEntry,
  baseUrl: string,
  translationMap?: ReadonlyMap<string, ReadonlyMap<string, TranslationEntry>>,
): void {
  if (e.lang) node.inLanguage = e.lang;
  if (!translationMap || !e.groupKey || !e.localeId) return;
  const group = translationMap.get(e.groupKey);
  if (!group || group.size < 2) return;

  const siblings: Record<string, unknown>[] = [];
  for (const [localeId, entry] of group) {
    if (localeId === e.localeId) continue;
    siblings.push({
      "@type": "CreativeWork",
      "@id": catalogAbsoluteUrl(baseUrl, entry.outRel),
      inLanguage: entry.lang,
      name: entry.parsed.concept.title,
    });
  }
  if (siblings.length > 0) node.workTranslation = siblings;
}

function buildCreativeWorkNode(
  e: CatalogEntry,
  docsMode: boolean,
  machineReadable: boolean,
  baseUrl: string,
  translationMap?: ReadonlyMap<string, ReadonlyMap<string, TranslationEntry>>,
): Record<string, unknown> {
  const workType = resolveCatalogCreativeWorkType(e.concept, docsMode);
  const node: Record<string, unknown> = {
    "@type": workType,
    "@id": e.url,
    name: e.concept.title,
    keywords: [
      resolveEffectiveType(e.concept.type, e.concept.profile),
      ...(e.concept.tags ?? []),
    ],
    distribution: [markdownDistribution(e.url)],
  };
  if (e.concept.description) node.description = e.concept.description;
  if (e.concept.timestamp) node.dateModified = e.concept.timestamp;
  if (e.concept.resource) node.url = e.concept.resource;
  applyAiDisclosure(node, e.concept, machineReadable);
  applyOkfTrustSignals(node, e.concept);
  applyTranslationLinks(node, e, baseUrl, translationMap);
  return node;
}

export function buildCatalogJsonLd(
  entries: readonly CatalogEntry[],
  siteTitle: string,
  baseUrl: string,
  opts?: BuildCatalogOptions,
): string {
  const machineReadable = opts?.machineReadable !== false;
  const docsMode = opts?.docsMode === true;

  const datasets: Record<string, unknown>[] = [];
  const hasPart: Record<string, unknown>[] = [];

  const translationMap = opts?.translationMap;
  for (const e of entries) {
    const entryUsageInfo = opts?.pageUsageInfoUrl?.(e) ?? opts?.usageInfoUrl;
    if (isDatasetCatalogEntry(e.concept)) {
      const node = buildDatasetNode(e, machineReadable, baseUrl, translationMap, {
        staticDir: opts?.staticDir,
        autoDistributionMeta: opts?.autoDistributionMeta,
      });
      if (entryUsageInfo) node.usageInfo = entryUsageInfo;
      datasets.push(node);
    } else {
      const effective = resolveEffectiveType(e.concept.type, e.concept.profile);
      if (effective === "index") continue;
      const node = buildCreativeWorkNode(e, docsMode, machineReadable, baseUrl, translationMap);
      if (entryUsageInfo) node.usageInfo = entryUsageInfo;
      hasPart.push(node);
    }
  }

  const catalog: Record<string, unknown> = {
    "@context": {
      "@vocab": "https://schema.org/",
      dcat: "http://www.w3.org/ns/dcat#",
    },
    "@type": "DataCatalog",
    name: siteTitle,
    url: baseUrl.length > 0 ? baseUrl : undefined,
  };
  if (opts?.usageInfoUrl) catalog.usageInfo = opts.usageInfoUrl;

  if (opts?.publisher) {
    const org: Record<string, unknown> = {
      "@type": opts.publisher.type ?? "Organization",
      name: opts.publisher.name,
    };
    if (opts.publisher.url) org.url = opts.publisher.url;
    catalog.publisher = org;
  }

  if (datasets.length > 0) catalog.dataset = datasets;
  if (hasPart.length > 0) catalog.hasPart = hasPart;

  return JSON.stringify(catalog, null, 2) + "\n";
}

/** Per-page Dataset JSON-LD (`<script>` HTML). */
export function buildDatasetPageJsonLd(
  entry: CatalogEntry,
  machineReadable = true,
): string {
  const node = buildDatasetNode(entry, machineReadable, "", undefined);
  node["@context"] = "https://schema.org";
  return serializeJsonLdScript(node);
}
