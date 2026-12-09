import { isSafeUrl } from "./safe-url.ts";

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
    out.push({
      title,
      format,
      accessURL,
      downloadURL:
        typeof downloadURL === "string" && downloadURL.length > 0
          ? downloadURL
          : undefined,
      byteSize:
        typeof byteSize === "number" && Number.isFinite(byteSize) && byteSize >= 0
          ? byteSize
          : undefined,
      checksum:
        typeof checksum === "string" && checksum.length > 0 ? checksum : undefined,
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