import { existsSync, lstatSync, readdirSync, realpathSync, statSync } from "node:fs";
import { isAbsolute, join, relative, resolve } from "node:path";

export interface WalkMarkdownOptions {
  /** Also match `.mdx` files in addition to `.md` (default: `false`). */
  readonly includeMdx?: boolean;
  /** Return `[]` when `root` does not exist instead of throwing (default: `false`). */
  readonly ignoreMissing?: boolean;
  /** Skip dot-prefixed entries (default: `false`). */
  readonly skipDotfiles?: boolean;
}

function isInsideCanonicalRoot(rootReal: string, candidateReal: string): boolean {
  const rel = relative(rootReal, candidateReal);
  return rel === "" || (!rel.startsWith("..") && !isAbsolute(rel));
}

/**
 * Deterministically walk Markdown files under `root` in sorted order,
 * rejecting symlinks that escape `root` and guarding against directory symlink loops.
 */
export function walkMarkdown(root: string, opts: WalkMarkdownOptions = {}): string[] {
  if (opts.ignoreMissing && !existsSync(root)) return [];
  const rootReal = realpathSync(resolve(root));
  const out: string[] = [];
  const visitedDirs = new Set<string>([rootReal]);
  const extRe = opts.includeMdx ? /\.(?:md|mdx)$/i : /\.md$/i;

  function visit(dir: string): void {
    for (const name of readdirSync(dir).sort()) {
      if (opts.skipDotfiles && name.startsWith(".")) continue;
      const abs = join(dir, name);
      const lst = lstatSync(abs);
      if (lst.isSymbolicLink()) {
        if (!existsSync(abs)) continue;
        const targetReal = realpathSync(abs);
        if (!isInsideCanonicalRoot(rootReal, targetReal)) {
          throw new Error(`markdown symlink escapes content root: ${abs}`);
        }
        const targetStat = statSync(targetReal);
        if (targetStat.isDirectory()) {
          if (visitedDirs.has(targetReal)) continue;
          visitedDirs.add(targetReal);
          visit(abs);
        } else if (targetStat.isFile() && extRe.test(name)) {
          out.push(abs);
        }
        continue;
      }
      if (lst.isDirectory()) {
        const dirReal = realpathSync(abs);
        if (!isInsideCanonicalRoot(rootReal, dirReal)) {
          throw new Error(`markdown directory escapes content root: ${abs}`);
        }
        if (visitedDirs.has(dirReal)) continue;
        visitedDirs.add(dirReal);
        visit(abs);
      } else if (lst.isFile() && extRe.test(name)) {
        out.push(abs);
      }
    }
  }

  visit(root);
  return out;
}
