/**
 * Canonical prose chunker for OKFC §5.3 markdown and site search.
 *
 * Split on ## / ### (mdast: fence-safe). Shared by OKFC pack and @sorane/search
 * so chunk text + heading paths stay identical across search surfaces.
 */

import { createHash } from "node:crypto";
import { unified } from "unified";
import remarkParse from "remark-parse";
import remarkGfm from "remark-gfm";
import type { Root, RootContent, Heading } from "mdast";
import { blockToText, nodeToText, splitOversized } from "./chunk-utils.ts";
import { SlugLedger, slugifyHeading } from "./heading-slug.ts";

export const PROSE_MIN_BODY = 50;
export const PROSE_MAX_BODY = 800;

const MARKDOWN_PARSER = unified().use(remarkParse).use(remarkGfm).freeze();

export interface ProseChunk {
  readonly text: string;
  readonly heading_path: string;
  readonly heading_slug: string;
  readonly chunk_format: "text";
}

/** SHA-256 hex of chunk text (align embed/cache keys). */
export function hashChunkText(text: string): string {
  return createHash("sha256").update(text, "utf8").digest("hex");
}

export interface ChunkProseOptions {
  readonly minChars?: number;
  readonly maxChars?: number;
}

/**
 * Split markdown body into prose chunks (OKFC §5.3 / search index).
 * `conceptTitle` is used as the root of `heading_path`.
 */
export function chunkProseMarkdown(
  body: string,
  conceptTitle: string,
  opts: ChunkProseOptions = {},
): ProseChunk[] {
  const minChars = opts.minChars ?? PROSE_MIN_BODY;
  const maxChars = opts.maxChars ?? PROSE_MAX_BODY;
  const tree = MARKDOWN_PARSER.parse(body) as Root;
  const ledger = new SlugLedger();
  const out: ProseChunk[] = [];

  interface Section {
    heading: Heading | null;
    body: RootContent[];
  }
  const sections: Section[] = [];
  let current: Section = { heading: null, body: [] };
  for (const node of tree.children) {
    if (node.type === "heading" && (node.depth === 2 || node.depth === 3)) {
      if (current.heading || current.body.length) sections.push(current);
      current = { heading: node, body: [] };
    } else if (node.type === "heading" && node.depth === 1) {
      if (current.heading || current.body.length) sections.push(current);
      current = { heading: null, body: [] };
    } else {
      current.body.push(node);
    }
  }
  if (current.heading || current.body.length) sections.push(current);

  let lastH2 = "";
  for (const sec of sections) {
    const headingText = sec.heading ? nodeToText(sec.heading).trim() : "";
    const slug = headingText ? ledger.next(headingText) : "";
    let path: string;
    if (sec.heading?.depth === 2) {
      lastH2 = headingText;
      path = [conceptTitle, headingText].filter(Boolean).join(" / ");
    } else if (sec.heading?.depth === 3) {
      path = [conceptTitle, lastH2, headingText].filter(Boolean).join(" / ");
    } else {
      path = conceptTitle;
    }

    const bodyText = sec.body.map(blockToText).filter(Boolean).join("\n\n").trim();
    if (bodyText.length < minChars) continue;

    for (const part of splitOversized(bodyText, maxChars)) {
      if (part.trim().length < minChars) continue;
      out.push({
        text: part.trim(),
        heading_path: path,
        heading_slug: slug,
        chunk_format: "text",
      });
    }
  }

  // No ##/### sections (or all too short): one or more whole-body chunks.
  if (out.length === 0) {
    const flat = tree.children
      .map((n) => blockToText(n as RootContent))
      .filter(Boolean)
      .join("\n\n")
      .trim();
    if (flat.length > 0) {
      const parts =
        flat.length < minChars ? [flat] : splitOversized(flat, maxChars);
      for (const part of parts) {
        const t = part.trim();
        if (t.length === 0) continue;
        if (t.length < minChars && parts.length > 1) continue;
        out.push({
          text: t,
          heading_path: conceptTitle,
          heading_slug: slugifyHeading(conceptTitle) || "body",
          chunk_format: "text",
        });
      }
    }
  }

  return out;
}
