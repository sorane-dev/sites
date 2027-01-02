import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { mergeConfig, type MergeConfigInput } from "@sorane/core";

test("@sorane/core exports MergeConfigInput", () => {
  const input: MergeConfigInput = {
    site: {
      title: "Exports test",
      description: "Exports test description",
      base_url: "https://example.test",
      lang: "en",
    },
  };
  const resolved = mergeConfig(input);
  assert.equal(resolved.site.title, "Exports test");
});

test("@sorane/search exports browser assets", async () => {
  const specifiers = [
    "@sorane/search/assets/webmcp.mjs",
    "@sorane/search/assets/ai-answer.mjs",
    "@sorane/search/assets/search.mjs",
    "@sorane/search/assets/webmcp.css",
  ] as const;

  const resolvedUrls = new Map<string, string>();
  for (const specifier of specifiers) {
    const resolved = import.meta.resolve(specifier);
    assert.equal(
      existsSync(fileURLToPath(resolved)),
      true,
      `Expected exported asset to exist: ${specifier}`,
    );
    resolvedUrls.set(specifier, resolved);
  }

  const webmcp = await import(resolvedUrls.get("@sorane/search/assets/webmcp.mjs")!);
  assert.equal(typeof webmcp.registerSearchTool, "function");

  const aiAnswer = await import(resolvedUrls.get("@sorane/search/assets/ai-answer.mjs")!);
  assert.equal(typeof aiAnswer.setupAiAnswer, "function");
});
