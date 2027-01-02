import { copyFileSync, existsSync, realpathSync } from "node:fs";
import { join } from "node:path";
import { assertFileConfined, resolveSafeUnderDir } from "../security/safe-path.ts";
import {
  groupByTag,
  groupByYear,
  groupByYearMonth,
  paginate,
  renderArchiveListBody,
  renderMonthListForYear,
  renderYearArchiveIndexBody,
  slugifyTag,
} from "../render/blog-pages.ts";
import {
  DEFAULT_LOCALE_ID,
  articleSummariesForLocale,
  isIndexPage,
  localeBlogPathPrefix,
  syntheticConcept,
  type BuildContext,
  type BuildTopicPage,
} from "./build-context.ts";
import { renderBodySectionForConfig } from "../diagrams/render-body-section.ts";
import { emitPage } from "./emit-page.ts";
import { langForLocale, localeIdFromRelPath } from "../config/i18n.ts";
import {
  isNotFoundSource,
  notFoundBodySource,
  notFoundLabels,
  renderCustomNotFoundBody,
  renderDefaultNotFoundBody,
} from "../render/not-found.ts";
import { siteLabels } from "../config/site-labels.ts";

/** Phase C: ロケール別のページネーション・年別/月別アーカイブ・タグ・トピックページを生成する。 */
export async function emitDerivedBlogAndTopicPages(ctx: BuildContext): Promise<readonly BuildTopicPage[]> {
  const { config, i18n, parsed, indexParsed, blogOpts, siteAiFlags, topics } = ctx;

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
        const title = `${config.site.title} — ${labels.pageNumber} ${pageNum}`;
        const bodyHtml = renderArchiveListBody(title, undefined, localeArchivePages[i]!, {
          fromRel: outRel,
          page: pageNum,
          totalPages: localeArchivePages.length,
          showOnLists: siteAiFlags.showOnLists,
          lang,
        });
        await ctx.emitSyntheticListPage({
          outRel,
          title,
          bodyHtml,
          fontLang: lang,
          lang,
          localeId,
          recordList: true,
        });
      }

      if (blogOpts.archives) {
        const byYear = groupByYear(localeArticles);
        const byMonth = groupByYearMonth(localeArticles);
        const archiveIndexRel = `${pathPrefix}archive/index.html`;
        await ctx.emitSyntheticListPage({
          outRel: archiveIndexRel,
          title: `${config.site.title} — ${labels.yearArchiveIndex}`,
          bodyHtml: renderYearArchiveIndexBody(
            config.site.title,
            byYear,
            archiveIndexRel,
            lang,
          ),
          fontLang: lang,
          lang,
          localeId,
          recordList: true,
        });

        for (const year of [...byYear.keys()].sort((a, b) => b.localeCompare(a))) {
          const yearOutRel = `${pathPrefix}archive/${year}.html`;
          await ctx.emitSyntheticListPage({
            outRel: yearOutRel,
            title: lang.startsWith("ja") ? `${year}年` : year,
            bodyHtml: renderMonthListForYear(year, byMonth, yearOutRel, lang),
            fontLang: lang,
            lang,
            localeId,
            recordList: true,
          });
        }

        for (const ym of [...byMonth.keys()].sort((a, b) => b.localeCompare(a))) {
          const monthArticles = byMonth.get(ym)!;
          const [y, m] = ym.split("-");
          const monthOutRel = `${pathPrefix}archive/${ym}.html`;
          const monthTitle = lang.startsWith("ja") ? `${y}年${m}月` : `${y}-${m}`;
          await ctx.emitSyntheticListPage({
            outRel: monthOutRel,
            title: monthTitle,
            bodyHtml: renderArchiveListBody(monthTitle, undefined, monthArticles, {
              fromRel: monthOutRel,
              showOnLists: siteAiFlags.showOnLists,
              lang,
            }),
            fontLang: lang,
            lang,
            localeId,
            recordList: true,
          });
        }
      }

      if (blogOpts.tags) {
        const byTag = groupByTag(
          topics
            ? localeArticles.map((a) => ({
                ...a,
                tags: topics.archiveTags(a.tags),
              }))
            : localeArticles,
        );
        for (const [tagSlug, tagged] of byTag) {
          const label = tagged[0]?.tags?.find((t) => slugifyTag(t) === tagSlug) ?? tagSlug;
          const tagOutRel = `${pathPrefix}tag/${tagSlug}.html`;
          const tagTitle = `${labels.tagTitle}: ${label}`;
          await ctx.emitSyntheticListPage({
            outRel: tagOutRel,
            title: tagTitle,
            bodyHtml: renderArchiveListBody(tagTitle, undefined, tagged, {
              fromRel: tagOutRel,
              showOnLists: siteAiFlags.showOnLists,
              lang,
            }),
            fontLang: lang,
            lang,
            localeId,
            recordList: true,
          });
        }
      }
    }
  }

  const topicPages = topics?.pages(config.site.lang) ?? [];
  for (const { title, outRel, bodyHtml } of topicPages) {
    if (ctx.siteEntries.some((entry) => entry.url === outRel)) {
      throw new Error("Topic URL collision: " + outRel);
    }
    await ctx.emitSyntheticListPage({
      outRel,
      title,
      bodyHtml,
      fontLang: config.site.lang,
    });
  }

  return topicPages;
}

