import type { GoogleAnalyticsTag } from "../config/google-analytics.ts";
import { writeFileSync, mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import type { ParsedConcept } from "@sorane/okf";
import { conceptToOkfMarkdown } from "@sorane/okf";
import { buildPage } from "../render/ssg.ts";
import { escapeHtml } from "../render/render.ts";
import { resolveSafeUnderDir } from "../security/safe-path.ts";
import { isSafeUrl } from "../security/safe-url.ts";
import type { SoraneConfig } from "../config/config.ts";
import { resolveOgImageUrl } from "../render/og-meta.ts";
import { extractDescription } from "../render/ssg.ts";
import type { HreflangAlternate } from "../config/i18n.ts";
import {
  emergencyBannerHtml,
  resolveEmergencyBanner,
} from "../render/emergency-banner.ts";
import { resolveBuildOutputs } from "../config/presets.ts";
import { exportAiMarkdownSync } from "../diagrams/ai-markdown.ts";
import { resolveSiteLicense } from "../config/site-license.ts";
import { renderSiteFooterInfo } from "../config/site-footer.ts";
import { buildPwaHead, type PwaConfig } from "./pwa.ts";
import {
  draftPageBannerHtml,
  isDraftFrontmatter,
  previewSiteBannerHtml,
} from "./preview-banner.ts";

function pageOgImage(
  frontmatter: Record<string, unknown>,
  siteOgImage: string | undefined,
  baseUrl: string,
): string | undefined {
  const raw =
    typeof frontmatter.og_image === "string"
      ? frontmatter.og_image
      : typeof frontmatter.ogImage === "string"
        ? frontmatter.ogImage
        : siteOgImage;
  return resolveOgImageUrl(baseUrl, raw);
}

function resolveFaviconUrl(rootPrefix: string, favicon?: string): string | undefined {
  if (favicon === undefined) return undefined;
  const trimmed = favicon.trim();
  if (trimmed.length === 0) return undefined;
  const resolved =
    /^https?:\/\//i.test(trimmed) || trimmed.startsWith("/")
      ? trimmed
      : `${rootPrefix}${trimmed.replace(/^\.\//, "")}`;
  return isSafeUrl(resolved) ? resolved : undefined;
}

export interface EmitPageOptions {
  readonly cwd: string;
  readonly config: SoraneConfig;
  readonly outDir: string;
  readonly outRel: string;
  readonly concept: ParsedConcept["concept"];
  readonly bodyHtml: string;
  readonly baseUrl: string;
  readonly fontCss?: string;
  readonly markStylesheet?: string;
  readonly designSystemStylesheet?: string;
  readonly extraHead?: string[];
  readonly analytics?: GoogleAnalyticsTag;
  readonly isIndex?: boolean;
  readonly showArchiveNav?: boolean;
  readonly searchPath?: string;
  readonly pageKind?: "website" | "article";
  readonly docsLayout?: boolean;
  readonly docsSidebarHtml?: string;
  readonly headerSearchHtml?: string;
  readonly lang?: string;
  readonly hreflangAlternates?: readonly HreflangAlternate[];
  readonly ogLocaleAlternates?: readonly string[];
  readonly localeId?: string;
  readonly previewMode?: boolean;
  readonly pwa?: PwaConfig;
  readonly dcatCatalogLinks?: { readonly jsonld?: boolean; readonly turtle?: boolean };
  readonly usagePolicyMeta?: {
    readonly tdmReservation?: 0 | 1;
    readonly tdmPolicy?: string;
    readonly odrlHref?: string;
  };
  readonly usagePolicyFooterHtml?: string;
  /** 404.html 等、任意階層の URL から配信されるページ向けに rootPrefix を上書きする（例: `"/"`）。 */
  readonly rootPrefixOverride?: string;
}

export function emitPage(opts: EmitPageOptions): {
  mdOutRel?: string;
  aiMdOutRel?: string;
  canonicalUrl?: string;
} {
  const outAbs = resolveSafeUnderDir(opts.outDir, opts.outRel, "page output");
  mkdirSync(dirname(outAbs), { recursive: true });

  const depth = opts.outRel.replace(/\\/g, "/").split("/").length - 1;
  const rootPrefix = opts.rootPrefixOverride ?? (depth > 0 ? "../".repeat(depth) : "./");

  const description =
    opts.concept.description ??
    extractDescription(opts.concept.body) ??
    (opts.isIndex ? opts.config.site.description : undefined);
  const canonicalUrl =
    opts.baseUrl.length > 0 ? `${opts.baseUrl.replace(/\/$/, "")}/${opts.outRel}` : undefined;

  const outputs = resolveBuildOutputs(opts.config.build.outputs);
  const writeMd = outputs.md_alternate;
  const writeAiMd = outputs.ai_markdown;
  const okfMarkdown = writeMd || writeAiMd ? conceptToOkfMarkdown(opts.concept) : undefined;
  const mdOutRel = writeMd ? opts.outRel.replace(/\.html$/, ".md") : undefined;
  if (writeMd && mdOutRel && okfMarkdown !== undefined) {
    const mdOutAbs = resolveSafeUnderDir(opts.outDir, mdOutRel, "markdown output");
    writeFileSync(mdOutAbs, okfMarkdown, "utf8");
  }
  const aiMdOutRel = writeAiMd ? opts.outRel.replace(/\.html$/, ".ai.md") : undefined;
  if (writeAiMd && aiMdOutRel && okfMarkdown !== undefined) {
    const aiMdOutAbs = resolveSafeUnderDir(opts.outDir, aiMdOutRel, "ai markdown output");
    writeFileSync(aiMdOutAbs, exportAiMarkdownSync(okfMarkdown), "utf8");
  }

  const extraHead = [
    ...(opts.analytics ? [opts.analytics.html] : []),
    ...(opts.markStylesheet
      ? [`<link rel="stylesheet" href="${escapeHtml(rootPrefix + opts.markStylesheet)}">`]
      : []),
    ...(opts.designSystemStylesheet
      ? [`<link rel="stylesheet" href="${escapeHtml(rootPrefix + opts.designSystemStylesheet)}">`]
      : []),
    ...(opts.extraHead ?? []),
    ...(opts.pwa ? buildPwaHead(rootPrefix, opts.pwa) : []),
    ...(opts.fontCss ? [opts.fontCss] : []),
  ];

  const pageLang = opts.lang ?? opts.config.site.lang;
  const emergency = resolveEmergencyBanner(
    opts.config.site,
    opts.localeId ?? "default",
  );
  const bannerParts: string[] = [];
  if (opts.previewMode) bannerParts.push(previewSiteBannerHtml(pageLang));
  if (isDraftFrontmatter(opts.concept.frontmatter)) {
    bannerParts.push(draftPageBannerHtml(pageLang));
  }
  if (emergency) bannerParts.push(emergencyBannerHtml(emergency, pageLang));
  const siteLicense = resolveSiteLicense(opts.config.site);
  const machineHref = mdOutRel
    ? opts.rootPrefixOverride
      ? `${rootPrefix}${mdOutRel.replace(/^\/+/, "")}`
      : mdOutRel
    : undefined;
  const html = buildPage({
    title: opts.concept.title,
    siteTitle: opts.config.site.title,
    bodyHtml: opts.bodyHtml,
    rootPrefix,
    description,
    canonicalUrl,
    lang: pageLang,
    emergencyBannerHtml:
      bannerParts.length > 0 ? bannerParts.join("") : undefined,
    hreflangAlternates: opts.hreflangAlternates,
    ogLocaleAlternates: opts.ogLocaleAlternates,
    feedPath: outputs.feed ? "feed.xml" : undefined,
    showArchiveNav: opts.showArchiveNav,
    searchPath: opts.searchPath,
    pageKind: opts.pageKind ?? (opts.isIndex ? "website" : "article"),
    machineSources:
      writeMd && machineHref ? [{ href: machineHref, type: "text/markdown" }] : undefined,
    extraHead: extraHead.length > 0 ? extraHead : undefined,
    docsLayout: opts.docsLayout,
    docsSidebarHtml: opts.docsSidebarHtml,
    headerSearchHtml: opts.headerSearchHtml,
    ogImageUrl: pageOgImage(opts.concept.frontmatter, opts.config.site.og_image, opts.baseUrl),
    faviconUrl: resolveFaviconUrl(rootPrefix, opts.config.site.favicon),
    siteFooterInfoHtml: renderSiteFooterInfo(opts.config.site, rootPrefix, pageLang),
    siteLicense,
    dcatCatalogLinks: opts.dcatCatalogLinks,
    usagePolicyMeta: opts.usagePolicyMeta,
    usagePolicyFooterHtml: opts.usagePolicyFooterHtml,
  });
  writeFileSync(outAbs, html, "utf8");

  return { mdOutRel, aiMdOutRel, canonicalUrl };
}
