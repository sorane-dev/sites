import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { describe, test } from "node:test";
import { fileURLToPath } from "node:url";
import Ajv2020 from "ajv/dist/2020.js";
import addFormats from "ajv-formats";
import * as yaml from "js-yaml";

import * as core from "@sorane/core";
import * as pagesAdapter from "@sorane/core/pages-adapter";
import * as okf from "@sorane/okf";
import * as search from "@sorane/search";
import * as font from "@sorane/font";
import {
  resolveThemeAssetDir,
  resolveThemeAssetFile,
  resolveThemeCss,
} from "../packages/core/src/build/theme-assets.ts";

const ROOT = resolve(fileURLToPath(new URL("..", import.meta.url)));
const CLI_MAIN = join(ROOT, "packages/cli/src/main.ts");

function runCli(
  args: readonly string[],
  cwd = ROOT,
): { status: number; stdout: string; stderr: string } {
  try {
    const stdout = execFileSync(
      process.execPath,
      ["--conditions=sorane-source", CLI_MAIN, ...args],
      { cwd, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] },
    );
    return { status: 0, stdout, stderr: "" };
  } catch (err) {
    const e = err as { status?: number; stdout?: string; stderr?: string };
    return {
      status: e.status ?? 1,
      stdout: e.stdout ?? "",
      stderr: e.stderr ?? "",
    };
  }
}

describe("v1.0 Public API contracts", () => {
  test("@sorane/core primary 1.x exports remain present", () => {
    const expectedFns = [
      "runBuild",
      "validateSiteContent",
      "validateSoraneYamlConfig",
      "mergeConfig",
      "presetPartial",
      "resolveBuildOutputs",
      "resolvePermalink",
      "buildPage",
      "renderMarkdown",
      "escapeHtml",
      "isSafeUrl",
      "resolveSafeUnderDir",
      "emitPwaAssets",
      "runDocxExport",
      "runPdfExport",
      "runImport",
      "buildSecurityHeadersFile",
      "resolveSiteUsagePolicy",
      "resolveEffectivePagePolicy",
      "buildOdrlPolicyJsonLd",
      "buildTdmRepJson",
      "buildCatalogJsonLd",
      "buildCatalogDcatJsonLd",
      "buildCatalogDcatTurtle",
      "buildFrictionlessDataPackage",
      "buildCsvwFiles",
      "emitGovXmlViewerAssets",
      "emitStrictViewerBundle",
      "emitXmlSchemas",
      "emitXslCatalog",
      "emitFontBundle",
    ] as const;
    for (const name of expectedFns) {
      assert.equal(
        typeof (core as Record<string, unknown>)[name],
        "function",
        `@sorane/core.${name}`,
      );
    }
    assert.equal(core.VALIDATE_JSON_SCHEMA_VERSION, 1);
    assert.equal(typeof core.DEFAULT_CONFIG, "object");
  });

  test("@sorane/core/pages-adapter exports Web Standards middleware", () => {
    assert.equal(typeof pagesAdapter.createPagesMiddleware, "function");
    assert.equal(typeof pagesAdapter.handlePagesRequest, "function");
  });

  test("@sorane/okf, @sorane/search, @sorane/font primary 1.x exports remain present", () => {
    for (const name of [
      "extract",
      "stripFrontmatter",
      "parseYaml",
      "dumpYaml",
      "normalizeConcept",
      "parseConcept",
      "validateSource",
      "validateProfileFormat",
      "buildKnowledgeIr",
      "packOkfc",
      "packOkfcFromIr",
      "queryOkfcFts",
      "buildOkfcRegistry",
      "SlugLedger",
      "slugifyHeading",
    ]) {
      assert.equal(
        typeof (okf as Record<string, unknown>)[name],
        "function",
        `@sorane/okf.${name}`,
      );
    }
    for (const name of [
      "buildSearchIndex",
      "search",
      "searchFts",
      "IndexStore",
      "emitSearchAssets",
      "deriveWebIndexFromChunks",
      "indexPublicNavigation",
      "copySearchScript",
      "readSearchScript",
    ]) {
      assert.equal(
        typeof (search as Record<string, unknown>)[name],
        "function",
        `@sorane/search.${name}`,
      );
    }
    for (const name of [
      "createFontProcessor",
      "extractCharset",
      "plainTextFromHtml",
      "buildFontStackCss",
      "subsetWoff2",
    ]) {
      assert.equal(
        typeof (font as Record<string, unknown>)[name],
        "function",
        `@sorane/font.${name}`,
      );
    }
  });
});