/** 404.html（Cloudflare Pages 等のエラーページ）を生成する。 */
export async function emitNotFoundPage(ctx: BuildContext): Promise<void> {
  const {
    cwd,
    config,
    outDir,
    staticSrc,
    baseUrl,
    i18n,
    parsed,
    pageEmitBase,
    searchNavPath,
    showArchiveInHeader,
  } = ctx;

  const notFoundParsed = parsed.find((p) => isNotFoundSource(p.relPath));
  const staticNotFoundHtml = join(staticSrc, "404.html");

  if (notFoundParsed) {
    const rootPrefix = "/";
    const section = await renderBodySectionForConfig(
      notFoundBodySource(notFoundParsed.concept),
      ctx.bodySectionOpts(rootPrefix),
    );
    const bodyHtml = renderCustomNotFoundBody(
      notFoundParsed.concept,
      section.html,
      config.site.lang,
    );
    const fontCss = await ctx.fontCssFor(
      notFoundParsed.concept,
      rootPrefix,
      i18n.defaultLang,
      bodyHtml,
    );
    const notFoundChrome = ctx.headerSearchFor(rootPrefix, { isSearch: false });
    emitPage({
      ...pageEmitBase,
      cwd,
      config,
      outDir,
      outRel: "404.html",
      rootPrefixOverride: rootPrefix,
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
    ctx.builtPages += 1;
  } else if (existsSync(staticNotFoundHtml)) {
    const safeSrc = assertFileConfined(realpathSync(staticSrc), staticNotFoundHtml, "static 404.html");
    const safeDest = resolveSafeUnderDir(outDir, "404.html", "404.html output");
    copyFileSync(safeSrc, safeDest);
    ctx.builtPages += 1;
  } else {
    const rootPrefix = "/";
    const concept = syntheticConcept(
      notFoundLabels(config.site.lang).heading,
      config.site.description,
    );
    const bodyHtml = renderDefaultNotFoundBody(config.site.lang, `${rootPrefix}index.html`);
    const defaultNotFoundChrome = ctx.headerSearchFor(rootPrefix, { isSearch: false });
    emitPage({
      ...pageEmitBase,
      cwd,
      config,
      outDir,
      outRel: "404.html",
      rootPrefixOverride: rootPrefix,
      concept,
      bodyHtml,
      baseUrl,
      showArchiveNav: showArchiveInHeader,
      searchPath: searchNavPath,
      pageKind: "website",
      headerSearchHtml: defaultNotFoundChrome.headerSearchHtml,
      extraHead: defaultNotFoundChrome.extraHead,
    });
    ctx.builtPages += 1;
  }
}
