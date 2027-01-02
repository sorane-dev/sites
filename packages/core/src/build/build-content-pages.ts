import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { buildOkfBundle, resolveEffectiveType } from "@sorane/okf";
import {
  buildAiBadgeHtml,
  parseAiDisclosure,
  resolveAiDisclosureFlags,
} from "../opendata/ai-disclosure.ts";
import { buildAssociatedMediaForArticle } from "../opendata/associated-media.ts";
import {
  frontmatterString,
  slugFromRel,
  syntheticConcept,
  type BuildContext,
  type DirectoryIndexBundleRow,
} from "./build-context.ts";
import { buildDatasetPageJsonLd } from "../opendata/catalog.ts";
import { contactStyleHead, renderContactForm } from "../web/contact.ts";
import { resolveCatalogCreativeWorkType } from "../opendata/creative-work-type.ts";
import { renderDatasetPageBody } from "../render/dataset-page.ts";
import {
  diagramHeadForPage,
  emptyDiagramMeta,
  mergeDiagramMeta,
} from "../diagrams/diagram-meta.ts";
import { renderBodySectionForConfig } from "../diagrams/render-body-section.ts";
import {
  directoryIndexBundlePath,
  directoryIndexOkfMarkdown,
  directoryIndexOutRel,
  discoverDirectoryIndexes,
  humanizeDirectoryLabel,
  renderDirectoryIndexBody,
} from "../render/directory-index.ts";
import {
  docsNavLinks,
  docsSidebarHtml,
  renderDocsArticleFromConceptWithMetaForConfig,
  type ArticleNav,
} from "../render/docs.ts";
import { emitPage } from "./emit-page.ts";
import { buildFaqPageJsonLd, parseFaqBody, renderFaqPageBody } from "../render/faq-page.ts";
import {
  breadcrumbItemsForPage,
  buildBreadcrumbJsonLd,
  resolveSitemapLastmod,
} from "../opendata/findability.ts";
import {
  buildGlossaryPageJsonLd,
  renderGlossaryPageBody,
  resolveGlossaryTerms,
} from "../render/glossary-page.ts";
import {
  buildGlossaryTermJsonLd,
  renderGlossaryTermIndexBody,
  renderGlossaryTermPageBody,
  resolveGlossaryTermMeta,
} from "../render/glossary-term-page.ts";
import {
  hreflangAlternatesForPage,
  ogLocaleAlternatesForPage,
  resolvePageLocaleInfo,
  translationGroupKey,
} from "../config/i18n.ts";
import { extractExternalMarkdownImages } from "../render/markdown-external-images.ts";
import { collectMarkdownImageRefs } from "../render/markdown-image-refs.ts";
import { splitMarkdownOnH2 } from "../markup/mdast-section-split.ts";
import { plainTextFromHtml } from "../render/plain-text.ts";
import { buildReferencePageJsonLd, renderReferencePageBody } from "../render/reference-page.ts";
import { escapeHtml, serializeJsonLdScript, stripDuplicateTitleHeading } from "../render/render.ts";
import { isStandaloneOfflineViewerHtmlHead } from "../security/security-headers.ts";
import {
  buildCreativeWorkJsonLd,
  buildSearchHead,
  buildSearchMount,
  extractDescription,
  isSearchView,
  relLinkFrom,
  renderArticleBodyWithMetaForConfig,
  rootPrefixFromRel,
  sanitizeListDescription,
} from "../render/ssg.ts";
import {
  ODRL_POLICY_FILENAME,
  resolveEffectivePagePolicy,
  resolveTdmPolicyUrl,
  resolveTdmReservation,
  usagePolicyFooterHtml,
} from "../opendata/usage-policy.ts";
import {
  buildGovXmlViewerHead,
  buildGovXmlViewerMount,
  buildStrictEmbedViewerMount,
  isGovXmlViewerView,
  isStrictEmbedViewerMode,
} from "../viewer/gov-xml-viewer.ts";
import {
  buildSendReceiptVerifierHead,
  buildSendReceiptVerifierMount,
  isSendReceiptVerifierView,
} from "../viewer/send-receipt-verifier.ts";
import { isSlideViewerView, renderSlideViewerPage } from "../viewer/slides-viewer.ts";

