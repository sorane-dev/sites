import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { mergeConfig, runBuild } from "../packages/core/src/index.ts";
import { TopicIndex } from "../packages/core/src/render/topics.ts";

const topics = {
  tls: { title: "TLS", group: "Protocol", archive_tag: "Transport", aliases: ["transport"] },
  signatures: { title: "署名" },
};

test("topics reject collisions, unsafe IDs and ambiguous aliases", () => {
  for (const id of ["index", "../test", "bad/slug", "TLS", ""]) {
    assert.throws(() => new TopicIndex({ [id]: { title: "Test" } }), /Invalid topic/);
  }
  assert.throws(() => new TopicIndex({ ...topics, other: { title: "ＴＬＳ" } }), /Ambiguous/);
  assert.throws(() => new TopicIndex({ ...topics, other: { title: "transport" } }), /Ambiguous/);
});

test("topic pages, section backlinks and the search index agree for all four types", async (t) => {
  const cwd = mkdtempSync(join(tmpdir(), "sorane-topics-"));
  t.after(() => rmSync(cwd, { recursive: true, force: true }));
  mkdirSync(join(cwd, "content"));
  const add = (slug: string, meta: string, text: string) =>
    writeFileSync(
      join(cwd, "content", slug + ".md"),
      "---\nprofile: sorane-okf/0.3\n" + meta + "\n---\n\n" + text + "\n",
    );
  add("index", "type: index\ntitle: Welcome", "");
  add(
    "a",
    "type: article\ntitle: A & B\ntags: [Transport, tls]",
    "An article on a particular subject.",
  );
  add("secret", "type: article\ntitle: Secret\ntags: [TLS]\ndraft: true", "Not published.");
  add(
    "term",
    "type: glossary-term\ntitle: Protocol\nterm_id: protocol\ntags: [ＴＬＳ]",
    "A glossary definition.",
  );
  add(
    "faq",
    "type: faq\ntitle: FAQ\nsection_tags: { first: [tls], second: [署名] }",
    "## Question A {#first}\n\nFirst answer.\n\n## Question B {#second}\n\nAnother answer.",
  );
  add(
    "refs",
    "type: reference\ntitle: Reference\nsection_tags: { rfc: [tls], spec: [signatures] }",
    "## Standards\n\n## RFC & Guide {#rfc}\n\n[Source](https://example.org/rfc)\n\n## Other {#spec}\n\nAnother source.",
  );
  add("search", "type: article\ntitle: Search\nview: search", "");
  const base = mergeConfig();
  const config = mergeConfig({
    site: { ...base.site, lang: "ja" },
    build: {
      ...base.build,
      topics,
      blog: { tags: true },
      permalink: "pages/{{slug}}.html",
      outputs: { faq_data: true },
    },
    search: { webmcp: { read_page: true } },
  });
  const read = (name: string) => readFileSync(join(cwd, "dist", name), "utf8");
  const build = () => runBuild({ cwd, config, clean: true });
  await build();
  const page = read("topics/tls.html");
  assert.match(read("tag/transport.html"), /pages\/a.html/);
  assert.match(read("glossary/terms/index.html"), /topics\/tls.html#glossary-term/);
  assert.match(read("topics/index.html"), /<h2>Protocol/);
  assert.match(read("topics/index.html"), /TLS \(4\)/);
  assert.equal(page.split('href="../pages/a.html"').length, 2);
  assert.match(page, /A &amp; B/);
  assert.match(page, /href="..\/pages\/faq.html#first"/);
  assert.match(page, /href="..\/pages\/refs.html#rfc"/);
  assert.match(page, /href="..\/pages\/term.html"/);
  assert.doesNotMatch(page, /secret|second|#spec/i);
  for (const slug of ["a", "faq", "refs", "term"])
    assert.match(read("pages/" + slug + ".html"), /href="..\/topics\/tls.html"/);
  const refs = read("pages/refs.html");
  assert.match(refs, /id="rfc"><h2>RFC &amp; Guide/);
  assert.match(refs, /href="https:\/\/example.org\/rfc"/);
  assert.doesNotMatch(refs, /\{#rfc\}/);
  assert.doesNotMatch(read("data/faq.json"), /tls|署名/i);
  const { chunks } = JSON.parse(read("assets/search-index.json"));
  for (const slug of ["first", "second", "rfc", "spec"]) {
    const row = chunks.find((c: { heading_slug: string }) => c.heading_slug === slug);
    assert.deepEqual(
      row.tags.split(",").sort(),
      ["first", "rfc"].includes(slug) ? ["tls"] : ["signatures", "署名"],
    );
  }
  const { pages } = JSON.parse(read("assets/webmcp-content.json"));
  const refsPage = pages.find((p: { url: string }) => p.url === "pages/refs.html");
  assert.deepEqual(refsPage.sections.find((s: { id: string }) => s.id === "rfc").tags, ["tls"]);
  add("a", "type: article\ntitle: New\ntags: [typo]", "Example");
  await assert.rejects(build, /Unknown topic.*typo/);
  add("a", "type: faq\ntitle: New\nsection_tags: { old: [tls] }", "## Moved {#new}\n\nExample.");
  await assert.rejects(build, /section_tags anchor/);
  add(
    "a",
    "type: faq\ntitle: New\nsection_tags: { old: [tls] }",
    "## One {#old}\n\nA\n\n## Two {#old}\n\nB",
  );
  await assert.rejects(build, /duplicate section_tags/);
});
