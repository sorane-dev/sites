import type { OkfConcept } from "@sorane/okf";
import { escapeHtml } from "../render/render.ts";
import { isSafeUrl } from "../security/safe-url.ts";

export interface PublicationCta {
  readonly label: string;
  readonly href: string;
  readonly format?: string;
}

export interface PublicationEdition {
  readonly title: string;
  readonly href: string;
  readonly group?: string;
  readonly format?: string;
  readonly description?: string;
  readonly badge?: string;
}

export interface PublicationChapterLink {
  readonly label: string;
  readonly href: string;
}

export interface PublicationChapter {
  readonly number?: string;
  readonly part?: string;
  readonly title: string;
  readonly href: string;
  readonly summary?: string;
  readonly secondaryLinks?: readonly PublicationChapterLink[];
}

export interface PublicationArtifact {
  readonly label: string;
  readonly href: string;
  readonly format?: string;
  readonly description?: string;
}

export interface PublicationLandingMeta {
  readonly code?: string;
  readonly version?: string;
  readonly status?: string;
  readonly tlp?: string;
  readonly scope?: string;
  readonly subtitle?: string;
  readonly subtitleLang?: string;
  readonly summary?: string;
  readonly notice?: string;
  readonly primaryCta?: PublicationCta;
  readonly secondaryCtas: readonly PublicationCta[];
  readonly editions: readonly PublicationEdition[];
  readonly chapters: readonly PublicationChapter[];
  readonly artifacts: readonly PublicationArtifact[];
}

function asRecord(v: unknown): Record<string, unknown> | undefined {
  return v !== null && typeof v === "object" && !Array.isArray(v)
    ? (v as Record<string, unknown>)
    : undefined;
}

function asString(v: unknown): string | undefined {
  if (typeof v !== "string") return undefined;
  const trimmed = v.trim();
  return trimmed.length > 0 ? trimmed : undefined;
}

function parseCta(v: unknown): PublicationCta | undefined {
  const rec = asRecord(v);
  if (!rec) return undefined;
  const label = asString(rec.label);
  const href = asString(rec.href);
  if (!label || !href || !isSafeUrl(href)) return undefined;
  const format = asString(rec.format);
  return { label, href, ...(format ? { format } : {}) };
}

function parseEdition(v: unknown): PublicationEdition | undefined {
  const rec = asRecord(v);
  if (!rec) return undefined;
  const title = asString(rec.title);
  const href = asString(rec.href);
  if (!title || !href || !isSafeUrl(href)) return undefined;
  const group = asString(rec.group);
  const format = asString(rec.format);
  const description = asString(rec.description);
  const badge = asString(rec.badge);
  return {
    title,
    href,
    ...(group ? { group } : {}),
    ...(format ? { format } : {}),
    ...(description ? { description } : {}),
    ...(badge ? { badge } : {}),
  };
}

function parseChapterLink(v: unknown): PublicationChapterLink | undefined {
  const rec = asRecord(v);
  if (!rec) return undefined;
  const label = asString(rec.label);
  const href = asString(rec.href);
  if (!label || !href || !isSafeUrl(href)) return undefined;
  return { label, href };
}

function parseChapter(v: unknown): PublicationChapter | undefined {
  const rec = asRecord(v);
  if (!rec) return undefined;
  const title = asString(rec.title);
  const href = asString(rec.href);
  if (!title || !href || !isSafeUrl(href)) return undefined;
  const number = asString(rec.number);
  const part = asString(rec.part);
  const summary = asString(rec.summary);
  const rawSecondary = Array.isArray(rec.secondary_links)
    ? rec.secondary_links
    : Array.isArray(rec.secondaryLinks)
      ? rec.secondaryLinks
      : [];
  const secondaryLinks = rawSecondary
    .map(parseChapterLink)
    .filter((link): link is PublicationChapterLink => link !== undefined);
  return {
    title,
    href,
    ...(number ? { number } : {}),
    ...(part ? { part } : {}),
    ...(summary ? { summary } : {}),
    ...(secondaryLinks.length > 0 ? { secondaryLinks } : {}),
  };
}

