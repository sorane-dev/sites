import assert from "node:assert/strict";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { runBuild } from "../packages/core/src/build/build.ts";
import { mergeConfig } from "../packages/core/src/config/config.ts";

test("build.outputs.ai_markdown emits .ai.md alongside intact OKF .md", {
  skip: process.platform === "win32" && !process.env.SORANE_MARKUP_BIN,
}, async (t) => {
  const cwd = mkdtempSync(join(tmpdir(), "sorane-ai-md-"));
  t.after(() => rmSync(cwd, { recursive: true, force: true }));
  const originalBin = process.env.SORANE_MARKUP_BIN;
  if (!originalBin) {
    const mock = join(cwd, "sorane-render");
    writeFileSync(
      mock,
      `#!/usr/bin/env node
const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
assert.deepEqual(process.argv.slice(2), ["--no-config", "--ai-markdown", "-"]);
const input = readFileSync(0, "utf8");
assert.match(input, /---/);
const stripped = input.replace(/^---[\\s\\S]*?---\\s*/, "");
process.stdout.write("# Expanded\\n\\n" + stripped.trim() + "\\n");
`,
      { mode: 0o700 },
    );
    process.env.SORANE_MARKUP_BIN = mock;
  }
  try {
    mkdirSync(join(cwd, "content"));
    writeFileSync(
      join(cwd, "content", "guide.md"),
      [
        "---",
        "type: article",
        "title: AI Guide",
        "timestamp: '2026-12-19'",
        "---",
        "",
        "## Overview",
        "",
        "Machine-readable summary body.",
      ].join("\n"),
    );

    const config = mergeConfig({
      build: {
        ...mergeConfig({}).build,
        outputs: { md_alternate: true, ai_markdown: true },
      },
    });
    await runBuild({ cwd, config, clean: true });
    const rawMd = readFileSync(join(cwd, "dist", "guide.md"), "utf8");
    const aiMd = readFileSync(join(cwd, "dist", "guide.ai.md"), "utf8");
    assert.match(rawMd, /^---\n/);
    assert.match(rawMd, /title: AI Guide/);
    assert.doesNotMatch(aiMd, /^---\n/);
    assert.match(aiMd, /Machine-readable summary body\./);

    const disabledConfig = mergeConfig({
      build: {
        ...mergeConfig({}).build,
        outputs: { md_alternate: true, ai_markdown: false },
      },
    });
    await runBuild({ cwd, config: disabledConfig, clean: true });
    assert.equal(existsSync(join(cwd, "dist", "guide.md")), true);
    assert.equal(existsSync(join(cwd, "dist", "guide.ai.md")), false);
  } finally {
    if (!originalBin) delete process.env.SORANE_MARKUP_BIN;
  }
});
