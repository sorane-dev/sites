import type { Code, Root } from "mdast";
import type { DiagramsConfig } from "../config.ts";
import { DEFAULT_DIAGRAMS_CONFIG } from "../config.ts";
import {
  countDiagramsForConfig,
  emptyDiagramMeta,
  type DiagramRenderMeta,
} from "./diagram-meta.ts";
import {
  compileMermaidToSvg,
  isMermaidBuildEnabled,
  resolveMmdcBinary,
} from "./compile-mermaid.ts";
import { extractAltText } from "./parse-diagram-fence.ts";
import {
  remarkInjectBuiltFigures,
  type InjectedBuiltFigure,
} from "./remark-inject-built-figures.ts";
import { remarkDiagramFences } from "./parse-diagram-fence.ts";
import { rehypeDiagramPre } from "./rehype-diagram-pre.ts";
import { rehypeNativeFences } from "./rehype-native-fences.ts";
import { compileGovXmlFences, isGovXmlEnabled } from "./compile-gov-xml.ts";
import { compileNativeFences, isNativeFenceCompileEnabled } from "./compile-native-fences.ts";
import type {
  RenderOptions,
  RenderedMarkdown,
  TocEntry,
} from "../render.ts";
import { rewriteLinks } from "../render.ts";
import { buildSanitizeSchema } from "../markup/sanitize-schema.ts";
import { processMarkdownToMdast } from "../markup/process-markdown.ts";
import { renderMdastToHtml } from "../markup/render-mdast.ts";
import { rehypeFilterEmbeds } from "../markup/rehype-filter-embeds.ts";
import rehypeAutolinkHeadings from "rehype-autolink-headings";
import rehypeRaw from "rehype-raw";
import rehypeSanitize from "rehype-sanitize";
import rehypeStringify from "rehype-stringify";
import remarkGfm from "remark-gfm";
import remarkParse from "remark-parse";
import remarkRehype from "remark-rehype";
import { unified } from "unified";
import { SlugLedger } from "../heading-slug.ts";
import type { Root as HastRoot } from "hast";
import { visit } from "unist-util-visit";

function hastToPlainText(node: {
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

function rehypeHeadingIds() {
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

function rehypeCollectOutline(outline: TocEntry[]) {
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

export interface AsyncRenderOptions extends RenderOptions {
  readonly cwd?: string;
  readonly rootPrefix?: string;
  readonly mermaidOutDir?: string;
  readonly onDiagramWarning?: (message: string) => void;
}

async function compileBuiltFigures(
  tree: Root,
  diagramConfig: DiagramsConfig,
  opts: AsyncRenderOptions,
): Promise<ReadonlyMap<Code, InjectedBuiltFigure>> {
  const figures = new Map<Code, InjectedBuiltFigure>();
  const rootPrefix = opts.rootPrefix ?? "./";
  const warn = opts.onDiagramWarning;

  if (isMermaidBuildEnabled(diagramConfig) && opts.mermaidOutDir) {
    const binary = resolveMmdcBinary(diagramConfig);
    const mermaidNodes: Code[] = [];
    visit(tree, "code", (node) => {
      if (node.lang === "mermaid") mermaidNodes.push(node);
    });
    for (const node of mermaidNodes) {
      const alt = extractAltText(node.meta, node.value) ?? "Diagram";
      const result = await compileMermaidToSvg({
        source: node.value,
        binary,
        outDir: opts.mermaidOutDir,
      });
      if (!result.ok) {
        warn?.(
          `diagrams: mermaid build failed (${result.hash.slice(0, 8)}…): ${result.warning ?? "unknown error"}`,
        );
        continue;
      }
      figures.set(node, {
        src: `${rootPrefix}assets/diagrams/mermaid/${result.svgFileName}`,
        alt,
        variant: "mermaid",
      });
    }
  }

  return figures;
}

/** Markdown 本文を非同期で変換する（ビルド時コンパイルバックエンド用）。 */
export async function renderMarkdownDocumentAsync(
  markdown: string,
  opts?: AsyncRenderOptions,
): Promise<RenderedMarkdown> {
  const diagramConfig = opts?.diagrams ?? DEFAULT_DIAGRAMS_CONFIG;
  const outline: TocEntry[] = [];
  const nativeEnabled = isNativeFenceCompileEnabled(diagramConfig);
  const govXmlEnabled = isGovXmlEnabled(diagramConfig);
  const mermaidBuildEnabled = isMermaidBuildEnabled(diagramConfig);
  const allowFormIframe = opts?.sanitize?.strictHtml === false;

  if (nativeEnabled || (govXmlEnabled && !mermaidBuildEnabled)) {
    const tree = processMarkdownToMdast(rewriteLinks(markdown), {
      diagrams: diagramConfig,
      glossaryIndex: opts?.glossaryIndex,
    });
    const compiledFences = new Map<string, string>();
    if (govXmlEnabled) {
      const govXmlFences = await compileGovXmlFences(tree, diagramConfig, {
        cwd: opts?.cwd,
        warn: opts?.onDiagramWarning,
        allowFormIframe,
      });
      for (const [k, v] of govXmlFences) compiledFences.set(k, v);
    }
    if (nativeEnabled) {
      const nativeFences = await compileNativeFences(
        tree,
        diagramConfig,
        opts?.onDiagramWarning,
        opts?.cwd,
      );
      for (const [k, v] of nativeFences) compiledFences.set(k, v);
    }
    return {
      html: renderMdastToHtml(tree, outline, opts?.sanitize, compiledFences),
      outline,
      diagrams: countDiagramsForConfig(tree, diagramConfig),
    };
  }
  const diagrams: DiagramRenderMeta = emptyDiagramMeta();

  const tree = unified()
    .use(remarkParse)
    .use(remarkGfm)
    .use(remarkDiagramFences(diagramConfig))
    .parse(rewriteLinks(markdown)) as Root;

  Object.assign(diagrams, countDiagramsForConfig(tree, diagramConfig));
  const govXmlFences = govXmlEnabled
    ? await compileGovXmlFences(tree, diagramConfig, {
        cwd: opts?.cwd,
        warn: opts?.onDiagramWarning,
        allowFormIframe,
      })
    : new Map<string, string>();
  const builtFigures = await compileBuiltFigures(tree, diagramConfig, opts ?? {});

  const schema = buildSanitizeSchema(opts?.sanitize);
  const allowEmbeds = opts?.sanitize?.strictHtml !== true;
  const processor = unified()
    .use(remarkInjectBuiltFigures(builtFigures))
    .use(remarkRehype, { allowDangerousHtml: true })
    .use(rehypeRaw)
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
  if (govXmlFences.size > 0) processor.use(rehypeNativeFences(govXmlFences));
  processor.use(rehypeStringify);

  const html = processor
    .stringify(processor.runSync(tree))
    .toString()
    .replace(/\r\n?/g, "\n")
    .trimEnd();

  return {
    html: html.length > 0 ? `${html}\n` : "",
    outline,
    diagrams,
  };
}
