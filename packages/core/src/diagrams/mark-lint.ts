import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import type { MarkLintConfig, MarkLintProfile, QualityGateConfig } from "../config/config.ts";
import type { ValidateFinding, ValidateFindingSeverity } from "../validate/validate-site.ts";
import { resolveConfinedProjectFile } from "./compile-native-fences.ts";

export interface ResolvedMarkLintConfig {
  readonly enabled: boolean;
  readonly profile?: MarkLintProfile;
  readonly config?: string;
  readonly fail_on_errors: boolean;
  readonly verify_decisions: boolean;
}

export function resolveMarkLintConfig(
  raw: QualityGateConfig["mark_lint"],
): ResolvedMarkLintConfig {
  if (raw === true) {
    return { enabled: true, fail_on_errors: false, verify_decisions: false };
  }
  if (raw && typeof raw === "object" && !Array.isArray(raw)) {
    return {
      enabled: raw.enabled !== false,
      ...(raw.profile !== undefined ? { profile: raw.profile } : {}),
      ...(raw.config !== undefined ? { config: raw.config } : {}),
      fail_on_errors: raw.fail_on_errors === true,
      verify_decisions: raw.verify_decisions === true,
    };
  }
  return { enabled: false, fail_on_errors: false, verify_decisions: false };
}

interface MarkLintIssue {
  readonly rule: string;
  readonly severity: string;
  readonly line: number;
  readonly column: number;
  readonly message: string;
}

interface MarkLintReport {
  readonly issues?: readonly MarkLintIssue[];
}

interface MarkBatchLintFile extends MarkLintReport {
  readonly path: string;
}

interface MarkBatchLintOutput {
  readonly files?: readonly MarkBatchLintFile[];
}

const DECISION_FENCE_RE = /^(?:`{3,}|~{3,})(?:decision-table|feel|dmn)\b/m;

function mapIssue(
  issue: MarkLintIssue,
  failOnErrors: boolean,
): ValidateFinding | undefined {
  if (issue.severity === "info") return undefined;
  const severity: ValidateFindingSeverity =
    issue.severity === "error" && failOnErrors ? "error" : "warning";
  return {
    severity,
    category: "mark",
    message: `[sorane-mark/${issue.rule}] ${issue.message} (line ${issue.line}:${issue.column})`,
  };
}

function normalizePathKey(p: string): string {
  return resolve(p).replace(/\\/g, "/");
}

function appendFindings(
  target: Map<string, ValidateFinding[]>,
  rel: string,
  items: readonly ValidateFinding[],
): void {
  if (items.length === 0) return;
  const existing = target.get(rel);
  if (existing) existing.push(...items);
  else target.set(rel, [...items]);
}

export function runMarkLint(opts: {
  readonly cwd: string;
  readonly contentDir: string;
  readonly files: readonly { readonly rel: string; readonly abs: string }[];
  readonly config: ResolvedMarkLintConfig;
}): ReadonlyMap<string, readonly ValidateFinding[]> {
  const results = new Map<string, ValidateFinding[]>();
  if (!opts.config.enabled || opts.files.length === 0) return results;

  const ALLOWED_LINT_PROFILES = new Set(["gov-accessible", "agent-skill", "madr", "standards"]);
  const binary = process.env.SORANE_MARKUP_BIN || "sorane-render";
  const args: string[] = ["--no-config", "--lint-json"];
  if (opts.config.profile) {
    if (!ALLOWED_LINT_PROFILES.has(opts.config.profile)) {
      throw new Error(`unsupported build.quality.mark_lint.profile: ${opts.config.profile}`);
    }
    args.push("--lint-profile", opts.config.profile);
  }
  if (opts.config.config) {
    args.push(
      "--lint-config",
      resolveConfinedProjectFile(opts.cwd, opts.config.config, "build.quality.mark_lint.config"),
    );
  }
  args.push("--", ...opts.files.map((f) => f.abs));

  const proc = spawnSync(binary, args, {
    encoding: "utf8",
    maxBuffer: 16 * 1024 * 1024,
    timeout: 30_000,
    windowsHide: true,
  });
  if (proc.error) {
    throw new Error(`sorane-render lint failed: ${proc.error.message}`, { cause: proc.error });
  }
  const stdout = (proc.stdout ?? "").trim();
  if (!stdout) {
    const stderr = (proc.stderr ?? "").trim();
    throw new Error(
      stderr
        ? `sorane-render lint produced no JSON output: ${stderr}`
        : `sorane-render lint exited with status ${proc.status ?? "unknown"} and no JSON output`,
    );
  }

  let parsed: MarkBatchLintOutput & MarkLintReport;
  try {
    parsed = JSON.parse(stdout) as MarkBatchLintOutput & MarkLintReport;
  } catch (err) {
    throw new Error(
      `sorane-render lint returned invalid JSON: ${err instanceof Error ? err.message : String(err)}`,
      { cause: err },
    );
  }

  const byAbs = new Map<string, string>();
  const byRel = new Map<string, string>();
  for (const file of opts.files) {
    byAbs.set(normalizePathKey(file.abs), file.rel);
    byRel.set(file.rel.replace(/\\/g, "/"), file.rel);
  }

  if (Array.isArray(parsed.files)) {
    for (const entry of parsed.files as readonly MarkBatchLintFile[]) {
      const normalized = entry.path.replace(/\\/g, "/");
      const rel =
        byAbs.get(normalizePathKey(entry.path)) ??
        byRel.get(normalized) ??
        entry.path;
      const issues: readonly MarkLintIssue[] = entry.issues ?? [];
      const mapped = issues
        .map((issue) => mapIssue(issue, opts.config.fail_on_errors))
        .filter((f): f is ValidateFinding => f !== undefined);
      appendFindings(results, rel, mapped);
    }
  } else if (Array.isArray(parsed.issues)) {
    const rel = opts.files[0]!.rel;
    const issues: readonly MarkLintIssue[] = parsed.issues;
    const mapped = issues
      .map((issue) => mapIssue(issue, opts.config.fail_on_errors))
      .filter((f): f is ValidateFinding => f !== undefined);
    appendFindings(results, rel, mapped);
  } else {
    throw new Error("sorane-render lint returned an unexpected JSON shape");
  }

  if (opts.config.verify_decisions) {
    for (const file of opts.files) {
      const source = readFileSync(file.abs, "utf8");
      if (!DECISION_FENCE_RE.test(source)) continue;
      const dProc = spawnSync(binary, ["--no-config", "--verify-decisions-json", file.abs], {
        encoding: "utf8",
        maxBuffer: 8 * 1024 * 1024,
        timeout: 15_000,
        windowsHide: true,
      });
      if (dProc.error) {
        throw new Error(`sorane-render verify-decisions failed: ${dProc.error.message}`, {
          cause: dProc.error,
        });
      }
      const dOut = (dProc.stdout ?? "").trim();
      if (!dOut) continue;
      let dReport: { ok?: boolean; tables?: unknown[] };
      try {
        dReport = JSON.parse(dOut) as { ok?: boolean; tables?: unknown[] };
      } catch (err) {
        throw new Error(
          `sorane-render verify-decisions returned invalid JSON for ${file.rel}: ${
            err instanceof Error ? err.message : String(err)
          }`,
          { cause: err },
        );
      }
      if (dReport.ok === false) {
        appendFindings(results, file.rel, [
          {
            severity: opts.config.fail_on_errors ? "error" : "warning",
            category: "mark",
            message: `[sorane-mark/decision-table] decision table verification failed`,
          },
        ]);
      }
    }
  }

  return results;
}

export type { MarkLintConfig, MarkLintProfile };
