import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { copyFileSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import {
  checkCbomCompliance,
  scanCryptoUsageInFiles,
} from "../scripts/cbom-check.ts";

test("cbom-check passes against cbom.json", () => {
  const result = spawnSync("node", ["scripts/cbom-check.ts"], {
    cwd: new URL("..", import.meta.url).pathname,
    encoding: "utf8",
  });
  assert.equal(
    result.status,
    0,
    `cbom-check failed:\n${result.stdout}\n${result.stderr}`,
  );
  assert.match(result.stdout, /cbom-check: ok/);
});

test("cbom-check catches unexempted banned hash and drifted website cbom", () => {
  const findings = scanCryptoUsageInFiles([
    { relPath: "packages/core/src/example.ts", content: `createHash("md5")` },
  ]);
  assert.deepEqual(findings.hashes, [
    { algo: "md5", file: "packages/core/src/example.ts" },
  ]);

  const dir = mkdtempSync(join(tmpdir(), "sorane-cbom-test-"));
  try {
    const root = new URL("..", import.meta.url).pathname;
    copyFileSync(join(root, "cbom.json"), join(dir, "cbom.json"));
    mkdirSync(join(dir, "packages/core/src"), { recursive: true });
    writeFileSync(
      join(dir, "packages/core/src/bad.ts"),
      `import { createHash } from "node:crypto";\nexport const h = createHash("sha1");\n`,
    );
    const errors = checkCbomCompliance(dir);
    assert.ok(errors.some((e) => e.includes("banned hash 'sha1'") && e.includes("packages/core/src/bad.ts")));

    rmSync(join(dir, "packages/core/src/bad.ts"));
    mkdirSync(join(dir, "packages/core/assets/demo"), { recursive: true });
    writeFileSync(
      join(dir, "packages/core/assets/demo/bad.mjs"),
      `export const h = (b) => subtle.digest("SHA-1", b);\n`,
    );
    const assetErrors = checkCbomCompliance(dir);
    assert.ok(
      assetErrors.some(
        (e) => e.includes("banned hash 'sha1'") && e.includes("packages/core/assets/demo/bad.mjs"),
      ),
    );

    rmSync(join(dir, "packages/core/assets/demo/bad.mjs"));
    mkdirSync(join(dir, "website/static"), { recursive: true });
    writeFileSync(join(dir, "website/static/cbom.json"), JSON.stringify({ components: [] }));
    const driftErrors = checkCbomCompliance(dir);
    assert.ok(driftErrors.some((e) => e.includes("drifted")));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});