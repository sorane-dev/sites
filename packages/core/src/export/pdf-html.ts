import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import type { DiagramsConfig, SecurityConfig } from "../config/config.ts";
import { DEFAULT_DIAGRAMS_CONFIG } from "../config/config.ts";
import {
  compileMermaidToSvg,
  resolveMmdcBinary,
  sanitizeSvgMarkup,
} from "../diagrams/compile-mermaid.ts";
import { decodeHtmlEntities } from "../security/html-escape.ts";
import { escapeHtml } from "../render/render.ts";

const MAIN_CSS_LINK_RE = /(<link rel="stylesheet" href="([^"]*)assets\/main\.css"[^>]*>)/;

const PRINT_CSP_META = `<meta http-equiv="Content-Security-Policy" content="default-src 'self' data:; script-src 'none'; object-src 'none'; frame-src 'none'; connect-src 'none'; img-src 'self' data:; style-src 'self' 'unsafe-inline';">`;

const DIAGRAM_PRE_RE =
  /<pre\b(?=[^>]*\bdata-sorane-alt="([^"]*)")[^>]*>\s*<code\b(?=[^>]*\blanguage-mermaid\b)[^>]*>([\s\S]*?)<\/code>\s*<\/pre>/gi;

export interface PrepareHtmlForPdfOptions {
  readonly distDir?: string;
  readonly diagrams?: DiagramsConfig;
  readonly security?: SecurityConfig;
  /** Compile client diagram fences to inline SVG when tools are available (default on). */
  readonly prerenderDiagrams?: boolean;
}

function isTagNameBoundary(ch: string | undefined): boolean {
  return (
    ch === undefined ||
    ch === ">" ||
    ch === "/" ||
    ch === " " ||
    ch === "\t" ||
    ch === "\n" ||
    ch === "\r" ||
    ch === "\f"
  );
}

function stripClientScriptsPass(html: string): string {
  const lower = html.toLowerCase();
  let out = "";
  let i = 0;
  while (i < html.length) {
    const start = lower.indexOf("<script", i);
    if (start === -1) {
      out += html.slice(i);
      break;
    }
    if (!isTagNameBoundary(lower[start + 7])) {
      out += html.slice(i, start + 7);
      i = start + 7;
      continue;
    }
    out += html.slice(i, start);
    const openEnd = html.indexOf(">", start + 7);
    if (openEnd === -1) break;
    let next = openEnd + 1;
    if (html[openEnd - 1] !== "/") {
      let searchFrom = openEnd + 1;
      let foundClose = false;
      while (searchFrom < html.length) {
        const closeStart = lower.indexOf("</script", searchFrom);
        if (closeStart === -1) break;
        if (!isTagNameBoundary(lower[closeStart + 8])) {
          searchFrom = closeStart + 8;
          continue;
        }
        const closeEnd = html.indexOf(">", closeStart + 8);
        next = closeEnd === -1 ? html.length : closeEnd + 1;
        foundClose = true;
        break;
      }
      if (!foundClose) break;
    }
    while (next < html.length && /\s/.test(html[next]!)) next++;
    i = next;
  }
  return out;
}

function stripClientScripts(html: string): string {
  let prev = "";
  let out = html;
  while (out !== prev) {
    prev = out;
    out = stripClientScriptsPass(out);
  }
  return out;
}

function injectPrintCsp(html: string): string {
  return html.replace(/<head\b[^>]*>/i, (match) => `${match}\n${PRINT_CSP_META}`);
}

function injectPrintStylesheet(html: string): string {
  const withCsp = injectPrintCsp(html);
  const m = MAIN_CSS_LINK_RE.exec(withCsp);
  if (m === null) return withCsp;
  const prefix = m[2]!;
  if (/["'<>\\\x00-\x1f\x7f]/.test(prefix)) return withCsp;
  const printLink = `<link rel="stylesheet" href="${prefix}assets/print.css">`;
  const replacement = `${m[1]}\n${printLink}`;
  return withCsp.replace(m[1]!, () => replacement);
}

function diagramFallbackFigure(variant: string, alt: string, source: string): string {
  const escAlt = escapeHtml(alt);
  const escSource = escapeHtml(source);
  return (
    `<figure class="diagram diagram--fallback diagram--${variant}" role="img" aria-label="${escAlt}">` +
    `<p class="diagram-fallback-label"><em>${escAlt}</em></p>` +
    `<pre><code>${escSource}</code></pre>` +
    `</figure>`
  );
}

function inlineSvgFigure(variant: string, alt: string, svg: string): string {
  const escAlt = escapeHtml(alt);
  return (
    `<figure class="diagram diagram--${variant}" role="img" aria-label="${escAlt}">` +
    sanitizeSvgMarkup(svg) +
    `</figure>`
  );
}

function cliExists(binary: string): boolean {
  if (binary.includes("/") && !existsSync(binary)) return false;
  return true;
}

async function prerenderDiagramBlocks(
  html: string,
  distDir: string,
  config: DiagramsConfig,
  security?: SecurityConfig,
): Promise<string> {
  const outDir = join(distDir, "assets", "diagrams", "pdf-export");
  const mmdc = resolveMmdcBinary(config, security);
  const mmdcOk = cliExists(mmdc);

  const replacements: Array<{ from: string; to: string }> = [];
  let m: RegExpExecArray | null;
  DIAGRAM_PRE_RE.lastIndex = 0;
  while ((m = DIAGRAM_PRE_RE.exec(html)) !== null) {
    const full = m[0]!;
    const alt = m[1]!;
    const source = decodeHtmlEntities(m[2]!.trim());

    if (mmdcOk) {
      const result = await compileMermaidToSvg({ source, binary: mmdc, outDir });
      if (result.ok) {
        const svgPath = join(outDir, result.svgFileName);
        if (existsSync(svgPath)) {
          replacements.push({
            from: full,
            to: inlineSvgFigure("mermaid", alt, readFileSync(svgPath, "utf8")),
          });
          continue;
        }
      }
    }

    replacements.push({ from: full, to: diagramFallbackFigure("mermaid", alt, source) });
  }

  let out = html;
  for (const { from, to } of replacements) {
    out = out.split(from).join(to);
  }
  return out;
}

/** Transform dist HTML for PDF rendering (sync: scripts + print.css only). */
export function prepareHtmlForPdf(html: string): string {
  return injectPrintStylesheet(stripClientScripts(html));
}

/** Full PDF HTML prep including optional diagram prerender. */
export async function prepareHtmlForPdfAsync(
  html: string,
  opts?: PrepareHtmlForPdfOptions,
): Promise<string> {
  let out = stripClientScripts(html);
  const prerender = opts?.prerenderDiagrams !== false;
  if (prerender && opts?.distDir !== undefined) {
    const config = opts.diagrams ?? DEFAULT_DIAGRAMS_CONFIG;
    out = await prerenderDiagramBlocks(out, opts.distDir, config, opts.security);
  }
  return injectPrintStylesheet(out);
}