function parseArtifact(v: unknown): PublicationArtifact | undefined {
  const rec = asRecord(v);
  if (!rec) return undefined;
  const label = asString(rec.label);
  const href = asString(rec.href);
  if (!label || !href || !isSafeUrl(href)) return undefined;
  const format = asString(rec.format);
  const description = asString(rec.description);
  return {
    label,
    href,
    ...(format ? { format } : {}),
    ...(description ? { description } : {}),
  };
}

/**
 * Parses an optional `publication` frontmatter block for publication / standard
 * landing pages (e.g. multi-format specifications, manuals, guidelines).
 */
export function parsePublicationMeta(
  frontmatter: Record<string, unknown>,
): PublicationLandingMeta | null {
  const raw = asRecord(frontmatter.publication);
  if (!raw) return null;

  const code = asString(raw.code);
  const version = asString(raw.version);
  const status = asString(raw.status);
  const tlp = asString(raw.tlp);
  const scope = asString(raw.scope);
  const subtitle = asString(raw.subtitle);
  const subtitleLang = asString(raw.subtitle_lang ?? raw.subtitleLang);
  const summary = asString(raw.summary);
  const notice = asString(raw.notice);
  const primaryCta = parseCta(raw.primary_cta ?? raw.primaryCta);
  const rawSecondary = Array.isArray(raw.secondary_ctas)
    ? raw.secondary_ctas
    : Array.isArray(raw.secondaryCtas)
      ? raw.secondaryCtas
      : [];
  const secondaryCtas = rawSecondary
    .map(parseCta)
    .filter((cta): cta is PublicationCta => cta !== undefined);
  const editions = (Array.isArray(raw.editions) ? raw.editions : [])
    .map(parseEdition)
    .filter((ed): ed is PublicationEdition => ed !== undefined);
  const chapters = (Array.isArray(raw.chapters) ? raw.chapters : [])
    .map(parseChapter)
    .filter((ch): ch is PublicationChapter => ch !== undefined);
  const artifacts = (Array.isArray(raw.artifacts) ? raw.artifacts : [])
    .map(parseArtifact)
    .filter((art): art is PublicationArtifact => art !== undefined);

  if (
    !code &&
    !version &&
    !status &&
    !tlp &&
    !scope &&
    !subtitle &&
    !summary &&
    !notice &&
    !primaryCta &&
    secondaryCtas.length === 0 &&
    editions.length === 0 &&
    chapters.length === 0 &&
    artifacts.length === 0
  ) {
    return null;
  }

  return {
    ...(code ? { code } : {}),
    ...(version ? { version } : {}),
    ...(status ? { status } : {}),
    ...(tlp ? { tlp } : {}),
    ...(scope ? { scope } : {}),
    ...(subtitle ? { subtitle } : {}),
    ...(subtitleLang ? { subtitleLang } : {}),
    ...(summary ? { summary } : {}),
    ...(notice ? { notice } : {}),
    ...(primaryCta ? { primaryCta } : {}),
    secondaryCtas,
    editions,
    chapters,
    artifacts,
  };
}

function statusModifier(status: string): string {
  const s = status.toLowerCase();
  if (s.includes("draft") || s.includes("review")) return "draft";
  if (s.includes("deprecated") || s.includes("retired")) return "deprecated";
  if (s.includes("normative") || s.includes("stable") || s.includes("final")) return "stable";
  return "info";
}

function publicationLabels(lang: string): {
  readonly heroAria: string;
  readonly actionsAria: string;
  readonly editionsHeading: string;
  readonly chaptersHeading: string;
  readonly artifactsHeading: string;
  readonly noticeLabel: string;
} {
  if (lang.toLowerCase().startsWith("ja")) {
    return {
      heroAria: "文書概要",
      actionsAria: "主な閲覧・ダウンロード",
      editionsHeading: "エディション・スライド",
      chaptersHeading: "章構成",
      artifactsHeading: "機械可読アーティファクト",
      noticeLabel: "ステータス注記",
    };
  }
  return {
    heroAria: "Publication overview",
    actionsAria: "Primary reading and download actions",
    editionsHeading: "Editions & Visual Deck",
    chaptersHeading: "Chapters",
    artifactsHeading: "Machine-Readable Artifacts",
    noticeLabel: "Status notice",
  };
}

