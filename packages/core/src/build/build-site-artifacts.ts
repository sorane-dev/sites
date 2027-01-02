import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { gzipSync } from "node:zlib";
import {
  buildBundleEntries,
  buildBundleRootIndex,
  buildKnowledgeIr,
  buildOkfcRegistry,
  conceptIdFor,
  okfcRegistryToJson,
  packOkfcFromIr,
  sliceKnowledgeIr,
  type KnowledgeIr,
  type OkfcRegistryBundle,
} from "@sorane/okf";
import { parseAiDisclosure, resolveAiDisclosureFlags } from "../opendata/ai-disclosure.ts";
import {
  includePageInBuild,
  isSystemPage,
  outHtmlRelForParsed,
  slugFromRel,
  type BuildContext,
  type BuildTopicPage,
  type DirectoryIndexBundleRow,
} from "./build-context.ts";
import { buildCatalogJsonLd } from "../opendata/catalog.ts";
import {
  buildCatalogDcatJsonLd,
  buildCatalogDcatTurtle,
  hasDcatCatalogDatasets,
} from "../opendata/catalog-dcat.ts";
import {
  CONTACT_CSS,
  CONTACT_CSS_FILE,
  CONTACT_SCRIPT,
  CONTACT_SCRIPT_FILE,
  loadContactSendScript,
} from "../web/contact.ts";
import { llmsContactSection } from "../opendata/findability.ts";
import { buildCloudflareOpsManifest, llmsHostingSection } from "../config/hosting-cloudflare.ts";
import { resolvePageLocaleInfo } from "../config/i18n.ts";
import { isNotFoundSource } from "../render/not-found.ts";
import { resolveOkfcBuildConfig } from "../config/okfc-config.ts";
import { resolveOkfcPackPlans, toOkfcEligible } from "./okfc-units.ts";
import { buildCsvwFiles, buildFrictionlessDataPackage } from "../opendata/open-data-package.ts";
import { isRedirectPage } from "../security/redirects.ts";
import { resolveSafeUnderDir } from "../security/safe-path.ts";
import { llmsLicenseSection } from "../config/site-license.ts";
import {
  buildAtomFeed,
  buildLlmsTxt,
  buildRobotsTxt,
  buildSitemapXml,
  type FeedEntry,
} from "./site-meta.ts";
import {
  SORANE_PORTAL_WELL_KNOWN_PATH,
  SORANE_SEND_WELL_KNOWN_PATH,
  WEBFINGER_WELL_KNOWN_PATH,
} from "../web/sorane-send.ts";
import { tarBytes } from "./tar.ts";
import {
  ODRL_POLICY_FILENAME,
  TDMREP_WELL_KNOWN_PATH,
  buildOdrlPolicyJsonLd,
  buildTdmRepJson,
  llmsUsagePolicySection,
  policyUriForPage,
} from "../opendata/usage-policy.ts";
import { buildWebMcpContent, webMcpUpdated, type WebMcpPack } from "../web/webmcp-content.ts";
import { loadMarkPassages } from "../web/webmcp-passages.ts";

