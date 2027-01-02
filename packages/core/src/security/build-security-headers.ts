import { existsSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { ResolvedContact } from "../web/contact.ts";
import type { SecurityConfig } from "../config/config.ts";
import {
  buildSecurityHeadersFile,
  extractStrictViewerEmbedOrigin,
  isStandaloneOfflineViewerHtmlHead,
  isStrictCspViewerHtmlHead,
  type BuildSecurityHeadersOptions,
  type PathPolicyHeaders,
  type StandaloneViewerHeaderTarget,
} from "./security-headers.ts";
import { SECURITY_TXT_WELL_KNOWN_PATH } from "./security-txt.ts";
import { extractInlineAssetHashes } from "./sri.ts";
import {
  SORANE_PORTAL_WELL_KNOWN_PATH,
  SORANE_SEND_WELL_KNOWN_PATH,
  WEBFINGER_WELL_KNOWN_PATH,
} from "../web/sorane-send.ts";
import {
  ODRL_POLICY_FILENAME,
  formatContentSignal,
  resolveEffectivePagePolicy,
  resolveExplicitPolicyUrl,
  resolveTdmPolicyUrl,
  resolveTdmReservation,
  type PagePolicyEntry,
  type ResolvedUsagePolicy,
} from "../opendata/usage-policy.ts";
import type {
  EmittedStrictViewerResult,
  EmittedXmlSchemasResult,
} from "../viewer/strict-viewer.ts";

export interface CollectPathPolicyHeadersOptions {
  readonly siteUsagePolicy: ResolvedUsagePolicy;
  readonly pagePolicyEntries: readonly PagePolicyEntry[];
  readonly baseUrl: string;
}

export function collectPathPolicyHeaders({
  siteUsagePolicy,
  pagePolicyEntries,
  baseUrl,
}: CollectPathPolicyHeadersOptions): PathPolicyHeaders[] {
  const computedPathPolicies: PathPolicyHeaders[] = [];
  if (!siteUsagePolicy.enabled) return computedPathPolicies;

  const seenLocations = new Set<string>();
  const addPolicy = (item: PathPolicyHeaders) => {
    if (seenLocations.has(item.location)) return;
    if (
      item.tdmReservation === undefined &&
      !item.tdmPolicy &&
      !item.contentSignal
    ) {
      return;
    }
    seenLocations.add(item.location);
    computedPathPolicies.push(item);
  };

  for (const p of pagePolicyEntries) {
    if (!p.effective.overridden) continue;
    addPolicy({
      location: p.outRel.startsWith("/") ? p.outRel : `/${p.outRel}`,
      tdmReservation: siteUsagePolicy.emitTdmrep
        ? resolveTdmReservation(p.effective.directives)
        : undefined,
      tdmPolicy: siteUsagePolicy.emitTdmrep
        ? resolveTdmPolicyUrl(baseUrl, siteUsagePolicy, p.effective, p.slug)
        : undefined,
      contentSignal: siteUsagePolicy.emitContentSignal
        ? formatContentSignal(p.effective.directives)
        : undefined,
    });
  }

  for (const r of siteUsagePolicy.rules) {
    const eff = resolveEffectivePagePolicy(siteUsagePolicy, r.location, undefined);
    addPolicy({
      location: r.location,
      tdmReservation: siteUsagePolicy.emitTdmrep
        ? resolveTdmReservation(eff.directives)
        : undefined,
      tdmPolicy: siteUsagePolicy.emitTdmrep
        ? resolveTdmPolicyUrl(baseUrl, siteUsagePolicy, eff)
        : undefined,
      contentSignal: siteUsagePolicy.emitContentSignal
        ? formatContentSignal(eff.directives)
        : undefined,
    });
  }

  return computedPathPolicies;
}

export function discoverStandaloneViewerPaths(
  outDir: string,
  staticDirName: string,
): StandaloneViewerHeaderTarget[] {
  const standaloneViewerPaths: StandaloneViewerHeaderTarget[] = [];
  for (const rel of ["viewer.html", `${staticDirName}/viewer.html`]) {
    const candidate = join(outDir, rel);
    if (!existsSync(candidate)) continue;
    try {
      if (!statSync(candidate).isFile()) continue;
      const html = readFileSync(candidate, "utf8");
      const head = html.slice(0, 2048);
      if (isStandaloneOfflineViewerHtmlHead(head)) {
        const { scriptHashes, styleHashes } = extractInlineAssetHashes(html);
        standaloneViewerPaths.push({
          path: `/${rel.replaceAll("\\", "/")}`,
          ...(scriptHashes.length > 0 ? { scriptHashes } : {}),
          ...(styleHashes.length > 0 ? { styleHashes } : {}),
        });
      }
    } catch {
      // Ignore unreadable candidates; standard CSP remains in effect.
    }
  }
  return standaloneViewerPaths;
}

export interface DiscoverStrictViewerPathsOptions {
  readonly outDir: string;
  readonly staticDirName: string;
  readonly emittedStrictViewer?: EmittedStrictViewerResult;
  readonly hasSameOriginStrictEmbed: boolean;
}

export function discoverStrictViewerPaths({
  outDir,
  staticDirName,
  emittedStrictViewer,
  hasSameOriginStrictEmbed,
}: DiscoverStrictViewerPathsOptions): Array<{ path: string; embedParentOrigin?: string }> {
  const strictViewerPaths: Array<{ path: string; embedParentOrigin?: string }> = [];
  const strictSeen = new Set<string>();
  const strictCandidates = [
    ...(emittedStrictViewer ? [emittedStrictViewer.indexWebPath.slice(1)] : []),
    "viewer-strict/index.html",
    `${staticDirName}/viewer-strict/index.html`,
  ];

  for (const rel of strictCandidates) {
    const webPath = `/${rel.replaceAll("\\", "/")}`;
    if (strictSeen.has(webPath)) continue;
    const candidate = join(outDir, rel);
    if (!existsSync(candidate)) continue;
    try {
      if (!statSync(candidate).isFile()) continue;
      const head = readFileSync(candidate, "utf8").slice(0, 4096);
      if (isStrictCspViewerHtmlHead(head)) {
        strictSeen.add(webPath);
        const embedParentOrigin =
          emittedStrictViewer?.indexWebPath === webPath
            ? emittedStrictViewer.embedParentOrigin ??
              extractStrictViewerEmbedOrigin(head) ??
              (hasSameOriginStrictEmbed ? "'self'" : undefined)
            : extractStrictViewerEmbedOrigin(head);
        strictViewerPaths.push({
          path: webPath,
          ...(embedParentOrigin ? { embedParentOrigin } : {}),
        });
      }
    } catch {
      // Ignore unreadable candidates; standard CSP remains in effect.
    }
  }

  return strictViewerPaths;
}

export interface EmitSiteSecurityHeadersOptions {
  readonly outDir: string;
  readonly staticDirName: string;
  readonly baseUrl: string;
  readonly security: SecurityConfig;
  readonly siteUsagePolicy: ResolvedUsagePolicy;
  readonly computedPathPolicies: readonly PathPolicyHeaders[];
  readonly siteTdmReservation?: 0 | 1;
  readonly siteTdmPolicy?: string;
  readonly siteContentSignal?: string;
  readonly googleAnalyticsScriptHash?: string;
  readonly websubHub?: string;
  readonly viewerPagePaths: readonly string[];
  readonly emittedStrictViewer?: EmittedStrictViewerResult;
  readonly hasSameOriginStrictEmbed: boolean;
  readonly emittedXmlSchemas?: EmittedXmlSchemasResult;
  readonly contact?: ResolvedContact;
  readonly onProgress?: (message: string) => void;
}

export function emitSiteSecurityHeaders(opts: EmitSiteSecurityHeadersOptions): void {
  const {
    outDir,
    staticDirName,
    baseUrl,
    security,
    siteUsagePolicy,
    computedPathPolicies,
    siteTdmReservation,
    siteTdmPolicy,
    siteContentSignal,
    googleAnalyticsScriptHash,
    websubHub,
    viewerPagePaths,
    emittedStrictViewer,
    hasSameOriginStrictEmbed,
    emittedXmlSchemas,
    contact,
    onProgress,
  } = opts;

  if (!security.emit_security_headers) return;

  const standaloneViewerPaths = discoverStandaloneViewerPaths(outDir, staticDirName);
  const strictViewerPaths = discoverStrictViewerPaths({
    outDir,
    staticDirName,
    emittedStrictViewer,
    hasSameOriginStrictEmbed,
  });

  const hasSendDescriptor = existsSync(join(outDir, SORANE_SEND_WELL_KNOWN_PATH));
  const hasSendWebFinger = existsSync(join(outDir, WEBFINGER_WELL_KNOWN_PATH));
  const hasPortalPointer = existsSync(join(outDir, SORANE_PORTAL_WELL_KNOWN_PATH));
  const hasFaqData = existsSync(join(outDir, "data/faq.json"));
  const hasOkfc = existsSync(join(outDir, "okf/site.okfc"));
  const sendWellKnown =
    hasSendDescriptor || hasSendWebFinger || hasPortalPointer
      ? {
          descriptor: hasSendDescriptor,
          webfinger: hasSendWebFinger,
          portalPointer: hasPortalPointer,
          faqData: hasFaqData,
          okfc: hasOkfc,
        }
      : undefined;
  const contactSendPage =
    contact?.transport === "sorane-send"
      ? {
          path: `/${contact.page.replace(/^\/+/, "")}`,
          relayOrigins: contact.send.relayOrigins,
        }
      : undefined;

  const hasSecurityTxt = existsSync(join(outDir, SECURITY_TXT_WELL_KNOWN_PATH));

  const sharedHeaderOpts: BuildSecurityHeadersOptions = {
    googleAnalyticsScriptHash,
    ...(websubHub ? { websubHub } : {}),
    ...(viewerPagePaths.length > 0 ? { viewerPaths: viewerPagePaths } : {}),
    ...(standaloneViewerPaths.length > 0 ? { standaloneViewerPaths } : {}),
    ...(strictViewerPaths.length > 0 ? { strictViewerPaths } : {}),
    ...(emittedXmlSchemas ? { xmlSchemasOutDir: emittedXmlSchemas.outDirRel } : {}),
    ...(sendWellKnown ? { sendWellKnown } : {}),
    ...(contactSendPage ? { contactSendPage } : {}),
    ...(hasSecurityTxt ? { hasSecurityTxt: true } : {}),
  };

  const policyHeaderOpts: BuildSecurityHeadersOptions = siteUsagePolicy.enabled
    ? {
        ...sharedHeaderOpts,
        tdmReservation: siteUsagePolicy.emitTdmrep ? siteTdmReservation : undefined,
        tdmPolicy: siteUsagePolicy.emitTdmrep ? siteTdmPolicy : undefined,
        contentSignal: siteUsagePolicy.emitContentSignal ? siteContentSignal : undefined,
        odrlPolicyUrl: siteUsagePolicy.emitOdrl
          ? baseUrl.length > 0
            ? `${baseUrl}/${ODRL_POLICY_FILENAME}`
            : `/${ODRL_POLICY_FILENAME}`
          : resolveExplicitPolicyUrl(baseUrl, siteUsagePolicy.policyUrl),
        pathPolicies: computedPathPolicies,
      }
    : sharedHeaderOpts;

  const headers = buildSecurityHeadersFile(security, policyHeaderOpts);
  writeFileSync(join(outDir, "_headers"), headers, "utf8");
  onProgress?.("security headers → _headers");
}
