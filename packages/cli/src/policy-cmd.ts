import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative, resolve } from "node:path";
import {
  buildC2paManifestConfig,
  formatContentSignal,
  okfValidateOptions,
  resolveEffectivePagePolicy,
  resolveI18nContext,
  resolveIptcDataMiningUri,
  resolvePageLocaleInfo,
  resolveSiteUsagePolicy,
  resolveTdmPolicyUrl,
  resolveTdmReservation,
  type SoraneConfig,
  type UsagePolicyDirectives,
} from "@sorane/core";
import { isOkfNonConceptReservedFile, parseConcept, type ParsedConcept } from "@sorane/okf";
import { loadSoraneConfig, parseCwdFlag } from "./config-load.ts";

interface InspectedPagePolicy {
  readonly file: string;
  readonly outRel: string;
  readonly urlPath: string;
  readonly slug: string;
  readonly directives: UsagePolicyDirectives;
  readonly overridden: boolean;
  readonly warnings: readonly string[];
}

function walkMarkdown(root: string): string[] {
  if (!existsSync(root)) return [];
  const out: string[] = [];
  function visit(dir: string): void {
    for (const name of readdirSync(dir).sort()) {
      const abs = join(dir, name);
      if (statSync(abs).isDirectory()) visit(abs);
      else if (name.endsWith(".md")) out.push(abs);
    }
  }
  visit(root);
  return out;
}

function parseFlagValue(argv: string[], flag: string): string | undefined {
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i]!;
    if (a === flag && argv[i + 1]) return argv[i + 1]!;
    if (a.startsWith(`${flag}=`)) return a.slice(flag.length + 1);
  }
  return undefined;
}

function summarizeHeaders(
  baseUrl: string,
  sitePolicy: ReturnType<typeof resolveSiteUsagePolicy>,
  directives: UsagePolicyDirectives,
  slugForPolicy?: string,
) {
  const effective = { directives, overridden: Boolean(slugForPolicy), warnings: [] as const };
  const tdmReservation = sitePolicy.emitTdmrep ? resolveTdmReservation(directives) : undefined;
  const tdmPolicy = sitePolicy.emitTdmrep
    ? resolveTdmPolicyUrl(baseUrl, sitePolicy, effective, slugForPolicy)
    : undefined;
  const contentSignal = sitePolicy.emitContentSignal ? formatContentSignal(directives) : undefined;
  return {
    ...(tdmReservation !== undefined ? { tdmReservation } : {}),
    ...(tdmPolicy ? { tdmPolicy } : {}),
    ...(contentSignal ? { contentSignal } : {}),
  };
}

function inspectPages(
  cwd: string,
  config: SoraneConfig,
  sitePolicy: ReturnType<typeof resolveSiteUsagePolicy>,
): InspectedPagePolicy[] {
  const contentDir = resolve(cwd, config.build.content_dir);
  const okfOpts = okfValidateOptions(config);
  const i18n = resolveI18nContext(config.site);
  const pages: InspectedPagePolicy[] = [];

  for (const abs of walkMarkdown(contentDir)) {
    const rel = relative(contentDir, abs).replace(/\\/g, "/");
    const source = readFileSync(abs, "utf8");
    if (isOkfNonConceptReservedFile(rel, source)) continue;
    const p: ParsedConcept = parseConcept(abs, rel, source, okfOpts);
    const info = resolvePageLocaleInfo(p, config, i18n);
    const outRel = info.outRel.replace(/\\/g, "/");
    const urlPath = `/${outRel.replace(/^\/+/, "")}`;
    const eff = resolveEffectivePagePolicy(
      sitePolicy,
      urlPath,
      p.concept.frontmatter.usage_policy,
    );
    const slug = rel.split("/").pop()!.replace(/\.md$/i, "");
    pages.push({
      file: rel,
      outRel,
      urlPath,
      slug,
      directives: eff.directives,
      overridden: eff.overridden,
      warnings: eff.warnings,
    });
  }
  return pages;
}

