import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { describe, expect, test } from "./_expect.ts";
import {
  parsePublicationMeta,
  renderPublicationHeroHtml,
  renderPublicationSectionsHtml,
} from "../packages/core/src/publications/publication-landing.ts";
import { renderDocsArticleFromConcept } from "../packages/core/src/render/docs.ts";
import { renderArticleBody } from "../packages/core/src/render/ssg.ts";
import { runBuild } from "../packages/core/src/build/build.ts";
import { mergeConfig } from "../packages/core/src/config/config.ts";
import { normalizeConcept } from "../packages/okf/src/index.ts";

describe("parsePublicationMeta", () => {
  test("returns null when publication is absent or empty", () => {
    expect(parsePublicationMeta({})).toBe(null);
    expect(parsePublicationMeta({ publication: "invalid" })).toBe(null);
    expect(parsePublicationMeta({ publication: [] })).toBe(null);
    expect(parsePublicationMeta({ publication: {} })).toBe(null);
  });

  test("parses full publication frontmatter and rejects unsafe URLs", () => {
    const pub = parsePublicationMeta({
      publication: {
        code: "SORANE-SEC-GL",
        version: "0.1.0-draft",
        status: "draft",
        tlp: "CLEAR",
        scope: "Internal Normative / External Informative",
        subtitle: "AI駆動型セキュア設計・開発ガイドライン",
        subtitle_lang: "ja",
        summary: "Normative secure-by-design guidelines.",
        notice: "Pre-publication review draft.",
        primary_cta: { label: "Read Online", href: "/security/toc.html", format: "HTML" },
        secondary_ctas: [
          { label: "PDF", href: "/security/standard.pdf", format: "PDF/A-3b" },
          { label: "Unsafe", href: "javascript:alert(1)" },
          { label: "MissingHref" },
        ],
        editions: [
          {
            group: "Visual",
            title: "Interactive Slides",
            href: "/security/slides/",
            format: "25 slides",
            badge: "Strict-CSP",
            description: "16:9 DADS-styled deck.",
          },
          { title: "Bad", href: "data:text/html,xss" },
        ],
        chapters: [
          {
            number: "00",
            part: "Front Matter",
            title: "Cover & Document Control",
            href: "/security/front-matter/chapters/00-cover.html",
            summary: "Document control metadata.",
            secondary_links: [
              { label: "Preface", href: "/security/preface/chapters/00-preface.html" },
              { label: "Evil", href: "javascript:void(0)" },
            ],
          },
          { title: "Bad", href: "vbscript:x" },
        ],
        artifacts: [
          {
            label: "Specification IR",
            href: "/security/spec-ir.json",
            format: "JSON",
            description: "Structured requirements graph.",
          },
          { label: "Bad", href: "javascript:1" },
        ],
      },
    });
    expect(pub).not.toBe(null);
    expect(pub?.code).toBe("SORANE-SEC-GL");
    expect(pub?.secondaryCtas.length).toBe(1);
    expect(pub?.editions.length).toBe(1);
    expect(pub?.chapters.length).toBe(1);
    expect(pub?.chapters[0]?.secondaryLinks?.length).toBe(1);
    expect(pub?.artifacts.length).toBe(1);
  });

  test("supports camelCase aliases", () => {
    const pub = parsePublicationMeta({
      publication: {
        subtitle: "Sub",
        subtitleLang: "en",
        primaryCta: { label: "Open", href: "/doc/" },
        secondaryCtas: [{ label: "EPUB", href: "/doc.epub" }],
        chapters: [
          {
            title: "Ch 1",
            href: "/ch1.html",
            secondaryLinks: [{ label: "Alt", href: "/ch1-alt.html" }],
          },
        ],
      },
    });
    expect(pub?.subtitleLang).toBe("en");
    expect(pub?.primaryCta?.label).toBe("Open");
    expect(pub?.secondaryCtas.length).toBe(1);
    expect(pub?.chapters[0]?.secondaryLinks?.[0]?.label).toBe("Alt");
  });
});

