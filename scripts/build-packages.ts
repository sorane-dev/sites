#!/usr/bin/env node
/**
 * Compile the 5 publishable @sorane/* workspaces into ESM JavaScript (.js) and
 * TypeScript declarations (.d.ts) under each package's dist/ directory.
 *
 * Usage:
 *   node scripts/build-packages.ts
 */

import { execFileSync } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const TSC_BIN = join(ROOT, "node_modules", ".bin", "tsc");

const PACKAGES = ["font", "okf", "search", "core", "cli"] as const;

function buildPackage(name: (typeof PACKAGES)[number]): void {
  const pkgDir = join(ROOT, "packages", name);
  const distDir = join(pkgDir, "dist");
  const tsconfigPath = join(pkgDir, "tsconfig.build.tmp.json");

  rmSync(distDir, { recursive: true, force: true });

  const tsconfig = {
    compilerOptions: {
      lib: ["ESNext", "DOM"],
      module: "ESNext",
      moduleResolution: "bundler",
      target: "ES2023",
      moduleDetection: "force",
      rewriteRelativeImportExtensions: true,
      resolveJsonModule: true,
      declaration: true,
      declarationMap: true,
      sourceMap: true,
      strict: true,
      skipLibCheck: true,
      types: ["node"],
      rootDir: "src",
      outDir: "dist",
    },
    include: ["src/**/*.ts"],
  };

  writeFileSync(tsconfigPath, JSON.stringify(tsconfig, null, 2) + "\n", "utf8");
  try {
    execFileSync(TSC_BIN, ["-p", tsconfigPath], {
      cwd: pkgDir,
      stdio: "inherit",
    });
  } finally {
    rmSync(tsconfigPath, { force: true });
  }

  // Bundle modular browser viewer TypeScript source into a single Strict-CSP/SRI asset.
  if (name === "core") {
    const viewerEntry = join(pkgDir, "src", "viewer", "browser", "index.ts");
    const viewerOut = join(pkgDir, "assets", "gov-xml-viewer", "gov-xml-viewer.mjs");
    if (existsSync(viewerEntry)) {
      const esbuildBin = join(ROOT, "node_modules", ".bin", "esbuild");
      execFileSync(
        esbuildBin,
        [
          viewerEntry,
          "--bundle",
          "--format=esm",
          "--target=es2022",
          "--legal-comments=inline",
          "--banner:js=// SPDX-License-Identifier: MIT\n// Generated from packages/core/src/viewer/browser/ via scripts/build-packages.ts",
          `--outfile=${viewerOut}`,
        ],
        { cwd: pkgDir, stdio: "inherit" },
      );
    }
    // Copy non-TS runtime assets inside src/ into dist/ so relative URLs resolve identically.
    const markCssSrc = join(pkgDir, "src", "diagrams", "sorane-mark.css");
    const markCssDest = join(distDir, "diagrams", "sorane-mark.css");
    if (existsSync(markCssSrc)) {
      mkdirSync(dirname(markCssDest), { recursive: true });
      copyFileSync(markCssSrc, markCssDest);
    }
  }
}

for (const pkg of PACKAGES) {
  buildPackage(pkg);
  process.stdout.write(`[build-packages] built @sorane/${pkg}\n`);
}
