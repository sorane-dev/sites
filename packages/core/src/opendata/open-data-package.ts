import { createHash } from "node:crypto";
import { existsSync, readFileSync, statSync } from "node:fs";
import { resolve } from "node:path";
import type { OkfConcept } from "@sorane/okf";
import type { CatalogEntry, CatalogPublisher } from "./catalog.ts";
import { isDatasetCatalogEntry } from "./creative-work-type.ts";
import {
  parseDistributions,
  parsePublisher,
  resolveDistributionUrl,
  resolveLicenseUrl,
  resolveMediaType,
  type DistributionRef,
} from "./open-data.ts";
import { isPathInside } from "../security/safe-path.ts";

export type TableFieldType =
  | "string"
  | "integer"
  | "number"
  | "boolean"
  | "date"
  | "datetime"
  | "any";

export interface TableSchemaField {
  readonly name: string;
  readonly type?: TableFieldType;
  readonly required?: boolean;
  readonly description?: string;
  readonly format?: string;
}

export interface CsvwOutputFile {
  readonly relPath: string;
  readonly content: string;
  readonly datasetUrl: string;
  readonly csvUrl: string;
}

/** Resolve local file path in static directory for a relative distribution accessURL. */
export function resolveStaticDistributionPath(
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
  if (!isPathInside(root, abs, { realpath: true, allowEqual: false })) return null;
  return abs;
}

/** Auto-fill missing `byteSize` and `sha256` checksum from local files in `staticDir`. */
export function enrichDistributionsFromStaticDir(
  distributions: readonly DistributionRef[],
  staticDir?: string,
): readonly DistributionRef[] {
  if (!staticDir) return distributions;
  return distributions.map((dist) => {
    if (dist.byteSize !== undefined && dist.checksum !== undefined) return dist;
    const localAbs = resolveStaticDistributionPath(dist.accessURL, staticDir);
    if (!localAbs || !existsSync(localAbs)) return dist;
    const st = statSync(localAbs);
    if (!st.isFile()) return dist;
    const byteSize = dist.byteSize ?? st.size;
    const checksum =
      dist.checksum ??
      `sha256:${createHash("sha256").update(readFileSync(localAbs)).digest("hex")}`;
    return { ...dist, byteSize, checksum };
  });
}

export function normalizeTableFieldType(raw: unknown): TableFieldType {
  if (typeof raw !== "string") return "any";
  const key = raw.trim().toLowerCase();
  if (key === "string" || key === "str" || key === "text") return "string";
  if (key === "int" || key === "integer") return "integer";
  if (
    key === "number" ||
    key === "float" ||
    key === "decimal" ||
    key === "double"
  ) {
    return "number";
  }
  if (key === "bool" || key === "boolean") return "boolean";
  if (key === "date") return "date";
  if (key === "datetime" || key === "date-time" || key === "timestamp") {
    return "datetime";
  }
  return "any";
}

function parseRequiredCell(raw: unknown): boolean | undefined {
  if (typeof raw === "boolean") return raw;
  if (typeof raw !== "string") return undefined;
  const s = raw.trim().toLowerCase();
  if (s === "yes" || s === "true" || s === "required" || s === "必須" || s === "○") {
    return true;
  }
  if (s === "no" || s === "false" || s === "optional" || s === "任意" || s === "-") {
    return false;
  }
  return undefined;
}

export function parseFrontmatterTableSchema(
  raw: unknown,
): readonly TableSchemaField[] {
  const list = Array.isArray(raw)
    ? raw
    : raw !== null && typeof raw === "object" && Array.isArray((raw as { fields?: unknown }).fields)
      ? ((raw as { fields: unknown[] }).fields)
      : [];
  const fields: TableSchemaField[] = [];
  for (const item of list) {
    if (item === null || typeof item !== "object" || Array.isArray(item)) continue;
    const rec = item as Record<string, unknown>;
    const name = typeof rec.name === "string" ? rec.name.trim() : "";
    if (!name) continue;
    const type = rec.type !== undefined ? normalizeTableFieldType(rec.type) : undefined;
    const required = parseRequiredCell(rec.required);
    const description =
      typeof rec.description === "string" && rec.description.trim().length > 0
        ? rec.description.trim()
        : undefined;
    const format =
      typeof rec.format === "string" && rec.format.trim().length > 0
        ? rec.format.trim()
        : undefined;
    fields.push({
      name,
      ...(type ? { type } : {}),
      ...(required !== undefined ? { required } : {}),
      ...(description ? { description } : {}),
      ...(format ? { format } : {}),
    });
  }
  return fields;
}

