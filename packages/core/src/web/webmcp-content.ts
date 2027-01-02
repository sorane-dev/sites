import type { MarkPassage } from "./webmcp-passages.ts";
import type { WebMcpListItem } from "./webmcp-lists.ts";
import {
  parseStructuredHeading,
  parseTrustFields,
  type KnowledgeChunk,
  type KnowledgeIr,
  type OkfConcept,
} from "@sorane/okf";
import { parseAiDisclosure } from "../opendata/ai-disclosure.ts";
import { resolveWebMcpConfig, type SearchConfig } from "../config/config.ts";
import { SlugLedger } from "../render/heading-slug.ts";
import { processMarkdownToMdast } from "../markup/process-markdown.ts";
import { mdastNodeToPlainText } from "../markup/mdast-plaintext.ts";
import { rewriteLinks, stripDuplicateTitleHeading } from "../render/render.ts";
import {
  parseDistributions,
  parsePublisher,
  resolveLicenseUrl,
  resolveMediaType,
} from "../opendata/open-data.ts";

interface WebMcpPassage extends MarkPassage {
  readonly section?: string;
  readonly sources: NonNullable<OkfConcept["sources"]>;
}

export interface WebMcpPageMetadata {
  readonly lang: string;
  readonly updated?: string;
}

export interface WebMcpPack {
  readonly id: string;
  readonly path: string;
  readonly title?: string;
  readonly description?: string;
  readonly concept_count: number;
  readonly pages: readonly string[];
}

/** Publication dates only; never substitute the build time for missing metadata. */
export function webMcpUpdated(concept: OkfConcept): string | undefined {
  const value = concept.frontmatter.updated ?? concept.timestamp;
  if (typeof value !== "string" || !Number.isFinite(Date.parse(value))) return undefined;
  return new Date(value).toISOString();
}

/** Complete sections, including short/empty ones that search deliberately omits. */
export function webMcpSections(
  body: string,
  title: string,
  type?: string,
  anchoredReference = false,
) {
  const markdown = stripDuplicateTitleHeading(body, title);
  const tree = processMarkdownToMdast(markdown);
  const ledger = new SlugLedger();
  const headings = tree.children
    .filter((node) => node.type === "heading")
    .map((node) => {
      const text = mdastNodeToPlainText(node).trim();
      const { label, anchorId } =
        node.depth === 2 &&
        (type === "faq" || type === "glossary" || (type === "reference" && anchoredReference))
          ? parseStructuredHeading(text)
          : { label: text };
      return {
        id: anchorId ?? ledger.next(label),
        title: label,
        depth: node.depth,
        start: node.position!.start.offset!,
        end: node.position!.end.offset!,
      };
    });
  return headings.map((heading, i) => {
    // A section includes descendants until the next heading of equal or smaller depth.
    const next = headings.slice(i + 1).find((candidate) => candidate.depth <= heading.depth);
    return {
      id: heading.id,
      title: heading.title,
      depth: heading.depth,
      body: markdown.slice(heading.end, next?.start ?? markdown.length).trim(),
    };
  });
}

