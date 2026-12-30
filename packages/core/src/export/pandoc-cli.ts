import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import type { Doc } from "../ast/pandoc-types.ts";

export function resolvePandocBinary(): string {
  return process.env.PANDOC?.trim() || "pandoc";
}

export function pandocCliAvailable(binary = resolvePandocBinary()): boolean {
  try {
    execFileSync(binary, ["--version"], { stdio: "ignore", timeout: 10_000 });
    return true;
  } catch {
    return false;
  }
}

/** Pandoc JSON AST を docx に変換する（`pandoc` CLI 必須、`--sandbox` 有効）。 */
export function pandocJsonToDocx(
  doc: Doc,
  outPath: string,
  binary = resolvePandocBinary(),
): void {
  const outAbs = resolve(outPath);
  mkdirSync(dirname(outAbs), { recursive: true });
  const tmpDir = mkdtempSync(join(tmpdir(), "sorane-pandoc-"));
  const jsonPath = join(tmpDir, "doc.pandoc.json");
  writeFileSync(jsonPath, JSON.stringify(doc), { encoding: "utf8", mode: 0o600 });
  try {
    execFileSync(binary, ["--sandbox", "-f", "json", "-t", "docx", "-o", outAbs, "--", jsonPath], {
      stdio: ["ignore", "pipe", "pipe"],
      timeout: 60_000,
    });
  } catch (err) {
    const detail =
      err instanceof Error && "stderr" in err && Buffer.isBuffer((err as NodeJS.ErrnoException & { stderr?: Buffer }).stderr)
        ? (err as NodeJS.ErrnoException & { stderr: Buffer }).stderr.toString("utf8").trim()
        : "";
    throw new Error(
      detail.length > 0
        ? `pandoc failed: ${detail}`
        : `pandoc failed (is '${binary}' installed?)`,
    );
  } finally {
    rmSync(tmpDir, { recursive: true, force: true });
  }
}