import { createHash } from "node:crypto";
import { existsSync, readFileSync, statSync } from "node:fs";
import { resolve } from "node:path";
import type { OkfConcept } from "@sorane/okf";
import {
  isKnownLicenseId,
  parseChecksum,
  parseDistributions,
  parsePublisher,
  resolveDistributionUrl,
  resolveLicenseUrl,
  validateEuThemeWarnings,
  validateHvdWarnings,
  type DistributionRef,
} from "./open-data.ts";
import type { SiteOpenDataConfig } from "./config.ts";
import { validateCsvSchemaWarnings } from "./open-data-package.ts";
import { escapeHtml } from "./render.ts";
import { isSafeUrl } from "./safe-url.ts";

function formatBytes(n: number): string {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / (1024 * 1024)).toFixed(1)} MB`;
}

function distributionRow(
  dist: DistributionRef,
  pageUrl: string,
  baseUrl: string,
): string {
  const href = resolveDistributionUrl(dist.accessURL, baseUrl, pageUrl);
  const size =
    dist.byteSize !== undefined ? ` <span class="dataset-size">(${formatBytes(dist.byteSize)})</span>` : "";
  const checksum = dist.checksum
    ? `<div class="dataset-checksum"><code>${escapeHtml(dist.checksum)}</code></div>`
    : "";
  const accessCell =
    href && isSafeUrl(href)
      ? `<a href="${escapeHtml(href)}">${escapeHtml(href)}</a>`
      : escapeHtml(dist.accessURL);
  return (
    `<tr>` +
    `<td>${escapeHtml(dist.title)}</td>` +
    `<td><code>${escapeHtml(dist.format)}</code></td>` +
    `<td>${accessCell}${size}${checksum}</td>` +
    `</tr>`
  );
}

function resolveLocalStaticFile(
  accessURL: string,
  staticDir: string,
): string | null {
  const trimmed = accessURL.trim();
  if (/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(trimmed) || trimmed.startsWith("//")) {
    return null;
  }
  const clean = trimmed.split(/[?#]/)[0]!.replace(/^\/+/, "");
  const rel = clean.startsWith("static/") ? clean.slice("static/".length) : clean;
  if (!rel || rel.split("/").some((s) => s === ".." || s === ".")) return null;
  const root = resolve(staticDir);
  const abs = resolve(root, rel);
  if (!abs.startsWith(`${root}/`) && abs !== root) return null;
  return abs;
}

/** `type: dataset` 向けの warning（schema エラー以外）。 */
export function validateDatasetWarnings(
  frontmatter: Record<string, unknown>,
  opts?: {
    readonly staticDir?: string;
    readonly body?: string;
    readonly openData?: SiteOpenDataConfig;
  },
): readonly string[] {
  const warnings: string[] = [];
  const licenseRaw = frontmatter.license;
  if (typeof licenseRaw === "string" && licenseRaw.length > 0 && !isKnownLicenseId(licenseRaw)) {
    warnings.push(
      `dataset: unknown license "${licenseRaw}"; use SPDX id (e.g. CC-BY-4.0) or HTTPS URI`,
    );
  }
  const distributions = parseDistributions(frontmatter.distributions);
  for (const dist of distributions) {
    if (/^http:\/\//i.test(dist.accessURL.trim())) {
      warnings.push(
        `dataset: distribution "${dist.title}" uses http:// accessURL; prefer https://`,
      );
    }
    if (dist.conformsTo && !isSafeUrl(dist.conformsTo) && !dist.conformsTo.startsWith("urn:")) {
      warnings.push(
        `dataset: distribution "${dist.title}" has unsafe conformsTo reference "${dist.conformsTo}"`,
      );
    }
    if (dist.checksum && !parseChecksum(dist.checksum)) {
      warnings.push(
        `dataset: distribution "${dist.title}" checksum "${dist.checksum}" does not match <sha256|sha384|sha512|sha1|md5>:<hex>`,
      );
    }
    if (
      dist.accessService &&
      !/^https?:\/\//i.test(dist.accessService) &&
      !(opts?.openData?.data_services ?? []).some((s) => s.id === dist.accessService)
    ) {
      warnings.push(
        `dataset: distribution "${dist.title}" accessService "${dist.accessService}" is not defined in site.open_data.data_services`,
      );
    }
    if (opts?.staticDir && (dist.byteSize !== undefined || dist.checksum !== undefined)) {
      const localAbs = resolveLocalStaticFile(dist.accessURL, opts.staticDir);
      if (localAbs) {
        if (!existsSync(localAbs)) {
          warnings.push(
            `dataset: distribution "${dist.title}" local file not found in static dir (${dist.accessURL})`,
          );
        } else {
          const actualSize = statSync(localAbs).size;
          if (dist.byteSize !== undefined && dist.byteSize !== actualSize) {
            warnings.push(
              `dataset: distribution "${dist.title}" byteSize (${dist.byteSize}) does not match file size (${actualSize})`,
            );
          }
          if (dist.checksum && /^sha(256|384|512):[0-9a-f]+$/i.test(dist.checksum)) {
            const [algoRaw, expectedRaw] = dist.checksum.split(":");
            const algo = algoRaw!.toLowerCase() as "sha256" | "sha384" | "sha512";
            const expectedLen = algo === "sha256" ? 64 : algo === "sha384" ? 96 : 128;
            if (expectedRaw!.length === expectedLen) {
              const actualHash = createHash(algo).update(readFileSync(localAbs)).digest("hex");
              const expectedHash = expectedRaw!.toLowerCase();
              if (actualHash !== expectedHash) {
                warnings.push(
                  `dataset: distribution "${dist.title}" ${algo} checksum mismatch (actual: ${algo}:${actualHash})`,
                );
              }
            }
          }
        }
      }
    }
  }
  warnings.push(...validateEuThemeWarnings(frontmatter.theme, "dataset"));
  warnings.push(...validateHvdWarnings(frontmatter, "dataset"));
  const inSeries = frontmatter.inSeries;
  if (
    typeof inSeries === "string" &&
    inSeries.trim().length > 0 &&
    !/^https?:\/\//i.test(inSeries.trim()) &&
    !(opts?.openData?.series ?? []).some((s) => s.id === inSeries.trim())
  ) {
    warnings.push(
      `dataset: inSeries "${inSeries.trim()}" is not defined in site.open_data.series`,
    );
  }
  const publisher = parsePublisher(frontmatter.publisher);
  if (
    (typeof licenseRaw === "string" && licenseRaw.length > 0) ||
    distributions.length > 0
  ) {
    if (!publisher) {
      warnings.push("dataset: publisher.name is recommended when license or distributions are set");
    }
  }
  if (opts?.staticDir && opts.body !== undefined) {
    warnings.push(
      ...validateCsvSchemaWarnings(
        {
          type: "dataset",
          title: typeof frontmatter.title === "string" ? frontmatter.title : "",
          body: opts.body,
          frontmatter,
          warnings: [],
        },
        distributions,
        opts.staticDir,
      ),
    );
  }
  return warnings;
}