/** Phase A: コンテンツページ・用語一覧・ディレクトリ索引を生成する。 */
export async function emitContentPages(ctx: BuildContext): Promise<DirectoryIndexBundleRow[]> {
  const {
    cwd,
    config,
    contentDir,
    outDir,
    staticDirName,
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
    articleSummaries,
    docsNav,
    docsMode,
    docsHrefSet,
    siteOrganization,
    siteLicenseUrl,
    siteUsagePolicy,
    siteOdrlHref,
    siteFindability,
    siteSend,
    contact,
    dcatCatalogLinks,
    diagramConfig,
    pageEmitBase,
    pwa,
    webmcp,
    aiAnswer,
    searchHeadOptions,
    searchNavPath,
    showArchiveInHeader,
    govXmlViewerConfig,
    govXmlViewerEmitted,
    emittedStrictViewer,
    sendReceiptVerifierRel,
    glossary,
    assetProvenance,
    topics,
    faqData,
  } = ctx;

  const docsNavMap = new Map<string, ArticleNav>();
  if (docsMode) {
    const links = docsNavLinks(docsNav);
    for (let i = 0; i < links.length; i++) {
      const href = links[i]!.href;
      if (docsNavMap.has(href)) continue;
      const prev = i > 0 ? { href: links[i - 1]!.href, title: links[i - 1]!.title } : undefined;
      const next =
        i < links.length - 1 ? { href: links[i + 1]!.href, title: links[i + 1]!.title } : undefined;
      if (prev || next) docsNavMap.set(href, { prev, next });
    }
  }
  const articleNavMap = new Map<string, ArticleNav>();
  for (let i = 0; i < articleSummaries.length; i++) {
    const href = articleSummaries[i]!.href;
    if (articleNavMap.has(href)) continue;
    const prev =
      i > 0
        ? { href: articleSummaries[i - 1]!.href, title: articleSummaries[i - 1]!.title }
        : undefined;
    const next =
      i < articleSummaries.length - 1
        ? { href: articleSummaries[i + 1]!.href, title: articleSummaries[i + 1]!.title }
        : undefined;
    if (prev || next) articleNavMap.set(href, { prev, next });
  }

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
    const rootPrefix = rootPrefixFromRel(outRel);
    const isSearch = effectiveType === "article" && isSearchView(p.concept.frontmatter);
    const isGovXmlViewer = effectiveType === "article" && isGovXmlViewerView(p.concept.frontmatter);
    const isSendReceiptVerifier =
      effectiveType === "article" && isSendReceiptVerifierView(p.concept.frontmatter);
    const isSlideViewer = effectiveType === "article" && isSlideViewerView(p.concept.frontmatter);
    if (isSlideViewer) {
      await renderSlideViewerPage({
        cwd,
        outDir,
        outRel,
        concept: p.concept,
        config,
      });
      ctx.builtPages += 1;
      const updated = frontmatterString(p.concept.frontmatter, "updated");
      ctx.siteEntries.push({
        url: outRel,
        lastmod: resolveSitemapLastmod(p.concept.timestamp, updated),
        isIndex: false,
      });
      continue;
    }
    const isDocsPage = docsMode && docsHrefSet.has(outRel);
    const nav = isSearch
      ? undefined
      : isDocsPage
        ? docsNavMap.get(outRel)
        : articleNavMap.get(outRel);
    const aiDisclosure = parseAiDisclosure(p.concept.frontmatter);
    const pageAiFlags = resolveAiDisclosureFlags(config.build.ai_disclosure, aiDisclosure !== null);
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
        ctx.bodySectionOpts(rootPrefix),
      );
      pageDiagrams = section.diagrams;
      bodyHtml = renderDatasetPageBody(p.concept, section.html, {
        pageUrl: canonicalUrl ?? outRel,
        baseUrl,
      });
    } else if (effectiveType === "faq") {
      const parsedFaq = parseFaqBody(p.concept.body);
      topics?.collect(
        p.concept,
        effectiveType,
        outRel,
        parsedFaq.items.map((i) => ({
          anchorId: i.anchorId,
          label: i.question,
        })),
      );
      faqJsonLdItems = parsedFaq;
      const answerSections = await Promise.all(
        parsedFaq.items.map((item) =>
          item.answerMarkdown.length > 0
            ? renderBodySectionForConfig(item.answerMarkdown, ctx.bodySectionOpts(rootPrefix))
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
              ctx.bodySectionOpts(rootPrefix),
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
        (anchor) => topics?.links(anchor ? outRel + "#" + anchor : outRel) ?? "",
      );
    } else if (effectiveType === "glossary") {
      const resolved = resolveGlossaryTerms(p.concept.body, p.concept.frontmatter);
      glossaryResolved = resolved;
      const definitionSections = await Promise.all(
        resolved.items.map((term) =>
          term.definitionMarkdown.length > 0
            ? renderBodySectionForConfig(term.definitionMarkdown, ctx.bodySectionOpts(rootPrefix))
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
              ctx.bodySectionOpts(rootPrefix),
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
        ctx.bodySectionOpts(rootPrefix),
      );
      pageDiagrams = section.diagrams;
      termDefinitionHtml = section.html;
      bodyHtml = renderGlossaryTermPageBody(p.concept, section.html, glossaryTermMeta, {
        rootPrefix,
        lang: pageLang,
        badgeHtml,
        topicLinksHtml: topics?.links(outRel),
        references: [...(glossary.references.get(outRel)?.values() ?? [])],
      });
      const rawDesc = p.concept.description ?? extractDescription(p.concept.body) ?? undefined;
      ctx.glossaryTermEntries.push({
        title: p.concept.title,
        href: outRel,
        termId: glossaryTermMeta.termId,
        parentHref: glossaryTermMeta.inDefinedTermSet,
        description: rawDesc ? sanitizeListDescription(rawDesc) : undefined,
      });
    } else if (effectiveType === "reference") {
      const markdown = stripDuplicateTitleHeading(p.concept.body, p.concept.title);
      const sections =
        topics && p.concept.frontmatter.section_tags !== undefined
          ? splitMarkdownOnH2(markdown).sections
          : [];
      topics?.collect(p.concept, effectiveType, outRel, sections);
      const parts = [topics?.links(outRel) ?? ""];
      const renderPart = async (partSource: string) => {
        if (!partSource.trim()) return;
        const block = await renderBodySectionForConfig(partSource, ctx.bodySectionOpts(rootPrefix));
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
          parts.push(
            `<section class="reference-entry" id="${escapeHtml(anchorId)}"><h2>${escapeHtml(label)}</h2>`,
          );
          await renderPart(lines.slice(line, end).join("\n"));
          parts.push(topics.links(outRel + "#" + anchorId), "</section>");
        }
      } else {
        await renderPart(markdown);
      }
      bodyHtml = renderReferencePageBody(p.concept, parts.join(""));
    } else if (isSearch) {
      const searchIntro = p.concept.body.trim()
        ? await renderBodySectionForConfig(p.concept.body, ctx.bodySectionOpts(rootPrefix))
        : undefined;
      pageDiagrams = searchIntro?.diagrams ?? emptyDiagramMeta();
      bodyHtml =
        buildSearchMount(rootPrefix, {
          offlineServiceWorker: searchHeadOptions.offlineServiceWorker || Boolean(pwa),
          lang: pageLang,
          webmcp,
          aiAnswer,
          okfcHref: buildOutputs.okfc ? "okf/site.okfc" : undefined,
        }) + (searchIntro ? `<div class="search-intro">${searchIntro.html}</div>` : "");
    } else if (isGovXmlViewer) {
      const introSection = p.concept.body.trim()
        ? await renderBodySectionForConfig(
            stripDuplicateTitleHeading(p.concept.body, p.concept.title),
            ctx.bodySectionOpts(rootPrefix),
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
      const useStrictEmbed =
        isStrictEmbedViewerMode(p.concept.frontmatter) && Boolean(emittedStrictViewer);
      if (useStrictEmbed) {
        ctx.hasSameOriginStrictEmbed = true;
      }
      const pageHelpUrl =
        typeof p.concept.frontmatter.authenticity_help_url === "string"
          ? p.concept.frontmatter.authenticity_help_url
          : govXmlViewerConfig.authenticity_help_url;
      const pageUsageHelpUrl =
        typeof p.concept.frontmatter.help_url === "string"
          ? p.concept.frontmatter.help_url
          : govXmlViewerConfig.help_url;
      const mountHtml =
        useStrictEmbed && emittedStrictViewer
          ? buildStrictEmbedViewerMount(rootPrefix, {
              strictViewerMountPath: emittedStrictViewer.mountPath,
              lang: pageLang,
              siteManifestIntegrity: emittedStrictViewer.siteManifestSha384,
              ...(emittedStrictViewer.wasmSha384
                ? { wasmIntegrity: emittedStrictViewer.wasmSha384 }
                : {}),
              ...(pageHelpUrl ? { authenticityHelpUrl: pageHelpUrl } : {}),
              ...(pageUsageHelpUrl ? { helpUrl: pageUsageHelpUrl } : {}),
            })
          : buildGovXmlViewerMount(rootPrefix, {
              lang: pageLang,
              hasBundledViews: govXmlViewerEmitted?.hasBundledViews === true,
              docsUrl: pageDocsUrl,
              ...(standaloneViewerUrl ? { standaloneViewerUrl } : {}),
              ...(govXmlViewerEmitted?.integrity.manifestSha384
                ? { manifestIntegrity: govXmlViewerEmitted.integrity.manifestSha384 }
                : {}),
              ...(pageHelpUrl ? { authenticityHelpUrl: pageHelpUrl } : {}),
              ...(pageUsageHelpUrl ? { helpUrl: pageUsageHelpUrl } : {}),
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
      ctx.viewerPagePaths.push(`/${outRel.replace(/^\/+/, "")}`);
    } else if (isSendReceiptVerifier) {
      const introSection = p.concept.body.trim()
        ? await renderBodySectionForConfig(
            stripDuplicateTitleHeading(p.concept.body, p.concept.title),
            ctx.bodySectionOpts(rootPrefix),
          )
        : undefined;
      pageDiagrams = introSection?.diagrams ?? emptyDiagramMeta();
      const mountHtml = buildSendReceiptVerifierMount(rootPrefix, {
        lang: pageLang,
        siteTitle: config.site.title,
        ...(siteSend.descriptor
          ? { sendDid: siteSend.descriptor.did, sendKeyHash: siteSend.descriptor.key_hash }
          : {}),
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
      const doc = await renderDocsArticleFromConceptWithMetaForConfig(p.concept, nav, pageLang, {
        badgeHtml,
        relatedHtml: ctx.relatedHtmlForPage(p.concept, outRel, pageLang, true),
        ...ctx.bodySectionOpts(rootPrefix),
      });
      bodyHtml = doc.bodyHtml;
      pageDiagrams = doc.diagrams;
    } else {
      const article = await renderArticleBodyWithMetaForConfig(p.concept, nav, {
        badgeHtml,
        topicLinksHtml: topics?.links(outRel),
        relatedHtml: ctx.relatedHtmlForPage(p.concept, outRel, pageLang, false),
        lang: pageLang,
        ...ctx.bodySectionOpts(rootPrefix),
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
      ctx.contactRendered = true;
    }
    const diagramHead = diagramHeadForPage(pageDiagrams, rootPrefix, diagramConfig);

    const updated = frontmatterString(p.concept.frontmatter, "updated");
    if (faqData && faqJsonLdItems && faqAnswerHtmls) {
      const pageId = frontmatterString(p.concept.frontmatter, "id");
      const category = frontmatterString(p.concept.frontmatter, "category");
      const keywords = Array.isArray(p.concept.frontmatter.keywords)
        ? p.concept.frontmatter.keywords
            .filter((v): v is string => typeof v === "string")
            .map((v) => v.trim())
            .filter((v) => v.length > 0)
        : [];
      const relatedProcedureIds = Array.isArray(p.concept.frontmatter.related_procedure_ids)
        ? p.concept.frontmatter.related_procedure_ids
            .filter((v): v is string => typeof v === "string")
            .map((v) => v.trim())
            .filter((v) => v.length > 0)
        : [];
      const faqSources = (p.concept.sources ?? [])
        .filter((s) => typeof s.resource === "string" && s.resource.trim().length > 0)
        .map((s) => ({
          resource: s.resource,
          ...(typeof s.title === "string" && s.title.trim().length > 0
            ? { title: s.title.trim() }
            : {}),
        }));
      const single = faqJsonLdItems.items.length === 1;
      for (const [index, item] of faqJsonLdItems.items.entries()) {
        if (!item.answerMarkdown.trim()) continue;
        const anchor = item.anchorId ? `#${encodeURIComponent(item.anchorId)}` : "";
        const entryId = pageId
          ? single
            ? pageId
            : item.anchorId
              ? `${pageId}-${item.anchorId}`
              : `${pageId}-${index + 1}`
          : undefined;
        faqData.push({
          ...(entryId ? { id: entryId } : {}),
          page: p.concept.title,
          question: item.question,
          answer: plainTextFromHtml(faqAnswerHtmls[index]).trim() || item.answerMarkdown,
          answer_markdown: item.answerMarkdown.trim(),
          url: (canonicalUrl ?? outRel) + anchor,
          lang: pageLang,
          updated: updated ?? p.concept.timestamp ?? "",
          ...(keywords.length > 0 ? { keywords } : {}),
          ...(category ? { category } : {}),
          ...(relatedProcedureIds.length > 0 ? { related_procedure_ids: relatedProcedureIds } : {}),
          ...(faqSources.length > 0 ? { sources: faqSources } : {}),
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

    const commonJsonLd = {
      title: p.concept.title,
      description: p.concept.description ?? extractDescription(p.concept.body) ?? undefined,
      url: canonicalUrl ?? outRel,
      datePublished: p.concept.timestamp,
      dateModified: updated ?? p.concept.timestamp,
      author,
      siteTitle: config.site.title,
      lang: pageLang,
      aiDisclosure: pageAiFlags.jsonLd && aiDisclosure ? aiDisclosure : undefined,
      associatedMedia: associatedMedia.length > 0 ? associatedMedia : undefined,
      organization: siteOrganization,
      frontmatter: p.concept.frontmatter,
    };

    const jsonLd = isSearch
      ? ""
      : effectiveType === "dataset"
        ? buildDatasetPageJsonLd(
            { slug, url: canonicalUrl ?? outRel, concept: p.concept },
            pageAiFlags.jsonLd,
          )
        : effectiveType === "faq" && faqJsonLdItems && faqAnswerHtmls
          ? buildFaqPageJsonLd({
              ...commonJsonLd,
              items: faqJsonLdItems.items,
              answerHtmls: faqAnswerHtmls,
            })
          : effectiveType === "glossary" && glossaryResolved && glossaryDefinitionHtmls
            ? buildGlossaryPageJsonLd({
                ...commonJsonLd,
                terms: glossaryResolved.items,
                definitionHtmls: glossaryDefinitionHtmls,
              })
            : effectiveType === "glossary-term" && glossaryTermMeta
              ? buildGlossaryTermJsonLd({
                  ...commonJsonLd,
                  termId: glossaryTermMeta.termId,
                  inDefinedTermSet:
                    glossaryTermMeta.inDefinedTermSet &&
                    baseUrl &&
                    !/^(?:[a-z]+:|\/)/i.test(glossaryTermMeta.inDefinedTermSet)
                      ? `${baseUrl}/${glossaryTermMeta.inDefinedTermSet}`
                      : glossaryTermMeta.inDefinedTermSet,
                  definitionHtml: termDefinitionHtml ?? "",
                  definitionMarkdown: p.concept.body,
                  seeAlso: glossaryTermMeta.seeAlso,
                })
              : effectiveType === "reference"
                ? buildReferencePageJsonLd({
                    ...commonJsonLd,
                    resource: p.concept.resource,
                    tags: p.concept.tags,
                  })
                : buildCreativeWorkJsonLd({
                    ...commonJsonLd,
                    workType: resolveCatalogCreativeWorkType(p.concept, docsMode),
                    licenseUrl: siteLicenseUrl,
                  });

    const breadcrumbJsonLd =
      siteFindability.breadcrumbs && !isSearch && effectiveType !== "index" && canonicalUrl
        ? buildBreadcrumbJsonLd({
            items: breadcrumbItemsForPage({
              baseUrl,
              homeTitle: config.site.title,
              pageTitle: p.concept.title,
              pageUrl: canonicalUrl,
            }),
          })
        : "";

    const fontCss = await ctx.fontCssFor(p.concept, rootPrefix, pageLang, bodyHtml);
    const headerSearch = ctx.headerSearchFor(rootPrefix, {
      docsLayout: isDocsPage,
      isSearch,
    });
    const extraHead = isSearch
      ? [...buildSearchHead(rootPrefix, searchHeadOptions), ...(diagramHead ? [diagramHead] : [])]
      : [
          ...(jsonLd ? [jsonLd] : []),
          ...(breadcrumbJsonLd ? [breadcrumbJsonLd] : []),
          ...(headerSearch.extraHead ?? []),
          ...(diagramHead ? [diagramHead] : []),
        ];
    if (isGovXmlViewer) {
      const useStrictEmbed =
        isStrictEmbedViewerMode(p.concept.frontmatter) && Boolean(emittedStrictViewer);
      extraHead.push(
        ...buildGovXmlViewerHead(rootPrefix, {
          ...(govXmlViewerEmitted?.integrity.cssSha384
            ? { cssIntegrity: govXmlViewerEmitted.integrity.cssSha384 }
            : {}),
          ...(govXmlViewerEmitted?.integrity.mjsSha384
            ? { mjsIntegrity: govXmlViewerEmitted.integrity.mjsSha384 }
            : {}),
          ...(useStrictEmbed
            ? {
                strictEmbed: true,
                ...(govXmlViewerEmitted?.integrity.strictEmbedHostSha384
                  ? {
                      strictEmbedHostIntegrity: govXmlViewerEmitted.integrity.strictEmbedHostSha384,
                    }
                  : {}),
              }
            : {}),
        }),
      );
    }
    if (isSendReceiptVerifier) extraHead.push(...buildSendReceiptVerifierHead(rootPrefix));
    if (contact && outRel === contact.page) extraHead.push(contactStyleHead(rootPrefix));
    const pagePolicy = siteUsagePolicy.enabled
      ? resolveEffectivePagePolicy(siteUsagePolicy, outRel, p.concept.frontmatter.usage_policy)
      : undefined;
    if (pagePolicy) {
      for (const w of pagePolicy.warnings) {
        process.stderr.write(`[sorane] ${p.relPath}: warning: ${w}\n`);
      }
      ctx.pagePolicyEntries.push({
        slug,
        outRel,
        pageUrl: canonicalUrl ?? outRel,
        effective: pagePolicy,
      });
      ctx.pagePolicyByUrl.set(canonicalUrl ?? outRel, { slug, effective: pagePolicy });
      if (pagePolicy.overridden) {
        ctx.usagePolicyBySource.set(p.relPath.replace(/\\/g, "/"), pagePolicy.directives);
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
      ogLocaleAlternates: pageOgLocaleAlternates.length > 0 ? pageOgLocaleAlternates : undefined,
      extraHead: extraHead.length > 0 ? extraHead : undefined,
      showArchiveNav: showArchiveInHeader,
      searchPath: searchNavPath,
      docsLayout: isDocsPage,
      docsSidebarHtml: isDocsPage ? docsSidebarHtml(docsNav, outRel, outRel, pageLang) : undefined,
      headerSearchHtml: headerSearch.headerSearchHtml,
      dcatCatalogLinks,
      usagePolicyMeta: pageUsagePolicyMeta,
      usagePolicyFooterHtml: pageUsagePolicyFooterHtml,
    });
    ctx.builtPages += 1;

    ctx.siteEntries.push({
      url: outRel,
      lastmod: resolveSitemapLastmod(p.concept.timestamp, updated),
      isIndex: false,
    });
    ctx.catalogInputs.push({
      slug,
      url: canonicalUrl ?? outRel,
      concept: p.concept,
      localeId: pageLocale.localeId,
      groupKey: translationGroupKey(p, i18n),
      lang: pageLang,
    });
  }

  if (ctx.glossaryTermEntries.length > 0) {
    const termsIndexRel = "glossary/terms/index.html";
    const bundlePath = "okf/glossary.tar.gz";
    const exportTerms = buildOutputs.glossary_bundle && !previewMode && !includeDrafts;
    if (exportTerms) {
      const entries = glossary.terms.map(({ source, slug }) => ({
        slug,
        concept: {
          ...source.concept,
          body: glossary.bundleBodies.get(source) ?? source.concept.body,
        },
      }));
      if (new Set(entries.map((entry) => entry.slug)).size !== entries.length) {
        throw new Error("glossary_bundle requires unique glossary-term filenames");
      }
      mkdirSync(join(outDir, "okf"), { recursive: true });
      writeFileSync(
        join(outDir, bundlePath),
        await buildOkfBundle(entries, {
          title: config.site.title + (config.site.lang.startsWith("ja") ? " 用語集" : " Glossary"),
        }),
      );
    }
    const termsIndexHtml = renderGlossaryTermIndexBody(config.site.title, ctx.glossaryTermEntries, {
      fromRel: termsIndexRel,
      lang: config.site.lang,
      topicsHtml: topics?.glossaryLinks(termsIndexRel, config.site.lang),
      bundleHref: exportTerms ? relLinkFrom(termsIndexRel, bundlePath) : undefined,
    });
    const termsIndexConcept = syntheticConcept(
      `${config.site.title} — ${config.site.lang.startsWith("ja") ? "用語一覧" : "Glossary terms"}`,
    );
    const termsIndexRoot = rootPrefixFromRel(termsIndexRel);
    const termsIndexFontCss = await ctx.fontCssFor(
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
      hasDefinedTerm: ctx.glossaryTermEntries.map(({ href, title, termId }) => {
        const url = baseUrl ? `${baseUrl}/${href}` : relLinkFrom(termsIndexRel, href);
        return {
          "@type": "DefinedTerm",
          name: title,
          url,
          ...(termId ? { "@id": `${url}#${termId}`, termCode: termId } : {}),
        };
      }),
    });
    const termsIndexChrome = ctx.headerSearchFor(termsIndexRoot, { isSearch: false });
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
    ctx.builtPages += 1;
    ctx.siteEntries.push({ url: termsIndexRel, lastmod: undefined, isIndex: false });
    ctx.recordGeneratedList(
      termsIndexRel,
      termsIndexConcept.title,
      config.site.lang,
      termsIndexHtml,
    );
  }

  const directoryIndexes = discoverDirectoryIndexes(parsed, config, i18n, {
    reservedRelPaths: reservedFiles.map((f) => f.rel),
  });
  const directoryIndexBundleRows: DirectoryIndexBundleRow[] = [];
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
    const indexChrome = ctx.headerSearchFor(indexRoot, { isSearch: false });
    const indexFontCss = await ctx.fontCssFor(indexConcept, indexRoot, indexLang, bodyHtml);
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
    ctx.builtPages += 1;
    ctx.siteEntries.push({ url: outRel, lastmod: undefined, isIndex: false });
    ctx.recordGeneratedList(outRel, indexConcept.title, indexLang, bodyHtml);
    directoryIndexBundleRows.push({
      path: directoryIndexBundlePath(spec),
      content: directoryIndexOkfMarkdown(spec),
    });
  }

  return directoryIndexBundleRows;
}
