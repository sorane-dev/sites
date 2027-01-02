import { createHash } from "node:crypto";
import {
  type Dirent,
  existsSync,
  readdirSync,
  readFileSync,
  realpathSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { dirname, join, resolve } from "node:path";
import { isPathInside } from "./safe-path.ts";

export function computeSha384Integrity(data: Uint8Array | Buffer | string): string {
  const hash = createHash("sha384").update(data).digest("base64");
  return `sha384-${hash}`;
}

const attrValueRegexCache = new Map<string, RegExp>();
const attrPresenceRegexCache = new Map<string, RegExp>();

function getHtmlAttr(attrs: string, name: string): string | undefined {
  let re = attrValueRegexCache.get(name);
  if (!re) {
    re = new RegExp(
      `(?:^|\\s)${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s"'=<>` + "`" + `]+))`,
      "i",
    );
    attrValueRegexCache.set(name, re);
  }
  const match = re.exec(attrs);
  if (!match) return undefined;
  return match[1] ?? match[2] ?? match[3];
}

function hasHtmlAttr(attrs: string, name: string): boolean {
  let re = attrPresenceRegexCache.get(name);
  if (!re) {
    re = new RegExp(`(?:^|\\s)${name}(?:\\s*=|\\s|$)`, "i");
    attrPresenceRegexCache.set(name, re);
  }
  return re.test(attrs);
}

const NON_EXECUTABLE_SCRIPT_TYPES = new Set([
  "application/ld+json",
  "application/json",
  "importmap",
  "speculationrules",
  "text/plain",
  "text/template",
  "text/x-template",
]);

export interface InlineAssetHashes {
  readonly scriptHashes: string[];
  readonly styleHashes: string[];
}

export function extractInlineAssetHashes(html: string): InlineAssetHashes {
  const scriptHashes: string[] = [];
  const scriptSeen = new Set<string>();
  const styleHashes: string[] = [];
  const styleSeen = new Set<string>();

  const lower = html.toLowerCase();
  let pos = 0;
  while (pos < html.length) {
    const openStart = lower.indexOf("<script", pos);
    if (openStart === -1) break;
    const afterName = lower[openStart + 7];
    if (afterName && !/[\s>/]/.test(afterName)) {
      pos = openStart + 7;
      continue;
    }
    const openEnd = html.indexOf(">", openStart + 7);
    if (openEnd === -1) break;
    const attrs = html.slice(openStart + 7, openEnd);
    const bodyStart = openEnd + 1;
    let closeSearch = bodyStart;
    let closeStart = -1;
    let closeEnd = -1;
    while (closeSearch < html.length) {
      const idx = lower.indexOf("</script", closeSearch);
      if (idx === -1) break;
      const ch = lower[idx + 8];
      if (!ch || /[\s>]/.test(ch)) {
        const gt = html.indexOf(">", idx + 8);
        if (gt !== -1) {
          closeStart = idx;
          closeEnd = gt + 1;
        }
        break;
      }
      closeSearch = idx + 8;
    }
    if (closeStart === -1) break;
    const body = html.slice(bodyStart, closeStart);
    pos = closeEnd;
    if (hasHtmlAttr(attrs, "src")) continue;
    const typeAttr = getHtmlAttr(attrs, "type")?.trim().toLowerCase().split(";")[0]?.trim();
    if (typeAttr && NON_EXECUTABLE_SCRIPT_TYPES.has(typeAttr)) continue;
    if (body.trim().length === 0) continue;
    const token = `'${computeSha384Integrity(body)}'`;
    if (!scriptSeen.has(token)) {
      scriptSeen.add(token);
      scriptHashes.push(token);
    }
  }

  const styleRe = /<style\b[^>]*>([\s\S]*?)<\/style>/gi;
  for (const match of html.matchAll(styleRe)) {
    const body = match[1] ?? "";
    if (body.trim().length === 0) continue;
    const token = `'${computeSha384Integrity(body)}'`;
    if (!styleSeen.has(token)) {
      styleSeen.add(token);
      styleHashes.push(token);
    }
  }

  return { scriptHashes, styleHashes };
}

function isLocalSubresourceUrl(rawUrl: string): boolean {
  const trimmed = rawUrl.trim();
  if (!trimmed) return false;
  if (/^(?:[a-z][a-z0-9+.-]*:|\/\/)/i.test(trimmed)) return false;
  return true;
}

function resolveLocalAssetIntegrity(
  rawUrl: string,
  htmlRelPath: string,
  outDirReal: string,
  hashCache: Map<string, string | null>,
): string | null {
  if (!isLocalSubresourceUrl(rawUrl)) return null;
  const cleanUrl = rawUrl.trim().split(/[?#]/, 1)[0] ?? "";
  if (!cleanUrl) return null;
  let decodedPath: string;
  try {
    decodedPath = decodeURIComponent(cleanUrl);
  } catch {
    return null;
  }
  if (decodedPath.includes("\0") || decodedPath.includes("\\")) return null;

  const baseDir = dirname(resolve(outDirReal, htmlRelPath));
  const candidate = decodedPath.startsWith("/")
    ? resolve(outDirReal, `.${decodedPath}`)
    : resolve(baseDir, decodedPath);

  const cached = hashCache.get(candidate);
  if (cached !== undefined) return cached;

  try {
    if (!existsSync(candidate) || !isPathInside(outDirReal, candidate, { realpath: true })) {
      hashCache.set(candidate, null);
      return null;
    }
    const st = statSync(candidate);
    if (!st.isFile()) {
      hashCache.set(candidate, null);
      return null;
    }
    const integrity = computeSha384Integrity(readFileSync(candidate));
    hashCache.set(candidate, integrity);
    return integrity;
  } catch {
    hashCache.set(candidate, null);
    return null;
  }
}

function appendSriAttributes(attrs: string, integrity: string): string {
  const extra = hasHtmlAttr(attrs, "crossorigin")
    ? ` integrity="${integrity}"`
    : ` integrity="${integrity}" crossorigin="anonymous"`;
  return `${attrs}${extra}`;
}

export function injectHtmlSubresourceIntegrity(
  html: string,
  htmlRelPath: string,
  outDir: string,
  hashCache = new Map<string, string | null>(),
  outDirReal?: string,
): { readonly html: string; readonly injected: number } {
  let resolvedOutDirReal = outDirReal;
  if (!resolvedOutDirReal) {
    if (!existsSync(outDir)) return { html, injected: 0 };
    resolvedOutDirReal = realpathSync(outDir);
  }
  let injected = 0;

  let updated = html.replace(/<link\b([^>]*)>/gi, (full, attrs: string) => {
    const trimmedEnd = attrs.trimEnd();
    const selfClose = trimmedEnd.endsWith("/") ? attrs.slice(trimmedEnd.length - 1) : "";
    const cleanAttrs = selfClose ? attrs.slice(0, trimmedEnd.length - 1) : attrs;
    if (hasHtmlAttr(cleanAttrs, "integrity")) return full;
    const rel = getHtmlAttr(cleanAttrs, "rel")?.toLowerCase() ?? "";
    const relTokens = rel.split(/\s+/).filter(Boolean);
    if (!relTokens.includes("stylesheet") && !relTokens.includes("modulepreload")) return full;
    const href = getHtmlAttr(cleanAttrs, "href");
    if (!href) return full;
    const integrity = resolveLocalAssetIntegrity(href, htmlRelPath, resolvedOutDirReal, hashCache);
    if (!integrity) return full;
    injected += 1;
    return `<link${appendSriAttributes(cleanAttrs, integrity)}${selfClose}>`;
  });

  updated = updated.replace(/<script\b([^>]*)>/gi, (full, attrs: string) => {
    if (hasHtmlAttr(attrs, "integrity")) return full;
    const src = getHtmlAttr(attrs, "src");
    if (!src) return full;
    const integrity = resolveLocalAssetIntegrity(src, htmlRelPath, resolvedOutDirReal, hashCache);
    if (!integrity) return full;
    injected += 1;
    return `<script${appendSriAttributes(attrs, integrity)}>`;
  });

  return { html: updated, injected };
}

function collectHtmlFiles(rootDir: string, currentRel: string, out: string[]): void {
  const absDir = currentRel ? join(rootDir, currentRel) : rootDir;
  let entries: Dirent[];
  try {
    entries = readdirSync(absDir, { withFileTypes: true });
  } catch {
    return;
  }
  for (const entry of entries) {
    if (entry.name.startsWith(".")) continue;
    if (entry.isSymbolicLink()) continue;
    const rel = currentRel ? `${currentRel}/${entry.name}` : entry.name;
    if (entry.isDirectory()) {
      collectHtmlFiles(rootDir, rel, out);
    } else if (entry.isFile() && entry.name.toLowerCase().endsWith(".html")) {
      out.push(rel);
    }
  }
}

export function injectSiteSubresourceIntegrity(outDir: string): {
  readonly filesUpdated: number;
  readonly tagsUpdated: number;
} {
  if (!existsSync(outDir)) return { filesUpdated: 0, tagsUpdated: 0 };
  const outDirReal = realpathSync(outDir);
  const htmlFiles: string[] = [];
  collectHtmlFiles(outDir, "", htmlFiles);
  const hashCache = new Map<string, string | null>();
  let filesUpdated = 0;
  let tagsUpdated = 0;

  for (const rel of htmlFiles) {
    const abs = join(outDir, rel);
    const original = readFileSync(abs, "utf8");
    const result = injectHtmlSubresourceIntegrity(original, rel, outDir, hashCache, outDirReal);
    if (result.injected > 0) {
      writeFileSync(abs, result.html, "utf8");
      filesUpdated += 1;
      tagsUpdated += result.injected;
    }
  }

  return { filesUpdated, tagsUpdated };
}
