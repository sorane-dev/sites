import { toSnippet, type FtsWebIndex } from "./web-export.ts";

interface NavigationPage {
  url: string;
  title: string;
  doc_type: string;
  lang?: string;
  tags?: readonly string[];
  body?: string;
  items?: readonly { title: string }[];
  sections?: readonly {
    id: string;
    title: string;
    body: string;
    items?: readonly { title: string }[];
  }[];
}

/** Add public navigation pages and lists to an existing search index. */
export function indexPublicNavigation(
  index: FtsWebIndex,
  pages: readonly NavigationPage[],
  snippetOnly = false,
): void {
  const knownPages = new Set(index.chunks.map((chunk) => chunk.url));
  const knownSections = new Set(index.chunks.map((chunk) => `${chunk.url}#${chunk.heading_slug}`));
  for (const page of pages) {
    if (!page.body) continue;
    const add = (anchor: string, heading: string, text: string, type: string) => {
      const key = `${page.url}#${anchor}`;
      if (knownSections.has(key)) return;
      knownSections.add(key);
      index.chunks.push({
        source: page.url,
        url: page.url,
        title: page.title,
        doc_type: type,
        heading_slug: anchor,
        heading_path: heading,
        tags: page.tags?.join(",") ?? "",
        lang: page.lang,
        snippet: toSnippet(text),
        ...(snippetOnly ? {} : { text }),
      });
    };
    if (!knownPages.has(page.url)) {
      add(
        "",
        page.title,
        page.items?.map((item) => item.title).join("\n") || page.body,
        page.doc_type,
      );
    }
    for (const section of page.sections ?? []) {
      if (section.items?.length) {
        add(
          section.id,
          `${page.title} / ${section.title}`,
          section.items.map((item) => item.title).join("\n"),
          "reference",
        );
      }
    }
  }
}
