import { escapeXml } from "../security/html-escape.ts";

export interface SiteEntry {
  readonly url: string;
  readonly lastmod?: string;
  readonly isIndex: boolean;
}

function sanitizeRobotsLineValue(value: string): string {
  return value.replace(/[\r\n\x00-\x1f\x7f]/g, "").trim();
}

export function buildRobotsTxt(
  baseUrl: string,
  opts: {
    readonly disallow?: readonly string[];
    readonly contentSignal?: string;
  } = {},
): string {
  const lines = ["User-agent: *", "Allow: /"];
  for (const rawPath of opts.disallow ?? []) {
    const cleaned = sanitizeRobotsLineValue(rawPath);
    if (!cleaned) continue;
    const p = cleaned.startsWith("/") ? cleaned : `/${cleaned}`;
    lines.push(`Disallow: ${p}`);
  }
  const signal = opts.contentSignal ? sanitizeRobotsLineValue(opts.contentSignal) : "";
  if (signal) {
    lines.push(`Content-Signal: ${signal}`);
  }
  const cleanBase = sanitizeRobotsLineValue(baseUrl);
  if (cleanBase.length > 0) lines.push(`Sitemap: ${cleanBase}/sitemap.xml`);
  return lines.join("\n") + "\n";
}

export function buildSitemapXml(entries: readonly SiteEntry[], baseUrl: string): string {
  const abs = (u: string) => (baseUrl.length > 0 ? `${baseUrl}/${u}` : u);
  const urls = entries
    .map((e) => {
      const parts = [`    <loc>${escapeXml(abs(e.url))}</loc>`];
      if (e.lastmod) parts.push(`    <lastmod>${escapeXml(e.lastmod)}</lastmod>`);
      parts.push(`    <priority>${e.isIndex ? "0.8" : "0.5"}</priority>`);
      return `  <url>\n${parts.join("\n")}\n  </url>`;
    })
    .join("\n");
  return (
    '<?xml version="1.0" encoding="UTF-8"?>\n' +
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' +
    urls +
    "\n</urlset>\n"
  );
}

export interface LlmsTxtOptions {
  readonly siteTitle: string;
  readonly siteDescription: string;
  readonly baseUrl: string;
  readonly aiLabeledCount?: number;
  readonly diagramsEnabled?: boolean;
  readonly dcatCatalog?: boolean;
  readonly dcatTurtle?: boolean;
  readonly datapackage?: boolean;
  readonly csvwFiles?: readonly string[];
  readonly mcpEnabled?: boolean;
  /** When true, link `okf/site.okfc` (OKF Container Format). */
  readonly okfc?: boolean;
  /**
   * Additional / unit OKFC files (and optional site entry).
   * When set, listed after the default site.okfc line (if `okfc` is true).
   */
  readonly okfcBundles?: readonly {
    readonly path: string;
    readonly id?: string;
    readonly title?: string;
  }[];
  readonly extraSections?: readonly string[];
}

export interface FeedEntry {
  readonly title: string;
  readonly url: string;
  readonly id: string;
  readonly updated: string;
  readonly summary?: string;
  readonly digitalSourceCode?: string;
}

