import assert from "node:assert/strict";
import { existsSync, mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import Database from "better-sqlite3";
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
  assert.deepEqual(data.entries, [
    {
      page: '=Published "guide"',
      question: "When?",
      answer: "The answer.",
      answer_markdown: "The answer.",
      url: "https://example.test/guide/public.html#%E5%8F%97%E4%BB%98",
      lang: "ja",
      updated: "2026-12-08",
    },
  ]);
  assert.match(data.version, /^[a-f0-9]{12}$/);
  assert.match(
    readFileSync(join(root, "dist", "data", "faq.csv"), "utf8"),
    /"'=Published ""guide"""/,
  );
  await runBuild({ cwd: root, config, clean: true, includeDrafts: true });
  assert.ok(!existsSync(jsonPath));
  assert.ok(existsSync(join(root, "dist", "draft.html")));
});

test("FAQ optional metadata emits in faq.json while procedure and portal build into site.okfc", async (t) => {
  const root = mkdtempSync(join(tmpdir(), "sorane-faq-meta-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const content = join(root, "content");
  mkdirSync(content);
  writeFileSync(join(content, "index.md"), "---\ntype: index\ntitle: Portal\n---\n\nHome.\n");
  writeFileSync(
    join(content, "single-faq.md"),
    [
      "---",
      "type: faq",
      'title: "Single FAQ"',
      "profile: sorane-okf/0.3",
      "id: faq-join",
      "category: onboarding",
      'keywords: ["参加", "  ", "GitHub"]',
      'related_procedure_ids: ["sorane-contributor-onboarding-v1"]',
      "sources:",
      '  - resource: "docs/architecture.md"',
      '    title: "Architecture"',
      '  - resource: "docs/adr/0003.md"',
      'updated: "2026-12-30"',
      "---",
      "",
      "## How to join?",
      "",
      "Use **bold**, `code`, and [docs](https://example.test/docs).",
      "",
    ].join("\n"),
  );
  writeFileSync(
    join(content, "multi-faq.md"),
    [
      "---",
      "type: faq",
      'title: "Multi FAQ"',
      "profile: sorane-okf/0.3",
      "id: faq-multi",
      'updated: "2026-12-30"',
      "---",
      "",
      "## Q1 {#first}",
      "",
      "Answer one.",
      "",
      "## Q2",
      "",
      "Answer two.",
      "",
    ].join("\n"),
  );
  writeFileSync(
    join(content, "onboarding-proc.md"),
    [
      "---",
      "type: procedure",
      'title: "Contributor Onboarding"',
      "profile: sorane-okf/0.3",
      "schema: sorane.procedure.template.v1",
      "---",
      "",
      "Procedure body for okfc packing.",
      "",
    ].join("\n"),
  );
  writeFileSync(
    join(content, "onboarding-portal.md"),
    [
      "---",
      "type: portal",
      'title: "Onboarding Portal"',
      "profile: sorane-okf/0.3",
      "---",
      "",
      '{"schema":"sorane.procedure.portal.v1","portal_id":"sorane-onboarding"}',
      "",
    ].join("\n"),
  );

  const base = mergeConfig();
  const config = mergeConfig({
    site: { ...base.site, base_url: "https://example.test/site/" },
    build: { ...base.build, outputs: { faq_data: true, okfc: true } },
  });
  await runBuild({ cwd: root, config, clean: true });

  const faqJson = JSON.parse(readFileSync(join(root, "dist", "data", "faq.json"), "utf8"));
  const singleEntry = faqJson.entries.find(
    (e: { question: string }) => e.question === "How to join?",
  );
  assert.deepEqual(singleEntry, {
    id: "faq-join",
    page: "Single FAQ",
    question: "How to join?",
    answer: "Use bold, code, and docs.",
    answer_markdown: "Use **bold**, `code`, and [docs](https://example.test/docs).",
    url: "https://example.test/site/single-faq.html",
    lang: "ja",
    updated: "2026-12-30",
    keywords: ["参加", "GitHub"],
    category: "onboarding",
    related_procedure_ids: ["sorane-contributor-onboarding-v1"],
    sources: [
      { resource: "docs/architecture.md", title: "Architecture" },
      { resource: "docs/adr/0003.md" },
    ],
  });
  const q1 = faqJson.entries.find((e: { question: string }) => e.question === "Q1");
  const q2 = faqJson.entries.find((e: { question: string }) => e.question === "Q2");
  assert.equal(q1.id, "faq-multi-first");
  assert.equal(q2.id, "faq-multi-2");
  assert.equal("keywords" in q1, false);
  assert.equal("category" in q1, false);
  assert.equal("related_procedure_ids" in q1, false);
  assert.equal("sources" in q1, false);

  const csvHeader = readFileSync(join(root, "dist", "data", "faq.csv"), "utf8").split(/\r?\n/)[0];
  assert.equal(csvHeader, "page,question,answer,url,lang,updated");

  const okfcPath = join(root, "dist", "okf", "site.okfc");
  assert.ok(existsSync(okfcPath));
  const db = new Database(okfcPath, { readonly: true });
  try {
    const contentSha = db
      .prepare("SELECT value FROM okfc_meta WHERE key = ?")
      .pluck()
      .get("sorane.content_sha256");
    assert.match(String(contentSha), /^[a-f0-9]{64}$/);
    const rows = db
      .prepare(
        "SELECT type, body_format FROM concepts WHERE type IN ('procedure', 'portal') ORDER BY type",
      )
      .all();
    assert.deepEqual(rows, [
      { type: "portal", body_format: "json" },
      { type: "procedure", body_format: "procedure-md" },
    ]);
  } finally {
    db.close();
  }
});
