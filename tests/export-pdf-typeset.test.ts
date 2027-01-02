import assert from "node:assert/strict";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { runBuild } from "../packages/core/src/build/build.ts";
import { mergeConfig } from "../packages/core/src/config/config.ts";
import { runPdfExport } from "../packages/core/src/export/pdf.ts";
import { extractLocalStylesheets } from "../packages/core/src/export/typeset-cli.ts";

test("extractLocalStylesheets resolves confined local stylesheets only", (t) => {
  const root = mkdtempSync(join(tmpdir(), "sorane-typeset-css-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const dist = join(root, "dist");
  const assets = join(dist, "assets");
  const nested = join(dist, "guides");
  mkdirSync(assets, { recursive: true });
  mkdirSync(nested, { recursive: true });
  writeFileSync(join(assets, "main.css"), "body {}");
  writeFileSync(join(assets, "print.css"), "@page {}");
  writeFileSync(join(assets, "sorane-mark.css"), ".prompt-preview {}");
  writeFileSync(join(root, "outside.css"), "body { color: red; }");
  if (process.platform !== "win32") {
    symlinkSync(join(root, "outside.css"), join(assets, "link-escape.css"));
  }

  const html = [
    '<link rel="stylesheet" href="../assets/main.css">',
    '<link href="../assets/sorane-mark.css?v=1" rel="stylesheet">',
    '<link rel="stylesheet" href="/assets/print.css">',
    '<link rel="stylesheet" href="../assets/main.css">',
    '<link rel="stylesheet" href="https://example.com/remote.css">',
    '<link rel="stylesheet" href="//cdn.example.com/other.css">',
    '<link rel="stylesheet" href="../../outside.css">',
    '<link rel="stylesheet" href="../assets/link-escape.css">',
    '<link rel="icon" href="../assets/main.css">',
  ].join("\n");

  const resolved = extractLocalStylesheets(html, join(nested, "page.html"), dist);
  assert.deepEqual(
    resolved.map((p) => p.split("/").pop()),
    ["main.css", "sorane-mark.css", "print.css"],
  );
});

test("runPdfExport exports PDF via sorane-typeset engine", {
  skip: process.platform === "win32" && !process.env.SORANE_TYPESET_BIN,
}, async (t) => {
  const cwd = mkdtempSync(join(tmpdir(), "sorane-pdf-typeset-"));
  t.after(() => rmSync(cwd, { recursive: true, force: true }));
  const originalBin = process.env.SORANE_TYPESET_BIN;
  const mockBin = join(cwd, "sorane-typeset");
  if (!originalBin) {
    writeFileSync(
      mockBin,
      `#!/usr/bin/env node
const assert = require("node:assert/strict");
const { readFileSync, writeFileSync } = require("node:fs");
const args = process.argv.slice(2);
if (args[0] === "--version") {
  process.stdout.write("sorane-typeset 0.1.0\\n");
  process.exit(0);
}
assert.equal(args[0], "--from");
assert.equal(args[1], "html");
assert.ok(args.includes("--auto-fonts"));
assert.ok(args.includes("--pdf-standard"));
assert.ok(args.includes("pdf-ua1"));
const cssArgs = [];
for (let i = 0; i < args.length; i++) {
  if (args[i] === "--extra-css") cssArgs.push(args[i + 1]);
}
assert.ok(cssArgs.some((p) => p.endsWith("main.css")));
assert.ok(cssArgs.some((p) => p.endsWith("print.css")));
const outIdx = args.indexOf("-o");
assert.ok(outIdx >= 0);
const outPath = args[outIdx + 1];
const htmlPath = args[args.length - 1];
assert.ok(readFileSync(htmlPath, "utf8").includes("Hello typeset"));
writeFileSync(outPath, "%PDF-1.7\\n" + "0".repeat(1024) + "\\n%%EOF\\n");
`,
      { mode: 0o700 },
    );
  }
  try {
    mkdirSync(join(cwd, "templates", "default", "assets"), { recursive: true });
    writeFileSync(
      join(cwd, "templates", "default", "assets", "main.css"),
      "body { font-family: sans-serif; }\n",
    );
    writeFileSync(
      join(cwd, "templates", "default", "assets", "print.css"),
      "@page { size: A4; margin: 18mm; }\n",
    );
    mkdirSync(join(cwd, "content"));
    writeFileSync(
      join(cwd, "content", "guide.md"),
      [
        "---",
        "type: article",
        "title: Hello typeset",
        "timestamp: '2026-12-19'",
        "---",
        "",
        "Hello typeset body.",
      ].join("\n"),
    );
    const config = mergeConfig({});
    await runBuild({ cwd, config, clean: true });
    const outPdf = join(cwd, "out", "guide.pdf");
    const result = await runPdfExport({
      cwd,
      config,
      out: outPdf,
      html: "guide.html",
      engine: "typeset",
      typesetBinary: originalBin || mockBin,
      pdfStandard: "pdf-ua1",
    });
    assert.deepEqual(result.files, [outPdf]);
    assert.equal(existsSync(outPdf), true);
    const bytes = readFileSync(outPdf);
    assert.equal(bytes.subarray(0, 5).toString("ascii"), "%PDF-");
  } finally {
    if (!originalBin) delete process.env.SORANE_TYPESET_BIN;
  }
});
