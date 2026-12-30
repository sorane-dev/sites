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
import type { DiagramsConfig, SecurityConfig } from "../config.ts";
import { assertBinaryAllowed } from "../validate-config-security.ts";
import { diagramSourceHash } from "./diagram-hash.ts";

const execFileAsync = promisify(execFile);

export function isMermaidBuildEnabled(config?: DiagramsConfig): boolean {
  return config?.enabled !== false && config?.mermaid?.mode === "build";
}

export function sanitizeSvgMarkup(svg: string): string {
  // Defense-in-depth build-time SVG sanitization for external renderer outputs (e.g., mmdc).
  let prev = "";
  let out = svg;
  while (out !== prev) {
    prev = out;
    out = out
      .replace(/<script\b[^>]*>[\s\S]*?<\/script\s*>/gi, "")
      .replace(/<script\b[^>]*\/>/gi, "")
      .replace(/<iframe\b[^>]*>[\s\S]*?<\/iframe\s*>/gi, "")
      .replace(/<iframe\b[^>]*\/>/gi, "")
      .replace(/<object\b[^>]*>[\s\S]*?<\/object\s*>/gi, "")
      .replace(/<embed\b[^>]*\/?>/gi, "")
      .replace(/<handler\b[^>]*>[\s\S]*?<\/handler\s*>/gi, "")
      .replace(/<feImage\b[^>]*\/?>/gi, "")
      .replace(/<animate(?:Transform|Motion|Color)?\b[^>]*\/?>/gi, "")
      .replace(/<set\b[^>]*\/?>/gi, "")
      .replace(/<tref\b[^>]*\/?>/gi, "")
      .replace(/\s+on[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, "")
      .replace(/\s+(?:xlink:)?href\s*=\s*(?:"\s*(?:javascript|vbscript|data):[^"]*"|'\s*(?:javascript|vbscript|data):[^']*')/gi, "")
      .replace(
        /\s+(?:fill|stroke|filter|clip-path|mask|marker-start|marker-mid|marker-end|cursor)\s*=\s*(?:"[^"]*url\s*\(\s*(?!['"]?#[^'")\s]+['"]?\s*\))[^"]*"|'[^']*url\s*\(\s*(?!['"]?#[^'")\s]+['"]?\s*\))[^']*')/gi,
        "",
      )
      .replace(
        /\s+style\s*=\s*(?:"([^"]*)"|'([^']*)')/gi,
        (_m, dq: string | undefined, sq: string | undefined) => {
          const raw = dq ?? sq ?? "";
          let p = "";
          let cleaned = raw.replace(/\/\*[\s\S]*?\*\//g, "");
          while (cleaned !== p) {
            p = cleaned;
            cleaned = cleaned
              .replace(/\\(?:[0-9a-f]{1,6}\s?|[\s\S])/gi, "")
              .replace(/@import\b[^;{}]*(?:;|$)/gi, "")
              .replace(/expression\s*\([^)]*\)/gi, "")
              .replace(/url\s*\(\s*(?!['"]?#[^'")\s]+['"]?\s*\))[^)]*\)/gi, "none");
          }
          return dq !== undefined ? ` style="${cleaned}"` : ` style='${cleaned}'`;
        },
      );
  }
  return out.replace(/<style\b([^>]*)>([\s\S]*?)<\/style\s*>/gi, (_m, attrs: string, css: string) => {
    let p = "";
    let cleaned = css.replace(/\/\*[\s\S]*?\*\//g, "");
    while (cleaned !== p) {
      p = cleaned;
      cleaned = cleaned
        .replace(/\\(?:[0-9a-f]{1,6}\s?|[\s\S])/gi, "")
        .replace(/@import\b[^;{}]*(?:;|$)/gi, "")
        .replace(/url\s*\(\s*(?!['"]?#[^'")\s]+['"]?\s*\))[^)]*\)/gi, "none");
    }
    return `<style${attrs}>${cleaned}</style>`;
  });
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
