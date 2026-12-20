import {
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  realpathSync,
  statSync,
  unlinkSync,
  writeFileSync,
} from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import {
  isBuildableContentType,
  parseConcept,
  type ParsedConcept,
} from "@sorane/okf";
import type { SoraneConfig } from "../config.ts";
import { resolveI18nContext, resolvePageLocaleInfo } from "../i18n.ts";
import { okfValidateOptions } from "../okf-config.ts";
import { prepareHtmlForPdfAsync } from "./pdf-html.ts";
import {
  typesetCliAvailable,
  typesetHtmlToPdf,
  type PdfStandard,
} from "./typeset-cli.ts";
import {
  resolveVivliostyleInvocation,
  vivliostyleCliAvailable,
  vivliostyleHtmlToPdf,
  type VivliostyleInvocation,
} from "./vivliostyle-cli.ts";

export type PdfEngine = "auto" | "typeset" | "vivliostyle";

export interface RunPdfExportOptions {
  readonly cwd: string;
  readonly config: SoraneConfig;
  /** 出力 .pdf ファイル、または複数ページ時の出力ディレクトリ。 */
  readonly out: string;
  /** `content_dir` からの相対 `.md` パス（単一ページ export）。 */
  readonly file?: string;
  /** `out_dir` からの相対 `.html` パス（単一ページ export）。 */
  readonly html?: string;
  /** PDF レンダリングエンジン（既定: `"auto"`）。 */
  readonly engine?: PdfEngine;
  /** `sorane-typeset` バイナリパス上書き。 */
  readonly typesetBinary?: string;
  /** `sorane-typeset` 出力 PDF 規格（`default` | `pdf-a2b` | `pdf-ua1` | `pdf-a2b-ua1`）。 */
  readonly pdfStandard?: PdfStandard;
  readonly vivliostyleInvocation?: VivliostyleInvocation;
}

export interface RunPdfExportResult {
  readonly files: readonly string[];
}

type ResolvedPdfEngine =
  | { readonly kind: "typeset"; readonly binary?: string; readonly pdfStandard?: PdfStandard }
  | { readonly kind: "vivliostyle"; readonly invocation: VivliostyleInvocation };

function resolvePdfEngine(opts: RunPdfExportOptions): ResolvedPdfEngine {
  const mode = opts.engine ?? "auto";
  if (mode === "typeset") {
    if (!typesetCliAvailable(opts.typesetBinary)) {
      throw new Error(
        "sorane-typeset CLI not found; install sorane-typeset, add it to PATH, or set SORANE_TYPESET_BIN",
      );
    }
    return { kind: "typeset", binary: opts.typesetBinary, pdfStandard: opts.pdfStandard };
  }
  if (mode === "vivliostyle") {
    if (!opts.vivliostyleInvocation && !vivliostyleCliAvailable()) {
      throw new Error(
        "vivliostyle CLI not found; install @vivliostyle/cli, add vivliostyle to PATH, or set VIVLIOSTYLE",
      );
    }
    return {
      kind: "vivliostyle",
      invocation: opts.vivliostyleInvocation ?? resolveVivliostyleInvocation(),
    };
  }
  if (opts.vivliostyleInvocation) {
    return { kind: "vivliostyle", invocation: opts.vivliostyleInvocation };
  }
  if (
    (opts.typesetBinary || process.env.SORANE_TYPESET_BIN?.trim()) &&
    typesetCliAvailable(opts.typesetBinary)
  ) {
    return { kind: "typeset", binary: opts.typesetBinary, pdfStandard: opts.pdfStandard };
  }
  if (process.env.VIVLIOSTYLE?.trim() && vivliostyleCliAvailable()) {
    return { kind: "vivliostyle", invocation: resolveVivliostyleInvocation() };
  }
  if (typesetCliAvailable()) {
    return { kind: "typeset", binary: opts.typesetBinary, pdfStandard: opts.pdfStandard };
  }
  if (vivliostyleCliAvailable()) {
    return { kind: "vivliostyle", invocation: resolveVivliostyleInvocation() };
  }
  throw new Error(
    "no PDF engine found; install sorane-typeset (or set SORANE_TYPESET_BIN) or @vivliostyle/cli (or set VIVLIOSTYLE)",
  );
}

function walkMarkdown(root: string): string[] {
  const out: string[] = [];
  function visit(dir: string): void {
    for (const name of readdirSync(dir).sort()) {
      const abs = join(dir, name);
      if (statSync(abs).isDirectory()) visit(abs);
      else if (name.endsWith(".md")) out.push(abs);
    }
  }
  visit(root);
  return out;
}

function pdfBasenameFromOutRel(outRel: string): string {
  const base = outRel.replace(/\\/g, "/").split("/").pop() ?? "page.html";
  return base.replace(/\.html$/i, ".pdf");
}

function pdfOutRelFromHtmlOutRel(outRel: string): string {
  return outRel.replace(/\.html$/i, ".pdf");
}

function resolveHtmlUnderDist(distDir: string, html: string): string {
  const abs = resolve(distDir, html);
  const normDist = `${resolve(distDir)}/`;
  const normAbs = resolve(abs);
  if (!normAbs.startsWith(normDist)) {
    throw new Error(`html path must be under ${distDir}`);
  }
  if (!/\.html$/i.test(normAbs)) {
    throw new Error(`html path must have .html extension: ${html}`);
  }
  if (!existsSync(normAbs)) {
    throw new Error(`HTML file not found: ${normAbs} (run sorane build first)`);
  }
  const realDist = realpathSync(distDir);
  const realAbs = realpathSync(normAbs);
  if (realAbs !== realDist && !realAbs.startsWith(`${realDist}/`)) {
    throw new Error(`html path symlink must stay under ${distDir}`);
  }
  return realAbs;
}