/** Feed / robots / sitemap / ODRL / DCAT / OKF bundle / OKFC / contact アセットを出力する。 */
export async function emitSiteFeedsAndCatalogs(
  ctx: BuildContext,
  directoryIndexBundleRows: readonly DirectoryIndexBundleRow[],
): Promise<{ readonly webmcpPacks: WebMcpPack[]; readonly siteIr?: KnowledgeIr }> {
  const {
    config,
    outDir,
    staticDirForMeta,
    baseUrl,
    includeDrafts,
    buildOutputs,
    translationMap,
    parsed,
    reservedFiles,
    articleSummaries,
    docsMode,
    siteOrganization,
    siteLicense,
    siteUsagePolicy,
    sitePolicyUri,
    siteContentSignal,
    siteFindability,
    siteAiFlags,
    siteSend,
    contact,
    dcatCatalogEnabled,
    dcatTurtleEnabled,
    autoDistributionMeta,
    datapackageEnabled,
    csvwEnabled,
    diagramConfig,
    sourceToUrl,
    glossary,
    siteEntries,
    catalogInputs,
    pagePolicyEntries,
    pagePolicyByUrl,
  } = ctx;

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
    if (siteSend.portalPointerJson) {
      const portalPath = join(outDir, SORANE_PORTAL_WELL_KNOWN_PATH);
      mkdirSync(dirname(portalPath), { recursive: true });
      writeFileSync(portalPath, siteSend.portalPointerJson, "utf8");
      process.stdout.write(`[sorane] portal pointer → ${SORANE_PORTAL_WELL_KNOWN_PATH}\n`);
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
    if (!ctx.contactRendered) throw new Error("contact_page_not_built");
    if (contact.transport === "sorane-send") {
      const { script, fileName } = loadContactSendScript();
      writeFileSync(join(outDir, "assets", fileName), script, "utf8");
    } else {
      writeFileSync(join(outDir, "assets", CONTACT_SCRIPT_FILE), CONTACT_SCRIPT, "utf8");
    }
    writeFileSync(join(outDir, "assets", CONTACT_CSS_FILE), CONTACT_CSS, "utf8");
  }
  const webmcpPacks: WebMcpPack[] = [];
  let okfcSiteEnabled = false;
  let siteIr: KnowledgeIr | undefined;
  if (buildOutputs.okfc) {
    const okfcCfg = resolveOkfcBuildConfig(config.build.okfc, true);
    okfcSiteEnabled = okfcCfg.site;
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
    siteIr = buildKnowledgeIr(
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
        const planConcepts = new Set(plan.concepts.map((item) => item.concept));
        webmcpPacks.push({
          id: plan.id, path: plan.outRel, title: plan.meta.title,
          description: plan.meta.description, concept_count: okfcResult.conceptCount,
          pages: eligible.filter((entry) => planConcepts.has(entry.concept))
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
  }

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
        okfc: okfcSiteEnabled,
        okfcBundles: okfcPackPlans.length > 0 ? okfcPackPlans : undefined,
        extraSections: llmsExtraSections,
      }),
      "utf8",
    );
  }

  return { webmcpPacks, siteIr };
}

