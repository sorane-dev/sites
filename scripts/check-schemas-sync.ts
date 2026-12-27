#!/usr/bin/env node
/**
 * Drift check ensuring mirrored schemas and bundled default-theme assets stay identical.
 *
 *   node scripts/check-schemas-sync.ts
 */

import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(fileURLToPath(new URL("..", import.meta.url)));

const errors: string[] = [];

function compareFiles(canonicalRel: string, mirrorRel: string): void {
  const a = join(ROOT, canonicalRel);
  const b = join(ROOT, mirrorRel);
  if (!existsSync(a)) {
    errors.push(`missing canonical file: ${canonicalRel}`);
    return;
  }
  if (!existsSync(b)) {
    errors.push(`missing mirror file: ${mirrorRel} (expected copy of ${canonicalRel})`);
    return;
  }
  const bufA = readFileSync(a);
  const bufB = readFileSync(b);
  if (!bufA.equals(bufB)) {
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
if (!existsSync(bundledThemeRoot)) {
  errors.push("missing packages/core/assets/default-theme/");
} else {
  const templateFiles = listFilesRecursive(templateThemeRoot).map((f) =>
    relative(templateThemeRoot, f),
  );
  const bundledFiles = listFilesRecursive(bundledThemeRoot).map((f) =>
    relative(bundledThemeRoot, f),
  );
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

if (errors.length > 0) {
  for (const e of errors) process.stderr.write(`[schemas:check] ${e}\n`);
  process.exit(1);
}

process.stdout.write("schemas:check: ok\n");
