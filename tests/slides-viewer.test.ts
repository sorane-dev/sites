import assert from "node:assert/strict";
import {
  chmodSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import {
  isValidSlideLinkUrl,
  isValidSlideOutPath,
  runBuild,
  validateSlidesViewerConfig,
  type SoraneConfig,
} from "../packages/core/src/index.ts";

const SAMPLE_MARP = `---
title: サンプル計画スライド
lang: ja-JP
marp: true
theme: dads
paginate: true
footer: "サンプルフッター"
---

<!-- _layout: cover -->

# サンプル計画スライド

概要スライドです。

---

<!-- _layout: visual-top -->
<!-- _chart: column "推移" -->

# 指標の推移

| 年 | 値 |
| --- | ---: |
| 2025年 | 100 |
| 2030年 | 150 |

- 増加傾向を示します。

---

<!-- _layout: timeline -->

# 工程

### 短期

基盤整備。

### 中期

全国展開。
`;

function assertStrictCsp(html: string) {
  const lower = html.toLowerCase();
  assert.ok(!lower.includes("<style"), "must not contain <style>");
  assert.ok(!lower.includes(" style="), "must not contain inline style=");
  assert.ok(!lower.includes(" onclick="), "must not contain onclick=");
  for (const part of lower.split("<script").slice(1)) {
    const attrs = part.slice(0, part.indexOf(">"));
    assert.ok(attrs.includes("src="), `inline script forbidden: ${attrs}`);
  }
}

test("isValidSlideLinkUrl and isValidSlideOutPath enforce safe URLs and confined paths", () => {
  assert.equal(isValidSlideLinkUrl("../index.html"), true);
  assert.equal(isValidSlideLinkUrl("media/dads/fonts/noto-sans-jp/index.css"), true);
  assert.equal(isValidSlideLinkUrl("https://docs.sorane.dev/editor?open=x"), true);
  assert.equal(isValidSlideLinkUrl("javascript:alert(1)"), false);
  assert.equal(isValidSlideLinkUrl("http://example.com/"), false);
  assert.equal(isValidSlideLinkUrl("//evil.example/"), false);
  assert.equal(isValidSlideLinkUrl("https://user:pass@example.com/"), false);

  assert.equal(isValidSlideOutPath("slides/index.html"), true);
  assert.equal(isValidSlideOutPath("deck.html"), true);
  assert.equal(isValidSlideOutPath("../evil.html"), false);
  assert.equal(isValidSlideOutPath("/abs/slides.html"), false);
  assert.equal(isValidSlideOutPath("slides/index.txt"), false);
});

test("validateSlidesViewerConfig rejects traversal, duplicates, and unsafe URLs", () => {
  const dir = mkdtempSync(join(tmpdir(), "sorane-slides-val-"));
  try {
    writeFileSync(join(dir, "deck.md"), SAMPLE_MARP, "utf8");
    const findings = validateSlidesViewerConfig({
      cwd: dir,
      config: {
        site: { title: "t", description: "", base_url: "https://example.org", lang: "ja" },
        build: {
          content_dir: "content",
          out_dir: "dist",
          permalink: "{{slug}}.html",
          viewer: {
            slides: {
              decks: [
                {
                  source: "../escape.md",
                  out_path: "../bad.html",
                  edit_href: "javascript:void(0)",
                },
                { source: "deck.md", out_path: "slides/index.html" },
                { source: "deck.md", out_path: "slides/index.html" },
              ],
            },
          },
        },
        fonts: { enabled: false, cache_dir: ".sorane/fonts", skip_key: "noFontEmbedding" },
        search: { index: ".sorane/index.db", webmcp: false, ai_answer: false },
        okf: { default_profile: "sorane-okf/0.3", unknown_type: "error" },
      } as SoraneConfig,
    });
    assert.ok(findings.some((f) => f.message.includes("inside the project")));
    assert.ok(findings.some((f) => f.message.includes("relative .html path")));
    assert.ok(findings.some((f) => f.message.includes("unsafe URL")));
    assert.ok(findings.some((f) => f.message.includes("duplicate")));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

function installMockSlidesRender(dir: string): string {
  const bin = join(dir, "mock-sorane-render.mjs");
  const script = `#!/usr/bin/env node
import { readFileSync } from "node:fs";
const args = process.argv.slice(2);
const argVal = (flag) => {
  const i = args.indexOf(flag);
  return i >= 0 ? args[i + 1] : undefined;
};
const source = readFileSync(0, "utf8");
const cssHref = argVal("--slides-css-href") || "slides.css";
const jsHref = argVal("--slides-js-href") || "slides.js";
const homeHref = argVal("--slides-home-href");
const hasChart = source.includes("_chart:");
const svgB64 = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10"></svg>').toString("base64");
const html = [
  '<!DOCTYPE html><html lang="ja"><head><meta charset="utf-8">',
  '<title>Mock Deck</title>',
  '<link rel="stylesheet" href="' + cssHref + '">',
  '</head><body>',
  homeHref ? '<a href="' + homeHref + '">home</a>' : '',
  source.includes("Inline Deck") ? '<h1>Inline Deck</h1>' : '',
  source.includes("visual-top") ? '<section class="slide" data-layout="visual-top"></section>' : '',
  source.includes("timeline") ? '<section class="slide" data-layout="timeline"></section>' : '',
  hasChart ? '<img src="data:image/svg+xml;base64,' + svgB64 + '" alt="chart">' : '',
  '<script defer src="' + jsHref + '"></script>',
  '</body></html>',
].join("\\n");
process.stdout.write(JSON.stringify({
  title: "Mock Deck",
  lang: "ja",
  slide_count: 3,
  html,
  css: ".slide { display: flex; }",
  js: "/* mock */",
}));
`;
  writeFileSync(bin, script, "utf8");
  chmodSync(bin, 0o755);
  return bin;
}

test("runBuild emits configured slide decks and view: slides pages with Strict-CSP", {
  skip: process.platform === "win32" && !process.env.SORANE_MARKUP_BIN,
}, async () => {
  const dir = mkdtempSync(join(tmpdir(), "sorane-slides-build-"));
  const originalBin = process.env.SORANE_MARKUP_BIN;
  if (!originalBin) {
    process.env.SORANE_MARKUP_BIN = installMockSlidesRender(dir);
  }
  try {
    mkdirSync(join(dir, "content"), { recursive: true });
    mkdirSync(join(dir, "manuscript"), { recursive: true });
    writeFileSync(join(dir, "manuscript/overview.md"), SAMPLE_MARP, "utf8");
    writeFileSync(
      join(dir, "content/index.md"),
      "---\ntype: index\ntitle: Home\ndescription: Home page\n---\n\n[Slides](slides/index.html)\n",
      "utf8",
    );
    writeFileSync(
      join(dir, "content/deck.md"),
      "---\ntype: article\ntitle: Inline Deck\nview: slides\ntimestamp: 2026-07-21T00:00:00Z\ntheme: dads\n---\n\n<!-- _layout: cover -->\n\n# Inline Deck\n\nHello.\n",
      "utf8",
    );

    const result = await runBuild({
      cwd: dir,
      clean: true,
      skipC2pa: true,
      config: {
        site: {
          title: "Slides Test",
          description: "",
          base_url: "https://example.org",
          lang: "ja",
        },
        build: {
          content_dir: "content",
          out_dir: "dist",
          permalink: "{{slug}}.html",
          viewer: {
            slides: {
              decks: [
                {
                  source: "manuscript/overview.md",
                  out_path: "slides/index.html",
                  brand: "テスト",
                  home_href: "../index.html",
                  home_label: "トップ",
                  edit_href:
                    "https://docs.sorane.dev/editor?open=https%3A%2F%2Fexample.org%2Fdeck.md",
                  edit_label: "編集",
                },
              ],
            },
          },
        },
      },
    });
    assert.equal(result.errors, 0);

    const dist = join(dir, "dist");
    const slidesHtml = readFileSync(join(dist, "slides/index.html"), "utf8");
    assertStrictCsp(slidesHtml);
    assert.ok(slidesHtml.includes('href="../assets/slides-viewer/slides.css"'));
    assert.ok(slidesHtml.includes('src="../assets/slides-viewer/slides.js"'));
    assert.ok(slidesHtml.includes('data-layout="visual-top"'));
    assert.ok(slidesHtml.includes('data-layout="timeline"'));
    assert.ok(slidesHtml.includes("data:image/svg+xml;base64,"));
    assert.ok(slidesHtml.includes('href="../index.html"'));

    const inlineHtml = readFileSync(join(dist, "deck.html"), "utf8");
    assertStrictCsp(inlineHtml);
    assert.ok(inlineHtml.includes('href="./assets/slides-viewer/slides.css"'));
    assert.ok(inlineHtml.includes('src="./assets/slides-viewer/slides.js"'));
    assert.ok(inlineHtml.includes("Inline Deck"));

    assert.ok(existsSync(join(dist, "assets/slides-viewer/slides.css")));
    assert.ok(existsSync(join(dist, "assets/slides-viewer/slides.js")));
  } finally {
    if (originalBin === undefined) delete process.env.SORANE_MARKUP_BIN;
    else process.env.SORANE_MARKUP_BIN = originalBin;
    rmSync(dir, { recursive: true, force: true });
  }
});