/**
 * Renders the DADS v2.1 styled publication hero header (`<header class="pub-hero">`),
 * including document badges, title, subtitle, summary, primary/secondary CTAs, and
 * optional draft/classification notice.
 */
export function renderPublicationHeroHtml(
  pub: PublicationLandingMeta,
  concept: OkfConcept,
  lang: string,
  badgeHtml = "",
): string {
  const labels = publicationLabels(lang);
  const badges: string[] = [];
  if (pub.code) {
    badges.push(`<span class="pub-badge pub-badge--code">${escapeHtml(pub.code)}</span>`);
  }
  if (pub.status || pub.version) {
    const statusText = [pub.status?.toUpperCase(), pub.version ? `v${pub.version.replace(/^v/i, "")}` : undefined]
      .filter(Boolean)
      .join(" ");
    const mod = pub.status ? statusModifier(pub.status) : "info";
    badges.push(
      `<span class="pub-badge pub-badge--status pub-badge--${mod}">${escapeHtml(statusText)}</span>`,
    );
  }
  if (pub.tlp) {
    const tlpText = /^tlp:/i.test(pub.tlp) ? pub.tlp.toUpperCase() : `TLP:${pub.tlp.toUpperCase()}`;
    badges.push(`<span class="pub-badge pub-badge--tlp">${escapeHtml(tlpText)}</span>`);
  }
  if (pub.scope) {
    badges.push(`<span class="pub-badge pub-badge--scope">${escapeHtml(pub.scope)}</span>`);
  }

  const badgesHtml =
    badges.length > 0 ? `<div class="pub-badges">\n${badges.join("\n")}\n</div>\n` : "";

  const subtitleHtml = pub.subtitle
    ? `<p class="pub-subtitle"${pub.subtitleLang ? ` lang="${escapeHtml(pub.subtitleLang)}"` : ""}>${escapeHtml(pub.subtitle)}</p>\n`
    : "";

  const summaryText = pub.summary ?? concept.description;
  const summaryHtml = summaryText
    ? `<p class="pub-summary">${escapeHtml(summaryText)}</p>\n`
    : "";

  const ctas: string[] = [];
  if (pub.primaryCta) {
    const fmt = pub.primaryCta.format
      ? ` <span class="pub-btn-format">${escapeHtml(pub.primaryCta.format)}</span>`
      : "";
    ctas.push(
      `<a class="pub-btn pub-btn--primary" href="${escapeHtml(pub.primaryCta.href)}">${escapeHtml(pub.primaryCta.label)}${fmt}</a>`,
    );
  }
  for (const cta of pub.secondaryCtas) {
    const fmt = cta.format
      ? ` <span class="pub-btn-format">${escapeHtml(cta.format)}</span>`
      : "";
    ctas.push(
      `<a class="pub-btn pub-btn--secondary" href="${escapeHtml(cta.href)}">${escapeHtml(cta.label)}${fmt}</a>`,
    );
  }
  const ctaHtml =
    ctas.length > 0
      ? `<nav class="pub-cta-row" aria-label="${escapeHtml(labels.actionsAria)}">\n${ctas.join("\n")}\n</nav>\n`
      : "";

  const noticeMod = pub.status ? statusModifier(pub.status) : "info";
  const noticeHtml = pub.notice
    ? `<aside class="pub-notice callout callout--${noticeMod}" aria-label="${escapeHtml(labels.noticeLabel)}"><p>${escapeHtml(pub.notice)}</p></aside>\n`
    : "";

  return (
    `<header class="pub-hero" aria-label="${escapeHtml(labels.heroAria)}">\n` +
    `${badgesHtml}` +
    `<h1>${escapeHtml(concept.title)}</h1>\n` +
    `${subtitleHtml}` +
    `${summaryHtml}` +
    `${ctaHtml}` +
    `${noticeHtml}` +
    `${badgeHtml}` +
    `</header>\n`
  );
}

/**
 * Renders structured publication sections (Editions grid, Chapters list/cards,
 * Machine-Readable Artifacts grid) below the hero and above/alongside Markdown prose.
 */
