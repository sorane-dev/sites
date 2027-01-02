import { dirname, relative } from "node:path";
import type { OkfConcept } from "@sorane/okf";
import { deriveTrustTier, isStale } from "@sorane/okf";
import type { AiDisclosure } from "../opendata/ai-disclosure.ts";
import { aiDisclosureJsonLdFields, buildCompactAiBadgeHtml } from "../opendata/ai-disclosure.ts";
import {
  buildOrganizationNode,
  creativeWorkFindabilityFields,
  type OrganizationSpec,
} from "../opendata/findability.ts";
import {
  associatedMediaJsonLdFields,
  type AssociatedMediaItem,
} from "../opendata/associated-media.ts";
import type { DiagramsConfig, SearchConfig } from "../config/config.ts";
import { resolveAiAnswerConfig, resolveWebMcpConfig } from "../config/config.ts";
import {
  renderBodySection,
  renderBodySectionForConfig,
  type BodySectionOptions,
} from "../diagrams/render-body-section.ts";
import type { DiagramRenderMeta } from "../diagrams/diagram-meta.ts";
import { searchFacetOptionsHtml, searchSourceFacetOptionsHtml } from "./search-facets.ts";
import { decodeHtmlEntities } from "../security/html-escape.ts";
import { escapeHtml, serializeJsonLdScript, stripDuplicateTitleHeading } from "./render.ts";
import { isSafeUrl } from "../security/safe-url.ts";
import { ogLocaleFromLang } from "./og-meta.ts";
import { siteLabels, type SiteLabels } from "../config/site-labels.ts";
import { parseRevisionHistory, revisionHistoryHtml } from "./revision-history.ts";
import { siteLicenseFooterMeta, type ResolvedSiteLicense } from "../config/site-license.ts";
import {
  parsePublicationMeta,
  renderPublicationHeroHtml,
  renderPublicationSectionsHtml,
} from "../publications/publication-landing.ts";

