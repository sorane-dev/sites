import { expect, test } from "@playwright/test";

test.use({ serviceWorkers: "block" });

test("keeps ordinary search working cleanly in real browser without automatic download", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (err) => errors.push(err.message));

  await page.goto("/ai-answer/search.html");
  await expect(page.locator("[data-search-ai]")).toBeHidden();

  await page.locator(".search-input").fill("contractneedle");
  await page.locator(".search-submit").click();

  await expect(page.locator(".search-hit")).not.toHaveCount(0);
  const avail = await page.evaluate(async () => {
    const api = (
      globalThis as unknown as {
        LanguageModel?: { availability?: (o: unknown) => Promise<string> };
      }
    ).LanguageModel;
    if (!api?.availability) return "unavailable";
    return api.availability({
      expectedInputs: [{ type: "text", languages: ["en"] }],
      expectedOutputs: [{ type: "text", languages: ["en"] }],
    });
  });
  if (avail === "unavailable") {
    await expect(page.locator("[data-search-ai]")).toBeHidden();
  } else if (avail === "downloadable" || avail === "downloading" || avail === "after-download") {
    await expect(page.locator("[data-search-ai] .search-ai-btn--primary")).toBeVisible();
  }
  expect(errors).toEqual([]);
});

test("keeps AI summary hidden when LanguageModel reports unavailable", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (err) => errors.push(err.message));

  await page.addInitScript(() => {
    (globalThis as unknown as { LanguageModel: unknown }).LanguageModel = {
      availability: async () => "unavailable",
      create: async () => {
        throw new Error("should not be called");
      },
    };
  });

  await page.goto("/ai-answer/search.html");
  await page.locator(".search-input").fill("contractneedle");
  await page.locator(".search-submit").click();

  await expect(page.locator(".search-hit")).not.toHaveCount(0);
  await expect(page.locator("[data-search-ai]")).toBeHidden();
  expect(errors).toEqual([]);
});

test("streams grounded summary automatically when available and neutralizes HTML payloads", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (err) => errors.push(err.message));

  await page.addInitScript(() => {
    const createSession = () => ({
      inputQuota: 4000,
      measureInputUsage: async (text: string) => Math.ceil(text.length / 4),
      prompt: async () => JSON.stringify({ keywords: ["contractneedle"] }),
      promptStreaming(_prompt: string, _opts?: { signal?: AbortSignal }) {
        return (async function* () {
          yield "The published search contract guarantees parity [1]. ";
          yield '<img src=x onerror="window.__xss=1">';
        })();
      },
      clone: async () => createSession(),
      destroy: () => {},
    });
    (globalThis as unknown as { LanguageModel: unknown }).LanguageModel = {
      availability: async () => "available",
      create: async () => createSession(),
    };
  });

  await page.goto("/ai-answer/search.html");
  await page.locator(".search-input").fill("contractneedle");
  await page.locator(".search-submit").click();

  const ai = page.locator("[data-search-ai]");
  await expect(ai).toBeVisible();
  await expect(ai.locator(".search-ai-status")).toHaveText("Done");
  await expect(ai.locator(".search-ai-body")).toContainText(
    "The published search contract guarantees parity [1].",
  );
  await expect(ai.locator(".search-ai-body")).toContainText('<img src=x onerror="window.__xss=1">');
  await expect(ai.locator(".search-ai-body img")).toHaveCount(0);
  await expect(ai.locator("[data-search-ai-sources] a").first()).toBeVisible();
  expect(
    await page.evaluate(() => (window as unknown as { __xss?: unknown }).__xss),
  ).toBeUndefined();
  expect(errors).toEqual([]);
});

test("prompts before model download when downloadable and runs automatically afterwards", async ({
  page,
}) => {
  await page.addInitScript(() => {
    let createCalls = 0;
    let status = "downloadable";
    (globalThis as unknown as { __aiCreateCalls: () => number }).__aiCreateCalls = () =>
      createCalls;

    const createSession = () => ({
      prompt: async () => JSON.stringify({ keywords: [] }),
      promptStreaming: async function* () {
        yield "Downloaded model summary [1].";
      },
      clone: async () => createSession(),
      destroy: () => {},
    });

    (globalThis as unknown as { LanguageModel: unknown }).LanguageModel = {
      availability: async () => status,
      create: async (opts: { monitor?: (m: EventTarget) => void }) => {
        createCalls += 1;
        const target = new EventTarget();
        opts?.monitor?.(target);
        target.dispatchEvent(Object.assign(new Event("downloadprogress"), { loaded: 0.5 }));
        target.dispatchEvent(Object.assign(new Event("downloadprogress"), { loaded: 1 }));
        status = "available";
        return createSession();
      },
    };
  });

  await page.goto("/ai-answer/search.html");
  await page.locator(".search-input").fill("contractneedle");
  await page.locator(".search-submit").click();

  const ai = page.locator("[data-search-ai]");
  await expect(ai).toBeVisible();
  const downloadBtn = ai.locator(".search-ai-btn--primary");
  await expect(downloadBtn).toBeVisible();
  expect(
    await page.evaluate(() =>
      (window as unknown as { __aiCreateCalls: () => number }).__aiCreateCalls(),
    ),
  ).toBe(0);

  await downloadBtn.click();
  await expect(ai.locator(".search-ai-status")).toHaveText("Done");
  await expect(ai.locator(".search-ai-body")).toContainText("Downloaded model summary [1].");
  expect(
    await page.evaluate(() =>
      (window as unknown as { __aiCreateCalls: () => number }).__aiCreateCalls(),
    ),
  ).toBe(1);

  await page.locator(".search-input").fill("datasetneedle");
  await page.locator(".search-submit").click();
  await expect(ai.locator(".search-ai-status")).toHaveText("Done");
  await expect(ai.locator("[data-search-ai-sources]")).toContainText("Example dataset");
});

