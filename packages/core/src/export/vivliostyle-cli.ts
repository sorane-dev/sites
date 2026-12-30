import { execFileSync, spawnSync } from "node:child_process";
import { mkdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, isAbsolute, resolve } from "node:path";

const NPX_VIVLIOSTYLE_PACKAGE = "@vivliostyle/cli@11.0.2";
const PROBE_TIMEOUT_MS = 15_000;
const BUILD_TIMEOUT_MS = 120_000;

export type VivliostyleInvocation =
  | { readonly kind: "direct"; readonly binary: string }
  | { readonly kind: "npx" };

function npxFallbackOptedIn(): boolean {
  return process.env.SORANE_ALLOW_NPX_VIVLIOSTYLE === "1";
}

function safeHtmlArg(htmlPath: string): string {
  if (isAbsolute(htmlPath)) return htmlPath;
  if (htmlPath.startsWith("./") || htmlPath.startsWith("../")) return htmlPath;
  return `./${htmlPath}`;
}

export function resolveVivliostyleBinary(): string {
  return process.env.VIVLIOSTYLE?.trim() || "vivliostyle";
}

function directVivliostyleAvailable(binary: string): boolean {
  const result = spawnSync(binary, ["--version"], {
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
    timeout: PROBE_TIMEOUT_MS,
  });
  return result.status === 0;
}

function npxVivliostyleAvailable(): boolean {
  if (!npxFallbackOptedIn()) return false;
  const result = spawnSync(
    "npx",
    ["--yes", NPX_VIVLIOSTYLE_PACKAGE, "--version"],
    {
      cwd: tmpdir(),
      encoding: "utf8",
      stdio: ["ignore", "pipe", "pipe"],
      timeout: PROBE_TIMEOUT_MS,
    },
  );
  return result.status === 0;
}

/** `vivliostyle` on PATH、`VIVLIOSTYLE`、または明示許可時（SORANE_ALLOW_NPX_VIVLIOSTYLE=1）の `npx @vivliostyle/cli` が使えるか。 */
export function vivliostyleCliAvailable(): boolean {
  const env = process.env.VIVLIOSTYLE?.trim();
  if (env && directVivliostyleAvailable(env)) return true;
  if (directVivliostyleAvailable("vivliostyle")) return true;
  return npxVivliostyleAvailable();
}

/** 実際に起動する Vivliostyle コマンド（直接バイナリ、明示許可時のみ npx フォールバック）。 */
export function resolveVivliostyleInvocation(): VivliostyleInvocation {
  const env = process.env.VIVLIOSTYLE?.trim();
  if (env && directVivliostyleAvailable(env)) {
    return { kind: "direct", binary: env };
  }
  if (directVivliostyleAvailable("vivliostyle")) {
    return { kind: "direct", binary: "vivliostyle" };
  }
  if (npxFallbackOptedIn()) {
    return { kind: "npx" };
  }
  return { kind: "direct", binary: resolveVivliostyleBinary() };
}

export interface VivliostyleHtmlToPdfOptions {
  readonly cwd: string;
  readonly invocation?: VivliostyleInvocation;
}

/** ビルド済み HTML を Vivliostyle CLI で PDF に変換する。 */
export function vivliostyleHtmlToPdf(
  htmlPath: string,
  outPath: string,
  opts: VivliostyleHtmlToPdfOptions,
): void {
  const absOut = resolve(opts.cwd, outPath);
  mkdirSync(dirname(absOut), { recursive: true });
  const invocation = opts.invocation ?? resolveVivliostyleInvocation();
  try {
    if (invocation.kind === "direct") {
      const buildArgs = ["build", safeHtmlArg(htmlPath), "-o", absOut];
      execFileSync(invocation.binary, buildArgs, {
        cwd: opts.cwd,
        stdio: ["ignore", "pipe", "pipe"],
        timeout: BUILD_TIMEOUT_MS,
      });
      return;
    }
    const absHtml = resolve(opts.cwd, htmlPath);
    // Run npx from tmpdir() so an untrusted site repository's .npmrc cannot hijack package resolution.
    execFileSync(
      "npx",
      ["--yes", NPX_VIVLIOSTYLE_PACKAGE, "build", absHtml, "-o", absOut],
      {
        cwd: tmpdir(),
        stdio: ["ignore", "pipe", "pipe"],
        timeout: BUILD_TIMEOUT_MS,
      },
    );
  } catch (err) {
    const detail =
      err instanceof Error &&
      "stderr" in err &&
      Buffer.isBuffer((err as NodeJS.ErrnoException & { stderr?: Buffer }).stderr)
        ? (err as NodeJS.ErrnoException & { stderr: Buffer }).stderr.toString("utf8").trim()
        : "";
    const hint =
      invocation.kind === "direct"
        ? `${invocation.binary} (or set SORANE_ALLOW_NPX_VIVLIOSTYLE=1)`
        : `npx ${NPX_VIVLIOSTYLE_PACKAGE}`;
    throw new Error(
      detail.length > 0
        ? `vivliostyle failed: ${detail}`
        : `vivliostyle failed (is '${hint}' available?)`,
    );
  }
}