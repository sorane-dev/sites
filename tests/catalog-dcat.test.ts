import { describe, expect, test } from "./_expect.ts";
import {
  buildCatalogDcatJsonLd,
  buildCatalogDcatTurtle,
} from "../packages/core/src/opendata/catalog-dcat.ts";
import { parseChecksum, validateHvdWarnings } from "../packages/core/src/opendata/open-data.ts";
import { validateDatasetWarnings } from "../packages/core/src/render/dataset-page.ts";
import { normalizeConcept } from "../packages/okf/src/index.ts";

function datasetConcept() {
  return normalizeConcept(
    {
      type: "dataset",
      title: "Transit CSV",
      description: "Bus stops",
      resource: "https://ex.dev/data/transit",
      license: "CC-BY-4.0",
      rights: "Public sector open data",
      accrualPeriodicity: "MONTHLY",
      profile: "sorane-okf/0.3",
      identifier: "https://ex.dev/id/transit",
      language: "ja",
      theme: "TRAN",
      timestamp: "2026-01-01T00:00:00Z",
      publisher: { name: "Example Org", url: "https://ex.dev", email: "data@ex.dev" },
      distributions: [
        {
          title: "CSV",
          format: "csv",
          accessURL: "/static/transit.csv",
          description: "UTF-8 CSV",
          byteSize: 1024,
          checksum: "sha256:0123456789abcdef0123456789abcdef",
          conformsTo: "https://ex.dev/schemas/transit.json",
          license: "CC0-1.0",
          rights: "No restrictions",
        },
      ],
      tags: ["open-data", "gtfs"],
    },
    "body",
    "transit",
  );
}

describe("parseChecksum", () => {
  test("parses sha256/sha512/sha1/md5 into SPDX algorithm terms", () => {
    expect(parseChecksum("sha256:ABCDEF")).toEqual({
      algorithmUri: "http://spdx.org/rdf/terms#checksumAlgorithm_sha256",
      algorithmTerm: "spdx:checksumAlgorithm_sha256",
      value: "abcdef",
    });
    expect(parseChecksum("not-a-hash")).toBe(undefined);
  });
});

describe("buildCatalogDcatJsonLd", () => {
  test("dcat:Catalog と DCAT-AP 3.0 dcat:dataset を出力", () => {
    const json = buildCatalogDcatJsonLd(
      [{ slug: "transit", url: "https://ex.dev/transit.html", concept: datasetConcept() }],
      "Open Data Site",
      "https://ex.dev",
      {
        siteDescription: "Demo catalogue",
        publisher: { name: "Gov", url: "https://ex.dev", type: "GovernmentOrganization" },
        contactPoint: {
          name: "Data Desk",
          email: "desk@ex.dev",
          url: "https://ex.dev/contact.html",
        },
        catalogPolicyUri: "https://ex.dev/policy.odrl.jsonld#site-policy",
        datasetPolicyUri: () => "https://ex.dev/policy.odrl.jsonld#page-transit",
      },
    );
    expect(json).not.toBe(null);
    const parsed = JSON.parse(json!) as Record<string, unknown>;
    expect(parsed["@type"]).toBe("dcat:Catalog");
    expect(parsed["dct:title"]).toBe("Open Data Site");
    expect((parsed["odrl:hasPolicy"] as { "@id": string })["@id"]).toBe(
      "https://ex.dev/policy.odrl.jsonld#site-policy",
    );
    expect((parsed["dcat:contactPoint"] as { "@type": string })["@type"]).toBe("vcard:Kind");

    const datasets = parsed["dcat:dataset"] as Record<string, unknown>[];
    expect(datasets.length).toBe(1);
    const ds = datasets[0]!;
    expect(ds["@type"]).toBe("dcat:Dataset");
    expect(ds["dct:title"]).toBe("Transit CSV");
    expect((ds["dcat:landingPage"] as { "@id": string })["@id"]).toBe(
      "https://ex.dev/transit.html",
    );
    expect((ds["dcat:theme"] as { "@id": string })["@id"]).toBe(
      "http://publications.europa.eu/resource/authority/data-theme/TRAN",
    );
    expect((ds["dct:accrualPeriodicity"] as { "@id": string })["@id"]).toBe(
      "http://publications.europa.eu/resource/authority/frequency/MONTHLY",
    );
    expect(ds["dct:rights"]).toBe("Public sector open data");
    expect(ds["dcat:keyword"]).toEqual(["open-data", "gtfs"]);
    expect(ds["dct:subject"]).toBe(undefined);
    expect((ds["dcat:contactPoint"] as Record<string, unknown>)["vcard:hasEmail"]).toEqual({
      "@id": "mailto:data@ex.dev",
    });
    expect((ds["odrl:hasPolicy"] as { "@id": string })["@id"]).toBe(
      "https://ex.dev/policy.odrl.jsonld#page-transit",
    );

    const dist = (ds["dcat:distribution"] as Record<string, unknown>[])[0]!;
    expect(dist["dct:description"]).toBe("UTF-8 CSV");
    expect(dist["dct:conformsTo"]).toEqual({ "@id": "https://ex.dev/schemas/transit.json" });
    expect(dist["spdx:checksum"]).toEqual({
      "@type": "spdx:Checksum",
      "spdx:algorithm": { "@id": "spdx:checksumAlgorithm_sha256" },
      "spdx:checksumValue": "0123456789abcdef0123456789abcdef",
    });
    expect(dist["dct:license"]).toEqual({
      "@id": "https://creativecommons.org/publicdomain/zero/1.0/",
    });
    expect(dist["dct:rights"]).toBe("No restrictions");
  });

  test("dataset が無いとき null", () => {
    const article = normalizeConcept(
      { type: "article", title: "Post", profile: "sorane-okf/0.3" },
      "body",
      "post",
    );
    const json = buildCatalogDcatJsonLd(
      [{ slug: "post", url: "https://ex.dev/post.html", concept: article }],
      "Site",
      "https://ex.dev",
    );
    expect(json).toBe(null);
  });

  test("default_license を dataset に適用", () => {
    const concept = normalizeConcept(
      {
        type: "dataset",
        title: "No License Field",
        description: "x",
        resource: "https://ex.dev/d",
        profile: "sorane-okf/0.3",
        publisher: { name: "Org" },
        distributions: [{ title: "CSV", format: "csv", accessURL: "a.csv" }],
      },
      "body",
      "d",
    );
    const json = buildCatalogDcatJsonLd(
      [{ slug: "d", url: "https://ex.dev/d.html", concept }],
      "Site",
      "https://ex.dev",
      { defaultLicense: "CC0-1.0" },
    );
    expect(json).toContain("publicdomain/zero/1.0");
  });
});

