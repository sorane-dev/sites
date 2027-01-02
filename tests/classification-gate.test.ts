import assert from "node:assert/strict";
import { test } from "node:test";
import {
  isPubliclyReleasable,
  resolveClassification,
  stripInternalAndRedacted,
} from "../packages/core/src/security/classification-gate.ts";

test("strict mode treats unclassified as CONFIDENTIAL and allows only PUBLIC/TLP:CLEAR/公開", () => {
  assert.equal(resolveClassification(undefined), null);
  assert.equal(isPubliclyReleasable(undefined, true), false);
  assert.equal(isPubliclyReleasable({}, true), false);
  assert.equal(isPubliclyReleasable({ classification: "CONFIDENTIAL" }, true), false);
  assert.equal(isPubliclyReleasable({ tlp: "TLP:AMBER" }, true), false);
  assert.equal(isPubliclyReleasable({ tlp: "TLP:CLEAR" }, true), true);
  assert.equal(isPubliclyReleasable({ classification: "PUBLIC" }, true), true);
  assert.equal(isPubliclyReleasable({ 機密区分: "公開" }, true), true);
});

test("stripInternalAndRedacted removes internal-only blocks and redacted secrets with zero leak", () => {
  const input = [
    "# Guide",
    ":::internal-only",
    "SUPER_SECRET_INTERNAL",
    ":::",
    "Contact: [redacted: alice@secret.invalid] and [REDACTED].",
    "```md",
    ":::internal-only",
    "code example preserved",
    ":::",
    "```",
    "Public footer.",
  ].join("\n");
  const out = stripInternalAndRedacted(input);
  assert.ok(!out.includes("SUPER_SECRET_INTERNAL"));
  assert.ok(!out.includes("alice@secret.invalid"));
  assert.ok(out.includes("[REDACTED]"));
  assert.ok(out.includes("code example preserved"));
  assert.ok(out.includes("Public footer."));
});
