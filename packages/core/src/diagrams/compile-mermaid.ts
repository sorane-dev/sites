import { execFile } from "node:child_process";
import { promisify } from "node:util";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { dirname, join } from "node:path";
import { tmpdir } from "node:os";
import { createRequire } from "node:module";
import type { Element, ElementContent, Root } from "hast";
import rehypeParse from "rehype-parse";
import rehypeStringify from "rehype-stringify";
import { unified } from "unified";
import type { DiagramsConfig, SecurityConfig } from "../config/config.ts";
import { isSafeUrl } from "../security/safe-url.ts";
import { assertBinaryAllowed } from "../validate/validate-config-security.ts";
import { diagramSourceHash } from "./diagram-hash.ts";

const execFileAsync = promisify(execFile);

const ALLOWED_SVG_TAGS = new Set([
  "svg",
  "g",
  "defs",
  "symbol",
  "use",
  "title",
  "desc",
  "style",
  "a",
  "path",
  "rect",
  "circle",
  "ellipse",
  "line",
  "polyline",
  "polygon",
  "text",
  "tspan",
  "textpath",
  "marker",
  "clippath",
  "mask",
  "pattern",
  "lineargradient",
  "radialgradient",
  "stop",
  "filter",
  "feblend",
  "fecolormatrix",
  "fecomponenttransfer",
  "fecomposite",
  "feconvolvematrix",
  "fediffuselighting",
  "fedisplacementmap",
  "fedistantlight",
  "fedropshadow",
  "feflood",
  "fefunca",
  "fefuncb",
  "fefuncg",
  "fefuncr",
  "fegaussianblur",
  "femerge",
  "femergenode",
  "femorphology",
  "feoffset",
  "fepointlight",
  "fespecularlighting",
  "fespotlight",
  "fetile",
  "feturbulence",
  "switch",
  "view",
  "image",
]);

const SVG_URL_PRESENTATION_PROPS = new Set([
  "filter",
  "fill",
  "stroke",
  "clippath",
  "clip-path",
  "mask",
  "marker",
  "markerstart",
  "marker-start",
  "markermid",
  "marker-mid",
  "markerend",
  "marker-end",
  "cursor",
]);

const SVG_BLOCKED_ATTRS = new Set([
  "formaction",
  "action",
  "srcdoc",
  "srcset",
  "poster",
  "background",
  "ping",
  "dynsrc",
  "lowsrc",
  "codebase",
  "xml:base",
  "xmlbase",
]);

const ALLOWED_COLON_ATTRS = new Set([
  "xmlns:xlink",
  "xlink:href",
  "xml:lang",
  "xml:space",
]);

const SAFE_RASTER_DATA_URI_RE =
  /^data:image\/(?:png|jpeg|webp|gif);base64,[A-Za-z0-9+/=]+$/i;

const SVG_PARSER = unified().use(rehypeParse, { fragment: true });
const SVG_SERIALIZER = unified().use(rehypeStringify, {
  space: "svg",
  closeSelfClosing: true,
});

function decodeXmlCharRefs(raw: string): string {
  let cur = raw;
  for (let pass = 0; pass < 3; pass++) {
    const next = cur
      .replace(/&#x([0-9a-f]+);?/gi, (_m, hex: string) => {
        const cp = Number.parseInt(hex, 16);
        return Number.isFinite(cp) && cp >= 0 && cp <= 0x10ffff
          ? String.fromCodePoint(cp)
          : "";
      })
      .replace(/&#([0-9]+);?/g, (_m, dec: string) => {
        const cp = Number.parseInt(dec, 10);
        return Number.isFinite(cp) && cp >= 0 && cp <= 0x10ffff
          ? String.fromCodePoint(cp)
          : "";
      })
      .replace(
        /&(amp|lt|gt|quot|apos|colon|tab|newline|sol|bsol);/gi,
        (_m, name: string) => {
          switch (name.toLowerCase()) {
            case "amp":
              return "&";
            case "lt":
              return "<";
            case "gt":
              return ">";
            case "quot":
              return '"';
            case "apos":
              return "'";
            case "colon":
              return ":";
            case "tab":
              return "\t";
            case "newline":
              return "\n";
            case "sol":
              return "/";
            case "bsol":
              return "\\";
            default:
              return "";
          }
        },
      );
    if (next === cur) break;
    cur = next;
  }
  return cur;
}

function decodeCssEscapes(css: string): string {
  return css
    .replace(/\\([0-9a-f]{1,6})[\t\r\n\f ]?/gi, (_m, hex: string) => {
      const cp = Number.parseInt(hex, 16);
      return Number.isFinite(cp) && cp > 0 && cp <= 0x10ffff
        ? String.fromCodePoint(cp)
        : "";
    })
    .replace(/\\([\s\S])/g, "$1");
}

