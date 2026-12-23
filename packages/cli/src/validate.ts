import { validateSiteContent, type MarkLintConfig, type MarkLintProfile } from "@sorane/core";
import { loadSoraneConfig, parseCwdFlag } from "./config-load.ts";

function parseMarkLintProfile(argv: string[]): MarkLintProfile | undefined {
  const i = argv.indexOf("--mark-lint-profile");
  if (i < 0 || !argv[i + 1]) return undefined;
  const val = argv[i + 1]!.trim();
  if (val === "gov-accessible" || val === "agent-skill" || val === "madr" || val === "standards") {
    return val;
  }
  throw new Error(
    `unsupported mark lint profile: ${val} (supported: gov-accessible, agent-skill, madr, standards)`,
  );
}

function parseValidateArgs(argv: string[]): {
  cwd: string;
  json: boolean;
  markLint?: boolean | MarkLintConfig;
} {
  const profile = parseMarkLintProfile(argv);
  const flagEnabled = argv.includes("--mark-lint");
  const markLint: boolean | MarkLintConfig | undefined =
    profile !== undefined
      ? { enabled: true, profile }
      : flagEnabled
        ? true
        : undefined;
  return {
    cwd: parseCwdFlag(argv),
    json: argv.includes("--json"),
    ...(markLint !== undefined ? { markLint } : {}),
  };
}

function writeHumanReport(report: ReturnType<typeof validateSiteContent>): void {
  for (const file of report.files) {
    for (const f of file.findings) {
      const label = f.severity === "error" ? "" : "warning: ";
      process.stderr.write(`[sorane] ${file.file}: ${label}${f.message}\n`);
    }
  }
  if (report.ok) {
    process.stdout.write("[sorane] all concepts valid\n");
    if (report.warning_count > 0) {
      process.stderr.write(`[sorane] ${report.warning_count} warning(s)\n`);
    }
  }
}

export async function runValidateCmd(argv: string[]): Promise<void> {
  const { cwd, json, markLint } = parseValidateArgs(argv);
  const config = loadSoraneConfig(cwd);
  const report = validateSiteContent(cwd, config, markLint !== undefined ? { markLint } : undefined);

  if (json) {
    process.stdout.write(JSON.stringify(report, null, 2) + "\n");
  } else {
    writeHumanReport(report);
  }

  if (!report.ok) {
    throw new Error(`${report.error_count} validation error(s)`);
  }
}