describe("renderPublicationHeroHtml & renderPublicationSectionsHtml", () => {
  test("renders hero badges, status modifiers, CTAs, notice, and localized sections", () => {
    const concept = normalizeConcept(
      {
        type: "article",
        title: "Security Guidelines",
        description: "Fallback description.",
        publication: {
          code: "SORANE-SEC-GL",
          version: "v0.1.0-draft",
          status: "draft",
          tlp: "TLP:CLEAR",
          scope: "Normative",
          subtitle: "セキュア設計ガイドライン",
          subtitle_lang: "ja",
          notice: "Draft watermark.",
          primary_cta: { label: "Read Online", href: "/security/toc.html", format: "HTML" },
          secondary_ctas: [{ label: "PDF", href: "/security/standard.pdf", format: "PDF" }],
          editions: [
            {
              group: "Deck",
              title: "Slides",
              href: "/security/slides/",
              format: "HTML",
              badge: "New",
              description: "Deck desc",
            },
          ],
          chapters: [
            {
              number: "01",
              part: "Foundations",
              title: "Threat Model",
              href: "/security/ch1.html",
              summary: "Core threats",
              secondary_links: [{ label: "Notes", href: "/security/ch1-notes.html" }],
            },
          ],
          artifacts: [
            {
              label: "SARIF",
              href: "/security/lint.sarif",
              format: "SARIF 2.1.0",
              description: "Lint report",
            },
          ],
        },
      },
      "## Source\n\nRepo link.\n",
      "security",
    );
    const pub = parsePublicationMeta(concept.frontmatter)!;

    const heroEn = renderPublicationHeroHtml(pub, concept, "en");
    expect(heroEn).toContain('class="pub-hero"');
    expect(heroEn).toContain("SORANE-SEC-GL");
    expect(heroEn).toContain("DRAFT v0.1.0-draft");
    expect(heroEn).toContain("pub-badge--draft");
    expect(heroEn).toContain("TLP:CLEAR");
    expect(heroEn).toContain('lang="ja"');
    expect(heroEn).toContain("Fallback description.");
    expect(heroEn).toContain("pub-btn--primary");
    expect(heroEn).toContain("pub-btn--secondary");
    expect(heroEn).toContain("callout--draft");

    const sectionsJa = renderPublicationSectionsHtml(pub, "ja");
    expect(sectionsJa).toContain("エディション・スライド");
    expect(sectionsJa).toContain("章構成");
    expect(sectionsJa).toContain("機械可読アーティファクト");
    expect(sectionsJa).toContain("pub-edition-card");
    expect(sectionsJa).toContain("pub-chapter-card");
    expect(sectionsJa).toContain("pub-artifact-card");
  });

  test("maps stable, deprecated, and unknown statuses to expected badge classes", () => {
    const mk = (status: string) => {
      const c = normalizeConcept(
        { type: "article", title: "Spec", publication: { status, version: "1.0.0", tlp: "GREEN" } },
        "",
        "spec",
      );
      return renderPublicationHeroHtml(parsePublicationMeta(c.frontmatter)!, c, "en");
    };
    expect(mk("stable")).toContain("pub-badge--stable");
    expect(mk("deprecated")).toContain("pub-badge--deprecated");
    expect(mk("experimental")).toContain("pub-badge--info");
    expect(mk("stable")).toContain("TLP:GREEN");
  });
});

describe("Publication landing integration in docs, articles, and runBuild", () => {
  test("renderDocsArticleFromConcept and renderArticleBody render publication layout", () => {
    const concept = normalizeConcept(
      {
        type: "article",
        title: "Stack Manual",
        publication: {
          code: "SORANE-MANUAL",
          status: "stable",
          primary_cta: { label: "Read Manual", href: "/manual/toc.html" },
        },
      },
      "## Rebuild\n\nRun script.\n",
      "manual",
    );
    const docsHtml = renderDocsArticleFromConcept(concept, undefined, "en");
    expect(docsHtml).toContain("pub-landing-page");
    expect(docsHtml).toContain('class="pub-hero"');
    expect(docsHtml).toContain("SORANE-MANUAL");

    const articleHtml = renderArticleBody(concept);
    expect(articleHtml).toContain("pub-landing-page");
    expect(articleHtml).toContain('class="pub-hero"');
  });

  test("runBuild generates styled publication landing page with localized docs sidebar", async () => {
    const root = mkdtempSync(join(tmpdir(), "sorane-pub-landing-"));
    const contentDir = join(root, "content");
    const outDir = join(root, "dist");
    mkdirSync(contentDir, { recursive: true });
    writeFileSync(
      join(contentDir, "index.md"),
      "---\ntype: index\ntitle: Home\nprofile: sorane-okf/0.1\n---\n\nWelcome.\n",
      "utf8",
    );
    writeFileSync(
      join(contentDir, "security.md"),
      [
        "---",
        "type: article",
        "title: Security Guidelines",
        "description: Normative guidelines.",
        "profile: sorane-okf/0.1",
        "publication:",
        "  code: SORANE-SEC-GL",
        "  version: 0.1.0-draft",
        "  status: draft",
        "  tlp: CLEAR",
        "  primary_cta:",
        "    label: Read Online",
        "    href: /security/toc.html",
        "---",
        "",
        "## Source",
        "",
        "See repository.",
        "",
      ].join("\n"),
      "utf8",
    );
    try {
      await runBuild({
        cwd: root,
        config: mergeConfig({
          preset: "okf-site",
          site: { title: "Sorane", description: "d", base_url: "https://sorane.dev", lang: "en" },
          build: { content_dir: "content", out_dir: outDir, permalink: "{{slug}}.html" },
          docs: { nav: ["security.html"] },
        }),
        clean: true,
      });
      const html = readFileSync(join(outDir, "security.html"), "utf8");
      expect(html).toContain('class="pub-hero"');
      expect(html).toContain("SORANE-SEC-GL");
      expect(html).toContain('aria-label="Documentation"');
      expect(html).not.toContain('aria-label="ドキュメント"');
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });
});