/** 検索インデックスと WebMCP コンテンツアセットを出力する。 */
export async function emitSiteSearchAssets(
  ctx: BuildContext,
  topicPages: readonly BuildTopicPage[],
  webmcpPacks: readonly WebMcpPack[],
  webpubSearchChunks: readonly import("../publications/webpub-reader.ts").WebPubSearchChunk[] = [],
  siteIr?: KnowledgeIr,
): Promise<void> {
  const {
    cwd,
    config,
    contentDir,
    outDir,
    i18n,
    parsed,
    siteAiFlags,
    security,
    webmcp,
    webmcpFeatures,
    webmcpEnabled,
    searchHeadOptions,
    searchPageRel,
    headerSearchEnabled,
    searchPackageAvailable,
    sourceToUrl,
    topics,
    siteEntries,
    generatedLists,
  } = ctx;

  // An incremental build may no longer emit a search UI at all.
  rmSync(join(outDir, "assets/webmcp-content.json"), { force: true });
  if (!(searchPageRel || headerSearchEnabled || (webmcpEnabled && searchPackageAvailable))) {
    return;
  }

  try {
    const { emitSearchAssets, searchChunksFromKnowledgeIr } = await import("@sorane/search");
    const emitted = new Set(siteEntries.map(entry => entry.url));
    const searchEligible = parsed.filter((p) =>
      !isSystemPage(p.concept) && !isNotFoundSource(p.relPath) && !isRedirectPage(p.concept.frontmatter) &&
      emitted.has(outHtmlRelForParsed(p, config, i18n)));
    const searchPathById = new Map<string, string>();
    const metadataBySource = new Map<string, { lang: string; updated?: string }>();
    const disclosureMap = new Map<string, string>();
    const webpubUrlBySource = new Map<string, string>();
    for (const p of searchEligible) {
      const source = p.relPath.replace(/\\/g, "/");
      searchPathById.set(
        conceptIdFor(p.concept.type, source.replace(/\.md$/i, "")),
        source,
      );
      metadataBySource.set(source, { lang: resolvePageLocaleInfo(p, config, i18n).lang, updated: webMcpUpdated(p.concept) });
      if (siteAiFlags.machineReadable) {
        const disclosure = parseAiDisclosure(p.concept.frontmatter);
        if (disclosure) {
          disclosureMap.set(source, disclosure.digitalSourceType);
        }
      }
    }
    for (const chunk of webpubSearchChunks) {
      webpubUrlBySource.set(chunk.source, chunk.url);
      if (!metadataBySource.has(chunk.source)) {
        metadataBySource.set(chunk.source, {
          lang: chunk.lang,
          ...(chunk.timestamp ? { updated: chunk.timestamp } : {}),
        });
      }
    }
    const resolveSourceUrl = (source: string): string =>
      webpubUrlBySource.get(source) ?? sourceToUrl.get(source) ?? source.replace(/\.md$/i, ".html");
    let searchIr: KnowledgeIr;
    if (siteIr) {
      const existingById = new Map(siteIr.concepts.map((c) => [c.id, c]));
      const reusedIds = new Set<string>();
      const missing: Array<{ concept: (typeof searchEligible)[number]["concept"]; slug: string }> = [];
      for (const p of searchEligible) {
        const slug = p.relPath.replace(/\\/g, "/").replace(/\.md$/i, "");
        const id = conceptIdFor(p.concept.type, slug);
        const hit = existingById.get(id);
        if (hit && hit.concept === p.concept) {
          reusedIds.add(id);
        } else {
          missing.push({ concept: p.concept, slug });
        }
      }
      const sliced = sliceKnowledgeIr(siteIr, reusedIds);
      if (missing.length === 0) {
        searchIr = sliced;
      } else {
        const extraIr = buildKnowledgeIr(missing, { sourcePathByConceptId: searchPathById });
        const concepts = [...sliced.concepts, ...extraIr.concepts].sort((a, b) =>
          a.id < b.id ? -1 : a.id > b.id ? 1 : 0,
        );
        const chunks = [...sliced.chunks, ...extraIr.chunks].sort((a, b) => {
          const c = a.concept_id.localeCompare(b.concept_id);
          return c !== 0 ? c : a.chunk_index - b.chunk_index;
        });
        searchIr = { concepts, chunks };
      }
    } else {
      searchIr = buildKnowledgeIr(
        searchEligible.map((p) => ({
          concept: p.concept,
          slug: p.relPath.replace(/\\/g, "/").replace(/\.md$/i, ""),
        })),
        { sourcePathByConceptId: searchPathById },
      );
    }
    const webmcpContent = webmcpFeatures.read_page || webmcpFeatures.datasets || webmcpFeatures.knowledge_packs || webmcpFeatures.mark_chunks_dir
      ? buildWebMcpContent(searchIr, {
        webmcp, metadataBySource,
        markPassages: webmcpFeatures.mark_chunks_dir
          ? loadMarkPassages(cwd, webmcpFeatures.mark_chunks_dir, metadataBySource.keys())
          : undefined,
        generatedPages: [...topicPages, ...generatedLists], siteLang: config.site.lang,
        topicIds: topics ? href => topics.ids(href) : undefined,
        sourceToUrl: resolveSourceUrl,
        machineReadable: siteAiFlags.machineReadable,
        defaultLicense: config.site.open_data?.default_license,
        publisher: config.site.organization,
        packs: [...webmcpPacks],
      }) : undefined;
    const irChunks = searchChunksFromKnowledgeIr(searchIr).map(chunk => {
      const url = sourceToUrl.get(chunk.source);
      return topics && url
        ? { ...chunk, tags: topics.searchTags(url, chunk.headingSlug, chunk.tags) }
        : chunk;
    });
    const combinedChunks = [
      ...irChunks,
      ...webpubSearchChunks.map((c) => ({
        source: c.source,
        chunkIndex: c.chunkIndex,
        text: c.text,
        headingPath: c.headingPath,
        headingSlug: c.headingSlug,
        docType: c.docType,
        title: c.title,
        timestamp: c.timestamp,
        tags: c.tags,
      })),
    ];
    await emitSearchAssets({
      outDir,
      chunks: combinedChunks,
      contentDir,
      disclosureMap,
      machineReadable: siteAiFlags.machineReadable,
      snippetOnly: security.search_snippet_only,
      metadataBySource,
      webmcpContent,
      navigationPages: webmcpContent?.pages,
      searchPageRel,
      offlineServiceWorker: searchHeadOptions.offlineServiceWorker,
      sourceToUrl: resolveSourceUrl,
      onProgress: (message) => process.stdout.write(`[sorane] ${message}\n`),
    });
  } catch (err) {
    const { isOptionalModuleMissing, warnOptionalPackageMissing } = await import(
      "../config/optional-dep.ts"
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
