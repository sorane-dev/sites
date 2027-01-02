import { isSafeUrl } from "../security/safe-url.ts";

export interface PublisherRef {
  readonly name: string;
  readonly url?: string;
  readonly email?: string;
}

export interface DistributionRef {
  readonly title: string;
  readonly format: string;
  readonly accessURL: string;
  readonly downloadURL?: string;
  readonly byteSize?: number;
  readonly checksum?: string;
  readonly description?: string;
  readonly license?: string;
  readonly rights?: string;
  readonly conformsTo?: string;
  readonly accessService?: string;
  readonly applicableLegislation?: readonly string[];
}

export interface ContactPointRef {
  readonly name?: string;
  readonly email?: string;
  readonly url?: string;
}

export interface ParsedChecksum {
  readonly algorithmUri: string;
  readonly algorithmTerm: string;
  readonly value: string;
}

const SPDX_LICENSE_URL: Record<string, string> = {
  MIT: "https://opensource.org/license/mit",
  "CC-BY-4.0": "https://creativecommons.org/licenses/by/4.0/",
  "CC-BY-3.0": "https://creativecommons.org/licenses/by/3.0/",
  "CC0-1.0": "https://creativecommons.org/publicdomain/zero/1.0/",
  "EUPL-1.2": "https://interoperable.europe.eu/collection/eupl/eupl-text-eupl-12",
};

const FORMAT_MEDIA: Record<string, string> = {
  csv: "text/csv",
  tsv: "text/tab-separated-values",
  json: "application/json",
  jsonld: "application/ld+json",
  xml: "application/xml",
  pdf: "application/pdf",
  md: "text/markdown",
  html: "text/html",
  parquet: "application/vnd.apache.parquet",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  pptx: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
};

/** EU Publications Office `data-theme` authority (DCAT-AP). */
export const EU_DATA_THEME_CODES = new Set([
  "AGRI",
  "ECON",
  "EDUC",
  "ENER",
  "ENVI",
  "GOVE",
  "HEAL",
  "INTR",
  "JUST",
  "REGI",
  "SOCI",
  "TECH",
  "TRAN",
]);

const EU_THEME_URI_RE = /data-theme\/([A-Za-z]+)\/?$/;

/** Parse EU data-theme code from short id or Publications Office URI. */
export function parseEuDataThemeCode(theme: string): string | undefined {
  const trimmed = theme.trim();
  const uriMatch = EU_THEME_URI_RE.exec(trimmed);
  if (uriMatch) return uriMatch[1]!.toUpperCase();
  if (/^[A-Za-z]{2,6}$/.test(trimmed)) return trimmed.toUpperCase();
  return undefined;
}

export function isKnownEuDataTheme(theme: string): boolean {
  const code = parseEuDataThemeCode(theme);
  return code !== undefined && EU_DATA_THEME_CODES.has(code);
}

/** Resolve EU Publications Office data-theme URI when code is known. */
export function resolveEuDataThemeUri(theme: string): string | undefined {
  if (!isKnownEuDataTheme(theme)) return undefined;
  const code = parseEuDataThemeCode(theme)!;
  return `http://publications.europa.eu/resource/authority/data-theme/${code}`;
}

/** EU Publications Office frequency authority codes (DCAT-AP). */
export const EU_FREQUENCY_CODES = new Set([
  "ANNUAL",
  "BIENNIAL",
  "DAILY",
  "MONTHLY",
  "QUARTERLY",
  "WEEKLY",
  "IRREG",
  "CONT",
  "UPDATE_CONT",
]);

/** Resolve accrualPeriodicity code or URI to EU frequency authority URI when known. */
export function resolveAccrualPeriodicity(raw: string): string {
  const trimmed = raw.trim();
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  const upper = trimmed.toUpperCase();
  if (EU_FREQUENCY_CODES.has(upper)) {
    return `http://publications.europa.eu/resource/authority/frequency/${upper}`;
  }
  return trimmed;
}

const CHECKSUM_ALGORITHMS: Record<string, string> = {
  sha256: "checksumAlgorithm_sha256",
  sha384: "checksumAlgorithm_sha384",
  sha512: "checksumAlgorithm_sha512",
  sha1: "checksumAlgorithm_sha1",
  md5: "checksumAlgorithm_md5",
};

/** Parse `<alg>:<hex>` checksum string into SPDX Checksum metadata. */
export function parseChecksum(raw: string): ParsedChecksum | undefined {
  const m = /^(sha256|sha384|sha512|sha1|md5):([0-9a-f]+)$/i.exec(raw.trim());
  if (!m) return undefined;
  const suffix = CHECKSUM_ALGORITHMS[m[1]!.toLowerCase()];
  if (!suffix) return undefined;
  return {
    algorithmUri: `http://spdx.org/rdf/terms#${suffix}`,
    algorithmTerm: `spdx:${suffix}`,
    value: m[2]!.toLowerCase(),
  };
}