test("expands natural-language queries with zero initial hits into keyword matches", async ({
  page,
}) => {
  await page.addInitScript(() => {
    const createSession = () => ({
      prompt: async () => JSON.stringify({ keywords: ["contractneedle"] }),
      promptStreaming: async function* () {
        yield "Found matching WebMCP Guide [1].";
      },
      clone: async () => createSession(),
      destroy: () => {},
    });
    (globalThis as unknown as { LanguageModel: unknown }).LanguageModel = {
      availability: async () => "available",
      create: async () => createSession(),
    };
  });

  await page.goto("/ai-answer/search.html");
  await page.locator(".search-input").fill("このサイトの検索の契約について教えて");
  await page.locator(".search-submit").click();

  const ai = page.locator("[data-search-ai]");
  await expect(ai).toBeVisible();
  await expect(ai.locator(".search-ai-status")).toHaveText("Done");
  await expect(ai.locator(".search-ai-expanded")).toContainText("contractneedle");
  await expect(ai.locator(".search-ai-body")).toContainText("Found matching WebMCP Guide [1].");
  await expect(ai.locator("[data-search-ai-sources]")).toContainText("WebMCP Guide");
});

test("cancels in-flight stream cleanly when superseded by a newer search", async ({ page }) => {
  await page.addInitScript(() => {
    let aborts = 0;
    (globalThis as unknown as { __aiAborts: () => number }).__aiAborts = () => aborts;
    const createSession = () => ({
      prompt: async () => JSON.stringify({ keywords: [] }),
      promptStreaming(prompt: string, opts?: { signal?: AbortSignal }) {
        const isFirst = prompt.includes("contractneedle");
        return (async function* () {
          if (isFirst) {
            await new Promise((resolve, reject) => {
              const timer = setTimeout(resolve, 4000);
              opts?.signal?.addEventListener("abort", () => {
                aborts += 1;
                clearTimeout(timer);
                reject(new DOMException("Aborted", "AbortError"));
              });
            });
            yield "FIRST_STALE_ANSWER";
          } else {
            yield "SECOND_FRESH_ANSWER [1].";
          }
        })();
      },
      clone: async () => createSession(),
      destroy: () => {},
    });
    (globalThis as unknown as { LanguageModel: unknown }).LanguageModel = {
      availability: async () => "available",
      create: async () => createSession(),
    };
  });

  await page.goto("/ai-answer/search.html");
  await page.locator(".search-input").fill("contractneedle");
  await page.locator(".search-submit").click();
  await expect(page.locator("[data-search-ai] .search-ai-btn")).toBeVisible();

  await page.locator(".search-input").fill("datasetneedle");
  await page.locator(".search-submit").click();

  const ai = page.locator("[data-search-ai]");
  await expect(ai.locator(".search-ai-status")).toHaveText("Done");
  await expect(ai.locator(".search-ai-body")).toHaveText("SECOND_FRESH_ANSWER [1].");
  expect(
    await page.evaluate(() => (window as unknown as { __aiAborts: () => number }).__aiAborts()),
  ).toBeGreaterThanOrEqual(1);
});

test("hides AI summary without hallucinating when expanded search still has zero hits", async ({
  page,
}) => {
  await page.addInitScript(() => {
    const createSession = () => ({
      prompt: async () => JSON.stringify({ keywords: ["nonexistentxyz"] }),
      promptStreaming: async function* () {
        yield "SHOULD_NOT_RUN";
      },
      clone: async () => createSession(),
      destroy: () => {},
    });
    (globalThis as unknown as { LanguageModel: unknown }).LanguageModel = {
      availability: async () => "available",
      create: async () => createSession(),
    };
  });

  await page.goto("/ai-answer/search.html");
  await page.locator(".search-input").fill("どこにも存在しない手続きについて教えて");
  await page.locator(".search-submit").click();

  await expect(page.locator(".search-empty")).toBeVisible();
  await expect(page.locator("[data-search-ai]")).toBeHidden();
});
