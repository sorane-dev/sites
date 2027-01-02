import assert from "node:assert/strict";
import { existsSync, mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { gunzipSync } from "node:zlib";
import { mergeConfig, runBuild } from "../packages/core/src/index.ts";

test("published links reach individual definitions and return to the matching FAQ section", async (t) => {
  const cwd = mkdtempSync(join(tmpdir(), "sorane-terms-"));
  t.after(() => rmSync(cwd, { recursive: true, force: true }));
  mkdirSync(join(cwd, "content", "terms"), { recursive: true });
  const add = (file: string, frontmatter: string, body: string) =>
    writeFileSync(
      join(cwd, "content", file),
      `---\nprofile: sorane-okf/0.3\n${frontmatter}\n---\n\n${body}\n`,
    );
  const term = (id: string) => `type: glossary-term
title: ${id}
term_id: ${id}
inDefinedTermSet: glossary/terms/index.html
digitalSourceType: trainedAlgorithmicMedia
sources:
  - resource: https://example.org/standard
    title: A & B`;
  add("terms/kem.md", term("kem"), "Key encapsulation.");
  add("ml-kem.md", term("ml-kem"), "A [KEM](/terms/kem.md#kem).");
  add("terms/暗号.md", term("crypto"), "A [KEM](kem.md).");
  add("secret.md", term("secret") + "\ndraft: true", "[KEM](terms/kem.md)");
  add(
    "faq.md",
    "type: faq\ntitle: FAQ",
    [
      "## What & why? {#purpose}",
      "[KEM](terms/kem.md) and [again](terms/kem.md).",
      "## How? {#how}",
      "[[term:kem]]",
      "## Code? {#code}",
      "`[[term:kem]]` and `[KEM](terms/kem.md)`",
    ].join("\n\n"),
  );
  const base = mergeConfig();
  const config = mergeConfig({
    site: { ...base.site, base_url: "https://example.org/docs", lang: "en" },
    build: {
      ...base.build,
      permalink: "pages/{{slug}}.html",
      outputs: { glossary_bundle: true, okf_bundle: true },
    },
  });
  const read = (file: string) => readFileSync(join(cwd, "dist", file), "utf8");
  const bundle = join(cwd, "dist", "okf", "glossary.tar.gz");
  await runBuild({ cwd, config, clean: true });
  const page = read("pages/kem.html");
  assert.match(page, /href="faq.html#purpose">What &amp; why\?/);
  assert.equal(page.split('href="faq.html#purpose"').length, 2);
  assert.match(page, /href="faq.html#how"/);
  assert.match(page, /href="ml-kem.html"/);
  assert.doesNotMatch(page, /#code|secret/);
  assert.match(page, /href="https:\/\/example.org\/standard"[^>]*>A &amp; B/);
  assert.match(page, /class="ai-disclosure /);
  assert.match(page, /href="\.\.\/glossary\/terms\/index.html">Glossary/);
  assert.match(
    page,
    /"inDefinedTermSet":\{"@type":"DefinedTermSet","url":"https:\/\/example.org\/docs\/glossary\/terms\/index.html"/,
  );
  assert.match(read("pages/ml-kem.html"), /href="kem.html#kem"/);
  const faq = read("pages/faq.html");
  assert.match(faq, /href="kem.html">KEM/);
  assert.match(faq, /href="(?:\.\.\/pages\/)?kem.html" class="glossary-term-link"/);
  const index = read("glossary/terms/index.html");
  assert.match(index, /"@type":"DefinedTermSet"/);
  assert.match(index, /"@id":"https:\/\/example.org\/docs\/pages\/kem.html#kem"/);
  assert.doesNotMatch(index, /glossary-term-index-parent|secret/);
  assert.match(index, /href="\.\.\/\.\.\/okf\/glossary.tar.gz"/);
  const archive = gunzipSync(readFileSync(bundle)).toString();
  assert.match(archive, /glossary-term\/kem.md/);
  assert.match(archive, /\[KEM\]\(kem.md#kem\)/);
  assert.doesNotMatch(archive, /secret|faq.md/);
  assert.ok(archive.includes("glossary-term/暗号.md"));
  const full = gunzipSync(readFileSync(join(cwd, "dist/okf/bundle.tar.gz"))).toString();
  assert.ok(full.includes("[KEM](../glossary-term/kem.md)"));
  assert.ok(full.includes("glossary-term/暗号.md"));
  await runBuild({ cwd, config, clean: true, includeDrafts: true });
  assert.ok(!existsSync(bundle));
  assert.doesNotMatch(read("glossary/terms/index.html"), /glossary.tar.gz/);
  await runBuild({ cwd, config: base, clean: true });
  assert.ok(!existsSync(bundle));
});