function optionalNonEmptyString(value: unknown): string | undefined {
  if (typeof value !== "string") return undefined;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : undefined;
}

/** Parse DCAT `contactPoint` (`vcard:Kind`) from `{ name|fn, email, url }`. */
export function parseContactPoint(raw: unknown): ContactPointRef | undefined {
  if (raw === null || typeof raw !== "object" || Array.isArray(raw)) {
    return undefined;
  }
  const obj = raw as { name?: unknown; fn?: unknown; email?: unknown; url?: unknown };
  const name = optionalNonEmptyString(obj.name) ?? optionalNonEmptyString(obj.fn);
  const email = optionalNonEmptyString(obj.email);
  const url = optionalNonEmptyString(obj.url);
  if (!name && !email && !url) return undefined;
  return { name, email, url };
}

/** EU Implementing Regulation (EU) 2023/138 (High-Value Datasets). */
export const EU_HVD_LEGISLATION_URI = "http://data.europa.eu/eli/reg_impl/2023/138/oj";

/** EU Publications Office HVD High-Value Dataset Category vocabulary (`bna`). */
export const EU_HVD_CATEGORY_URIS: Record<string, string> = {
  geospatial: "http://data.europa.eu/bna/c_ac64a52d",
  "earth-observation": "http://data.europa.eu/bna/c_dd313021",
  meteorological: "http://data.europa.eu/bna/c_164e0bf5",
  statistics: "http://data.europa.eu/bna/c_e1da4e07",
  companies: "http://data.europa.eu/bna/c_a9135398",
  mobility: "http://data.europa.eu/bna/c_b79e35eb",
  c_ac64a52d: "http://data.europa.eu/bna/c_ac64a52d",
  c_dd313021: "http://data.europa.eu/bna/c_dd313021",
  c_164e0bf5: "http://data.europa.eu/bna/c_164e0bf5",
  c_e1da4e07: "http://data.europa.eu/bna/c_e1da4e07",
  c_a9135398: "http://data.europa.eu/bna/c_a9135398",
  c_b79e35eb: "http://data.europa.eu/bna/c_b79e35eb",
};

export function parseStringOrArray(raw: unknown): readonly string[] {
  if (typeof raw === "string") {
    const trimmed = raw.trim();
    return trimmed.length > 0 ? [trimmed] : [];
  }
  if (!Array.isArray(raw)) return [];
  const out: string[] = [];
  for (const item of raw) {
    if (typeof item === "string" && item.trim().length > 0) {
      out.push(item.trim());
    }
  }
  return out;
}

export function resolveHvdCategoryUri(raw: string): string | undefined {
  const trimmed = raw.trim();
  if (!trimmed) return undefined;
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  return EU_HVD_CATEGORY_URIS[trimmed.toLowerCase()];
}

export function resolveApplicableLegislationUri(raw: string): string | undefined {
  const trimmed = raw.trim();
  if (!trimmed) return undefined;
  const upper = trimmed.toUpperCase();
  if (upper === "EU-HVD" || upper === "HVD") return EU_HVD_LEGISLATION_URI;
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  return undefined;
}

/** Validate DCAT-AP 3.0 HVD fields (`applicableLegislation` and `hvdCategory`). */
export function validateHvdWarnings(
  frontmatter: Record<string, unknown>,
  context = "dataset",
): readonly string[] {
  const warnings: string[] = [];
  const legList = parseStringOrArray(frontmatter.applicableLegislation);
  const catList = parseStringOrArray(frontmatter.hvdCategory);

  let hasEuHvd = false;
  for (const raw of legList) {
    const resolved = resolveApplicableLegislationUri(raw);
    if (!resolved) {
      warnings.push(
        `${context}: applicableLegislation "${raw}" should be "EU-HVD" or an http(s):// ELI URI`,
      );
    } else if (resolved === EU_HVD_LEGISLATION_URI) {
      hasEuHvd = true;
    }
  }
  for (const raw of catList) {
    if (!resolveHvdCategoryUri(raw)) {
      warnings.push(
        `${context}: unknown hvdCategory "${raw}"; expected geospatial | earth-observation | meteorological | statistics | companies | mobility or http(s):// URI`,
      );
    }
  }
  if (hasEuHvd && catList.length === 0) {
    warnings.push(
      `${context}: applicableLegislation references EU-HVD without hvdCategory`,
    );
  }
  return warnings;
}

