import { isDraftFrontmatter } from "../build/preview-banner.ts";
import { authoredRouteConflicts } from "../build/authored-routes.ts";
import { existsSync, readFileSync } from "node:fs";
import { join, relative, resolve } from "node:path";
import {
  extract,
  isOkfNonConceptReservedFile,
  parseConcept,
  walkMarkdown,
  type ValidationIssue,
} from "@sorane/okf";
import type { MarkLintConfig, SoraneConfig } from "../config/config.ts";
import { validateGovXmlViews } from "../diagrams/compile-gov-xml.ts";
import { validateGovXmlViewerConfig } from "../viewer/gov-xml-viewer.ts";
import { isSlideViewerView, validateSlidesViewerConfig } from "../viewer/slides-viewer.ts";
import { resolveMarkLintConfig, runMarkLint } from "../diagrams/mark-lint.ts";
import { buildGlossaryLinkIndex } from "../markup/glossary-link-index.ts";
import { validateTermLinkWarnings } from "../markup/validate-term-links.ts";
import { resolveI18nContext } from "../config/i18n.ts";
import { validateDiagramAltWarnings } from "../diagrams/validate-diagram-alt.ts";
import { validateFaqWarnings } from "../render/faq-page.ts";
import { validateGlossaryWarnings } from "../render/glossary-page.ts";
import { validateGlossaryTermWarnings } from "../render/glossary-term-page.ts";
import { discoverDirectoryIndexes } from "../render/directory-index.ts";
import { validateDatasetWarnings } from "../render/dataset-page.ts";
import { validateEuThemeWarnings } from "../opendata/open-data.ts";
import { validateReferenceWarnings } from "../render/reference-page.ts";
import { validateHeadingWarnings } from "./validate-heading-structure.ts";
import { validateLangMixingWarnings } from "./validate-lang-mixing.ts";
import { validateContentQualityFindings } from "./validate-content-quality.ts";
import { validateRevisionFindings } from "../render/revision-history.ts";
import { validateI18nWarnings } from "./validate-i18n.ts";
import { okfValidateOptions } from "../config/okf-config.ts";
import {
  redirectValidationOptions,
  validateRedirectCollisions,
  validateRedirectConfigRules,
  validateRedirectFrontmatter,
} from "../security/redirects.ts";
import { validateConfigSecurity } from "./validate-config-security.ts";
import { validateSoraneYamlConfig } from "./validate-config.ts";
import { readDesignSystemCss } from "../config/design-system.ts";
import {
  resolveEffectivePagePolicy,
  resolveSiteUsagePolicy,
  validateUsagePolicyConfig,
} from "../opendata/usage-policy.ts";
import { loadAndValidateSiteSend } from "../web/sorane-send.ts";
import { resolveContact } from "../web/contact.ts";
import {
  linkSchemeGateEnabled,
  linkSchemeGateSeverity,
  validateUnsafeLinkFindings,
} from "./validate-unsafe-links.ts";

export const VALIDATE_JSON_SCHEMA_VERSION = 1 as const;

export type ValidateFindingSeverity = "error" | "warning";
export type ValidateFindingCategory =
  | "config"
  | "okf"
  | "diagram"
  | "heading"
  | "image"
  | "link"
  | "table"
  | "date"
  | "revision"
  | "faq"
  | "glossary"
  | "reference"
  | "dataset"
  | "design_system"
  | "i18n"
  | "lang"
  | "redirect"
  | "policy"
  | "mark"
  | "gov_xml";

export interface ValidateSiteOptions {
  /** Override `build.quality.mark_lint` from CLI flags without mutating config. */
  readonly markLint?: boolean | MarkLintConfig;
}

export interface ValidateFinding {
  readonly severity: ValidateFindingSeverity;
  readonly category: ValidateFindingCategory;
  readonly message: string;
  readonly where?: ValidationIssue["where"];
  readonly instancePath?: string;
}

export interface ValidateFileReport {
  readonly file: string;
  readonly ok: boolean;
  readonly type?: string;
  readonly profile?: string;
  readonly findings: readonly ValidateFinding[];
}

export interface ValidateSiteReport {
  readonly schema_version: typeof VALIDATE_JSON_SCHEMA_VERSION;
  readonly ok: boolean;
  readonly error_count: number;
  readonly warning_count: number;
  readonly files: readonly ValidateFileReport[];
}

function okfIssueToFinding(issue: ValidationIssue): ValidateFinding {
  return {
    severity: "error",
    category: "okf",
    message: issue.message,
    where: issue.where,
    instancePath: issue.instancePath,
  };
}

