import type { DiagramsConfig } from "../config/config.ts";
import { DEFAULT_DIAGRAMS_CONFIG } from "../config/config.ts";
import {
  countDiagramsForConfig,
  emptyDiagramMeta,
  type DiagramRenderMeta,
} from "../diagrams/diagram-meta.ts";
import type { GlossaryLinkIndex } from "../markup/glossary-link-index.ts";
import { processMarkdownToMdast } from "../markup/process-markdown.ts";
import { renderMdastToHtml } from "../markup/render-mdast.ts";
import type { SanitizeSchemaOptions, TocEntry } from "../markup/sanitize-schema.ts";

export { sanitizeSchema, type TocEntry } from "../markup/sanitize-schema.ts";

export interface RenderOptions {
  readonly diagrams?: DiagramsConfig;
  readonly glossaryIndex?: GlossaryLinkIndex;
  readonly sanitize?: SanitizeSchemaOptions;
}

export interface RenderedMarkdown {
  readonly html: string;
  readonly outline: readonly TocEntry[];
  readonly diagrams?: DiagramRenderMeta;
}

export type { DiagramRenderMeta };

/** 相対 .md リンクを .html に書き換える。 */
export function rewriteLinks(markdown: string): string {
  let out = "";
  let pos = 0;
  while (pos < markdown.length) {
    const open = markdown.indexOf("](", pos);
    if (open === -1) {
      out += markdown.slice(pos);
      break;
    }
    const close = markdown.indexOf(")", open + 2);
    if (close === -1) {
      out += markdown.slice(pos);
      break;
    }
    const target = markdown.slice(open + 2, close);
    const trimmed = target.trim();
    if (trimmed.length > 0 && !/^[a-z][a-z0-9+.-]*:/i.test(trimmed) && !trimmed.startsWith("#")) {
      const hashIdx = trimmed.indexOf("#");
      const pathPart = hashIdx === -1 ? trimmed : trimmed.slice(0, hashIdx);
      const fragPart = hashIdx === -1 ? "" : trimmed.slice(hashIdx);
      if (pathPart.toLowerCase().endsWith(".md")) {
        out += markdown.slice(pos, open);
        out += `](${pathPart.slice(0, -3)}.html${fragPart})`;
        pos = close + 1;
        continue;
      }
    }
    out += markdown.slice(pos, close + 1);
    pos = close + 1;
  }
  return out;
}

/** ヘッダ h1 と重複する先頭 `# title` 行を除く。 */
export function stripDuplicateTitleHeading(markdown: string, title: string): string {
  const lines = markdown.split(/\r?\n/);
  let i = 0;
  while (i < lines.length && lines[i].trim() === "") i++;
  if (i >= lines.length) return markdown;
  const m = lines[i].match(/^#\s+(.+)$/);
  if (!m || m[1].trim() !== title.trim()) return markdown;
  const rest = [...lines.slice(0, i), ...lines.slice(i + 1)];
  if (rest[i]?.trim() === "") rest.splice(i, 1);
  return rest.join("\n");
}

/** Markdown 本文をサニタイズ済み HTML と見出し outline に変換する。 */
export function renderMarkdownDocument(markdown: string, opts?: RenderOptions): RenderedMarkdown {
  const diagramConfig = opts?.diagrams ?? DEFAULT_DIAGRAMS_CONFIG;
  const outline: TocEntry[] = [];
  const diagrams: DiagramRenderMeta = emptyDiagramMeta();
  const tree = processMarkdownToMdast(rewriteLinks(markdown), {
    diagrams: diagramConfig,
    glossaryIndex: opts?.glossaryIndex,
  });
  Object.assign(diagrams, countDiagramsForConfig(tree, diagramConfig));
  const html = renderMdastToHtml(tree, outline, opts?.sanitize);
  return {
    html,
    outline,
    diagrams,
  };
}

/** Markdown 本文をサニタイズ済み HTML に変換する。 */
export function renderMarkdown(markdown: string, opts?: RenderOptions): string {
  return renderMarkdownDocument(markdown, opts).html;
}

export { escapeHtml } from "../security/html-escape.ts";

/** `<script type="application/ld+json">` 内に安全に埋め込むためのシリアライズ。 */
export function serializeJsonLdScript(data: unknown): string {
  const json = JSON.stringify(data)
    .replace(/</g, "\\u003c")
    .replace(/>/g, "\\u003e")
    .replace(/&/g, "\\u0026")
    .replace(/\u2028/g, "\\u2028")
    .replace(/\u2029/g, "\\u2029");
  return `<script type="application/ld+json">${json}</script>`;
}
