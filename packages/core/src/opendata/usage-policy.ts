import type { SoraneConfig } from "../config/config.ts";
import { organizationFromSite } from "./findability.ts";
import { escapeHtml } from "../render/render.ts";
import { isSafeUrl } from "../security/safe-url.ts";
import { sanitizeHeaderValue } from "../security/security-headers.ts";

export type PolicyDecision = "allow" | "deny";
export type FrontmatterPolicyOverrideMode = "restrict-only" | "allow-override" | "disabled";

export interface UsagePolicyDirectives {
  readonly tdm?: PolicyDecision;
  readonly ai_training?: PolicyDecision;
  readonly ai_input?: PolicyDecision;
  readonly search?: PolicyDecision;
  readonly commercial?: PolicyDecision;
  readonly research_exception?: PolicyDecision;
  readonly attribution?: boolean;
  readonly share_alike?: boolean;
  readonly valid_from?: string;
  readonly valid_until?: string;
  readonly spatial?: string;
}

export interface UsagePolicyRuleConfig extends UsagePolicyDirectives {
  /** Path pattern starting with `/` (e.g., `/datasets/*`, `/blog/*`). */
  readonly location: string;
}

export interface SiteUsagePolicyConfig extends UsagePolicyDirectives {
  readonly policy_url?: string;
  readonly assigner?: { readonly name: string; readonly url?: string };
  readonly emit_odrl?: boolean;
  readonly emit_tdmrep?: boolean;
  readonly emit_content_signal?: boolean;
  readonly show_badge?: boolean;
  readonly rules?: readonly UsagePolicyRuleConfig[];
  readonly frontmatter_override?: FrontmatterPolicyOverrideMode;
}

export interface ResolvedUsagePolicy {
  readonly enabled: boolean;
  readonly site: UsagePolicyDirectives;
  readonly policyUrl?: string;
  readonly assigner?: { readonly name: string; readonly url?: string };
  readonly emitOdrl: boolean;
  readonly emitTdmrep: boolean;
  readonly emitContentSignal: boolean;
  readonly showBadge: boolean;
  readonly rules: readonly UsagePolicyRuleConfig[];
  readonly frontmatterOverride: FrontmatterPolicyOverrideMode;
}

export interface EffectivePagePolicy {
  readonly directives: UsagePolicyDirectives;
  readonly overridden: boolean;
  readonly warnings: readonly string[];
}

export interface PagePolicyEntry {
  readonly slug: string;
  readonly outRel: string;
  readonly pageUrl: string;
  readonly effective: EffectivePagePolicy;
}

export const ODRL_POLICY_FILENAME = "policy.odrl.jsonld";
export const TDMREP_WELL_KNOWN_PATH = ".well-known/tdmrep.json";

const DECISION_KEYS = [
  "tdm",
  "ai_training",
  "ai_input",
  "search",
  "commercial",
  "research_exception",
] as const;

const DUTY_KEYS = ["attribution", "share_alike"] as const;
const CONSTRAINT_KEYS = ["valid_from", "valid_until", "spatial"] as const;
const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}(?:T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2}))?$/;

function isPolicyDecision(v: unknown): v is PolicyDecision {
  return v === "allow" || v === "deny";
}

function pickDirectives(raw: unknown): UsagePolicyDirectives {
  if (raw === null || typeof raw !== "object" || Array.isArray(raw)) return {};
  const obj = raw as Record<string, unknown>;
  const out: {
    tdm?: PolicyDecision;
    ai_training?: PolicyDecision;
    ai_input?: PolicyDecision;
    search?: PolicyDecision;
    commercial?: PolicyDecision;
    research_exception?: PolicyDecision;
    attribution?: boolean;
    share_alike?: boolean;
    valid_from?: string;
    valid_until?: string;
    spatial?: string;
  } = {};
  for (const key of DECISION_KEYS) {
    if (isPolicyDecision(obj[key])) out[key] = obj[key];
  }
  for (const key of DUTY_KEYS) {
    if (typeof obj[key] === "boolean") out[key] = obj[key];
  }
  for (const key of CONSTRAINT_KEYS) {
    if (typeof obj[key] === "string" && obj[key].trim().length > 0) {
      out[key] = sanitizeHeaderValue(obj[key]);
    }
  }
  return out;
}

