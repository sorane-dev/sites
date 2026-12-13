import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { runBuild } from "../packages/core/src/build.ts";
import { DEFAULT_CONFIG, mergeConfig } from "../packages/core/src/config.ts";

test("the static build renders native fences when enabled", {
  skip: !process.env.SORANE_MARKUP_BIN,
}, async () => {
  const cwd = mkdtempSync(join(tmpdir(), "sites-native-fences-"));
  try {
    mkdirSync(join(cwd, "content"));
    writeFileSync(join(cwd, "content", "guide.md"), [
      "---",
      "type: article",
      "title: Check the site",
      "timestamp: '2026-12-13'",
      "---",
      "## Read the observations",
      "",
      '```prompt title="Compare results"',
      "Compare <group> and signature.",
      '```',
      "",
      '```sh',
      "openssl version",
      '```',
      "",
      '```ascii-art alt="Sample header"',
      " 0 1 2 3 4 5 6 7",
      "+-+-+-+-+-+-+-+-+",
      "| Type  | Flags |",
      "+-+-+-+-+-+-+-+-+",
      '```',
    ].join("\n"));
    const config = mergeConfig({
      build: { ...DEFAULT_CONFIG.build, diagrams: { enabled: true, native: true } },
    });
    await runBuild({ cwd, config });
    const native = readFileSync(join(cwd, "dist", "guide.html"), "utf8");
    assert.match(native, /class="prompt-preview"><figcaption>Compare results<\/figcaption>/);
    const escapedPrompt = /Compare (?:&lt;|&#x3C;)group(?:&gt;|>) and signature\./;
    assert.match(native, escapedPrompt);
    assert.match(native, /openssl version/);
    assert.match(native, /alt="Sample header"/);
    assert.match(native, /data:image\/svg\+xml;base64,/);
    assert.doesNotMatch(native, /sorane-native-fence-/);
    assert.match(native, /id="read-the-observations"/);

    await runBuild({ cwd, clean: true, config: {} });
    const standard = readFileSync(join(cwd, "dist", "guide.html"), "utf8");
    assert.doesNotMatch(standard, /class="prompt-preview"|data:image\/svg\+xml;base64,/);
    assert.match(standard, escapedPrompt);
  } finally {
    rmSync(cwd, { recursive: true, force: true });
  }
});