export function renderPublicationSectionsHtml(
  pub: PublicationLandingMeta,
  lang: string,
): string {
  const labels = publicationLabels(lang);
  const sections: string[] = [];

  if (pub.editions.length > 0) {
    const cards = pub.editions
      .map((ed) => {
        const metaParts: string[] = [];
        if (ed.group) {
          metaParts.push(`<span class="pub-edition-group">${escapeHtml(ed.group)}</span>`);
        }
        if (ed.format) {
          metaParts.push(`<span class="pub-edition-format">${escapeHtml(ed.format)}</span>`);
        }
        if (ed.badge) {
          metaParts.push(`<span class="pub-edition-badge">${escapeHtml(ed.badge)}</span>`);
        }
        const metaHtml =
          metaParts.length > 0 ? `<div class="pub-edition-meta">${metaParts.join("")}</div>` : "";
        const descHtml = ed.description
          ? `<p class="pub-edition-desc">${escapeHtml(ed.description)}</p>`
          : "";
        return (
          `<a class="pub-edition-card" href="${escapeHtml(ed.href)}">` +
          `${metaHtml}` +
          `<span class="pub-edition-title">${escapeHtml(ed.title)}</span>` +
          `${descHtml}` +
          `</a>`
        );
      })
      .join("\n");
    sections.push(
      `<section class="pub-section pub-section--editions" aria-labelledby="pub-editions">\n` +
        `<h2 id="pub-editions" class="pub-section-title">${escapeHtml(labels.editionsHeading)}</h2>\n` +
        `<div class="pub-editions-grid">\n${cards}\n</div>\n` +
        `</section>\n`,
    );
  }

  if (pub.chapters.length > 0) {
    const items = pub.chapters
      .map((ch) => {
        const numHtml = ch.number
          ? `<span class="pub-chapter-num">${escapeHtml(ch.number)}</span>`
          : "";
        const partHtml = ch.part
          ? `<span class="pub-chapter-part">${escapeHtml(ch.part)}</span>`
          : "";
        const summaryHtml = ch.summary
          ? `<p class="pub-chapter-summary">${escapeHtml(ch.summary)}</p>`
          : "";
        const secondaryHtml =
          ch.secondaryLinks && ch.secondaryLinks.length > 0
            ? `<div class="pub-chapter-links">${ch.secondaryLinks
                .map((l) => `<a href="${escapeHtml(l.href)}">${escapeHtml(l.label)}</a>`)
                .join(" · ")}</div>`
            : "";
        return (
          `<li class="pub-chapter-card">` +
          `${numHtml}` +
          `<div class="pub-chapter-body">` +
          `${partHtml}` +
          `<a class="pub-chapter-title" href="${escapeHtml(ch.href)}">${escapeHtml(ch.title)}</a>` +
          `${summaryHtml}` +
          `${secondaryHtml}` +
          `</div>` +
          `</li>`
        );
      })
      .join("\n");
    sections.push(
      `<section class="pub-section pub-section--chapters" aria-labelledby="pub-chapters">\n` +
        `<h2 id="pub-chapters" class="pub-section-title">${escapeHtml(labels.chaptersHeading)}</h2>\n` +
        `<ol class="pub-chapters-grid">\n${items}\n</ol>\n` +
        `</section>\n`,
    );
  }

  if (pub.artifacts.length > 0) {
    const items = pub.artifacts
      .map((art) => {
        const fmtHtml = art.format
          ? `<span class="pub-artifact-format">${escapeHtml(art.format)}</span>`
          : "";
        const descHtml = art.description
          ? `<span class="pub-artifact-desc">${escapeHtml(art.description)}</span>`
          : "";
        return (
          `<a class="pub-artifact-card" href="${escapeHtml(art.href)}">` +
          `<span class="pub-artifact-head"><span class="pub-artifact-label">${escapeHtml(art.label)}</span>${fmtHtml}</span>` +
          `${descHtml}` +
          `</a>`
        );
      })
      .join("\n");
    sections.push(
      `<section class="pub-section pub-section--artifacts" aria-labelledby="pub-artifacts">\n` +
        `<h2 id="pub-artifacts" class="pub-section-title">${escapeHtml(labels.artifactsHeading)}</h2>\n` +
        `<div class="pub-artifacts-grid">\n${items}\n</div>\n` +
        `</section>\n`,
    );
  }

  return sections.join("");
}
