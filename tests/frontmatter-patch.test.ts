import { describe, expect, test } from "./_expect.ts";
import {
  patchFrontmatterActorEvent,
  patchFrontmatterBlock,
  patchFrontmatterScalar,
} from "../packages/okf/src/frontmatter-patch.ts";

describe("patchFrontmatterScalar", () => {
  test("updates existing scalar in place while preserving comments, quotes, and ordering", () => {
    const raw = [
      "# header comment",
      "type: article",
      "title: Old Title # keep trailing comment",
      "tags:",
      "  - okf",
      "  - security",
    ].join("\n");
    const patched = patchFrontmatterScalar(raw, "title", "New Title");
    expect(patched).not.toBe(null);
    expect(patched!).toContain("# header comment");
    expect(patched!).toContain("title: New Title # keep trailing comment");
    expect(patched!).toContain("  - okf");
  });

  test("handles quoted values containing # and escaped quotes", () => {
    const rawSingle = "title: 'it''s #1' # comment\ntype: article\n";
    const patchedSingle = patchFrontmatterScalar(rawSingle, "title", "Updated");
    expect(patchedSingle).toContain("title: Updated # comment");

    const rawDouble = 'title: "say \\"hi\\" #1" # note\ntype: article\n';
    const patchedDouble = patchFrontmatterScalar(rawDouble, "title", "Clean");
    expect(patchedDouble).toContain("title: Clean # note");
  });

  test("appends missing scalar using existing CRLF or LF line endings", () => {
    const lf = "type: article\ntitle: Hello";
    expect(patchFrontmatterScalar(lf, "status", "stable")).toBe(
      "type: article\ntitle: Hello\nstatus: stable",
    );

    const crlf = "type: article\r\ntitle: Hello";
    expect(patchFrontmatterScalar(crlf, "status", "draft")).toBe(
      "type: article\r\ntitle: Hello\r\nstatus: draft",
    );

    const emptyValue = "type: article\nstatus:\n";
    const patchedEmpty = patchFrontmatterScalar(emptyValue, "status", "stable");
    expect(patchedEmpty).toContain("status: stable");
  });

  test("returns null for invalid keys, prototype keys, invalid YAML, or block scalars/anchors", () => {
    expect(patchFrontmatterScalar("type: article", "__proto__", "x")).toBe(null);
    expect(patchFrontmatterScalar("type: article", "constructor", "x")).toBe(null);
    expect(patchFrontmatterScalar("type: article", "bad key", "x")).toBe(null);
    expect(patchFrontmatterScalar("- list-not-map", "title", "x")).toBe(null);
    expect(patchFrontmatterScalar(":\n  - [unclosed", "title", "x")).toBe(null);
    expect(patchFrontmatterScalar("title: |\n  multiline\n", "title", "x")).toBe(null);
    expect(patchFrontmatterScalar("title: >\n  folded\n", "title", "x")).toBe(null);
    expect(patchFrontmatterScalar("title: &ref hello\n", "title", "x")).toBe(null);
    expect(patchFrontmatterScalar("title: !!str hello\n", "title", "x")).toBe(null);
  });
});

describe("patchFrontmatterActorEvent", () => {
  test("appends and updates inline and block-mapping actor events", () => {
    const base = "type: article\ntitle: Doc\n";
    const added = patchFrontmatterActorEvent(base, "verified", {
      by: "human:alice",
      at: "2026-12-30T00:00:00Z",
    });
    expect(added).not.toBe(null);
    expect(added!).toContain("verified: { by: ");
    expect(added!).toContain("human:alice");
    expect(added!).toContain("2026-12-30T00:00:00Z");

    const crlfBase = "type: article\r\ntitle: Doc";
    const addedCrlf = patchFrontmatterActorEvent(crlfBase, "generated", {
      by: "process:ci",
      at: "2026-12-30",
    });
    expect(addedCrlf).not.toBe(null);
    expect(addedCrlf!).toContain("\r\ngenerated: { by: ");

    const blockExisting = [
      "type: article",
      "verified:",
      "  by: human:old",
      "  at: 2026-01-01",
      "title: Keep",
    ].join("\n");
    const replaced = patchFrontmatterActorEvent(blockExisting, "verified", {
      by: "human:bob",
      at: "2026-12-30",
    });
    expect(replaced).not.toBe(null);
    expect(replaced!).toContain("human:bob");
    expect(replaced!).toContain("title: Keep");
    expect(replaced!).not.toContain("human:old");

    const inlineExisting = 'type: article\r\nverified: { by: "human:a", at: "2026-01-01" }\r\n';
    const replacedInline = patchFrontmatterActorEvent(inlineExisting, "verified", {
      by: "human:c",
      at: "2026-12-30",
    });
    expect(replacedInline).not.toBe(null);
    expect(replacedInline!).toContain("human:c");
    expect(replacedInline!).toContain("\r\n");
  });

  test("rejects unsafe keys and non-mapping YAML", () => {
    expect(
      patchFrontmatterActorEvent("type: article", "prototype", { by: "a", at: "2026-01-01" }),
    ).toBe(null);
    expect(patchFrontmatterActorEvent("type: article", "1bad", { by: "a", at: "2026-01-01" })).toBe(
      null,
    );
    expect(patchFrontmatterActorEvent("- item", "verified", { by: "a", at: "2026-01-01" })).toBe(
      null,
    );
  });
});

describe("patchFrontmatterBlock", () => {
  test("appends, replaces, and removes a structured YAML block while preserving comments and untouched keys", () => {
    const raw = [
      "# Managed document",
      "type: article",
      "title: Security Guidelines # keep comment",
      "x-ibis-format: document",
      "publication:",
      "  code: SORANE-SEC-GL",
      "  version: 0.1.0-draft",
      "  status: draft",
      "tags:",
      "  - security",
    ].join("\n");

    const updated = patchFrontmatterBlock(raw, "publication", {
      code: "SORANE-SEC-GL",
      version: "1.0.0",
      status: "stable",
      tlp: "CLEAR",
    });
    expect(updated).not.toBe(null);
    expect(updated!).toContain("# Managed document");
    expect(updated!).toContain("title: Security Guidelines # keep comment");
    expect(updated!).toContain("x-ibis-format: document");
    expect(updated!).toContain("version: 1.0.0");
    expect(updated!).toContain("tlp: CLEAR");
    expect(updated!).toContain("tags:\n  - security");

    const removed = patchFrontmatterBlock(updated!, "publication", undefined);
    expect(removed).not.toBe(null);
    expect(removed!).not.toContain("SORANE-SEC-GL");
    expect(removed!).toContain("# Managed document");
    expect(removed!).toContain("tags:\n  - security");

    const appended = patchFrontmatterBlock("type: article\ntitle: Manual\n", "publication", {
      code: "SORANE-MAN",
      version: "0.2.0",
    });
    expect(appended).not.toBe(null);
    expect(appended!).toContain("code: SORANE-MAN");
    expect(appended!).toContain("title: Manual");

    // Removing a key that doesn't exist is a no-op
    expect(patchFrontmatterBlock("type: article\n", "publication", undefined)).toBe(
      "type: article\n",
    );
  });

  test("rejects unsafe keys and non-mapping YAML", () => {
    expect(patchFrontmatterBlock("type: article", "__proto__", { a: 1 })).toBe(null);
    expect(patchFrontmatterBlock("type: article", "bad key", { a: 1 })).toBe(null);
    expect(patchFrontmatterBlock("- not-a-map", "publication", { a: 1 })).toBe(null);
  });
});