export function hasUnsafeCssUrl(value: string): boolean {
  const raw = String(value ?? "");
  const decoded = decodeXmlCharRefs(raw);
  // Reject any backslash outright: legitimate diagram inline styles never need CSS escapes,
  // and deleting escapes lets `u\72 l(...)` bypass the check while executing in browsers.
  if (raw.includes("\\") || decoded.includes("\\")) return true;
  for (const candidate of [raw, decoded]) {
    let normalized = candidate;
    let prev = "";
    while (normalized !== prev) {
      prev = normalized;
      normalized = normalized.replace(/\/\*[\s\S]*?\*\//g, "");
    }
    if (/\/\*|\*\//.test(normalized)) return true;
    if (
      /@import\b|expression\s*\(|image-set\s*\(|(?<![a-z0-9_-])src\s*\(/i.test(
        normalized,
      )
    ) {
      return true;
    }
    for (const m of normalized.matchAll(/url\s*\(([^)]*)(\)?)/gi)) {
      if (!m[2]) return true;
      const target = (m[1] ?? "").trim().replace(/^['"]|['"]$/g, "");
      if (!target.startsWith("#") || target.length < 2) return true;
    }
  }
  return false;
}

export function sanitizeCssText(css: string): string {
  let out = decodeXmlCharRefs(String(css ?? ""));
  let prev = "";
  while (out !== prev) {
    prev = out;
    out = decodeCssEscapes(out.replace(/\/\*[\s\S]*?\*\//g, ""))
      .replace(/@import\b[^;{}]*(?:;|$)/gi, "")
      .replace(/expression\s*\([^)]*\)/gi, "none")
      .replace(/image-set\s*\([^)]*\)/gi, "none")
      .replace(/(?<![a-z0-9_-])src\s*\([^)]*\)/gi, "none")
      .replace(/url\s*\(\s*(?!['"]?#[^'")\s]+['"]?\s*\))[^)]*\)/gi, "none");
  }
  return out
    .replace(/\\/g, "")
    .replace(/\/\*|\*\//g, "")
    .replace(/(?:expression|image-set)\s*\(/gi, "none(")
    .replace(/(?<![a-z0-9_-])src\s*\(/gi, "none(")
    .replace(/url\s*\((?!\s*['"]?#[^'")\s]+['"]?\s*\))/gi, "none(")
    .replace(/<\/style/gi, "")
    .replace(/<!--|-->|<!\[CDATA\[|\]\]>/g, "")
    .replace(/</g, "");
}

function sanitizeSvgElement(el: Element): Element | null {
  const rawTag = el.tagName;
  // Reject any namespace-prefixed tags (e.g., svg:script, xhtml:script, svg:set, svg:animate).
  if (rawTag.includes(":")) return null;
  const tag = rawTag.toLowerCase();
  if (!ALLOWED_SVG_TAGS.has(tag)) return null;

  const props = el.properties ?? {};
  const cleanProps: Record<string, unknown> = {};
  for (const [key, val] of Object.entries(props)) {
    const lower = key.toLowerCase();
    const local = lower.includes(":") ? lower.slice(lower.indexOf(":") + 1) : lower;
    if (lower.startsWith("on") || local.startsWith("on")) continue;
    if (SVG_BLOCKED_ATTRS.has(lower) || SVG_BLOCKED_ATTRS.has(local)) continue;
    if (lower.includes(":") && !ALLOWED_COLON_ATTRS.has(lower)) continue;

    if (lower === "style") {
      const s = String(val ?? "");
      if (hasUnsafeCssUrl(s)) continue;
      cleanProps[key] = s;
      continue;
    }
    if (SVG_URL_PRESENTATION_PROPS.has(lower)) {
      const s = String(val ?? "");
      if (hasUnsafeCssUrl(s)) continue;
      cleanProps[key] = val;
      continue;
    }
    if (
      lower === "href" ||
      lower === "xlinkhref" ||
      lower === "xlink:href" ||
      lower === "src"
    ) {
      const raw = String(val ?? "");
      const decoded = decodeXmlCharRefs(raw).trim();
      const hasControl = /[\x00-\x1f\x7f]/.test(raw) || /[\x00-\x1f\x7f]/.test(decoded);
      if (tag === "use") {
        if (hasControl || !decoded.startsWith("#") || decoded.length < 2) {
          return null;
        }
        cleanProps[key] = decoded;
        continue;
      }
      if (tag === "image") {
        const isLocalFrag = decoded.startsWith("#") && decoded.length >= 2;
        if (hasControl || (!isLocalFrag && !SAFE_RASTER_DATA_URI_RE.test(decoded))) {
          return null;
        }
        cleanProps[key] = decoded;
        continue;
      }
      if (hasControl || (decoded.length > 0 && !isSafeUrl(decoded))) {
        continue;
      }
      cleanProps[key] = decoded;
      continue;
    }
    cleanProps[key] = val;
  }
  el.properties = cleanProps as Element["properties"];

  if (tag === "style") {
    const styleChildren: ElementContent[] = [];
    for (const child of el.children) {
      if (child.type === "text") {
        styleChildren.push({ type: "text", value: sanitizeCssText(child.value) });
      }
    }
    el.children = styleChildren;
    return el;
  }

  if (tag === "title" || tag === "desc") {
    el.children = el.children.filter((child) => child.type === "text");
    return el;
  }

  const nextChildren: ElementContent[] = [];
  for (const child of el.children) {
    if (child.type === "element") {
      const sanitized = sanitizeSvgElement(child);
      if (sanitized) nextChildren.push(sanitized);
    } else if (child.type === "text") {
      nextChildren.push(child);
    }
  }
  el.children = nextChildren;
  return el;
}

export function isMermaidBuildEnabled(config?: DiagramsConfig): boolean {
  return config?.enabled !== false && config?.mermaid?.mode === "build";
}

export function sanitizeSvgMarkup(svg: string): string {
  // Defense-in-depth build-time SVG sanitization using a real HTML/SVG parser and strict allowlist.
  const parsed = SVG_PARSER.parse(String(svg ?? "")) as Root;
  const cleanChildren: ElementContent[] = [];
  for (const child of parsed.children) {
    if (child.type === "element" && child.tagName.toLowerCase() === "svg") {
      const sanitized = sanitizeSvgElement(child);
      if (sanitized) cleanChildren.push(sanitized);
    }
  }
  const cleanRoot: Root = { type: "root", children: cleanChildren };
  return SVG_SERIALIZER.stringify(cleanRoot);
}

export function resolveMmdcBinary(config: DiagramsConfig, security?: SecurityConfig): string {
  const require = createRequire(import.meta.url);
  const configured = config.mermaid?.mmdc;
  assertBinaryAllowed(
    { build: { security } } as Parameters<typeof assertBinaryAllowed>[0],
    "build.diagrams.mermaid.mmdc",
    configured,
    ["mmdc"],
  );
  if (configured && configured.length > 0 && configured !== "mmdc") return configured;
  const candidates = [
    join(process.cwd(), "node_modules", ".bin", "mmdc"),
    (() => {
      try {
        const pkgPath = require.resolve("@mermaid-js/mermaid-cli/package.json");
        return join(dirname(pkgPath), "node_modules", ".bin", "mmdc");
      } catch {
        return "";
      }
    })(),
    (() => {
      try {
        return require.resolve("@mermaid-js/mermaid-cli/src/cli.js");
      } catch {
        return "";
      }
    })(),
  ];
  for (const candidate of candidates) {
    if (candidate.length > 0 && existsSync(candidate)) return candidate;
  }
  return configured && configured.length > 0 ? configured : "mmdc";
}

export interface CompileMermaidOptions {
  readonly source: string;
  readonly binary: string;
  readonly outDir: string;
}

export interface CompileMermaidResult {
  readonly hash: string;
  readonly svgFileName: string;
  readonly ok: boolean;
  readonly warning?: string;
}

const MERMAID_CONFIG = {
  securityLevel: "strict",
  deterministicIds: true,
  deterministicIDSeed: "sorane",
};

export async function compileMermaidToSvg(
  opts: CompileMermaidOptions,
): Promise<CompileMermaidResult> {
  const hash = diagramSourceHash(opts.source);
  const svgFileName = `${hash}.svg`;
  const dest = join(opts.outDir, svgFileName);
  mkdirSync(opts.outDir, { recursive: true });

  if (existsSync(dest)) {
    return { hash, svgFileName, ok: true };
  }

  const tmpDir = mkdtempSync(join(tmpdir(), "sorane-mmdc-"));
  try {
    const input = join(tmpDir, "diagram.mmd");
    const output = join(tmpDir, "diagram.svg");
    const configPath = join(tmpDir, "mermaidConfig.json");
    writeFileSync(input, opts.source, "utf8");
    writeFileSync(configPath, JSON.stringify(MERMAID_CONFIG), "utf8");
    await execFileAsync(
      opts.binary,
      ["-i", input, "-o", output, "-c", configPath, "--quiet"],
      { timeout: 180_000 },
    );
    writeFileSync(dest, sanitizeSvgMarkup(readFileSync(output, "utf8")), "utf8");
    return { hash, svgFileName, ok: true };
  } catch (err) {
    const warning = err instanceof Error ? err.message : String(err);
    return { hash, svgFileName, ok: false, warning };
  } finally {
    rmSync(tmpDir, { recursive: true, force: true });
  }
}
