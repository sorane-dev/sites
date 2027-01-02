import rehypeParse from "rehype-parse";
import { unified } from "unified";
import { visit } from "unist-util-visit";

export interface WebMcpListItem {
  readonly title: string;
  readonly href: string;
  readonly date?: string;
  readonly relation?: "prev" | "next";
}

export interface WebMcpListSection {
  readonly id: string;
  readonly title: string;
  readonly depth: 2;
  readonly body: string;
  readonly items: readonly WebMcpListItem[];
}

export function webMcpListSection(
  id: string,
  title: string,
  items: readonly WebMcpListItem[],
): WebMcpListSection {
  const visible = items
    .map((item) => ({ ...item, href: item.href.trim() }))
    .filter(
      ({ title, href }) =>
        title.trim() &&
        href.trim() &&
        !href.startsWith("//") &&
        !/[\\\u0000-\u001f]/.test(href) &&
        (!/^[a-z][a-z0-9+.-]*:/i.test(href) || /^https?:\/\//i.test(href)),
    );
  const safeTitle = title.replace(/[\r\n\x00-\x1f\x7f]+/g, " ").trim();
  const body = visible
    .map(({ title, href, date }) => {
      const label = title.replace(/\s+/g, " ").replace(/[\\[\]]/g, "\\$&");
      const target = href.replace(/[ <>]/g, encodeURIComponent);
      const safeDate = date ? date.replace(/[\r\n\x00-\x1f\x7f]+/g, " ").trim() : "";
      return `- [${label}](<${target}>)${safeDate ? ` — ${safeDate}` : ""}`;
    })
    .join("\n");
  return { id, title: safeTitle, depth: 2, body, items: visible };
}

const HTML_FRAGMENT_PARSER = unified().use(rehypeParse, { fragment: true }).freeze();

/** Project anchors from an engine-rendered list fragment, including pager links. */
export function webMcpGeneratedList(html: string, title: string, id = ""): WebMcpListSection {
  const tree = HTML_FRAGMENT_PARSER.parse(html);
  const dates = new Map<object, string>();
  visit(tree, "element", (node) => {
    if (node.tagName !== "li") return;
    let date: string | undefined;
    visit(node, "element", (item) => {
      if (!date && item.tagName === "time" && typeof item.properties.dateTime === "string") {
        date = item.properties.dateTime;
      }
    });
    if (date)
      visit(node, "element", (item) => {
        if (item.tagName === "a") dates.set(item, date!);
      });
  });
  const items: WebMcpListItem[] = [];
  visit(tree, "element", (node) => {
    if (node.tagName !== "a" || typeof node.properties.href !== "string") return;
    const text: string[] = [];
    visit(node, "text", (child) => {
      text.push(child.value);
    });
    const title = String(node.properties.ariaLabel ?? text.join("").trim());
    const date = dates.get(node);
    const rel = Array.isArray(node.properties.rel) ? node.properties.rel : [];
    const relation = rel.includes("prev") ? "prev" : rel.includes("next") ? "next" : undefined;
    items.push({
      title,
      href: node.properties.href,
      ...(date ? { date } : {}),
      ...(relation ? { relation } : {}),
    });
  });
  return webMcpListSection(id, title, items);
}

interface WebMcpListPage {
  readonly url: string;
  body?: string;
  body_format?: string;
  sections?: readonly { id: string }[];
  items?: readonly WebMcpListItem[];
}

/** Add public list sections after a site customizes its generated pages. */
export function extendWebMcpLists(
  manifest: { features: { read_page: boolean }; pages: readonly WebMcpListPage[] },
  pageUrl: string,
  sections: readonly WebMcpListSection[],
): void {
  if (!manifest.features.read_page) return;
  const page = manifest.pages.find((page) => page.url === pageUrl);
  if (!page || page.body_format !== "markdown")
    throw new Error(`Unknown WebMCP Markdown page: ${pageUrl}`);
  const used = new Set(page.sections?.map((section) => section.id));
  for (const section of sections) {
    if (!section.id || used.has(section.id))
      throw new Error(`Invalid or duplicate WebMCP section: ${pageUrl}#${section.id}`);
    used.add(section.id);
  }
  page.body = [
    page.body,
    ...sections.map(
      (section) =>
        `## ${section.title.replace(/[\r\n\x00-\x1f\x7f]+/g, " ").trim()}\n\n${section.body}`,
    ),
  ]
    .filter(Boolean)
    .join("\n\n");
  page.sections = [...(page.sections ?? []), ...sections];
  page.items = [...(page.items ?? []), ...sections.flatMap((section) => section.items)];
}