/** Warn on unknown EU codes; free-form tags (non-code strings) are allowed. */
export function validateEuThemeWarnings(
  theme: unknown,
  context = "dataset",
): readonly string[] {
  if (typeof theme !== "string" || theme.length === 0) return [];
  const code = parseEuDataThemeCode(theme);
  if (code === undefined) return [];
  if (EU_DATA_THEME_CODES.has(code)) return [];
  const list = [...EU_DATA_THEME_CODES].sort().join(", ");
  return [
    `${context}: unknown EU data-theme code "${code}"; expected one of ${list}`,
  ];
}

export function isKnownLicenseId(license: string): boolean {
  const trimmed = license.trim();
  return /^https?:\/\//i.test(trimmed) || trimmed in SPDX_LICENSE_URL;
}

export function resolveLicenseUrl(license: string): string {
  const trimmed = license.trim();
  if (trimmed in SPDX_LICENSE_URL) return SPDX_LICENSE_URL[trimmed]!;
  if (/^https?:\/\//i.test(trimmed) && isSafeUrl(trimmed)) return trimmed;
  return isSafeUrl(trimmed) && !/^[a-z][a-z0-9+.-]*:/i.test(trimmed) ? trimmed : "";
}

export function resolveMediaType(format: string): string {
  const key = format.trim().toLowerCase();
  if (FORMAT_MEDIA[key]) return FORMAT_MEDIA[key]!;
  if (key.includes("/")) return key;
  return key;
}

export function parsePublisher(
  raw: unknown,
): PublisherRef | undefined {
  if (raw === null || typeof raw !== "object" || Array.isArray(raw)) {
    return undefined;
  }
  const name = (raw as { name?: unknown }).name;
  if (typeof name !== "string" || name.length === 0) return undefined;
  const url = (raw as { url?: unknown }).url;
  const email = (raw as { email?: unknown }).email;
  return {
    name,
    url: typeof url === "string" && url.length > 0 ? url : undefined,
    email: typeof email === "string" && email.length > 0 ? email : undefined,
  };
}

export function parseDistributions(
  raw: unknown,
): readonly DistributionRef[] {
  if (!Array.isArray(raw)) return [];
  const out: DistributionRef[] = [];
  for (const item of raw) {
    if (item === null || typeof item !== "object" || Array.isArray(item)) continue;
    const title = (item as { title?: unknown }).title;
    const format = (item as { format?: unknown }).format;
    const accessURL = (item as { accessURL?: unknown }).accessURL;
    if (
      typeof title !== "string" ||
      title.length === 0 ||
      typeof format !== "string" ||
      format.length === 0 ||
      typeof accessURL !== "string" ||
      accessURL.length === 0
    ) {
      continue;
    }
    const downloadURL = (item as { downloadURL?: unknown }).downloadURL;
    const byteSize = (item as { byteSize?: unknown }).byteSize;
    const checksum = (item as { checksum?: unknown }).checksum;
    const description = (item as { description?: unknown }).description;
    const license = (item as { license?: unknown }).license;
    const rights = (item as { rights?: unknown }).rights;
    const conformsTo = (item as { conformsTo?: unknown }).conformsTo;
    const accessService = (item as { accessService?: unknown }).accessService;
    const applicableLegislation = parseStringOrArray(
      (item as { applicableLegislation?: unknown }).applicableLegislation,
    );
    out.push({
      title,
      format,
      accessURL,
      downloadURL: optionalNonEmptyString(downloadURL),
      byteSize:
        typeof byteSize === "number" && Number.isFinite(byteSize) && byteSize >= 0
          ? byteSize
          : undefined,
      checksum: optionalNonEmptyString(checksum),
      description: optionalNonEmptyString(description),
      license: optionalNonEmptyString(license),
      rights: optionalNonEmptyString(rights),
      conformsTo: optionalNonEmptyString(conformsTo),
      accessService: optionalNonEmptyString(accessService),
      ...(applicableLegislation.length > 0 ? { applicableLegislation } : {}),
    });
  }
  return out;
}

/** Resolve distribution URL against site base (absolute URLs unchanged). */
export function resolveDistributionUrl(
  accessURL: string,
  baseUrl: string,
  pageUrl: string,
): string {
  const trimmed = accessURL.trim();
  if (!isSafeUrl(trimmed)) return "";
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  if (trimmed.startsWith("/")) {
    return baseUrl.length > 0 ? `${baseUrl}${trimmed}` : trimmed;
  }
  try {
    const resolved = new URL(trimmed, pageUrl).href;
    return isSafeUrl(resolved) ? resolved : "";
  } catch {
    return trimmed;
  }
}