import { describe, expect, test } from "./_expect.ts";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { runBuild } from "../packages/core/src/build/build.ts";
import {
  EU_HVD_CATEGORY_URIS,
  EU_HVD_LEGISLATION_URI,
} from "../packages/core/src/opendata/open-data.ts";

interface TurtleStatement {
  readonly subject: string;
  readonly predicateObjects: readonly { predicate: string; objectRaw: string }[];
}

interface ParsedTurtle {
  readonly prefixes: ReadonlyMap<string, string>;
  readonly statements: readonly TurtleStatement[];
}

/**
 * Lightweight strict W3C Turtle 1.1 structural validator & statement extractor.
 * Verifies prefix declarations, balanced strings/IRIs/blank nodes, CURIE prefixes,
 * and statement terminators (`.`, `;`, `,`).
 */
function parseAndValidateTurtle(ttl: string): ParsedTurtle {
  const prefixes = new Map<string, string>();
  const lines = ttl.split(/\r?\n/);
  const bodyLines: string[] = [];

  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    if (trimmed.startsWith("@prefix")) {
      const m = /^@prefix\s+([A-Za-z_][A-Za-z0-9_-]*)?:\s+<([^>\s]+)>\s*\.$/.exec(trimmed);
      if (!m) {
        throw new Error(`Invalid @prefix declaration: ${trimmed}`);
      }
      prefixes.set(m[1] ?? "", m[2]!);
      continue;
    }
    bodyLines.push(line);
  }

  const body = bodyLines.join("\n");
  // Tokenize carefully while checking balanced brackets, strings, IRIs.
  type Tok =
    | { kind: "iri"; value: string }
    | { kind: "literal"; raw: string }
    | { kind: "curie"; prefix: string; local: string; raw: string }
    | { kind: "kw"; raw: string }
    | { kind: "punct"; ch: "." | ";" | "," | "[" | "]" };

  const tokens: Tok[] = [];
  let i = 0;
  while (i < body.length) {
    const ch = body[i]!;
    if (/\s/.test(ch)) {
      i++;
      continue;
    }
    if (ch === "#") {
      while (i < body.length && body[i] !== "\n") i++;
      continue;
    }
    if (ch === "<") {
      const end = body.indexOf(">", i + 1);
      if (end < 0) throw new Error("Unterminated IRI in Turtle");
      const iri = body.slice(i + 1, end);
      if (/[\s<>"{}|^`\\]/.test(iri)) {
        throw new Error(`Invalid character in Turtle IRI: <${iri}>`);
      }
      tokens.push({ kind: "iri", value: iri });
      i = end + 1;
      continue;
    }
    if (ch === '"') {
      let j = i + 1;
      if (body.slice(i, i + 3) === '"""') {
        j = i + 3;
        while (j < body.length) {
          if (body[j] === "\\" && j + 1 < body.length) {
            j += 2;
            continue;
          }
          if (body.slice(j, j + 3) === '"""') {
            j += 3;
            break;
          }
          j++;
        }
        if (j > body.length || body.slice(j - 3, j) !== '"""') {
          throw new Error("Unterminated long string literal in Turtle");
        }
      } else {
        let closed = false;
        while (j < body.length) {
          if (body[j] === "\\") {
            j += 2;
            continue;
          }
          if (body[j] === '"') {
            j++;
            closed = true;
            break;
          }
          if (body[j] === "\n" || body[j] === "\r") {
            throw new Error("Unescaped newline in short Turtle string literal");
          }
          j++;
        }
        if (!closed) throw new Error("Unterminated string literal in Turtle");
      }
      // Consume optional language tag (@xx) or datatype (^^prefix:local or ^^<iri>)
      if (body[j] === "@") {
        const langM = /^@[a-zA-Z]+(?:-[a-zA-Z0-9]+)*/.exec(body.slice(j));
        if (!langM) throw new Error(`Invalid language tag at: ${body.slice(j, j + 16)}`);
        j += langM[0].length;
      } else if (body.slice(j, j + 2) === "^^") {
        j += 2;
        if (body[j] === "<") {
          const end = body.indexOf(">", j + 1);
          if (end < 0) throw new Error("Unterminated datatype IRI");
          j = end + 1;
        } else {
          const dtM = /^([A-Za-z_][A-Za-z0-9_-]*)?:([A-Za-z0-9_.-]+)/.exec(body.slice(j));
          if (!dtM) throw new Error(`Invalid datatype CURIE at: ${body.slice(j, j + 20)}`);
          const pfx = dtM[1] ?? "";
          if (!prefixes.has(pfx)) throw new Error(`Undeclared Turtle prefix in datatype: ${pfx}:`);
          j += dtM[0].length;
        }
      }
      tokens.push({ kind: "literal", raw: body.slice(i, j) });
      i = j;
      continue;
    }
    if (ch === "." || ch === ";" || ch === "," || ch === "[" || ch === "]") {
      tokens.push({ kind: "punct", ch });
      i++;
      continue;
    }
    // Number literal
    const numM = /^[+-]?(?:\d+\.\d+|\d+)/.exec(body.slice(i));
    if (numM) {
      tokens.push({ kind: "literal", raw: numM[0] });
      i += numM[0].length;
      continue;
    }
    // 'a' keyword or prefixed name
    const wordM = /^[^\s;,.[\]<>"]+/.exec(body.slice(i));
    if (!wordM) throw new Error(`Unexpected Turtle character: ${ch}`);
    const word = wordM[0];
    if (word === "a") {
      tokens.push({ kind: "kw", raw: "a" });
    } else {
      const colon = word.indexOf(":");
      if (colon < 0) throw new Error(`Unexpected bare word in Turtle: ${word}`);
      const pfx = word.slice(0, colon);
      const local = word.slice(colon + 1);
      if (!prefixes.has(pfx)) {
        throw new Error(`Undeclared Turtle prefix '${pfx}' in ${word}`);
      }
      tokens.push({ kind: "curie", prefix: pfx, local, raw: word });
    }
    i += word.length;
  }

  // Verify balanced blank node brackets and extract top-level statements
  const statements: TurtleStatement[] = [];
  let idx = 0;

  function tokStr(t: Tok): string {
    if (t.kind === "iri") return `<${t.value}>`;
    if (t.kind === "curie") return t.raw;
    if (t.kind === "literal") return t.raw;
    if (t.kind === "kw") return t.raw;
    return t.ch;
  }

  function skipBlankNode(): string {
    const start = tokens[idx];
    if (!start || start.kind !== "punct" || start.ch !== "[") {
      throw new Error("Expected '[' starting blank node");
    }
    idx++;
    const parts: string[] = ["["];
    while (idx < tokens.length) {
      const t = tokens[idx]!;
      if (t.kind === "punct" && t.ch === "]") {
        idx++;
        parts.push("]");
        return parts.join(" ");
      }
      if (t.kind === "punct" && t.ch === "[") {
        parts.push(skipBlankNode());
      } else {
        parts.push(tokStr(t));
        idx++;
      }
    }
    throw new Error("Unclosed '[' blank node in Turtle");
  }

  while (idx < tokens.length) {
    const subjTok = tokens[idx++];
    if (!subjTok || (subjTok.kind !== "iri" && subjTok.kind !== "curie")) {
      throw new Error(`Expected subject IRI or CURIE, got ${JSON.stringify(subjTok)}`);
    }
    const subject = subjTok.kind === "iri" ? subjTok.value : subjTok.raw;
    const predicateObjects: { predicate: string; objectRaw: string }[] = [];

    while (idx < tokens.length) {
      const predTok = tokens[idx++];
      if (!predTok) throw new Error("Unexpected EOF expecting predicate");
      if (predTok.kind === "punct" && predTok.ch === ".") {
        break;
      }
      if (predTok.kind === "punct" && predTok.ch === ";") {
        // trailing semicolon before '.' is valid in Turtle 1.1
        continue;
      }
      const predicate =
        predTok.kind === "kw" && predTok.raw === "a"
          ? "rdf:type"
          : predTok.kind === "curie" || predTok.kind === "iri"
            ? tokStr(predTok)
            : (() => {
                throw new Error(`Expected predicate, got ${JSON.stringify(predTok)}`);
              })();

      // Parse one or more comma-separated objects
      while (idx < tokens.length) {
        const objTok = tokens[idx];
        if (!objTok) throw new Error(`Missing object for ${predicate}`);
        const objRaw =
          objTok.kind === "punct" && objTok.ch === "["
            ? skipBlankNode()
            : (() => {
                idx++;
                return tokStr(objTok);
              })();
        predicateObjects.push({ predicate, objectRaw: objRaw });

        const sep = tokens[idx];
        if (!sep || sep.kind !== "punct") {
          throw new Error(
            `Expected ',', ';', or '.' after object ${objRaw}, got ${JSON.stringify(sep)}`,
          );
        }
        if (sep.ch === ",") {
          idx++;
          continue;
        }
        break;
      }

      const endTok = tokens[idx];
      if (!endTok || endTok.kind !== "punct") {
        throw new Error(`Expected ';' or '.' at end of predicate-object list`);
      }
      if (endTok.ch === ";") {
        idx++;
        // Check if followed immediately by '.'
        const afterSemi = tokens[idx];
        if (afterSemi?.kind === "punct" && afterSemi.ch === ".") {
          idx++;
          break;
        }
        continue;
      }
      if (endTok.ch === ".") {
        idx++;
        break;
      }
      throw new Error(`Unexpected punctuation ${endTok.ch}`);
    }

    statements.push({ subject, predicateObjects });
  }

  return { prefixes, statements };
}

describe("protocol interoperability and specification conformance (Step 2 / A)", () => {
  test("validates DCAT-AP 3.0.1 / HVD Turtle 1.1 <-> JSON-LD parity, ODRL 2.2, TDMRep, Data Package, and CSVW", async () => {
    const work = mkdtempSync(join(tmpdir(), "sorane-interop-"));
    try {
      mkdirSync(join(work, "content/en"), { recursive: true });
      mkdirSync(join(work, "static/data"), { recursive: true });
      const csvContent =
        "stop_id,name,lat,lon\nS1,Central,35.6812,139.7671\nS2,North,35.6900,139.7700\n";
      const csvBytes = Buffer.byteLength(csvContent, "utf8");
      writeFileSync(join(work, "static/data/stops.csv"), csvContent, "utf8");

      writeFileSync(
        join(work, "content/index.md"),
        `---
type: index
title: 広域オープンデータポータル
profile: sorane-okf/0.3
---

ポータルトップページです。
`,
        "utf8",
      );

      writeFileSync(
        join(work, "content/en/index.md"),
        `---
type: index
title: Open Data Portal
profile: sorane-okf/0.3
---

Portal homepage.
`,
        "utf8",
      );

      writeFileSync(
        join(work, "content/stops.md"),
        `---
type: dataset
title: バス停位置情報
description: 市営バスの停留所マスターデータです。
resource: https://data.example.org/datasets/stops
license: CC-BY-4.0
profile: sorane-okf/0.3
translation_key: dataset-stops
language: ja
theme: TRAN
inSeries: transit-series
accrualPeriodicity: DAILY
applicableLegislation: EU-HVD
hvdCategory: mobility
rights: Attribution required for downstream reuse
temporal:
  start: 2025-01-01
  end: 2026-12-31
spatial: Japan
publisher:
  name: Example Transit Bureau
  url: https://data.example.org
  email: opendata@example.org
distributions:
  - title: Stops CSV
    format: csv
    accessURL: static/data/stops.csv
    conformsTo: https://gtfs.org/schedule/reference/#stopstxt
    accessService: transit-api
tags: [transit, hvd]
---

## スキーマ

| 列名 | 型 | 必須 | 説明 |
|------|------|------|------|
| \`stop_id\` | string | yes | 停留所ID |
| \`name\` | string | yes | 停留所名称 |
| \`lat\` | number | yes | 緯度 |
| \`lon\` | number | yes | 経度 |
`,
        "utf8",
      );

      writeFileSync(
        join(work, "content/en/stops.md"),
        `---
type: dataset
title: Bus Stop Locations
description: Municipal bus stop master dataset.
resource: https://data.example.org/datasets/stops
license: CC-BY-4.0
profile: sorane-okf/0.3
translation_key: dataset-stops
language: en
theme: TRAN
inSeries: transit-series
accrualPeriodicity: DAILY
applicableLegislation: EU-HVD
hvdCategory: mobility
publisher:
  name: Example Transit Bureau
  url: https://data.example.org
distributions:
  - title: Stops CSV
    format: csv
    accessURL: static/data/stops.csv
tags: [transit, hvd]
---

English landing page.
`,
        "utf8",
      );

      const distDir = join(work, "dist");
      await runBuild({
        cwd: work,
        clean: true,
        config: {
          site: {
            title: "Example Open Data Portal",
            description: "Interop test catalog",
            base_url: "https://data.example.org",
            lang: "ja",
            organization: {
              name: "Example Transit Bureau",
              url: "https://data.example.org",
            },
            contact: {
              email: "opendata@example.org",
            },
            i18n: {
              default: "ja",
              locales: {
                en: { lang: "en", path_prefix: "en" },
              },
            },
            open_data: {
              dcat_catalog: true,
              dcat_turtle: true,
              datapackage: true,
              csvw: true,
              catalog_records: true,
              default_license: "CC-BY-4.0",
              series: [
                {
                  id: "transit-series",
                  title: "Public Transit Series",
                  description: "Scheduled and real-time transit datasets",
                },
              ],
              data_services: [
                {
                  id: "transit-api",
                  title: "Transit GeoJSON API",
                  endpointURL: "https://api.data.example.org/v1/stops",
                  endpointDescription: "https://api.data.example.org/openapi.yaml",
                  license: "CC-BY-4.0",
                  servesDataset: ["stops"],
                  applicableLegislation: "EU-HVD",
                  hvdCategory: "mobility",
                },
              ],
            },
            usage_policy: {
              tdm: "deny",
              ai_training: "deny",
              ai_input: "allow",
              search: "allow",
              research_exception: "allow",
              attribution: true,
              valid_from: "2025-01-01",
              valid_until: "2027-12-31",
              spatial: "JP",
              show_badge: true,
              rules: [
                {
                  location: "/stops*",
                  tdm: "allow",
                  ai_training: "allow",
                },
              ],
            },
            websub_hub: "https://hub.example.org/",
          },
          build: {
            content_dir: "content",
            out_dir: distDir,
            permalink: "{{slug}}.html",
            static_dir: "static",
            outputs: {
              catalog: true,
              llms_txt: true,
              md_alternate: true,
              feed: true,
            },
          },
        },
      });

      // 1. Validate Turtle 1.1 syntax & parity with JSON-LD
      const ttlText = readFileSync(join(distDir, "catalog-dcat.ttl"), "utf8");
      const jsonLdText = readFileSync(join(distDir, "catalog-dcat.jsonld"), "utf8");
      const parsedTtl = parseAndValidateTurtle(ttlText);
      const dcatJson = JSON.parse(jsonLdText) as Record<string, unknown>;

      for (const pfx of ["dcat", "dcatap", "dct", "foaf", "spdx", "vcard", "odrl", "xsd"]) {
        expect(parsedTtl.prefixes.has(pfx)).toBe(true);
      }

      const ttlCatalog = parsedTtl.statements.find((s) =>
        s.predicateObjects.some(
          (po) => po.predicate === "rdf:type" && po.objectRaw === "dcat:Catalog",
        ),
      );
      expect(ttlCatalog).not.toBe(undefined);

      const ttlDatasets = parsedTtl.statements.filter((s) =>
        s.predicateObjects.some(
          (po) => po.predicate === "rdf:type" && po.objectRaw === "dcat:Dataset",
        ),
      );
      const ttlSeries = parsedTtl.statements.filter((s) =>
        s.predicateObjects.some(
          (po) => po.predicate === "rdf:type" && po.objectRaw === "dcat:DatasetSeries",
        ),
      );
      const ttlServices = parsedTtl.statements.filter((s) =>
        s.predicateObjects.some(
          (po) => po.predicate === "rdf:type" && po.objectRaw === "dcat:DataService",
        ),
      );
      const ttlRecords = parsedTtl.statements.filter((s) =>
        s.predicateObjects.some(
          (po) => po.predicate === "rdf:type" && po.objectRaw === "dcat:CatalogRecord",
        ),
      );

      expect(ttlDatasets.length).toBe(1);
      expect(ttlSeries.length).toBe(1);
      expect(ttlServices.length).toBe(1);
      expect(ttlRecords.length).toBe(1);

      const jsonEntries = dcatJson["dcat:dataset"] as Array<Record<string, unknown>>;
      const jsonDatasets = jsonEntries.filter((n) => n["@type"] === "dcat:Dataset");
      const jsonSeries = jsonEntries.filter((n) => n["@type"] === "dcat:DatasetSeries");
      const jsonServices = (dcatJson["dcat:service"] ?? []) as Array<Record<string, unknown>>;
      const jsonRecords = (dcatJson["dcat:record"] ?? []) as Array<Record<string, unknown>>;

      expect(jsonDatasets.length).toBe(ttlDatasets.length);
      expect(jsonSeries.length).toBe(ttlSeries.length);
      expect(jsonServices.length).toBe(ttlServices.length);
      expect(jsonRecords.length).toBe(ttlRecords.length);

      // 2. DCAT-AP 3.0.1 & EU HVD mandatory fields + multilingual literals
      const dsStmt = ttlDatasets[0]!;
      expect(dsStmt.subject).toBe(jsonDatasets[0]!["@id"]);
      const dsPreds = new Map<string, string[]>();
      for (const po of dsStmt.predicateObjects) {
        const arr = dsPreds.get(po.predicate) ?? [];
        arr.push(po.objectRaw);
        dsPreds.set(po.predicate, arr);
      }
      expect(dsPreds.has("dct:title")).toBe(true);
      expect(dsPreds.has("dct:description")).toBe(true);
      expect(dsPreds.has("dcat:distribution")).toBe(true);
      expect(dsPreds.get("dcatap:applicableLegislation")?.[0]).toBe(`<${EU_HVD_LEGISLATION_URI}>`);
      expect(dsPreds.get("dcatap:hvdCategory")?.[0]).toBe(`<${EU_HVD_CATEGORY_URIS.mobility}>`);
      expect(dsPreds.has("odrl:hasPolicy")).toBe(true);
      // Multilingual literals present in Turtle & JSON-LD
      const titles = dsPreds.get("dct:title") ?? [];
      expect(titles.some((t) => t.endsWith("@ja"))).toBe(true);
      expect(titles.some((t) => t.endsWith("@en"))).toBe(true);

      // Auto-filled byteSize + spdx:Checksum in Turtle distribution blank node
      const distBlock = dsPreds.get("dcat:distribution")?.[0] ?? "";
      expect(distBlock).toContain(`dcat:byteSize ${csvBytes}`);
      expect(distBlock).toContain("spdx:checksum");
      expect(distBlock).toContain("dcat:accessService");

      // 3. ODRL 2.2 JSON-LD conformance
      const odrl = JSON.parse(readFileSync(join(distDir, "policy.odrl.jsonld"), "utf8")) as {
        "@context": Record<string, string>;
        "@graph": Array<Record<string, unknown>>;
      };
      expect(odrl["@context"].odrl).toBe("http://www.w3.org/ns/odrl/2/");
      expect(Array.isArray(odrl["@graph"])).toBe(true);
      expect(odrl["@graph"].length >= 2).toBe(true);
      const siteOffer = odrl["@graph"][0]!;
      expect(siteOffer["@type"]).toBe("odrl:Offer");
      expect(typeof siteOffer["odrl:uid"]).toBe("string");
      expect((siteOffer["odrl:target"] as { "@id": string })["@id"]).toBe(
        "https://data.example.org",
      );
      const perms = siteOffer["odrl:permission"] as Array<Record<string, unknown>>;
      const prohibs = siteOffer["odrl:prohibition"] as Array<Record<string, unknown>>;
      expect(
        perms.some((r) => JSON.stringify(r["odrl:constraint"]).includes("dpv:AcademicResearch")),
      ).toBe(true);
      expect(
        perms.some((r) => JSON.stringify(r["odrl:constraint"]).includes("odrl:dateTime")),
      ).toBe(true);
      expect(perms.some((r) => JSON.stringify(r["odrl:constraint"]).includes("odrl:spatial"))).toBe(
        true,
      );
      expect(prohibs.some((r) => r["odrl:action"] === "tdm:mine")).toBe(true);

      // 4. W3C TDMRep conformance
      const tdmrep = JSON.parse(
        readFileSync(join(distDir, ".well-known/tdmrep.json"), "utf8"),
      ) as Array<Record<string, unknown>>;
      expect(Array.isArray(tdmrep)).toBe(true);
      expect(tdmrep.length >= 2).toBe(true);
      for (const entry of tdmrep) {
        expect(String(entry.location).startsWith("/")).toBe(true);
        expect(entry["tdm-reservation"] === 0 || entry["tdm-reservation"] === 1).toBe(true);
        if (entry["tdm-reservation"] === 1) {
          expect(typeof entry["tdm-policy"]).toBe("string");
          expect(String(entry["tdm-policy"]).startsWith("https://")).toBe(true);
        } else {
          expect(entry["tdm-policy"]).toBe(undefined);
        }
      }

      // 5. Frictionless Data Package v2 & W3C CSVW conformance
      const pkg = JSON.parse(readFileSync(join(distDir, "datapackage.json"), "utf8")) as {
        $schema: string;
        resources: Array<{
          path: string;
          bytes?: number;
          hash?: string;
          schema?: { fields: Array<{ name: string; type?: string }> };
        }>;
      };
      expect(pkg.$schema).toContain("datapackage");
      expect(pkg.resources.length).toBe(2);
      const schemaRes = pkg.resources.find((r) => (r.schema?.fields?.length ?? 0) > 0);
      expect(schemaRes).not.toBe(undefined);
      expect(schemaRes!.bytes).toBe(csvBytes);
      expect(String(schemaRes!.hash)).toMatch(/^sha256:[0-9a-f]{64}$/);
      expect(schemaRes!.schema?.fields.map((f) => f.name)).toEqual([
        "stop_id",
        "name",
        "lat",
        "lon",
      ]);

      const csvwPath = join(distDir, "csvw/stops-metadata.json");
      expect(existsSync(csvwPath)).toBe(true);
      const csvw = JSON.parse(readFileSync(csvwPath, "utf8")) as {
        "@context": unknown[];
        url: string;
        tableSchema: { columns: Array<{ name: string; datatype?: { base: string } }> };
      };
      expect(csvw["@context"][0]).toBe("http://www.w3.org/ns/csvw");
      expect(csvw.url).toBe("https://data.example.org/static/data/stops.csv");
      expect(csvw.tableSchema.columns.map((c) => c.name)).toEqual([
        "stop_id",
        "name",
        "lat",
        "lon",
      ]);
      expect(csvw.tableSchema.columns[2]!.datatype?.base).toBe("decimal");

      // 6. WebSub rel="hub" discovery in feed.xml and _headers
      const feedXml = readFileSync(join(distDir, "feed.xml"), "utf8");
      expect(feedXml).toContain('<link href="https://hub.example.org/" rel="hub" />');
      const secHeaders = readFileSync(join(distDir, "_headers"), "utf8");
      expect(secHeaders).toContain('/feed.xml\n  Link: <https://hub.example.org/>; rel="hub"');
    } finally {
      rmSync(work, { recursive: true, force: true });
    }
  });
});