export function directivesEqual(a: UsagePolicyDirectives, b: UsagePolicyDirectives): boolean {
  for (const key of DECISION_KEYS) {
    if (a[key] !== b[key]) return false;
  }
  for (const key of DUTY_KEYS) {
    if (a[key] !== b[key]) return false;
  }
  for (const key of CONSTRAINT_KEYS) {
    if (a[key] !== b[key]) return false;
  }
  return true;
}

function hasAnyDirective(d: UsagePolicyDirectives): boolean {
  return (
    d.tdm !== undefined ||
    d.ai_training !== undefined ||
    d.ai_input !== undefined ||
    d.search !== undefined ||
    d.commercial !== undefined ||
    d.research_exception !== undefined ||
    d.attribution !== undefined ||
    d.share_alike !== undefined ||
    d.valid_from !== undefined ||
    d.valid_until !== undefined ||
    d.spatial !== undefined
  );
}

/** Resolve site-level usage policy defaults from `sorane.yaml`. */
export function resolveSiteUsagePolicy(site: SoraneConfig["site"]): ResolvedUsagePolicy {
  const raw = site.usage_policy;
  if (!raw) {
    return {
      enabled: false,
      site: {},
      emitOdrl: false,
      emitTdmrep: false,
      emitContentSignal: false,
      showBadge: false,
      rules: [],
      frontmatterOverride: "restrict-only",
    };
  }
  const org = organizationFromSite(site);
  const assigner = raw.assigner?.name
    ? { name: raw.assigner.name, url: raw.assigner.url }
    : org
      ? { name: org.name, url: org.url }
      : undefined;
  const policyUrl =
    typeof raw.policy_url === "string" && raw.policy_url.trim().length > 0
      ? sanitizeHeaderValue(raw.policy_url)
      : undefined;
  const overrideMode: FrontmatterPolicyOverrideMode =
    raw.frontmatter_override === "allow-override" ||
    raw.frontmatter_override === "disabled" ||
    raw.frontmatter_override === "restrict-only"
      ? raw.frontmatter_override
      : "restrict-only";

  return {
    enabled: true,
    site: pickDirectives(raw),
    policyUrl,
    assigner,
    emitOdrl: raw.emit_odrl !== false,
    emitTdmrep: raw.emit_tdmrep !== false,
    emitContentSignal: raw.emit_content_signal !== false,
    showBadge: raw.show_badge === true,
    rules: Array.isArray(raw.rules) ? raw.rules : [],
    frontmatterOverride: overrideMode,
  };
}

/** Parse and validate `frontmatter.usage_policy` strictly (ignoring unknown keys). */
export function parseFrontmatterUsagePolicy(raw: unknown): UsagePolicyDirectives | undefined {
  if (raw === null || typeof raw !== "object" || Array.isArray(raw)) {
    return undefined;
  }
  const picked = pickDirectives(raw);
  return hasAnyDirective(picked) ? picked : undefined;
}

function normalizePagePath(pagePath: string): string {
  const clean = pagePath.replace(/\\/g, "/").replace(/^\/+/, "");
  return `/${clean}`;
}

function matchRuleLocation(pattern: string, path: string): boolean {
  const normPattern = pattern.startsWith("/") ? pattern : `/${pattern}`;
  if (normPattern === "/*") return true;
  if (normPattern.endsWith("/*")) {
    const prefix = normPattern.slice(0, -1); // keeps trailing "/"
    return path.startsWith(prefix);
  }
  if (normPattern.endsWith("*")) {
    const prefix = normPattern.slice(0, -1);
    return path.startsWith(prefix);
  }
  return path === normPattern;
}

function mergeDirectives(
  base: UsagePolicyDirectives,
  overlay: UsagePolicyDirectives,
): UsagePolicyDirectives {
  return {
    tdm: overlay.tdm ?? base.tdm,
    ai_training: overlay.ai_training ?? base.ai_training,
    ai_input: overlay.ai_input ?? base.ai_input,
    search: overlay.search ?? base.search,
    commercial: overlay.commercial ?? base.commercial,
    research_exception: overlay.research_exception ?? base.research_exception,
    attribution: overlay.attribution ?? base.attribution,
    share_alike: overlay.share_alike ?? base.share_alike,
    valid_from: overlay.valid_from ?? base.valid_from,
    valid_until: overlay.valid_until ?? base.valid_until,
    spatial: overlay.spatial ?? base.spatial,
  };
}

/**
 * Resolve effective policy for a page, enforcing `frontmatter_override` trust boundary (P0-1).
 */
