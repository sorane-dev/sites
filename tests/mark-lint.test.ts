import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { mergeConfig } from "../packages/core/src/config/config.ts";
import { validateSiteContent } from "../packages/core/src/validate/validate-site.ts";

function installMockLintBinary(cwd: string): string {
  const binary = join(cwd, "sorane-render");
  writeFileSync(
    binary,
    `#!/usr/bin/env node
const args = process.argv.slice(2);
if (args.includes("--verify-decisions-json")) {
  process.stdout.write(JSON.stringify({ ok: false, tables: [] }));
  process.exit(1);
}
if (!args.includes("--no-config") || !args.includes("--lint-json")) {
  process.stderr.write("unexpected args: " + JSON.stringify(args));
  process.exit(2);
}
const hasGov = args.includes("--lint-profile") && args[args.indexOf("--lint-profile") + 1] === "gov-accessible";
const fileArgs = args.filter((a) => a.endsWith(".md"));
if (fileArgs.length === 1) {
  process.stdout.write(JSON.stringify({
    issues: [{
      rule: hasGov ? "normative-ambiguity" : "broken-fragment-link",
      severity: "error",
      start: 0,
      end: 5,
      line: 5,
      column: 1,
      message: "mock lint issue",
    }],
    summary: { errors: 1, warnings: 0, infos: 0 },
  }));
  process.exit(1);
}
process.stdout.write(JSON.stringify({
  files: fileArgs.map((p, idx) => ({
    path: p,
    issues: idx === 0 ? [{
      rule: hasGov ? "normative-ambiguity" : "draft-marker",
      severity: "warning",
      start: 0,
      end: 4,
      line: 6,
      column: 1,
      message: "mock batch warning",
    }] : [],
    summary: { errors: 0, warnings: idx === 0 ? 1 : 0, infos: 0 },
  })),
  summary: { files: fileArgs.length, errors: 0, warnings: 1, infos: 0 },
}));
`,
    { mode: 0o700 },
  );
  return binary;
}

test("validateSiteContent integrates opt-in soraneMark --lint-json (single file, exit code 1)", {
  skip: process.platform === "win32" && !process.env.SORANE_MARKUP_BIN,
}, (t) => {
  const cwd = mkdtempSync(join(tmpdir(), "sorane-mark-lint-single-"));
  t.after(() => rmSync(cwd, { recursive: true, force: true }));
  const originalBin = process.env.SORANE_MARKUP_BIN;
  if (!originalBin) {
    process.env.SORANE_MARKUP_BIN = installMockLintBinary(cwd);
  }
  try {
    mkdirSync(join(cwd, "content"));
    writeFileSync(
      join(cwd, "content", "guide.md"),
      [
        "---",
        "type: article",
        "title: Guide",
        "timestamp: '2026-12-19'",
        "---",
        "",
        "Check [missing](#does-not-exist).",
        "",
        "原則として適宜対応するものとする。",
      ].join("\n"),
    );

    const config = mergeConfig({});
    const warnReport = validateSiteContent(cwd, config, {
      markLint: { enabled: true, profile: "gov-accessible" },
    });
    assert.equal(warnReport.ok, true);
    const findings = warnReport.files
      .flatMap((f) => f.findings)
      .filter((f) => f.category === "mark");
    assert.ok(findings.length > 0);
    assert.ok(findings.every((f) => f.severity === "warning"));

    const standardsReport = validateSiteContent(cwd, config, {
      markLint: { enabled: true, profile: "standards" },
    });
    assert.equal(standardsReport.ok, true);

    if (!originalBin) {
      const errReport = validateSiteContent(cwd, config, {
        markLint: { enabled: true, profile: "gov-accessible", fail_on_errors: true },
      });
      assert.equal(errReport.ok, false);
      assert.ok(errReport.error_count >= 1);
    }
  } finally {
    if (!originalBin) delete process.env.SORANE_MARKUP_BIN;
  }
});

test("validateSiteContent integrates soraneMark --lint-json for multiple files", {
  skip: process.platform === "win32" && !process.env.SORANE_MARKUP_BIN,
}, (t) => {
  const cwd = mkdtempSync(join(tmpdir(), "sorane-mark-lint-batch-"));
  t.after(() => rmSync(cwd, { recursive: true, force: true }));
  const originalBin = process.env.SORANE_MARKUP_BIN;
  if (!originalBin) {
    process.env.SORANE_MARKUP_BIN = installMockLintBinary(cwd);
  }
  try {
    mkdirSync(join(cwd, "content"));
    writeFileSync(
      join(cwd, "content", "a.md"),
      [
        "---",
        "type: article",
        "title: Page A",
        "timestamp: '2026-12-19'",
        "---",
        "",
        "TODO: finish this section.",
      ].join("\n"),
    );
    writeFileSync(
      join(cwd, "content", "b.md"),
      [
        "---",
        "type: article",
        "title: Page B",
        "timestamp: '2026-12-19'",
        "---",
        "",
        "Clean published content.",
      ].join("\n"),
    );

    const config = mergeConfig({
      build: {
        ...mergeConfig({}).build,
        quality: { mark_lint: { enabled: true, profile: "gov-accessible" } },
      },
    });
    const report = validateSiteContent(cwd, config);
    const markFindings = report.files
      .flatMap((f) => f.findings)
      .filter((f) => f.category === "mark");
    assert.ok(markFindings.length >= 1);
  } finally {
    if (!originalBin) delete process.env.SORANE_MARKUP_BIN;
  }
});