function splitMarkdownTableRow(line: string): string[] {
  let trimmed = line.trim();
  if (trimmed.startsWith("|")) trimmed = trimmed.slice(1);
  if (trimmed.endsWith("|")) trimmed = trimmed.slice(0, -1);
  return trimmed.split("|").map((c) => c.trim().replace(/^`([^`]+)`$/, "$1").trim());
}

/** Extract field definitions from the first GFM table under `# Schema` / `## スキーマ`. */
export function parseMarkdownSchemaTable(body: string): readonly TableSchemaField[] {
  const lines = body.replace(/\r\n/g, "\n").split("\n");
  let inSchema = false;
  let schemaDepth = 0;
  let headerIdx = -1;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]!;
    const heading = /^(#{1,6})\s+(.+?)\s*$/.exec(line);
    if (heading) {
      const depth = heading[1]!.length;
      const title = heading[2]!.replace(/\s*\{#[^}]+\}\s*$/, "").trim().toLowerCase();
      if (title === "schema" || title === "スキーマ") {
        inSchema = true;
        schemaDepth = depth;
        continue;
      }
      if (inSchema && depth <= schemaDepth) break;
    }
    if (!inSchema) continue;
    if (
      line.trim().startsWith("|") &&
      i + 1 < lines.length &&
      /^\s*\|?[\s:|-]+\|/.test(lines[i + 1]!)
    ) {
      headerIdx = i;
      break;
    }
  }

  if (headerIdx < 0) return [];
  const headers = splitMarkdownTableRow(lines[headerIdx]!).map((h) => h.toLowerCase());
  const nameCol = headers.findIndex((h) =>
    ["column", "name", "field", "列名", "項目名", "カラム"].includes(h),
  );
  if (nameCol < 0) return [];
  const typeCol = headers.findIndex((h) =>
    ["type", "datatype", "型", "データ型"].includes(h),
  );
  const reqCol = headers.findIndex((h) => ["required", "必須"].includes(h));
  const descCol = headers.findIndex((h) =>
    ["description", "desc", "説明", "備考"].includes(h),
  );

  const fields: TableSchemaField[] = [];
  for (let i = headerIdx + 2; i < lines.length; i++) {
    const line = lines[i]!.trim();
    if (!line.startsWith("|")) break;
    const cells = splitMarkdownTableRow(line);
    const name = (cells[nameCol] ?? "").trim();
    if (!name) continue;
    const type =
      typeCol >= 0 && cells[typeCol]
        ? normalizeTableFieldType(cells[typeCol])
        : undefined;
    const required = reqCol >= 0 ? parseRequiredCell(cells[reqCol]) : undefined;
    const description =
      descCol >= 0 && cells[descCol]?.trim() ? cells[descCol]!.trim() : undefined;
    fields.push({
      name,
      ...(type ? { type } : {}),
      ...(required !== undefined ? { required } : {}),
      ...(description ? { description } : {}),
    });
  }
  return fields;
}

export function resolveDatasetTableSchema(
  concept: OkfConcept,
): readonly TableSchemaField[] {
  const fmSchema = parseFrontmatterTableSchema(concept.frontmatter.schema);
  if (fmSchema.length > 0) return fmSchema;
  return parseMarkdownSchemaTable(concept.body);
}

/** Parse RFC 4180 CSV/TSV header row (strips UTF-8 BOM). */
export function parseCsvHeaderColumns(
  csvText: string,
  delimiter = ",",
): readonly string[] {
  const clean = csvText.replace(/^\uFEFF/, "");
  const cols: string[] = [];
  let cur = "";
  let inQuotes = false;
  let started = false;

  for (let i = 0; i < clean.length; i++) {
    const ch = clean[i]!;
    if (!started && (ch === "\r" || ch === "\n")) continue;
    started = true;
    if (inQuotes) {
      if (ch === '"') {
        if (clean[i + 1] === '"') {
          cur += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        cur += ch;
      }
      continue;
    }
    if (ch === '"') {
      inQuotes = true;
    } else if (ch === delimiter) {
      cols.push(cur.trim());
      cur = "";
    } else if (ch === "\r" || ch === "\n") {
      break;
    } else {
      cur += ch;
    }
  }
  if (started || cur.length > 0) cols.push(cur.trim());
  return cols.filter((c) => c.length > 0);
}

function isTabularFormat(format: string): { tabular: boolean; delimiter: string } {
  const norm = format.trim().toLowerCase();
  if (norm === "tsv" || norm === "text/tab-separated-values") {
    return { tabular: true, delimiter: "\t" };
  }
  if (norm === "csv" || norm === "text/csv") {
    return { tabular: true, delimiter: "," };
  }
  return { tabular: false, delimiter: "," };
}

/** Compare documented schema fields against actual local CSV/TSV header columns. */
export function validateCsvSchemaWarnings(
  concept: OkfConcept,
  distributions: readonly DistributionRef[],
  staticDir?: string,
): readonly string[] {
  if (!staticDir) return [];
  const fields = resolveDatasetTableSchema(concept);
  if (fields.length === 0) return [];
  const documented = new Set(fields.map((f) => f.name));
  const warnings: string[] = [];

  for (const dist of distributions) {
    const tab = isTabularFormat(dist.format);
    if (!tab.tabular) continue;
    const localAbs = resolveStaticDistributionPath(dist.accessURL, staticDir);
    if (!localAbs || !existsSync(localAbs)) continue;
    const header = parseCsvHeaderColumns(readFileSync(localAbs, "utf8"), tab.delimiter);
    if (header.length === 0) continue;
    const actual = new Set(header);
    const missingFromCsv = fields.map((f) => f.name).filter((n) => !actual.has(n));
    const missingFromDoc = header.filter((n) => !documented.has(n));
    if (missingFromCsv.length > 0) {
      warnings.push(
        `dataset: distribution "${dist.title}" CSV header is missing schema column(s): ${missingFromCsv.join(", ")}`,
      );
    }
    if (missingFromDoc.length > 0) {
      warnings.push(
        `dataset: distribution "${dist.title}" CSV has undocumented column(s): ${missingFromDoc.join(", ")}`,
      );
    }
  }
  return warnings;
}

function slugifyPackageName(input: string): string {
  const s = input
    .toLowerCase()
    .replace(/[^a-z0-9._-]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return s || "sorane-datapackage";
}

function sanitizeResourceSlug(slug: string): string {
  const s = slug
    .toLowerCase()
    .replace(/[^a-z0-9._-]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return s || "resource";
}

export interface BuildDataPackageOptions {
  readonly siteTitle: string;
  readonly siteDescription?: string;
  readonly baseUrl: string;
  readonly defaultLicense?: string;
  readonly publisher?: CatalogPublisher;
  readonly staticDir?: string;
  readonly autoDistributionMeta?: boolean;
}

/** Build Frictionless Data Package v2 JSON (`datapackage.json`). */
export function buildFrictionlessDataPackage(
  entries: readonly CatalogEntry[],
  opts: BuildDataPackageOptions,
): string | null {
  const datasetEntries = entries.filter((e) => isDatasetCatalogEntry(e.concept));
  if (datasetEntries.length === 0) return null;

  const resources: Record<string, unknown>[] = [];
  const usedNames = new Set<string>();

  for (const entry of datasetEntries) {
    const concept = entry.concept;
    const rawDists = parseDistributions(concept.frontmatter.distributions);
    const distributions =
      opts.autoDistributionMeta !== false
        ? enrichDistributionsFromStaticDir(rawDists, opts.staticDir)
        : rawDists;
    const schemaFields = resolveDatasetTableSchema(concept);
    const datasetLicense =
      (typeof concept.frontmatter.license === "string" && concept.frontmatter.license.length > 0
        ? concept.frontmatter.license
        : undefined) ?? opts.defaultLicense;
    const baseName = sanitizeResourceSlug(entry.slug);

    distributions.forEach((dist, idx) => {
      let name = distributions.length === 1 ? baseName : `${baseName}-${idx + 1}`;
      let suffix = 2;
      while (usedNames.has(name)) {
        name = `${baseName}-${idx + 1}-${suffix++}`;
      }
      usedNames.add(name);

      const resolvedUrl = resolveDistributionUrl(dist.accessURL, opts.baseUrl, entry.url);
      const lic = dist.license ?? datasetLicense;
      const resource: Record<string, unknown> = {
        name,
        title: dist.title,
        path: resolvedUrl,
        format: dist.format,
        mediatype: resolveMediaType(dist.format),
      };
      if (dist.description ?? concept.description) {
        resource.description = dist.description ?? concept.description;
      }
      if (dist.byteSize !== undefined) resource.bytes = dist.byteSize;
      if (dist.checksum) resource.hash = dist.checksum;
      if (lic) {
        resource.licenses = [{ name: lic, path: resolveLicenseUrl(lic) }];
      }
      if (schemaFields.length > 0 && isTabularFormat(dist.format).tabular) {
        resource.schema = {
          fields: schemaFields.map((f) => ({
            name: f.name,
            ...(f.type ? { type: f.type } : {}),
            ...(f.description ? { description: f.description } : {}),
            ...(f.format ? { format: f.format } : {}),
            ...(f.required !== undefined ? { constraints: { required: f.required } } : {}),
          })),
        };
      }
      resources.push(resource);
    });
  }

  if (resources.length === 0) return null;

  const pkg: Record<string, unknown> = {
    $schema: "https://datapackage.org/profiles/2.0/datapackage.json",
    name: slugifyPackageName(opts.siteTitle),
    title: opts.siteTitle,
    ...(opts.siteDescription ? { description: opts.siteDescription } : {}),
    ...(opts.baseUrl.length > 0 ? { homepage: opts.baseUrl } : {}),
    ...(opts.defaultLicense
      ? {
          licenses: [
            {
              name: opts.defaultLicense,
              path: resolveLicenseUrl(opts.defaultLicense),
            },
          ],
        }
      : {}),
    ...(opts.publisher
      ? {
          contributors: [
            {
              title: opts.publisher.name,
              ...(opts.publisher.url ? { path: opts.publisher.url } : {}),
              roles: ["publisher"],
            },
          ],
        }
      : {}),
    resources,
  };

  return `${JSON.stringify(pkg, null, 2)}\n`;
}

function csvwDatatype(type: TableFieldType): string {
  if (type === "number") return "decimal";
  if (type === "datetime") return "dateTime";
  return type;
}

export interface BuildCsvwOptions {
  readonly baseUrl: string;
  readonly defaultLicense?: string;
  readonly defaultLang?: string;
  readonly staticDir?: string;
}

/** Build W3C CSV on the Web (`csvw/*-metadata.json`) files for CSV/TSV distributions. */
export function buildCsvwFiles(
  entries: readonly CatalogEntry[],
  opts: BuildCsvwOptions,
): readonly CsvwOutputFile[] {
  const datasetEntries = entries.filter((e) => isDatasetCatalogEntry(e.concept));
  const out: CsvwOutputFile[] = [];

  for (const entry of datasetEntries) {
    const concept = entry.concept;
    const distributions = parseDistributions(concept.frontmatter.distributions);
    const tabularDists = distributions
      .map((dist, idx) => ({ dist, idx, tab: isTabularFormat(dist.format) }))
      .filter((x) => x.tab.tabular);
    if (tabularDists.length === 0) continue;

    const docFields = resolveDatasetTableSchema(concept);
    const publisher = parsePublisher(concept.frontmatter.publisher);
    const datasetLicense =
      (typeof concept.frontmatter.license === "string" && concept.frontmatter.license.length > 0
        ? concept.frontmatter.license
        : undefined) ?? opts.defaultLicense;
    const lang =
      (typeof concept.frontmatter.language === "string" && concept.frontmatter.language.length > 0
        ? concept.frontmatter.language
        : undefined) ??
      entry.lang ??
      opts.defaultLang ??
      "en";
    const safeSlug = sanitizeResourceSlug(entry.slug);

    tabularDists.forEach(({ dist, tab }, tIdx) => {
      let fields = docFields;
      if (fields.length === 0 && opts.staticDir) {
        const localAbs = resolveStaticDistributionPath(dist.accessURL, opts.staticDir);
        if (localAbs && existsSync(localAbs)) {
          const cols = parseCsvHeaderColumns(readFileSync(localAbs, "utf8"), tab.delimiter);
          fields = cols.map((name) => ({ name }));
        }
      }
      if (fields.length === 0) return;

      const csvUrl = resolveDistributionUrl(dist.accessURL, opts.baseUrl, entry.url);
      const lic = dist.license ?? datasetLicense;
      const doc: Record<string, unknown> = {
        "@context": ["http://www.w3.org/ns/csvw", { "@language": lang }],
        url: csvUrl,
        "dc:title": dist.title || concept.title,
        ...(dist.description ?? concept.description
          ? { "dc:description": dist.description ?? concept.description }
          : {}),
        ...(lic ? { "dc:license": { "@id": resolveLicenseUrl(lic) } } : {}),
        ...(publisher
          ? {
              "dc:publisher": {
                "schema:name": publisher.name,
                ...(publisher.url ? { "schema:url": { "@id": publisher.url } } : {}),
              },
            }
          : {}),
        dialect: {
          header: true,
          delimiter: tab.delimiter,
        },
        tableSchema: {
          columns: fields.map((f) => ({
            name: f.name,
            titles: f.name,
            ...(f.type && f.type !== "any"
              ? { datatype: { base: csvwDatatype(f.type) } }
              : {}),
            ...(f.required !== undefined ? { required: f.required } : {}),
            ...(f.description ? { "dc:description": f.description } : {}),
          })),
        },
      };

      const suffix = tabularDists.length > 1 ? `-${tIdx + 1}` : "";
      out.push({
        relPath: `csvw/${safeSlug}${suffix}-metadata.json`,
        content: `${JSON.stringify(doc, null, 2)}\n`,
        datasetUrl: entry.url,
        csvUrl,
      });
    });
  }

  return out;
}
