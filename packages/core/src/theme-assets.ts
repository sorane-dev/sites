import { copyFileSync, cpSync, existsSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

function bundledDefaultThemeDir(): string | null {
  try {
    if (!import.meta.url || !import.meta.url.startsWith("file:")) return null;
    return fileURLToPath(new URL("../assets/default-theme", import.meta.url));
  } catch {
    return null;
  }
}

export const DEFAULT_CSS = `/* sorane default */
:root { color-scheme: light; --text: #1a1a1a; --muted: #555; --link: #0b57d0; }
body { font-family: system-ui, sans-serif; line-height: 1.7; max-width: 42rem; margin: 2rem auto; padding: 0 1rem; color: var(--text); }
a { color: var(--link); }
h1 { line-height: 1.25; }
.article-meta { color: var(--muted); font-size: 0.9rem; }
.article-list { padding-left: 1.25rem; }
article pre { overflow-x: auto; }
`;

/** サイト cwd または親ディレクトリからテーマ資産ファイルを検索し、無ければ同梱既定テーマへフォールバックする。 */
export function resolveThemeAssetFile(cwd: string, filename: string): string | null {
  const rel = join("templates", "default", "assets", filename);
  let dir = resolve(cwd);
  for (let depth = 0; depth < 6; depth++) {
    const candidate = join(dir, rel);
    if (existsSync(candidate)) return candidate;
    const parent = dirname(dir);
    if (parent === dir) break;
    dir = parent;
  }
  const bundledDir = bundledDefaultThemeDir();
  if (!bundledDir) return null;
  const bundled = join(bundledDir, filename);
  return existsSync(bundled) ? bundled : null;
}

/** サイト cwd または親ディレクトリからテーマ資産サブディレクトリを探し、無ければ同梱既定テーマへフォールバックする。 */
export function resolveThemeAssetDir(cwd: string, subdir: string): string | null {
  const rel = join("templates", "default", "assets", subdir);
  let dir = resolve(cwd);
  for (let depth = 0; depth < 6; depth++) {
    const candidate = join(dir, rel);
    if (existsSync(candidate)) return candidate;
    const parent = dirname(dir);
    if (parent === dir) break;
    dir = parent;
  }
  const bundledDir = bundledDefaultThemeDir();
  if (!bundledDir) return null;
  const bundled = join(bundledDir, subdir);
  return existsSync(bundled) ? bundled : null;
}

export function resolveThemeCss(cwd: string): string | null {
  return resolveThemeAssetFile(cwd, "main.css");
}

export interface EmitThemeAssetsOptions {
  readonly cwd: string;
  readonly outDir: string;
  readonly markStylesheet?: string;
  readonly hasGovXmlViewerPages: boolean;
  readonly designSystemStylesheet?: string;
  readonly designSystemCss?: string;
  readonly hasAnyDisclosure: boolean;
}

/** Emit main.css, optional sorane-mark.css, design-system CSS, print.css, and AI label SVGs. */
export function emitThemeAssets(opts: EmitThemeAssetsOptions): void {
  const { cwd, outDir } = opts;
  const templateCss = resolveThemeCss(cwd);
  if (templateCss) {
    copyFileSync(templateCss, join(outDir, "assets/main.css"));
  } else {
    writeFileSync(join(outDir, "assets/main.css"), DEFAULT_CSS, "utf8");
  }

  const emittedMarkStylesheet =
    opts.markStylesheet ?? (opts.hasGovXmlViewerPages ? "assets/sorane-mark.css" : undefined);
  if (emittedMarkStylesheet) {
    const templateMarkCss = resolveThemeAssetFile(cwd, "sorane-mark.css");
    const markCssDest = join(outDir, emittedMarkStylesheet);
    if (templateMarkCss) {
      copyFileSync(templateMarkCss, markCssDest);
    } else {
      const bundledMarkCss = readFileSync(
        new URL("./diagrams/sorane-mark.css", import.meta.url),
        "utf8",
      );
      writeFileSync(markCssDest, bundledMarkCss, "utf8");
    }
  }

  if (opts.designSystemStylesheet && opts.designSystemCss !== undefined) {
    writeFileSync(join(outDir, opts.designSystemStylesheet), opts.designSystemCss + "\n", "utf8");
  }

  const templatePrintCss = resolveThemeAssetFile(cwd, "print.css");
  if (templatePrintCss) {
    copyFileSync(templatePrintCss, join(outDir, "assets/print.css"));
  }

  if (opts.hasAnyDisclosure) {
    const aiLabelsSrc = resolveThemeAssetDir(cwd, "ai-labels");
    if (aiLabelsSrc) {
      cpSync(aiLabelsSrc, join(outDir, "assets/ai-labels"), { recursive: true });
    }
  }
}