import { execFileSync } from "node:child_process";

export interface AiMarkdownExportOptions {
  readonly keepFrontMatter?: boolean;
  readonly expandFences?: boolean;
  readonly keepLayoutContainers?: boolean;
}

/** Export Markdown via `sorane-render --no-config --ai-markdown -`. */
export function exportAiMarkdownSync(
  markdown: string,
  opts: AiMarkdownExportOptions = {},
): string {
  const binary = process.env.SORANE_MARKUP_BIN || "sorane-render";
  const args: string[] = ["--no-config", "--ai-markdown"];
  if (opts.keepFrontMatter) args.push("--keep-front-matter");
  if (opts.expandFences === false) args.push("--no-expand-fences");
  if (opts.keepLayoutContainers) args.push("--keep-layout-containers");
  args.push("-");

  try {
    return execFileSync(binary, args, {
      input: markdown,
      encoding: "utf8",
      timeout: 15_000,
      maxBuffer: 8 * 1024 * 1024,
      windowsHide: true,
    });
  } catch (err) {
    const detail =
      err instanceof Error &&
      "stderr" in err &&
      Buffer.isBuffer((err as NodeJS.ErrnoException & { stderr?: Buffer }).stderr)
        ? (err as NodeJS.ErrnoException & { stderr: Buffer }).stderr.toString("utf8").trim()
        : "";
    throw new Error(
      detail.length > 0
        ? `sorane-render --ai-markdown failed: ${detail}`
        : `sorane-render --ai-markdown failed: ${err instanceof Error ? err.message : String(err)}`,
      { cause: err },
    );
  }
}
