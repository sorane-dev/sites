export { runBuild, type BuildOptions, type BuildResult } from "./build/build.ts";
export { emitPwaAssets, type PwaConfig } from "./build/pwa.ts";
export {
  collectAllRedirectRules,
  formatRedirectsFile,
  isRedirectPage,
  type RedirectRule,
} from "./security/redirects.ts";
export type { RedirectRuleConfig } from "./config/config.ts";
export {
  exportMarkdownBodyToDocx,
  runDocxExport,
  type ExportDocxBodyOptions,
  type RunDocxExportOptions,
  type RunDocxExportResult,
} from "./export/docx.ts";
export {
  runPdfExport,
  type PdfEngine,
  type RunPdfExportOptions,
  type RunPdfExportResult,
} from "./export/pdf.ts";
export {
  prepareHtmlForPdf,
  prepareHtmlForPdfAsync,
  type PrepareHtmlForPdfOptions,
} from "./export/pdf-html.ts";
export {
  extractLocalStylesheets,
  resolveTypesetBinary,
  typesetCliAvailable,
  typesetHtmlToPdf,
  type PdfStandard,
  type TypesetHtmlToPdfOptions,
} from "./export/typeset-cli.ts";
export { pandocCliAvailable, resolvePandocBinary } from "./export/pandoc-cli.ts";
export {
  exportOfficeWithIbisCli,
  ibisOfficeCliAvailable,
  resolveIbisOfficeBinary,
  type IbisOfficeExportFormat,
  type IbisOfficeExportOptions,
  type IbisOfficeExportResult,
} from "./export/ibis-office-cli.ts";
export {
  vivliostyleCliAvailable,
  vivliostyleHtmlToPdf,
  resolveVivliostyleBinary,
  resolveVivliostyleInvocation,
  type VivliostyleHtmlToPdfOptions,
  type VivliostyleInvocation,
} from "./export/vivliostyle-cli.ts";
export {
  detectEncoding,
  scoreUtf8,
  scoreShiftJIS,
  scoreEucJp,
  decodeBytes,
} from "./import/encoding-detect.ts";
export { readImportFile, parseEncodingHint, type EncodingHint } from "./import/decode.ts";
export { detectImportFormat } from "./import/detect-format.ts";
export { parseMtExport } from "./import/adapters/mt.ts";
export { parseHatenaDiaryExport } from "./import/adapters/hatena-diary.ts";
export { parseWordPressWxrExport } from "./import/adapters/wordpress.ts";
export {
  fetchImportImages,
  collectExternalImageUrls,
  rewriteExternalImagesInText,
  type FetchImportImagesOptions,
  type FetchImportImagesResult,
} from "./import/fetch-images.ts";
export { normalizeHatenaKeywordLinks } from "./import/normalize-html.ts";
export {
  parseGjsSubstituteMap,
  loadGlyphSubstitutionMap,
  applyGlyphSubstitution,
  type GlyphSubstitutionMap,
} from "./import/glyph-map.ts";
export { normalizeImportBody, type NormalizeImportBodyOptions } from "./import/normalize-body.ts";
export { runImport, type RunImportOptions, type RunImportResult } from "./import/run-import.ts";
export {
  mergeConfig,
  DEFAULT_CONFIG,
  resolvePermalink,
  resolveWebMcpConfig,
  resolveAiAnswerConfig,
  resolveOkfcBuildConfig,
  type MergeConfigInput,
  type SoraneConfig,
  type SiteFooterConfig,
  type SearchConfig,
  type WebMcpConfig,
  type AiAnswerConfig,
  type OkfConfig,
  type UnknownTypePolicy,
  type DiagramsConfig,
  type GovXmlConfig,
  type GovXmlFontBundleConfig,
  type GovXmlStrictViewerConfig,
  type GovXmlViewerConfig,
  type GovXmlXslCatalogConfig,
  type SlideDeckConfig,
  type SlidesViewerConfig,
  type ViewerConfig,
  type MarkLintConfig,
  type MarkLintProfile,
  type OkfcBuildConfig,
  type OkfcUnitConfig,
  type OkfcUnitMatch,
  type ResolvedOkfcBuildConfig,
} from "./config/config.ts";
export {
  resolveOkfcPackPlans,
  toOkfcEligible,
  type OkfcEligibleConcept,
  type OkfcPackPlan,
} from "./build/okfc-units.ts";
export {
  presetPartial,
  resolveBuildOutputs,
  mergeOutputsConfig,
  LITE_OUTPUTS,
  OKF_SITE_OUTPUTS,
  type SoranePreset,
  type BuildOutputsConfig,
  type ResolvedBuildOutputs,
} from "./config/presets.ts";
export {
  requireOptionalModule,
  importOptionalModule,
  isOptionalModuleMissing,
  formatMissingOptionalMessage,
  installCommandFor,
  detectPackageManager,
  warnOptionalPackageMissing,
  OptionalPackageMissingError,
  type OptionalPackageSpec,
  type RequireOptionalModuleOptions,
} from "./config/optional-dep.ts";
export { normalizeOkfConfig, okfValidateOptions } from "./config/okf-config.ts";
export { validateHeadingWarnings } from "./validate/validate-heading-structure.ts";
export {
  validateSiteContent,
  VALIDATE_JSON_SCHEMA_VERSION,
  type ValidateSiteOptions,
  type ValidateSiteReport,
  type ValidateFileReport,
  type ValidateFinding,
} from "./validate/validate-site.ts";
export {
  validateSoraneYamlConfig,
  KNOWN_SORANE_YAML_TOP_KEYS,
  VALID_SORANE_PRESETS,
  type ConfigValidationFinding,
} from "./validate/validate-config.ts";
export {
  exportAiMarkdownSync,
  type AiMarkdownExportOptions,
} from "./diagrams/ai-markdown.ts";
export {
  GOV_XML_FENCE_LANGUAGES,
  buildGovXmlFormIframe,
  compileGovXmlFences,
  extractXmlStylesheetHref,
  isGovXmlEnabled,
  parseGovXmlFenceAttr,
  resolveConfinedProjectDir,
  resolveGovXmlBinary,
  resolveGovXmlConfig,
  resolveGovXmlViews,
  validateGovXmlViews,
  type CompileGovXmlFencesOptions,
  type ResolvedGovXmlConfig,
  type ResolvedGovXmlViews,
} from "./diagrams/compile-gov-xml.ts";
export {
  DEFAULT_VIEWER_DOCS_URL,
  GOV_XML_VIEWER_ASSETS_SUBDIR,
  buildGovXmlViewerHead,
  buildGovXmlViewerMount,
  buildStrictEmbedViewerMount,
  emitGovXmlViewerAssets,
  isGovXmlViewerView,
  isStrictEmbedViewerMode,
  isValidViewerDocsUrl,
  isValidViewerHelpUrl,
  resolveGovXmlViewerConfig,
  validateGovXmlViewerConfig,
  type BuildGovXmlViewerHeadOptions,
  type BuildGovXmlViewerMountOptions,
  type BuildStrictEmbedViewerMountOptions,
  type EmitGovXmlViewerAssetsOptions,
  type EmitGovXmlViewerAssetsResult,
  type GovXmlViewerIntegrity,
  type ResolvedGovXmlViewerConfig,
} from "./viewer/gov-xml-viewer.ts";
export {
  SEND_RECEIPT_VERIFIER_ASSETS_SUBDIR,
  buildSendReceiptVerifierHead,
  buildSendReceiptVerifierMount,
  emitSendReceiptVerifierAssets,
  getSendReceiptVerifierIntegrity,
  isSendReceiptVerifierView,
  type BuildSendReceiptVerifierMountOptions,
  type SendReceiptVerifierIntegrity,
} from "./viewer/send-receipt-verifier.ts";
export {
  SLIDES_VIEWER_ASSETS_SUBDIR,
  compileSlideDeckWithMark,
  emitConfiguredSlideDecks,
  emitSlidesViewerAssets,
  isSlideViewerView,
  isValidSlideLinkUrl,
  isValidSlideOutPath,
  renderSlideViewerPage,
  resolveSlidesViewerConfig,
  validateSlidesViewerConfig,
  type CompileSlideDeckOptions,
  type EmittedSlideDeckInfo,
  type RenderedSlideDeckBundle,
  type ResolvedSlidesViewerConfig,
} from "./viewer/slides-viewer.ts";
export {
  OPTIONAL_STRICT_VIEWER_FILES,
  REQUIRED_STRICT_VIEWER_FILES,
  applyStrictViewerDataAttributes,
  computeSha384Sri,
  emitFontBundle,
  emitStrictViewerBundle,
  emitXmlSchemas,
  emitXslCatalog,
  sanitizeEmbedOrigin,
  sanitizeMountSubdir,
  sanitizeSameOriginEndpoint,
  verifyStrictViewerTrustedSignature,
  type EmittedFontBundleResult,
  type EmittedStrictViewerResult,
  type EmittedXmlSchemasResult,
  type EmittedXslCatalogResult,
  type FontBundleChunkEntry,
  type FontBundleManifest,
  type StrictViewerSignatureVerificationResult,
  type XslCatalogManifest,
  type XslCatalogManifestEntry,
} from "./viewer/strict-viewer.ts";
export {
  VIEWER_MANIFEST_SCHEMA,
  buildViewerIntegrityManifest,
  computeSha256Hex,
  entryFromBytes,
  formatShortIntegrityFingerprint,
  isValidSha256Hex,
  isValidSha384Sri,
  parseSha256Sums,
  sanitizePinnedSha256,
  sanitizePinnedSha384,
  verifyStrictViewerSourceBundle,
  type BuiltViewerIntegrityManifest,
  type StrictViewerBundleVerificationResult,
  type ViewerIntegrityManifest,
  type ViewerIntegrityProvenance,
  type ViewerManifestFileEntry,
} from "./viewer/viewer-integrity.ts";
export {
  PROVENANCE_MANIFEST_SCHEMA,
  VIEWER_SIGNATURE_SCHEMA,
  buildViewerSignaturePayload,
  generateViewerSigningKeyPair,
  signViewerManifest,
  supportsNativePqcAlgorithm,
  verifyViewerManifestSignature,
  verifyViewerManifestSignatureSync,
  type GeneratedViewerSigningKeyPair,
  type SignViewerManifestEntryInput,
  type SignedManifestSchema,
  type TrustedViewerPublicKey,
  type VerifyViewerSignatureOptions,
  type ViewerManifestSignatureEntry,
  type ViewerManifestSignatureEnvelope,
  type ViewerSignatureAlgorithm,
  type ViewerSignatureVerificationResult,
} from "./viewer/viewer-signature.ts";
export {
  VIEWER_VERIFY_REPORT_SCHEMA,
  verifyViewerDeployment,
  type VerifiedViewerFileReport,
  type VerifyViewerDeploymentOptions,
  type VerifyViewerDeploymentReport,
  type ViewerCspAuditReport,
} from "./viewer/verify-viewer.ts";
export {
  buildContactSendContentSecurityPolicy,
  buildContentSecurityPolicy,
  buildSecurityHeadersFile,
  buildStandaloneOfflineViewerContentSecurityPolicy,
  buildStrictCspViewerContentSecurityPolicy,
  buildStrictCspViewerWorkerContentSecurityPolicy,
  buildViewerContentSecurityPolicy,
  extractStrictViewerEmbedOrigin,
  isStandaloneOfflineViewerHtmlHead,
  isStrictCspViewerHtmlHead,
  type BuildSecurityHeadersOptions,
  type StandaloneViewerHeaderTarget,
} from "./security/security-headers.ts";
export {
  SECURITY_TXT_WELL_KNOWN_PATH,
  buildSecurityTxt,
  emitSecurityTxt,
  type BuildSecurityTxtOptions,
  type EmitSecurityTxtOptions,
} from "./security/security-txt.ts";
export {
  computeSha384Integrity,
  extractInlineAssetHashes,
  injectHtmlSubresourceIntegrity,
  injectSiteSubresourceIntegrity,
  type InlineAssetHashes,
} from "./security/sri.ts";
export type { SecurityTxtConfig } from "./config/config.ts";
export {
  SORANE_PORTAL_POINTER_SCHEMA,
  SORANE_PORTAL_WELL_KNOWN_PATH,
  SORANE_SEND_WEBFINGER_REL,
  SORANE_SEND_WELL_KNOWN_PATH,
  SORANE_SEND_WELL_KNOWN_SCHEMA,
  WEBFINGER_WELL_KNOWN_PATH,
  buildSoraneSendWebFinger,
  computeDidJwkKeyHash,
  loadAndValidateSiteSend,
  resolveSiteSendConfig,
  validateSoranePortalPointer,
  validateSoraneSendDescriptor,
  type LoadedSiteSendBundle,
  type ResolvedSiteSendConfig,
  type SiteSendConfig,
  type SiteSendValidationFinding,
  type SoranePortalPointerV1,
  type SoraneSendDepartmentEndpoint,
  type SoraneSendRelayEndpoint,
  type SoraneSendWebFingerDocument,
  type SoraneSendWellKnownDescriptor,
} from "./web/sorane-send.ts";
export { processStaticAssets, type StaticAssetPassResult } from "./build/static-assets.ts";
export {
  DEFAULT_C2PA_FORMATS,
  buildC2paManifestConfig,
  c2patoolAvailable,
  inspectC2paManifest,
  isC2paRasterPath,
  isC2paSupportedPath,
  probeC2paManifest,
  resolveC2paCredentials,
  signRasterWithC2pa,
  type C2paInspectionReport,
  type C2paManifestContext,
  type C2paSiteMetadata,
} from "./opendata/c2pa-pass.ts";
export {
  PROVENANCE_VERIFY_REPORT_SCHEMA,
  buildSiteProvenanceManifest,
  verifyProvenanceDeployment,
  type BuiltSiteProvenanceManifest,
  type ProvenanceAssetRecord,
  type ProvenanceC2paRecord,
  type SiteProvenanceManifest,
  type VerifiedProvenanceAssetReport,
  type VerifyProvenanceDeploymentOptions,
  type VerifyProvenanceDeploymentReport,
} from "./opendata/provenance-manifest.ts";
export {
  buildIptcXmpExiftoolArgs,
  hasImageMetadataFields,
  resolveIptcDataMiningUri,
} from "./opendata/iptc-xmp-pass.ts";
export {
  loadAssetProvenance,
  resolveC2paCreateIntent,
  type AssetIngredientEntry,
  type AssetIngredientRelationship,
  type AssetProvenanceEntry,
} from "./opendata/asset-provenance.ts";
export {
  buildPage,
  extractDescription,
  renderArticleBody,
  renderIndexBody,
  rootPrefixFromRel,
  relLinkFrom,
  buildSearchMount,
  buildSearchHead,
  isSearchView,
  sanitizeListDescription,
  articleFontClass,
  renderFeaturedExcerpt,
  buildWebSiteJsonLd,
} from "./render/ssg.ts";
export { siteLabels, type SiteLabels } from "./config/site-labels.ts";
export type { FeaturedMode } from "./config/config.ts";
export {
  renderMarkdown,
  rewriteLinks,
  escapeHtml,
  serializeJsonLdScript,
  stripDuplicateTitleHeading,
} from "./render/render.ts";
export { isSafeUrl } from "./security/safe-url.ts";
export { isPathInside, resolveSafeUnderDir } from "./security/safe-path.ts";
export { buildCatalogJsonLd, type CatalogEntry } from "./opendata/catalog.ts";
export {
  buildCsvwFiles,
  buildFrictionlessDataPackage,
  enrichDistributionsFromStaticDir,
  normalizeTableFieldType,
  parseCsvHeaderColumns,
  parseFrontmatterTableSchema,
  parseMarkdownSchemaTable,
  resolveDatasetTableSchema,
  resolveStaticDistributionPath,
  validateCsvSchemaWarnings,
  type BuildCsvwOptions,
  type BuildDataPackageOptions,
  type CsvwOutputFile,
  type TableFieldType,
  type TableSchemaField,
} from "./opendata/open-data-package.ts";
export type {
  OpenDataSeriesConfig,
  OpenDataServiceConfig,
  SiteMcpConfig,
  SiteOpenDataConfig,
} from "./config/config.ts";
export {
  buildCatalogDcatJsonLd,
  buildCatalogDcatTurtle,
  hasDcatCatalogDatasets,
  type BuildCatalogDcatOptions,
} from "./opendata/catalog-dcat.ts";
export {
  EU_HVD_CATEGORY_URIS,
  EU_HVD_LEGISLATION_URI,
  parseChecksum,
  parseContactPoint,
  parseDistributions,
  parsePublisher,
  parseStringOrArray,
  resolveAccrualPeriodicity,
  resolveApplicableLegislationUri,
  resolveEuDataThemeUri,
  resolveHvdCategoryUri,
  resolveLicenseUrl,
  resolveMediaType,
  validateHvdWarnings,
  type ContactPointRef,
  type DistributionRef,
  type ParsedChecksum,
  type PublisherRef,
} from "./opendata/open-data.ts";
export {
  ODRL_POLICY_FILENAME,
  TDMREP_WELL_KNOWN_PATH,
  buildOdrlPolicyJsonLd,
  buildTdmRepJson,
  formatContentSignal,
  llmsUsagePolicySection,
  parseFrontmatterUsagePolicy,
  policyUriForPage,
  policyUriForSite,
  resolveEffectivePagePolicy,
  resolveExplicitPolicyUrl,
  resolveSiteUsagePolicy,
  resolveTdmPolicyUrl,
  resolveTdmReservation,
  usagePolicyFooterHtml,
  validateUsagePolicyConfig,
  type EffectivePagePolicy,
  type FrontmatterPolicyOverrideMode,
  type PagePolicyEntry,
  type PolicyDecision,
  type ResolvedUsagePolicy,
  type SiteUsagePolicyConfig,
  type TdmRepEntry,
  type UsagePolicyDirectives,
  type UsagePolicyRuleConfig,
} from "./opendata/usage-policy.ts";
export {
  buildRobotsTxt,
  buildSitemapXml,
  buildLlmsTxt,
  buildAtomFeed,
  type SiteEntry,
  type FeedEntry,
  type LlmsTxtOptions,
} from "./build/site-meta.ts";
export {
  resolveCopyrightNotice,
  resolveSiteLicense,
  siteLicenseFooterMeta,
  llmsLicenseSection,
  type ResolvedSiteLicense,
  type SiteLicenseSpec,
} from "./config/site-license.ts";
export {
  isDraftFrontmatter,
  previewSiteBannerHtml,
  draftPageBannerHtml,
} from "./build/preview-banner.ts";
export { isNotFoundSource } from "./render/not-found.ts";
export { resolvePreviewFilePath, startPreviewServer } from "./build/preview-server.ts";
export {
  docsNavLinks,
  isDocsNavLink,
  type DocsNavEntry,
  type DocsNavLink,
  type DocsNavSection,
} from "./render/docs.ts";
export {
  buildBreadcrumbJsonLd,
  creativeWorkFindabilityFields,
  organizationFromSite,
  resolveSitemapLastmod,
  type OrganizationSpec,
} from "./opendata/findability.ts";
export { validateDiagramAltWarnings } from "./diagrams/validate-diagram-alt.ts";
export { resolveOgImageUrl, ogLocaleFromLang } from "./render/og-meta.ts";
export {
  resolveI18nContext,
  resolvePageLocaleInfo,
  hreflangAlternatesForPage,
  type I18nContext,
  type SiteI18nConfig,
} from "./config/i18n.ts";
export {
  resolveEmergencyBanner,
  emergencyBannerHtml,
  type SiteEmergencyConfig,
} from "./render/emergency-banner.ts";
export {
  parseRevisionHistory,
  revisionHistoryHtml,
  validateRevisionFindings,
  type RevisionEntry,
} from "./render/revision-history.ts";
export {
  buildCloudflareOpsManifest,
  llmsHostingSection,
  isCloudflareHostingEnabled,
  RECOMMENDED_LOGPUSH_FIELDS,
  CLOUDFLARE_OPS_SCHEMA_VERSION,
  type CloudflareOpsManifest,
  type SiteHostingConfig,
} from "./config/hosting-cloudflare.ts";

