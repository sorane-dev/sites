import { docsLandingCtas } from "../render/article-related.ts";
import { paginate } from "../render/blog-pages.ts";
import {
  articleSummariesForLocale,
  frontmatterString,
  introHtmlFromBodyWithMeta,
  isIndexPage,
  type BuildContext,
} from "./build-context.ts";
import { diagramHeadForPage, emptyDiagramMeta, mergeDiagramMeta } from "../diagrams/diagram-meta.ts";
import { renderBodySectionForConfig } from "../diagrams/render-body-section.ts";
import { docsSidebarHtml, renderDocsIndexBody } from "../render/docs.ts";
import { emitPage } from "./emit-page.ts";
import {
  hreflangAlternatesForPage,
  localeIdFromRelPath,
  ogLocaleAlternatesForPage,
  resolvePageLocaleInfo,
  translationGroupKey,
} from "../config/i18n.ts";
import {
  buildWebSiteJsonLd,
  renderBlogIndexBody,
  renderFeaturedExcerpt,
  renderIndexBody,
  rootPrefixFromRel,
  type ArticleListEntry,
} from "../render/ssg.ts";

/** Phase B & B2: 既定ロケールおよび非既定ロケールの index ページを生成する。 */
export async function emitIndexPages(ctx: BuildContext): Promise<void> {
  const {
    cwd,
    config,
    outDir,
    baseUrl,
    i18n,
    translationMap,
    parsed,
    indexParsed,
    articleSummaries,
    parsedByHref,
    docsNav,
    docsMode,
    docsIndexLayout,
    blogOpts,
    siteOrganization,
    siteLicenseUrl,
    siteFindability,
    siteAiFlags,
    diagramConfig,
    pageEmitBase,
    searchPageRel,
    searchNavPath,
    showArchiveInHeader,
  } = ctx;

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
      ctx.bodySectionOpts("./"),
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
            ctx.bodySectionOpts("./"),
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

    const fontCss = await ctx.fontCssFor(p.concept, "./", indexLang, bodyHtml);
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
    const indexHeaderSearch = ctx.headerSearchFor("./", {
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
        ? docsSidebarHtml(docsNav, indexLocale.outRel, indexLocale.outRel, indexLang)
        : undefined,
      headerSearchHtml: indexHeaderSearch.headerSearchHtml,
    });
    ctx.builtPages += 1;
    ctx.siteEntries.push({ url: indexLocale.outRel, lastmod: undefined, isIndex: true });
  }

  // --- Phase B2: 非既定ロケールの index（content/en/index.md 等）---
  if (i18n.enabled) {
    for (const localeId of Object.keys(i18n.locales)) {
      const localeIndex = parsed.find(
        (p) => isIndexPage(p) && localeIdFromRelPath(p.relPath, i18n) === localeId,
      );
      if (!localeIndex) continue;

      const pageLocale = resolvePageLocaleInfo(localeIndex, config, i18n);
      const localeArticles: ArticleListEntry[] = articleSummariesForLocale(
        parsed,
        config,
        i18n,
        localeId,
      );

      const rootPrefix = rootPrefixFromRel(pageLocale.outRel);
      const indexTitle = localeIndex.concept.title || config.site.title;
      const intro = await introHtmlFromBodyWithMeta(
        localeIndex.concept.body,
        indexTitle,
        ctx.bodySectionOpts(rootPrefix),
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
      const localeHeaderSearch = ctx.headerSearchFor(rootPrefix, { docsLayout: false });
      const localeFontCss = await ctx.fontCssFor(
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
      ctx.builtPages += 1;
      ctx.siteEntries.push({
        url: pageLocale.outRel,
        lastmod: undefined,
        isIndex: true,
      });
    }
  }
}
