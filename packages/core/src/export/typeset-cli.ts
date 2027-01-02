import { execFileSync, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, realpathSync, statSync } from "node:fs";
import { dirname, isAbsolute, relative, resolve, sep } from "node:path";

export type PdfStandard = "default" | "pdf-a2b" | "pdf-ua1" | "pdf-a2b-ua1";

export function resolveTypesetBinary(override?: string): string {
  return override?.trim() || process.env.SORANE_TYPESET_BIN?.trim() || "sorane-typeset";
}

/** Return true when `sorane-typeset` (or override binary) responds to `--version`. */
export function typesetCliAvailable(binary?: string): boolean {
  const bin = resolveTypesetBinary(binary);
  const result = spawnSync(bin, ["--version"], {
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
    windowsHide: true,
  });
  return result.status === 0;
}

function inside(root: string, target: string): boolean {
  const rel = relative(root, target);
  return !isAbsolute(rel) && rel !== ".." && !rel.startsWith(`..${sep}`);
}

const LINK_TAG_RE = /<link\b([^>]*)>/gi;
const ATTR_RE = /\b(rel|href)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+))/gi;

/**
 * Extract local `<link rel="stylesheet">` paths referenced by `html`,
 * confined strictly inside `distDir`.
 */
export function extractLocalStylesheets(html: string, htmlAbs: string, distDir: string): string[] {
  const realDist = realpathSync(resolve(distDir));
  const rawBaseDir = dirname(resolve(htmlAbs));
  let baseDir = rawBaseDir;
  try {
    baseDir = realpathSync(rawBaseDir);
  } catch {
    // Keep rawBaseDir if parent does not exist; confinement checks reject outside paths.
  }
  const found: string[] = [];
  const seen = new Set<string>();

  LINK_TAG_RE.lastIndex = 0;
  let tagMatch: RegExpExecArray | null;
  while ((tagMatch = LINK_TAG_RE.exec(html)) !== null) {
    const attrs = tagMatch[1] ?? "";
    let rel: string | undefined;
    let href: string | undefined;
    ATTR_RE.lastIndex = 0;
    let attrMatch: RegExpExecArray | null;
    while ((attrMatch = ATTR_RE.exec(attrs)) !== null) {
      const name = attrMatch[1]!.toLowerCase();
      const val = attrMatch[2] ?? attrMatch[3] ?? attrMatch[4] ?? "";
      if (name === "rel") rel = val;
      else if (name === "href") href = val;
    }
    if (!rel || !href) continue;
    const relTokens = rel.toLowerCase().split(/\s+/);
    if (!relTokens.includes("stylesheet")) continue;

    const trimmed = href.trim();
    if (
      !trimmed ||
      /^https?:/i.test(trimmed) ||
      trimmed.startsWith("//") ||
      /^data:/i.test(trimmed)
    ) {
      continue;
    }

    const clean = trimmed.split(/[?#]/, 1)[0] ?? "";
    if (!clean) continue;

    const candidate = clean.startsWith("/")
      ? resolve(realDist, clean.replace(/^\/+/, ""))
      : resolve(baseDir, clean);
    if (!inside(realDist, candidate) || !existsSync(candidate)) continue;

    let actual: string;
    try {
      actual = realpathSync(candidate);
    } catch {
      continue;
    }
    if (!inside(realDist, actual) || !statSync(actual).isFile()) continue;
    if (seen.has(actual)) continue;
    seen.add(actual);
    found.push(actual);
  }
  return found;
}

export interface TypesetHtmlToPdfOptions {
  readonly cwd: string;
  readonly distDir: string;
  readonly binary?: string;
  readonly extraCss?: readonly string[];
  readonly pdfStandard?: PdfStandard;
  readonly title?: string;
  readonly lang?: string;
  readonly autoFonts?: boolean;
}

const ALLOWED_PDF_STANDARDS = new Set<PdfStandard>([
  "default",
  "pdf-a2b",
  "pdf-ua1",
  "pdf-a2b-ua1",
]);

/** Render a built HTML file to PDF via `sorane-typeset --from html`. */
export function typesetHtmlToPdf(
  htmlAbs: string,
  outPath: string,
  opts: TypesetHtmlToPdfOptions,
): void {
  const resolvedHtml = resolve(htmlAbs);
  const resolvedOut = resolve(outPath);
  mkdirSync(dirname(resolvedOut), { recursive: true });
  const binary = resolveTypesetBinary(opts.binary);
  const html = readFileSync(resolvedHtml, "utf8");
  const localCss = extractLocalStylesheets(html, resolvedHtml, opts.distDir);

  const args: string[] = ["--from", "html"];
  if (opts.autoFonts !== false) {
    args.push("--auto-fonts");
  }
  for (const cssPath of [...localCss, ...(opts.extraCss ?? [])]) {
    args.push("--extra-css", resolve(cssPath));
  }
  if (opts.pdfStandard && opts.pdfStandard !== "default") {
    if (!ALLOWED_PDF_STANDARDS.has(opts.pdfStandard)) {
      throw new Error(`unsupported pdfStandard: ${String(opts.pdfStandard)}`);
    }
    args.push("--pdf-standard", opts.pdfStandard);
  }
  if (opts.title) {
    args.push("--title", opts.title);
  }
  if (opts.lang) {
    args.push("--lang", opts.lang);
  }
  args.push("-o", resolvedOut, resolvedHtml);

  try {
    execFileSync(binary, args, {
      cwd: opts.cwd,
      timeout: 120_000,
      stdio: ["ignore", "pipe", "pipe"],
      windowsHide: true,
    });
  } catch (err) {
    const detail =
      err instanceof Error &&
      "stderr" in err &&
      Buffer.isBuffer((err as NodeJS.ErrnoException & { stderr?: Buffer }).stderr)
        ? (err as NodeJS.ErrnoException & { stderr: Buffer }).stderr.toString("utf8").trim()
        : "";
    throw new Error(
      detail.length > 0
        ? `sorane-typeset failed: ${detail}`
        : `sorane-typeset failed (is '${binary}' available?)`,
    );
  }
}
