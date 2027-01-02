import { expect, test, type Page } from "@playwright/test";

test.use({ launchOptions: { args: ["--enable-features=WebMCP"] }, serviceWorkers: "block" });

const EXPECTED_TOOLS = [
  "find_passages",
  "get_dataset",
  "get_knowledge_pack",
  "list_pages",
  "read_page",
  "search_site",
];

const ASCII_PRINTABLE = /^[\x20-\x7E]+$/;

async function waitForAllTools(page: Page) {
  await expect
    .poll(async () => (await page.webmcp.tools()).map((tool) => tool.name).sort())
    .toEqual(EXPECTED_TOOLS);
  return page.webmcp.tools();
}

test("conformance and schema contract hold across published pages via page.webmcp.tools()", async ({
  page,
}) => {
  for (const path of ["/", "/search.html"]) {
    await page.goto(path);
    const tools = await waitForAllTools(page);
    const seen = new Set<string>();

    for (const tool of tools) {
      expect(tool.name).toMatch(/^[a-z][a-z0-9_]*$/);
      expect(seen.has(tool.name)).toBe(false);
      seen.add(tool.name);

      expect(tool.description.trim().length).toBeGreaterThan(0);
      expect(tool.description).toMatch(ASCII_PRINTABLE);

      expect(tool.annotations?.readOnly).toBe(true);
      expect(tool.annotations?.untrustedContent).toBe(true);

      const schema = tool.inputSchema as {
        type?: unknown;
        additionalProperties?: unknown;
        properties?: Record<string, { type?: unknown; description?: unknown; pattern?: unknown }>;
      };
      expect(schema && typeof schema === "object").toBe(true);
      expect(schema.type).toBe("object");
      expect(schema.additionalProperties).toBe(false);
      expect(schema.properties && typeof schema.properties === "object").toBe(true);

      for (const [propName, prop] of Object.entries(schema.properties ?? {})) {
        expect(typeof prop.type, `${tool.name}.${propName}.type`).toBe("string");
        expect(typeof prop.description, `${tool.name}.${propName}.description`).toBe("string");
        expect(
          (prop.description as string).trim().length,
          `${tool.name}.${propName}.description empty`,
        ).toBeGreaterThan(0);
        expect(prop.description as string, `${tool.name}.${propName}.description ASCII`).toMatch(
          ASCII_PRINTABLE,
        );
        expect(prop.pattern, `${tool.name}.${propName}.pattern`).toBeUndefined();
      }
    }
  }
});

