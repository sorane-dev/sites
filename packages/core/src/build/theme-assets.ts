import {
  copyFileSync,
  existsSync,
  lstatSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  realpathSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { assertFileConfined, isPathInside, resolveSafeUnderDir } from "../security/safe-path.ts";

function bundledDefaultThemeDir(): string | null {
  try {
    if (!import.meta.url || !import.meta.url.startsWith("file:")) return null;
    return fileURLToPath(new URL("../../assets/default-theme", import.meta.url));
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

function resolveThemeAssetPath(cwd: string, subPath: string): string | null {
  const root = resolve(cwd);
  const rel = join("templates", "default", "assets", subPath);
  const localCandidate = join(root, rel);
  if (existsSync(localCandidate) && isPathInside(root, localCandidate, { realpath: true })) {
    return localCandidate;
  }
  // Allow monorepo subdirectories (e.g. website/, examples/*) to resolve the enclosing
  // git repository's templates/default/assets, but never walk into arbitrary shared parents like /tmp.
  let dir = dirname(root);
  for (let depth = 0; depth < 4; depth++) {
    if (existsSync(join(dir, ".git"))) {
      const repoCandidate = join(dir, rel);
      if (existsSync(repoCandidate) && isPathInside(dir, repoCandidate, { realpath: true })) {
        return repoCandidate;
      }
      break;
    }
    const parent = dirname(dir);
    if (parent === dir) break;
    dir = parent;
  }
  const bundledDir = bundledDefaultThemeDir();
  if (!bundledDir) return null;
  const bundled = join(bundledDir, subPath);
  return existsSync(bundled) && isPathInside(bundledDir, bundled, { realpath: true })
    ? bundled
    : null;
}

/** サイト cwd のテーマ資産ファイルを検索し、無ければ同梱既定テーマへフォールバックする。 */
export function resolveThemeAssetFile(cwd: string, filename: string): string | null {
  return resolveThemeAssetPath(cwd, filename);
}

/** サイト cwd のテーマ資産サブディレクトリを探し、無ければ同梱既定テーマへフォールバックする。 */
export function resolveThemeAssetDir(cwd: string, subdir: string): string | null {
  return resolveThemeAssetPath(cwd, subdir);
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
        new URL("../diagrams/sorane-mark.css", import.meta.url),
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

  function copyConfinedThemeDir(srcDir: string, outDir: string, outSubdir: string): void {
    const srcRootReal = realpathSync(srcDir);
    const destRoot = resolveSafeUnderDir(outDir, outSubdir, "theme asset output");
    const visited = new Set<string>([srcRootReal]);
    function walk(dir: string): void {
      for (const name of readdirSync(dir).sort()) {
        const abs = join(dir, name);
        const st = lstatSync(abs);
        if (st.isSymbolicLink()) {
          if (
            !existsSync(abs) ||
            !isPathInside(srcRootReal, abs, { realpath: true, allowEqual: false })
          ) {
            throw new Error(`theme asset symlink escapes theme directory: ${abs}`);
          }
          const real = realpathSync(abs);
          const targetStat = statSync(real);
          if (targetStat.isDirectory()) {
            if (visited.has(real)) continue;
            visited.add(real);
            walk(abs);
          } else if (targetStat.isFile()) {
            const rel = relative(srcDir, abs);
            const dest = resolveSafeUnderDir(destRoot, rel, "theme asset output");
            mkdirSync(dirname(dest), { recursive: true });
            copyFileSync(real, dest);
          }
          continue;
        }
        if (st.isDirectory()) {
          const real = realpathSync(abs);
          if (!isPathInside(srcRootReal, real, { allowEqual: false }) || visited.has(real))
            continue;
          visited.add(real);
          walk(abs);
        } else if (st.isFile()) {
          const rel = relative(srcDir, abs);
          const dest = resolveSafeUnderDir(destRoot, rel, "theme asset output");
          mkdirSync(dirname(dest), { recursive: true });
          copyFileSync(assertFileConfined(srcRootReal, abs, "theme asset"), dest);
        }
      }
    }
    walk(srcDir);
  }

  if (opts.hasAnyDisclosure) {
    const aiLabelsSrc = resolveThemeAssetDir(cwd, "ai-labels");
    if (aiLabelsSrc) {
      copyConfinedThemeDir(aiLabelsSrc, outDir, "assets/ai-labels");
    }
  }
}
