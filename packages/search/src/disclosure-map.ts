import { existsSync, readFileSync, realpathSync } from "node:fs";
import { isAbsolute, relative, resolve } from "node:path";
import { resolveDigitalSourceType } from "@sorane/okf";

const FRONTMATTER_RE = /^---\r?\n([\s\S]*?)\r?\n---/;
const DIGITAL_SOURCE_TYPE_RE = /^digitalSourceType:\s*(.+)$/m;

function parseFrontmatterScalar(block: string, re: RegExp): string | undefined {
  const m = block.match(re);
  if (!m) return undefined;
  const raw = m[1]!.trim();
  if (
    (raw.startsWith('"') && raw.endsWith('"')) ||
    (raw.startsWith("'") && raw.endsWith("'"))
  ) {
    return raw.slice(1, -1);
  }
  return raw.length > 0 ? raw : undefined;
}

/** contentDir 内のソースパスから IPTC URI の disclosure マップを構築する。 */
export function buildSourceDisclosureMap(
  contentDir: string,
  sources: readonly string[],
): ReadonlyMap<string, string> {
  const map = new Map<string, string>();
  const seen = new Set<string>();
  if (!existsSync(contentDir)) return map;
  const contentRootReal = realpathSync(contentDir);
  for (const source of sources) {
    if (seen.has(source)) continue;
    seen.add(source);
    if (
      !source ||
      /[\x00-\x1f\x7f]/.test(source) ||
      isAbsolute(source) ||
      source.replace(/\\/g, "/").split("/").includes("..")
    ) {
      continue;
    }
    const abs = resolve(contentRootReal, source);
    if (!existsSync(abs)) continue;
    const real = realpathSync(abs);
    const rel = relative(contentRootReal, real);
    if (!rel || rel.startsWith("..") || isAbsolute(rel)) continue;
    const text = readFileSync(real, "utf8");
    const fm = FRONTMATTER_RE.exec(text);
    if (!fm) continue;
    const dst = parseFrontmatterScalar(fm[1]!, DIGITAL_SOURCE_TYPE_RE);
    if (!dst) continue;
    const resolved = resolveDigitalSourceType(dst);
    if (resolved) map.set(source, resolved.uri);
  }
  return map;
}