test("executes all 6 site tools natively via page.webmcp.callTool()", async ({ page }) => {
  await page.goto("/");
  await waitForAllTools(page);

  const searched = (await page.webmcp.callTool("search_site", {
    query: "contractneedle",
    limit: 5,
  })) as { total: number; results: Array<{ url: string }> };
  expect(searched.total).toBeGreaterThan(0);
  expect(searched.results.length).toBeGreaterThan(0);
  expect(JSON.stringify(searched)).not.toContain("draftsecret");

  const passages = (await page.webmcp.callTool("find_passages", {
    query: "same published sections nested heading",
    limit: 3,
  })) as { passages: Array<{ url: string; text: string; sources: unknown[] }> };
  const targetPassage = passages.passages.find((entry) =>
    entry.url.endsWith("/en/webmcp.html#search-contract"),
  );
  expect(targetPassage).toBeTruthy();
  expect(targetPassage?.sources.length).toBeGreaterThan(0);

  const scopedPassages = (await page.webmcp.callTool("find_passages", {
    query: "same published sections nested heading",
    current_page: true,
  })) as { passages: unknown[] };
  expect(scopedPassages.passages).toEqual([]);

  const listed = (await page.webmcp.callTool("list_pages", {
    query: "WebMCP",
    limit: 10,
  })) as {
    current_page: { url: string } | null;
    pages: Array<{ title: string; url: string; doc_type: string }>;
  };
  expect(listed.current_page).not.toBeNull();
  expect(listed.current_page?.url).toMatch(/\/index\.html$/);
  expect(listed.pages.length).toBeGreaterThan(0);
  expect(
    listed.pages.every((entry) => `${entry.title} ${entry.url}`.toLowerCase().includes("webmcp")),
  ).toBe(true);

  const articles = (await page.webmcp.callTool("list_pages", {
    doc_type: "article",
    limit: 5,
  })) as { pages: Array<{ doc_type: string }> };
  expect(articles.pages.length).toBeGreaterThan(0);
  expect(articles.pages.every((entry) => entry.doc_type === "article")).toBe(true);

  const dataset = (await page.webmcp.callTool("get_dataset", {
    url: "/data.html",
  })) as {
    license: { id: string };
    publisher: { name: string };
    distributions: unknown[];
  };
  expect(dataset.license.id).toBe("CC-BY-4.0");
  expect(dataset.publisher.name).toBe("Example Office");
  expect(dataset.distributions).toHaveLength(2);

  const packs = (await page.webmcp.callTool("get_knowledge_pack", {})) as {
    count: number;
    packs: unknown[];
  };
  expect(Array.isArray(packs.packs)).toBe(true);
  expect(packs.count).toBe(packs.packs.length);

  await page.goto("/en/webmcp.html");
  await waitForAllTools(page);

  const tocOnly = (await page.webmcp.callTool("read_page", {
    toc_only: true,
  })) as {
    body?: string;
    body_length: number;
    toc: Array<{ chars: number }>;
  };
  expect(tocOnly.body).toBeUndefined();
  expect(tocOnly.toc).toHaveLength(2);
  expect(tocOnly.toc.every((entry) => entry.chars > 0)).toBe(true);
  expect(tocOnly.body_length).toBeGreaterThan(120);
  await expect(page.locator(".webmcp-preview")).toBeVisible();

  const firstChunk = (await page.webmcp.callTool("read_page", {
    max_chars: 120,
    offset: 0,
  })) as {
    body: string;
    truncated: boolean;
    next_offset: number | null;
  };
  expect(firstChunk.truncated).toBe(true);
  expect(firstChunk.next_offset).toBeGreaterThan(0);
  expect(firstChunk.body.length).toBeLessThanOrEqual(120);

  const secondChunk = (await page.webmcp.callTool("read_page", {
    offset: firstChunk.next_offset!,
    max_chars: 500,
  })) as {
    body: string;
    truncated: boolean;
    next_offset: number | null;
  };
  expect(secondChunk.truncated).toBe(false);
  expect(secondChunk.next_offset).toBeNull();
  expect(secondChunk.body.length).toBeGreaterThan(0);
  await expect(page.locator(".webmcp-preview")).toContainText(secondChunk.body.trim());
});

test("records native page.webmcp.callTool() executions in Inspector Agent Log", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (err) => errors.push(err.message));

  await page.goto("/");
  await waitForAllTools(page);

  await page.webmcp.callTool("search_site", { query: "contractneedle", limit: 2 });
  await page.webmcp.callTool("list_pages", { query: "WebMCP", limit: 2 });

  const ui = page.locator("[data-sorane-webmcp-ui]");
  await ui.locator(".wmcp-badge").click();
  await ui.locator('[role="tab"]').nth(2).click();

  const activePane = ui.locator(".wmcp-pane:not([hidden])");
  await expect(activePane.locator(".wmcp-card")).toHaveCount(2);
  await expect(activePane).toContainText("Agent");
  await expect(activePane).toContainText("search_site");
  await expect(activePane).toContainText("list_pages");
  expect(errors).toEqual([]);
});

test("rejects invalid arguments cleanly via page.webmcp.callTool()", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (err) => errors.push(err.message));

  await page.goto("/");
  await waitForAllTools(page);

  await expect(page.webmcp.callTool("search_site", { unknown_key: 1 })).rejects.toThrow();
  await expect(
    page.webmcp.callTool("read_page", { url: "/does-not-exist.html" }),
  ).rejects.toThrow();
  await expect(page.webmcp.callTool("find_passages", {})).rejects.toThrow();
  expect(errors).toEqual([]);
});

test("exposes no tools when WebMCP is disabled", async ({ page }) => {
  await page.goto("/disabled/", { waitUntil: "networkidle" });
  expect(await page.webmcp.tools()).toEqual([]);
});
