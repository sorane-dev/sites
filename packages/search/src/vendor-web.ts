import { copyFileSync, existsSync, mkdirSync, readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

function resolveAssetsDir(repoRoot?: string): string {
  if (repoRoot) {
    const monorepoDir = join(repoRoot, "packages/search/assets");
    if (existsSync(monorepoDir)) return monorepoDir;
    const directDir = join(repoRoot, "assets");
    if (existsSync(directDir)) return directDir;
    return monorepoDir;
  }
  return resolve(dirname(fileURLToPath(import.meta.url)), "../assets");
}

export function copySearchScript(outRoot: string, repoRoot?: string): boolean {
  const assetsDir = resolveAssetsDir(repoRoot);
  const src = join(assetsDir, "search.mjs");
  if (!existsSync(src)) return false;
  const webmcp = join(assetsDir, "webmcp.mjs");
  if (!existsSync(webmcp)) return false;
  const webmcpCss = join(assetsDir, "webmcp.css");
  if (!existsSync(webmcpCss)) return false;
  const aiAnswer = join(assetsDir, "ai-answer.mjs");
  if (!existsSync(aiAnswer)) return false;
  const destDir = join(outRoot, "assets");
  mkdirSync(destDir, { recursive: true });
  copyFileSync(src, join(destDir, "search.mjs"));
  copyFileSync(webmcp, join(destDir, "webmcp.mjs"));
  copyFileSync(webmcpCss, join(destDir, "webmcp.css"));
  copyFileSync(aiAnswer, join(destDir, "ai-answer.mjs"));
  return true;
}

export function readSearchScript(repoRoot?: string): string {
  const assetsDir = resolveAssetsDir(repoRoot);
  return readFileSync(join(assetsDir, "search.mjs"), "utf8");
}