export function buildAtomFeed(
  entries: readonly FeedEntry[],
  opts: {
    siteTitle: string;
    siteDescription: string;
    baseUrl: string;
    feedPath?: string;
    websubHub?: string;
  },
): string {
  const feedUrl =
    opts.baseUrl.length > 0
      ? `${opts.baseUrl}/${opts.feedPath ?? "feed.xml"}`
      : opts.feedPath ?? "feed.xml";
  const updated =
    entries.length > 0
      ? entries[0]!.updated
      : new Date().toISOString();
  const items = entries
    .map((e) => {
      const summary = e.summary
        ? `<summary>${escapeXml(e.summary)}</summary>`
        : "";
      const category = e.digitalSourceCode
        ? `    <category term="ai-disclosure:${escapeXml(e.digitalSourceCode)}" scheme="http://cv.iptc.org/newscodes/digitalsourcetype" />\n`
        : "";
      return (
        `  <entry>\n` +
        `    <title>${escapeXml(e.title)}</title>\n` +
        `    <link href="${escapeXml(e.url)}" />\n` +
        `    <id>${escapeXml(e.id)}</id>\n` +
        `    <updated>${escapeXml(e.updated)}</updated>\n` +
        `${category}` +
        `${summary}\n` +
        `  </entry>`
      );
    })
    .join("\n");
  const hubUrl = opts.websubHub?.replace(/[\r\n\x00-\x1f\x7f]/g, "").trim();
  const validHub =
    hubUrl && /^https:\/\/[^\s<>"]+$/i.test(hubUrl)
      ? `  <link href="${escapeXml(hubUrl)}" rel="hub" />\n`
      : "";
  return (
    '<?xml version="1.0" encoding="utf-8"?>\n' +
    '<feed xmlns="http://www.w3.org/2005/Atom">\n' +
    `  <title>${escapeXml(opts.siteTitle)}</title>\n` +
    `  <subtitle>${escapeXml(opts.siteDescription)}</subtitle>\n` +
    `  <link href="${escapeXml(feedUrl)}" rel="self" />\n` +
    validHub +
    `  <link href="${escapeXml(opts.baseUrl.length > 0 ? opts.baseUrl + "/" : "")}" />\n` +
    `  <updated>${escapeXml(updated)}</updated>\n` +
    `  <id>${escapeXml(feedUrl)}</id>\n` +
    `${items}\n` +
    `</feed>\n`
  );
}

export function buildLlmsTxt(opts: LlmsTxtOptions): string {
  const abs = (u: string) =>
    /^https?:/.test(u) || opts.baseUrl.length === 0 ? u : `${opts.baseUrl}/${u}`;
  const lines = [
    `# ${opts.siteTitle}`,
    "",
    `> ${opts.siteDescription}`,
    "",
    "## Machine-readable",
    "",
    `- [OKF bundle](${abs("okf/bundle.tar.gz")}): all concepts as {type}/{slug}.md`,
    `- [Site catalog](${abs("catalog.jsonld")}): open datasets in \`dataset[]\`; other pages in \`hasPart[]\``,
  ];
  if (opts.okfc) {
    lines.push(
      `- [OKFC container](${abs("okf/site.okfc")}): site-wide SQLite OKF Container (FTS5)`,
    );
    lines.push(
      `- [OKFC registry](${abs("okf/registry.json")}): multi-bundle index (site + content units)`,
    );
  }
  if (opts.okfcBundles && opts.okfcBundles.length > 0) {
    for (const b of opts.okfcBundles) {
      if (b.path === "okf/site.okfc" && opts.okfc) continue;
      const label = b.title ?? b.id ?? b.path;
      lines.push(
        `- [OKFC unit: ${label}](${abs(b.path)}): FTS5 unit pack`,
      );
    }
  }
  if (opts.dcatCatalog) {
    lines.push(
      `- [DCAT catalog](${abs("catalog-dcat.jsonld")}): DCAT-AP JSON-LD for \`type: dataset\` pages only (portal harvest)`,
    );
    if (opts.dcatTurtle !== false) {
      lines.push(
        `- [DCAT catalog (Turtle)](${abs("catalog-dcat.ttl")}): DCAT-AP RDF/Turtle for \`type: dataset\` pages`,
      );
    }
  }
  if (opts.datapackage) {
    lines.push(
      `- [Frictionless Data Package](${abs("datapackage.json")}): Frictionless Data Package v2 manifest`,
    );
  }
  if (opts.csvwFiles && opts.csvwFiles.length > 0) {
    for (const p of opts.csvwFiles) {
      lines.push(`- [CSVW metadata](${abs(p)}): W3C CSV on the Web table schema`);
    }
  }
  if (opts.mcpEnabled) {
    lines.push(
      `- [Remote MCP endpoint](${abs("_mcp")}): read-only JSON-RPC 2.0 MCP server (Workers deployment)`,
    );
  }
  lines.push(`- [Sitemap](${abs("sitemap.xml")})`);
  if (opts.diagramsEnabled) {
    lines.push(
      "",
      "Mermaid fences in page bodies are preserved verbatim in sibling `.md` alternates and the OKF bundle.",
      "HTML pages may load client-side Mermaid (`assets/diagrams/sorane-mermaid-loader.mjs`) when fences are present.",
    );
  }
  if (opts.aiLabeledCount !== undefined && opts.aiLabeledCount > 0) {
    lines.push(
      "",
      "## AI content disclosure",
      "",
      "Articles may declare `digitalSourceType` (IPTC NewsCodes / schema.org) in OKF frontmatter.",
      "Published HTML includes JSON-LD `digitalSourceType` and optional EU transparency badges.",
      "Search index (`assets/search-index.json`) exposes `digital_source_type` per chunk when set; browser search has a source facet (ai-generated / human / disclosed).",
      "Atom feed (`feed.xml`) includes `category term` when disclosure is present.",
      "",
      `Labeled articles: ${opts.aiLabeledCount}`,
    );
  }
  if (opts.extraSections) {
    for (const block of opts.extraSections) {
      if (block.length > 0) lines.push(...block.split("\n"));
    }
  }
  lines.push("");
  return lines.join("\n");
}
