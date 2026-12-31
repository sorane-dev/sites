import {
  copyFileSync,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  realpathSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { dirname, isAbsolute, join, relative, resolve } from "node:path";
import type { WebPubPublicationConfig, WebPubPublicationEditionLink } from "./config.ts";
import { plainTextFromHtml } from "./plain-text.ts";
import { escapeHtml } from "./render.ts";
import { assertFileConfined, resolveSafeUnderDir } from "./safe-path.ts";
import { isSafeUrl } from "./safe-url.ts";
import { buildPage, relLinkFrom, rootPrefixFromRel } from "./ssg.ts";
import { renderSiteFooterInfo } from "./site-footer.ts";
import { resolveSiteLicense } from "./site-license.ts";
import type { BuildContext } from "./build-context.ts";

export interface WebPubChapterItem {
  /** Path relative to the publication root (e.g. `"foundations/chapters/01-foo.html"`). */
  readonly relUrl: string;
  /** Display title of the chapter. */
  readonly title: string;
  /** Part identifier derived from directory prefix or manifest. */
  readonly partId: string;
  /** Human-readable part label. */
  readonly partTitle: string;
  /** True for `toc.html` / `rel: "contents"`. */
  readonly isContents?: boolean;
}

export interface WebPubHeading {
  readonly depth: 2 | 3;
  readonly id: string;
  readonly text: string;
}

export interface WebPubSearchChunk {
  readonly source: string;
  readonly url: string;
  readonly chunkIndex: number;
  readonly text: string;
  readonly headingPath: string;
  readonly headingSlug: string;
  readonly docType: string;
  readonly title: string;
  readonly timestamp: string;
  readonly tags: string;
  readonly lang: string;
}

export interface WebPubMountResult {
  readonly id: string;
  readonly mountPath: string;
  readonly title: string;
  readonly pagesWrapped: number;
  readonly searchChunks: readonly WebPubSearchChunk[];
}

interface RawWebPubManifest {
  readonly name?: unknown;
  readonly inLanguage?: unknown;
  readonly author?: unknown;
  readonly readingOrder?: unknown;
}

interface RawSpecIr {
  readonly suite_id?: unknown;
  readonly title?: unknown;
  readonly version?: unknown;
}

const SAFE_MOUNT_RE = /^[a-z0-9][a-z0-9/_-]*$/i;
const MAX_CHUNK_CHARS = 1800;

export function sanitizePublicationMountPath(raw: string): string {
  const normalized = raw.replace(/\\/g, "/");
  let start = 0;
  let end = normalized.length;
  while (start < end && normalized.charCodeAt(start) === 47) start++;
  while (end > start && normalized.charCodeAt(end - 1) === 47) end--;
  const cleaned = normalized.slice(start, end);
  if (!cleaned || !SAFE_MOUNT_RE.test(cleaned) || cleaned.split("/").some((s) => !s || s === "." || s === "..")) {
    throw new Error(`unsafe publication mount_path: ${raw}`);
  }
  return cleaned;
}

function sanitizeBundleRelPath(raw: string): string | null {
  const cleaned = raw.split("#")[0]!.split("?")[0]!.replace(/\\/g, "/").replace(/^\.\//, "");
  if (!cleaned || cleaned.startsWith("/") || /^[a-z][a-z0-9+.-]*:/i.test(cleaned)) {
    return null;
  }
  const parts = cleaned.split("/");
  if (parts.some((p) => !p || p === "." || p === "..")) return null;
  return parts.join("/");
}

function decodeBasicEntities(text: string): string {
  return text
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&#x([0-9a-f]+);/gi, (_, hex: string) => {
      const cp = Number.parseInt(hex, 16);
      return Number.isFinite(cp) ? String.fromCodePoint(cp) : "";
    })
    .replace(/&#([0-9]+);/g, (_, dec: string) => {
      const cp = Number.parseInt(dec, 10);
      return Number.isFinite(cp) ? String.fromCodePoint(cp) : "";
    });
}

