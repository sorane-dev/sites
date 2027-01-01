import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { test, describe } from "node:test";
import * as yaml from "js-yaml";
import { restoreHistory } from "../scripts/restore-stats-history.ts";
import {
  appendHistory,
  readHistory,
  renderTrendMarkdown,
  writeHistory,
  snapshotFromFullStats,
  type StatsSnapshot,
} from "../scripts/stats-history.ts";

const SAMPLE = {
  generatedAt: "2026-06-21T12:00:00.000Z",
  version: "0.2.7",
  git: { branch: "main", commit: "abc1234" },
  packages: {
    files: 10,
    lines: 1000,
    children: [{ name: "@sorane/core", lines: 800 }],
  },
  tests: { testFunctions: 50, lines: 400 },
  e2e: { lines: 20 },
  scripts: { lines: 100 },
  health: { totalLoc: 2000, dependencyCount: 100, todoCount: 0 },
  coverage: { totalPercent: 85.42 },
};

describe("stats-history", () => {
  test("snapshotFromFullStats はコンパクト行に変換する", () => {
    const prevSha = process.env.GITHUB_SHA;
    delete process.env.GITHUB_SHA;
    try {
      const snap = snapshotFromFullStats(SAMPLE);
      assert.equal(snap.commit, "abc1234");
      assert.equal(snap.packagesLines, 1000);
      assert.equal(snap.testFunctions, 50);
      assert.equal(snap.coveragePercent, 85.4);
      assert.equal(snap.workspaces["@sorane/core"], 800);
    } finally {
      if (prevSha !== undefined) process.env.GITHUB_SHA = prevSha;
    }
  });

  test("snapshotFromFullStats は GITHUB_SHA を優先する", () => {
    const prevSha = process.env.GITHUB_SHA;
    process.env.GITHUB_SHA = "fullsha969a819deadbeef";
    try {
      const snap = snapshotFromFullStats(SAMPLE);
      assert.equal(snap.commit, "fullsha");
    } finally {
      if (prevSha !== undefined) process.env.GITHUB_SHA = prevSha;
      else delete process.env.GITHUB_SHA;
    }
  });

  test("appendHistory は同一 commit を重複しない", async () => {
    const dir = mkdtempSync(join(tmpdir(), "sorane-stats-"));
    const path = join(dir, "history.jsonl");
    const snap: StatsSnapshot = {
      at: "2026-06-21T12:00:00.000Z",
      commit: "deadbeef",
      branch: "main",
      version: "0.2.7",
      packagesLines: 100,
      packagesFiles: 5,
      testFunctions: 10,
      testLines: 50,
      implLines: 120,
      totalLoc: 200,
      dependencies: 10,
      todoCount: 0,
      workspaces: {},
    };
    try {
      const first = await appendHistory(path, snap);
      assert.equal(first.appended, true);
      assert.equal(first.total, 1);
      const second = await appendHistory(path, snap);
      assert.equal(second.appended, false);
      assert.equal(second.total, 1);
      const rows = await readHistory(path);
      assert.equal(rows.length, 1);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  test("renderTrendMarkdown は履歴テーブルを出す", () => {
    const md = renderTrendMarkdown([
      {
        at: "2026-06-20T12:00:00.000Z",
        commit: "1111111",
        branch: "main",
        version: "0.2.6",
        packagesLines: 8000,
        packagesFiles: 70,
        testFunctions: 240,
        testLines: 4000,
        implLines: 9000,
        totalLoc: 16000,
        dependencies: 500,
        todoCount: 0,
        workspaces: { "@sorane/core": 5000 },
      },
      {
        at: "2026-06-21T12:00:00.000Z",
        commit: "2222222",
        branch: "main",
        version: "0.2.7",
        packagesLines: 8914,
        packagesFiles: 79,
        testFunctions: 258,
        testLines: 4187,
        implLines: 9842,
        totalLoc: 17426,
        dependencies: 594,
        todoCount: 0,
        coveragePercent: 72.5,
        workspaces: { "@sorane/core": 5891 },
      },
    ]);
    assert.ok(md.includes("## Latest"));
    assert.ok(md.includes("Δ vs previous run"));
    assert.ok(md.includes("`2222222`"));
    assert.ok(md.includes("+914"));
  });
});

describe("Test workflow stats history", () => {
  const repo = "sorane-dev/sites";
  const run = (n: number) => ({
    id: 1000 - n,
    run_number: n,
    head_sha: String(n).padStart(7, "0") + "a".repeat(33),
    event: "push",
    head_branch: "main",
    repo,
  });
  const row = (n: number): StatsSnapshot => ({
    ...snapshotFromFullStats(SAMPLE),
    at: new Date(Date.UTC(2026, 10, n)).toISOString(),
    commit: run(n).head_sha.slice(0, 7),
    ci: { runId: String(run(n).id), event: "push", workflow: "Test" },
  });

  test("runs the stats job read-only on PRs and main without a Git push", () => {
    const path = join(import.meta.dirname, "../.github/workflows/test.yml");
    const workflow = yaml.load(readFileSync(path, "utf8"), { schema: yaml.CORE_SCHEMA }) as {
      jobs: Record<
        string,
        { permissions: Record<string, string>; if?: string; steps: { run?: string }[] }
      >;
    };
    const job = workflow.jobs["project-stats"];
    assert.equal(job.if, undefined);
    assert.deepEqual(job.permissions, { contents: "read", actions: "read" });
    const commands = job.steps.map((s) => s.run).join("\n");
    assert.doesNotMatch(commands, /\bgit\b.*\bpush\b/);
    assert.match(commands, /restore-stats-history\.ts/);
    assert.match(commands, /GITHUB_STEP_SUMMARY/);
  });

  test("the restored history and current snapshot share the 400-entry limit", async () => {
    const dir = mkdtempSync(join(tmpdir(), "sorane-stats-"));
    try {
      const file = join(dir, "history.jsonl");
      const history = Array.from({ length: 405 }, (_, n) => row(n + 1));
      assert.equal(await writeHistory(file, history), 400);
      assert.deepEqual(await readHistory(file), history.slice(-400));
      assert.deepEqual(await appendHistory(file, row(406)), { appended: true, total: 400 });
      assert.deepEqual(await readHistory(file), [...history.slice(-399), row(406)]);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  test("only restores earlier main pushes from the same repository", () => {
    const runs = [
      run(1),
      run(2),
      { ...run(3), event: "pull_request" },
      { ...run(4), head_branch: "other" },
      { ...run(5), repo: "fork/sites" },
      run(6),
      run(7),
      run(8),
    ];
    const result = restoreHistory([row(2)], runs, repo, 7, (id) => {
      assert.equal(id, run(6).id);
      return [row(2), row(6)];
    });
    assert.deepEqual(result, [row(2), row(6)]);
  });

  test("recovers out-of-order uploads once and retains rows beyond the lookup window", () => {
    const calls: number[] = [];
    const result = restoreHistory([row(1)], [run(4), run(3), run(5)], repo, 6, (id) => {
      calls.push(id);
      if (id === run(5).id) return [row(1), row(2), row(3), row(5)];
      return [row(1), row(2), row(3), row(4)];
    });
    assert.deepEqual(calls, [run(5).id, run(4).id]);
    assert.deepEqual(result, [1, 2, 3, 4, 5].map(row));
  });

  test("keeps the checked-in history when no newer artifacts are available", () => {
    const seed = [row(1), row(2)];
    for (const runs of [[], [run(1), run(2)]]) {
      assert.deepEqual(
        restoreHistory(seed, runs, repo, 3, () => assert.fail()),
        seed,
      );
    }
  });

  test("rejects a mismatched report, nested preview or unreadable artifact", () => {
    const restore = (rows: StatsSnapshot[]) =>
      restoreHistory([row(1)], [run(2)], repo, 3, () => rows);
    for (const rows of [
      [],
      [row(1)],
      [{ ...row(2), commit: "fffffff" }],
      [{ ...row(2), branch: "feature" }],
    ]) {
      assert.throws(() => restore(rows), /Unexpected project-stats history/);
    }
    assert.throws(
      () => restore([{ ...row(3), ci: { event: "pull_request" } }, row(2)]),
      /Unexpected non-main/,
    );
    assert.throws(
      () =>
        restoreHistory([row(1)], [run(2)], repo, 3, () => {
          throw new Error("download failed");
        }),
      /download failed/,
    );
  });
});
