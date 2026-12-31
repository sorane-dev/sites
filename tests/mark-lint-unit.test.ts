import assert from "node:assert/strict";
import { chmodSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { describe, expect, test } from "./_expect.ts";
import { resolveMarkLintConfig, runMarkLint } from "../packages/core/src/diagrams/mark-lint.ts";

function makeFakeBinary(dir: string, scriptBody: string): string {
  const bin = join(dir, "fake-sorane-render.sh");
  writeFileSync(bin, `#!/usr/bin/env bash\n${scriptBody}\n`, "utf8");
  chmodSync(bin, 0o755);
  return bin;
}

describe("resolveMarkLintConfig", () => {
  test("resolves boolean, object, and disabled shapes", () => {
    expect(resolveMarkLintConfig(undefined)).toEqual({
      enabled: false,
      fail_on_errors: false,
      verify_decisions: false,
    });
    expect(resolveMarkLintConfig(true)).toEqual({
      enabled: true,
      fail_on_errors: false,
      verify_decisions: false,
    });
    expect(
      resolveMarkLintConfig({
        enabled: true,
        profile: "gov-accessible",
        config: "lint.yaml",
        fail_on_errors: true,
        verify_decisions: true,
      }),
    ).toEqual({
      enabled: true,
      profile: "gov-accessible",
      config: "lint.yaml",
      fail_on_errors: true,
      verify_decisions: true,
    });
  });
});

describe("runMarkLint", () => {
  test("parses batch JSON, single-file JSON, decision verification, and fail_on_errors mapping", () => {
    const dir = mkdtempSync(join(tmpdir(), "sorane-mark-lint-unit-"));
    const prevBin = process.env.SORANE_MARKUP_BIN;
    try {
      const docA = join(dir, "a.md");
      const docB = join(dir, "b.md");
      const cfgFile = join(dir, "mark-lint.yaml");
      writeFileSync(docA, "# A\n\n```decision-table\nx\n```\n", "utf8");
      writeFileSync(docB, "# B\n", "utf8");
      writeFileSync(cfgFile, "rules: {}\n", "utf8");

      expect(
        runMarkLint({
          cwd: dir,
          contentDir: dir,
          files: [{ rel: "a.md", abs: docA }],
          config: { enabled: false, fail_on_errors: false, verify_decisions: false },
        }).size,
      ).toBe(0);

      const batchBin = makeFakeBinary(
        dir,
        `if [[ "$*" == *"--verify-decisions-json"* ]]; then
  echo '{"ok":false,"tables":[]}'
else
  printf '{"files":[{"path":"%s","issues":[{"rule":"r1","severity":"error","line":2,"column":1,"message":"err msg"},{"rule":"r2","severity":"info","line":3,"column":1,"message":"ignored"}]}]}\n' "${docA}"
fi`,
      );
      process.env.SORANE_MARKUP_BIN = batchBin;
      const batchRes = runMarkLint({
        cwd: dir,
        contentDir: dir,
        files: [
          { rel: "a.md", abs: docA },
          { rel: "b.md", abs: docB },
        ],
        config: {
          enabled: true,
          profile: "gov-accessible",
          config: "mark-lint.yaml",
          fail_on_errors: true,
          verify_decisions: true,
        },
      });
      const findingsA = batchRes.get("a.md") ?? [];
      expect(findingsA.length).toBe(2);
      expect(findingsA[0]?.severity).toBe("error");
      expect(findingsA[1]?.message).toContain("decision table verification failed");

      const singleBin = makeFakeBinary(
        dir,
        `echo '{"issues":[{"rule":"r3","severity":"error","line":1,"column":4,"message":"warned"}]}'`,
      );
      process.env.SORANE_MARKUP_BIN = singleBin;
      const singleRes = runMarkLint({
        cwd: dir,
        contentDir: dir,
        files: [{ rel: "b.md", abs: docB }],
        config: { enabled: true, fail_on_errors: false, verify_decisions: false },
      });
      expect(singleRes.get("b.md")?.[0]?.severity).toBe("warning");
    } finally {
      if (prevBin === undefined) delete process.env.SORANE_MARKUP_BIN;
      else process.env.SORANE_MARKUP_BIN = prevBin;
      rmSync(dir, { recursive: true, force: true });
    }
  });

  test("fails closed on unsupported profile, empty output, bad JSON, and unexpected JSON shape", () => {
    const dir = mkdtempSync(join(tmpdir(), "sorane-mark-lint-err-"));
    const prevBin = process.env.SORANE_MARKUP_BIN;
    try {
      const doc = join(dir, "a.md");
      writeFileSync(doc, "# A\n\n```feel\n1+1\n```\n", "utf8");

      assert.throws(
        () =>
          runMarkLint({
            cwd: dir,
            contentDir: dir,
            files: [{ rel: "a.md", abs: doc }],
            config: {
              enabled: true,
              profile: "evil" as never,
              fail_on_errors: false,
              verify_decisions: false,
            },
          }),
        /unsupported build\.quality\.mark_lint\.profile/,
      );

      process.env.SORANE_MARKUP_BIN = makeFakeBinary(dir, "echo 'boom' >&2; exit 2");
      assert.throws(
        () =>
          runMarkLint({
            cwd: dir,
            contentDir: dir,
            files: [{ rel: "a.md", abs: doc }],
            config: { enabled: true, fail_on_errors: false, verify_decisions: false },
          }),
        /produced no JSON output: boom/,
      );

      process.env.SORANE_MARKUP_BIN = makeFakeBinary(dir, "echo 'not-json'");
      assert.throws(
        () =>
          runMarkLint({
            cwd: dir,
            contentDir: dir,
            files: [{ rel: "a.md", abs: doc }],
            config: { enabled: true, fail_on_errors: false, verify_decisions: false },
          }),
        /returned invalid JSON/,
      );

      process.env.SORANE_MARKUP_BIN = makeFakeBinary(dir, "echo '{}'");
      assert.throws(
        () =>
          runMarkLint({
            cwd: dir,
            contentDir: dir,
            files: [{ rel: "a.md", abs: doc }],
            config: { enabled: true, fail_on_errors: false, verify_decisions: false },
          }),
        /unexpected JSON shape/,
      );

      process.env.SORANE_MARKUP_BIN = makeFakeBinary(
        dir,
        `if [[ "$*" == *"--verify-decisions-json"* ]]; then echo '{bad'; else echo '{"issues":[]}'; fi`,
      );
      assert.throws(
        () =>
          runMarkLint({
            cwd: dir,
            contentDir: dir,
            files: [{ rel: "a.md", abs: doc }],
            config: { enabled: true, fail_on_errors: false, verify_decisions: true },
          }),
        /verify-decisions returned invalid JSON/,
      );
    } finally {
      if (prevBin === undefined) delete process.env.SORANE_MARKUP_BIN;
      else process.env.SORANE_MARKUP_BIN = prevBin;
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