async function exportHtmlToPdf(
  distDir: string,
  htmlAbs: string,
  outPath: string,
  engine: ResolvedPdfEngine,
  diagrams: SoraneConfig["build"]["diagrams"],
): Promise<void> {
  const realDistDir = realpathSync(distDir);
  const realHtmlAbs = realpathSync(htmlAbs);
  const raw = readFileSync(realHtmlAbs, "utf8");
  const prepared = await prepareHtmlForPdfAsync(raw, {
    distDir: realDistDir,
    diagrams,
  });
  const printHtmlAbs = realHtmlAbs.replace(/\.html$/i, `.${process.pid}.print.html`);
  writeFileSync(printHtmlAbs, prepared, "utf8");
  const printRel = relative(realDistDir, printHtmlAbs).replace(/\\/g, "/");
  try {
    if (engine.kind === "typeset") {
      typesetHtmlToPdf(printHtmlAbs, outPath, {
        cwd: realDistDir,
        distDir: realDistDir,
        binary: engine.binary,
        pdfStandard: engine.pdfStandard,
      });
    } else {
      vivliostyleHtmlToPdf(printRel, outPath, {
        cwd: realDistDir,
        invocation: engine.invocation,
      });
    }
  } finally {
    unlinkSync(printHtmlAbs);
  }
}

/** `dist/` のビルド済み HTML から PDF を export する（sorane-typeset または Vivliostyle CLI）。 */
export async function runPdfExport(opts: RunPdfExportOptions): Promise<RunPdfExportResult> {
  const engine = resolvePdfEngine(opts);

  if (opts.file !== undefined && opts.html !== undefined) {
    throw new Error("export pdf accepts only one of --file or --html");
  }

  const cwd = resolve(opts.cwd);
  const distDir = resolve(cwd, opts.config.build.out_dir);
  if (!existsSync(distDir)) {
    throw new Error(
      `build output not found: ${distDir} (run sorane build before export --format pdf)`,
    );
  }

  const outAbs = resolve(cwd, opts.out);
  const files: string[] = [];

  if (opts.html !== undefined) {
    const htmlAbs = resolveHtmlUnderDist(distDir, opts.html.replace(/\\/g, "/"));
    const outPath = outAbs.endsWith(".pdf")
      ? outAbs
      : join(outAbs, pdfBasenameFromOutRel(relative(distDir, htmlAbs)));
    await exportHtmlToPdf(distDir, htmlAbs, outPath, engine, opts.config.build.diagrams);
    files.push(outPath);
    return { files };
  }

  const contentDir = resolve(cwd, opts.config.build.content_dir);
  if (!existsSync(contentDir)) {
    throw new Error(`content directory not found: ${contentDir}`);
  }

  const okfOpts = okfValidateOptions(opts.config);
  const parsed: ParsedConcept[] = [];
  for (const abs of walkMarkdown(contentDir)) {
    const rel = relative(contentDir, abs);
    const source = readFileSync(abs, "utf8");
    parsed.push(parseConcept(abs, rel, source, okfOpts));
  }

  const i18n = resolveI18nContext(opts.config.site);

  if (opts.file !== undefined) {
    const rel = opts.file.replace(/\\/g, "/");
    const match = parsed.find((p) => p.relPath.replace(/\\/g, "/") === rel);
    if (match === undefined) {
      throw new Error(`content file not found: ${rel}`);
    }
    if (!match.validation.ok) {
      throw new Error(`content file has OKF errors: ${rel}`);
    }
    const { outRel } = resolvePageLocaleInfo(match, opts.config, i18n);
    const htmlAbs = join(distDir, outRel);
    if (!existsSync(htmlAbs)) {
      throw new Error(`HTML file not found: ${htmlAbs} (run sorane build first)`);
    }
    const outPath = outAbs.endsWith(".pdf")
      ? outAbs
      : join(outAbs, pdfBasenameFromOutRel(outRel));
    await exportHtmlToPdf(distDir, htmlAbs, outPath, engine, opts.config.build.diagrams);
    files.push(outPath);
    return { files };
  }

  const outIsDir = !outAbs.endsWith(".pdf");
  if (!outIsDir) {
    throw new Error(
      "export all pages requires --out to be a directory (omit --file and --html to batch export)",
    );
  }

  mkdirSync(outAbs, { recursive: true });

  for (const p of parsed) {
    if (!p.validation.ok) continue;
    if (!isBuildableContentType(p.concept.type, p.concept.profile)) continue;
    const { outRel } = resolvePageLocaleInfo(p, opts.config, i18n);
    const htmlAbs = join(distDir, outRel);
    if (!existsSync(htmlAbs)) continue;
    const pdfRel = pdfOutRelFromHtmlOutRel(outRel);
    const outPath = join(outAbs, pdfRel);
    mkdirSync(dirname(outPath), { recursive: true });
    await exportHtmlToPdf(distDir, htmlAbs, outPath, engine, opts.config.build.diagrams);
    files.push(outPath);
  }

  if (files.length === 0) {
    throw new Error("no built HTML pages to export (run sorane build first)");
  }

  return { files };
}