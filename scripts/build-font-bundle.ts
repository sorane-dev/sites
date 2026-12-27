#!/usr/bin/env node
// SPDX-License-Identifier: MIT OR Apache-2.0
// Build or verify a deterministic SHA-384 integrity manifest (`bunsen-manifest.json`)
// for a directory of static Bunsen Mincho WOFF2 chunks for `@sorane/xml` `--font-bundle`.
//
// Each `.woff2` file may have an optional `<stem>.meta.json` sidecar specifying:
//   { "id": "kana-ascii", "unicode_range": "U+0020-007E, U+3000-30FF", "bases": ["8FBA", "9AD9"] }
// Or, when an existing `bunsen-manifest.json` is present, its chunk metadata is preserved
// while refreshing / verifying SHA-384 integrity hashes.

import { createHash } from "node:crypto";
import { existsSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { basename, extname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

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

export function computeSha384Sri(bytes: Uint8Array): string {
  return `sha384-${createHash("sha384").update(bytes).digest("base64")}`;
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

function main() {
  const argv = process.argv.slice(2);
  let dir = "";
  let baseUrl = "/fonts/bunsen";
  let family = "";
  let version = "";
  let outPath = "";
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i]!;
    if (arg === "--base-url") baseUrl = argv[++i] ?? baseUrl;
    else if (arg === "--family") family = argv[++i] ?? "";
    else if (arg === "--version") version = argv[++i] ?? "";
    else if (arg === "--out") outPath = argv[++i] ?? "";
    else if (arg === "-h" || arg === "--help") {
      console.log(
        "Usage: node scripts/build-font-bundle.ts <dir> [--base-url /fonts/bunsen] [--family 'Bunsen Mincho'] [--version 1.0] [--out bunsen-manifest.json]",
      );
      return;
    } else if (!dir) {
      dir = arg;
    } else {
      throw new Error(`Unexpected argument: ${arg}`);
    }
  }
  if (!dir) {
    throw new Error("Usage: node scripts/build-font-bundle.ts <dir> [--base-url /fonts/bunsen] [--out bunsen-manifest.json]");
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
  main();
}