export function resolveEffectivePagePolicy(
  sitePolicy: ResolvedUsagePolicy,
  pagePath: string,
  frontmatterRaw: unknown,
): EffectivePagePolicy {
  const normPath = normalizePagePath(pagePath);
  let base: UsagePolicyDirectives = sitePolicy.site;
  for (const rule of sitePolicy.rules) {
    if (matchRuleLocation(rule.location, normPath)) {
      base = mergeDirectives(base, pickDirectives(rule));
      break;
    }
  }

  const warnings: string[] = [];
  const fmPolicy = parseFrontmatterUsagePolicy(frontmatterRaw);
  let resolved: UsagePolicyDirectives = base;

  if (fmPolicy) {
    if (sitePolicy.frontmatterOverride === "disabled") {
      warnings.push(
        "policy: frontmatter usage_policy ignored (site.usage_policy.frontmatter_override is disabled)",
      );
    } else if (sitePolicy.frontmatterOverride === "allow-override") {
      resolved = mergeDirectives(base, fmPolicy);
    } else {
      const next: {
        tdm?: PolicyDecision;
        ai_training?: PolicyDecision;
        ai_input?: PolicyDecision;
        search?: PolicyDecision;
        commercial?: PolicyDecision;
        research_exception?: PolicyDecision;
        attribution?: boolean;
        share_alike?: boolean;
        valid_from?: string;
        valid_until?: string;
        spatial?: string;
      } = { ...base };

      for (const key of DECISION_KEYS) {
        const val = fmPolicy[key];
        if (val === undefined) continue;
        if (base[key] === "deny" && val === "allow") {
          warnings.push(
            `policy: frontmatter cannot loosen ${key} from deny to allow under restrict-only`,
          );
          continue;
        }
        next[key] = val;
      }
      for (const key of DUTY_KEYS) {
        const val = fmPolicy[key];
        if (val === undefined) continue;
        if (base[key] === true && val === false) {
          warnings.push(
            `policy: frontmatter cannot loosen ${key} from true to false under restrict-only`,
          );
          continue;
        }
        next[key] = val;
      }
      if (fmPolicy.valid_from !== undefined) {
        const fmTs = Date.parse(fmPolicy.valid_from);
        const baseTs = base.valid_from ? Date.parse(base.valid_from) : Number.NaN;
        if (!Number.isFinite(fmTs)) {
          warnings.push(
            "policy: frontmatter valid_from is not a valid date; ignored under restrict-only",
          );
        } else if (Number.isFinite(baseTs) && fmTs < baseTs) {
          warnings.push(
            "policy: frontmatter cannot loosen valid_from earlier than site policy under restrict-only",
          );
        } else {
          next.valid_from = fmPolicy.valid_from;
        }
      }
      if (fmPolicy.valid_until !== undefined) {
        const fmTs = Date.parse(fmPolicy.valid_until);
        const baseTs = base.valid_until ? Date.parse(base.valid_until) : Number.NaN;
        if (!Number.isFinite(fmTs)) {
          warnings.push(
            "policy: frontmatter valid_until is not a valid date; ignored under restrict-only",
          );
        } else if (Number.isFinite(baseTs) && fmTs > baseTs) {
          warnings.push(
            "policy: frontmatter cannot loosen valid_until later than site policy under restrict-only",
          );
        } else {
          next.valid_until = fmPolicy.valid_until;
        }
      }
      if (fmPolicy.spatial !== undefined) {
        if (base.spatial && base.spatial !== fmPolicy.spatial) {
          warnings.push(
            "policy: frontmatter cannot override spatial restriction under restrict-only",
          );
        } else {
          next.spatial = fmPolicy.spatial;
        }
      }
      resolved = next;
    }
  }

  return {
    directives: resolved,
    overridden: !directivesEqual(resolved, sitePolicy.site),
    warnings,
  };
}

