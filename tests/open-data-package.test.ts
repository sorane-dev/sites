import { describe, expect, test } from "./_expect.ts";
import { createHash } from "node:crypto";
import { existsSync, mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  buildCsvwFiles,
  buildFrictionlessDataPackage,
  enrichDistributionsFromStaticDir,
  mergeConfig,
  parseCsvHeaderColumns,
  parseMarkdownSchemaTable,
  runBuild,
  validateCsvSchemaWarnings,
  validateSiteContent,
} from "../packages/core/src/index.ts";
import { normalizeConcept } from "../packages/okf/src/index.ts";

describe("open-data-package (Phase 3)", () => {
  test("auto-enriches missing byteSize & sha256 without overwriting author values", () => {
    const dir = mkdtempSync(join(tmpdir(), "sorane-enrich-"));
    try {
      const staticDir = join(dir, "static");
      mkdirSync(staticDir, { recursive: true });
      const csv = "stop_id,name\nS1,Station A\n";
      writeFileSync(join(staticDir, "stops.csv"), csv, "utf8");
      const expectedSha = `sha256:${createHash("sha256").update(csv).digest("hex")}`;

      const enriched = enrichDistributionsFromStaticDir(
        [
          { title: "Auto", format: "csv", accessURL: "/static/stops.csv" },
          {
            title: "Explicit",
            format: "csv",
            accessURL: "stops.csv",
            byteSize: 99,
            checksum: "sha256:deadbeef",
          },
        ],
        staticDir,
      );
      expect(enriched[0]!.byteSize).toBe(Buffer.byteLength(csv));
      expect(enriched[0]!.checksum).toBe(expectedSha);
      expect(enriched[1]!.byteSize).toBe(99);
      expect(enriched[1]!.checksum).toBe("sha256:deadbeef");
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  test("extracts Markdown # Schema table and validates CSV header columns (with BOM & quotes)", () => {
    const dir = mkdtempSync(join(tmpdir(), "sorane-csv-schema-"));
    try {
      const staticDir = join(dir, "static");
      mkdirSync(staticDir, { recursive: true });
      writeFileSync(
        join(staticDir, "data.csv"),
        '\uFEFF"stop_id",name,extra_col\nS1,Main,1\n',
        "utf8",
      );

      expect(parseCsvHeaderColumns('\uFEFF"a,b",c\n1,2\n')).toEqual(["a,b", "c"]);

      const concept = normalizeConcept(
        {
          type: "dataset",
          title: "Stops",
          description: "d",
          resource: "https://ex.dev/stops",
          license: "CC-BY-4.0",
          publisher: { name: "Org" },
          distributions: [{ title: "CSV", format: "csv", accessURL: "/static/data.csv" }],
        },
        "Intro.\n\n# Schema\n\n| Column | Type | Required | Description |\n|---|---|---|---|\n| `stop_id` | string | yes | ID |\n| `lat` | number | yes | Latitude |\n",
        "stops",
      );

      const parsed = parseMarkdownSchemaTable(concept.body);
      expect(parsed).toEqual([
        { name: "stop_id", type: "string", required: true, description: "ID" },
        { name: "lat", type: "number", required: true, description: "Latitude" },
      ]);

      const warnings = validateCsvSchemaWarnings(
        concept,
        [{ title: "CSV", format: "csv", accessURL: "/static/data.csv" }],
        staticDir,
      );
      expect(warnings.length).toBe(2);
      expect(warnings[0]).toContain("missing schema column(s): lat");
      expect(warnings[1]).toContain("undocumented column(s): name, extra_col");
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  test("builds Frictionless datapackage.json and W3C CSVW metadata files", () => {
    const dir = mkdtempSync(join(tmpdir(), "sorane-dp-csvw-"));
    try {
      const staticDir = join(dir, "static");
      mkdirSync(staticDir, { recursive: true });
      writeFileSync(join(staticDir, "stops.csv"), "stop_id,name\n1,A\n", "utf8");
      writeFileSync(join(staticDir, "raw.csv"), "col_a,col_b\n1,2\n", "utf8");

      const ds1 = normalizeConcept(
        {
          type: "dataset",
          title: "Stops",
          description: "Bus stops",
          resource: "https://ex.dev/stops",
          license: "CC-BY-4.0",
          publisher: { name: "Transit", url: "https://ex.dev" },
          distributions: [{ title: "Stops CSV", format: "csv", accessURL: "/static/stops.csv" }],
        },
        "# Schema\n\n| Column | Type | Required | Description |\n|---|---|---|---|\n| stop_id | string | yes | Stop ID |\n| name | string | no | Label |\n",
        "stops",
      );
      const ds2 = normalizeConcept(
        {
          type: "dataset",
          title: "Raw",
          description: "Inferred",
          resource: "https://ex.dev/raw",
          license: "CC0-1.0",
          publisher: { name: "Transit" },
          distributions: [{ title: "Raw CSV", format: "csv", accessURL: "/static/raw.csv" }],
        },
        "No schema section.",
        "raw",
      );

      const entries = [
        { slug: "stops", url: "https://ex.dev/stops.html", concept: ds1, lang: "en" },
        { slug: "raw", url: "https://ex.dev/raw.html", concept: ds2, lang: "en" },
      ];

      const dp = JSON.parse(
        buildFrictionlessDataPackage(entries, {
          siteTitle: "City Open Data",
          siteDescription: "Portal",
          baseUrl: "https://ex.dev",
          defaultLicense: "CC-BY-4.0",
          publisher: { name: "Transit", url: "https://ex.dev" },
          staticDir,
        })!,
      ) as { $schema: string; resources: Record<string, unknown>[] };

      expect(dp.$schema).toBe("https://datapackage.org/profiles/2.0/datapackage.json");
      expect(dp.resources.length).toBe(2);
      expect(dp.resources[0]!.bytes).toBe(17);
      expect(String(dp.resources[0]!.hash)).toMatch(/^sha256:[0-9a-f]{64}$/);
      expect((dp.resources[0]!.schema as { fields: unknown[] }).fields.length).toBe(2);

      const csvws = buildCsvwFiles(entries, {
        baseUrl: "https://ex.dev",
        defaultLicense: "CC-BY-4.0",
        defaultLang: "en",
        staticDir,
      });
      expect(csvws.map((c) => c.relPath)).toEqual([
        "csvw/stops-metadata.json",
        "csvw/raw-metadata.json",
      ]);
      const stopsCsvw = JSON.parse(csvws[0]!.content) as Record<string, unknown>;
      expect(stopsCsvw.url).toBe("https://ex.dev/static/stops.csv");
      expect(
        (stopsCsvw.tableSchema as { columns: Record<string, unknown>[] }).columns[0]!.required,
      ).toBe(true);
      const rawCsvw = JSON.parse(csvws[1]!.content) as Record<string, unknown>;
      expect(
        (rawCsvw.tableSchema as { columns: Record<string, unknown>[] }).columns.map((c) => c.name),
      ).toEqual(["col_a", "col_b"]);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  test("runBuild emits datapackage.json, csvw metadata, DCAT 3 series/service/record and validates CSV headers", async () => {
    const dir = mkdtempSync(join(tmpdir(), "sorane-phase3-e2e-"));
    try {
      mkdirSync(join(dir, "content"), { recursive: true });
      mkdirSync(join(dir, "static"), { recursive: true });
      writeFileSync(join(dir, "static/budget.csv"), "year,amount\n2026,100\n", "utf8");
      writeFileSync(
        join(dir, "content/index.md"),
        "---\ntype: index\ntitle: Open Portal\nprofile: sorane-okf/0.3\n---\n\nHome.\n",
      );
      writeFileSync(
        join(dir, "content/budget.md"),
        "---\ntype: dataset\ntitle: Budget 2026\ndescription: Annual budget\nresource: https://ex.dev/data/budget\nlicense: CC-BY-4.0\ninSeries: annual-budget\nprofile: sorane-okf/0.3\npublisher:\n  name: City\ndistributions:\n  - title: Budget CSV\n    format: csv\n    accessURL: /static/budget.csv\n    accessService: budget-api\n---\n\n## Schema\n\n| Column | Type | Required | Description |\n|---|---|---|---|\n| year | integer | yes | Fiscal year |\n| amount | number | yes | Amount |\n",
      );

      const config = mergeConfig({
        preset: "okf-site",
        site: {
          title: "Open Portal",
          description: "Portal",
          base_url: "https://ex.dev",
          lang: "en",
          organization: { name: "City", url: "https://ex.dev" },
          open_data: {
            dcat_catalog: true,
            datapackage: true,
            csvw: true,
            catalog_records: true,
            series: [{ id: "annual-budget", title: "Annual Budget Series" }],
            data_services: [
              {
                id: "budget-api",
                title: "Budget API",
                endpointURL: "https://api.ex.dev/budget",
                servesDataset: ["budget"],
              },
            ],
          },
        },
      });

      const report = validateSiteContent(dir, config);
      expect(report.ok).toBe(true);
      expect(report.warning_count).toBe(0);

      await runBuild({ cwd: dir, config, clean: true });

      const out = join(dir, "dist");
      expect(existsSync(join(out, "datapackage.json"))).toBe(true);
      expect(existsSync(join(out, "csvw/budget-metadata.json"))).toBe(true);

      const dcatJson = JSON.parse(readFileSync(join(out, "catalog-dcat.jsonld"), "utf8")) as Record<
        string,
        unknown
      >;
      const ds = (dcatJson["dcat:dataset"] as Record<string, unknown>[])[0]!;
      const dist = (ds["dcat:distribution"] as Record<string, unknown>[])[0]!;
      expect(dist["dcat:byteSize"]).toBe(21);
      expect(dist["spdx:checksum"]).not.toBe(undefined);
      expect((dcatJson["dcat:service"] as unknown[]).length).toBe(1);
      expect((dcatJson["dcat:record"] as unknown[]).length).toBe(1);

      const llms = readFileSync(join(out, "llms.txt"), "utf8");
      expect(llms).toContain("datapackage.json");
      expect(llms).toContain("csvw/budget-metadata.json");
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
