import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { basename, join } from "node:path";
import { guardedFetch, readGuardedResponse } from "../security/fetch-url-guard.ts";
import { resolveSafeUnderDir } from "../security/safe-path.ts";

const MD_IMG_RE = /!\[[^\]]*]\((https?:\/\/[^)]+)\)/g;
const HTML_SRC_RE = /<img\b[^>]*\bsrc="(https?:\/\/[^"]+)"/gi;

export interface FetchImportImagesOptions {
  readonly cwd: string;
  readonly markdownPaths: readonly string[];
  /** Site static root relative to cwd (default `static`). */
  readonly staticDir?: string;
  readonly fetchFn?: typeof fetch;
  /** @internal Test hook: skip SSRF guard when injecting fetchFn */
  readonly skipFetchGuard?: boolean;
}

export interface FetchImportImagesResult {
  readonly updatedFiles: readonly string[];
  readonly downloadedCount: number;
  readonly skippedCount: number;
}

/** Collect unique external image URLs from markdown/HTML body text. */
export function collectExternalImageUrls(text: string): string[] {
  const urls = new Set<string>();
  for (const re of [MD_IMG_RE, HTML_SRC_RE]) {
    re.lastIndex = 0;
    let m: RegExpExecArray | null;
    while ((m = re.exec(text)) !== null) {
      urls.add(m[1]!);
    }
  }
  return [...urls];
}

function shouldSkipUrl(url: string): boolean {
  return url.includes("google.com/analytics") || url.includes("hatena.ne.jp/keyword");
}

const ALLOWED_IMAGE_MIME_EXT: Record<string, string> = {
  "image/jpeg": ".jpg",
  "image/jpg": ".jpg",
  "image/png": ".png",
  "image/gif": ".gif",
  "image/webp": ".webp",
  "image/avif": ".avif",
};

function sniffRasterExtension(buf: Buffer): string | null {
  if (buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return ".jpg";
  if (
    buf.length >= 8 &&
    buf[0] === 0x89 &&
    buf[1] === 0x50 &&
    buf[2] === 0x4e &&
    buf[3] === 0x47 &&
    buf[4] === 0x0d &&
    buf[5] === 0x0a &&
    buf[6] === 0x1a &&
    buf[7] === 0x0a
  ) {
    return ".png";
  }
  if (
    buf.length >= 6 &&
    (buf.subarray(0, 6).toString("ascii") === "GIF87a" ||
      buf.subarray(0, 6).toString("ascii") === "GIF89a")
  ) {
    return ".gif";
  }
  if (
    buf.length >= 12 &&
    buf.subarray(0, 4).toString("ascii") === "RIFF" &&
    buf.subarray(8, 12).toString("ascii") === "WEBP"
  ) {
    return ".webp";
  }
  if (buf.length >= 12 && buf.subarray(4, 8).toString("ascii") === "ftyp") {
    const boxSize = Math.min(buf.length, buf.readUInt32BE(0));
    const majorBrand = buf.subarray(8, 12).toString("ascii");
    const avifBrands = new Set(["avif", "avis"]);
    if (avifBrands.has(majorBrand)) return ".avif";
    if (majorBrand === "mif1" || majorBrand === "miaf") {
      for (let off = 16; off + 4 <= boxSize; off += 4) {
        if (avifBrands.has(buf.subarray(off, off + 4).toString("ascii"))) {
          return ".avif";
        }
      }
    }
  }
  return null;
}

function urlHashPrefix(url: string): string {
  return createHash("sha256").update(url).digest("hex").slice(0, 16);
}

async function downloadImage(
  url: string,
  destDir: string,
  fetchFn: typeof fetch,
  skipFetchGuard: boolean,
): Promise<{ path: string; downloaded: boolean } | null> {
  try {
    const hash = urlHashPrefix(url);
    for (const candidateExt of [".jpg", ".png", ".gif", ".webp", ".avif"]) {
      const existing = join(destDir, `${hash}${candidateExt}`);
      if (existsSync(existing)) {
        return { path: existing, downloaded: false };
      }
    }

    const init = {
      signal: AbortSignal.timeout(15_000),
      headers: { "User-Agent": "Mozilla/5.0 (compatible; SoraneImport/1.0)" },
    };
    const response = skipFetchGuard
      ? await fetchFn(url, init)
      : await guardedFetch(url, init, { fetchFn });
    if (!response.ok) {
      await response.body?.cancel();
      throw new Error(`status ${response.status}`);
    }

    const contentTypeHeader = response.headers
      .get("content-type")
      ?.split(";")[0]
      ?.trim()
      .toLowerCase();
    let ext: string | null = null;
    if (contentTypeHeader && contentTypeHeader.length > 0) {
      ext = ALLOWED_IMAGE_MIME_EXT[contentTypeHeader] ?? null;
      if (!ext) {
        await response.body?.cancel();
        throw new Error(`disallowed content-type: ${contentTypeHeader}`);
      }
    }

    const buffer = await readGuardedResponse(response);
    const sniffed = sniffRasterExtension(buffer);
    if (!ext) {
      ext = sniffed;
    } else if (!sniffed) {
      throw new Error("response bytes do not match raster image magic");
    }
    if (!ext) throw new Error("unrecognized image bytes");

    const destPath = join(destDir, `${hash}${ext}`);
    writeFileSync(destPath, buffer);
    return { path: destPath, downloaded: true };
  } catch {
    return null;
  }
}

/** Rewrite external image URLs in text to `/images/imported/…` paths. */
export function rewriteExternalImagesInText(
  text: string,
  urlToRelative: Readonly<Record<string, string>>,
): string {
  let out = text;
  for (const [url, relative] of Object.entries(urlToRelative)) {
    out = out.split(url).join(relative);
  }
  return out;
}

/**
 * Download external images referenced in imported markdown files.
 * Skips analytics/keyword URLs; writes under `{staticDir}/images/imported/`.
 */
export async function fetchImportImages(
  opts: FetchImportImagesOptions,
): Promise<FetchImportImagesResult> {
  const staticDir = opts.staticDir ?? "static";
  const staticRoot = resolveSafeUnderDir(opts.cwd, staticDir, "staticDir");
  const imagesDir = resolveSafeUnderDir(staticRoot, "images/imported", "images/imported");
  mkdirSync(imagesDir, { recursive: true });

  const fetchFn = opts.fetchFn ?? fetch;
  const updatedFiles: string[] = [];
  let downloadedCount = 0;
  let skippedCount = 0;

  for (const filePath of opts.markdownPaths) {
    let content = readFileSync(filePath, "utf8");
    const urlToRelative: Record<string, string> = {};

    for (const url of collectExternalImageUrls(content)) {
      if (shouldSkipUrl(url)) continue;
      if (urlToRelative[url] !== undefined) continue;

      const result = await downloadImage(url, imagesDir, fetchFn, opts.skipFetchGuard === true);
      if (result === null) {
        skippedCount += 1;
        continue;
      }

      urlToRelative[url] = `/images/imported/${basename(result.path)}`;
      if (result.downloaded) downloadedCount += 1;
    }

    if (Object.keys(urlToRelative).length === 0) continue;

    const next = rewriteExternalImagesInText(content, urlToRelative);
    if (next !== content) {
      writeFileSync(filePath, next, "utf8");
      updatedFiles.push(filePath);
    }
  }

  return { updatedFiles, downloadedCount, skippedCount };
}