/** Validate `site.usage_policy` configuration in `sorane.yaml`. */
export function validateUsagePolicyConfig(
  site: SoraneConfig["site"],
): readonly { readonly severity: "error" | "warning"; readonly message: string }[] {
  const raw = site.usage_policy;
  if (!raw) return [];
  const findings: { severity: "error" | "warning"; message: string }[] = [];

  if (raw.policy_url !== undefined) {
    if (typeof raw.policy_url !== "string" || raw.policy_url.trim().length === 0) {
      findings.push({
        severity: "error",
        message: "policy: site.usage_policy.policy_url must be a non-empty string",
      });
    } else if (/[\r\n\x00-\x1f\x7f]/.test(raw.policy_url)) {
      findings.push({
        severity: "error",
        message: "policy: site.usage_policy.policy_url contains invalid control characters",
      });
    } else if (
      !/^https:\/\//i.test(raw.policy_url.trim()) &&
      !raw.policy_url.trim().startsWith("/")
    ) {
      findings.push({
        severity: "error",
        message:
          "policy: site.usage_policy.policy_url must be an https:// URL or site-relative / path",
      });
    }
  }

  if (
    raw.frontmatter_override !== undefined &&
    raw.frontmatter_override !== "restrict-only" &&
    raw.frontmatter_override !== "allow-override" &&
    raw.frontmatter_override !== "disabled"
  ) {
    findings.push({
      severity: "error",
      message: `policy: invalid frontmatter_override "${String(raw.frontmatter_override)}" (expected restrict-only | allow-override | disabled)`,
    });
  }

  const checkDirectivesObj = (obj: unknown, label: string): void => {
    if (obj === null || typeof obj !== "object" || Array.isArray(obj)) return;
    const rec = obj as Record<string, unknown>;
    for (const key of DECISION_KEYS) {
      if (rec[key] !== undefined && !isPolicyDecision(rec[key])) {
        findings.push({
          severity: "error",
          message: `policy: ${label}.${key} must be "allow" or "deny"`,
        });
      }
    }
    for (const key of DUTY_KEYS) {
      if (rec[key] !== undefined && typeof rec[key] !== "boolean") {
        findings.push({
          severity: "error",
          message: `policy: ${label}.${key} must be a boolean`,
        });
      }
    }
    for (const key of ["valid_from", "valid_until"] as const) {
      const val = rec[key];
      if (val !== undefined) {
        if (
          typeof val !== "string" ||
          !ISO_DATE_RE.test(val.trim()) ||
          !Number.isFinite(Date.parse(val.trim()))
        ) {
          findings.push({
            severity: "error",
            message: `policy: ${label}.${key} must be an ISO date (YYYY-MM-DD) or RFC 3339 date-time`,
          });
        }
      }
    }
    if (
      typeof rec.valid_from === "string" &&
      typeof rec.valid_until === "string" &&
      Number.isFinite(Date.parse(rec.valid_from)) &&
      Number.isFinite(Date.parse(rec.valid_until)) &&
      Date.parse(rec.valid_from) > Date.parse(rec.valid_until)
    ) {
      findings.push({
        severity: "error",
        message: `policy: ${label}.valid_from must be <= valid_until`,
      });
    }
    if (rec.spatial !== undefined) {
      if (
        typeof rec.spatial !== "string" ||
        rec.spatial.trim().length === 0 ||
        /[\r\n\x00-\x1f\x7f]/.test(rec.spatial)
      ) {
        findings.push({
          severity: "error",
          message: `policy: ${label}.spatial must be a valid non-empty string`,
        });
      }
    }
  };

  checkDirectivesObj(raw, "site.usage_policy");

  if (raw.rules !== undefined) {
    if (!Array.isArray(raw.rules)) {
      findings.push({
        severity: "error",
        message: "policy: site.usage_policy.rules must be an array",
      });
    } else {
      raw.rules.forEach((rule, idx) => {
        if (!rule || typeof rule !== "object" || Array.isArray(rule)) {
          findings.push({
            severity: "error",
            message: `policy: site.usage_policy.rules[${idx}] must be an object`,
          });
          return;
        }
        const loc = (rule as { location?: unknown }).location;
        if (typeof loc !== "string" || !loc.startsWith("/")) {
          findings.push({
            severity: "error",
            message: `policy: site.usage_policy.rules[${idx}].location must start with "/"`,
          });
        } else if (/[\r\n\x00-\x1f\x7f]/.test(loc) || loc.includes("..")) {
          findings.push({
            severity: "error",
            message: `policy: site.usage_policy.rules[${idx}].location contains unsafe characters or ".."`,
          });
        }
        checkDirectivesObj(rule, `site.usage_policy.rules[${idx}]`);
      });
    }
  }

  return findings;
}

