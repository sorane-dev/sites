/**
 * Pure Web Standards (zero `node:*`) safe MIME type lookup.
 * Uses a Map (immune to Object.prototype keys like `__proto__` or `constructor`)
 * and parses only the basename extension (so extensionless paths like `html` or `svg`
 * are never assigned active MIME types).
 */

export const MIME_TYPES_BY_EXT: ReadonlyMap<string, string> = new Map([
  ["html", "text/html; charset=utf-8"],
  ["css", "text/css; charset=utf-8"],
  ["js", "text/javascript; charset=utf-8"],
  ["mjs", "text/javascript; charset=utf-8"],
  ["json", "application/json; charset=utf-8"],
  ["jsonld", "application/ld+json; charset=utf-8"],
  ["xml", "application/xml; charset=utf-8"],
  ["txt", "text/plain; charset=utf-8"],
  ["md", "text/markdown; charset=utf-8"],
  ["ttl", "text/turtle; charset=utf-8"],
  ["csv", "text/csv; charset=utf-8"],
  ["svg", "image/svg+xml"],
  ["png", "image/png"],
  ["jpg", "image/jpeg"],
  ["jpeg", "image/jpeg"],
  ["webp", "image/webp"],
  ["ico", "image/x-icon"],
  ["woff2", "font/woff2"],
  ["pdf", "application/pdf"],
  ["gz", "application/gzip"],
  ["wasm", "application/wasm"],
  ["webmanifest", "application/manifest+json; charset=utf-8"],
]);

export function contentTypeForPath(filePath: string): string {
  const slash = Math.max(filePath.lastIndexOf("/"), filePath.lastIndexOf("\\"));
  const base = slash >= 0 ? filePath.slice(slash + 1) : filePath;
  const dot = base.lastIndexOf(".");
  if (dot <= 0 || dot === base.length - 1) return "application/octet-stream";
  const ext = base.slice(dot + 1).toLowerCase();
  return MIME_TYPES_BY_EXT.get(ext) ?? "application/octet-stream";
}
