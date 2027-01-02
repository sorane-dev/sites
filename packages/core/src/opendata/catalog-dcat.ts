import { isDatasetCatalogEntry } from "./creative-work-type.ts";
import type { CatalogEntry, CatalogPublisher } from "./catalog.ts";
import type { OpenDataSeriesConfig, OpenDataServiceConfig } from "../config/config.ts";
import type { TranslationEntry } from "../config/i18n.ts";
import { enrichDistributionsFromStaticDir } from "./open-data-package.ts";
import {
  parseChecksum,
  parseContactPoint,
  parseDistributions,
  parsePublisher,
  parseStringOrArray,
  resolveAccrualPeriodicity,
  resolveApplicableLegislationUri,
  resolveDistributionUrl,
  resolveEuDataThemeUri,
  resolveHvdCategoryUri,
  resolveLicenseUrl,
  resolveMediaType,
  type ContactPointRef,
} from "./open-data.ts";

const DCAT_CONTEXT = {
  dcat: "http://www.w3.org/ns/dcat#",
  dcatap: "http://data.europa.eu/r5r/",
  dct: "http://purl.org/dc/terms/",
  foaf: "http://xmlns.com/foaf/0.1/",
  spdx: "http://spdx.org/rdf/terms#",
  vcard: "http://www.w3.org/2006/vcard/ns#",
  odrl: "http://www.w3.org/ns/odrl/2/",
  xsd: "http://www.w3.org/2001/XMLSchema#",
} as const;

function jsonLdUriList(
  raw: unknown,
  resolver: (v: string) => string | undefined,
): Record<string, string> | Record<string, string>[] | undefined {
  const uris = parseStringOrArray(raw)
    .map(resolver)
    .filter((u): u is string => u !== undefined);
  if (uris.length === 0) return undefined;
  if (uris.length === 1) return { "@id": uris[0]! };
  return uris.map((u) => ({ "@id": u }));
}

function resolvedUriArray(
  raw: unknown,
  resolver: (v: string) => string | undefined,
): string[] {
  return parseStringOrArray(raw)
    .map(resolver)
    .filter((u): u is string => u !== undefined);
}

export interface BuildCatalogDcatOptions {
  readonly siteDescription?: string;
  readonly publisher?: CatalogPublisher;
  readonly defaultLicense?: string;
  readonly contactPoint?: ContactPointRef;
  readonly catalogPolicyUri?: string;
  readonly datasetPolicyUri?: (entry: CatalogEntry) => string | undefined;
  readonly staticDir?: string;
  readonly autoDistributionMeta?: boolean;
  readonly catalogRecords?: boolean;
  readonly series?: readonly OpenDataSeriesConfig[];
  readonly dataServices?: readonly OpenDataServiceConfig[];
  readonly translationMap?: ReadonlyMap<string, ReadonlyMap<string, TranslationEntry>>;
}

interface DatasetTranslationGroup {
  readonly canonical: CatalogEntry;
  readonly siblings: readonly {
    readonly lang: string;
    readonly title: string;
    readonly description?: string;
  }[];
  readonly seriesUri?: string;
}