describe("v1.0 JSON Schemas & config validation", () => {
  test("sorane-config.schema.json validates all repo sorane.yaml files", () => {
    const schema = JSON.parse(
      readFileSync(join(ROOT, "packages/core/schemas/sorane-config.schema.json"), "utf8"),
    );
    const ajv = new Ajv2020({ allErrors: true, strict: false });
    addFormats(ajv);
    const validate = ajv.compile(schema);

    const yamlPaths = [
      "website/sorane.yaml",
      "examples/minimal/sorane.yaml",
      "examples/articles-only/sorane.yaml",
      "examples/faq-site/sorane.yaml",
      "examples/open-data/sorane.yaml",
      "template/site/sorane.yaml",
    ];
    for (const rel of yamlPaths) {
      const doc = yaml.load(readFileSync(join(ROOT, rel), "utf8"), { schema: yaml.CORE_SCHEMA });
      const ok = validate(doc);
      assert.equal(ok, true, `${rel} failed schema: ${JSON.stringify(validate.errors)}`);
    }
  });

  test("validate-report.schema.json validates live validateSiteContent output", () => {
    const schema = JSON.parse(
      readFileSync(join(ROOT, "packages/core/schemas/validate-report.schema.json"), "utf8"),
    );
    const ajv = new Ajv2020({ allErrors: true, strict: false });
    addFormats(ajv);
    const validate = ajv.compile(schema);

    const cfg = core.mergeConfig({ preset: "okf-site" });
    const report = core.validateSiteContent(join(ROOT, "examples/minimal"), cfg);
    const ok = validate(report);
    assert.equal(ok, true, `validate report failed schema: ${JSON.stringify(validate.errors)}`);
  });

  test("validateSoraneYamlConfig reports unknown top-level keys and invalid presets", () => {
    const tmp = mkdtempSync(join(tmpdir(), "sorane-cfg-val-"));
    try {
      writeFileSync(
        join(tmp, "sorane.yaml"),
        "preset: govv\nunknown_section: true\nsite: not-a-map\n",
        "utf8",
      );
      const findings = core.validateSoraneYamlConfig(tmp);
      assert.ok(
        findings.some((f) => f.severity === "warning" && f.message.includes("unknown_section")),
      );
      assert.ok(
        findings.some((f) => f.severity === "error" && f.message.includes("invalid preset")),
      );
      assert.ok(
        findings.some((f) => f.severity === "error" && f.message.includes('section "site"')),
      );
    } finally {
      rmSync(tmp, { recursive: true, force: true });
    }
  });
});

describe("v1.0 CLI UX (--version, --help, init) & bundled theme fallback", () => {
  test("--version and --help exit 0 with expected stdout", () => {
    const v1 = runCli(["--version"]);
    assert.equal(v1.status, 0);
    assert.match(v1.stdout, /^sorane \d+\.\d+\.\d+/);

    const v2 = runCli(["-V"]);
    assert.equal(v2.status, 0);
    assert.equal(v2.stdout, v1.stdout);

    const h = runCli(["--help"]);
    assert.equal(h.status, 0);
    assert.match(h.stdout, /usage: sorane/);
    assert.match(h.stdout, /init/);
    assert.match(h.stdout, /office-render/);
    assert.match(h.stdout, /--version/);
  });

  test("sorane init scaffolds a valid site that passes validate and build", () => {
    const tmp = mkdtempSync(join(tmpdir(), "sorane-init-"));
    const siteDir = join(tmp, "my-site");
    try {
      const init = runCli(["init", siteDir, "--preset", "gov", "--title", "Init Test Site"]);
      assert.equal(init.status, 0, init.stderr);
      assert.equal(existsSync(join(siteDir, "sorane.yaml")), true);
      assert.equal(existsSync(join(siteDir, "content/index.md")), true);
      assert.equal(existsSync(join(siteDir, "content/hello.md")), true);

      // Refuses to overwrite without --force.
      const dup = runCli(["init", siteDir]);
      assert.notEqual(dup.status, 0);
      assert.match(dup.stderr, /already exists/);

      // Validate and build the initialized site.
      const val = runCli(["validate", "--cwd", siteDir, "--json"]);
      assert.equal(val.status, 0, val.stderr);
      const report = JSON.parse(val.stdout) as { ok: boolean };
      assert.equal(report.ok, true);

      const bld = runCli(["build", "--cwd", siteDir]);
      assert.equal(bld.status, 0, bld.stderr);
      assert.equal(existsSync(join(siteDir, "dist/index.html")), true);
      assert.equal(existsSync(join(siteDir, "dist/hello.html")), true);
      assert.equal(existsSync(join(siteDir, "dist/assets/main.css")), true);
      assert.equal(existsSync(join(siteDir, "dist/assets/print.css")), true);
      assert.ok(readFileSync(join(siteDir, "dist/assets/main.css"), "utf8").length > 5000);
    } finally {
      rmSync(tmp, { recursive: true, force: true });
    }
  });

  test("bundled default-theme fallback works outside the monorepo", () => {
    const isolated = mkdtempSync(join(tmpdir(), "sorane-isolated-theme-"));
    try {
      const mainCss = resolveThemeCss(isolated);
      assert.ok(mainCss && existsSync(mainCss), "bundled main.css found");
      const printCss = resolveThemeAssetFile(isolated, "print.css");
      assert.ok(printCss && existsSync(printCss), "bundled print.css found");
      const aiLabels = resolveThemeAssetDir(isolated, "ai-labels");
      assert.ok(aiLabels && existsSync(join(aiLabels, "basic.svg")), "bundled ai-labels found");
      const diagrams = resolveThemeAssetDir(isolated, "diagrams");
      assert.ok(
        diagrams && existsSync(join(diagrams, "sorane-mermaid-loader.mjs")),
        "bundled mermaid loader found",
      );
    } finally {
      rmSync(isolated, { recursive: true, force: true });
    }
  });
});
