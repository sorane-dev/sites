import { resolveOkfPath, type ParsedConcept } from "@sorane/okf";
import { visit } from "unist-util-visit";
import type { GlossaryLinkIndex } from "../markup/glossary-link-index.ts";
import { splitMdastOnH2 } from "../markup/mdast-section-split.ts";
import { processMarkdownToMdast } from "../markup/process-markdown.ts";
import { relLinkFrom } from "./ssg.ts";

export interface GlossaryReference {
  readonly href: string;
  readonly title: string;
}

interface Page {
  readonly source: ParsedConcept;
  readonly outRel: string;
  readonly slug: string;
}

function encodePath(path: string): string {
  return path.split("/").map(encodeURIComponent).join("/");
}

/** Use authored links only. Never infer relationships from mentions in text or code. */
export function collectGlossaryReferences(pages: Page[], index: GlossaryLinkIndex) {
  const terms = pages.filter(({ source }) => source.concept.type === "glossary-term");
  const byPath = new Map(terms.map((page) => [page.source.relPath.replace(/\\/g, "/"), page]));
  const byHref = new Map(terms.map((page) => [page.outRel, page]));
  const references = new Map<string, Map<string, GlossaryReference>>();
  const htmlBodies = new Map<ParsedConcept, string>();
  const bundleBodies = new Map<ParsedConcept, string>();
  const result = { references, htmlBodies, bundleBodies, terms };
  if (!terms.length) return result;
  for (const { source, outRel } of pages) {
    const { body, title, type } = source.concept;
    if (!body.includes(".md") && !body.includes("[[term:")) continue;
    const tree = processMarkdownToMdast(body);
    const questions = type === "faq" ? splitMdastOnH2(tree).sections : [];
    let html = "";
    let bundle = "";
    let cursor = 0;
    const edits: { start: number; end: number; html: string; bundle: string }[] = [];
    visit(tree, (node) => {
      let target: Page | undefined;
      if (node.type === "termLink") {
        target = byHref.get(index.get(node.termId)?.href ?? "");
      } else if (node.type === "link") {
        const path = resolveOkfPath(node.url, source.relPath);
        if (path.kind !== "bundle") return;
        target = byPath.get(path.resolved);
        if (!target || !node.position) return;
        // Only change the destination. Keep the label, optional title and surrounding Markdown.
        const start = node.children.at(-1)?.position?.end.offset ?? node.position.start.offset;
        const end = node.position.end.offset;
        if (start === undefined || end === undefined) return;
        const offset = body.slice(start, end).indexOf(node.url);
        if (offset < 0) return;
        const suffix = node.url.match(/[?#].*$/)?.[0] ?? "";
        edits.push({
          start: start + offset,
          end: start + offset + node.url.length,
          html: encodePath(relLinkFrom(outRel, target.outRel)) + suffix,
          bundle:
            (type === "glossary-term" ? "" : "../glossary-term/") +
            encodePath(target.slug) +
            ".md" +
            suffix,
        });
      }
      if (!target || target.outRel === outRel) return;
      const line = node.position?.start.line ?? 0;
      const question = questions.findLast((q) => q.line <= line);
      const anchor = question?.anchorId ? "#" + encodeURIComponent(question.anchorId) : "";
      const href = encodePath(relLinkFrom(target.outRel, outRel)) + anchor;
      const links = references.get(target.outRel) ?? new Map<string, GlossaryReference>();
      links.set(href, { href, title: question?.anchorId ? question.label : title });
      references.set(target.outRel, links);
    });
    for (const edit of edits) {
      const unchanged = body.slice(cursor, edit.start);
      html += unchanged + edit.html;
      bundle += unchanged + edit.bundle;
      cursor = edit.end;
    }
    if (cursor) {
      htmlBodies.set(source, html + body.slice(cursor));
      bundleBodies.set(source, bundle + body.slice(cursor));
    }
  }
  return result;
}
