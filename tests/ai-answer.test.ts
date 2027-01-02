import assert from "node:assert/strict";
import test from "node:test";
import { resolveAiAnswerConfig } from "../packages/core/src/config/config.ts";
import { buildSearchMount } from "../packages/core/src/render/ssg.ts";
import {
  answerFromSources,
  buildGroundedPrompt,
  checkPromptAvailability,
  extractSearchKeywords,
  promptModelOptions,
  shouldExpandQuery,
  // @ts-expect-error untyped browser ESM asset
} from "../packages/search/assets/ai-answer.mjs";

test("resolveAiAnswerConfig handles booleans, objects, defaults, and clamping", () => {
  for (const raw of [false, undefined, null]) {
    assert.deepEqual(resolveAiAnswerConfig(raw as any), {
      enabled: false,
      max_sources: 5,
      query_expansion: true,
    });
  }
  assert.deepEqual(resolveAiAnswerConfig(true), {
    enabled: true,
    max_sources: 5,
    query_expansion: true,
  });
  assert.deepEqual(
    resolveAiAnswerConfig({ enabled: true, max_sources: 99, query_expansion: false }),
    {
      enabled: true,
      max_sources: 10,
      query_expansion: false,
    },
  );
  assert.deepEqual(resolveAiAnswerConfig({ max_sources: 0 }), {
    enabled: true,
    max_sources: 1,
    query_expansion: true,
  });
  assert.deepEqual(resolveAiAnswerConfig({ enabled: false, max_sources: 3 }), {
    enabled: false,
    max_sources: 3,
    query_expansion: true,
  });
});

test("buildSearchMount emits AI container only on page variant when opted in", () => {
  const defaultHtml = buildSearchMount("./", { lang: "ja" });
  assert.ok(!defaultHtml.includes("data-ai-answer"));
  assert.ok(!defaultHtml.includes("data-search-ai"));

  const pageHtml = buildSearchMount("./", {
    lang: "ja",
    aiAnswer: { enabled: true, max_sources: 3, query_expansion: false },
  });
  assert.ok(pageHtml.includes('data-ai-answer="true"'));
  assert.ok(pageHtml.includes('data-ai-max-sources="3"'));
  assert.ok(pageHtml.includes('data-ai-query-expansion="false"'));
  assert.ok(pageHtml.includes("data-search-ai hidden"));

  const headerHtml = buildSearchMount("./", {
    variant: "header",
    lang: "ja",
    aiAnswer: true,
  });
  assert.ok(!headerHtml.includes("data-ai-answer"));
  assert.ok(!headerHtml.includes("data-search-ai"));
});

test("promptModelOptions, shouldExpandQuery, and buildGroundedPrompt format inputs", () => {
  assert.deepEqual(promptModelOptions("ja"), {
    expectedInputs: [{ type: "text", languages: ["ja"] }],
    expectedOutputs: [{ type: "text", languages: ["ja"] }],
  });
  assert.deepEqual(promptModelOptions("en-US"), {
    expectedInputs: [{ type: "text", languages: ["en"] }],
    expectedOutputs: [{ type: "text", languages: ["en"] }],
  });

  assert.equal(shouldExpandQuery("DX", []), false);
  assert.equal(shouldExpandQuery("検索の契約について教えて", [{}, {}]), false);
  assert.equal(shouldExpandQuery("検索の契約について教えて", []), true);
  assert.equal(shouldExpandQuery("how do I search this site?", [{ title: "One" }]), true);

  const prompt = buildGroundedPrompt(
    "計画の目標は？",
    [
      {
        title: "政策1-14",
        heading: "概要",
        url: "https://example.test/p.html",
        text: "X".repeat(2000),
      },
      { title: "政策1-1", url: "https://example.test/p2.html", snippet: "27万人以上" },
    ],
    "ja",
    700,
  );
  assert.ok(prompt.includes("<sources>"));
  assert.ok(prompt.includes("[1] 政策1-14 (概要)"));
  assert.ok(prompt.includes("[2] 政策1-1"));
  assert.ok(prompt.includes("<question>計画の目標は？</question>"));
  assert.ok(prompt.length <= 760);
});

test("checkPromptAvailability, extractSearchKeywords, and answerFromSources integrate with LanguageModel", async () => {
  const prev = (globalThis as any).LanguageModel;
  try {
    delete (globalThis as any).LanguageModel;
    assert.equal(await checkPromptAvailability("ja"), "unavailable");

    (globalThis as any).LanguageModel = {
      availability: async () => "after-download",
      create: async () => ({}),
    };
    assert.equal(await checkPromptAvailability("ja"), "downloadable");

    (globalThis as any).LanguageModel = {
      availability: async () => {
        throw new Error("boom");
      },
      create: async () => ({}),
    };
    assert.equal(await checkPromptAvailability("ja"), "unavailable");

    const kwSession = {
      prompt: async (_text: string, opts: any) => {
        assert.equal(opts.responseConstraint.required[0], "keywords");
        return JSON.stringify({ keywords: ["contractneedle", "contractneedle", "", "WebMCP"] });
      },
    };
    assert.deepEqual(await extractSearchKeywords(kwSession, "WebMCP について教えて", "ja"), [
      "contractneedle",
      "WebMCP",
    ]);

    const brokenKwSession = {
      prompt: async () => "not json",
    };
    assert.deepEqual(await extractSearchKeywords(brokenKwSession, "質問です", "ja"), []);

    const promptsSeen: string[] = [];
    let destroyed = false;
    (globalThis as any).LanguageModel = {
      availability: async () => "available",
      create: async () => ({
        inputQuota: 100,
        measureInputUsage: async (txt: string) => txt.length,
        promptStreaming(prompt: string) {
          promptsSeen.push(prompt);
          return (async function* () {
            yield "回答の";
            yield "前半[1]。";
          })();
        },
        destroy() {
          destroyed = true;
        },
      }),
    };

    const chunks: string[] = [];
    const res = await answerFromSources({
      query: "概要は？",
      sources: [{ title: "Guide", url: "https://example.test/g.html", text: "A".repeat(1200) }],
      lang: "ja",
      onChunk: (full: string) => chunks.push(full),
    });
    assert.equal(res.text, "回答の前半[1]。");
    assert.deepEqual(chunks, ["回答の", "回答の前半[1]。"]);
    assert.equal(destroyed, true);
    assert.ok(promptsSeen[0].length < 900);

    const ac = new AbortController();
    ac.abort();
    await assert.rejects(
      answerFromSources({
        query: "x",
        sources: [{ title: "A", url: "https://example.test/a" }],
        signal: ac.signal,
      }),
      (err: any) => err?.name === "AbortError",
    );
  } finally {
    if (prev === undefined) delete (globalThis as any).LanguageModel;
    else (globalThis as any).LanguageModel = prev;
  }
});
