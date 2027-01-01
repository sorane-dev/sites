#!/usr/bin/env node
/** Restore the rolling Test report without giving CI permission to write to Git. */
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { writeHistory, type StatsSnapshot } from "./stats-history.ts";

interface Run {
  id: number;
  run_number: number;
  head_sha: string;
  event: string;
  head_branch: string;
  repo: string;
}

export function restoreHistory(
  seed: StatsSnapshot[],
  runs: Run[],
  repository: string,
  runNumber: number,
  download: (id: number) => StatsSnapshot[],
): StatsSnapshot[] {
  const checkpoint = seed.at(-1);
  const pending = runs
    .filter(
      (run) =>
        run.event === "push" &&
        run.head_branch === "main" &&
        run.repo === repository &&
        run.run_number < runNumber,
    )
    .sort((a, b) => b.run_number - a.run_number);
  const boundary = pending.findIndex((run) => String(run.id) === checkpoint?.ci?.runId);
  if (boundary >= 0) pending.length = boundary;

  // Usually the newest report covers all earlier pushes. Overlapping builds
  // can finish out of order, so fetch any missing snapshots individually.
  const snapshots = new Map<string, StatsSnapshot>();
  for (const run of pending) {
    if (snapshots.has(String(run.id))) continue;
    const history = download(run.id);
    const last = history.at(-1);
    if (
      last?.ci?.runId !== String(run.id) ||
      last.ci.event !== "push" ||
      last.commit !== run.head_sha.slice(0, 7) ||
      last.branch !== "main"
    ) {
      throw new Error(`Unexpected project-stats history for Test run ${run.id}`);
    }
    for (const row of history) {
      if (checkpoint && row.at <= checkpoint.at) continue;
      if (!row.ci?.runId || row.ci.event !== "push" || row.branch !== "main") {
        throw new Error(`Unexpected non-main observation in Test run ${run.id}`);
      }
      snapshots.set(row.ci.runId, row);
    }
  }

  // Preserve the older tail carried by the report beyond the API window.
  // Order recent pushes by workflow number, not by artifact upload time.
  const recent: StatsSnapshot[] = [];
  for (const run of pending.reverse()) {
    const id = String(run.id);
    const row = snapshots.get(id);
    if (row) recent.push(row);
    snapshots.delete(id);
  }
  return [...seed, ...snapshots.values(), ...recent];
}

function parseHistory(path: string): StatsSnapshot[] {
  return readFileSync(path, "utf8")
    .trim()
    .split("\n")
    .map((line) => JSON.parse(line));
}

function downloadReport(repository: string, id: number): StatsSnapshot[] {
  const dir = mkdtempSync(join(tmpdir(), "project-stats-"));
  try {
    execFileSync("gh", [
      "run",
      "download",
      String(id),
      "--repo",
      repository,
      "--name",
      "project-stats",
      "--dir",
      dir,
    ]);
    return parseHistory(join(dir, "history.jsonl"));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

async function main(): Promise<void> {
  const repository = process.env.GITHUB_REPOSITORY;
  const runNumber = Number(process.env.GITHUB_RUN_NUMBER);
  if (!repository || !Number.isSafeInteger(runNumber) || runNumber < 1) {
    throw new Error("Expected GITHUB_REPOSITORY and GITHUB_RUN_NUMBER");
  }
  const path = process.argv[2] ?? "stats/history.jsonl";
  const seed = parseHistory(path);
  const api = (url: string, query: string) =>
    JSON.parse(
      execFileSync("gh", ["api", `repos/${repository}/actions/${url}`, "--jq", query], {
        encoding: "utf8",
      }),
    );

  // A matching artifact name alone is not proof of a trusted main push.
  // A failed workflow may still have uploaded a complete stats report.
  const runs: Run[] = api(
    "workflows/test.yml/runs?branch=main&event=push&per_page=100",
    ".workflow_runs | map({id, run_number, head_sha, head_branch, event, repo: .head_repository.full_name})",
  );
  const available = new Set<number>(
    api(
      "artifacts?name=project-stats&per_page=100",
      '.artifacts | map(select(.name == "project-stats" and .expired == false) | .workflow_run.id)',
    ),
  );
  const history = restoreHistory(
    seed,
    runs.filter((run) => available.has(run.id)),
    repository,
    runNumber,
    (id) => downloadReport(repository, id),
  );
  console.log(
    `Restored ${history.length - seed.length} observations after ${seed.length} checked-in entries`,
  );
  await writeHistory(path, history);
}

if (process.argv[1] && resolve(process.argv[1]) === import.meta.filename) {
  await main();
}
