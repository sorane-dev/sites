import { startPreviewServer } from "@sorane/core";
import { previewOutputDir, runBuildCmd } from "./build.ts";
import { parseCwdFlag } from "./config-load.ts";
import { runWatchCmd } from "./watch.ts";

export function parsePortFlag(argv: string[]): number | undefined {
  const i = argv.indexOf("--port");
  if (i < 0 || i + 1 >= argv.length) return undefined;
  const n = Number.parseInt(argv[i + 1]!, 10);
  return Number.isFinite(n) && n > 0 ? n : undefined;
}

export function previewBuildArgv(cwd: string, clean: boolean): string[] {
  const args = ["--cwd", cwd, "--drafts", "--preview"];
  if (clean) args.push("--clean");
  return args;
}

export async function runPreviewCmd(argv: string[]): Promise<void> {
  const cwd = parseCwdFlag(argv);
  const port = parsePortFlag(argv) ?? 4321;
  const withWatch = argv.includes("--watch");
  const outDir = previewOutputDir(cwd);

  await runBuildCmd(previewBuildArgv(cwd, true));

  startPreviewServer(outDir, port, (url) => {
    process.stdout.write(`[sorane] preview at ${url}\n`);
    process.stdout.write("[sorane] Ctrl+C to stop\n");
  });

  if (withWatch) {
    await runWatchCmd(previewBuildArgv(cwd, false));
  } else {
    await new Promise<void>(() => {});
  }
}
