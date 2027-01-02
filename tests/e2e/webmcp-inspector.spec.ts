import { expect, test } from "@playwright/test";

test.use({ launchOptions: { args: ["--enable-features=WebMCP"] }, serviceWorkers: "block" });

test("shows floating badge, inspects tools, executes via modelContext, and logs external calls", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (err) => errors.push(err.message));

  await page.goto("/");
  const ui = page.locator("[data-sorane-webmcp-ui]");
  const badge = ui.locator(".wmcp-badge");
  await expect(badge).toBeVisible();
  await expect(badge).toContainText(/WebMCP · [1-9]/);
  await badge.click();

  const panel = ui.locator(".wmcp-panel");
  await expect(panel).toBeVisible();
  await expect(panel).toContainText("search_site");
  await expect(panel).toContainText("find_passages");
  await expect(panel).toContainText("read_page");

  // Run a tool from the Try tab through document.modelContext.executeTool
  await ui.locator('[role="tab"]').nth(1).click();
  await ui.locator(".wmcp-select").selectOption("search_site");
  await ui.locator(".wmcp-textarea").fill('{"query": "contractneedle", "limit": 2}');
  await ui.locator('button[type="submit"]').click();

  await expect(ui.locator(".wmcp-pre").last()).toContainText("contractneedle");
  await expect(ui.locator(".wmcp-form .wmcp-empty")).toContainText(
    "document.modelContext.executeTool",
  );

  // Switch to Log tab and confirm the debug execution is recorded
  await ui.locator('[role="tab"]').nth(2).click();
  await expect(ui.locator(".wmcp-pane:not([hidden]) .wmcp-card")).toHaveCount(1);
  await expect(ui.locator(".wmcp-pane:not([hidden])")).toContainText("Debug");

  // Invoke externally via document.modelContext.executeTool and confirm Agent log entry appears
  await page.evaluate(async () => {
    const ctx = (
      document as Document & {
        modelContext: {
          getTools(): Promise<{ name: string; inputSchema: string | object }[]>;
          executeTool(tool: object, args: unknown): Promise<unknown>;
        };
      }
    ).modelContext;
    const tool = (await ctx.getTools()).find((t) => t.name === "find_passages")!;
    const arg =
      typeof tool.inputSchema === "string"
        ? JSON.stringify({ query: "contractneedle", limit: 1 })
        : { query: "contractneedle", limit: 1 };
    await ctx.executeTool(tool, arg);
  });

  await expect(ui.locator(".wmcp-pane:not([hidden]) .wmcp-card")).toHaveCount(2);
  await expect(ui.locator(".wmcp-pane:not([hidden])")).toContainText("Agent");
  await expect(ui.locator(".wmcp-pane:not([hidden])")).toContainText("find_passages");
  expect(errors).toEqual([]);
});

test("works on search.html and closes on Escape", async ({ page }) => {
  await page.goto("/search.html");
  const ui = page.locator("[data-sorane-webmcp-ui]");
  const badge = ui.locator(".wmcp-badge");
  await expect(badge).toContainText(/WebMCP · [1-9]/);
  await badge.click();
  const panel = ui.locator(".wmcp-panel");
  await expect(panel).toBeVisible();
  await panel.press("Escape");
  await expect(panel).toBeHidden();
});