function humanizePartSlug(slug: string, lang: string): string {
  const ja = lang.toLowerCase().startsWith("ja");
  const known: Record<string, { en: string; ja: string }> = {
    "front-matter": { en: "Front Matter", ja: "前付・文書管理" },
    preface: { en: "Preface", ja: "序文" },
    overview: { en: "Overview", ja: "概要" },
    boundaries: { en: "Boundaries", ja: "境界・ライセンス" },
    foundations: { en: "Foundations", ja: "基礎・原則" },
    implementation: { en: "Implementation", ja: "実装・開発プラクティス" },
    engineering: { en: "Engineering", ja: "システム構築・実装" },
    "ai-defense": { en: "AI Defense", ja: "AI 防御・ガバナンス" },
    "supply-chain-crypto": { en: "Supply Chain & PQC", ja: "サプライチェーン・暗号" },
    governance: { en: "Governance", ja: "ガバナンス・準拠" },
    appendices: { en: "Appendices", ja: "付録" },
    trust: { en: "Trust & Crypto", ja: "トラスト・署名基盤" },
    pdf: { en: "PDF Stack", ja: "PDF スタック" },
    xml: { en: "XML & Viewer", ja: "XML・公文書" },
    gov: { en: "Government APIs", ja: "電子申請・法令" },
    "publishing-and-services": { en: "Publishing & Services", ja: "組版・公開・配送" },
    syntax: { en: "Syntax", ja: "記法・インライン" },
    "spec-suite": { en: "Spec-Suite", ja: "仕様スイート" },
    fences: { en: "Fences", ja: "フェンス・図表" },
    tooling: { en: "Tooling", ja: "CLI・LSP・Lint" },
    "incident-response": { en: "Incident Response", ja: "インシデント対応" },
    "crypto-ops": { en: "Crypto Ops", ja: "暗号・鍵運用" },
    "release-assurance": { en: "Release Assurance", ja: "リリース保証" },
    "access-and-disposal": { en: "Access & Disposal", ja: "権限・廃棄" },
    "identity-consent": { en: "Identity & Consent", ja: "認証・同意" },
    "procedure-portal": { en: "Procedure Portal", ja: "手続ポータル" },
    "workbench-moji": { en: "Workbench & Fonts", ja: "スタジオ・文字基盤" },
  };
  const hit = known[slug.toLowerCase()];
  if (hit) return ja ? hit.ja : hit.en;
  return slug
    .split(/[-_]+/)
    .filter(Boolean)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(" ");
}

function readJsonIfExists<T>(filePath: string): T | null {
  if (!existsSync(filePath)) return null;
  try {
    return JSON.parse(readFileSync(filePath, "utf8")) as T;
  } catch {
    return null;
  }
}

export function extractMetaContent(html: string, name: string): string | undefined {
  const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const re = new RegExp(
    `<meta\\b[^>]*\\bname=["']${escaped}["'][^>]*\\bcontent=["']([^"']*)["'][^>]*>` +
      `|<meta\\b[^>]*\\bcontent=["']([^"']*)["'][^>]*\\bname=["']${escaped}["'][^>]*>`,
    "i",
  );
  const m = re.exec(html);
  const val = (m?.[1] ?? m?.[2] ?? "").trim();
  return val.length > 0 ? decodeBasicEntities(val) : undefined;
}

export function extractHtmlTitle(html: string): string | undefined {
  const m = /<title\b[^>]*>([\s\S]*?)<\/title>/i.exec(html);
  const text = m ? decodeBasicEntities(m[1]!).replace(/\s+/g, " ").trim() : "";
  return text.length > 0 ? text : undefined;
}

export function extractHtmlLang(html: string): string | undefined {
  const m = /<html\b[^>]*\blang=["']([^"']+)["']/i.exec(html);
  return m?.[1]?.trim() || undefined;
}

