import assert from "node:assert/strict";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { describe, expect, test } from "./_expect.ts";
import {
  extractChapterHeadings,
  extractDocumentInnerHtml,
  extractHtmlLang,
  extractHtmlTitle,
  extractJsonLdScripts,
  extractLinkedStylesheets,
  extractMetaContent,
  extractSearchChunksFromChapter,
  renderWebPubReaderBody,
  sanitizePublicationMountPath,
} from "../packages/core/src/publications/webpub-reader.ts";
import { runBuild } from "../packages/core/src/build/build.ts";
import { mergeConfig } from "../packages/core/src/config/config.ts";

function createSampleWebPubBundle(bundleDir: string): void {
  mkdirSync(join(bundleDir, "foundations/chapters"), { recursive: true });
  mkdirSync(join(bundleDir, "engineering/chapters"), { recursive: true });
  mkdirSync(join(bundleDir, "slides"), { recursive: true });

  writeFileSync(
    join(bundleDir, "publication.json"),
    JSON.stringify(
      {
        "@context": ["https://schema.org", "https://www.w3.org/ns/pub-context"],
        type: "Book",
        name: "AI-Driven Secure-by-Design Guidelines",
        inLanguage: "en",
        readingOrder: [
          { url: "toc.html", name: "Table of Contents", rel: "contents" },
          {
            url: "foundations/chapters/01-threat-model.html",
            name: "Chapter 1. Threat Model",
          },
          {
            url: "engineering/chapters/02-secure-coding.html",
            name: "Chapter 2. Secure Coding",
          },
        ],
      },
      null,
      2,
    ),
    "utf8",
  );
  writeFileSync(
    join(bundleDir, "spec-ir.json"),
    JSON.stringify({
      schema_version: 1,
      suite_id: "SORANE-SEC-GL",
      title: "AI-Driven Secure-by-Design Guidelines",
      version: "0.1.0-draft",
    }),
    "utf8",
  );
  writeFileSync(join(bundleDir, "sorane-mark.css"), ".sorane-lead { color: #00118f; }\n", "utf8");
  writeFileSync(join(bundleDir, "sorane-security-standard.pdf"), "%PDF-1.7\n", "utf8");
  writeFileSync(join(bundleDir, "sorane-security-standard.epub"), "PK\x03\x04", "utf8");
  writeFileSync(
    join(bundleDir, "slides/index.html"),
    "<!doctype html><html><body>Slide 1</body></html>",
    "utf8",
  );
  writeFileSync(
    join(bundleDir, "toc.html"),
    `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>Table of Contents</title>
<link rel="stylesheet" href="sorane-mark.css">
</head>
<body>
<main class="sorane-document">
<nav id="toc"><ol>
<li class="toc-level-1"><a href="foundations/chapters/01-threat-model.html">Chapter 1. Threat Model</a></li>
<li class="toc-level-1"><a href="engineering/chapters/02-secure-coding.html">Chapter 2. Secure Coding</a></li>
</ol></nav>
</main>
</body>
</html>`,
    "utf8",
  );
  writeFileSync(
    join(bundleDir, "foundations/chapters/01-threat-model.html"),
    `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="description" content="Threat model and ML-DSA hybrid crypto baseline.">
<meta name="sorane.doc-status" content="draft">
<meta name="sorane.classification" content="TLP:CLEAR">
<meta name="dcterms.issued" content="2026-12-30">
<title>Chapter 1. Threat Model</title>
<script type="application/ld+json">{"@context":"https://schema.org","@type":"TechArticle","name":"Chapter 1"}</script>
<link rel="stylesheet" href="../../sorane-mark.css">
</head>
<body>
<a class="sorane-skip-link" href="#sorane-main-content">Skip</a>
<main class="sorane-document">
<div id="sorane-main-content" tabindex="-1"></div>
<div class="sorane-theme-abc">
<h1 id="ch1">Chapter 1. Threat Model</h1>
<p>Zero-upload local processing principle.</p>
<h2 id="s1-1">1.1 Trust Boundaries</h2>
<p>Every artifact MUST be verified with ML-DSA-65 hybrid signatures.</p>
<h3 id="s1-1-1">1.1.1 Strict CSP Isolation</h3>
<p>No unsafe-inline scripts.</p>
<h2 id="s1-2">1.2 Conformance Tiers</h2>
<p>Tier 1, Tier 2, and Tier 3 criteria.</p>
<script>alert("strip-me")</script>
</div>
</main>
</body>
</html>`,
    "utf8",
  );
  writeFileSync(
    join(bundleDir, "engineering/chapters/02-secure-coding.html"),
    `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>Chapter 2. Secure Coding</title>
<link rel="stylesheet" href="../../sorane-mark.css">
</head>
<body>
<main class="sorane-document">
<h1 id="ch2">Chapter 2. Secure Coding</h1>
<p>Memory safety with forbid(unsafe_code) across Rust crates.</p>
</main>
</body>
</html>`,
    "utf8",
  );
}

