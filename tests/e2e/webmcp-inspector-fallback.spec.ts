import { expect, test } from "@playwright/test";

test.use({ launchOptions: { args: ["--disable-features=WebMCP"] }, serviceWorkers: "block" });

test("renders no badge by default, but opens debug panel with ?webmcp-debug=1", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (err) => errors.push(err.message));

  await page.goto("/");
  await expect(page.locator("[data-sorane-webmcp-ui]")).toHaveCount(0);

  await page.goto("/?webmcp-debug=1");
  expect(
    await page.evaluate(
      () => typeof (document as Document & { modelContext?: unknown }).modelContext,
    ),
  ).toBe("undefined");

  const ui = page.locator("[data-sorane-webmcp-ui]");
  await expect(ui.locator(".wmcp-badge")).toBeVisible();
  await expect(ui.locator(".wmcp-badge")).toContainText("WebMCP · OFF");

  const panel = ui.locator(".wmcp-panel");
  await expect(panel).toBeVisible();
  await expect(panel).toContainText("search_site");
  await expect(panel).toContainText("find_passages");

  await ui.locator('[role="tab"]').nth(1).click();
  await ui.locator(".wmcp-select").selectOption("search_site");
  await ui.locator(".wmcp-textarea").fill('{"query": "contractneedle", "limit": 2}');
  await ui.locator('button[type="submit"]').click();

  await expect(ui.locator(".wmcp-pre").last()).toContainText("contractneedle");
  await expect(ui.locator(".wmcp-form .wmcp-empty")).toContainText("local execute() fallback");
  expect(errors).toEqual([]);
});
