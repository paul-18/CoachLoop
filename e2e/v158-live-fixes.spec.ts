import { expect, test } from "@playwright/test";

test("v158 live fixes: QuickActivityReview header clearance, Review button, Coach energy slider, and <= 402px width", async ({ page }) => {
  await page.setViewportSize({ width: 402, height: 874 });
  await page.goto("/");

  // Start blank log
  await page.getByRole("button", { name: "Start blank", exact: true }).click();

  // 1. Check body width <= 402 across tabs
  for (const tabName of ["Today", "History", "Coach", "Progress", "Settings"]) {
    await page.locator(".mobile-nav").getByRole("tab", { name: tabName, exact: true }).click();
    const width = await page.evaluate(() => document.body.getBoundingClientRect().width);
    expect(width).toBeLessThanOrEqual(402);
  }

  // 2. Coach tab single-row energy slider & no overlap with 7d/14d
  await page.locator(".mobile-nav").getByRole("tab", { name: "Coach", exact: true }).click();
  const slider = page.locator('input[type="range"][aria-label="Quick energy (1 to 10)"]');
  await expect(slider).toBeVisible();
  const unspecifiedBox = await page.getByRole("button", { name: /Energy unspecified/i }).boundingBox();
  const sevenDaysBox = await page.getByRole("button", { name: "7d", exact: true }).boundingBox();
  expect(unspecifiedBox).not.toBeNull();
  expect(sevenDaysBox).not.toBeNull();
  expect(unspecifiedBox!.x + unspecifiedBox!.width).toBeLessThanOrEqual(sevenDaysBox!.x + 1);

  // 3. Quick-log Run clears fixed header
  await page.locator(".mobile-nav").getByRole("tab", { name: "Today", exact: true }).click();
  await page.locator(".quick-grid").getByRole("button", { name: "Run" }).click();
  const header = page.locator(".workout-header");
  const heading = page.getByRole("heading", { name: "Log Run" });
  await expect(heading).toBeVisible();
  const headerBox = await header.boundingBox();
  const headingBox = await heading.boundingBox();
  expect(headerBox).not.toBeNull();
  expect(headingBox).not.toBeNull();
  expect(headingBox!.y).toBeGreaterThanOrEqual(headerBox!.y + headerBox!.height - 1);

  // 4. Open full editor shows "Review" button
  await page.getByRole("button", { name: /Open full editor/i }).click();
  await expect(page.locator(".workout-header").getByRole("button", { name: "Review", exact: true })).toBeVisible();
});