function catalogAbsUrl(baseUrl: string, relOrAbs: string): string {
  if (/^https?:\/\//i.test(relOrAbs)) return relOrAbs;
  if (baseUrl.length === 0) return relOrAbs;
  return `${baseUrl.replace(/\/$/, "")}/${relOrAbs.replace(/^\//, "")}`;
}

function resolveSeriesUri(
  rawSeries: string,
  baseUrl: string,
  seriesList?: readonly OpenDataSeriesConfig[],
): string {
  const trimmed = rawSeries.trim();
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  const match = seriesList?.find((s) => s.id === trimmed);
  if (match?.url) return match.url;
  const base = catalogAbsUrl(baseUrl, "catalog-dcat.jsonld");
  return `${base}#series-${encodeURIComponent(trimmed)}`;
}

function resolveSeriesConfigUri(
  s: OpenDataSeriesConfig,
  baseUrl: string,
): string {
  if (s.url) return s.url;
  const base = catalogAbsUrl(baseUrl, "catalog-dcat.jsonld");
  return `${base}#series-${encodeURIComponent(s.id)}`;
}

function resolveServiceConfigUri(
  svc: OpenDataServiceConfig,
  baseUrl: string,
): string {
  if (/^https?:\/\//i.test(svc.id)) return svc.id;
  const base = catalogAbsUrl(baseUrl, "catalog-dcat.jsonld");
  return `${base}#service-${encodeURIComponent(svc.id)}`;
}

function resolveAccessServiceUri(
  rawService: string,
  baseUrl: string,
  services?: readonly OpenDataServiceConfig[],
): string {
  const trimmed = rawService.trim();
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  const match = services?.find((s) => s.id === trimmed);
  if (match) return resolveServiceConfigUri(match, baseUrl);
  const base = catalogAbsUrl(baseUrl, "catalog-dcat.jsonld");
  return `${base}#service-${encodeURIComponent(trimmed)}`;
}

function groupDatasetEntries(
  datasetEntries: readonly CatalogEntry[],
  baseUrl: string,
  opts?: BuildCatalogDcatOptions,
): readonly DatasetTranslationGroup[] {
  const byGroup = new Map<string, CatalogEntry[]>();
  const order: string[] = [];

  for (const entry of datasetEntries) {
    const key =
      opts?.translationMap && entry.groupKey && entry.localeId
        ? `group:${entry.groupKey}`
        : `single:${entry.url}`;
    const bucket = byGroup.get(key);
    if (bucket) {
      bucket.push(entry);
    } else {
      byGroup.set(key, [entry]);
      order.push(key);
    }
  }

  return order.map((key) => {
    const items = byGroup.get(key)!;
    const canonical =
      items.find((e) => e.localeId === "default") ?? items[0]!;
    const siblings: { lang: string; title: string; description?: string }[] = [];
    if (items.length >= 2) {
      const seenLang = new Set<string>();
      for (const item of items) {
        const lang =
          (typeof item.concept.frontmatter.language === "string" &&
          item.concept.frontmatter.language.length > 0
            ? item.concept.frontmatter.language
            : undefined) ?? item.lang;
        if (!lang || seenLang.has(lang)) continue;
        seenLang.add(lang);
        siblings.push({
          lang,
          title: item.concept.title,
          description: item.concept.description,
        });
      }
    }
    const rawSeries = canonical.concept.frontmatter.inSeries;
    const seriesUri =
      typeof rawSeries === "string" && rawSeries.trim().length > 0
        ? resolveSeriesUri(rawSeries, baseUrl, opts?.series)
        : undefined;
    return { canonical, siblings, seriesUri };
  });
}

function foafAgent(
  name: string,
  opts?: { readonly url?: string; readonly email?: string },
): Record<string, unknown> {
  const node: Record<string, unknown> = {
    "@type": "foaf:Agent",
    "foaf:name": name,
  };
  if (opts?.url) node["foaf:homepage"] = opts.url;
  if (opts?.email) node["foaf:mbox"] = `mailto:${opts.email}`;
  return node;
}

function vcardKind(contact: ContactPointRef): Record<string, unknown> {
  const node: Record<string, unknown> = {
    "@type": "vcard:Kind",
  };
  if (contact.name) node["vcard:fn"] = contact.name;
  if (contact.email) {
    const mail = /^mailto:/i.test(contact.email)
      ? contact.email
      : `mailto:${contact.email}`;
    node["vcard:hasEmail"] = { "@id": mail };
  }
  if (contact.url) node["vcard:hasURL"] = { "@id": contact.url };
  return node;
}

function resolveDistributionsForEntry(
  concept: CatalogEntry["concept"],
  opts?: BuildCatalogDcatOptions,
) {
  const raw = parseDistributions(concept.frontmatter.distributions);
  if (opts?.staticDir && opts.autoDistributionMeta !== false) {
    return enrichDistributionsFromStaticDir(raw, opts.staticDir);
  }
  return raw;
}

function dcatDistribution(
  dist: ReturnType<typeof parseDistributions>[number],
  pageUrl: string,
  baseUrl: string,
  opts?: BuildCatalogDcatOptions,
): Record<string, unknown> {
  const accessUrl = resolveDistributionUrl(dist.accessURL, baseUrl, pageUrl);
  const downloadUrl =
    dist.downloadURL !== undefined
      ? resolveDistributionUrl(dist.downloadURL, baseUrl, pageUrl)
      : accessUrl;
  const node: Record<string, unknown> = {
    "@type": "dcat:Distribution",
    "dct:title": dist.title,
    "dcat:accessURL": { "@id": accessUrl },
    "dcat:downloadURL": { "@id": downloadUrl },
    "dct:format": dist.format,
    "dcat:mediaType": resolveMediaType(dist.format),
  };
  if (dist.description) node["dct:description"] = dist.description;
  if (dist.byteSize !== undefined) node["dcat:byteSize"] = dist.byteSize;
  if (dist.checksum) {
    const parsed = parseChecksum(dist.checksum);
    if (parsed) {
      node["spdx:checksum"] = {
        "@type": "spdx:Checksum",
        "spdx:algorithm": { "@id": parsed.algorithmTerm },
        "spdx:checksumValue": parsed.value,
      };
    } else {
      node["spdx:checksum"] = {
        "@type": "spdx:Checksum",
        "spdx:checksumValue": dist.checksum,
      };
    }
  }
  if (dist.conformsTo) {
    node["dct:conformsTo"] = /^https?:\/\//i.test(dist.conformsTo)
      ? { "@id": dist.conformsTo }
      : dist.conformsTo;
  }
  if (dist.license) {
    node["dct:license"] = { "@id": resolveLicenseUrl(dist.license) };
  }
  if (dist.rights) {
    node["dct:rights"] = dist.rights;
  }
  if (dist.accessService) {
    node["dcat:accessService"] = {
      "@id": resolveAccessServiceUri(dist.accessService, baseUrl, opts?.dataServices),
    };
  }
  const distLegislation = jsonLdUriList(
    dist.applicableLegislation,
    resolveApplicableLegislationUri,
  );
  if (distLegislation) {
    node["dcatap:applicableLegislation"] = distLegislation;
  }
  return node;
}

function resolveDatasetContactPoint(
  concept: CatalogEntry["concept"],
  publisher: ReturnType<typeof parsePublisher>,
  siteContact?: ContactPointRef,
): ContactPointRef | undefined {
  const explicit = parseContactPoint(concept.frontmatter.contactPoint);
  if (explicit) return explicit;
  if (publisher?.email) {
    return { name: publisher.name, email: publisher.email, url: publisher.url };
  }
  return siteContact;
}

function buildDcatDatasetNode(
  group: DatasetTranslationGroup,
  baseUrl: string,
  opts?: BuildCatalogDcatOptions,
): Record<string, unknown> {
  const entry = group.canonical;
  const concept = entry.concept;
  const node: Record<string, unknown> = {
    "@type": "dcat:Dataset",
    "@id": entry.url,
    "dct:title":
      group.siblings.length >= 2
        ? group.siblings.map((s) => ({ "@value": s.title, "@language": s.lang }))
        : concept.title,
    "dcat:landingPage": { "@id": entry.url },
  };
  const siblingDescs = group.siblings.filter(
    (s): s is { lang: string; title: string; description: string } =>
      typeof s.description === "string" && s.description.length > 0,
  );
  if (siblingDescs.length >= 2) {
    node["dct:description"] = siblingDescs.map((s) => ({
      "@value": s.description,
      "@language": s.lang,
    }));
  } else if (concept.description) {
    node["dct:description"] = concept.description;
  }

  const identifier = concept.frontmatter.identifier;
  if (typeof identifier === "string" && identifier.length > 0) {
    node["dct:identifier"] = identifier;
  }
  if (concept.resource) {
    node["dct:source"] = concept.resource;
  }

  if (group.siblings.length >= 2) {
    node["dct:language"] = group.siblings.map((s) => s.lang);
  } else {
    const language = concept.frontmatter.language;
    if (typeof language === "string" && language.length > 0) {
      node["dct:language"] = language;
    }
  }

  const theme = concept.frontmatter.theme;
  if (typeof theme === "string" && theme.length > 0) {
    const themeUri = resolveEuDataThemeUri(theme);
    node["dcat:theme"] = themeUri ? { "@id": themeUri } : theme;
  }

  const licenseRaw =
    (typeof concept.frontmatter.license === "string" && concept.frontmatter.license.length > 0
      ? concept.frontmatter.license
      : undefined) ?? opts?.defaultLicense;
  if (licenseRaw) {
    node["dct:license"] = { "@id": resolveLicenseUrl(licenseRaw) };
  }

  const rights = concept.frontmatter.rights;
  if (typeof rights === "string" && rights.trim().length > 0) {
    node["dct:rights"] = rights.trim();
  }

  const accrualPeriodicity = concept.frontmatter.accrualPeriodicity;
  if (typeof accrualPeriodicity === "string" && accrualPeriodicity.trim().length > 0) {
    const resolved = resolveAccrualPeriodicity(accrualPeriodicity);
    node["dct:accrualPeriodicity"] = /^https?:\/\//i.test(resolved)
      ? { "@id": resolved }
      : resolved;
  }

  const temporal = concept.frontmatter.temporal;
  if (temporal !== null && typeof temporal === "object" && !Array.isArray(temporal)) {
    const start = (temporal as { start?: unknown }).start;
    const end = (temporal as { end?: unknown }).end;
    if (typeof start === "string" && start.length > 0) {
      node["dct:temporal"] = end && typeof end === "string" && end.length > 0
        ? `${start}/${end}`
        : start;
    }
  }

  const spatial = concept.frontmatter.spatial;
  if (typeof spatial === "string" && spatial.length > 0) {
    node["dct:spatial"] = spatial;
  }

  if (concept.timestamp) {
    node["dct:issued"] = concept.timestamp;
    node["dct:modified"] = concept.timestamp;
  }
  const updated = concept.frontmatter.updated;
  if (typeof updated === "string" && updated.length > 0) {
    node["dct:modified"] = updated;
  }

  const publisher = parsePublisher(concept.frontmatter.publisher);
  if (publisher) {
    node["dct:publisher"] = foafAgent(publisher.name, {
      url: publisher.url,
      email: publisher.email,
    });
  }

  const contact = resolveDatasetContactPoint(concept, publisher, opts?.contactPoint);
  if (contact) {
    node["dcat:contactPoint"] = vcardKind(contact);
  }

  const distributions = resolveDistributionsForEntry(concept, opts);
  if (distributions.length > 0) {
    node["dcat:distribution"] = distributions.map((d) =>
      dcatDistribution(d, entry.url, baseUrl, opts),
    );
  }

  const keywords = concept.tags ?? [];
  if (keywords.length > 0) node["dcat:keyword"] = [...keywords];

  if (group.seriesUri) {
    node["dcat:inSeries"] = { "@id": group.seriesUri };
  }

  const hvdLeg = jsonLdUriList(
    concept.frontmatter.applicableLegislation,
    resolveApplicableLegislationUri,
  );
  if (hvdLeg) node["dcatap:applicableLegislation"] = hvdLeg;

  const hvdCat = jsonLdUriList(concept.frontmatter.hvdCategory, resolveHvdCategoryUri);
  if (hvdCat) node["dcatap:hvdCategory"] = hvdCat;

  const policyUri = opts?.datasetPolicyUri?.(entry);
  if (policyUri) {
    node["odrl:hasPolicy"] = { "@id": policyUri };
  }

  return node;
}

function seriesMembersByUri(
  groups: readonly DatasetTranslationGroup[],
): ReadonlyMap<string, readonly CatalogEntry[]> {
  const map = new Map<string, CatalogEntry[]>();
  for (const g of groups) {
    if (!g.seriesUri) continue;
    const list = map.get(g.seriesUri) ?? [];
    list.push(g.canonical);
    map.set(g.seriesUri, list);
  }
  for (const [uri, list] of map) {
    list.sort((a, b) => (a.concept.timestamp ?? "").localeCompare(b.concept.timestamp ?? ""));
    map.set(uri, list);
  }
  return map;
}

function buildDcatSeriesNodes(
  groups: readonly DatasetTranslationGroup[],
  baseUrl: string,
  opts?: BuildCatalogDcatOptions,
): Record<string, unknown>[] {
  const membersMap = seriesMembersByUri(groups);
  const configured = opts?.series ?? [];
  const emittedUris = new Set<string>();
  const nodes: Record<string, unknown>[] = [];

  for (const s of configured) {
    const uri = resolveSeriesConfigUri(s, baseUrl);
    emittedUris.add(uri);
    const members = membersMap.get(uri) ?? [];
    const node: Record<string, unknown> = {
      "@type": "dcat:DatasetSeries",
      "@id": uri,
      "dct:title": s.title,
    };
    if (s.description) node["dct:description"] = s.description;
    if (s.contactPoint) node["dcat:contactPoint"] = vcardKind(s.contactPoint);
    else if (opts?.contactPoint) node["dcat:contactPoint"] = vcardKind(opts.contactPoint);
    if (members.length > 0) {
      node["dcat:first"] = { "@id": members[0]!.url };
      node["dcat:last"] = { "@id": members[members.length - 1]!.url };
    }
    nodes.push(node);
  }

  for (const [uri, members] of membersMap) {
    if (emittedUris.has(uri)) continue;
    nodes.push({
      "@type": "dcat:DatasetSeries",
      "@id": uri,
      "dcat:first": { "@id": members[0]!.url },
      "dcat:last": { "@id": members[members.length - 1]!.url },
    });
  }

  return nodes;
}

function buildDcatServiceNodes(
  groups: readonly DatasetTranslationGroup[],
  baseUrl: string,
  opts?: BuildCatalogDcatOptions,
): Record<string, unknown>[] {
  const services = opts?.dataServices ?? [];
  if (services.length === 0) return [];
  const datasetUrlsBySlug = new Map(
    groups.map((g) => [g.canonical.slug, g.canonical.url]),
  );

  return services.map((svc) => {
    const uri = resolveServiceConfigUri(svc, baseUrl);
    const node: Record<string, unknown> = {
      "@type": "dcat:DataService",
      "@id": uri,
      "dct:title": svc.title,
      "dcat:endpointURL": { "@id": svc.endpointURL },
    };
    if (svc.description) node["dct:description"] = svc.description;
    if (svc.endpointDescription) {
      node["dcat:endpointDescription"] = /^https?:\/\//i.test(svc.endpointDescription)
        ? { "@id": svc.endpointDescription }
        : svc.endpointDescription;
    }
    if (svc.license) {
      node["dct:license"] = { "@id": resolveLicenseUrl(svc.license) };
    }
    if (svc.servesDataset && svc.servesDataset.length > 0) {
      node["dcat:servesDataset"] = svc.servesDataset.map((ref) => ({
        "@id": datasetUrlsBySlug.get(ref) ?? (/^https?:\/\//i.test(ref) ? ref : catalogAbsUrl(baseUrl, ref)),
      }));
    }
    const svcLeg = jsonLdUriList(svc.applicableLegislation, resolveApplicableLegislationUri);
    if (svcLeg) node["dcatap:applicableLegislation"] = svcLeg;
    const svcCat = jsonLdUriList(svc.hvdCategory, resolveHvdCategoryUri);
    if (svcCat) node["dcatap:hvdCategory"] = svcCat;
    return node;
  });
}

function buildDcatCatalogRecords(
  groups: readonly DatasetTranslationGroup[],
  baseUrl: string,
): Record<string, unknown>[] {
  const catalogBase = catalogAbsUrl(baseUrl, "catalog-dcat.jsonld");
  return groups.map((g) => {
    const entry = g.canonical;
    const recordId = `${catalogBase}#record-${encodeURIComponent(entry.slug)}`;
    const node: Record<string, unknown> = {
      "@type": "dcat:CatalogRecord",
      "@id": recordId,
      "foaf:primaryTopic": { "@id": entry.url },
    };
    if (entry.concept.timestamp) {
      node["dct:issued"] = entry.concept.timestamp;
    }
    const modified =
      typeof entry.concept.frontmatter.updated === "string" &&
      entry.concept.frontmatter.updated.length > 0
        ? entry.concept.frontmatter.updated
        : entry.concept.timestamp;
    if (modified) node["dct:modified"] = modified;
    return node;
  });
}

/**
 * DCAT-AP 3.0 shaped JSON-LD for dataset pages only (`catalog-dcat.jsonld`).
 * Returns `null` when there are no `type: dataset` entries.
 */
export function buildCatalogDcatJsonLd(
  entries: readonly CatalogEntry[],
  siteTitle: string,
  baseUrl: string,
  opts?: BuildCatalogDcatOptions,
): string | null {
  const datasetEntries = entries.filter((e) => isDatasetCatalogEntry(e.concept));
  if (datasetEntries.length === 0) return null;

  const groups = groupDatasetEntries(datasetEntries, baseUrl, opts);
  const catalog: Record<string, unknown> = {
    "@context": DCAT_CONTEXT,
    "@type": "dcat:Catalog",
    "dct:title": siteTitle,
  };
  if (opts?.siteDescription) catalog["dct:description"] = opts.siteDescription;
  if (baseUrl.length > 0) catalog["dct:identifier"] = baseUrl;

  const pub = opts?.publisher;
  if (pub) {
    catalog["dct:publisher"] = foafAgent(pub.name, { url: pub.url });
  }
  if (opts?.contactPoint) {
    catalog["dcat:contactPoint"] = vcardKind(opts.contactPoint);
  }
  if (opts?.catalogPolicyUri) {
    catalog["odrl:hasPolicy"] = { "@id": opts.catalogPolicyUri };
  }

  const datasetNodes = groups.map((g) => buildDcatDatasetNode(g, baseUrl, opts));
  const seriesNodes = buildDcatSeriesNodes(groups, baseUrl, opts);
  catalog["dcat:dataset"] = [...datasetNodes, ...seriesNodes];

  const serviceNodes = buildDcatServiceNodes(groups, baseUrl, opts);
  if (serviceNodes.length > 0) {
    catalog["dcat:service"] = serviceNodes;
  }

  if (opts?.catalogRecords) {
    catalog["dcat:record"] = buildDcatCatalogRecords(groups, baseUrl);
  }

  return JSON.stringify(catalog, null, 2) + "\n";
}

function ttlString(s: string): string {
  const escaped = s
    .replace(/\\/g, "\\\\")
    .replace(/"/g, '\\"')
    .replace(/\r/g, "\\r")
    .replace(/\n/g, "\\n")
    .replace(/\t/g, "\\t");
  return `"${escaped}"`;
}

function ttlLangString(s: string, lang: string): string {
  const cleanLang = lang.replace(/[^a-zA-Z0-9-]/g, "");
  return cleanLang ? `${ttlString(s)}@${cleanLang}` : ttlString(s);
}

function ttlIri(u: string): string {
  const sanitized = u.replace(/[\s<>"{}|^`\\]/g, (ch) => encodeURIComponent(ch));
  return `<${sanitized}>`;
}

function ttlLiteralDate(s: string): string {
  const trimmed = s.trim();
  if (/^\d{4}-\d{2}-\d{2}T/.test(trimmed)) {
    return `${ttlString(trimmed)}^^xsd:dateTime`;
  }
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
    return `${ttlString(trimmed)}^^xsd:date`;
  }
  return ttlString(trimmed);
}

function ttlFoafAgentBlock(
  name: string,
  opts?: { readonly url?: string; readonly email?: string },
): string {
  const parts = [`a foaf:Agent`, `foaf:name ${ttlString(name)}`];
  if (opts?.url) parts.push(`foaf:homepage ${ttlString(opts.url)}`);
  if (opts?.email) parts.push(`foaf:mbox ${ttlString(`mailto:${opts.email}`)}`);
  return `[ ${parts.join(" ; ")} ]`;
}

function ttlVcardKindBlock(contact: ContactPointRef): string {
  const parts = [`a vcard:Kind`];
  if (contact.name) parts.push(`vcard:fn ${ttlString(contact.name)}`);
  if (contact.email) {
    const mail = /^mailto:/i.test(contact.email)
      ? contact.email
      : `mailto:${contact.email}`;
    parts.push(`vcard:hasEmail ${ttlIri(mail)}`);
  }
  if (contact.url) parts.push(`vcard:hasURL ${ttlIri(contact.url)}`);
  return `[ ${parts.join(" ; ")} ]`;
}

function ttlDistributionBlock(
  dist: ReturnType<typeof parseDistributions>[number],
  pageUrl: string,
  baseUrl: string,
  opts?: BuildCatalogDcatOptions,
): string {
  const accessUrl = resolveDistributionUrl(dist.accessURL, baseUrl, pageUrl);
  const downloadUrl =
    dist.downloadURL !== undefined
      ? resolveDistributionUrl(dist.downloadURL, baseUrl, pageUrl)
      : accessUrl;
  const parts = [
    `a dcat:Distribution`,
    `dct:title ${ttlString(dist.title)}`,
    `dcat:accessURL ${ttlIri(accessUrl)}`,
    `dcat:downloadURL ${ttlIri(downloadUrl)}`,
    `dct:format ${ttlString(dist.format)}`,
    `dcat:mediaType ${ttlString(resolveMediaType(dist.format))}`,
  ];
  if (dist.description) parts.push(`dct:description ${ttlString(dist.description)}`);
  if (dist.byteSize !== undefined) parts.push(`dcat:byteSize ${dist.byteSize}`);
  if (dist.checksum) {
    const parsed = parseChecksum(dist.checksum);
    if (parsed) {
      parts.push(
        `spdx:checksum [ a spdx:Checksum ; spdx:algorithm ${parsed.algorithmTerm} ; spdx:checksumValue ${ttlString(parsed.value)} ]`,
      );
    } else {
      parts.push(
        `spdx:checksum [ a spdx:Checksum ; spdx:checksumValue ${ttlString(dist.checksum)} ]`,
      );
    }
  }
  if (dist.conformsTo) {
    parts.push(
      `dct:conformsTo ${/^https?:\/\//i.test(dist.conformsTo) ? ttlIri(dist.conformsTo) : ttlString(dist.conformsTo)}`,
    );
  }
  if (dist.license) {
    parts.push(`dct:license ${ttlIri(resolveLicenseUrl(dist.license))}`);
  }
  if (dist.rights) {
    parts.push(`dct:rights ${ttlString(dist.rights)}`);
  }
  if (dist.accessService) {
    parts.push(
      `dcat:accessService ${ttlIri(resolveAccessServiceUri(dist.accessService, baseUrl, opts?.dataServices))}`,
    );
  }
  const distLeg = resolvedUriArray(
    dist.applicableLegislation,
    resolveApplicableLegislationUri,
  );
  if (distLeg.length > 0) {
    parts.push(`dcatap:applicableLegislation ${distLeg.map(ttlIri).join(", ")}`);
  }
  return `[ ${parts.join(" ; ")} ]`;
}

function ttlDatasetResource(
  group: DatasetTranslationGroup,
  baseUrl: string,
  opts?: BuildCatalogDcatOptions,
): string {
  const entry = group.canonical;
  const concept = entry.concept;
  const titleObj =
    group.siblings.length >= 2
      ? group.siblings.map((s) => ttlLangString(s.title, s.lang)).join(", ")
      : ttlString(concept.title);

  const predicates: string[] = [
    `a dcat:Dataset`,
    `dct:title ${titleObj}`,
    `dcat:landingPage ${ttlIri(entry.url)}`,
  ];

  const siblingDescs = group.siblings.filter(
    (s): s is { lang: string; title: string; description: string } =>
      typeof s.description === "string" && s.description.length > 0,
  );
  if (siblingDescs.length >= 2) {
    predicates.push(
      `dct:description ${siblingDescs.map((s) => ttlLangString(s.description, s.lang)).join(", ")}`,
    );
  } else if (concept.description) {
    predicates.push(`dct:description ${ttlString(concept.description)}`);
  }

  const identifier = concept.frontmatter.identifier;
  if (typeof identifier === "string" && identifier.length > 0) {
    predicates.push(`dct:identifier ${ttlString(identifier)}`);
  }
  if (concept.resource) {
    predicates.push(`dct:source ${ttlString(concept.resource)}`);
  }
  if (group.siblings.length >= 2) {
    predicates.push(`dct:language ${group.siblings.map((s) => ttlString(s.lang)).join(", ")}`);
  } else {
    const language = concept.frontmatter.language;
    if (typeof language === "string" && language.length > 0) {
      predicates.push(`dct:language ${ttlString(language)}`);
    }
  }
  const theme = concept.frontmatter.theme;
  if (typeof theme === "string" && theme.length > 0) {
    const themeUri = resolveEuDataThemeUri(theme);
    predicates.push(`dcat:theme ${themeUri ? ttlIri(themeUri) : ttlString(theme)}`);
  }

  const licenseRaw =
    (typeof concept.frontmatter.license === "string" && concept.frontmatter.license.length > 0
      ? concept.frontmatter.license
      : undefined) ?? opts?.defaultLicense;
  if (licenseRaw) {
    predicates.push(`dct:license ${ttlIri(resolveLicenseUrl(licenseRaw))}`);
  }

  const rights = concept.frontmatter.rights;
  if (typeof rights === "string" && rights.trim().length > 0) {
    predicates.push(`dct:rights ${ttlString(rights.trim())}`);
  }

  const accrualPeriodicity = concept.frontmatter.accrualPeriodicity;
  if (typeof accrualPeriodicity === "string" && accrualPeriodicity.trim().length > 0) {
    const resolved = resolveAccrualPeriodicity(accrualPeriodicity);
    predicates.push(
      `dct:accrualPeriodicity ${/^https?:\/\//i.test(resolved) ? ttlIri(resolved) : ttlString(resolved)}`,
    );
  }

  const temporal = concept.frontmatter.temporal;
  if (temporal !== null && typeof temporal === "object" && !Array.isArray(temporal)) {
    const start = (temporal as { start?: unknown }).start;
    const end = (temporal as { end?: unknown }).end;
    if (typeof start === "string" && start.length > 0) {
      const span = end && typeof end === "string" && end.length > 0 ? `${start}/${end}` : start;
      predicates.push(`dct:temporal ${ttlString(span)}`);
    }
  }

  const spatial = concept.frontmatter.spatial;
  if (typeof spatial === "string" && spatial.length > 0) {
    predicates.push(`dct:spatial ${ttlString(spatial)}`);
  }

  if (concept.timestamp) {
    predicates.push(`dct:issued ${ttlLiteralDate(concept.timestamp)}`);
  }
  const updated =
    typeof concept.frontmatter.updated === "string" && concept.frontmatter.updated.length > 0
      ? concept.frontmatter.updated
      : concept.timestamp;
  if (updated) {
    predicates.push(`dct:modified ${ttlLiteralDate(updated)}`);
  }

  const publisher = parsePublisher(concept.frontmatter.publisher);
  if (publisher) {
    predicates.push(
      `dct:publisher ${ttlFoafAgentBlock(publisher.name, { url: publisher.url, email: publisher.email })}`,
    );
  }

  const contact = resolveDatasetContactPoint(concept, publisher, opts?.contactPoint);
  if (contact) {
    predicates.push(`dcat:contactPoint ${ttlVcardKindBlock(contact)}`);
  }

  const distributions = resolveDistributionsForEntry(concept, opts);
  for (const dist of distributions) {
    predicates.push(`dcat:distribution ${ttlDistributionBlock(dist, entry.url, baseUrl, opts)}`);
  }

  const keywords = concept.tags ?? [];
  if (keywords.length > 0) {
    predicates.push(`dcat:keyword ${keywords.map((k) => ttlString(k)).join(", ")}`);
  }

  if (group.seriesUri) {
    predicates.push(`dcat:inSeries ${ttlIri(group.seriesUri)}`);
  }

  const hvdLeg = resolvedUriArray(
    concept.frontmatter.applicableLegislation,
    resolveApplicableLegislationUri,
  );
  if (hvdLeg.length > 0) {
    predicates.push(`dcatap:applicableLegislation ${hvdLeg.map(ttlIri).join(", ")}`);
  }
  const hvdCat = resolvedUriArray(concept.frontmatter.hvdCategory, resolveHvdCategoryUri);
  if (hvdCat.length > 0) {
    predicates.push(`dcatap:hvdCategory ${hvdCat.map(ttlIri).join(", ")}`);
  }

  const policyUri = opts?.datasetPolicyUri?.(entry);
  if (policyUri) {
    predicates.push(`odrl:hasPolicy ${ttlIri(policyUri)}`);
  }

  return `${ttlIri(entry.url)}\n  ${predicates.join(" ;\n  ")} .`;
}

function ttlSeriesResources(
  groups: readonly DatasetTranslationGroup[],
  baseUrl: string,
  opts?: BuildCatalogDcatOptions,
): { uris: string[]; blocks: string[] } {
  const membersMap = seriesMembersByUri(groups);
  const configured = opts?.series ?? [];
  const emitted = new Set<string>();
  const uris: string[] = [];
  const blocks: string[] = [];

  for (const s of configured) {
    const uri = resolveSeriesConfigUri(s, baseUrl);
    emitted.add(uri);
    uris.push(uri);
    const members = membersMap.get(uri) ?? [];
    const preds = [`a dcat:DatasetSeries`, `dct:title ${ttlString(s.title)}`];
    if (s.description) preds.push(`dct:description ${ttlString(s.description)}`);
    if (s.contactPoint) preds.push(`dcat:contactPoint ${ttlVcardKindBlock(s.contactPoint)}`);
    else if (opts?.contactPoint) preds.push(`dcat:contactPoint ${ttlVcardKindBlock(opts.contactPoint)}`);
    if (members.length > 0) {
      preds.push(`dcat:first ${ttlIri(members[0]!.url)}`);
      preds.push(`dcat:last ${ttlIri(members[members.length - 1]!.url)}`);
    }
    blocks.push(`${ttlIri(uri)}\n  ${preds.join(" ;\n  ")} .`);
  }

  for (const [uri, members] of membersMap) {
    if (emitted.has(uri)) continue;
    uris.push(uri);
    blocks.push(
      `${ttlIri(uri)}\n  a dcat:DatasetSeries ;\n  dcat:first ${ttlIri(members[0]!.url)} ;\n  dcat:last ${ttlIri(members[members.length - 1]!.url)} .`,
    );
  }

  return { uris, blocks };
}

function ttlServiceResources(
  groups: readonly DatasetTranslationGroup[],
  baseUrl: string,
  opts?: BuildCatalogDcatOptions,
): { uris: string[]; blocks: string[] } {
  const services = opts?.dataServices ?? [];
  const datasetUrlsBySlug = new Map(
    groups.map((g) => [g.canonical.slug, g.canonical.url]),
  );
  const uris: string[] = [];
  const blocks: string[] = [];

  for (const svc of services) {
    const uri = resolveServiceConfigUri(svc, baseUrl);
    uris.push(uri);
    const preds = [
      `a dcat:DataService`,
      `dct:title ${ttlString(svc.title)}`,
      `dcat:endpointURL ${ttlIri(svc.endpointURL)}`,
    ];
    if (svc.description) preds.push(`dct:description ${ttlString(svc.description)}`);
    if (svc.endpointDescription) {
      preds.push(
        `dcat:endpointDescription ${/^https?:\/\//i.test(svc.endpointDescription) ? ttlIri(svc.endpointDescription) : ttlString(svc.endpointDescription)}`,
      );
    }
    if (svc.license) preds.push(`dct:license ${ttlIri(resolveLicenseUrl(svc.license))}`);
    if (svc.servesDataset && svc.servesDataset.length > 0) {
      const refs = svc.servesDataset.map((ref) =>
        ttlIri(datasetUrlsBySlug.get(ref) ?? (/^https?:\/\//i.test(ref) ? ref : catalogAbsUrl(baseUrl, ref))),
      );
      preds.push(`dcat:servesDataset ${refs.join(", ")}`);
    }
    const svcLeg = resolvedUriArray(svc.applicableLegislation, resolveApplicableLegislationUri);
    if (svcLeg.length > 0) {
      preds.push(`dcatap:applicableLegislation ${svcLeg.map(ttlIri).join(", ")}`);
    }
    const svcCat = resolvedUriArray(svc.hvdCategory, resolveHvdCategoryUri);
    if (svcCat.length > 0) {
      preds.push(`dcatap:hvdCategory ${svcCat.map(ttlIri).join(", ")}`);
    }
    blocks.push(`${ttlIri(uri)}\n  ${preds.join(" ;\n  ")} .`);
  }
  return { uris, blocks };
}

function ttlCatalogRecordResources(
  groups: readonly DatasetTranslationGroup[],
  baseUrl: string,
): { uris: string[]; blocks: string[] } {
  const catalogBase = catalogAbsUrl(baseUrl, "catalog-dcat.jsonld");
  const uris: string[] = [];
  const blocks: string[] = [];
  for (const g of groups) {
    const entry = g.canonical;
    const recordId = `${catalogBase}#record-${encodeURIComponent(entry.slug)}`;
    uris.push(recordId);
    const preds = [
      `a dcat:CatalogRecord`,
      `foaf:primaryTopic ${ttlIri(entry.url)}`,
    ];
    if (entry.concept.timestamp) preds.push(`dct:issued ${ttlLiteralDate(entry.concept.timestamp)}`);
    const modified =
      typeof entry.concept.frontmatter.updated === "string" &&
      entry.concept.frontmatter.updated.length > 0
        ? entry.concept.frontmatter.updated
        : entry.concept.timestamp;
    if (modified) preds.push(`dct:modified ${ttlLiteralDate(modified)}`);
    blocks.push(`${ttlIri(recordId)}\n  ${preds.join(" ;\n  ")} .`);
  }
  return { uris, blocks };
}

/**
 * DCAT-AP 3.0 W3C Turtle 1.1 serialization for dataset pages only (`catalog-dcat.ttl`).
 * Returns `null` when there are no `type: dataset` entries.
 */
export function buildCatalogDcatTurtle(
  entries: readonly CatalogEntry[],
  siteTitle: string,
  baseUrl: string,
  opts?: BuildCatalogDcatOptions,
): string | null {
  const datasetEntries = entries.filter((e) => isDatasetCatalogEntry(e.concept));
  if (datasetEntries.length === 0) return null;

  const groups = groupDatasetEntries(datasetEntries, baseUrl, opts);
  const prefixes = [
    "@prefix dcat: <http://www.w3.org/ns/dcat#> .",
    "@prefix dcatap: <http://data.europa.eu/r5r/> .",
    "@prefix dct: <http://purl.org/dc/terms/> .",
    "@prefix foaf: <http://xmlns.com/foaf/0.1/> .",
    "@prefix spdx: <http://spdx.org/rdf/terms#> .",
    "@prefix vcard: <http://www.w3.org/2006/vcard/ns#> .",
    "@prefix odrl: <http://www.w3.org/ns/odrl/2/> .",
    "@prefix xsd: <http://www.w3.org/2001/XMLSchema#> .",
  ].join("\n");

  const seriesTtl = ttlSeriesResources(groups, baseUrl, opts);
  const serviceTtl = ttlServiceResources(groups, baseUrl, opts);
  const recordTtl = opts?.catalogRecords
    ? ttlCatalogRecordResources(groups, baseUrl)
    : { uris: [], blocks: [] };

  const catalogSubject = baseUrl.length > 0 ? ttlIri(baseUrl) : "[]";
  const catalogPredicates: string[] = [
    "a dcat:Catalog",
    `dct:title ${ttlString(siteTitle)}`,
  ];
  if (opts?.siteDescription) catalogPredicates.push(`dct:description ${ttlString(opts.siteDescription)}`);
  if (baseUrl.length > 0) catalogPredicates.push(`dct:identifier ${ttlString(baseUrl)}`);
  if (opts?.publisher) {
    catalogPredicates.push(
      `dct:publisher ${ttlFoafAgentBlock(opts.publisher.name, { url: opts.publisher.url })}`,
    );
  }
  if (opts?.contactPoint) {
    catalogPredicates.push(`dcat:contactPoint ${ttlVcardKindBlock(opts.contactPoint)}`);
  }
  if (opts?.catalogPolicyUri) {
    catalogPredicates.push(`odrl:hasPolicy ${ttlIri(opts.catalogPolicyUri)}`);
  }
  const allDatasetUris = [...groups.map((g) => g.canonical.url), ...seriesTtl.uris];
  catalogPredicates.push(
    `dcat:dataset ${allDatasetUris.map((u) => ttlIri(u)).join(", ")}`,
  );
  if (serviceTtl.uris.length > 0) {
    catalogPredicates.push(`dcat:service ${serviceTtl.uris.map((u) => ttlIri(u)).join(", ")}`);
  }
  if (recordTtl.uris.length > 0) {
    catalogPredicates.push(`dcat:record ${recordTtl.uris.map((u) => ttlIri(u)).join(", ")}`);
  }

  const catalogBlock = `${catalogSubject}\n  ${catalogPredicates.join(" ;\n  ")} .`;
  const allBlocks = [
    catalogBlock,
    ...groups.map((g) => ttlDatasetResource(g, baseUrl, opts)),
    ...seriesTtl.blocks,
    ...serviceTtl.blocks,
    ...recordTtl.blocks,
  ];

  return `${prefixes}\n\n${allBlocks.join("\n\n")}\n`;
}

export function hasDcatCatalogDatasets(entries: readonly CatalogEntry[]): boolean {
  return entries.some((e) => isDatasetCatalogEntry(e.concept));
}