/** Dataset landing: metadata block + distribution table + rendered body. */
export function renderDatasetPageBody(
  concept: OkfConcept,
  bodyHtml: string,
  opts: { readonly pageUrl: string; readonly baseUrl: string },
): string {
  const licenseRaw = concept.frontmatter.license;
  const license =
    typeof licenseRaw === "string" && licenseRaw.length > 0
      ? resolveLicenseUrl(licenseRaw)
      : undefined;
  const publisher = parsePublisher(concept.frontmatter.publisher);
  const distributions = parseDistributions(concept.frontmatter.distributions);
  const identifier = concept.frontmatter.identifier;
  const theme = concept.frontmatter.theme;
  const language = concept.frontmatter.language;

  const meta: string[] = [];
  if (license) {
    const licenseHtml = isSafeUrl(license)
      ? `<a href="${escapeHtml(license)}">${escapeHtml(String(licenseRaw))}</a>`
      : escapeHtml(String(licenseRaw));
    meta.push(`<p class="dataset-meta"><strong>License:</strong> ${licenseHtml}</p>`);
  }
  if (publisher) {
    const pub =
      publisher.url !== undefined && isSafeUrl(publisher.url)
        ? `<a href="${escapeHtml(publisher.url)}">${escapeHtml(publisher.name)}</a>`
        : escapeHtml(publisher.name);
    meta.push(`<p class="dataset-meta"><strong>Publisher:</strong> ${pub}</p>`);
  }
  if (typeof identifier === "string" && identifier.length > 0) {
    meta.push(
      `<p class="dataset-meta"><strong>Identifier:</strong> <code>${escapeHtml(identifier)}</code></p>`,
    );
  }
  if (typeof theme === "string" && theme.length > 0) {
    meta.push(`<p class="dataset-meta"><strong>Theme:</strong> <code>${escapeHtml(theme)}</code></p>`);
  }
  if (typeof language === "string" && language.length > 0) {
    meta.push(`<p class="dataset-meta"><strong>Language:</strong> <code>${escapeHtml(language)}</code></p>`);
  }
  if (concept.resource) {
    const resourceHtml = isSafeUrl(concept.resource)
      ? `<a href="${escapeHtml(concept.resource)}">${escapeHtml(concept.resource)}</a>`
      : escapeHtml(concept.resource);
    meta.push(`<p class="dataset-meta"><strong>Resource:</strong> ${resourceHtml}</p>`);
  }

  const table =
    distributions.length > 0
      ? `<section class="dataset-distributions" aria-labelledby="dataset-distributions-heading">` +
        `<h2 id="dataset-distributions-heading">Distributions</h2>` +
        `<table class="dataset-table"><thead><tr><th>Name</th><th>Format</th><th>Access</th></tr></thead><tbody>` +
        distributions
          .map((d) => distributionRow(d, opts.pageUrl, opts.baseUrl))
          .join("") +
        `</tbody></table></section>`
      : "";

  return (
    `<div class="dataset-landing">` +
    meta.join("") +
    table +
    `</div>` +
    `<div class="dataset-body">${bodyHtml}</div>`
  );
}