describe("webpub-reader parsing & sanitization helpers", () => {
  test("sanitizePublicationMountPath validates mount paths", () => {
    expect(sanitizePublicationMountPath("/security/")).toBe("security");
    expect(sanitizePublicationMountPath("docs/manual")).toBe("docs/manual");
    assert.throws(() => sanitizePublicationMountPath("../escape"), /unsafe publication mount_path/);
    assert.throws(() => sanitizePublicationMountPath(""), /unsafe publication mount_path/);
  });

  test("extracts HTML metadata, stylesheets, JSON-LD, inner HTML (stripping inline script), headings, and search chunks", () => {
    const html = `<!doctype html><html lang="ja"><head>
      <meta content="概要 &amp; 解説" name="description">
      <title>第1章 概要</title>
      <link rel="stylesheet" href="../../sorane-mark.css">
      <link rel="stylesheet" href="javascript:alert(1)">
      <script type="application/ld+json">{"@type":"TechArticle"}</script>
    </head><body>
      <main class="sorane-document">
        <a class="sorane-skip-link" href="#sorane-main-content">Skip</a>
        <div id="sorane-main-content"></div>
        <h2 id="sec-1">1.1 はじめに #</h2><p>本文1</p>
        <table><thead><tr><th>ID</th></tr></thead><tbody><tr><td>T-01</td></tr></tbody></table>
        <h3 id="sec-1-1">1.1.1 詳細</h3><p>本文2</p>
        <script>evil()</script>
      </main>
    </body></html>`;
    expect(extractHtmlLang(html)).toBe("ja");
    expect(extractHtmlTitle(html)).toBe("第1章 概要");
    expect(extractMetaContent(html, "description")).toBe("概要 & 解説");
    expect(extractLinkedStylesheets(html)).toEqual(["../../sorane-mark.css"]);
    expect(extractJsonLdScripts(html).length).toBe(1);

    const inner = extractDocumentInnerHtml(html);
    expect(inner).not.toContain("evil()");
    expect(inner).not.toContain("sorane-skip-link");
    expect(inner).toContain('<div class="book-table-scroll"><table>');
    expect(extractChapterHeadings(inner)).toEqual([
      { depth: 2, id: "sec-1", text: "1.1 はじめに" },
      { depth: 3, id: "sec-1-1", text: "1.1.1 詳細" },
    ]);

    const chunks = extractSearchChunksFromChapter({
      pubId: "security",
      pubCode: "SORANE-SEC-GL",
      mountPath: "security",
      relUrl: "foundations/chapters/01.html",
      title: "第1章 概要",
      innerHtml: inner,
      lang: "ja",
      timestamp: "2026-12-30",
    });
    expect(chunks.length).toBe(1);
    expect(chunks[0]?.headingSlug).toBe("sec-1");
    expect(chunks[0]?.tags).toBe("security,sorane-sec-gl");
  });

  test("renderWebPubReaderBody renders 3-column layout in ja and en with badges, editions, parts, right TOC, and prev/next pager", () => {
    const readingOrder = [
      {
        relUrl: "toc.html",
        title: "目次",
        partId: "_contents",
        partTitle: "目次・案内",
        isContents: true,
      },
      {
        relUrl: "foundations/01.html",
        title: "第1章",
        partId: "foundations",
        partTitle: "基礎・原則",
      },
      {
        relUrl: "engineering/02.html",
        title: "第2章",
        partId: "engineering",
        partTitle: "システム構築・実装",
      },
    ];
    const html = renderWebPubReaderBody({
      mountPath: "security",
      pubTitle: "セキュリティガイドライン",
      code: "SORANE-SEC-GL",
      version: "0.1.0-draft",
      status: "draft",
      tlp: "CLEAR",
      landingHref: "/security.html",
      current: readingOrder[1]!,
      readingOrder,
      headings: [
        { depth: 2, id: "h1", text: "節 1" },
        { depth: 3, id: "h1-1", text: "項 1.1" },
      ],
      editions: [
        { label: "PDF", href: "standard.pdf", format: "PDF/A-3b" },
        { label: "Slides", href: "slides/", format: "HTML" },
      ],
      innerHtml: '<h2 id="h1">節 1</h2><p>内容</p>',
      lang: "ja",
    });
    expect(html).toContain('class="book-reader"');
    expect(html).toContain('class="book-topbar"');
    expect(html).toContain('class="book-shell"');
    expect(html).toContain('class="book-sidebar"');
    expect(html).toContain('class="book-toc-rail"');
    expect(html).toContain('class="docs-pager book-pager"');
    expect(html).toContain("SORANE-SEC-GL");
    expect(html).toContain("DRAFT v0.1.0-draft");
    expect(html).toContain("TLP:CLEAR");
    expect(html).toContain("概要へ戻る");
    expect(html).toContain("この章の目次");
    expect(html).toContain("前の章");
    expect(html).toContain("次の章");
    expect(html).toContain("../standard.pdf");
    expect(html).toContain("../slides/");
  });
});

