import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { isAbsolute, join, relative, resolve } from "node:path";
import { deriveWebIndexFromChunks } from "./derive-web-index.ts";
import type { WebExportChunk } from "./web-export.ts";
import { writeSearchServiceWorker } from "./offline-sw.ts";
import { copySearchScript } from "./vendor-web.ts";

export interface EmitSearchAssetsOptions {
  readonly outDir: string;
  /** Current build corpus used to generate public assets. */
  readonly chunks: readonly WebExportChunk[];
  readonly sourceToUrl: (source: string) => string;
  readonly contentDir?: string;
  readonly disclosureMap?: ReadonlyMap<string, string>;
  readonly machineReadable?: boolean;
  readonly snippetOnly?: boolean;
  readonly metadataBySource?: ReadonlyMap<string, { lang: string; updated?: string }>;
  readonly webmcpContent?: unknown;
  readonly navigationPages?: NonNullable<
    Parameters<typeof deriveWebIndexFromChunks>[3]
  >["navigationPages"];
  readonly repoRoot?: string;
  readonly bundledScripts?: {
    readonly search: string;
    readonly webmcp: string;
    readonly webmcpCss?: string;
    readonly aiAnswer?: string;
  };
  /** Search HTML page path relative to outDir (for offline navigation fallback). */
  readonly searchPageRel?: string;
  /** Emit root `sw.js` for offline FTS (default true). */
  readonly offlineServiceWorker?: boolean;
  readonly onProgress?: (message: string) => void;
}

export interface EmitSearchAssetsResult {
  readonly chunks: number;
  readonly bytes: number;
  readonly serviceWorker: boolean;
}

export function emitSearchAssets(opts: EmitSearchAssetsOptions): EmitSearchAssetsResult {
  const log = opts.onProgress ?? (() => {});
  const assetsDir = join(opts.outDir, "assets");
  mkdirSync(assetsDir, { recursive: true });

  const webIdx = deriveWebIndexFromChunks(
    opts.chunks,
    join(assetsDir, "search-index.json"),
    opts.sourceToUrl,
    {
      navigationPages: opts.navigationPages,
      contentDir: opts.contentDir,
      disclosureMap: opts.disclosureMap,
      machineReadable: opts.machineReadable,
      snippetOnly: opts.snippetOnly,
      metadataBySource: opts.metadataBySource,
    },
  );

  const scripts = opts.bundledScripts;
  if (scripts) {
    writeFileSync(join(assetsDir, "search.mjs"), scripts.search, "utf8");
    writeFileSync(join(assetsDir, "webmcp.mjs"), scripts.webmcp, "utf8");
    if (scripts.webmcpCss !== undefined) {
      writeFileSync(join(assetsDir, "webmcp.css"), scripts.webmcpCss, "utf8");
    }
    if (scripts.aiAnswer !== undefined) {
      writeFileSync(join(assetsDir, "ai-answer.mjs"), scripts.aiAnswer, "utf8");
    }
  }
  const okScript = scripts !== undefined || copySearchScript(opts.outDir, opts.repoRoot);
  if (opts.webmcpContent) {
    writeFileSync(
      join(assetsDir, "webmcp-content.json"),
      JSON.stringify(opts.webmcpContent),
      "utf8",
    );
  } else {
    // Revoking the body opt-in must also remove an earlier public export on incremental builds.
    rmSync(join(assetsDir, "webmcp-content.json"), { force: true });
  }
  log(
    `search-index.json: ${webIdx.chunks} chunks, ${(webIdx.bytes / 1024).toFixed(1)} KB` +
      ` [fts] (script=${okScript ? "ok" : "missing"})`,
  );

  let serviceWorker = false;
  if (opts.offlineServiceWorker !== false && okScript) {
    const precache = ["assets/search.mjs", "assets/webmcp.mjs"];
    if (existsSync(join(opts.outDir, "assets/webmcp.css"))) precache.push("assets/webmcp.css");
    if (existsSync(join(opts.outDir, "assets/ai-answer.mjs")))
      precache.push("assets/ai-answer.mjs");
    precache.push("assets/search-index.json");
    if (opts.webmcpContent) precache.push("assets/webmcp-content.json");
    if (opts.searchPageRel) {
      const normalized = opts.searchPageRel.replace(/\\/g, "/").replace(/^\/+/, "");
      if (/[\x00-\x1f\x7f]/.test(normalized) || normalized.split("/").includes("..")) {
        throw new Error(`unsafe searchPageRel path: ${opts.searchPageRel}`);
      }
      const outReal = realpathSync(opts.outDir);
      const target = resolve(outReal, normalized);
      const rel = relative(outReal, target);
      if (!rel || rel.startsWith("..") || isAbsolute(rel)) {
        throw new Error(`searchPageRel escapes outDir: ${opts.searchPageRel}`);
      }
      if (existsSync(target)) {
        const targetReal = realpathSync(target);
        const realRel = relative(outReal, targetReal);
        if (!realRel || realRel.startsWith("..") || isAbsolute(realRel)) {
          throw new Error(`searchPageRel symlink escapes outDir: ${opts.searchPageRel}`);
        }
      }
      precache.push(normalized);
    }
    writeSearchServiceWorker(opts.outDir, {
      precache,
      // Updating the runtime must invalidate cached scripts even if the corpus is unchanged.
      version: precache
        .reduce(
          (hash, path) => hash.update(readFileSync(join(opts.outDir, path))),
          createHash("sha256"),
        )
        .digest("hex")
        .slice(0, 16),
    });
    serviceWorker = true;
    log(`offline search: sw.js (precache ${precache.join(", ")})`);
  }

  return {
    chunks: webIdx.chunks,
    bytes: webIdx.bytes,
    serviceWorker,
  };
}
