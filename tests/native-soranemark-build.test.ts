import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { runBuild } from "../packages/core/src/build.ts";
import { DEFAULT_CONFIG, mergeConfig } from "../packages/core/src/config.ts";

test("the static build renders native fences when enabled", {
  skip: process.platform === "win32" && !process.env.SORANE_MARKUP_BIN,
}, async () => {
  const cwd = mkdtempSync(join(tmpdir(), "sites-native-fences-"));
  const originalBinary = process.env.SORANE_MARKUP_BIN;
  try {
    if (!originalBinary) {
      // The ordinary Node test job has no Rust binary. The integration job
      // exercises the same assertions with the pinned soraneMark executable.
      const binary = join(cwd, "sorane-render");
      writeFileSync(binary, `#!/usr/bin/env node
const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
assert.deepEqual(process.argv.slice(2), ["--fences-json", "-"]);
const fences = JSON.parse(readFileSync(0, "utf8"));
const svg = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="8" height="8"/>').toString("base64");
process.stdout.write(JSON.stringify(fences.map(({ info, source }) => {
  if (info === 'prompt title="Compare results"') {
    assert.equal(source, "Compare <group> and signature.");
    return { html: '<figure class="prompt-preview"><figcaption>Compare results</figcaption><pre><code>Compare &lt;group&gt; and signature.</code></pre></figure>', error: null };
  }
  if (info === 'ascii-art alt="Sample header"') {
    assert.match(source, /Flags/);
    return { html: '<figure><img alt="Sample header" src="data:image/svg+xml;base64,' + svg + '"></figure>', error: null };
  }
  return { html: null, error: null };
})));
`, { mode: 0o700 });
      process.env.SORANE_MARKUP_BIN = binary;
    }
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
    if (!originalBinary) delete process.env.SORANE_MARKUP_BIN;
    rmSync(cwd, { recursive: true, force: true });
  }
});
