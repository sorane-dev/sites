import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import test from "node:test";
import {
  detectUpstreamDrift,
  parseDeployedSchemaHashes,
  parseDeployedSources,
} from "../scripts/detect-upstream-drift.mjs";

const shaA = "a".repeat(40);
const shaB = "b".repeat(40);
const shaC = "c".repeat(40);
const sha256 = (text) => createHash("sha256").update(text).digest("hex");

function makeManifest({ siteSha = shaA, soraneSha = shaB, schemas = {} } = {}) {
  return {
    version: 1,
    site: "Sorane product site",
    sources: [
      `github.com/sorane-dev/sites@${"1".repeat(40)}`,
      `github.com/sorane-dev/sorane.dev@${siteSha}`,
      `github.com/sorane-dev/sorane@${soraneSha}`,
      `github.com/sorane-dev/mark@${shaB}`,
      `github.com/sorane-dev/typeset@${shaB}`,
    ],
    files: Object.entries(schemas).map(([name, body]) => ({
      path: `schemas/${name}`,
      sha256: sha256(body),
    })),
  };
}

test("parseDeployedSources and parseDeployedSchemaHashes extract exact values", () => {
  const manifest = makeManifest({
    schemas: {
      "sorane-mark.toml.schema.json": '{"type":"object"}',
      "delivery-relay-v1.openapi.json": '{"openapi":"3.1.0"}',
    },
  });
  manifest.files.push({ path: "schemas/index.json", sha256: sha256("{}") });
  const sources = parseDeployedSources(manifest);
  assert.equal(sources.get("sorane-dev/sorane.dev"), shaA);
  assert.equal(sources.get("sorane-dev/sorane"), shaB);
  const schemas = parseDeployedSchemaHashes(manifest);
  assert.equal(schemas.size, 2);
  assert.equal(schemas.has("index.json"), false);
  assert.equal(schemas.get("delivery-relay-v1.openapi.json"), sha256('{"openapi":"3.1.0"}'));
});

test("detectUpstreamDrift returns shouldBuild=false when repos and schemas match", async () => {
  const schemaText = '{"$schema":"https://json-schema.org/draft/2020-12/schema"}';
  const manifest = makeManifest({ schemas: { "gov-document.schema.json": schemaText } });
  const report = await detectUpstreamDrift({
    host: "sorane.dev",
    schemaSources: [
      { repo: "sorane-dev/xml", dir: "schemas", match: (n) => n.endsWith(".schema.json") },
    ],
    lsRemoteImpl: async (repo) => (repo === "sorane-dev/sorane.dev" ? shaA : shaB),
    fetchImpl: async (url) => {
      if (url === "https://sorane.dev/build-evidence/site-manifest.json") {
        return new Response(JSON.stringify(manifest), { status: 200 });
      }
      if (url === "https://api.github.com/repos/sorane-dev/xml/contents/schemas?ref=main") {
        return new Response(
          JSON.stringify([
            {
              type: "file",
              name: "gov-document.schema.json",
              download_url:
                "https://raw.githubusercontent.com/sorane-dev/xml/main/schemas/gov-document.schema.json",
            },
            {
              type: "file",
              name: "README.md",
              download_url:
                "https://raw.githubusercontent.com/sorane-dev/xml/main/schemas/README.md",
            },
          ]),
          { status: 200 },
        );
      }
      if (
        url ===
        "https://raw.githubusercontent.com/sorane-dev/xml/main/schemas/gov-document.schema.json"
      ) {
        return new Response(schemaText, { status: 200 });
      }
      throw new Error(`Unexpected URL: ${url}`);
    },
  });
  assert.equal(report.shouldBuild, false);
  assert.equal(report.reason, "up_to_date");
  assert.equal(report.schemas.drifted, false);
});

test("detectUpstreamDrift detects repo commit drift and schema modification/addition", async () => {
  const oldSchema = '{"version":1}';
  const newSchema = '{"version":2}';
  const manifest = makeManifest({
    siteSha: shaA,
    soraneSha: shaB,
    schemas: { "gov-document.schema.json": oldSchema, "legacy.schema.json": "{}" },
  });
  const report = await detectUpstreamDrift({
    host: "sorane.dev",
    schemaSources: [
      { repo: "sorane-dev/xml", dir: "schemas", match: (n) => n.endsWith(".schema.json") },
    ],
    lsRemoteImpl: async (repo) => (repo === "sorane-dev/sorane.dev" ? shaA : shaC),
    fetchImpl: async (url) => {
      if (url.endsWith("/site-manifest.json")) {
        return new Response(JSON.stringify(manifest), { status: 200 });
      }
      if (url.includes("/contents/schemas")) {
        return new Response(
          JSON.stringify([
            {
              type: "file",
              name: "gov-document.schema.json",
              download_url:
                "https://raw.githubusercontent.com/sorane-dev/xml/main/schemas/gov-document.schema.json",
            },
            {
              type: "file",
              name: "new.schema.json",
              download_url:
                "https://raw.githubusercontent.com/sorane-dev/xml/main/schemas/new.schema.json",
            },
          ]),
          { status: 200 },
        );
      }
      if (url.endsWith("/gov-document.schema.json"))
        return new Response(newSchema, { status: 200 });
      if (url.endsWith("/new.schema.json")) return new Response("{}", { status: 200 });
      throw new Error(`Unexpected URL: ${url}`);
    },
  });
  assert.equal(report.shouldBuild, true);
  assert.equal(report.repos["sorane-dev/sorane"].drifted, true);
  assert.equal(report.repos["sorane-dev/sorane.dev"].drifted, false);
  assert.deepEqual(report.schemas.changes, [
    "added:new.schema.json",
    "modified:gov-document.schema.json",
    "removed:legacy.schema.json",
  ]);
});

test("detectUpstreamDrift rejects non-raw.githubusercontent.com download_url (SSRF guard)", async () => {
  const manifest = makeManifest();
  await assert.rejects(
    detectUpstreamDrift({
      host: "sorane.dev",
      schemaSources: [{ repo: "sorane-dev/xml", dir: "schemas", match: () => true }],
      lsRemoteImpl: async (repo) => (repo === "sorane-dev/sorane.dev" ? shaA : shaB),
      fetchImpl: async (url) => {
        if (url.endsWith("/site-manifest.json"))
          return new Response(JSON.stringify(manifest), { status: 200 });
        return new Response(
          JSON.stringify([
            {
              type: "file",
              name: "a.schema.json",
              download_url: "https://evil.example/a.schema.json",
            },
          ]),
          { status: 200 },
        );
      },
    }),
    /Unexpected schema download host/,
  );
});

test("a renderer update alone or a missing build source requires a new site", async () => {
  for (const tool of ["sorane-dev/typeset", "sorane-dev/mark"]) {
    for (const missing of [false, true]) {
      const manifest = makeManifest();
      if (missing) manifest.sources = manifest.sources.filter((s) => !s.includes(`/${tool}@`));
      const result = await detectUpstreamDrift({
        checkSchemas: false,
        fetchImpl: async () => Response.json(manifest),
        lsRemoteImpl: async (repo) =>
          repo === tool && !missing ? shaC : repo === "sorane-dev/sorane.dev" ? shaA : shaB,
      });
      assert.equal(result.shouldBuild, true);
      assert.equal(result.repos[tool].drifted, true);
      assert.equal(result.repos["sorane-dev/sorane"].drifted, false);
    }
  }
});
