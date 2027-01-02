import type { Code, Root } from "mdast";
import type { DiagramsConfig, SecurityConfig } from "../config/config.ts";
import { DEFAULT_DIAGRAMS_CONFIG } from "../config/config.ts";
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
import { compileGovXmlFences, isGovXmlEnabled } from "./compile-gov-xml.ts";
import { compileNativeFences, isNativeFenceCompileEnabled } from "./compile-native-fences.ts";
import type {
  RenderOptions,
  RenderedMarkdown,
  TocEntry,
} from "../render/render.ts";
import { rewriteLinks } from "../render/render.ts";
import { processMarkdownToMdast } from "../markup/process-markdown.ts";
import { renderMdastToHtml } from "../markup/render-mdast.ts";
import { attachRehypePostPlugins } from "../markup/rehype-post.ts";
import rehypeRaw from "rehype-raw";
import remarkGfm from "remark-gfm";
import remarkParse from "remark-parse";
import remarkRehype from "remark-rehype";
import { unified } from "unified";
import { visit } from "unist-util-visit";

export interface AsyncRenderOptions extends RenderOptions {
  readonly cwd?: string;
  readonly rootPrefix?: string;
  readonly mermaidOutDir?: string;
  readonly security?: SecurityConfig;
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
    const binary = resolveMmdcBinary(diagramConfig, opts.security);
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
        security: opts?.security,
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
        security: opts?.security,
      })
    : new Map<string, string>();
  const builtFigures = await compileBuiltFigures(tree, diagramConfig, opts ?? {});

  const processor = attachRehypePostPlugins(
    unified()
      .use(remarkInjectBuiltFigures(builtFigures))
      .use(remarkRehype, { allowDangerousHtml: true })
      .use(rehypeRaw),
    outline,
    opts?.sanitize,
    govXmlFences.size > 0 ? govXmlFences : undefined,
  );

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
