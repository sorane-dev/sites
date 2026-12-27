#!/usr/bin/env node
// SPDX-License-Identifier: MIT OR Apache-2.0
// Build or split deterministic SHA-384 integrity font bundles (`bunsen-manifest.json` +
// base-grouped `.woff2` chunks with co-located IVS `cmap` format 14 sequences) for the
// `@sorane/xml` Strict-CSP public document viewer (`--font-bundle`).
//
// Modes:
//   1. Manifest from existing WOFF2 directory:
//      node scripts/build-font-bundle.ts <dir> [--base-url /fonts/bunsen] [--out bunsen-manifest.json]
//   2. Split a TTF/OTF/OTC font (e.g. Bunsen Mincho) into base-grouped WOFF2 chunks + manifest:
//      node scripts/build-font-bundle.ts --from-font BunsenMincho.ttf --out-dir fonts/bunsen \
//        [--base-url /fonts/bunsen] [--family "Bunsen Mincho"] [--version 0.14.0] [--chunk-size 256]

import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { basename, extname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { subsetWoff2 } from "../packages/font/src/wasm-subsetter.ts";

export interface FontBundleChunkSpec {
  readonly id: string;
  readonly url: string;
  readonly sha384: string;
  readonly unicode_range?: string;
  readonly bases?: readonly string[];
}

export interface FontBundleManifestSpec {
  readonly family: string;
  readonly version: string;
  readonly chunks: readonly FontBundleChunkSpec[];
}

export interface ParsedOpenTypeCmap {
  /** Sorted unique scalar codepoints present in cmap format 4 / format 12. */
  readonly codepoints: readonly number[];
  /** Map from base codepoint -> sorted unique variation selector codepoints (cmap format 14). */
  readonly ivsByBase: ReadonlyMap<number, readonly number[]>;
}

export interface PlannedFontChunk {
  readonly id: string;
  readonly filename: string;
  readonly codepoints: readonly number[];
  readonly ivsBases: readonly string[];
  readonly unicodeRange: string;
  readonly subsetText: string;
}

export function computeSha384Sri(bytes: Uint8Array): string {
  return `sha384-${createHash("sha384").update(bytes).digest("base64")}`;
}

function readTag(view: DataView, offset: number): string {
  return String.fromCharCode(
    view.getUint8(offset),
    view.getUint8(offset + 1),
    view.getUint8(offset + 2),
    view.getUint8(offset + 3),
  );
}

function readUint24(view: DataView, offset: number): number {
  return (view.getUint8(offset) << 16) | (view.getUint8(offset + 1) << 8) | view.getUint8(offset + 2);
}

/**
 * Parse OpenType `cmap` subtables (format 4 BMP, format 12 full Unicode, and format 14
 * Unicode Variation Sequences) from a TTF/OTF or OTC font binary.
 */
export function parseOpenTypeCmap(fontBytes: Uint8Array, faceIndex = 0): ParsedOpenTypeCmap {
  if (fontBytes.byteLength < 12) {
    throw new Error("Font binary too small to contain an OpenType header.");
  }
  const view = new DataView(fontBytes.buffer, fontBytes.byteOffset, fontBytes.byteLength);
  let sfntOffset = 0;
  const magic = readTag(view, 0);
  if (magic === "ttcf") {
    const numFonts = view.getUint32(8, false);
    if (faceIndex < 0 || faceIndex >= numFonts) {
      throw new Error(`TTC/OTC faceIndex ${faceIndex} out of range (numFonts=${numFonts}).`);
    }
    sfntOffset = view.getUint32(12 + faceIndex * 4, false);
  }
  if (sfntOffset + 12 > fontBytes.byteLength) {
    throw new Error("Invalid SFNT table directory offset.");
  }
  const numTables = view.getUint16(sfntOffset + 4, false);
  let cmapOffset = -1;
  let cmapLength = 0;
  for (let i = 0; i < numTables; i++) {
    const rec = sfntOffset + 12 + i * 16;
    if (rec + 16 > fontBytes.byteLength) break;
    if (readTag(view, rec) === "cmap") {
      cmapOffset = view.getUint32(rec + 8, false);
      cmapLength = view.getUint32(rec + 12, false);
      break;
    }
  }
  if (cmapOffset < 0 || cmapOffset + 4 > fontBytes.byteLength) {
    throw new Error("OpenType font is missing a cmap table.");
  }

  const cmapEnd = Math.min(fontBytes.byteLength, cmapOffset + cmapLength);
  const numSubtables = view.getUint16(cmapOffset + 2, false);
  const codepoints = new Set<number>();
  const ivsMap = new Map<number, Set<number>>();

  const addIvs = (base: number, selector: number) => {
    if (base < 0 || base > 0x10ffff || selector < 0 || selector > 0x10ffff) return;
    let set = ivsMap.get(base);
    if (!set) {
      set = new Set<number>();
      ivsMap.set(base, set);
    }
    set.add(selector);
    codepoints.add(base);
  };

  for (let i = 0; i < numSubtables; i++) {
    const rec = cmapOffset + 4 + i * 8;
    if (rec + 8 > cmapEnd) break;
    const platformId = view.getUint16(rec, false);
    const encodingId = view.getUint16(rec + 2, false);
    const subOffset = cmapOffset + view.getUint32(rec + 4, false);
    if (subOffset + 2 > cmapEnd) continue;
    const format = view.getUint16(subOffset, false);

    // Unicode / Windows Unicode subtables
    const isUnicode = platformId === 0 || (platformId === 3 && (encodingId === 1 || encodingId === 10));
    if (!isUnicode) continue;

    if (format === 4 && subOffset + 14 <= cmapEnd) {
      const segCount = view.getUint16(subOffset + 6, false) / 2;
      const endCodeBase = subOffset + 14;
      const startCodeBase = endCodeBase + segCount * 2 + 2;
      const idDeltaBase = startCodeBase + segCount * 2;
      const idRangeOffsetBase = idDeltaBase + segCount * 2;
      for (let s = 0; s < segCount; s++) {
        if (idRangeOffsetBase + s * 2 + 2 > cmapEnd) break;
        const endCode = view.getUint16(endCodeBase + s * 2, false);
        const startCode = view.getUint16(startCodeBase + s * 2, false);
        const idDelta = view.getInt16(idDeltaBase + s * 2, false);
        const idRangeOffset = view.getUint16(idRangeOffsetBase + s * 2, false);
        if (startCode === 0xffff && endCode === 0xffff) break;
        for (let cp = startCode; cp <= endCode; cp++) {
          if (cp >= 0xd800 && cp <= 0xdfff) continue;
          let glyphId = 0;
          if (idRangeOffset === 0) {
            glyphId = (cp + idDelta) & 0xffff;
          } else {
            const addr = idRangeOffsetBase + s * 2 + idRangeOffset + (cp - startCode) * 2;
            if (addr + 2 <= cmapEnd) {
              const rawGlyph = view.getUint16(addr, false);
              glyphId = rawGlyph === 0 ? 0 : (rawGlyph + idDelta) & 0xffff;
            }
          }
          if (glyphId !== 0) codepoints.add(cp);
        }
      }
    } else if (format === 12 && subOffset + 16 <= cmapEnd) {
      const numGroups = view.getUint32(subOffset + 12, false);
      for (let g = 0; g < numGroups; g++) {
        const recOff = subOffset + 16 + g * 12;
        if (recOff + 12 > cmapEnd) break;
        const startChar = view.getUint32(recOff, false);
        const endChar = Math.min(0x10ffff, view.getUint32(recOff + 4, false));
        for (let cp = startChar; cp <= endChar; cp++) {
          if (cp >= 0xd800 && cp <= 0xdfff) continue;
          codepoints.add(cp);
        }
      }
    } else if (format === 14 && subOffset + 10 <= cmapEnd) {
      const numVarSelectorRecords = view.getUint32(subOffset + 6, false);
      for (let r = 0; r < numVarSelectorRecords; r++) {
        const recOff = subOffset + 10 + r * 11;
        if (recOff + 11 > cmapEnd) break;
        const varSelector = readUint24(view, recOff);
        const defaultUvsOffset = view.getUint32(recOff + 3, false);
        const nonDefaultUvsOffset = view.getUint32(recOff + 7, false);

        if (defaultUvsOffset > 0 && subOffset + defaultUvsOffset + 4 <= cmapEnd) {
          const tableOff = subOffset + defaultUvsOffset;
          const numRanges = view.getUint32(tableOff, false);
          for (let k = 0; k < numRanges; k++) {
            const rOff = tableOff + 4 + k * 4;
            if (rOff + 4 > cmapEnd) break;
            const startCp = readUint24(view, rOff);
            const addCount = view.getUint8(rOff + 3);
            for (let d = 0; d <= addCount; d++) {
              addIvs(startCp + d, varSelector);
            }
          }
        }
        if (nonDefaultUvsOffset > 0 && subOffset + nonDefaultUvsOffset + 4 <= cmapEnd) {
          const tableOff = subOffset + nonDefaultUvsOffset;
          const numMappings = view.getUint32(tableOff, false);
          for (let k = 0; k < numMappings; k++) {
            const mOff = tableOff + 4 + k * 5;
            if (mOff + 5 > cmapEnd) break;
            const baseCp = readUint24(view, mOff);
            addIvs(baseCp, varSelector);
          }
        }
      }
    }
  }

  const sortedCodepoints = Array.from(codepoints).sort((a, b) => a - b);
  const ivsByBase = new Map<number, readonly number[]>();
  for (const [base, set] of ivsMap.entries()) {
    ivsByBase.set(base, Array.from(set).sort((a, b) => a - b));
  }
  return { codepoints: sortedCodepoints, ivsByBase };
}

/**
 * Format a sorted array of Unicode codepoints into a compact CSS `unicode-range` string.
 */
export function formatUnicodeRange(codepoints: readonly number[]): string {
  if (!codepoints.length) return "";
  const sorted = [...new Set(codepoints)].sort((a, b) => a - b);
  const fmt = (cp: number) => cp.toString(16).toUpperCase().padStart(4, "0");
  const ranges: string[] = [];
  let start = sorted[0]!;
  let prev = start;
  for (let i = 1; i < sorted.length; i++) {
    const cur = sorted[i]!;
    if (cur === prev + 1) {
      prev = cur;
    } else {
      ranges.push(start === prev ? `U+${fmt(start)}` : `U+${fmt(start)}-${fmt(prev)}`);
      start = cur;
      prev = cur;
    }
  }
  ranges.push(start === prev ? `U+${fmt(start)}` : `U+${fmt(start)}-${fmt(prev)}`);
  return ranges.join(", ");
}

function isBaseBucketCodepoint(cp: number): boolean {
  return (
    (cp >= 0x0020 && cp <= 0x024f) ||
    (cp >= 0x2000 && cp <= 0x33ff) ||
    (cp >= 0xff00 && cp <= 0xffef)
  );
}

/**
 * Plan deterministic base-grouped chunks from a parsed OpenType cmap, co-locating
 * all IVS/SVS sequences with their base codepoint in the exact same chunk.
 */
export function planFontChunks(
  cmap: ParsedOpenTypeCmap,
  { chunkSize = 256, prefix = "bunsen" }: { readonly chunkSize?: number; readonly prefix?: string } = {},
): readonly PlannedFontChunk[] {
  const safeChunkSize = Math.max(16, Math.min(4096, Math.floor(chunkSize)));
  const printable = cmap.codepoints.filter((cp) => cp >= 0x20 && !(cp >= 0x7f && cp <= 0x9f));
  const baseBucket: number[] = [];
  const kanjiBucket: number[] = [];
  for (const cp of printable) {
    if (isBaseBucketCodepoint(cp)) baseBucket.push(cp);
    else kanjiBucket.push(cp);
  }

  const buildPlanned = (id: string, filename: string, cps: number[]): PlannedFontChunk => {
    const ivsBases: string[] = [];
    let text = "";
    for (const cp of cps) {
      text += String.fromCodePoint(cp);
      const selectors = cmap.ivsByBase.get(cp);
      if (selectors && selectors.length > 0) {
        ivsBases.push(cp.toString(16).toUpperCase().padStart(4, "0"));
        for (const sel of selectors) {
          text += String.fromCodePoint(cp, sel);
        }
      }
    }
    return {
      id,
      filename,
      codepoints: cps,
      ivsBases,
      unicodeRange: formatUnicodeRange(cps),
      subsetText: text,
    };
  };

  const chunks: PlannedFontChunk[] = [];
  if (baseBucket.length > 0) {
    chunks.push(buildPlanned("kana-ascii", `${prefix}-00.woff2`, baseBucket));
  }
  const padWidth = Math.max(2, String(Math.ceil(kanjiBucket.length / safeChunkSize) + 1).length);
  for (let i = 0; i < kanjiBucket.length; i += safeChunkSize) {
    const idx = Math.floor(i / safeChunkSize) + 1;
    const suffix = String(idx).padStart(padWidth, "0");
    chunks.push(buildPlanned(`kanji-${suffix}`, `${prefix}-${suffix}.woff2`, kanjiBucket.slice(i, i + safeChunkSize)));
  }
  return chunks;
}

/**
 * Split a single TTF/OTF/OTC font into base-grouped WOFF2 chunks with co-located IVS
 * sequences and emit a SHA-384 verified `bunsen-manifest.json`.
 */
export async function splitFontToBundle(opts: {
  readonly fontPath: string;
  readonly outDir: string;
  readonly baseUrl?: string;
  readonly family?: string;
  readonly version?: string;
  readonly chunkSize?: number;
  readonly prefix?: string;
  readonly faceIndex?: number;
  readonly subsetter?: (fontBytes: Uint8Array, text: string) => Promise<Uint8Array>;
}): Promise<FontBundleManifestSpec> {
  const fontBytes = new Uint8Array(readFileSync(resolve(opts.fontPath)));
  const cmap = parseOpenTypeCmap(fontBytes, opts.faceIndex ?? 0);
  const planned = planFontChunks(cmap, {
    chunkSize: opts.chunkSize ?? 256,
    prefix: opts.prefix ?? "bunsen",
  });
  const absOut = resolve(opts.outDir);
  mkdirSync(absOut, { recursive: true });
  const normalizedBase = (opts.baseUrl ?? "/fonts/bunsen").replace(/\/+$/, "");
  const runSubset = opts.subsetter ?? subsetWoff2;

  const chunks: FontBundleChunkSpec[] = [];
  for (const plan of planned) {
    const woff2 = await runSubset(fontBytes, plan.subsetText);
    writeFileSync(join(absOut, plan.filename), woff2);
    chunks.push({
      id: plan.id,
      url: `${normalizedBase}/${plan.filename}`,
      sha384: computeSha384Sri(woff2),
      unicode_range: plan.unicodeRange,
      ...(plan.ivsBases.length > 0 ? { bases: plan.ivsBases } : {}),
    });
  }

  const manifest: FontBundleManifestSpec = {
    family: opts.family?.trim() || "Bunsen Mincho",
    version: opts.version?.trim() || "1.0",
    chunks,
  };
  writeFileSync(join(absOut, "bunsen-manifest.json"), `${JSON.stringify(manifest, null, 2)}\n`, "utf8");
  return manifest;
}

export function buildFontBundleManifest(opts: {
  readonly dir: string;
  readonly baseUrl?: string;
  readonly family?: string;
  readonly version?: string;
}): FontBundleManifestSpec {
  const absDir = resolve(opts.dir);
  const normalizedBase = (opts.baseUrl ?? "/fonts/bunsen").replace(/\/+$/, "");
  const names = readdirSync(absDir).sort();
  const nameSet = new Set(names);

  const existingByFile = new Map<string, Record<string, unknown>>();
  let fallbackFamily = "Bunsen Mincho";
  let fallbackVersion = "1.0";
  const existingManifestPath = join(absDir, "bunsen-manifest.json");
  if (existsSync(existingManifestPath)) {
    const prev = JSON.parse(readFileSync(existingManifestPath, "utf8")) as {
      family?: unknown;
      version?: unknown;
      chunks?: unknown;
    };
    if (typeof prev.family === "string" && prev.family.trim()) fallbackFamily = prev.family.trim();
    if (typeof prev.version === "string" && prev.version.trim()) fallbackVersion = prev.version.trim();
    if (Array.isArray(prev.chunks)) {
      for (const c of prev.chunks) {
        if (!c || typeof c !== "object") continue;
        const rec = c as Record<string, unknown>;
        const fname = typeof rec.file === "string" ? rec.file : typeof rec.url === "string" ? basename(rec.url) : "";
        if (fname) existingByFile.set(fname, rec);
      }
    }
  }

  const chunks: FontBundleChunkSpec[] = [];
  for (const name of names) {
    if (extname(name).toLowerCase() !== ".woff2") continue;
    const filePath = join(absDir, name);
    if (!statSync(filePath).isFile()) continue;
    const stem = basename(name, extname(name));
    const bytes = readFileSync(filePath);
    const sha384 = computeSha384Sri(bytes);

    let meta: Record<string, unknown> = existingByFile.get(name) ?? {};
    const sidecar = `${stem}.meta.json`;
    if (nameSet.has(sidecar)) {
      meta = { ...meta, ...(JSON.parse(readFileSync(join(absDir, sidecar), "utf8")) as Record<string, unknown>) };
    }
    const bases = Array.isArray(meta.bases)
      ? meta.bases
          .filter((b): b is string => typeof b === "string" && b.trim().length > 0)
          .map((b) => b.trim().toUpperCase())
      : undefined;

    chunks.push({
      id: typeof meta.id === "string" && meta.id.trim() ? meta.id.trim() : stem,
      url: `${normalizedBase}/${name}`,
      sha384,
      ...(typeof meta.unicode_range === "string" && meta.unicode_range.trim()
        ? { unicode_range: meta.unicode_range.trim() }
        : {}),
      ...(bases && bases.length > 0 ? { bases } : {}),
    });
  }

  return {
    family: opts.family?.trim() || fallbackFamily,
    version: opts.version?.trim() || fallbackVersion,
    chunks,
  };
}

async function main() {
  const argv = process.argv.slice(2);
  let dir = "";
  let fromFont = "";
  let outDir = "";
  let baseUrl = "/fonts/bunsen";
  let family = "";
  let version = "";
  let chunkSize = 256;
  let faceIndex = 0;
  let outPath = "";
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i]!;
    if (arg === "--from-font") fromFont = argv[++i] ?? "";
    else if (arg === "--out-dir") outDir = argv[++i] ?? "";
    else if (arg === "--base-url") baseUrl = argv[++i] ?? baseUrl;
    else if (arg === "--family") family = argv[++i] ?? "";
    else if (arg === "--version") version = argv[++i] ?? "";
    else if (arg === "--chunk-size") chunkSize = Number.parseInt(argv[++i] ?? "256", 10);
    else if (arg === "--face") faceIndex = Number.parseInt(argv[++i] ?? "0", 10);
    else if (arg === "--out") outPath = argv[++i] ?? "";
    else if (arg === "-h" || arg === "--help") {
      console.log(
        "Usage:\n" +
          "  node scripts/build-font-bundle.ts <woff2-dir> [--base-url /fonts/bunsen] [--out bunsen-manifest.json]\n" +
          "  node scripts/build-font-bundle.ts --from-font <font.ttf|otf|otc> --out-dir <dir> [--base-url /fonts/bunsen] [--chunk-size 256] [--family 'Bunsen Mincho']",
      );
      return;
    } else if (!dir) {
      dir = arg;
    } else {
      throw new Error(`Unexpected argument: ${arg}`);
    }
  }

  if (fromFont) {
    if (!outDir) {
      throw new Error("--out-dir is required when using --from-font");
    }
    const manifest = await splitFontToBundle({
      fontPath: fromFont,
      outDir,
      baseUrl,
      chunkSize,
      faceIndex,
      ...(family ? { family } : {}),
      ...(version ? { version } : {}),
    });
    console.log(`Split ${fromFont} into ${manifest.chunks.length} WOFF2 chunk(s) → ${join(outDir, "bunsen-manifest.json")}`);
    return;
  }

  if (!dir) {
    throw new Error("Usage: node scripts/build-font-bundle.ts <dir> | --from-font <font> --out-dir <dir>");
  }
  const manifest = buildFontBundleManifest({
    dir,
    baseUrl,
    ...(family ? { family } : {}),
    ...(version ? { version } : {}),
  });
  const json = `${JSON.stringify(manifest, null, 2)}\n`;
  if (outPath) {
    writeFileSync(resolve(outPath), json, "utf8");
    console.log(`Wrote ${manifest.chunks.length} font chunk(s) to ${outPath}`);
  } else {
    process.stdout.write(json);
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((err) => {
    console.error(err instanceof Error ? err.message : String(err));
    process.exit(1);
  });
}