export function extractLinkedStylesheets(html: string): string[] {
  const out: string[] = [];
  const re = /<link\b[^>]*\brel=["']stylesheet["'][^>]*>/gi;
  for (const m of html.matchAll(re)) {
    const hrefMatch = /\bhref=["']([^"']+)["']/i.exec(m[0]);
    const href = hrefMatch?.[1]?.trim();
    if (href && isSafeUrl(href)) out.push(href);
  }
  return out;
}

export function extractJsonLdScripts(html: string): string[] {
  const out: string[] = [];
  const re = /<script\b[^>]*\btype=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi;
  for (const m of html.matchAll(re)) {
    const body = m[1]!.trim();
    if (body) out.push(`<script type="application/ld+json">${body}</script>`);
  }
  return out;
}

export function extractDocumentInnerHtml(html: string): string {
  const mainMatch = /<main\b[^>]*\bclass=["'][^"']*\bsorane-document\b[^"']*["'][^>]*>([\s\S]*?)<\/main>/i.exec(
    html,
  );
  let inner = mainMatch?.[1];
  if (inner === undefined) {
    const bodyMatch = /<body\b[^>]*>([\s\S]*?)<\/body>/i.exec(html);
    inner = bodyMatch?.[1] ?? html;
  }
  // Remove standalone skip-link and inline script tags (Strict-CSP safe),
  // and wrap tables in a horizontal scroll container so multi-column tables stay readable.
  return inner
    .replace(/<a\b[^>]*\bclass=["'][^"']*\bsorane-skip-link\b[^"']*["'][^>]*>[\s\S]*?<\/a>\s*/gi, "")
    .replace(/<div\b[^>]*\bid=["']sorane-main-content["'][^>]*>\s*<\/div>\s*/gi, "")
    .replace(/<script\b(?![^>]*type=["']application\/ld\+json["'])[^>]*>[\s\S]*?<\/script>/gi, "")
    .replace(/<table\b[\s\S]*?<\/table>/gi, (table) => `<div class="book-table-scroll">${table}</div>`)
    .trim();
}

export function extractChapterHeadings(innerHtml: string): WebPubHeading[] {
  const headings: WebPubHeading[] = [];
  const re = /<h([23])\b[^>]*\bid=["']([^"']+)["'][^>]*>([\s\S]*?)<\/h\1>/gi;
  for (const m of innerHtml.matchAll(re)) {
    const depth = Number(m[1]) as 2 | 3;
    const id = decodeBasicEntities(m[2]!).trim();
    const text = plainTextFromHtml(m[3]!).replace(/\s*#\s*$/, "").trim();
    if (id && text) {
      headings.push({ depth, id, text });
    }
  }
  return headings;
}

export function extractSearchChunksFromChapter(opts: {
  readonly pubId: string;
  readonly pubCode?: string;
  readonly mountPath: string;
  readonly relUrl: string;
  readonly title: string;
  readonly innerHtml: string;
  readonly lang: string;
  readonly timestamp?: string;
}): WebPubSearchChunk[] {
  const outRel = `${opts.mountPath}/${opts.relUrl}`;
  const source = `webpub:${outRel}`;
  const tags = [opts.pubId, opts.pubCode]
    .filter((v): v is string => typeof v === "string" && v.trim().length > 0)
    .map((v) => v.trim().toLowerCase())
    .join(",");

  // Split chapter body on h2 headings so search hits deep-link directly to #section-id
  const h2Re = /<h2\b[^>]*\bid=["']([^"']+)["'][^>]*>([\s\S]*?)<\/h2>/gi;
  const matches = [...opts.innerHtml.matchAll(h2Re)];
  const rawSections: Array<{ heading: string; slug: string; text: string }> = [];

  if (matches.length === 0) {
    const text = plainTextFromHtml(opts.innerHtml);
    if (text.length > 0) {
      rawSections.push({ heading: opts.title, slug: "", text });
    }
  } else {
    const intro = plainTextFromHtml(opts.innerHtml.slice(0, matches[0]!.index));
    if (intro.length > 0) {
      rawSections.push({ heading: opts.title, slug: "", text: intro });
    }
    for (let i = 0; i < matches.length; i++) {
      const m = matches[i]!;
      const start = (m.index ?? 0) + m[0].length;
      const end = i + 1 < matches.length ? matches[i + 1]!.index : opts.innerHtml.length;
      const slug = decodeBasicEntities(m[1]!).trim();
      const heading = plainTextFromHtml(m[2]!).replace(/\s*#\s*$/, "").trim();
      const body = plainTextFromHtml(opts.innerHtml.slice(start, end));
      const combined = heading ? `${heading}\n${body}`.trim() : body;
      if (combined.length > 0) {
        rawSections.push({ heading: heading || opts.title, slug, text: combined });
      }
    }
  }

  const chunks: WebPubSearchChunk[] = [];
  let idx = 0;
  for (const sec of rawSections) {
    // Split very long sections cleanly to keep search-index.json compact and snippets crisp
    for (let pos = 0; pos < sec.text.length; pos += MAX_CHUNK_CHARS) {
      const slice = sec.text.slice(pos, pos + MAX_CHUNK_CHARS).trim();
      if (!slice) continue;
      chunks.push({
        source,
        url: outRel,
        chunkIndex: idx++,
        text: slice,
        headingPath: sec.heading,
        headingSlug: sec.slug,
        docType: "article",
        title: opts.title,
        timestamp: opts.timestamp ?? "",
        tags,
        lang: opts.lang,
      });
    }
  }
  return chunks;
}

function discoverReadingOrder(
  sourceReal: string,
  manifest: RawWebPubManifest | null,
  lang: string,
): WebPubChapterItem[] {
  const items: WebPubChapterItem[] = [];
  const seen = new Set<string>();

  if (manifest && Array.isArray(manifest.readingOrder)) {
    for (const raw of manifest.readingOrder) {
      let rawUrl: string | undefined;
      let rawName: string | undefined;
      let isContents = false;
      if (typeof raw === "string") {
        rawUrl = raw;
      } else if (raw && typeof raw === "object" && !Array.isArray(raw)) {
        const rec = raw as Record<string, unknown>;
        if (typeof rec.url === "string") rawUrl = rec.url;
        if (typeof rec.name === "string") rawName = rec.name;
        if (rec.rel === "contents") isContents = true;
      }
      if (!rawUrl) continue;
      const relUrl = sanitizeBundleRelPath(rawUrl);
      if (!relUrl || !relUrl.endsWith(".html") || seen.has(relUrl)) continue;
      const abs = resolve(sourceReal, relUrl);
      if (!existsSync(abs)) continue;
      seen.add(relUrl);
      const segments = relUrl.split("/");
      const partId = isContents || segments.length === 1 ? "_contents" : segments[0]!;
      const partTitle =
        partId === "_contents"
          ? lang.toLowerCase().startsWith("ja")
            ? "目次・案内"
            : "Contents"
          : humanizePartSlug(partId, lang);
      items.push({
        relUrl,
        title: rawName?.trim() || relUrl.replace(/\.html$/, ""),
        partId,
        partTitle,
        ...(isContents || relUrl === "toc.html" ? { isContents: true } : {}),
      });
    }
  }

  // Fallback: parse toc.html links if publication.json lacked readingOrder
  if (items.length === 0) {
    const tocPath = join(sourceReal, "toc.html");
    if (existsSync(tocPath)) {
      const tocHtml = readFileSync(tocPath, "utf8");
      items.push({
        relUrl: "toc.html",
        title: extractHtmlTitle(tocHtml) ?? (lang.toLowerCase().startsWith("ja") ? "目次" : "Table of Contents"),
        partId: "_contents",
        partTitle: lang.toLowerCase().startsWith("ja") ? "目次・案内" : "Contents",
        isContents: true,
      });
      seen.add("toc.html");
      const linkRe = /<a\b[^>]*\bhref=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi;
      for (const m of tocHtml.matchAll(linkRe)) {
        const relUrl = sanitizeBundleRelPath(m[1]!);
        if (!relUrl || !relUrl.endsWith(".html") || seen.has(relUrl)) continue;
        if (!existsSync(resolve(sourceReal, relUrl))) continue;
        seen.add(relUrl);
        const segments = relUrl.split("/");
        const partId = segments.length === 1 ? "_contents" : segments[0]!;
        items.push({
          relUrl,
          title: plainTextFromHtml(m[2]!) || relUrl.replace(/\.html$/, ""),
          partId,
          partTitle: humanizePartSlug(partId, lang),
        });
      }
    }
  }

  return items;
}

function discoverEditions(
  sourceReal: string,
  configured: readonly WebPubPublicationEditionLink[] | undefined,
): WebPubPublicationEditionLink[] {
  if (configured && configured.length > 0) {
    return configured.filter((ed) => ed.label.trim().length > 0 && isSafeUrl(ed.href));
  }
  const found: WebPubPublicationEditionLink[] = [];
  if (existsSync(join(sourceReal, "slides", "index.html"))) {
    found.push({ label: "Slides", href: "slides/", format: "HTML" });
  }
  for (const name of readdirSync(sourceReal).sort()) {
    if (name.endsWith(".pdf")) {
      found.push({ label: "PDF", href: name, format: "PDF/A-3b" });
    } else if (name.endsWith(".epub")) {
      found.push({ label: "EPUB", href: name, format: "EPUB 3.3" });
    }
  }
  return found;
}

function copyBundleTreeSkippingWrapped(
  sourceReal: string,
  destRoot: string,
  wrappedRelSet: ReadonlySet<string>,
  relDir = "",
): void {
  const currentSrc = relDir ? join(sourceReal, relDir) : sourceReal;
  const entries = readdirSync(currentSrc, { withFileTypes: true });
  for (const entry of entries) {
    const childRel = relDir ? `${relDir}/${entry.name}` : entry.name;
    const childSrc = join(sourceReal, childRel);
    if (entry.isSymbolicLink()) continue;
    if (entry.isDirectory()) {
      copyBundleTreeSkippingWrapped(sourceReal, destRoot, wrappedRelSet, childRel);
    } else if (entry.isFile()) {
      if (wrappedRelSet.has(childRel)) continue;
      const safeSrc = assertFileConfined(sourceReal, childSrc, "webpub bundle asset");
      const safeDest = resolveSafeUnderDir(destRoot, childRel, "webpub output asset");
      mkdirSync(dirname(safeDest), { recursive: true });
      copyFileSync(safeSrc, safeDest);
    }
  }
}

function readerLabels(lang: string) {
  if (lang.toLowerCase().startsWith("ja")) {
    return {
      overview: "概要へ戻る",
      contents: "目次",
      chaptersMenu: "章一覧",
      chaptersNav: "章ナビゲーション",
      onThisChapter: "この章の目次",
      editions: "他形式",
      prevChapter: "前の章",
      nextChapter: "次の章",
      chapterPager: "章の前後移動",
    };
  }
  return {
    overview: "Overview",
    contents: "Table of Contents",
    chaptersMenu: "Chapters",
    chaptersNav: "Book chapters",
    onThisChapter: "On this chapter",
    editions: "Editions",
    prevChapter: "Previous",
    nextChapter: "Next",
    chapterPager: "Chapter navigation",
  };
}

function resolvePublicationHref(
  fromOutRel: string,
  mountPath: string,
  href: string,
): string {
  if (/^https?:\/\//i.test(href) || href.startsWith("/")) return href;
  const clean = href.replace(/^\.\//, "");
  if (clean.endsWith("/")) {
    const dirTarget = `${mountPath}/${clean}index.html`;
    return relLinkFrom(fromOutRel, dirTarget).replace(/index\.html$/, "");
  }
  return relLinkFrom(fromOutRel, `${mountPath}/${clean}`);
}

function statusBadgeClass(status: string): string {
  const s = status.toLowerCase();
  if (s.includes("draft") || s.includes("review")) return "pub-badge--draft";
  if (s.includes("deprecated") || s.includes("retired")) return "pub-badge--deprecated";
  if (s.includes("stable") || s.includes("living") || s.includes("normative")) return "pub-badge--stable";
  return "pub-badge--info";
}

export function renderWebPubReaderBody(opts: {
  readonly mountPath: string;
  readonly pubTitle: string;
  readonly code?: string;
  readonly version?: string;
  readonly status?: string;
  readonly tlp?: string;
  readonly landingHref?: string;
  readonly current: WebPubChapterItem;
  readonly readingOrder: readonly WebPubChapterItem[];
  readonly headings: readonly WebPubHeading[];
  readonly editions: readonly WebPubPublicationEditionLink[];
  readonly innerHtml: string;
  readonly lang: string;
}): string {
  const labels = readerLabels(opts.lang);
  const fromOutRel = `${opts.mountPath}/${opts.current.relUrl}`;

  // Group reading order by part preserving sequence
  const groups: Array<{ partId: string; partTitle: string; items: WebPubChapterItem[] }> = [];
  for (const item of opts.readingOrder) {
    let group = groups[groups.length - 1];
    if (!group || group.partId !== item.partId) {
      group = { partId: item.partId, partTitle: item.partTitle, items: [] };
      groups.push(group);
    }
    group.items.push(item);
  }

  // Build top reader bar
  const badges: string[] = [];
  if (opts.code) {
    badges.push(`<span class="pub-badge pub-badge--code">${escapeHtml(opts.code)}</span>`);
  }
  if (opts.status || opts.version) {
    const label = [opts.status?.toUpperCase(), opts.version ? `v${opts.version.replace(/^v/i, "")}` : undefined]
      .filter(Boolean)
      .join(" ");
    const cls = opts.status ? statusBadgeClass(opts.status) : "pub-badge--info";
    badges.push(`<span class="pub-badge ${cls}">${escapeHtml(label)}</span>`);
  }
  if (opts.tlp) {
    const tlpText = /^tlp:/i.test(opts.tlp) ? opts.tlp.toUpperCase() : `TLP:${opts.tlp.toUpperCase()}`;
    badges.push(`<span class="pub-badge pub-badge--tlp">${escapeHtml(tlpText)}</span>`);
  }

  const landingLink =
    opts.landingHref && isSafeUrl(opts.landingHref)
      ? `<a class="book-back-link" href="${escapeHtml(opts.landingHref)}">← ${escapeHtml(labels.overview)}</a>`
      : "";

  const editionLinks = opts.editions
    .map((ed) => {
      const resolved = resolvePublicationHref(fromOutRel, opts.mountPath, ed.href);
      if (!isSafeUrl(resolved)) return "";
      const fmt = ed.format ? ` <span class="book-edition-fmt">${escapeHtml(ed.format)}</span>` : "";
      return `<a class="book-edition-pill" href="${escapeHtml(resolved)}">${escapeHtml(ed.label)}${fmt}</a>`;
    })
    .filter(Boolean);

  const topbar =
    `<div class="book-topbar">\n` +
    `<div class="book-topbar-meta">\n` +
    `${landingLink}\n` +
    `<span class="book-topbar-title">${escapeHtml(opts.pubTitle)}</span>\n` +
    (badges.length > 0 ? `<span class="book-topbar-badges">${badges.join("")}</span>\n` : "") +
    `</div>\n` +
    (editionLinks.length > 0
      ? `<nav class="book-editions-bar" aria-label="${escapeHtml(labels.editions)}">\n${editionLinks.join("\n")}\n</nav>\n`
      : "") +
    `</div>\n`;

  // Left sidebar chapter tree (native <details open> for Strict-CSP zero-JS collapsibility)
  const navGroupsHtml = groups
    .map((group) => {
      const hasCurrent = group.items.some((item) => item.relUrl === opts.current.relUrl);
      const listItems = group.items
        .map((item) => {
          const href = relLinkFrom(fromOutRel, `${opts.mountPath}/${item.relUrl}`);
          const currentAttr = item.relUrl === opts.current.relUrl ? ' aria-current="page"' : "";
          return `<li class="book-nav-item"><a class="book-nav-link" href="${escapeHtml(href)}"${currentAttr}>${escapeHtml(item.title)}</a></li>`;
        })
        .join("\n");
      return (
        `<details class="book-part" open${hasCurrent ? ' data-active-part="true"' : ""}>\n` +
        `<summary class="book-part-title">${escapeHtml(group.partTitle)}</summary>\n` +
        `<ol class="book-nav-list">\n${listItems}\n</ol>\n` +
        `</details>`
      );
    })
    .join("\n");

  const leftNavInner =
    `<nav class="book-sidebar-nav" aria-label="${escapeHtml(labels.chaptersNav)}">\n` +
    `${navGroupsHtml}\n` +
    `</nav>\n`;

  const leftAside =
    `<aside class="book-sidebar">\n` +
    `<details class="book-nav-toggle">\n` +
    `<summary>${escapeHtml(labels.chaptersMenu)}</summary>\n` +
    `${leftNavInner}` +
    `</details>\n` +
    `<div class="book-sidebar-desktop">\n${leftNavInner}</div>\n` +
    `</aside>\n`;

  // Chapter-level Prev / Next pager following readingOrder
  const currentIdx = opts.readingOrder.findIndex((c) => c.relUrl === opts.current.relUrl);
  const prevItem = currentIdx > 0 ? opts.readingOrder[currentIdx - 1] : undefined;
  const nextItem =
    currentIdx >= 0 && currentIdx < opts.readingOrder.length - 1
      ? opts.readingOrder[currentIdx + 1]
      : undefined;

  let pagerHtml = "";
  if (prevItem || nextItem) {
    const prevCard = prevItem
      ? `<a class="docs-pager-card docs-pager-prev" href="${escapeHtml(relLinkFrom(fromOutRel, `${opts.mountPath}/${prevItem.relUrl}`))}">` +
        `<span class="docs-pager-label">${escapeHtml(labels.prevChapter)}</span>` +
        `<span class="docs-pager-title">${escapeHtml(prevItem.title)}</span>` +
        `</a>`
      : `<span class="docs-pager-spacer" aria-hidden="true"></span>`;
    const nextCard = nextItem
      ? `<a class="docs-pager-card docs-pager-next" href="${escapeHtml(relLinkFrom(fromOutRel, `${opts.mountPath}/${nextItem.relUrl}`))}">` +
        `<span class="docs-pager-label">${escapeHtml(labels.nextChapter)}</span>` +
        `<span class="docs-pager-title">${escapeHtml(nextItem.title)}</span>` +
        `</a>`
      : `<span class="docs-pager-spacer" aria-hidden="true"></span>`;
    pagerHtml =
      `<nav class="docs-pager book-pager" aria-label="${escapeHtml(labels.chapterPager)}">\n` +
      `${prevCard}\n${nextCard}\n` +
      `</nav>\n`;
  }

  // Right sticky in-chapter section TOC rail
  const tocItems = opts.headings
    .map((h) => {
      const cls = h.depth === 3 ? ' class="book-toc-depth-3"' : "";
      return `<li${cls}><a href="#${escapeHtml(h.id)}">${escapeHtml(h.text)}</a></li>`;
    })
    .join("\n");

  const rightRail =
    opts.headings.length >= 2 || editionLinks.length > 0
      ? `<aside class="book-toc-rail" aria-label="${escapeHtml(labels.onThisChapter)}">\n` +
        (opts.headings.length >= 2
          ? `<nav class="book-toc-box" aria-label="${escapeHtml(labels.onThisChapter)}">\n` +
            `<p class="book-toc-title">${escapeHtml(labels.onThisChapter)}</p>\n` +
            `<ul class="book-toc-list">\n${tocItems}\n</ul>\n` +
            `</nav>\n`
          : "") +
        (editionLinks.length > 0
          ? `<div class="book-rail-editions">\n` +
            `<p class="book-toc-title">${escapeHtml(labels.editions)}</p>\n` +
            `<div class="book-rail-editions-list">${editionLinks.join("\n")}</div>\n` +
            `</div>\n`
          : "") +
        `</aside>\n`
      : "";

  const articleKindClass = opts.current.isContents ? " book-toc-page" : "";

  return (
    `<div class="book-reader">\n` +
    `${topbar}` +
    `<div class="book-shell">\n` +
    `${leftAside}` +
    `<article class="book-article${articleKindClass}">\n` +
    `<div class="sorane-document book-content">\n${opts.innerHtml}\n</div>\n` +
    `${pagerHtml}` +
    `</article>\n` +
    `${rightRail}` +
    `</div>\n` +
    `</div>\n`
  );
}

function resolvePublicationSourceDir(
  cwd: string,
  pub: WebPubPublicationConfig,
): string | null {
  let safeSubdir: string | undefined;
  if (pub.source_subdir !== undefined) {
    const cleaned = sanitizeBundleRelPath(pub.source_subdir);
    if (!cleaned) {
      throw new Error(`unsafe publication source_subdir: ${pub.source_subdir}`);
    }
    safeSubdir = cleaned;
  }
  const candidates: string[] = [];
  if (pub.source_env && process.env[pub.source_env]) {
    candidates.push(process.env[pub.source_env]!);
  }
  if (pub.source_dir) {
    candidates.push(isAbsolute(pub.source_dir) ? pub.source_dir : resolve(cwd, pub.source_dir));
  }
  for (const baseDir of candidates) {
    const dir = safeSubdir
      ? resolveSafeUnderDir(baseDir, safeSubdir, "publication source_subdir")
      : baseDir;
    if (
      existsSync(dir) &&
      statSync(dir).isDirectory() &&
      (existsSync(join(dir, "publication.json")) || existsSync(join(dir, "toc.html")))
    ) {
      return realpathSync(dir);
    }
  }
  return null;
}

/**
 * Mount configured `build.publications` WebPub / `spec-suite` bundles into `dist/<mount_path>/`,
 * wrapping every `readingOrder` chapter and `toc.html` in the 3-column DADS v2.1 Book Reader
 * chrome while preserving PDF, EPUB, slide decks, and machine-readable artifacts, and returning
 * chapter search chunks for site-wide full-text search & WebMCP indexing.
 */
export function emitWebPubPublications(ctx: BuildContext): WebPubMountResult[] {
  const publications = ctx.config.build.publications;
  if (!publications || publications.length === 0) return [];

  const results: WebPubMountResult[] = [];
  const siteLicense = resolveSiteLicense(ctx.config.site);

  for (const pub of publications) {
    const mountPath = sanitizePublicationMountPath(pub.mount_path ?? pub.id);
    const sourceReal = resolvePublicationSourceDir(ctx.cwd, pub);
    const isOptional = pub.optional ?? Boolean(pub.source_env);

    if (!sourceReal) {
      if (isOptional) {
        process.stdout.write(
          `[sorane] publication "${pub.id}": no prebuilt WebPub bundle found (skipping /${mountPath}/)\n`,
        );
        continue;
      }
      throw new Error(
        `publication "${pub.id}" source directory not found or missing publication.json / toc.html`,
      );
    }

    const manifest = readJsonIfExists<RawWebPubManifest>(join(sourceReal, "publication.json"));
    const specIr = readJsonIfExists<RawSpecIr>(join(sourceReal, "spec-ir.json"));
    const pubLang =
      typeof manifest?.inLanguage === "string" && manifest.inLanguage.trim().length > 0
        ? manifest.inLanguage.trim()
        : ctx.config.site.lang;
    const pubTitle =
      pub.title ??
      (typeof manifest?.name === "string" && manifest.name.trim().length > 0
        ? manifest.name.trim()
        : typeof specIr?.title === "string" && specIr.title.trim().length > 0
          ? specIr.title.trim()
          : pub.id);
    const pubCode =
      pub.code ??
      (typeof specIr?.suite_id === "string" && specIr.suite_id.trim().length > 0
        ? specIr.suite_id.trim()
        : undefined);
    const pubVersion =
      pub.version ??
      (typeof specIr?.version === "string" && specIr.version.trim().length > 0
        ? specIr.version.trim()
        : undefined);

    const readingOrder = discoverReadingOrder(sourceReal, manifest, pubLang);
    const editions = discoverEditions(sourceReal, pub.editions);
    const destRoot = resolveSafeUnderDir(ctx.outDir, mountPath, "publication mount root");
    rmSync(destRoot, { recursive: true, force: true });
    mkdirSync(destRoot, { recursive: true });

    const wrappedRelSet = new Set(readingOrder.map((c) => c.relUrl));
    copyBundleTreeSkippingWrapped(sourceReal, destRoot, wrappedRelSet);

    const pubSearchChunks: WebPubSearchChunk[] = [];
    let pagesWrapped = 0;

    for (const chapter of readingOrder) {
      const srcAbs = assertFileConfined(
        sourceReal,
        resolve(sourceReal, chapter.relUrl),
        "webpub chapter html",
      );
      const rawHtml = readFileSync(srcAbs, "utf8");
      const outRel = `${mountPath}/${chapter.relUrl}`;
      const rootPrefix = rootPrefixFromRel(outRel);
      const pageLang = extractHtmlLang(rawHtml) ?? pubLang;
      const chapterTitle = extractHtmlTitle(rawHtml) ?? chapter.title;
      const description = extractMetaContent(rawHtml, "description");
      const status = pub.status ?? extractMetaContent(rawHtml, "sorane.doc-status");
      const tlp = pub.tlp ?? extractMetaContent(rawHtml, "sorane.classification");
      const issued = extractMetaContent(rawHtml, "dcterms.issued");
      const innerHtml = extractDocumentInnerHtml(rawHtml);
      const headings = chapter.isContents ? [] : extractChapterHeadings(innerHtml);
      const stylesheets = extractLinkedStylesheets(rawHtml);
      const jsonLdScripts = extractJsonLdScripts(rawHtml);
      const headerChrome = ctx.headerSearchFor(rootPrefix, { isSearch: false });

      const extraHead: string[] = [
        ...stylesheets.map((href) => `<link rel="stylesheet" href="${escapeHtml(href)}">`),
        ...(ctx.pageEmitBase.designSystemStylesheet
          ? [
              `<link rel="stylesheet" href="${escapeHtml(rootPrefix + ctx.pageEmitBase.designSystemStylesheet)}">`,
            ]
          : []),
        ...jsonLdScripts,
        ...(headerChrome.extraHead ?? []),
      ];

      const bodyHtml = renderWebPubReaderBody({
        mountPath,
        pubTitle,
        code: pubCode,
        version: pubVersion,
        status,
        tlp,
        landingHref: pub.landing_href,
        current: chapter,
        readingOrder,
        headings,
        editions,
        innerHtml,
        lang: pageLang,
      });

      const canonicalUrl =
        ctx.baseUrl.length > 0 ? `${ctx.baseUrl.replace(/\/$/, "")}/${outRel}` : undefined;
      const fullHtml = buildPage({
        title: `${chapterTitle} — ${pubTitle}`,
        siteTitle: ctx.config.site.title,
        bodyHtml,
        rootPrefix,
        description,
        canonicalUrl,
        lang: pageLang,
        feedPath: ctx.buildOutputs.feed ? "feed.xml" : undefined,
        showArchiveNav: ctx.showArchiveInHeader,
        searchPath: ctx.searchNavPath,
        pageKind: "article",
        bookLayout: true,
        headerSearchHtml: headerChrome.headerSearchHtml,
        extraHead,
        siteFooterInfoHtml: renderSiteFooterInfo(ctx.config.site, rootPrefix, pageLang),
        siteLicense,
        dcatCatalogLinks: ctx.dcatCatalogLinks,
        usagePolicyMeta: ctx.pageEmitBase.usagePolicyMeta,
        usagePolicyFooterHtml: ctx.pageEmitBase.usagePolicyFooterHtml,
      });

      const outAbs = resolveSafeUnderDir(ctx.outDir, outRel, "webpub wrapped chapter output");
      mkdirSync(dirname(outAbs), { recursive: true });
      writeFileSync(outAbs, fullHtml, "utf8");
      pagesWrapped += 1;
      ctx.builtPages += 1;
      ctx.siteEntries.push({ url: outRel, lastmod: issued, isIndex: false });

      if (pub.index_search !== false && !chapter.isContents) {
        const chapterChunks = extractSearchChunksFromChapter({
          pubId: pub.id,
          pubCode,
          mountPath,
          relUrl: chapter.relUrl,
          title: chapterTitle,
          innerHtml,
          lang: pageLang,
          timestamp: issued,
        });
        pubSearchChunks.push(...chapterChunks);
        ctx.recordGeneratedList(outRel, chapterTitle, pageLang, innerHtml);
      }
    }

    process.stdout.write(
      `[sorane] publication "${pub.id}": wrapped ${pagesWrapped} WebPub page(s) + ${pubSearchChunks.length} search chunk(s) → ${mountPath}/\n`,
    );
    results.push({
      id: pub.id,
      mountPath,
      title: pubTitle,
      pagesWrapped,
      searchChunks: pubSearchChunks,
    });
  }

  return results;
}