export function extractDescription(body: string, maxLen = 200): string | null {
  const lines = body.split(/\r?\n/);
  const para: string[] = [];
  let inFence = false;
  for (const raw of lines) {
    const line = raw.trim();
    if (/^(```|~~~)/.test(line)) {
      inFence = !inFence;
      continue;
    }
    if (inFence) continue;
    if (line.length === 0) {
      if (para.length > 0) break;
      continue;
    }
    if (/^(#{1,6}\s|[-*+]\s|\d+\.\s|>|\||={3,}|-{3,}|<)/.test(line)) {
      if (para.length > 0) break;
      continue;
    }
    para.push(line);
  }
  if (para.length === 0) return null;
  const text = stripMarkdownLinksAndImages(para.join(" "))
    .replace(/[*_`]+/g, "")
    .replace(/\s+/g, " ")
    .trim();
  if (text.length === 0) return null;
  if (text.length <= maxLen) return text;
  return text.slice(0, maxLen).replace(/\s+\S*$/, "") + "…";
}

function stripMarkdownLinksAndImages(input: string): string {
  let out = "";
  let i = 0;
  while (i < input.length) {
    const isImage = input[i] === "!" && input[i + 1] === "[";
    if (isImage || input[i] === "[") {
      const labelStart = isImage ? i + 2 : i + 1;
      const closeBracket = input.indexOf("]", labelStart);
      if (closeBracket === -1) {
        out += input.slice(i);
        break;
      }
      if (input[closeBracket + 1] === "(") {
        const closeParen = input.indexOf(")", closeBracket + 2);
        if (closeParen === -1) {
          out += input.slice(i);
          break;
        }
        if (!isImage) out += input.slice(labelStart, closeBracket);
        i = closeParen + 1;
        continue;
      }
    }
    out += input[i]!;
    i += 1;
  }
  return out;
}

function stripHtmlTags(input: string): string {
  let out = "";
  let i = 0;
  while (i < input.length) {
    const lt = input.indexOf("<", i);
    if (lt === -1) {
      out += input.slice(i);
      break;
    }
    const gt = input.indexOf(">", lt + 1);
    if (gt === -1) {
      out += input.slice(i);
      break;
    }
    out += input.slice(i, lt);
    i = gt + 1;
  }
  return out;
}

/** リスト用 description の HTML タグ・エスケープ残骸を除去する。 */
export function sanitizeListDescription(text: string, maxLen = 200): string {
  const t = decodeHtmlEntities(stripHtmlTags(text.replace(/\\</g, "<")))
    .replace(/\s+/g, " ")
    .trim();
  if (t.length <= maxLen) return t;
  return t.slice(0, maxLen).replace(/\s+\S*$/, "") + "…";
}

export function renderFeaturedExcerpt(concept: OkfConcept, excerptLength: number): string {
  const text =
    concept.description ??
    extractDescription(concept.body, excerptLength) ??
    extractDescription(concept.body);
  if (!text) return "";
  return `<p>${escapeHtml(text)}</p>`;
}

export { buildWebSiteJsonLd } from "../opendata/findability.ts";
export type { OrganizationSpec } from "../opendata/findability.ts";

export interface PageShellOptions {
  readonly title: string;
  readonly siteTitle: string;
  readonly bodyHtml: string;
  readonly rootPrefix: string;
  readonly description?: string;
  readonly canonicalUrl?: string;
  readonly machineSources?: ReadonlyArray<{ href: string; type: string }>;
  readonly lang?: string;
  readonly hreflangAlternates?: ReadonlyArray<{ readonly hreflang: string; readonly href: string }>;
  readonly ogLocaleAlternates?: readonly string[];
  readonly extraHead?: ReadonlyArray<string>;
  readonly feedPath?: string;
  readonly showArchiveNav?: boolean;
  readonly searchPath?: string;
  readonly pageKind?: "website" | "article";
  readonly docsLayout?: boolean;
  readonly bookLayout?: boolean;
  readonly docsSidebarHtml?: string;
  readonly headerSearchHtml?: string;
  readonly ogImageUrl?: string;
  readonly faviconUrl?: string;
  readonly emergencyBannerHtml?: string;
  readonly siteFooterInfoHtml?: string;
  readonly siteLicense?: ResolvedSiteLicense;
  readonly dcatCatalogLinks?: { readonly jsonld?: boolean; readonly turtle?: boolean };
  readonly usagePolicyMeta?: {
    readonly tdmReservation?: 0 | 1;
    readonly tdmPolicy?: string;
    readonly odrlHref?: string;
  };
  readonly usagePolicyFooterHtml?: string;
}

export interface ArticleListEntry {
  readonly title: string;
  readonly href: string;
  readonly timestamp?: string;
  readonly updated?: string;
  readonly author?: string;
  readonly description?: string;
  readonly tags?: readonly string[];
  readonly aiDisclosure?: AiDisclosure;
}

export interface ArticleNav {
  readonly prev?: { href: string; title: string };
  readonly next?: { href: string; title: string };
}

export interface BlogIndexOptions {
  readonly siteTitle: string;
  readonly description?: string;
  /** false のとき blog-header の h1 を出さない（site-header と重複させない） */
  readonly showHeaderTitle?: boolean;
  readonly profileUrl?: string;
  readonly githubUrl?: string;
  readonly introHtml?: string;
  readonly latestArticle?: {
    readonly title: string;
    readonly href: string;
    readonly timestamp?: string;
    readonly updated?: string;
    readonly author?: string;
    readonly bodyHtml: string;
    readonly aiDisclosure?: AiDisclosure;
  };
  readonly articles: readonly ArticleListEntry[];
  readonly archiveLimit?: number;
  readonly showListDescriptions?: boolean;
  readonly lang?: string;
  readonly labels?: SiteLabels;
  readonly showOnLists?: boolean;
  readonly listRootPrefix?: string;
  /** トップのアーカイブ欄から続きの一覧へ（例: page/2.html） */
  readonly moreArticlesHref?: string;
  /** 年別アーカイブ index への相対 URL */
  readonly yearArchiveHref?: string;
}

export function buildPage(opts: PageShellOptions): string {
  const titleEsc = escapeHtml(opts.title);
  const head: string[] = [
    '<meta charset="utf-8">',
    '<meta name="viewport" content="width=device-width,initial-scale=1">',
    `<title>${titleEsc}</title>`,
  ];
  if (opts.description) {
    const d = escapeHtml(opts.description);
    head.push(`<meta name="description" content="${d}">`);
    head.push(`<meta property="og:description" content="${d}">`);
  }
  const ogType = opts.pageKind === "website" ? "website" : "article";
  const safeRootPrefix = escapeHtml(opts.rootPrefix);
  head.push(
    `<meta property="og:title" content="${titleEsc}">`,
    `<meta property="og:type" content="${ogType}">`,
    `<meta property="og:site_name" content="${escapeHtml(opts.siteTitle)}">`,
    `<link rel="stylesheet" href="${safeRootPrefix}assets/main.css">`,
    ...(opts.faviconUrl && isSafeUrl(opts.faviconUrl)
      ? [
          `<link rel="icon" href="${escapeHtml(opts.faviconUrl)}"${(() => {
            const lower = opts.faviconUrl.split("?")[0]?.toLowerCase() ?? "";
            return lower.endsWith(".svg")
              ? ' type="image/svg+xml"'
              : lower.endsWith(".png")
                ? ' type="image/png"'
                : "";
          })()}>`,
        ]
      : []),
    `<link rel="alternate" type="application/ld+json" href="${safeRootPrefix}catalog.jsonld">`,
    `<link rel="help" type="text/plain" href="${safeRootPrefix}llms.txt">`,
  );
  if (opts.dcatCatalogLinks?.jsonld) {
    head.push(
      `<link rel="alternate" type="application/ld+json" title="DCAT Catalog" href="${safeRootPrefix}catalog-dcat.jsonld">`,
    );
  }
  if (opts.dcatCatalogLinks?.turtle) {
    head.push(
      `<link rel="alternate" type="text/turtle" title="DCAT Catalog (Turtle)" href="${safeRootPrefix}catalog-dcat.ttl">`,
    );
  }
  if (opts.usagePolicyMeta) {
    if (opts.usagePolicyMeta.tdmReservation === 0 || opts.usagePolicyMeta.tdmReservation === 1) {
      head.push(`<meta name="tdm-reservation" content="${opts.usagePolicyMeta.tdmReservation}">`);
    }
    if (opts.usagePolicyMeta.tdmPolicy) {
      head.push(`<meta name="tdm-policy" content="${escapeHtml(opts.usagePolicyMeta.tdmPolicy)}">`);
    }
    if (opts.usagePolicyMeta.odrlHref) {
      const rawHref = opts.usagePolicyMeta.odrlHref.trim();
      const odrlHref = /^(?:https?:\/\/|\/|\.\/|\.\.\/)/i.test(rawHref)
        ? rawHref
        : `${opts.rootPrefix}${rawHref}`;
      if (isSafeUrl(odrlHref)) {
        head.push(
          `<link rel="describedby" type="application/ld+json" href="${escapeHtml(odrlHref)}">`,
        );
      }
    }
  }
  if (opts.canonicalUrl) {
    const u = escapeHtml(opts.canonicalUrl);
    head.push(`<link rel="canonical" href="${u}">`);
    head.push(`<meta property="og:url" content="${u}">`);
  }
  const lang = opts.lang ?? "ja";
  head.push(`<meta property="og:locale" content="${escapeHtml(ogLocaleFromLang(lang))}">`);
  if (opts.ogLocaleAlternates) {
    for (const alt of opts.ogLocaleAlternates) {
      head.push(`<meta property="og:locale:alternate" content="${escapeHtml(alt)}">`);
    }
  }
  if (opts.hreflangAlternates) {
    for (const alt of opts.hreflangAlternates) {
      head.push(
        `<link rel="alternate" hreflang="${escapeHtml(alt.hreflang)}" href="${escapeHtml(alt.href)}">`,
      );
    }
  }
  if (opts.ogImageUrl) {
    const img = escapeHtml(opts.ogImageUrl);
    head.push(`<meta property="og:image" content="${img}">`);
    head.push(`<meta name="twitter:card" content="summary_large_image">`);
    head.push(`<meta name="twitter:image" content="${img}">`);
  } else {
    head.push(`<meta name="twitter:card" content="summary">`);
  }
  head.push(`<meta name="twitter:title" content="${titleEsc}">`);
  if (opts.description) {
    head.push(`<meta name="twitter:description" content="${escapeHtml(opts.description)}">`);
  }
  if (opts.machineSources) {
    for (const s of opts.machineSources) {
      head.push(`<link rel="alternate" type="${escapeHtml(s.type)}" href="${escapeHtml(s.href)}">`);
    }
  }
  if (opts.feedPath) {
    head.push(
      `<link rel="alternate" type="application/atom+xml" title="${escapeHtml(opts.siteTitle)}" href="${escapeHtml(opts.rootPrefix + opts.feedPath)}">`,
    );
  }
  if (opts.extraHead) head.push(...opts.extraHead);
  const labels = siteLabels(lang);
  const home = `${opts.rootPrefix}index.html`;
  const navParts: string[] = [];
  if (opts.showArchiveNav) {
    navParts.push(
      `<a href="${escapeHtml(`${opts.rootPrefix}archive/index.html`)}">${escapeHtml(labels.yearArchive)}</a>`,
    );
  }
  if (opts.searchPath) {
    navParts.push(
      `<a href="${escapeHtml(opts.rootPrefix + opts.searchPath)}">${escapeHtml(labels.search)}</a>`,
    );
  }
  const nav =
    navParts.length > 0
      ? `<nav class="site-nav" aria-label="サイト">${navParts.join("")}</nav>`
      : "";
  const headerEnd =
    opts.headerSearchHtml || nav
      ? `<div class="site-header-end">\n${opts.headerSearchHtml ?? ""}${nav}\n</div>\n`
      : "";
  const skipLink = `<a href="#main" class="skip-link">${escapeHtml(labels.skipToContent)}</a>\n`;
  const bodyClass = opts.bookLayout
    ? ' class="book-site"'
    : opts.docsLayout
      ? ' class="docs-site"'
      : "";
  let mainBlock = `<main id="main">\n${opts.bodyHtml}\n</main>\n`;
  if (opts.docsLayout && opts.docsSidebarHtml) {
    mainBlock =
      `<div class="docs-layout">\n` +
      `<aside class="docs-sidebar">\n` +
      `<details class="docs-nav-toggle">\n` +
      `<summary>${escapeHtml(labels.docsMenu)}</summary>\n` +
      `${opts.docsSidebarHtml}` +
      `</details>\n` +
      `<div class="docs-sidebar-desktop">\n${opts.docsSidebarHtml}</div>\n` +
      `</aside>\n` +
      `<main id="main" class="docs-main">\n${opts.bodyHtml}\n</main>\n` +
      `</div>\n`;
  }
  const emergencyBlock = opts.emergencyBannerHtml ? `${opts.emergencyBannerHtml}\n` : "";
  const licenseFooter = opts.siteLicense
    ? `${siteLicenseFooterMeta(opts.siteLicense, opts.rootPrefix)}\n`
    : "";
  const policyFooter = opts.usagePolicyFooterHtml ? `${opts.usagePolicyFooterHtml}\n` : "";
  return (
    "<!doctype html>\n" +
    `<html lang="${escapeHtml(lang)}">\n` +
    `<head>\n${head.join("\n")}\n</head>\n` +
    `<body${bodyClass}>\n` +
    `${skipLink}` +
    `${emergencyBlock}` +
    `<header class="site-header">\n` +
    `<a class="site-title" href="${escapeHtml(home)}">${escapeHtml(opts.siteTitle)}</a>\n` +
    `${headerEnd}` +
    `</header>\n` +
    `${mainBlock}` +
    `<footer class="site-footer"><p><a href="${escapeHtml(home)}">${escapeHtml(opts.siteTitle)}</a></p>\n${opts.siteFooterInfoHtml ?? ""}${licenseFooter}${policyFooter}</footer>\n` +
    "</body>\n</html>\n"
  );
}

function formatDate(iso?: string): string | undefined {
  return iso?.slice(0, 10);
}

function articleMetaHtml(opts: {
  timestamp?: string;
  updated?: string;
  author?: string;
  status?: string;
  trustTier?: string;
  supersededBy?: string;
  staleAfter?: string;
  generatedBy?: string;
  lang?: string;
}): string {
  const parts: string[] = [];
  const ja = (opts.lang ?? "ja").toLowerCase().startsWith("ja");
  const date = formatDate(opts.timestamp);
  if (date) {
    parts.push(`<time datetime="${escapeHtml(date)}">${escapeHtml(date)}</time>`);
  }
  const updated = formatDate(opts.updated);
  if (updated && updated !== date) {
    parts.push(
      `<span class="article-updated">更新 <time datetime="${escapeHtml(updated)}">${escapeHtml(updated)}</time></span>`,
    );
  }
  if (opts.author) {
    parts.push(`<span class="article-author">${escapeHtml(opts.author)}</span>`);
  }
  if (opts.status && opts.status !== "stable") {
    const label =
      opts.status === "draft"
        ? ja
          ? "下書き"
          : "draft"
        : opts.status === "deprecated"
          ? ja
            ? "非推奨"
            : "deprecated"
          : opts.status;
    parts.push(
      `<span class="article-status article-status--${escapeHtml(opts.status)}">${escapeHtml(label)}</span>`,
    );
    if (opts.status === "deprecated" && opts.supersededBy) {
      parts.push(
        `<span class="article-superseded-by" title="superseded_by">${ja ? "後継" : "superseded by"}: ${escapeHtml(opts.supersededBy)}</span>`,
      );
    }
  }
  if (opts.trustTier && opts.trustTier !== "unverified") {
    const label =
      opts.trustTier === "human-reviewed"
        ? ja
          ? "人間確認済"
          : "human-reviewed"
        : ja
          ? "機械確認済"
          : "machine-confirmed";
    parts.push(
      `<span class="article-trust article-trust--${escapeHtml(opts.trustTier)}" title="OKF trust tier">${escapeHtml(label)}</span>`,
    );
  }
  if (opts.staleAfter && isStale(opts.staleAfter)) {
    parts.push(
      `<span class="article-stale" title="stale_after ${escapeHtml(opts.staleAfter)}">${ja ? "期限切れ" : "stale"}</span>`,
    );
  }
  if (opts.generatedBy) {
    parts.push(
      `<span class="article-generated" title="generated.by">${escapeHtml(opts.generatedBy)}</span>`,
    );
  }
  if (parts.length === 0) return "";
  return `<p class="article-meta">${parts.join(" · ")}</p>`;
}

function trustMetaFromConcept(concept: OkfConcept, lang?: string) {
  return {
    status: concept.status,
    supersededBy: concept.superseded_by,
    trustTier: deriveTrustTier(concept.verified, concept.generated),
    staleAfter: concept.stale_after,
    generatedBy: concept.generated?.by,
    lang,
  };
}

export function slugifyTag(tag: string): string {
  return tag
    .trim()
    .toLowerCase()
    .replace(/\s+/g, "-")
    .replace(/[^a-z0-9\u3040-\u30ff\u3400-\u9fff-]/gi, "");
}

function tagsHtml(tags: readonly string[] | undefined): string {
  if (!tags || tags.length === 0) return "";
  const items = tags
    .map((t) => {
      const slug = slugifyTag(t);
      return slug
        ? `<a class="article-tag" href="tag/${escapeHtml(slug)}.html">${escapeHtml(t)}</a>`
        : "";
    })
    .filter(Boolean)
    .join(" ");
  if (!items) return "";
  return `<p class="article-tags">${items}</p>`;
}

function articleNavHtml(nav?: ArticleNav): string {
  if (!nav?.prev && !nav?.next) return "";
  const parts: string[] = [];
  if (nav.prev) {
    parts.push(
      `<span class="article-nav-prev"><a href="${escapeHtml(nav.prev.href)}">← ${escapeHtml(nav.prev.title)}</a></span>`,
    );
  }
  if (nav.next) {
    parts.push(
      `<span class="article-nav-next"><a href="${escapeHtml(nav.next.href)}">${escapeHtml(nav.next.title)} →</a></span>`,
    );
  }
  return `<nav class="article-nav" aria-label="記事">${parts.join(" · ")}</nav>`;
}

export type PageCreativeWorkType = "BlogPosting" | "TechArticle" | "FAQPage" | "DefinedTermSet";

export function buildCreativeWorkJsonLd(opts: {
  workType: PageCreativeWorkType;
  title: string;
  description?: string;
  url: string;
  datePublished?: string;
  dateModified?: string;
  author?: string;
  siteTitle: string;
  lang: string;
  aiDisclosure?: AiDisclosure;
  associatedMedia?: readonly AssociatedMediaItem[];
  organization?: OrganizationSpec;
  frontmatter?: Record<string, unknown>;
  licenseUrl?: string;
}): string {
  const isPartOf =
    opts.workType === "BlogPosting"
      ? { "@type": "Blog", name: opts.siteTitle }
      : { "@type": "WebSite", name: opts.siteTitle };

  const data: Record<string, unknown> = {
    "@context": "https://schema.org",
    "@type": opts.workType,
    headline: opts.title,
    name: opts.title,
    url: opts.url,
    inLanguage: opts.lang,
    isPartOf,
  };
  if (opts.description) data.description = opts.description;
  if (opts.datePublished) data.datePublished = opts.datePublished;
  if (opts.dateModified) data.dateModified = opts.dateModified;
  if (opts.author) {
    data.author = { "@type": "Person", name: opts.author };
  }
  if (opts.organization) {
    data.publisher = buildOrganizationNode(opts.organization);
  }
  if (opts.frontmatter) {
    Object.assign(data, creativeWorkFindabilityFields(opts.frontmatter));
  }
  if (opts.aiDisclosure) {
    Object.assign(data, aiDisclosureJsonLdFields(opts.aiDisclosure));
  }
  const mediaFields = associatedMediaJsonLdFields(opts.associatedMedia ?? []);
  if (mediaFields) Object.assign(data, mediaFields);
  if (opts.licenseUrl) {
    data.license = opts.licenseUrl;
  }
  return serializeJsonLdScript(data);
}

const SERIF_FONT_STYLES = new Set(["GJM", "serif", "mincho"]);

/** frontmatter の font スタイルが明朝指定なら class を返す。 */
export function articleFontClass(concept: OkfConcept): string {
  const font = concept.frontmatter.font;
  if (typeof font !== "string") return "";
  return SERIF_FONT_STYLES.has(font) ? " font-serif" : "";
}

export interface ArticleBodyResult {
  readonly bodyHtml: string;
  readonly diagrams: DiagramRenderMeta;
}

function articleRevisionBlock(concept: OkfConcept, lang: string): string {
  const revisions = parseRevisionHistory(concept.frontmatter);
  return revisionHistoryHtml(revisions, lang);
}

/** OKF v0.3 §5.1: Render provenance sources block when `sources[]` is present. */
export function articleSourcesBlock(concept: OkfConcept, lang: string): string {
  if (!concept.sources || concept.sources.length === 0) return "";
  const ja = lang.toLowerCase().startsWith("ja");
  const heading = ja ? "出典" : "Sources";
  const items = concept.sources
    .map((s) => {
      const idAttr = s.id ? ` id="okf-source-${escapeHtml(s.id)}"` : "";
      const label = escapeHtml(s.title ?? s.resource);
      const trimmedResource = s.resource.trim();
      const isHttp = /^https?:\/\//i.test(trimmedResource) && isSafeUrl(trimmedResource);
      const main = isHttp
        ? `<a href="${escapeHtml(trimmedResource)}" rel="noopener noreferrer">${label}</a>`
        : label;
      const meta: string[] = [];
      if (s.author) meta.push(`<span class="article-source-author">${escapeHtml(s.author)}</span>`);
      if (s.last_modified) {
        meta.push(
          `<time datetime="${escapeHtml(s.last_modified)}">${escapeHtml(s.last_modified)}</time>`,
        );
      }
      const suffix =
        meta.length > 0 ? ` <span class="article-source-meta">(${meta.join(" · ")})</span>` : "";
      return `<li${idAttr}>${main}${suffix}</li>`;
    })
    .join("");
  return (
    `<section class="article-sources" aria-labelledby="article-sources-heading">` +
    `<h2 id="article-sources-heading">${escapeHtml(heading)}</h2>` +
    `<ul>${items}</ul>` +
    `</section>\n`
  );
}

type ArticleBodyWithMetaOptions = {
  readonly badgeHtml?: string;
  readonly relatedHtml?: string;
  readonly topicLinksHtml?: string;
  readonly lang?: string;
  readonly diagrams?: DiagramsConfig;
} & BodySectionOptions;

function assembleArticleBody(
  concept: OkfConcept,
  section: { readonly html: string; readonly diagrams: DiagramRenderMeta },
  nav?: ArticleNav,
  opts?: ArticleBodyWithMetaOptions,
): ArticleBodyResult {
  const updated =
    typeof concept.frontmatter.updated === "string"
      ? concept.frontmatter.updated
      : typeof concept.frontmatter.date === "string"
        ? concept.frontmatter.date
        : undefined;
  const author =
    typeof concept.frontmatter.author === "string" ? concept.frontmatter.author : undefined;
  const badge = opts?.badgeHtml ?? "";
  const related = opts?.relatedHtml ?? "";
  const lang = opts?.lang ?? "ja";
  const pub = parsePublicationMeta(concept.frontmatter);
  const header = pub
    ? renderPublicationHeroHtml(pub, concept, lang, badge)
    : [
        "<header>",
        `<h1>${escapeHtml(concept.title)}</h1>`,
        articleMetaHtml({
          timestamp: concept.timestamp,
          updated,
          author,
          ...trustMetaFromConcept(concept, opts?.lang),
        }),
        opts?.topicLinksHtml || tagsHtml(concept.tags),
        badge,
        "</header>",
      ].join("\n");
  const pubSections = pub ? renderPublicationSectionsHtml(pub, lang) : "";
  const sourcesBlock = articleSourcesBlock(concept, lang);
  const revisionBlock = articleRevisionBlock(concept, lang);
  const pubClass = pub ? " pub-landing-page" : "";
  const contentBlock =
    section.html.trim().length > 0 ? `<div class="article-body">\n${section.html}\n</div>\n` : "";
  const bodyHtml =
    `<article class="article-page${pubClass}${articleFontClass(concept)}">\n` +
    `${header}\n` +
    `${pubSections}` +
    `${contentBlock}` +
    `${sourcesBlock}` +
    `${revisionBlock}` +
    `${related}` +
    `${articleNavHtml(nav)}\n` +
    `</article>`;
  return { bodyHtml, diagrams: section.diagrams };
}

export function renderArticleBodyWithMeta(
  concept: OkfConcept,
  nav?: ArticleNav,
  opts?: ArticleBodyWithMetaOptions,
): ArticleBodyResult {
  const section = renderBodySection(stripDuplicateTitleHeading(concept.body, concept.title), opts);
  return assembleArticleBody(concept, section, nav, opts);
}

export async function renderArticleBodyWithMetaForConfig(
  concept: OkfConcept,
  nav?: ArticleNav,
  opts?: ArticleBodyWithMetaOptions,
): Promise<ArticleBodyResult> {
  const section = await renderBodySectionForConfig(
    stripDuplicateTitleHeading(concept.body, concept.title),
    opts,
  );
  return assembleArticleBody(concept, section, nav, opts);
}

export function renderArticleBody(
  concept: OkfConcept,
  nav?: ArticleNav,
  opts?: { readonly badgeHtml?: string; readonly diagrams?: DiagramsConfig },
): string {
  return renderArticleBodyWithMeta(concept, nav, opts).bodyHtml;
}

export function renderBlogIndexBody(opts: BlogIndexOptions): string {
  const labels = opts.labels ?? siteLabels(opts.lang ?? "ja");
  const links = [
    opts.profileUrl && isSafeUrl(opts.profileUrl)
      ? `<a href="${escapeHtml(opts.profileUrl)}" class="blog-profile-link">${escapeHtml(labels.profile)}</a>`
      : "",
    opts.githubUrl && isSafeUrl(opts.githubUrl)
      ? `<a href="${escapeHtml(opts.githubUrl)}" class="blog-profile-link">${escapeHtml(labels.github)}</a>`
      : "",
  ]
    .filter(Boolean)
    .join(" ");
  const profile = links ? links : "";
  const intro = opts.introHtml ? `<div class="blog-intro">${opts.introHtml}</div>` : "";

  const listPrefix = opts.listRootPrefix ?? "./";
  const compactBadge = (d?: AiDisclosure) =>
    opts.showOnLists && d?.showBadge ? buildCompactAiBadgeHtml(d, { rootPrefix: listPrefix }) : "";

  let featured = "";
  if (opts.latestArticle) {
    const la = opts.latestArticle;
    const badge = compactBadge(la.aiDisclosure);
    featured =
      `<article class="blog-featured">\n` +
      `<header>\n` +
      `<h2><a href="${escapeHtml(la.href)}">${escapeHtml(la.title)}</a></h2>\n` +
      articleMetaHtml({
        timestamp: la.timestamp,
        updated: la.updated,
        author: la.author,
      }) +
      badge +
      `</header>\n` +
      `<div class="article-body">\n${la.bodyHtml}\n</div>\n` +
      `<p class="blog-permalink"><a href="${escapeHtml(la.href)}">${escapeHtml(labels.readMore)}</a></p>\n` +
      `</article>\n`;
  }

  const archive = opts.articles.slice(0, opts.archiveLimit ?? opts.articles.length);
  const items = archive
    .map((a) => {
      const date = formatDate(a.timestamp);
      const meta: string[] = [];
      if (date) meta.push(`<time datetime="${escapeHtml(date)}">${escapeHtml(date)}</time>`);
      const updated = formatDate(a.updated);
      if (updated && updated !== date) {
        meta.push(
          `<span class="article-updated">${escapeHtml(labels.updated)} ${escapeHtml(updated)}</span>`,
        );
      }
      if (a.author) meta.push(`<span>${escapeHtml(a.author)}</span>`);
      if (opts.showListDescriptions && a.description) {
        meta.push(`<span class="blog-list-desc">${escapeHtml(a.description)}</span>`);
      }
      const badge = compactBadge(a.aiDisclosure);
      const metaHtml =
        meta.length > 0 ? `<div class="blog-list-meta">${meta.join(" · ")}</div>` : "";
      return (
        `<li class="blog-list-item">\n` +
        `<a href="${escapeHtml(a.href)}" class="blog-list-title">${escapeHtml(a.title)}</a>\n` +
        `${badge}` +
        `${metaHtml}\n` +
        `</li>`
      );
    })
    .join("\n");

  const archiveNavLinks: string[] = [];
  if (opts.moreArticlesHref) {
    archiveNavLinks.push(
      `<a href="${escapeHtml(opts.moreArticlesHref)}" class="blog-archive-more">${escapeHtml(labels.moreArticles)}</a>`,
    );
  }
  if (opts.yearArchiveHref) {
    archiveNavLinks.push(
      `<a href="${escapeHtml(opts.yearArchiveHref)}" class="blog-archive-by-year">${escapeHtml(labels.yearArchive)}</a>`,
    );
  }
  const archiveNav =
    archiveNavLinks.length > 0
      ? `<nav class="blog-archive-nav" aria-label="${escapeHtml(labels.pastArticles)}">${archiveNavLinks.join("")}</nav>\n`
      : "";

  const more =
    items.length > 0
      ? `<section class="blog-archive">\n<h2>${escapeHtml(labels.pastArticles)}</h2>\n<ul class="blog-list">\n${items}\n</ul>\n${archiveNav}</section>\n`
      : "";

  const showTitle = opts.showHeaderTitle !== false;
  return (
    `<div class="blog-index">\n` +
    `<header class="blog-header">\n` +
    (showTitle ? `<h1>${escapeHtml(opts.siteTitle)}</h1>\n` : "") +
    (opts.description ? `<p class="blog-lead">${escapeHtml(opts.description)}</p>\n` : "") +
    (profile ? `<div class="blog-profile">${profile}</div>\n` : "") +
    `${intro}` +
    `</header>\n` +
    `${featured}` +
    `${more}` +
    `</div>\n`
  );
}

export function isSearchView(frontmatter: Record<string, unknown>): boolean {
  return frontmatter.view === "search";
}

export type SearchMountVariant = "page" | "header";

function webMcpAttributes(rootPrefix: string, raw: SearchConfig["webmcp"]): string {
  const webmcp = resolveWebMcpConfig(raw);
  if (!webmcp.enabled) return "";
  const tools = [
    webmcp.read_page && "read_page",
    (webmcp.read_page || webmcp.mark_chunks_dir) && "find_passages",
    webmcp.datasets && "get_dataset",
    webmcp.knowledge_packs && "get_knowledge_pack",
  ]
    .filter(Boolean)
    .join(" ");
  const content = tools
    ? ` data-webmcp-content="${escapeHtml(rootPrefix + "assets/webmcp-content.json")}" data-webmcp-tools="${tools}"`
    : "";
  const contact = webmcp.contact ? ' data-webmcp-contact-enabled="true"' : "";
  const indicator = webmcp.indicator === false ? ' data-webmcp-indicator="false"' : "";
  return ' data-webmcp="true"' + content + contact + indicator;
}

function aiAnswerAttributes(raw: SearchConfig["ai_answer"]): string {
  const ai = resolveAiAnswerConfig(raw);
  if (!ai.enabled) return "";
  const max = ai.max_sources !== 5 ? ` data-ai-max-sources="${ai.max_sources}"` : "";
  const expand = !ai.query_expansion ? ' data-ai-query-expansion="false"' : "";
  return ' data-ai-answer="true"' + max + expand;
}

export function buildSearchMount(
  rootPrefix: string,
  opts: {
    readonly variant?: SearchMountVariant;
    readonly lang?: string;
    /** Register the browser's native WebMCP search_site tool (opt-in). */
    readonly webmcp?: SearchConfig["webmcp"];
    /** Enable opt-in on-device Q&A via Web Prompt API (page variant only). */
    readonly aiAnswer?: SearchConfig["ai_answer"];
    /**
     * Site-relative OKFC path for download (e.g. `okf/site.okfc`).
     * Shown on page variant only (B: agent / CLI offline pack).
     */
    readonly okfcHref?: string;
    readonly offlineServiceWorker?: boolean;
  } = {},
): string {
  const variant = opts.variant ?? "page";
  const lang = opts.lang ?? "ja";
  const ja = !lang.startsWith("en");
  const facetOpts = searchFacetOptionsHtml(lang);
  const sourceFacetOpts = searchSourceFacetOptionsHtml(lang);
  const indexUrl = `${rootPrefix}assets/search-index.json`;
  const aiEnabled = variant === "page" && resolveAiAnswerConfig(opts.aiAnswer).enabled;
  const searchAttrs =
    ' data-mode="fts"' +
    webMcpAttributes(rootPrefix, opts.webmcp) +
    (variant === "page" ? aiAnswerAttributes(opts.aiAnswer) : "");
  const searchClass = variant === "header" ? "search search--header" : "search";
  const form =
    variant === "header"
      ? `<form class="search-form">` +
        `<input type="search" name="q" class="search-input" placeholder="検索" autocomplete="off" aria-label="検索">` +
        `<button type="submit" class="search-submit" aria-label="検索">検索</button>` +
        `</form>`
      : `<form class="search-form">` +
        `<input type="search" name="q" class="search-input" placeholder="キーワードで検索" autocomplete="off" aria-label="検索キーワード">` +
        `<select name="type" class="search-facet" aria-label="種別で絞り込み">${facetOpts}</select>` +
        `<select name="source" class="search-facet search-facet--source" aria-label="生成元で絞り込み">${sourceFacetOpts}</select>` +
        `<button type="submit" class="search-submit">検索</button>` +
        `<details class="search-extra-filters"><summary>${ja ? "詳しい絞り込み" : "More filters"}</summary>` +
        `<label>${ja ? "タグ（カンマ区切り）" : "Tags (comma-separated)"}<input name="tags" type="text"></label>` +
        `<label>${ja ? "言語（ja / en など）" : "Language (ja / en, etc.)"}<input name="lang" type="text" maxlength="35"></label>` +
        `<label>${ja ? "更新日: 開始" : "Updated from"}<input name="updated_after" type="date"></label>` +
        `<label>${ja ? "更新日: 終了" : "Updated through"}<input name="updated_before" type="date"></label></details>` +
        `</form>`;
  const status =
    variant === "header"
      ? `<p class="search-status search-status--sr" data-search-status aria-live="polite" aria-atomic="true"></p>`
      : `<p class="search-status" data-search-status aria-live="polite" aria-atomic="true"></p>`;
  const langAttr = ` data-lang="${escapeHtml(lang)}"`;

  let tools = "";
  if (variant === "page") {
    const offlineHint = ja
      ? "オフライン: 索引を一度読み込むと、この端末でオフライン全文検索ができます（Service Worker）。"
      : "Offline: after the index loads once, full-text search works offline on this device (Service Worker).";
    const parts: string[] = [
      ...(opts.offlineServiceWorker === false
        ? []
        : [
            `<p class="search-offline-hint" data-search-offline-hint>${escapeHtml(offlineHint)}</p>`,
          ]),
    ];
    if (opts.okfcHref) {
      const href = opts.okfcHref.startsWith("http")
        ? opts.okfcHref
        : `${rootPrefix}${opts.okfcHref.replace(/^\//, "")}`;
      const dl = ja ? "site.okfc をダウンロード" : "Download site.okfc";
      const cli = ja
        ? "同じ知識パックを CLI / エージェントで: "
        : "Same knowledge pack for CLI / agents: ";
      parts.push(
        `<p class="search-okfc">` +
          `<a class="search-okfc-link" href="${escapeHtml(href)}" download>` +
          `${escapeHtml(dl)}</a>` +
          `<span class="search-okfc-cli"> — ${escapeHtml(cli)}` +
          `<code>sorane search --okfc site.okfc "…"</code></span>` +
          `</p>`,
      );
    }
    tools = `<aside class="search-tools" data-search-tools>` + parts.join("") + `</aside>`;
  }

  const aiPanel = aiEnabled
    ? `<section class="search-ai" data-search-ai hidden aria-live="polite" aria-atomic="false"></section>`
    : "";

  return (
    `<div class="${searchClass}" data-search data-index="${escapeHtml(indexUrl)}"${searchAttrs}${langAttr} role="search">` +
    `${form}` +
    `${status}` +
    `${aiPanel}` +
    `<ol class="search-results" data-search-results role="list" aria-live="polite" aria-relevant="additions"></ol>` +
    `${tools}` +
    `</div>\n`
  );
}

export function buildSearchHead(
  rootPrefix: string,
  opts: {
    readonly offlineServiceWorker?: boolean;
    readonly webmcp?: SearchConfig["webmcp"];
    readonly lang?: string;
  } = {},
): string[] {
  const offline = opts.offlineServiceWorker !== false;
  const safeJson = (s: string) =>
    JSON.stringify(s).replace(/</g, "\\u003c").replace(/>/g, "\\u003e").replace(/&/g, "\\u0026");
  const swRegister = offline
    ? `<script type="module">` +
      `if("serviceWorker" in navigator){` +
      `const u=new URL(${safeJson(rootPrefix + "sw.js")},document.baseURI);` +
      `const scope=new URL(${safeJson(rootPrefix)},document.baseURI);` +
      `navigator.serviceWorker.register(u.href,{scope:scope.href}).catch(()=>{});` +
      `}` +
      `</script>`
    : "";

  const webmcp = webMcpAttributes(rootPrefix, opts.webmcp);
  const toolRoot = webmcp
    ? ` data-webmcp-root data-index="${escapeHtml(rootPrefix + "assets/search-index.json")}" data-lang="${escapeHtml(opts.lang ?? "ja")}"${webmcp}`
    : "";
  return [
    `<script type="module" src="${escapeHtml(rootPrefix)}assets/search.mjs"${toolRoot}></script>`,
    ...(swRegister ? [swRegister] : []),
  ];
}

/** シンプルな index（examples 向け）。blog サイトは renderBlogIndexBody を使う。 */
export function renderIndexBody(
  siteTitle: string,
  articles: ReadonlyArray<{ title: string; href: string; timestamp?: string }>,
): string {
  return renderBlogIndexBody({
    siteTitle,
    articles,
    archiveLimit: articles.length,
  });
}

/** content ルートからの相対パスに対する dist ルートからの rootPrefix を計算する。 */
export function rootPrefixFromRel(relPath: string): string {
  const depth = relPath.replace(/\\/g, "/").split("/").length - 1;
  return depth > 0 ? "../".repeat(depth) : "./";
}

/** dist ルート基準のパス同士から、from ページ向けの相対リンクを作る。 */
export function relLinkFrom(fromRel: string, toRel: string): string {
  const from = fromRel.replace(/\\/g, "/");
  const to = toRel.replace(/\\/g, "/");
  const rel = relative(dirname(from), to).split("\\").join("/");
  return rel.length > 0 ? rel : "./";
}