function warningToFinding(category: ValidateFindingCategory, message: string): ValidateFinding {
  return { severity: "warning", category, message };
}

function findingWithSeverity(
  severity: ValidateFindingSeverity,
  category: ValidateFindingCategory,
  message: string,
): ValidateFinding {
  return { severity, category, message };
}

function headingGateEnabled(quality: SoraneConfig["build"]["quality"]): boolean {
  const mode = quality?.heading;
  return mode !== false;
}

function headingSeverity(quality: SoraneConfig["build"]["quality"]): ValidateFindingSeverity {
  return quality?.heading === "error" ? "error" : "warning";
}

/** `content/` 配下の Markdown を検証し、エージェント向けレポートを返す。 */
export function validateSiteContent(
  cwd: string,
  config: SoraneConfig,
  opts?: ValidateSiteOptions,
): ValidateSiteReport {
  const contentDir = resolve(cwd, config.build.content_dir);
  if (!existsSync(contentDir)) {
    throw new Error(`content directory not found: ${contentDir}`);
  }

  const okfOpts = okfValidateOptions(config);
  const fileReports = new Map<string, ValidateFileReport>();
  const appendFindings = (filePath: string, extra: readonly ValidateFinding[]): void => {
    if (extra.length === 0) return;
    const hasError = extra.some((x) => x.severity === "error");
    const existing = fileReports.get(filePath);
    if (existing) {
      fileReports.set(filePath, {
        ...existing,
        ok: existing.ok && !hasError,
        findings: [...existing.findings, ...extra],
      });
    } else {
      fileReports.set(filePath, {
        file: filePath,
        ok: !hasError,
        findings: [...extra],
      });
    }
  };
  const i18nEntries: Array<{ rel: string; source: string; abs: string }> = [];
  const reservedEntries: Array<{ rel: string; source: string }> = [];
  let errorCount = 0;
  let warningCount = 0;
  const i18n = resolveI18nContext(config.site);
  const siteUsagePolicy = resolveSiteUsagePolicy(config.site);
  const redirectOpts = redirectValidationOptions(config);
  const linkSchemeEnabled = linkSchemeGateEnabled(config);
  const linkSchemeSeverity = linkSchemeGateSeverity(config);
  const configuredStatic = config.build.static_dir ?? "static";
  const staticAbs = resolve(cwd, configuredStatic);
  const staticDir = existsSync(staticAbs) ? staticAbs : undefined;

  for (const abs of walkMarkdown(contentDir, { includeMdx: true })) {
    const rel = relative(contentDir, abs);
    const source = readFileSync(abs, "utf8");
    if (isOkfNonConceptReservedFile(rel, source)) {
      reservedEntries.push({ rel, source });
      continue;
    }
    i18nEntries.push({ rel, source, abs });
  }

  for (const { rel, source } of reservedEntries) {
    const findings: ValidateFinding[] = [];
    const base = rel.replace(/\\/g, "/").split("/").pop() ?? rel;
    if (base === "log.md" && extract(source).frontmatter !== null) {
      findings.push(
        warningToFinding("okf", "okf: log.md should not have frontmatter (OKF v0.3 §9)"),
      );
      warningCount++;
    }
    fileReports.set(rel, { file: rel, ok: true, findings });
  }

  const parsedConcepts = i18nEntries.map((e) => parseConcept("", e.rel, e.source, okfOpts));

  const glossaryLinkIndex = buildGlossaryLinkIndex(parsedConcepts, config, i18n);

  for (const parsed of parsedConcepts) {
    const rel = parsed.relPath;
    const result = parsed.validation;
    const findings: ValidateFinding[] = [];

    for (const w of result.warnings) {
      findings.push(warningToFinding("okf", w));
      warningCount++;
    }

    const body = parsed.concept.body;
    const fm: Record<string, unknown> = {
      ...parsed.concept.frontmatter,
      ...(parsed.concept.title ? { title: parsed.concept.title } : {}),
      ...(parsed.concept.timestamp !== undefined ? { timestamp: parsed.concept.timestamp } : {}),
      ...(parsed.concept.generated !== undefined ? { generated: parsed.concept.generated } : {}),
    };

    for (const w of validateDiagramAltWarnings(body, config.build.diagrams ?? {})) {
      findings.push(warningToFinding("diagram", w));
      warningCount++;
    }
    if (headingGateEnabled(config.build.quality) && !isSlideViewerView(fm)) {
      const hSeverity = headingSeverity(config.build.quality);
      for (const w of validateHeadingWarnings(body)) {
        findings.push(findingWithSeverity(hSeverity, "heading", w));
        if (hSeverity === "error") errorCount++;
        else warningCount++;
      }
    }
    const pageLang = typeof fm.lang === "string" && fm.lang.length > 0 ? fm.lang : config.site.lang;
    for (const w of validateLangMixingWarnings(body, pageLang, config.build.quality)) {
      findings.push(warningToFinding("lang", w));
      warningCount++;
    }
    for (const w of validateTermLinkWarnings(body, glossaryLinkIndex)) {
      findings.push(warningToFinding("glossary", w));
      warningCount++;
    }
    if (result.type === "faq") {
      for (const w of validateFaqWarnings(body)) {
        findings.push(warningToFinding("faq", w));
        warningCount++;
      }
    }
    if (result.type === "glossary") {
      for (const w of validateGlossaryWarnings(body, fm)) {
        findings.push(warningToFinding("glossary", w));
        warningCount++;
      }
    }
    if (result.type === "glossary-term") {
      for (const w of validateGlossaryTermWarnings(body, fm)) {
        findings.push(warningToFinding("glossary", w));
        warningCount++;
      }
    }
    if (result.type === "reference") {
      for (const w of validateReferenceWarnings(body, {
        description: typeof fm.description === "string" ? fm.description : undefined,
        resource: typeof fm.resource === "string" ? fm.resource : undefined,
        frontmatter: fm,
      })) {
        findings.push(warningToFinding("reference", w));
        warningCount++;
      }
    }
    if (result.type === "dataset") {
      for (const w of validateDatasetWarnings(fm, {
        staticDir,
        body,
        openData: config.site.open_data,
      })) {
        findings.push(warningToFinding("dataset", w));
        warningCount++;
      }
    }
    if (typeof fm.theme === "string" && fm.theme.length > 0 && result.type !== "dataset") {
      for (const w of validateEuThemeWarnings(fm.theme, result.type ?? "page")) {
        findings.push(warningToFinding("dataset", w));
        warningCount++;
      }
    }
    for (const f of validateContentQualityFindings(body, fm, config.build.quality)) {
      findings.push(warningToFinding(f.category, f.message));
      warningCount++;
    }
    if (linkSchemeEnabled) {
      for (const f of validateUnsafeLinkFindings(body, config)) {
        const linkSeverity: ValidateFindingSeverity =
          linkSchemeSeverity === "error" ? "error" : "warning";
        findings.push(findingWithSeverity(linkSeverity, "link", f.message));
        if (linkSeverity === "error") errorCount++;
        else warningCount++;
      }
    }
    for (const f of validateRevisionFindings(fm)) {
      findings.push(warningToFinding(f.category, f.message));
      warningCount++;
    }
    for (const f of validateRedirectFrontmatter(fm, redirectOpts)) {
      findings.push(findingWithSeverity(f.severity, "redirect", f.message));
      if (f.severity === "error") errorCount++;
      else warningCount++;
    }
    if (siteUsagePolicy.enabled && fm.usage_policy !== undefined) {
      const eff = resolveEffectivePagePolicy(siteUsagePolicy, rel, fm.usage_policy);
      for (const w of eff.warnings) {
        findings.push(warningToFinding("policy", w));
        warningCount++;
      }
    }

    if (!result.ok) {
      for (const issue of result.issues) {
        findings.push(okfIssueToFinding(issue));
        errorCount++;
      }
    }

    const hasErrorFinding = findings.some((f) => f.severity === "error");
    const explicitProfile =
      typeof parsed.concept.frontmatter.profile === "string"
        ? parsed.concept.frontmatter.profile
        : undefined;
    fileReports.set(rel, {
      file: rel,
      ok: result.ok && !hasErrorFinding,
      type: result.type,
      profile: explicitProfile,
      findings,
    });
  }

  const routeConflicts = authoredRouteConflicts(parsedConcepts, config, i18n);
  if (routeConflicts.length) {
    errorCount += routeConflicts.length;
    appendFindings(
      "sorane.yaml",
      routeConflicts.map((message) => findingWithSeverity("error", "redirect", message)),
    );
  }
  for (const spec of discoverDirectoryIndexes(parsedConcepts, config, i18n, {
    reservedRelPaths: reservedEntries.map((e) => e.rel),
  })) {
    appendFindings(`${spec.dirRel}/`, [
      warningToFinding(
        "okf",
        `okf: directory ${spec.dirRel}/ has no index.md; build auto-generates OKF listing`,
      ),
    ]);
    warningCount++;
  }

  const siteSendBundle = loadAndValidateSiteSend(cwd, config);
  const contactSendFindings: ValidateFinding[] = [];
  const contactForm = config.site.contact?.form;
  if (
    contactForm?.enabled === true &&
    contactForm.transport !== undefined &&
    contactForm.transport !== "native"
  ) {
    if (contactForm.transport !== "sorane-send") {
      contactSendFindings.push(
        findingWithSeverity(
          "error",
          "okf",
          `site.contact.form.transport: unsupported transport "${String(contactForm.transport)}" (expected "native" or "sorane-send")`,
        ),
      );
    } else if (!siteSendBundle.enabled) {
      contactSendFindings.push(
        findingWithSeverity(
          "error",
          "okf",
          'site.contact.form.transport="sorane-send" requires site.send to be enabled with a valid descriptor',
        ),
      );
    } else if (siteSendBundle.descriptor) {
      try {
        resolveContact(config, siteSendBundle);
      } catch (err) {
        contactSendFindings.push(
          findingWithSeverity(
            "error",
            "okf",
            `site.contact.form: ${err instanceof Error ? err.message : String(err)}`,
          ),
        );
      }
    }
  }

  const configSecurityFindings = [
    ...validateConfigSecurity(config),
    ...validateUsagePolicyConfig(config.site).map((f) =>
      findingWithSeverity(f.severity, "policy", f.message),
    ),
    ...siteSendBundle.findings.map((f) => findingWithSeverity(f.severity, "okf", f.message)),
    ...contactSendFindings,
  ];
  if (configSecurityFindings.length > 0) {
    for (const f of configSecurityFindings) {
      if (f.severity === "error") errorCount++;
      else warningCount++;
    }
    appendFindings("sorane.yaml", configSecurityFindings);
  }

  try {
    readDesignSystemCss(cwd, config.design_system);
  } catch (error) {
    appendFindings("sorane.yaml", [
      findingWithSeverity(
        "error",
        "design_system",
        error instanceof Error ? error.message : String(error),
      ),
    ]);
    errorCount++;
  }

  const redirectConfigFindings = [
    ...validateRedirectConfigRules(config.build.redirects, redirectOpts),
    ...validateRedirectCollisions(
      parsedConcepts.filter((page) => !isDraftFrontmatter(page.concept.frontmatter)),
      config,
      i18n,
    ),
  ];
  if (redirectConfigFindings.length > 0) {
    const findings: ValidateFinding[] = [];
    for (const f of redirectConfigFindings) {
      findings.push(findingWithSeverity(f.severity, "redirect", f.message));
      if (f.severity === "error") errorCount++;
      else warningCount++;
    }
    appendFindings("sorane.yaml", findings);
  }

  const i18nWarnings = validateI18nWarnings(i18nEntries, config.site, parsedConcepts);
  if (i18nWarnings.size > 0) {
    for (const [rel, extra] of i18nWarnings) {
      if (extra.length === 0) continue;
      const existing = fileReports.get(rel);
      if (!existing) continue;
      const mapped = extra.map((w) => warningToFinding("i18n", w.message));
      warningCount += mapped.length;
      fileReports.set(rel, { ...existing, findings: [...existing.findings, ...mapped] });
    }
  }

  const markLintConfig = resolveMarkLintConfig(opts?.markLint ?? config.build.quality?.mark_lint);
  if (markLintConfig.enabled) {
    try {
      const markFindings = runMarkLint({
        cwd,
        contentDir,
        files: i18nEntries.map(({ rel, abs }) => ({ rel, abs })),
        config: markLintConfig,
      });
      for (const [rel, extra] of markFindings.entries()) {
        if (extra.length === 0) continue;
        for (const f of extra) {
          if (f.severity === "error") errorCount++;
          else warningCount++;
        }
        appendFindings(rel, extra);
      }
    } catch (error) {
      appendFindings("sorane.yaml", [
        findingWithSeverity(
          "error",
          "mark",
          error instanceof Error ? error.message : String(error),
        ),
      ]);
      errorCount++;
    }
  }

  const govXmlViewFindings: ValidateFinding[] = [
    ...validateSoraneYamlConfig(cwd),
    ...validateGovXmlViews({
      cwd,
      diagrams: config.build.diagrams,
      security: config.build.security,
    }),
    ...validateGovXmlViewerConfig({
      cwd,
      config,
    }),
    ...validateSlidesViewerConfig({
      cwd,
      config,
    }),
  ];
  if (govXmlViewFindings.length > 0) {
    for (const f of govXmlViewFindings) {
      if (f.severity === "error") errorCount++;
      else warningCount++;
    }
    appendFindings("sorane.yaml", govXmlViewFindings);
  }

  return {
    schema_version: VALIDATE_JSON_SCHEMA_VERSION,
    ok: errorCount === 0,
    error_count: errorCount,
    warning_count: warningCount,
    files: [...fileReports.values()],
  };
}