describe("buildCatalogDcatTurtle", () => {
  test("W3C Turtle 1.1 で DCAT-AP 3.0 グラフを出力", () => {
    const ttl = buildCatalogDcatTurtle(
      [{ slug: "transit", url: "https://ex.dev/transit.html", concept: datasetConcept() }],
      'Open "Data" Site\nLine2',
      "https://ex.dev",
      {
        siteDescription: "Demo catalogue",
        publisher: { name: "Gov", url: "https://ex.dev" },
        contactPoint: { name: "Data Desk", email: "desk@ex.dev" },
        catalogPolicyUri: "https://ex.dev/policy.odrl.jsonld#site-policy",
      },
    );
    expect(ttl).not.toBe(null);
    expect(ttl!).toContain("@prefix dcat: <http://www.w3.org/ns/dcat#> .");
    expect(ttl!).toContain("@prefix spdx: <http://spdx.org/rdf/terms#> .");
    expect(ttl!).toContain("@prefix odrl: <http://www.w3.org/ns/odrl/2/> .");
    expect(ttl!).toContain('dct:title "Open \\"Data\\" Site\\nLine2"');
    expect(ttl!).toContain("<https://ex.dev/transit.html>");
    expect(ttl!).toContain("a dcat:Dataset");
    expect(ttl!).toContain("dcat:landingPage <https://ex.dev/transit.html>");
    expect(ttl!).toContain("spdx:algorithm spdx:checksumAlgorithm_sha256");
    expect(ttl!).toContain('spdx:checksumValue "0123456789abcdef0123456789abcdef"');
    expect(ttl!).toContain('"2026-01-01T00:00:00Z"^^xsd:dateTime');
    expect(ttl!).toContain("odrl:hasPolicy <https://ex.dev/policy.odrl.jsonld#site-policy>");
  });

  test("dataset が無いとき null", () => {
    const article = normalizeConcept(
      { type: "article", title: "Post", profile: "sorane-okf/0.3" },
      "body",
      "post",
    );
    expect(
      buildCatalogDcatTurtle(
        [{ slug: "post", url: "https://ex.dev/post.html", concept: article }],
        "Site",
        "https://ex.dev",
      ),
    ).toBe(null);
  });
});