export {
  extendWebMcpLists,
  webMcpGeneratedList,
  webMcpListSection,
  type WebMcpListItem,
} from "./web/webmcp-lists.ts";
export {
  parsePublicationMeta,
  renderPublicationHeroHtml,
  renderPublicationSectionsHtml,
  type PublicationArtifact,
  type PublicationChapter,
  type PublicationChapterLink,
  type PublicationCta,
  type PublicationEdition,
  type PublicationLandingMeta,
} from "./publications/publication-landing.ts";
export {
  emitWebPubPublications,
  extractChapterHeadings,
  extractDocumentInnerHtml,
  extractHtmlLang,
  extractHtmlTitle,
  extractJsonLdScripts,
  extractLinkedStylesheets,
  extractMetaContent,
  extractSearchChunksFromChapter,
  renderWebPubReaderBody,
  sanitizePublicationMountPath,
  type WebPubChapterItem,
  type WebPubHeading,
  type WebPubMountResult,
  type WebPubSearchChunk,
} from "./publications/webpub-reader.ts";
export type {
  WebPubPublicationConfig,
  WebPubPublicationEditionLink,
} from "./config/config.ts";
export {
  buildCmsPublicationManifest,
  type CmsArtifactKind,
  type CmsPublicationManifestArtifact,
  type CmsPublicationManifestEntry,
  type CmsPublicationReleaseManifest,
} from "./publications/publication-manifest.ts";
export {
  isPubliclyReleasable,
  resolveClassification,
  stripInternalAndRedacted,
} from "./security/classification-gate.ts";
export { resolveContact } from "./web/contact.ts";
