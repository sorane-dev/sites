import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync, symlinkSync, writeFileSync, renameSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
// @ts-expect-error Standalone Node module shared with non-TypeScript sites.
import { artifactDigest } from "../scripts/artifact-digest.mjs";

test("release tree binds file names and bytes independently of creation order", async (t) => {
  const dir = mkdtempSync(join(tmpdir(), "digest-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  await assert.rejects(artifactDigest(dir), /Empty/);
  const a = join(dir, "a");
  const b = join(dir, "b");
  writeFileSync(b, "B");
  writeFileSync(a, "A");
  const initial = await artifactDigest(dir);
  assert.equal(initial.files, 2);
  rmSync(b);
  writeFileSync(b, "B");
  assert.deepEqual(await artifactDigest(dir), initial);
  writeFileSync(a, "C");
  assert.notEqual((await artifactDigest(dir)).sha256, initial.sha256);
  writeFileSync(a, "A");
  renameSync(a, join(dir, "c"));
  assert.notEqual((await artifactDigest(dir)).sha256, initial.sha256);
  symlinkSync(b, a);
  await assert.rejects(artifactDigest(dir), /regular/);
});
