import type { Root as HastRoot } from "hast";
import rehypeAutolinkHeadings from "rehype-autolink-headings";
import rehypeParse from "rehype-parse";
import rehypeSanitize from "rehype-sanitize";
import rehypeStringify from "rehype-stringify";
import { SlugLedger } from "../render/heading-slug.ts";
import { unified } from "unified";
import { visit } from "unist-util-visit";
import { rehypeDiagramPre } from "../diagrams/rehype-diagram-pre.ts";
import { rehypeNativeFences } from "../diagrams/rehype-native-fences.ts";
import { rehypeFilterEmbeds } from "./rehype-filter-embeds.ts";
import {
  buildSanitizeSchema,
  type TocEntry,
  type SanitizeSchemaOptions,
} from "./sanitize-schema.ts";

import type { Processor } from "unified";

export function hastToPlainText(node: {
  type?: string;
  value?: string;
  children?: unknown[];
}): string {
  if (node.type === "text" && typeof node.value === "string") return node.value;
  if (!node.children) return "";
  return node.children
    .map((child) =>
      hastToPlainText(child as { type?: string; value?: string; children?: unknown[] }),
    )
    .join("");
}

export function rehypeHeadingIds() {
  const ledger = new SlugLedger();
  return (tree: HastRoot) => {
    visit(tree, "element", (node) => {
      const m = /^h([1-6])$/.exec(node.tagName);
      if (!m) return;
      const text = hastToPlainText(node).trim();
      if (!text) return;
      node.properties ??= {};
      node.properties.id = ledger.next(text);
    });
  };
}

export function rehypeCollectOutline(outline: TocEntry[]) {
  return () => (tree: HastRoot) => {
    visit(tree, "element", (node) => {
      const m = /^h([2-4])$/.exec(node.tagName);
      if (!m) return;
      const id = node.properties?.id;
      if (typeof id !== "string" || id.length === 0) return;
      const text = hastToPlainText(node)
        .replace(/\s*#\s*$/, "")
        .trim();
      if (!text) return;
      outline.push({ depth: Number(m[1]), id, text });
    });
  };
}

/** Attach the canonical heading-ID, autolink, outline, embed-filter, sanitize, native-fence, and stringify rehype plugins. */
export function attachRehypePostPlugins<P extends Processor<any, any, any, any, any>>(
  processor: P,
  outline: TocEntry[],
  sanitizeOpts?: SanitizeSchemaOptions,
  nativeFences?: ReadonlyMap<string, string>,
): P {
  const schema = buildSanitizeSchema(sanitizeOpts);
  const allowEmbeds = sanitizeOpts?.strictHtml !== true;
  processor
    .use(rehypeDiagramPre)
    .use(rehypeHeadingIds)
    .use(rehypeAutolinkHeadings, {
      behavior: "append",
      properties: {
        className: ["heading-anchor"],
        ariaHidden: "true",
        tabIndex: -1,
      },
      content: { type: "text", value: "#" },
    })
    .use(rehypeCollectOutline(outline));
  if (allowEmbeds) processor.use(rehypeFilterEmbeds);
  processor.use(rehypeSanitize, schema);
  if (nativeFences?.size) processor.use(rehypeNativeFences(nativeFences));
  processor.use(rehypeStringify);
  return processor;
}

/** Pandoc HTML 断片に見出し id・アンカー・sanitize を適用する。 */
export function rehypePostProcess(
  html: string,
  outline: TocEntry[],
  sanitizeOpts?: SanitizeSchemaOptions,
  nativeFences?: ReadonlyMap<string, string>,
): string {
  const chain = attachRehypePostPlugins(
    unified().use(rehypeParse, { fragment: true }),
    outline,
    sanitizeOpts,
    nativeFences,
  );
  return chain.processSync(html).toString();
}
