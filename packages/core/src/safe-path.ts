import { existsSync, lstatSync, readlinkSync, realpathSync, statSync } from "node:fs";
import { basename, dirname, isAbsolute, join, relative, resolve } from "node:path";

/**
 * Resolve the canonical real filesystem path even when leaf segments do not exist yet,
 * by canonicalizing the nearest existing ancestor (and following dangling symlinks if present).
 */
export function canonicalFilesystemPath(targetPath: string, depth = 0): string {
  if (depth > 16) {
    throw new Error(`symlink resolution depth exceeded: ${targetPath}`);
  }
  const abs = resolve(targetPath);
  if (existsSync(abs)) {
    return realpathSync(abs);
  }
  const lstat = lstatSync(abs, { throwIfNoEntry: false });
  if (lstat?.isSymbolicLink()) {
    const linkTarget = readlinkSync(abs);
    const resolvedLink = isAbsolute(linkTarget)
      ? linkTarget
      : resolve(dirname(abs), linkTarget);
    return canonicalFilesystemPath(resolvedLink, depth + 1);
  }
  const parent = dirname(abs);
  if (parent === abs) return abs;
  return join(canonicalFilesystemPath(parent, depth), basename(abs));
}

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

  if (opts?.realpath) {
    try {
      const rootReal = canonicalFilesystemPath(rootAbs);
      const targetReal = canonicalFilesystemPath(targetAbs);
      const realRel = relative(rootReal, targetReal);
      if (realRel === "") return opts.allowEqual === true;
      if (realRel.startsWith("..") || isAbsolute(realRel)) return false;
    } catch {
      return false;
    }
  }
  return true;
}

/** `outRel` がルートからの相対パスとして安全（親ディレクトリ脱出・絶対パス・symlink 脱出でない）か検証し、解決済みパスを返す。 */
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
  if (!isPathInside(rootDir, resolved, { realpath: true, allowEqual: false })) {
    throw new Error(`${label} symlink escapes ${rootDir}: ${relPath}`);
  }
  return resolved;
}

/** Confine an existing file or directory path strictly within `rootDir` (resolving symlinks). */
export function resolveConfinedPath(
  rootDir: string,
  rawPath: string,
  label: string,
  kind: "file" | "directory",
): string {
  if (/[\x00-\x1f\x7f]/.test(rawPath)) {
    throw new Error(`${label} contains control characters`);
  }
  const rootReal = realpathSync(resolve(rootDir));
  const candidate = isAbsolute(rawPath) ? resolve(rawPath) : resolve(rootReal, rawPath);
  if (!existsSync(candidate)) {
    throw new Error(`${label} ${kind} not found: ${rawPath}`);
  }
  const candidateReal = realpathSync(candidate);
  if (!isPathInside(rootReal, candidateReal, { allowEqual: kind === "directory" })) {
    throw new Error(`${label} ${kind} escapes project root: ${rawPath}`);
  }
  const st = statSync(candidateReal);
  if (kind === "directory" && !st.isDirectory()) {
    throw new Error(`${label} path is not a directory: ${rawPath}`);
  }
  if (kind === "file" && !st.isFile()) {
    throw new Error(`${label} path is not a regular file: ${rawPath}`);
  }
  return candidateReal;
}

/** Verify an individual file's canonical realpath stays within `rootReal` (prevents symlink escape). */
export function assertFileConfined(rootReal: string, filePath: string, label = "file"): string {
  const real = realpathSync(filePath);
  if (!isPathInside(rootReal, real, { allowEqual: false })) {
    throw new Error(`${label} symlink escapes confined root: ${filePath}`);
  }
  return real;
}