describe("DCAT 3 extensions (Series, DataService, CatalogRecord, i18n)", () => {
  test("emits dcat:DatasetSeries, dcat:DataService, dcat:CatalogRecord, and multilingual literals", () => {
    const ds2025Ja = normalizeConcept(
      {
        type: "dataset",
        title: "乗降客数 2025",
        description: "2025年の集計",
        resource: "https://ex.dev/data/2025",
        license: "CC-BY-4.0",
        profile: "sorane-okf/0.3",
        language: "ja",
        inSeries: "ridership",
        timestamp: "2025-01-01T00:00:00Z",
        publisher: { name: "Transit" },
        distributions: [
          {
            title: "API",
            format: "json",
            accessURL: "https://api.ex.dev/2025",
            accessService: "transit-api",
          },
        ],
      },
      "body",
      "ridership-2025",
    );
    const ds2025En = normalizeConcept(
      {
        type: "dataset",
        title: "Ridership 2025",
        description: "2025 statistics",
        resource: "https://ex.dev/data/2025",
        license: "CC-BY-4.0",
        profile: "sorane-okf/0.3",
        language: "en",
        inSeries: "ridership",
        timestamp: "2025-01-01T00:00:00Z",
        publisher: { name: "Transit" },
        distributions: [{ title: "CSV", format: "csv", accessURL: "/static/2025.csv" }],
      },
      "body",
      "en/ridership-2025",
    );
    const ds2026 = normalizeConcept(
      {
        type: "dataset",
        title: "乗降客数 2026",
        description: "2026年の集計",
        resource: "https://ex.dev/data/2026",
        license: "CC-BY-4.0",
        profile: "sorane-okf/0.3",
        language: "ja",
        inSeries: "ridership",
        timestamp: "2026-01-01T00:00:00Z",
        publisher: { name: "Transit" },
        distributions: [{ title: "CSV", format: "csv", accessURL: "/static/2026.csv" }],
      },
      "body",
      "ridership-2026",
    );

    const translationMap = new Map([
      [
        "ridership-2025",
        new Map([
          [
            "default",
            {
              localeId: "default",
              outRel: "ridership-2025.html",
              lang: "ja",
              parsed: { concept: ds2025Ja } as never,
            },
          ],
          [
            "en",
            {
              localeId: "en",
              outRel: "en/ridership-2025.html",
              lang: "en",
              parsed: { concept: ds2025En } as never,
            },
          ],
        ]),
      ],
    ]);

    const entries = [
      {
        slug: "ridership-2025",
        url: "https://ex.dev/ridership-2025.html",
        concept: ds2025Ja,
        localeId: "default",
        groupKey: "ridership-2025",
        lang: "ja",
      },
      {
        slug: "en/ridership-2025",
        url: "https://ex.dev/en/ridership-2025.html",
        concept: ds2025En,
        localeId: "en",
        groupKey: "ridership-2025",
        lang: "en",
      },
      {
        slug: "ridership-2026",
        url: "https://ex.dev/ridership-2026.html",
        concept: ds2026,
        localeId: "default",
        groupKey: "ridership-2026",
        lang: "ja",
      },
    ];

    const opts = {
      catalogRecords: true,
      translationMap,
      series: [
        {
          id: "ridership",
          title: "Ridership Annual Series",
          description: "Yearly bus ridership",
        },
      ],
      dataServices: [
        {
          id: "transit-api",
          title: "Transit REST API",
          endpointURL: "https://api.ex.dev/",
          license: "CC-BY-4.0",
          servesDataset: ["ridership-2025"],
        },
      ],
    };

    const parsed = JSON.parse(
      buildCatalogDcatJsonLd(entries, "Transit Portal", "https://ex.dev", opts)!,
    ) as Record<string, unknown>;

    const datasets = parsed["dcat:dataset"] as Record<string, unknown>[];
    expect(datasets.length).toBe(3); // 2 canonical datasets + 1 DatasetSeries
    const firstDs = datasets[0]!;
    expect(firstDs["dct:title"]).toEqual([
      { "@value": "乗降客数 2025", "@language": "ja" },
      { "@value": "Ridership 2025", "@language": "en" },
    ]);
    expect(firstDs["dct:language"]).toEqual(["ja", "en"]);
    expect(firstDs["dcat:inSeries"]).toEqual({
      "@id": "https://ex.dev/catalog-dcat.jsonld#series-ridership",
    });
    const dist0 = (firstDs["dcat:distribution"] as Record<string, unknown>[])[0]!;
    expect(dist0["dcat:accessService"]).toEqual({
      "@id": "https://ex.dev/catalog-dcat.jsonld#service-transit-api",
    });

    const seriesNode = datasets.find((d) => d["@type"] === "dcat:DatasetSeries")!;
    expect(seriesNode["dct:title"]).toBe("Ridership Annual Series");
    expect(seriesNode["dcat:first"]).toEqual({ "@id": "https://ex.dev/ridership-2025.html" });
    expect(seriesNode["dcat:last"]).toEqual({ "@id": "https://ex.dev/ridership-2026.html" });

    const services = parsed["dcat:service"] as Record<string, unknown>[];
    expect(services.length).toBe(1);
    expect(services[0]!["@type"]).toBe("dcat:DataService");
    expect(services[0]!["dcat:endpointURL"]).toEqual({ "@id": "https://api.ex.dev/" });

    const records = parsed["dcat:record"] as Record<string, unknown>[];
    expect(records.length).toBe(2);
    expect(records[0]!["@type"]).toBe("dcat:CatalogRecord");
    expect(records[0]!["foaf:primaryTopic"]).toEqual({
      "@id": "https://ex.dev/ridership-2025.html",
    });

    const ttl = buildCatalogDcatTurtle(entries, "Transit Portal", "https://ex.dev", opts)!;
    expect(ttl).toContain('"乗降客数 2025"@ja, "Ridership 2025"@en');
    expect(ttl).toContain("a dcat:DatasetSeries");
    expect(ttl).toContain("a dcat:DataService");
    expect(ttl).toContain("a dcat:CatalogRecord");
    expect(ttl).toContain(
      "dcat:accessService <https://ex.dev/catalog-dcat.jsonld#service-transit-api>",
    );
  });

  test("emits DCAT-AP 3.0.1 HVD legislation/category and validates HVD & series/service refs (5B/5D)", () => {
    const hvdDataset = normalizeConcept(
      {
        type: "dataset",
        title: "Mobility Stops HVD",
        description: "High-value transit dataset",
        resource: "https://ex.dev/data/hvd-stops",
        license: "CC-BY-4.0",
        profile: "sorane-okf/0.3",
        applicableLegislation: "EU-HVD",
        hvdCategory: ["mobility", "geospatial"],
        publisher: { name: "Transit" },
        distributions: [
          {
            title: "Stops API",
            format: "json",
            accessURL: "https://api.ex.dev/stops",
            applicableLegislation: ["EU-HVD"],
          },
        ],
      },
      "body",
      "hvd-stops",
    );

    const opts = {
      dataServices: [
        {
          id: "stops-api",
          title: "Stops API",
          endpointURL: "https://api.ex.dev/stops",
          applicableLegislation: "EU-HVD",
          hvdCategory: "mobility",
        },
      ],
    };

    const parsed = JSON.parse(
      buildCatalogDcatJsonLd(
        [{ slug: "hvd-stops", url: "https://ex.dev/hvd-stops.html", concept: hvdDataset }],
        "HVD Portal",
        "https://ex.dev",
        opts,
      )!,
    ) as Record<string, unknown>;

    const ds = (parsed["dcat:dataset"] as Record<string, unknown>[])[0]!;
    expect(ds["dcatap:applicableLegislation"]).toEqual({
      "@id": "http://data.europa.eu/eli/reg_impl/2023/138/oj",
    });
    expect(ds["dcatap:hvdCategory"]).toEqual([
      { "@id": "http://data.europa.eu/bna/c_b79e35eb" },
      { "@id": "http://data.europa.eu/bna/c_ac64a52d" },
    ]);
    const svc = (parsed["dcat:service"] as Record<string, unknown>[])[0]!;
    expect(svc["dcatap:hvdCategory"]).toEqual({
      "@id": "http://data.europa.eu/bna/c_b79e35eb",
    });

    const ttl = buildCatalogDcatTurtle(
      [{ slug: "hvd-stops", url: "https://ex.dev/hvd-stops.html", concept: hvdDataset }],
      "HVD Portal",
      "https://ex.dev",
      opts,
    )!;
    expect(ttl).toContain("@prefix dcatap: <http://data.europa.eu/r5r/> .");
    expect(ttl).toContain(
      "dcatap:applicableLegislation <http://data.europa.eu/eli/reg_impl/2023/138/oj>",
    );
    expect(ttl).toContain(
      "dcatap:hvdCategory <http://data.europa.eu/bna/c_b79e35eb>, <http://data.europa.eu/bna/c_ac64a52d>",
    );

    expect(validateHvdWarnings({ applicableLegislation: "EU-HVD" })).toEqual([
      "dataset: applicableLegislation references EU-HVD without hvdCategory",
    ]);

    const refWarnings = validateDatasetWarnings(
      {
        license: "CC-BY-4.0",
        publisher: { name: "Transit" },
        inSeries: "missing-series",
        distributions: [
          {
            title: "API",
            format: "json",
            accessURL: "https://api.ex.dev/x",
            accessService: "missing-service",
          },
        ],
      },
      { openData: { series: [], data_services: [] } },
    );
    expect(refWarnings.some((w) => w.includes('inSeries "missing-series"'))).toBe(true);
    expect(refWarnings.some((w) => w.includes('accessService "missing-service"'))).toBe(true);
  });
});