function joinBaseUrl(baseUrl: string, relPath: string): string {
  const cleanRel = relPath.replace(/^\//, "");
  if (baseUrl.length === 0) return cleanRel;
  return `${baseUrl.replace(/\/$/, "")}/${cleanRel}`;
}

export function resolveExplicitPolicyUrl(baseUrl: string, policyUrl?: string): string | undefined {
  if (!policyUrl) return undefined;
  const trimmed = sanitizeHeaderValue(policyUrl);
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  return joinBaseUrl(baseUrl, trimmed);
}

/** Canonical ODRL Offer URI for the site policy. */
export function policyUriForSite(baseUrl: string, sitePolicy: ResolvedUsagePolicy): string {
  const explicit = resolveExplicitPolicyUrl(baseUrl, sitePolicy.policyUrl);
  if (explicit && !sitePolicy.emitOdrl) return explicit;
  return `${joinBaseUrl(baseUrl, ODRL_POLICY_FILENAME)}#site-policy`;
}

/** Canonical ODRL Offer URI for a page (returns site policy URI when not overridden). */
export function policyUriForPage(
  baseUrl: string,
  slug: string,
  effective: EffectivePagePolicy,
  sitePolicy: ResolvedUsagePolicy,
): string {
  if (!effective.overridden) return policyUriForSite(baseUrl, sitePolicy);
  const safeSlug = slug.replace(/[^a-zA-Z0-9._/-]/g, "_").replace(/\//g, "__");
  return `${joinBaseUrl(baseUrl, ODRL_POLICY_FILENAME)}#page-${safeSlug}`;
}

/** Resolve W3C TDM Reservation (`1` = reserved, `0` = not reserved). */
export function resolveTdmReservation(directives: UsagePolicyDirectives): 0 | 1 | undefined {
  if (directives.tdm === "deny") return 1;
  if (directives.tdm === undefined && directives.ai_training === "deny") return 1;
  if (directives.tdm === "allow") return 0;
  return undefined;
}

/** Resolve `TDM-Policy` URL for a site/page (only meaningful when reservation is 1). */
export function resolveTdmPolicyUrl(
  baseUrl: string,
  sitePolicy: ResolvedUsagePolicy,
  effective: EffectivePagePolicy,
  slug?: string,
): string | undefined {
  const reservation = resolveTdmReservation(effective.directives);
  if (reservation !== 1) return undefined;
  const explicit = resolveExplicitPolicyUrl(baseUrl, sitePolicy.policyUrl);
  if (explicit) return explicit;
  if (sitePolicy.emitOdrl) {
    if (effective.overridden && slug) {
      return policyUriForPage(baseUrl, slug, effective, sitePolicy);
    }
    return policyUriForSite(baseUrl, sitePolicy);
  }
  return undefined;
}

/** Format Content-Signal header/directive value (e.g. `ai-train=no, search=yes`). */
export function formatContentSignal(directives: UsagePolicyDirectives): string | undefined {
  const parts: string[] = [];
  if (directives.ai_training !== undefined) {
    parts.push(`ai-train=${directives.ai_training === "allow" ? "yes" : "no"}`);
  }
  if (directives.search !== undefined) {
    parts.push(`search=${directives.search === "allow" ? "yes" : "no"}`);
  }
  if (directives.ai_input !== undefined) {
    parts.push(`ai-input=${directives.ai_input === "allow" ? "yes" : "no"}`);
  }
  return parts.length > 0 ? parts.join(", ") : undefined;
}

const ODRL_CONTEXT = {
  odrl: "http://www.w3.org/ns/odrl/2/",
  dct: "http://purl.org/dc/terms/",
  foaf: "http://xmlns.com/foaf/0.1/",
  tdm: "http://www.w3.org/ns/tdmrep#",
  "dpv-ai": "https://w3id.org/dpv/ai#",
  dpv: "https://w3id.org/dpv#",
  xsd: "http://www.w3.org/2001/XMLSchema#",
} as const;

function buildOdrlDuties(directives: UsagePolicyDirectives): Record<string, unknown>[] {
  const duties: Record<string, unknown>[] = [];
  if (directives.attribution) {
    duties.push({ "odrl:action": "odrl:attribute" });
  }
  if (directives.share_alike) {
    duties.push({ "odrl:action": "odrl:shareAlike" });
  }
  return duties;
}

function buildPurposeConstraint(operandId: string): Record<string, unknown> {
  return {
    "@type": "odrl:Constraint",
    "odrl:leftOperand": "odrl:purpose",
    "odrl:operator": "odrl:eq",
    "odrl:rightOperand": { "@id": operandId },
  };
}

function xsdDateLiteral(raw: string): Record<string, unknown> {
  const trimmed = raw.trim();
  return {
    "@value": trimmed,
    "@type": trimmed.includes("T") ? "xsd:dateTime" : "xsd:date",
  };
}

function buildSharedConstraints(directives: UsagePolicyDirectives): Record<string, unknown>[] {
  const list: Record<string, unknown>[] = [];
  if (directives.valid_from) {
    list.push({
      "@type": "odrl:Constraint",
      "odrl:leftOperand": "odrl:dateTime",
      "odrl:operator": "odrl:gteq",
      "odrl:rightOperand": xsdDateLiteral(directives.valid_from),
    });
  }
  if (directives.valid_until) {
    list.push({
      "@type": "odrl:Constraint",
      "odrl:leftOperand": "odrl:dateTime",
      "odrl:operator": "odrl:lteq",
      "odrl:rightOperand": xsdDateLiteral(directives.valid_until),
    });
  }
  if (directives.spatial) {
    list.push({
      "@type": "odrl:Constraint",
      "odrl:leftOperand": "odrl:spatial",
      "odrl:operator": "odrl:eq",
      "odrl:rightOperand": /^https?:\/\//i.test(directives.spatial)
        ? { "@id": directives.spatial }
        : directives.spatial,
    });
  }
  return list;
}

function buildOdrlOfferNode(opts: {
  readonly uid: string;
  readonly targetUrl: string;
  readonly directives: UsagePolicyDirectives;
  readonly assigner?: { readonly name: string; readonly url?: string };
  readonly policyUrl?: string;
}): Record<string, unknown> {
  const permissions: Record<string, unknown>[] = [];
  const prohibitions: Record<string, unknown>[] = [];
  const duties = buildOdrlDuties(opts.directives);
  const sharedConstraints = buildSharedConstraints(opts.directives);

  const pushRule = (
    decision: PolicyDecision,
    action: string,
    constraint?: Record<string, unknown>,
  ): void => {
    const rule: Record<string, unknown> = { "odrl:action": action };
    const constraints = [
      ...(constraint ? [constraint] : []),
      ...(decision === "allow" ? sharedConstraints : []),
    ];
    if (constraints.length > 0) rule["odrl:constraint"] = constraints;
    if (decision === "allow") {
      if (duties.length > 0) rule["odrl:duty"] = duties;
      permissions.push(rule);
    } else {
      prohibitions.push(rule);
    }
  };

  if (opts.directives.tdm !== undefined) {
    pushRule(opts.directives.tdm, "tdm:mine");
  }
  if (opts.directives.ai_training !== undefined) {
    pushRule(opts.directives.ai_training, "odrl:use", buildPurposeConstraint("dpv-ai:Training"));
  }
  if (opts.directives.ai_input !== undefined) {
    pushRule(opts.directives.ai_input, "odrl:use", buildPurposeConstraint("dpv-ai:Inference"));
  }
  if (opts.directives.research_exception !== undefined) {
    pushRule(
      opts.directives.research_exception,
      "odrl:use",
      buildPurposeConstraint("dpv:AcademicResearch"),
    );
  }
  if (opts.directives.search !== undefined) {
    pushRule(opts.directives.search, "odrl:index");
  }
  if (opts.directives.commercial !== undefined) {
    pushRule(opts.directives.commercial, "odrl:commercialize");
  }

  if (permissions.length === 0 && (duties.length > 0 || sharedConstraints.length > 0)) {
    const baseRule: Record<string, unknown> = { "odrl:action": "odrl:use" };
    if (sharedConstraints.length > 0) baseRule["odrl:constraint"] = sharedConstraints;
    if (duties.length > 0) baseRule["odrl:duty"] = duties;
    permissions.push(baseRule);
  }

  const offer: Record<string, unknown> = {
    "@type": "odrl:Offer",
    "@id": opts.uid,
    "odrl:uid": opts.uid,
    "odrl:target": { "@id": opts.targetUrl },
  };
  if (opts.assigner) {
    const agent: Record<string, unknown> = {
      "@type": "foaf:Agent",
      "foaf:name": opts.assigner.name,
    };
    if (opts.assigner.url) {
      agent["@id"] = opts.assigner.url;
      agent["foaf:homepage"] = opts.assigner.url;
    }
    offer["odrl:assigner"] = agent;
  }
  if (opts.policyUrl) {
    offer["dct:source"] = { "@id": opts.policyUrl };
  }
  if (permissions.length > 0) offer["odrl:permission"] = permissions;
  if (prohibitions.length > 0) offer["odrl:prohibition"] = prohibitions;
  return offer;
}

/** Build W3C ODRL 2.2 JSON-LD (`policy.odrl.jsonld`). */
export function buildOdrlPolicyJsonLd(opts: {
  readonly baseUrl: string;
  readonly sitePolicy: ResolvedUsagePolicy;
  readonly pageEntries?: readonly PagePolicyEntry[];
}): string {
  const siteUid = policyUriForSite(opts.baseUrl, opts.sitePolicy);
  const siteTarget = opts.baseUrl.length > 0 ? opts.baseUrl : "/";
  const explicitUrl = resolveExplicitPolicyUrl(opts.baseUrl, opts.sitePolicy.policyUrl);

  const graph: Record<string, unknown>[] = [
    buildOdrlOfferNode({
      uid: siteUid,
      targetUrl: siteTarget,
      directives: opts.sitePolicy.site,
      assigner: opts.sitePolicy.assigner,
      policyUrl: explicitUrl,
    }),
  ];

  const baseOdrlUrl = joinBaseUrl(opts.baseUrl, ODRL_POLICY_FILENAME);
  opts.sitePolicy.rules.forEach((rule, idx) => {
    const ruleDirectives = mergeDirectives(opts.sitePolicy.site, pickDirectives(rule));
    graph.push(
      buildOdrlOfferNode({
        uid: `${baseOdrlUrl}#rule-${idx}`,
        targetUrl:
          opts.baseUrl.length > 0
            ? `${opts.baseUrl.replace(/\/$/, "")}${rule.location}`
            : rule.location,
        directives: ruleDirectives,
        assigner: opts.sitePolicy.assigner,
        policyUrl: explicitUrl,
      }),
    );
  });

  if (opts.pageEntries) {
    for (const p of opts.pageEntries) {
      if (!p.effective.overridden) continue;
      graph.push(
        buildOdrlOfferNode({
          uid: policyUriForPage(opts.baseUrl, p.slug, p.effective, opts.sitePolicy),
          targetUrl: p.pageUrl,
          directives: p.effective.directives,
          assigner: opts.sitePolicy.assigner,
          policyUrl: explicitUrl,
        }),
      );
    }
  }

  const doc = {
    "@context": ODRL_CONTEXT,
    "@graph": graph,
  };
  return `${JSON.stringify(doc, null, 2)}\n`;
}

export interface TdmRepEntry {
  readonly location: string;
  readonly "tdm-reservation": 0 | 1;
  readonly "tdm-policy"?: string;
}

/** Build W3C TDM Reservation Protocol file (`.well-known/tdmrep.json`). */
export function buildTdmRepJson(opts: {
  readonly baseUrl: string;
  readonly sitePolicy: ResolvedUsagePolicy;
  readonly pageEntries?: readonly PagePolicyEntry[];
}): string {
  const entries: TdmRepEntry[] = [];
  const seen = new Set<string>();

  const pushEntry = (location: string, effective: EffectivePagePolicy, slug?: string): void => {
    if (seen.has(location)) return;
    const reservation = resolveTdmReservation(effective.directives);
    if (reservation === undefined) return;
    seen.add(location);
    const tdmPolicy =
      reservation === 1
        ? resolveTdmPolicyUrl(opts.baseUrl, opts.sitePolicy, effective, slug)
        : undefined;
    entries.push({
      location,
      "tdm-reservation": reservation,
      ...(tdmPolicy ? { "tdm-policy": tdmPolicy } : {}),
    });
  };

  if (opts.pageEntries) {
    for (const p of opts.pageEntries) {
      if (!p.effective.overridden) continue;
      pushEntry(normalizePagePath(p.outRel), p.effective, p.slug);
    }
  }

  for (const rule of opts.sitePolicy.rules) {
    const merged = mergeDirectives(opts.sitePolicy.site, pickDirectives(rule));
    pushEntry(rule.location, {
      directives: merged,
      overridden: !directivesEqual(merged, opts.sitePolicy.site),
      warnings: [],
    });
  }

  pushEntry("/*", {
    directives: opts.sitePolicy.site,
    overridden: false,
    warnings: [],
  });

  return `${JSON.stringify(entries, null, 2)}\n`;
}

/** Build `llms.txt` Usage Policy section summarizing machine-readable rights. */
export function llmsUsagePolicySection(opts: {
  readonly baseUrl: string;
  readonly sitePolicy: ResolvedUsagePolicy;
}): string[] {
  if (!opts.sitePolicy.enabled) return [];
  const abs = (u: string) =>
    /^https?:/.test(u) || opts.baseUrl.length === 0 ? u : `${opts.baseUrl.replace(/\/$/, "")}/${u}`;
  const d = opts.sitePolicy.site;
  const lines: string[] = ["", "## Usage policy", ""];
  const summary: string[] = [];
  if (d.tdm) summary.push(`tdm=${d.tdm}`);
  if (d.ai_training) summary.push(`ai_training=${d.ai_training}`);
  if (d.ai_input) summary.push(`ai_input=${d.ai_input}`);
  if (d.search) summary.push(`search=${d.search}`);
  if (d.commercial) summary.push(`commercial=${d.commercial}`);
  if (d.research_exception) summary.push(`research_exception=${d.research_exception}`);
  if (d.attribution) summary.push("attribution=required");
  if (d.share_alike) summary.push("share_alike=required");
  if (d.valid_from) summary.push(`valid_from=${d.valid_from}`);
  if (d.valid_until) summary.push(`valid_until=${d.valid_until}`);
  if (d.spatial) summary.push(`spatial=${d.spatial}`);
  if (summary.length > 0) {
    lines.push(`Default policy: ${summary.join(", ")}`);
  }
  if (opts.sitePolicy.emitOdrl) {
    lines.push(`- [ODRL Policy](${abs(ODRL_POLICY_FILENAME)}): W3C ODRL 2.2 JSON-LD offer`);
  }
  if (opts.sitePolicy.emitTdmrep) {
    lines.push(`- [TDM Reservation](${abs(TDMREP_WELL_KNOWN_PATH)}): W3C TDMRep rules`);
  }
  const explicit = resolveExplicitPolicyUrl(opts.baseUrl, opts.sitePolicy.policyUrl);
  if (explicit) {
    lines.push(`- [Policy Document](${explicit})`);
  }
  return lines;
}

/** Human-visible compact footer summary for usage policy (opt-in via `show_badge: true`). */
export function usagePolicyFooterHtml(opts: {
  readonly directives: UsagePolicyDirectives;
  readonly lang: string;
  readonly odrlHref?: string;
  readonly rootPrefix: string;
}): string {
  const ja = opts.lang.startsWith("ja");
  const d = opts.directives;
  const parts: string[] = [];
  if (d.tdm !== undefined) {
    parts.push(ja ? `TDM: ${d.tdm === "allow" ? "許可" : "留保"}` : `TDM: ${d.tdm}`);
  }
  if (d.ai_training !== undefined) {
    parts.push(
      ja
        ? `AI学習: ${d.ai_training === "allow" ? "許可" : "禁止"}`
        : `AI training: ${d.ai_training}`,
    );
  }
  if (d.ai_input !== undefined) {
    parts.push(
      ja ? `AI参照: ${d.ai_input === "allow" ? "許可" : "禁止"}` : `AI input: ${d.ai_input}`,
    );
  }
  if (d.research_exception !== undefined) {
    parts.push(
      ja
        ? `学術研究: ${d.research_exception === "allow" ? "許可" : "禁止"}`
        : `Research: ${d.research_exception}`,
    );
  }
  if (d.attribution) {
    parts.push(ja ? "帰属表示必須" : "Attribution required");
  }
  if (parts.length === 0 && !opts.odrlHref) return "";
  const label = ja ? "利用条件" : "Usage policy";
  const rawHref =
    opts.odrlHref && isSafeUrl(opts.odrlHref)
      ? /^(?:https?:\/\/|\/(?!\/)|\.\/|\.\.\/)/i.test(opts.odrlHref)
        ? opts.odrlHref
        : `${opts.rootPrefix}${opts.odrlHref}`
      : undefined;
  const href = rawHref && isSafeUrl(rawHref) ? rawHref : undefined;
  const link = href ? ` (<a href="${escapeHtml(href)}" rel="describedby">ODRL</a>)` : "";
  const summary = parts.length > 0 ? `: ${escapeHtml(parts.join(" · "))}` : "";
  return `<p class="site-footer-policy">${escapeHtml(label)}${summary}${link}</p>`;
}
