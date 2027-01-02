import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { parseHatenaDiaryExport } from "./adapters/hatena-diary.ts";
import { parseMtExport } from "./adapters/mt.ts";
import { parseWordPressWxrExport } from "./adapters/wordpress.ts";
import { readImportFile, type EncodingHint } from "./decode.ts";
import { resolveImportFormat } from "./detect-format.ts";
import { importEntryRelPath, importEntryToOkfMarkdown } from "./okf-writer.ts";
import { loadImportManifest, saveImportManifest, upsertManifestEntry } from "./manifest.ts";
import { loadGlyphSubstitutionMap, type GlyphSubstitutionMap } from "./glyph-map.ts";
import { normalizeImportBody } from "./normalize-body.ts";
import type { ImportEntry, ImportFormatId } from "./types.ts";
import { resolveSafeUnderDir } from "../security/safe-path.ts";

export interface RunImportOptions {
  readonly cwd: string;
  readonly input: string;
  readonly format?: string;
  readonly out?: string;
  readonly encoding?: EncodingHint;
  readonly dryRun?: boolean;
  readonly skipDrafts?: boolean;
  /** Strip はてな keyword links in bodies (default on). */
  readonly normalizeHtml?: boolean;
  /** Remove iframe/script/embed/object from imported HTML bodies. */
  readonly strictHtml?: boolean;
  /** Apply gjs substitute map from `--glyph-map` (off unless path set). */
  readonly glyphMapPath?: string;
}

export interface RunImportResult {
  readonly format: ImportFormatId;
  readonly encoding: string;
  readonly files: readonly string[];
}

function parseEntries(format: ImportFormatId, text: string, skipDrafts: boolean): ImportEntry[] {
  switch (format) {
    case "mt":
      return parseMtExport(text, { skipDrafts });
    case "hatena-diary":
      return parseHatenaDiaryExport(text, { skipDrafts });
    case "wordpress":
      return parseWordPressWxrExport(text, { skipDrafts });
    default:
      throw new Error(`unsupported import format: ${format}`);
  }
}

/** Import external blog export into content/ as OKF articles. */
export function runImport(opts: RunImportOptions): RunImportResult {
  const cwd = resolve(opts.cwd);
  const inputPath = resolve(opts.input);
  if (!existsSync(inputPath)) {
    throw new Error(`import input not found: ${inputPath}`);
  }

  const decoded = readImportFile(inputPath, { encoding: opts.encoding });
  const format = resolveImportFormat(opts.format ?? "auto", decoded.text);
  const entries = parseEntries(format, decoded.text, opts.skipDrafts !== false);
  if (entries.length === 0) {
    throw new Error("no importable entries found in export file");
  }

  const outDir = resolve(cwd, opts.out ?? "content/article");
  const manifest = loadImportManifest(cwd);
  let nextManifest = manifest;
  const files: string[] = [];
  let glyphMap: GlyphSubstitutionMap | undefined;
  if (opts.glyphMapPath !== undefined) {
    const mapPath = resolve(opts.glyphMapPath);
    if (!existsSync(mapPath)) {
      throw new Error(`glyph map not found: ${mapPath}`);
    }
    glyphMap = loadGlyphSubstitutionMap(mapPath);
  }

  for (const entry of entries) {
    const entryRel = importEntryRelPath(entry);
    const abs = resolveSafeUnderDir(outDir, entryRel, "import entry output");
    const rel = join(opts.out ?? "content/article", entryRel).replace(/\\/g, "/");
    files.push(abs);

    if (opts.dryRun) continue;

    mkdirSync(dirname(abs), { recursive: true });
    const body = normalizeImportBody(entry.body, {
      normalizeHtml: opts.normalizeHtml,
      strictHtml: opts.strictHtml,
      glyphMap,
    });
    writeFileSync(abs, importEntryToOkfMarkdown({ ...entry, body }), "utf8");
    nextManifest = upsertManifestEntry(nextManifest, {
      sourceId: entry.sourceId,
      relPath: rel,
      encoding: decoded.encoding,
      importedAt: new Date().toISOString(),
    });
  }

  if (!opts.dryRun) {
    saveImportManifest(cwd, nextManifest);
  }

  return {
    format,
    encoding: decoded.encoding,
    files,
  };
}
