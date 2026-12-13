import { existsSync, realpathSync } from "node:fs";
import { isAbsolute, relative, resolve } from "node:path";

/** `targetPath` が `rootDir` 配下に収まっているか判定する（`realpath: true` で symlink 脱出も検証）。 */
export function isPathInside(
  rootDir: string,
  targetPath: string,
  opts?: { readonly realpath?: boolean; readonly allowEqual?: boolean },
): boolean {
  const rootAbs = resolve(rootDir);
  const targetAbs = resolve(targetPath);
  const rel = relative(rootAbs, targetAbs);
  if (rel === "") {
    if (!opts?.allowEqual) return false;
  } else if (rel.startsWith("..") || isAbsolute(rel)) {
    return false;
  }

  if (opts?.realpath && existsSync(rootAbs) && existsSync(targetAbs)) {
    const rootReal = realpathSync(rootAbs);
    const targetReal = realpathSync(targetAbs);
    const realRel = relative(rootReal, targetReal);
    if (realRel === "") return opts.allowEqual === true;
    if (realRel.startsWith("..") || isAbsolute(realRel)) return false;
  }
  return true;
}

/** `outRel` がルートからの相対パスとして安全（親ディレクトリ脱出・絶対パスでない）か検証し、解決済みパスを返す。 */
export function resolveSafeUnderDir(rootDir: string, relPath: string, label = "path"): string {
  if (/[\x00-\x1f\x7f]/.test(relPath)) {
    throw new Error(`${label} contains control characters`);
  }
  const normalized = relPath.replace(/\\/g, "/");
  if (normalized.startsWith("/") || normalized.split("/").some((s) => s === "..")) {
    throw new Error(`${label} must stay within ${rootDir}: ${relPath}`);
  }
  const resolved = resolve(rootDir, normalized);
  if (!isPathInside(rootDir, resolved, { allowEqual: false })) {
    throw new Error(`${label} escapes output directory: ${relPath}`);
  }
  return resolved;
}
