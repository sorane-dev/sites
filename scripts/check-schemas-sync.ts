#!/usr/bin/env node
/**
 * Drift check (and optional --sync) ensuring mirrored schemas and bundled default-theme assets stay identical.
 *
 *   node scripts/check-schemas-sync.ts
 *   node scripts/check-schemas-sync.ts --sync
 */

import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(fileURLToPath(new URL("..", import.meta.url)));
const SYNC = process.argv.includes("--sync");

const errors: string[] = [];
let syncedCount = 0;

function compareFiles(canonicalRel: string, mirrorRel: string): void {
  const a = join(ROOT, canonicalRel);
  const b = join(ROOT, mirrorRel);
  if (!existsSync(a)) {
    errors.push(`missing canonical file: ${canonicalRel}`);
    return;
  }
  const bufA = readFileSync(a);
  if (!existsSync(b)) {
    if (SYNC) {
      mkdirSync(dirname(b), { recursive: true });
      copyFileSync(a, b);
      syncedCount += 1;
      return;
    }
    errors.push(`missing mirror file: ${mirrorRel} (expected copy of ${canonicalRel})`);
    return;
  }
  const bufB = readFileSync(b);
  if (!bufA.equals(bufB)) {
    if (SYNC) {
      copyFileSync(a, b);
      syncedCount += 1;
      return;
    }
    errors.push(`drift detected: ${mirrorRel} differs from ${canonicalRel}`);
  }
}

function listFilesRecursive(dir: string): string[] {
  const out: string[] = [];
  for (const name of readdirSync(dir).sort()) {
    const abs = join(dir, name);
    if (statSync(abs).isDirectory()) out.push(...listFilesRecursive(abs));
    else out.push(abs);
  }
  return out;
}

// 1. OKF profile JSON schemas: packages/okf/profile/ <-> website/static/profile/
for (const ver of ["0.1", "0.2", "0.3"]) {
  compareFiles(
    `packages/okf/profile/sorane-okf-${ver}.schema.json`,
    `website/static/profile/sorane-okf-${ver}.schema.json`,
  );
}

// 2. Default theme assets: templates/default/assets/ <-> packages/core/assets/default-theme/
const templateThemeRoot = join(ROOT, "templates/default/assets");
const bundledThemeRoot = join(ROOT, "packages/core/assets/default-theme");
if (!existsSync(bundledThemeRoot) && !SYNC) {
  errors.push("missing packages/core/assets/default-theme/");
} else {
  const templateFiles = listFilesRecursive(templateThemeRoot).map((f) =>
    relative(templateThemeRoot, f),
  );
  const bundledFiles = existsSync(bundledThemeRoot)
    ? listFilesRecursive(bundledThemeRoot).map((f) => relative(bundledThemeRoot, f))
    : [];
  const allRel = new Set([...templateFiles, ...bundledFiles]);
  for (const rel of [...allRel].sort()) {
    compareFiles(
      join("templates/default/assets", rel),
      join("packages/core/assets/default-theme", rel),
    );
  }
}

// 3. sorane-mark.css: templates/default/assets/sorane-mark.css <-> packages/core/src/diagrams/sorane-mark.css
compareFiles(
  "templates/default/assets/sorane-mark.css",
  "packages/core/src/diagrams/sorane-mark.css",
);

// 4. admin-worker UI assets: packages/admin-worker/assets/admin.{css,js} -> packages/admin-worker/src/ui-assets.ts
{
  const cssPath = join(ROOT, "packages/admin-worker/assets/admin.css");
  const jsPath = join(ROOT, "packages/admin-worker/assets/admin.js");
  const outPath = join(ROOT, "packages/admin-worker/src/ui-assets.ts");
  if (!existsSync(cssPath) || !existsSync(jsPath)) {
    errors.push("missing packages/admin-worker/assets/admin.{css,js}");
  } else {
    const css = readFileSync(cssPath, "utf8");
    const js = readFileSync(jsPath, "utf8");
    const expected = [
      "// Generated from packages/admin-worker/assets/admin.{css,js} — do not hand-edit.",
      `export const CSS = ${JSON.stringify(css)};`,
      `export const SCRIPT = ${JSON.stringify(js)};`,
      "",
    ].join("\n");
    const current = existsSync(outPath) ? readFileSync(outPath, "utf8") : "";
    if (current !== expected) {
      if (SYNC) {
        const { writeFileSync } = await import("node:fs");
        writeFileSync(outPath, expected, "utf8");
        syncedCount += 1;
      } else {
        errors.push(
          "drift detected: packages/admin-worker/src/ui-assets.ts differs from packages/admin-worker/assets/admin.{css,js} (run npm run schemas:sync)",
        );
      }
    }
  }
}

if (errors.length > 0) {
  for (const e of errors) process.stderr.write(`[schemas:check] ${e}\n`);
  process.exit(1);
}

process.stdout.write(SYNC ? `schemas:sync: ok (${syncedCount} updated)\n` : "schemas:check: ok\n");
