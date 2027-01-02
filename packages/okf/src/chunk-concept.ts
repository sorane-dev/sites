/**
 * Type-aware concept chunking for Knowledge IR / OKFC / search (U2.1).
 *
 * Prose default: OKFC §5.3 via chunkProseMarkdown.
 * faq / glossary: ## sections (fence-safe), lower min length.
 * dataset: metadata overview chunk + body prose.
 * short reference / glossary-term: flat body fallback.
 */

import { unified } from "unified";
import remarkParse from "remark-parse";
import remarkGfm from "remark-gfm";
import type { Root, RootContent, Heading } from "mdast";
import type { OkfConcept } from "./normalize.ts";
import {
  chunkProseMarkdown,
  PROSE_MAX_BODY,
  PROSE_MIN_BODY,
  type ProseChunk,
} from "./chunk-prose.ts";
import { blockToText, nodeToText, splitOversized } from "./chunk-utils.ts";
import { SlugLedger } from "./heading-slug.ts";

export const CONCEPT_MIN_STRUCTURED = 12;

const STRUCTURED_DOC_TYPES = new Set(["faq", "glossary"]);
const MARKDOWN_PARSER = unified().use(remarkParse).use(remarkGfm).freeze();

export interface ConceptChunk {
  readonly text: string;
  readonly heading_path: string;
  readonly heading_slug: string;
  readonly chunk_format: "text" | "entry";
}

/** The HTML, search and WebMCP views must agree on authored FAQ and glossary IDs. */
export function parseStructuredHeading(text: string): { label: string; anchorId?: string } {
  const raw = text.trim();
  if (raw.endsWith("}")) {
    const start = raw.lastIndexOf("{#");
    if (start >= 0) {
      const anchorId = raw.slice(start + 2, -1);
      if (anchorId.length > 0 && !anchorId.includes("}") && !/[\x00-\x1f\x7f]/.test(anchorId)) {
        return { label: raw.slice(0, start).trimEnd(), anchorId };
      }
    }
  }
  return { label: raw };
}

interface H2Section {
  readonly heading: string;
  readonly body: string;
  readonly slug: string;
}

/** mdast `##` split (fence-safe). */
function splitMdastH2Sections(body: string): H2Section[] {
  const tree = MARKDOWN_PARSER.parse(body) as Root;
  const ledger = new SlugLedger();
  const sections: H2Section[] = [];
  let current: { heading: string; slug: string; body: RootContent[] } | null = null;

  for (const node of tree.children) {
    if (node.type === "heading" && node.depth === 2) {
      if (current !== null) {
        const bodyText = current.body.map(blockToText).filter(Boolean).join("\n\n").trim();
        sections.push({
          heading: current.heading,
          body: bodyText,
          slug: current.slug,
        });
      }
      const { label, anchorId } = parseStructuredHeading(nodeToText(node));
      current = { heading: label, slug: anchorId ?? ledger.next(label), body: [] };
      continue;
    }
    if (current !== null) current.body.push(node);
  }

  if (current !== null) {
    const bodyText = current.body.map(blockToText).filter(Boolean).join("\n\n").trim();
    sections.push({
      heading: current.heading,
      body: bodyText,
      slug: current.slug,
    });
  }

  return sections;
}

function chunkStructuredSections(body: string, title: string): ConceptChunk[] {
  const sections = splitMdastH2Sections(body);
  if (sections.length === 0) return [];
  const out: ConceptChunk[] = [];
  for (const sec of sections) {
    const text = [sec.heading, sec.body].filter(Boolean).join("\n\n").trim();
    if (text.length < CONCEPT_MIN_STRUCTURED) continue;
    for (const part of splitOversized(text, PROSE_MAX_BODY)) {
      if (part.trim().length < CONCEPT_MIN_STRUCTURED) continue;
      out.push({
        text: part.trim(),
        heading_path: [title, sec.heading].filter(Boolean).join(" / "),
        heading_slug: sec.slug,
        chunk_format: "entry",
      });
    }
  }
  return out;
}

function datasetOverviewText(concept: OkfConcept): string {
  const fm = concept.frontmatter;
  const str = (k: string): string => {
    const v = fm[k];
    return v == null ? "" : String(v);
  };
  const parts: string[] = [concept.title, concept.description ?? ""];
  const publisher = fm.publisher;
  if (publisher !== null && typeof publisher === "object" && !Array.isArray(publisher)) {
    const name = (publisher as { name?: unknown }).name;
    if (typeof name === "string" && name.length > 0) parts.push(`Publisher: ${name}`);
  }
  if (str("license")) parts.push(`License: ${str("license")}`);
  if (str("theme")) parts.push(`Theme: ${str("theme")}`);
  const distributions = fm.distributions;
  if (Array.isArray(distributions)) {
    for (const item of distributions) {
      if (item === null || typeof item !== "object" || Array.isArray(item)) continue;
      const dTitle = (item as { title?: unknown }).title;
      const format = (item as { format?: unknown }).format;
      if (typeof dTitle === "string" && typeof format === "string") {
        parts.push(`Distribution: ${dTitle} (${format})`);
      }
    }
  }
  return parts.filter(Boolean).join("\n");
}

function proseToConceptChunks(prose: readonly ProseChunk[]): ConceptChunk[] {
  return prose.map((c) => ({
    text: c.text,
    heading_path: c.heading_path,
    heading_slug: c.heading_slug,
    chunk_format: "text" as const,
  }));
}

function flatBodyFallback(body: string, title: string): ConceptChunk[] {
  const tree = MARKDOWN_PARSER.parse(body) as Root;
  const flat = tree.children
    .map((n) => blockToText(n as RootContent))
    .filter(Boolean)
    .join("\n\n")
    .trim();
  if (flat.length < CONCEPT_MIN_STRUCTURED) return [];
  return [
    {
      text: flat,
      heading_path: title,
      heading_slug: "",
      chunk_format: "text",
    },
  ];
}

/**
 * Chunk an OKF concept for Knowledge IR / OKFC pack / search projection.
 */
export function chunkConceptBody(concept: OkfConcept): ConceptChunk[] {
  const title = concept.title || concept.type;
  const body = concept.body ?? "";

  if (
    STRUCTURED_DOC_TYPES.has(concept.type) ||
    (concept.type === "reference" && concept.frontmatter.section_tags !== undefined)
  ) {
    const structured = chunkStructuredSections(body, title);
    if (structured.length > 0) return structured;
  }

  let chunks = proseToConceptChunks(
    chunkProseMarkdown(body, title, {
      minChars: PROSE_MIN_BODY,
      maxChars: PROSE_MAX_BODY,
    }),
  );

  if (
    chunks.length === 0 &&
    (concept.type === "reference" || concept.type === "glossary-term") &&
    body.trim().length > 0
  ) {
    chunks = flatBodyFallback(body, title);
  }

  if (concept.type === "dataset") {
    const overview = datasetOverviewText(concept).trim();
    if (overview.length >= CONCEPT_MIN_STRUCTURED) {
      const overviewChunk: ConceptChunk = {
        text: overview,
        heading_path: title,
        heading_slug: "",
        chunk_format: "text",
      };
      return [overviewChunk, ...chunks];
    }
  }

  return chunks;
}
