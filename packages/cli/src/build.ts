import {
  existsSync,
  lstatSync,
  mkdirSync,
  mkdtempSync,
  realpathSync,
  renameSync,
  rmSync,
} from "node:fs";
import { basename, dirname, isAbsolute, join, relative, resolve, sep } from "node:path";
import { runBuild } from "@sorane/core";
import { loadSoraneConfig, parseCwdFlag } from "./config-load.ts";

export function previewOutputDir(cwd: string): string {
  return resolve(cwd, ".sorane", "preview");
}

function contains(parent: string, child: string): boolean {
  const rel = relative(parent, child);
  return !isAbsolute(rel) && rel !== ".." && !rel.startsWith(".." + sep);
}

/** Resolve existing ancestors too, including configured paths through symlinks. */
function filesystemPath(path: string): string {
  if (existsSync(path)) return realpathSync(path);
  return join(filesystemPath(dirname(path)), basename(path));
}

export async function runBuildCmd(argv: string[]): Promise<void> {
  const cwd = parseCwdFlag(argv);
  const config = loadSoraneConfig(cwd);
  const includeDrafts = argv.includes("--drafts");
  const preview = argv.includes("--preview");
  const publicDir = resolve(cwd, config.build.out_dir);
  const previewDir = previewOutputDir(cwd);
  const outDir = preview || includeDrafts ? previewDir : publicDir;
  const cwdReal = realpathSync(cwd);
  const actualPublic = filesystemPath(publicDir);
  const actualPreview = filesystemPath(previewDir);
  const actualOutput = filesystemPath(outDir);
  const inputs = [config.build.content_dir, config.build.static_dir ?? "static"].map((path) =>
    filesystemPath(resolve(cwd, path)),
  );
  if (
    actualOutput === cwdReal ||
    !contains(cwdReal, actualOutput) ||
    contains(actualPublic, actualPreview) ||
    contains(actualPreview, actualPublic) ||
    contains(actualOutput, cwdReal) ||
    inputs.some((path) => contains(actualOutput, path) || contains(path, actualOutput))
  ) {
    throw new Error(`refusing to replace overlapping or external output directory: ${outDir}`);
  }

  mkdirSync(dirname(outDir), { recursive: true });
  const stage = mkdtempSync(join(dirname(outDir), `.${basename(outDir)}-build-`));
  const next = join(stage, "next");
  const previous = join(stage, "previous");
  let preserveStage = false;
  try {
    const result = await runBuild({
      cwd,
      config: { ...config, build: { ...config.build, out_dir: next } },
      skipC2pa: argv.includes("--skip-c2pa"),
      includeDrafts,
      preview,
    });
    const lock = `${outDir}.sorane-publish-lock`;
    mkdirSync(lock);
    try {
      const existing = lstatSync(outDir, { throwIfNoEntry: false });
      if (existing && !existing.isDirectory())
        throw new Error(`output must be a directory: ${outDir}`);
      if (existing) renameSync(outDir, previous);
      try {
        renameSync(next, outDir);
      } catch (error) {
        if (existing) {
          preserveStage = true;
          renameSync(previous, outDir);
          preserveStage = false;
        }
        throw error;
      }
    } finally {
      rmSync(lock, { recursive: true, force: true });
    }
    const secs = (result.durationMs / 1000).toFixed(1);
    process.stdout.write(
      `[sorane] built ${result.pages} page(s) in ${secs}s → ${relative(cwd, outDir) || "."}/\n`,
    );
  } finally {
    if (!preserveStage) rmSync(stage, { recursive: true, force: true });
  }
}
