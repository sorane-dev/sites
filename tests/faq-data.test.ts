import assert from "node:assert/strict";
import { existsSync, mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { mergeConfig, runBuild } from "../packages/core/src/index.ts";

test("FAQ data follows published FAQ pages, keeps their links and escapes CSV cells", async (t) => {
  const root = mkdtempSync(join(tmpdir(), "sorane-faq-data-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const content = join(root, "content");
  mkdirSync(content);
  writeFileSync(join(content, "index.md"), "---\ntype: index\ntitle: Guide\n---\n\nWelcome.\n");
  const faq = (title: string, draft = false) =>
    `---\ntype: faq\ntitle: ${JSON.stringify(title)}\nprofile: sorane-okf/0.3\nupdated: "2026-12-08"\ndraft: ${draft}\n---\n\n## When? {#受付}\n\nThe answer.\n`;
  writeFileSync(join(content, "public.md"), faq('=Published "guide"'));
  writeFileSync(join(content, "draft.md"), faq("Private draft", true));
  const base = mergeConfig();
  const config = mergeConfig({
    site: { ...base.site, base_url: "https://example.test/guide/" },
    build: { ...base.build, outputs: { faq_data: true } },
  });
  const jsonPath = join(root, "dist", "data", "faq.json");
  await runBuild({ cwd: root, config, clean: true });
  const data = JSON.parse(readFileSync(jsonPath, "utf8"));
  assert.deepEqual(data.entries, [{
    page: '=Published "guide"', question: "When?", answer: "The answer.",
    url: "https://example.test/guide/public.html#%E5%8F%97%E4%BB%98",
    lang: "ja", updated: "2026-12-08",
  }]);
  assert.match(data.version, /^[a-f0-9]{12}$/);
  assert.match(readFileSync(join(root, "dist", "data", "faq.csv"), "utf8"), /"'=Published ""guide"""/);
  await runBuild({ cwd: root, config, clean: true, includeDrafts: true });
  assert.ok(!existsSync(jsonPath));
  assert.ok(existsSync(join(root, "dist", "draft.html")));
});
