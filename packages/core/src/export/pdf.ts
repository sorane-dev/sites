import { randomBytes } from "node:crypto";
import {
  existsSync,
  mkdirSync,
  readFileSync,
  realpathSync,
  unlinkSync,
  writeFileSync,
} from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import {
  isBuildableContentType,
  parseConcept,
  walkMarkdown,
  type ParsedConcept,
} from "@sorane/okf";
import type { SoraneConfig } from "../config/config.ts";
import { resolveI18nContext, resolvePageLocaleInfo } from "../config/i18n.ts";
import { okfValidateOptions } from "../config/okf-config.ts";
import { isPathInside, resolveSafeUnderDir } from "../security/safe-path.ts";
import { prepareHtmlForPdfAsync } from "./pdf-html.ts";
import { typesetCliAvailable, typesetHtmlToPdf, type PdfStandard } from "./typeset-cli.ts";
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

function pdfBasenameFromOutRel(outRel: string): string {
  const base = outRel.replace(/\\/g, "/").split("/").pop() ?? "page.html";
  return base.replace(/\.html$/i, ".pdf");
}

function pdfOutRelFromHtmlOutRel(outRel: string): string {
  return outRel.replace(/\.html$/i, ".pdf");
}

function resolveHtmlUnderDist(distDir: string, html: string): string {
  const normDist = resolve(distDir);
  const abs = resolve(normDist, html);
  if (!isPathInside(normDist, abs, { allowEqual: false })) {
    throw new Error(`html path must be under ${distDir}`);
  }
  if (!/\.html$/i.test(abs)) {
    throw new Error(`html path must have .html extension: ${html}`);
  }
  if (!existsSync(abs)) {
    throw new Error(`HTML file not found: ${abs} (run sorane build first)`);
  }
  if (!isPathInside(normDist, abs, { realpath: true, allowEqual: false })) {
    throw new Error(`html path symlink must stay under ${distDir}`);
  }
  return realpathSync(abs);
}

async function exportHtmlToPdf(
  distDir: string,
  htmlAbs: string,
  outPath: string,
  engine: ResolvedPdfEngine,
  diagrams: SoraneConfig["build"]["diagrams"],
  security: SoraneConfig["build"]["security"],
): Promise<void> {
  const realDistDir = realpathSync(distDir);
  const realHtmlAbs = realpathSync(htmlAbs);
  const raw = readFileSync(realHtmlAbs, "utf8");
  const prepared = await prepareHtmlForPdfAsync(raw, {
    distDir: realDistDir,
    diagrams,
    security,
  });
  const nonce = randomBytes(8).toString("hex");
  const printHtmlAbs = /\.html$/i.test(realHtmlAbs)
    ? realHtmlAbs.replace(/\.html$/i, `.${process.pid}.${nonce}.print.html`)
    : `${realHtmlAbs}.${process.pid}.${nonce}.print.html`;
  if (printHtmlAbs === realHtmlAbs) {
    throw new Error("refusing to overwrite source HTML file during PDF export");
  }
  writeFileSync(printHtmlAbs, prepared, { encoding: "utf8", flag: "wx", mode: 0o600 });
  const rawPrintRel = relative(realDistDir, printHtmlAbs).replace(/\\/g, "/");
  const printRel = rawPrintRel.startsWith("./") ? rawPrintRel : `./${rawPrintRel}`;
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
    try {
      unlinkSync(printHtmlAbs);
    } catch {
      /* ignore cleanup error */
    }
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
    await exportHtmlToPdf(
      distDir,
      htmlAbs,
      outPath,
      engine,
      opts.config.build.diagrams,
      opts.config.build.security,
    );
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
    const htmlAbs = resolveHtmlUnderDist(distDir, outRel);
    const outPath = outAbs.endsWith(".pdf")
      ? outAbs
      : resolveSafeUnderDir(outAbs, pdfBasenameFromOutRel(outRel), "pdf output");
    await exportHtmlToPdf(
      distDir,
      htmlAbs,
      outPath,
      engine,
      opts.config.build.diagrams,
      opts.config.build.security,
    );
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
    const candidate = resolve(distDir, outRel);
    if (!existsSync(candidate)) continue;
    const htmlAbs = resolveHtmlUnderDist(distDir, outRel);
    const pdfRel = pdfOutRelFromHtmlOutRel(outRel);
    const outPath = resolveSafeUnderDir(outAbs, pdfRel, "pdf output");
    mkdirSync(dirname(outPath), { recursive: true });
    await exportHtmlToPdf(
      distDir,
      htmlAbs,
      outPath,
      engine,
      opts.config.build.diagrams,
      opts.config.build.security,
    );
    files.push(outPath);
  }

  if (files.length === 0) {
    throw new Error("no built HTML pages to export (run sorane build first)");
  }

  return { files };
}