describe("runBuild with build.publications (3-column WebPub Book Reader + full-text search)", () => {
  test("wraps all readingOrder chapters and toc.html, preserves PDF/EPUB/slides, updates sitemap & search-index.json", async () => {
    const root = mkdtempSync(join(tmpdir(), "sorane-webpub-build-"));
    const contentDir = join(root, "content");
    const outDir = join(root, "dist");
    const bundleDir = join(root, "prebuilt/security");
    mkdirSync(contentDir, { recursive: true });
    createSampleWebPubBundle(bundleDir);

    writeFileSync(
      join(contentDir, "index.md"),
      "---\ntype: index\ntitle: Sorane\nprofile: sorane-okf/0.1\n---\n\nHome.\n",
      "utf8",
    );
    writeFileSync(
      join(contentDir, "search.md"),
      "---\ntype: article\ntitle: Search\nview: search\nprofile: sorane-okf/0.1\n---\n",
      "utf8",
    );

    const prevEnv = process.env.TEST_SORANE_SECURITY_BUNDLE;
    process.env.TEST_SORANE_SECURITY_BUNDLE = bundleDir;
    try {
      await runBuild({
        cwd: root,
        config: mergeConfig({
          preset: "okf-site",
          site: { title: "Sorane", description: "d", base_url: "https://sorane.dev", lang: "en" },
          build: {
            content_dir: "content",
            out_dir: outDir,
            permalink: "{{slug}}.html",
            publications: [
              {
                id: "security",
                source_env: "TEST_SORANE_SECURITY_BUNDLE",
                mount_path: "security",
                landing_href: "/security.html",
              },
              {
                id: "missing-optional",
                source_dir: "prebuilt/does-not-exist",
                optional: true,
              },
            ],
          },
          search: { webmcp: { read_page: true } },
        }),
        clean: true,
      });

      // Wrapped chapter has 3-column Book Reader chrome, preserved sorane-mark.css, and stripped inline script
      const ch1Html = readFileSync(
        join(outDir, "security/foundations/chapters/01-threat-model.html"),
        "utf8",
      );
      expect(ch1Html).toContain('class="book-site"');
      expect(ch1Html).toContain('href="../../../assets/main.css"');
      expect(ch1Html).toContain('href="../../sorane-mark.css"');
      expect(ch1Html).toContain('class="book-shell"');
      expect(ch1Html).toContain('class="book-toc-rail"');
      expect(ch1Html).toContain("#s1-1");
      expect(ch1Html).toContain("#s1-2");
      expect(ch1Html).toContain("SORANE-SEC-GL");
      expect(ch1Html).toContain("TLP:CLEAR");
      expect(ch1Html).toContain("Chapter 2. Secure Coding");
      expect(ch1Html).not.toContain("strip-me");

      // Wrapped toc.html uses book-toc-page styling
      const tocHtml = readFileSync(join(outDir, "security/toc.html"), "utf8");
      expect(tocHtml).toContain("book-toc-page");
      expect(tocHtml).toContain('href="../assets/main.css"');

      // Static binary/slide assets preserved untouched
      expect(existsSync(join(outDir, "security/sorane-security-standard.pdf"))).toBe(true);
      expect(existsSync(join(outDir, "security/sorane-security-standard.epub"))).toBe(true);
      expect(existsSync(join(outDir, "security/slides/index.html"))).toBe(true);
      expect(readFileSync(join(outDir, "security/slides/index.html"), "utf8")).toContain("Slide 1");

      // Sitemap includes wrapped chapters
      const sitemap = readFileSync(join(outDir, "sitemap.xml"), "utf8");
      expect(sitemap).toContain(
        "https://sorane.dev/security/foundations/chapters/01-threat-model.html",
      );

      // Site search index includes chapter section chunks with deep-link URLs
      const searchIdx = readFileSync(join(outDir, "assets/search-index.json"), "utf8");
      expect(searchIdx).toContain("ML-DSA-65");
      expect(searchIdx).toContain("security/foundations/chapters/01-threat-model.html");
      expect(searchIdx).toContain("s1-1");
    } finally {
      if (prevEnv === undefined) delete process.env.TEST_SORANE_SECURITY_BUNDLE;
      else process.env.TEST_SORANE_SECURITY_BUNDLE = prevEnv;
      rmSync(root, { recursive: true, force: true });
    }
  });

  test("falls back to toc.html when publication.json is absent and throws when non-optional publication is missing", async () => {
    const root = mkdtempSync(join(tmpdir(), "sorane-webpub-fallback-"));
    const contentDir = join(root, "content");
    const outDir = join(root, "dist");
    const bundleDir = join(root, "prebuilt/manual");
    mkdirSync(contentDir, { recursive: true });
    mkdirSync(join(bundleDir, "overview"), { recursive: true });
    writeFileSync(
      join(contentDir, "index.md"),
      "---\ntype: index\ntitle: Home\nprofile: sorane-okf/0.1\n---\n",
      "utf8",
    );
    writeFileSync(
      join(bundleDir, "toc.html"),
      `<!doctype html><html lang="ja"><head><title>目次</title></head><body><main class="sorane-document"><nav id="toc"><a href="overview/01-intro.html">はじめに</a></nav></main></body></html>`,
      "utf8",
    );
    writeFileSync(
      join(bundleDir, "overview/01-intro.html"),
      `<!doctype html><html lang="ja"><head><title>はじめに</title></head><body><main class="sorane-document"><h1>はじめに</h1><p>ガイド本文</p></main></body></html>`,
      "utf8",
    );
    try {
      await runBuild({
        cwd: root,
        config: mergeConfig({
          preset: "okf-site",
          site: { title: "Home", description: "d", base_url: "https://example.org", lang: "ja" },
          build: {
            content_dir: "content",
            out_dir: outDir,
            permalink: "{{slug}}.html",
            publications: [{ id: "manual", source_dir: "prebuilt/manual" }],
          },
        }),
        clean: true,
      });
      const intro = readFileSync(join(outDir, "manual/overview/01-intro.html"), "utf8");
      expect(intro).toContain('class="book-site"');
      expect(intro).toContain("概要");

      await assert.rejects(
        () =>
          runBuild({
            cwd: root,
            config: mergeConfig({
              preset: "okf-site",
              site: { title: "Home", description: "d", base_url: "", lang: "ja" },
              build: {
                content_dir: "content",
                out_dir: outDir,
                permalink: "{{slug}}.html",
                publications: [
                  { id: "required-pub", source_dir: "prebuilt/missing", optional: false },
                ],
              },
            }),
            clean: true,
          }),
        /source directory not found/,
      );
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });

  test("supports source_subdir for nested bilingual editions and rejects unsafe source_subdir", async () => {
    const root = mkdtempSync(join(tmpdir(), "sorane-webpub-subdir-"));
    const contentDir = join(root, "content");
    const outDir = join(root, "dist");
    const bundleDir = join(root, "prebuilt/security");
    const jaDir = join(bundleDir, "ja");
    mkdirSync(contentDir, { recursive: true });
    createSampleWebPubBundle(bundleDir);
    mkdirSync(join(jaDir, "foundations/chapters"), { recursive: true });
    writeFileSync(
      join(jaDir, "publication.json"),
      JSON.stringify({
        name: "AI駆動型セキュア設計ガイドライン",
        inLanguage: "ja",
        readingOrder: [
          { url: "toc.html", name: "目次", rel: "contents" },
          { url: "foundations/chapters/01-intro.html", name: "第1章 概要" },
        ],
      }),
      "utf8",
    );
    writeFileSync(
      join(jaDir, "toc.html"),
      `<!doctype html><html lang="ja"><head><title>目次</title></head><body><main class="sorane-document"><h1>目次</h1></main></body></html>`,
      "utf8",
    );
    writeFileSync(
      join(jaDir, "foundations/chapters/01-intro.html"),
      `<!doctype html><html lang="ja"><head><title>第1章 概要</title></head><body><main class="sorane-document"><h1>第1章 概要</h1><h2 id="ja-1">1.1 原則</h2><p>日本語版のゼロアップロード原則。</p></main></body></html>`,
      "utf8",
    );
    writeFileSync(
      join(contentDir, "index.md"),
      "---\ntype: index\ntitle: Sorane\nprofile: sorane-okf/0.1\n---\n",
      "utf8",
    );
    const prevEnv = process.env.TEST_SORANE_BILINGUAL_BUNDLE;
    process.env.TEST_SORANE_BILINGUAL_BUNDLE = bundleDir;
    try {
      await runBuild({
        cwd: root,
        config: mergeConfig({
          preset: "okf-site",
          site: { title: "Sorane", description: "d", base_url: "https://sorane.dev", lang: "en" },
          build: {
            content_dir: "content",
            out_dir: outDir,
            permalink: "{{slug}}.html",
            publications: [
              {
                id: "security",
                source_env: "TEST_SORANE_BILINGUAL_BUNDLE",
                mount_path: "security",
                landing_href: "/security.html",
              },
              {
                id: "security-ja",
                source_env: "TEST_SORANE_BILINGUAL_BUNDLE",
                source_subdir: "ja",
                mount_path: "security/ja",
                landing_href: "/security.html",
                editions: [{ label: "English", href: "/security/toc.html", format: "EN" }],
              },
            ],
          },
        }),
        clean: true,
      });

      const enToc = readFileSync(join(outDir, "security/toc.html"), "utf8");
      const jaCh1 = readFileSync(
        join(outDir, "security/ja/foundations/chapters/01-intro.html"),
        "utf8",
      );
      expect(enToc).toContain('class="book-site"');
      expect(jaCh1).toContain('class="book-site"');
      expect(jaCh1).toContain("概要へ戻る");
      expect(jaCh1).toContain('href="/security/toc.html"');
      expect(jaCh1).toContain('href="../../../../assets/main.css"');

      await assert.rejects(
        () =>
          runBuild({
            cwd: root,
            config: mergeConfig({
              preset: "okf-site",
              site: { title: "Sorane", description: "d", base_url: "", lang: "en" },
              build: {
                content_dir: "content",
                out_dir: outDir,
                permalink: "{{slug}}.html",
                publications: [
                  {
                    id: "bad-subdir",
                    source_dir: "prebuilt/security",
                    source_subdir: "../escape",
                  },
                ],
              },
            }),
            clean: true,
          }),
        /unsafe publication source_subdir/,
      );
    } finally {
      if (prevEnv === undefined) delete process.env.TEST_SORANE_BILINGUAL_BUNDLE;
      else process.env.TEST_SORANE_BILINGUAL_BUNDLE = prevEnv;
      rmSync(root, { recursive: true, force: true });
    }
  });
});