export async function runPolicyCmd(argv: string[]): Promise<void> {
  const cwd = parseCwdFlag(argv);
  const json = argv.includes("--json");
  const targetPath = parseFlagValue(argv, "--path");

  const config = loadSoraneConfig(cwd);
  const baseUrl = config.site.base_url.replace(/\/$/, "");
  const sitePolicy = resolveSiteUsagePolicy(config.site);
  const pages = inspectPages(cwd, config, sitePolicy);

  if (targetPath !== undefined) {
    const trimmed = targetPath.trim();
    const cleanRel = trimmed.replace(/^\/+/, "");
    const normUrl = `/${cleanRel}`;
    const matched = pages.find(
      (p) => p.file === cleanRel || p.outRel === cleanRel || p.urlPath === normUrl,
    );
    const effective = matched
      ? { directives: matched.directives, overridden: matched.overridden, warnings: matched.warnings }
      : resolveEffectivePagePolicy(sitePolicy, normUrl, undefined);

    const payload = {
      enabled: sitePolicy.enabled,
      path: matched?.urlPath ?? normUrl,
      matchedFile: matched?.file ?? null,
      frontmatterOverride: sitePolicy.frontmatterOverride,
      overridden: effective.overridden,
      warnings: effective.warnings,
      directives: effective.directives,
      headers: summarizeHeaders(
        baseUrl,
        sitePolicy,
        effective.directives,
        effective.overridden ? matched?.slug : undefined,
      ),
      c2paManifestConfig: JSON.parse(buildC2paManifestConfig(effective.directives)),
      iptcDataMiningUri: resolveIptcDataMiningUri(effective.directives) ?? null,
    };

    if (json) {
      process.stdout.write(JSON.stringify(payload, null, 2) + "\n");
      return;
    }

    process.stdout.write(
      `[sorane] policy ${payload.path}${payload.matchedFile ? ` (${payload.matchedFile})` : ""}\n`,
    );
    process.stdout.write(`  enabled: ${payload.enabled}\n`);
    process.stdout.write(`  directives: ${JSON.stringify(payload.directives)}\n`);
    if (payload.headers.tdmReservation !== undefined) {
      process.stdout.write(`  TDM-Reservation: ${payload.headers.tdmReservation}\n`);
    }
    if (payload.headers.tdmPolicy) {
      process.stdout.write(`  TDM-Policy: ${payload.headers.tdmPolicy}\n`);
    }
    if (payload.headers.contentSignal) {
      process.stdout.write(`  Content-Signal: ${payload.headers.contentSignal}\n`);
    }
    if (payload.iptcDataMiningUri) {
      process.stdout.write(`  XMP-plus:DataMining: ${payload.iptcDataMiningUri}\n`);
    }
    for (const w of payload.warnings) {
      process.stderr.write(`[sorane] warning: ${w}\n`);
    }
    return;
  }

  const overriddenPages = pages.filter((p) => p.overridden || p.warnings.length > 0);
  const report = {
    enabled: sitePolicy.enabled,
    frontmatterOverride: sitePolicy.frontmatterOverride,
    directives: sitePolicy.site,
    headers: summarizeHeaders(baseUrl, sitePolicy, sitePolicy.site),
    rules: sitePolicy.rules,
    c2paManifestConfig: JSON.parse(
      buildC2paManifestConfig(sitePolicy.enabled ? sitePolicy.site : undefined),
    ),
    iptcDataMiningUri:
      (sitePolicy.enabled ? resolveIptcDataMiningUri(sitePolicy.site) : undefined) ?? null,
    protocols: {
      dcatCatalog: config.site.open_data?.dcat_catalog === true,
      dcatTurtle:
        config.site.open_data?.dcat_catalog === true &&
        config.site.open_data?.dcat_turtle !== false,
      datapackage: config.site.open_data?.datapackage === true,
      csvw: config.site.open_data?.csvw === true,
      mcp: config.site.mcp?.enabled === true,
      websubHub: config.site.websub_hub ?? null,
    },
    overriddenPages: overriddenPages.map((p) => ({
      file: p.file,
      path: p.urlPath,
      directives: p.directives,
      warnings: p.warnings,
    })),
  };

  if (json) {
    process.stdout.write(JSON.stringify(report, null, 2) + "\n");
    return;
  }

  process.stdout.write(`[sorane] site policy (enabled=${report.enabled}, override=${report.frontmatterOverride})\n`);
  process.stdout.write(`  directives: ${JSON.stringify(report.directives)}\n`);
  process.stdout.write(`  rules: ${report.rules.length}, page overrides: ${report.overriddenPages.length}\n`);
  if (report.iptcDataMiningUri) {
    process.stdout.write(`  XMP-plus:DataMining: ${report.iptcDataMiningUri}\n`);
  }
}
