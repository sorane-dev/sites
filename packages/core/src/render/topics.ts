import type { OkfConcept } from "@sorane/okf";
import { escapeHtml as esc } from "./render.ts";
import { relLinkFrom } from "./ssg.ts";

export type TopicRegistry = Readonly<
  Record<
    string,
    {
      readonly title: string;
      readonly group?: string;
      readonly archive_tag?: string;
      readonly aliases?: readonly string[];
    }
  >
>;

const kinds = ["article", "faq", "reference", "glossary-term"] as const;
type Kind = (typeof kinds)[number];
interface Item {
  kind: Kind;
  href: string;
  title: string;
  date: string;
}
interface Topic {
  id: string;
  title: string;
  group?: string;
  archiveTag?: string;
  items: Item[];
}
interface Section {
  anchorId?: string;
  label: string;
}
const normalize = (s: string) => s.normalize("NFKC").trim().toLowerCase();
const markdownLink = (title: string, href: string) =>
  `- [${title.replace(/[\\[\]]/g, "\\$&")}](<${href.replace(/>/g, "%3E")}>)`;
const pathFor = (id: string) => "topics/" + id + ".html";

/** One registry per build. Only include entries supplied by the page publication loop. */
export class TopicIndex {
  private readonly names = new Map<string, Topic>();
  private readonly topics: Topic[] = [];
  private readonly byUrl = new Map<string, Topic[]>();

  constructor(registry: TopicRegistry) {
    if (!registry || typeof registry !== "object" || Array.isArray(registry)) {
      throw new Error("build.topics must map stable IDs to topic definitions");
    }
    for (const [id, spec] of Object.entries(registry)) {
      if (
        !/^[a-z][a-z0-9-]*$/.test(id) ||
        id === "index" ||
        typeof spec?.title !== "string" ||
        (spec.group !== undefined && (typeof spec.group !== "string" || !spec.group.trim())) ||
        (spec.aliases !== undefined && !Array.isArray(spec.aliases))
      ) {
        throw new Error("Invalid topic definition: " + id);
      }
      const topic: Topic = {
        id,
        title: spec.title,
        group: spec.group,
        archiveTag: spec.archive_tag,
        items: [],
      };
      this.topics.push(topic);
      for (const name of [
        id,
        spec.title,
        ...(spec.aliases ?? []),
        ...(spec.archive_tag !== undefined ? [spec.archive_tag] : []),
      ]) {
        if (typeof name !== "string" || !normalize(name) || /[,\r\n]/u.test(name)) {
          throw new Error("Invalid topic name for " + id);
        }
        const key = normalize(name);
        if (this.names.has(key) && this.names.get(key) !== topic) {
          throw new Error("Ambiguous topic name: " + name);
        }
        this.names.set(key, topic);
      }
    }
  }

  private add(item: Item, tags: unknown): void {
    const values = typeof tags === "string" ? [tags] : tags;
    if (!Array.isArray(values) || !values.length) throw new Error("Missing tags for " + item.href);
    const unique = new Set<Topic>();
    for (const value of values) {
      const topic = typeof value === "string" && this.names.get(normalize(value));
      if (!topic) throw new Error("Unknown topic in " + item.href + ": " + String(value));
      unique.add(topic);
    }
    for (const topic of unique) topic.items.push(item);
    this.byUrl.set(item.href, [...unique]);
  }

  collect(
    concept: OkfConcept,
    kind: string,
    href: string,
    sections: readonly Section[] = [],
  ): void {
    if (!kinds.some((k) => k === kind)) return;
    const item = { kind: kind as Kind, href, title: concept.title, date: concept.timestamp ?? "" };
    const map = concept.frontmatter.section_tags;
    if (map === undefined) {
      if (concept.tags?.length) this.add(item, concept.frontmatter.tags ?? concept.tags);
      return;
    }
    if (
      (kind !== "faq" && kind !== "reference") ||
      !map ||
      typeof map !== "object" ||
      Array.isArray(map)
    ) {
      throw new Error("Invalid section_tags on " + href);
    }
    const remaining = new Set(Object.keys(map));
    for (const { anchorId, label } of sections) {
      if (!anchorId && kind === "reference") continue; // Ungrouped headings are allowed for document categories.
      if (
        !anchorId ||
        !/^[a-zA-Z0-9][a-zA-Z0-9_-]*$/.test(anchorId) ||
        !remaining.delete(anchorId)
      ) {
        throw new Error("Missing or duplicate section_tags anchor in " + href + ": " + label);
      }
      const tags = (map as Record<string, unknown>)[anchorId];
      if (!Array.isArray(tags) || !tags.length)
        throw new Error("Missing tags for " + href + "#" + anchorId);
      this.add({ ...item, title: label, href: href + "#" + anchorId }, [
        ...(concept.tags ?? []),
        ...tags,
      ]);
    }
    if (remaining.size)
      throw new Error("Unknown section_tags anchor in " + href + ": " + [...remaining].join(", "));
  }