/** Project the shared content IR into opt-in public data, never a DOM scrape. */
export function buildWebMcpContent(
  ir: KnowledgeIr,
  opts: {
    readonly webmcp: SearchConfig["webmcp"];
    readonly markPassages?: ReadonlyMap<string, readonly MarkPassage[]>;
    readonly topicIds?: (href: string) => readonly string[] | undefined;
    readonly sourceToUrl: (source: string) => string;
    readonly metadataBySource: ReadonlyMap<string, WebMcpPageMetadata>;
    readonly machineReadable: boolean;
    readonly defaultLicense?: string;
    readonly publisher?: unknown;
    readonly packs: readonly WebMcpPack[];
    readonly siteLang?: string;
    readonly generatedPages?: readonly {
      outRel: string;
      title: string;
      lang?: string;
      toolSections: readonly {
        id: string;
        title: string;
        depth: 2;
        body: string;
        items?: readonly WebMcpListItem[];
      }[];
    }[];
  },
) {
  const features = resolveWebMcpConfig(opts.webmcp);
  const chunksByConcept = new Map<string, KnowledgeChunk[]>();
  if (features.read_page) {
    for (const chunk of ir.chunks) {
      const siblings = chunksByConcept.get(chunk.concept_id);
      if (siblings) siblings.push(chunk);
      else chunksByConcept.set(chunk.concept_id, [chunk]);
    }
  }
  const pages = ir.concepts.map((entry) => {
    const c = entry.concept;
    const source = entry.source_path!;
    const metadata = opts.metadataBySource.get(source);
    const url = opts.sourceToUrl(source);
    const disclosure = opts.machineReadable ? parseAiDisclosure(c.frontmatter) : null;
    const sectionSources = c.frontmatter.section_sources;
    const license =
      typeof c.frontmatter.license === "string" ? c.frontmatter.license : opts.defaultLicense;
    const markPassages =
      c.frontmatter.webmcp_passages === false ? undefined : opts.markPassages?.get(source);
    const sections =
      features.read_page || markPassages
        ? webMcpSections(c.body, c.title, c.type, c.frontmatter.section_tags !== undefined).map(
            (section) => {
              const tags = opts.topicIds?.(url + "#" + section.id);
              const rawSources =
                sectionSources &&
                typeof sectionSources === "object" &&
                Object.hasOwn(sectionSources, section.id)
                  ? (sectionSources as Record<string, unknown>)[section.id]
                  : undefined;
              const parsed =
                rawSources === undefined ? undefined : parseTrustFields({ sources: rawSources });
              if (parsed?.issues.length) {
                throw new Error(
                  `Invalid section_sources for ${source}#${section.id}: ${parsed.issues[0]!.message}`,
                );
              }
              return {
                ...section,
                body: rewriteLinks(section.body),
                tags,
                sources: parsed?.sources,
              };
            },
          )
        : [];
    const passageEntries: WebMcpPassage[] | undefined =
      markPassages?.map(({ heading, ...passage }) => {
        // Mark and Sites use different slug functions. Match the exact heading text
        // when the anchor differs and fall back to the page for ambiguous headings.
        const lastHeading = heading.at(-1);
        const matches = sections.filter((section) => section.title === lastHeading);
        const section =
          sections.find(
            (section) => section.id === passage.heading_id && section.title === lastHeading,
          ) ?? (matches.length === 1 ? matches[0] : undefined);
        return {
          ...passage,
          heading,
          section: section?.id,
          sources: section?.sources ?? c.sources ?? [],
        };
      }) ??
      (c.frontmatter.webmcp_passages === false
        ? undefined
        : chunksByConcept.get(entry.id)?.map((chunk) => {
            const section = sections.find((candidate) => candidate.id === chunk.heading_slug);
            const path = chunk.heading_path.split(" / ").filter(Boolean);
            const heading = path[0] === c.title ? path.slice(1) : path;
            return {
              id: `ir-${chunk.chunk_index}`,
              heading_id: chunk.heading_slug || null,
              heading,
              section: section?.id,
              text: chunk.text,
              sources: section?.sources ?? c.sources ?? [],
            };
          }));
    return {
      url,
      title: c.title,
      doc_type: c.type,
      lang: metadata?.lang,
      timestamp: c.timestamp,
      updated: metadata?.updated,
      tags: opts.topicIds?.(url) ?? c.tags ?? [],
      ...(features.read_page
        ? {
            body:
              entry.pack.body_format === "markdown"
                ? rewriteLinks(entry.pack.body)
                : entry.pack.body,
            body_format: entry.pack.body_format,
            sections,
            sources: c.sources ?? [],
            verified: c.verified ?? [],
            generated: c.generated,
            status: c.status,
            superseded_by: c.superseded_by,
            stale_after: c.stale_after,
            ...(disclosure ? { ai_disclosure: disclosure } : {}),
          }
        : {}),
      ...(passageEntries ? { passages: passageEntries } : {}),
      ...(features.datasets && c.type === "dataset"
        ? {
            dataset: {
              description: c.description,
              license: license ? { id: license, url: resolveLicenseUrl(license) } : undefined,
              publisher: parsePublisher(c.frontmatter.publisher) ?? parsePublisher(opts.publisher),
              distributions: parseDistributions(c.frontmatter.distributions).map(
                (distribution) => ({
                  ...distribution,
                  media_type: resolveMediaType(distribution.format),
                }),
              ),
            },
          }
        : {}),
    };
  });
  const generatedPages: ((typeof pages)[number] & { items?: readonly WebMcpListItem[] })[] =
    features.read_page
      ? (opts.generatedPages ?? []).map((page) => ({
          url: page.outRel,
          title: page.title,
          doc_type: "reference",
          lang: page.lang ?? opts.siteLang,
          timestamp: undefined,
          updated: undefined,
          tags: [],
          body: page.toolSections
            .map((section) =>
              section.id ? `## ${section.title}\n\n${section.body}` : section.body,
            )
            .join("\n\n"),
          body_format: "markdown",
          sections: page.toolSections
            .filter((section) => section.id)
            .map((section) => ({ ...section, tags: undefined, sources: undefined })),
          items: page.toolSections.flatMap((section) => section.items ?? []),
          sources: [],
          verified: [],
        }))
      : [];
  return {
    schema_version: 1,
    features: {
      ...(features.read_page || opts.markPassages ? { find_passages: true } : {}),
      read_page: features.read_page,
      datasets: features.datasets,
      knowledge_packs: features.knowledge_packs,
    },
    pages: [...pages, ...generatedPages],
    packs: features.knowledge_packs ? opts.packs : [],
  };
}
