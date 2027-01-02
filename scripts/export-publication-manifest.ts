#!/usr/bin/env node
/**
 * Export a verifiable SHA-256 publication release manifest compatible with
 * `POST /api/sites/:id/cms/publications` from a built `sorane-sites` directory.
 *
 * Usage:
 *   node --experimental-strip-types scripts/export-publication-manifest.ts \
 *     --site portfolio \
 *     --out portfolio/dist/data/publications-manifest.json
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { parseYaml } from "@sorane/okf";
import { mergeConfig, type MergeConfigInput } from "../packages/core/src/config/config.ts";
import { buildCmsPublicationManifest } from "../packages/core/src/publications/publication-manifest.ts";

function parseArgs(argv: readonly string[]): { site: string; out: string; dist?: string } {
  let site = process.cwd();
  let out = "";
  let dist: string | undefined;
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "--site" && argv[i + 1]) {
      site = resolve(argv[++i]!);
    } else if (arg === "--out" && argv[i + 1]) {
      out = resolve(argv[++i]!);
    } else if (arg === "--dist" && argv[i + 1]) {
      dist = resolve(argv[++i]!);
    } else {
      throw new Error(`Unknown argument: ${arg}`);
    }
  }
  if (!out) {
    throw new Error("Missing required --out <path> argument");
  }
  return { site, out, dist };
}

const args = parseArgs(process.argv.slice(2));
const yamlPath = join(args.site, "sorane.yaml");
const rawConfig = existsSync(yamlPath)
  ? (parseYaml(readFileSync(yamlPath, "utf8")) as MergeConfigInput)
  : {};
const config = mergeConfig(rawConfig ?? {});
const outDir = args.dist ?? resolve(args.site, config.build.out_dir);
const manifest = buildCmsPublicationManifest({
  cwd: args.site,
  outDir,
  config,
});

mkdirSync(dirname(args.out), { recursive: true });
writeFileSync(args.out, `${JSON.stringify(manifest, null, 2)}\n`, "utf8");
process.stdout.write(
  `[export-publication-manifest] wrote ${manifest.count} publication bundle(s) -> ${args.out}\n`,
);