  archiveTags(tags?: readonly string[]): string[] {
    return [...new Set((tags ?? []).map((t) => this.names.get(normalize(t))?.archiveTag ?? t))];
  }

  ids(href: string): string[] | undefined {
    return this.byUrl.get(href)?.map((t) => t.id);
  }

  links(href: string): string {
    const topics = this.byUrl.get(href);
    if (!topics) return "";
    return (
      '<p class="article-tags topic-links">' +
      topics
        .map(
          ({ id, title }) =>
            '<a class="article-tag" rel="tag" data-topic="' +
            id +
            '" href="' +
            esc(relLinkFrom(href, pathFor(id))) +
            '">' +
            esc(title) +
            "</a>",
        )
        .join(" ") +
      "</p>"
    );
  }

  searchTags(href: string, anchor: string, existing: string): string {
    const topics = this.byUrl.get(href + "#" + anchor) ?? this.byUrl.get(href);
    if (!topics) return existing;
    return [
      ...new Set(
        [...existing.split(","), ...topics.flatMap((t) => [t.id, normalize(t.title)])].filter(
          Boolean,
        ),
      ),
    ].join(",");
  }

  glossaryLinks(from: string, lang: string): string {
    const links = this.topics.flatMap((topic) => {
      const count = topic.items.filter((i) => i.kind === "glossary-term").length;
      if (!count) return [];
      const url = relLinkFrom(from, pathFor(topic.id)) + "#glossary-term";
      return [
        '<a class="article-tag" href="' +
          esc(url) +
          '">' +
          esc(topic.title) +
          " (" +
          count +
          ")</a>",
      ];
    });
    if (!links.length) return "";
    const label = lang.startsWith("ja") ? "タグから用語を探す" : "Browse terms by topic";
    return (
      '<details class="glossary-topics"><summary>' +
      label +
      '</summary><p class="article-tags">' +
      links.join(" ") +
      "</p></details>"
    );
  }

  pages(lang: string) {
    const ja = lang.startsWith("ja");
    const title = ja ? "タグ一覧" : "Topics";
    const labels = ja
      ? ["記事", "FAQ", "関連文書", "用語集"]
      : ["Articles", "FAQ", "References", "Glossary"];
    const active = this.topics.filter((t) => t.items.length);
    const pages = active.map((topic) => {
      const outRel = pathFor(topic.id);
      const groups = kinds
        .map((kind, i) => ({
          kind,
          label: labels[i],
          rows: topic.items.filter((item) => item.kind === kind),
        }))
        .filter((g) => g.rows.length);
      const jumps = groups.map(
        (g) => '<a href="#' + g.kind + '">' + g.label + " (" + g.rows.length + ")</a>",
      );
      const sections = groups.map(({ kind, label, rows }) => {
        if (kind === "article") rows.sort((a, b) => b.date.localeCompare(a.date));
        if (kind === "glossary-term") rows.sort((a, b) => a.title.localeCompare(b.title, lang));
        const links = rows.map(
          (row) =>
            '<li><a href="' +
            esc(relLinkFrom(outRel, row.href)) +
            '">' +
            esc(row.title) +
            "</a></li>",
        );
        return (
          '<section id="' +
          kind +
          '"><h2>' +
          label +
          "</h2><ul>" +
          links.join("") +
          "</ul></section>"
        );
      });
      const bodyHtml =
        '<article class="topic-page"><a href="index.html">' +
        title +
        "</a><h1>" +
        esc(topic.title) +
        "</h1><nav>" +
        jumps.join(" ") +
        "</nav>" +
        sections.join("") +
        "</article>";
      const toolSections = groups.map(({ kind, label, rows }) => ({
        id: String(kind),
        title: label,
        depth: 2 as const,
        body: rows.map((row) => markdownLink(row.title, relLinkFrom(outRel, row.href))).join("\n"),
      }));
      return { outRel, title: topic.title, bodyHtml, toolSections };
    });
    const groups = new Map<string, string[]>();
    for (const t of active) {
      const group = t.group ?? "";
      const rows = groups.get(group) ?? [];
      rows.push(
        '<li><a href="' + t.id + '.html">' + esc(t.title) + " (" + t.items.length + ")</a></li>",
      );
      groups.set(group, rows);
    }
    const directory = [...groups]
      .map(
        ([group, rows]) =>
          (group ? "<h2>" + esc(group) + "</h2>" : "") +
          '<ul class="topic-directory">' +
          rows.join("") +
          "</ul>",
      )
      .join("");
    pages.push({
      outRel: pathFor("index"),
      title,
      bodyHtml: '<article class="topic-page"><h1>' + title + "</h1>" + directory + "</article>",
      toolSections: [
        {
          id: "",
          title,
          depth: 2,
          body: active.map((t) => markdownLink(t.title, t.id + ".html")).join("\n"),
        },
      ],
    });
    return pages;
  }
}
