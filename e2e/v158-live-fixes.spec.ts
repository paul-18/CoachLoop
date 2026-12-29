import { expect, test } from "@playwright/test";

test("v158 live fixes: QuickActivityReview header clearance, Review button, Coach energy slider, and <= 402px width", async ({ page }) => {
  await page.setViewportSize({ width: 402, height: 874 });
  await page.goto("/");

  // Start blank log
  await page.getByRole("button", { name: "Skip for now", exact: true }).click();

  // 1. Check body width <= 402 across tabs
  for (const tabName of ["Today", "History", "Coach", "Progress", "Settings"]) {
    await page.locator(".mobile-nav").getByRole("tab", { name: tabName, exact: true }).click();
    const width = await page.evaluate(() => document.body.getBoundingClientRect().width);
    expect(width).toBeLessThanOrEqual(402);
  }

  // 2. Coach tab single-row energy slider (no "Unspecified" pill) & no overlap with 7d/14d
  await page.locator(".mobile-nav").getByRole("tab", { name: "Coach", exact: true }).click();
  await page.locator(".coach-change > summary").click();
  const slider = page.locator('input[type="range"][aria-label="Quick energy (1 to 10)"]');
  await expect(slider).toBeVisible();
  await expect(slider).toHaveAttribute("data-touched", "false");
  await expect(page.getByRole("button", { name: "Unspecified", exact: true })).toHaveCount(0);
  const sliderBox = await slider.boundingBox();
  const sevenDaysBox = await page.getByRole("button", { name: "7 days", exact: true }).boundingBox();
  const fourteenDaysBox = await page.getByRole("button", { name: "14 days", exact: true }).boundingBox();
  expect(sliderBox).not.toBeNull();
  expect(sevenDaysBox).not.toBeNull();
  expect(fourteenDaysBox).not.toBeNull();
  expect(sliderBox!.width).toBeGreaterThanOrEqual(90);
  // Since v231 the days are on the page itself, above the slider.
  expect(sevenDaysBox!.y + sevenDaysBox!.height).toBeLessThanOrEqual(sliderBox!.y + 1);
  expect(fourteenDaysBox!.x + fourteenDaysBox!.width).toBeLessThanOrEqual(402);

  // Touching slider marks it touched, shows numeric clear pill, and never overlaps 7d/14d
  await slider.click();
  await expect(slider).toHaveAttribute("data-touched", "true");
  const clearEnergyBtn = page.getByRole("button", { name: /Tap to clear to unspecified/i });
  await expect(clearEnergyBtn).toBeVisible();
  const clearBox = await clearEnergyBtn.boundingBox();
  expect(clearBox).not.toBeNull();
  expect(clearBox!.y).toBeGreaterThanOrEqual(sevenDaysBox!.y + sevenDaysBox!.height - 1);
  await clearEnergyBtn.click();
  await expect(slider).toHaveAttribute("data-touched", "false");
  await expect(clearEnergyBtn).toHaveCount(0);

  // 3. Simulate iPhone 17 safe-area top inset (59px) and verify no double-counted header gap + 2-col Duration/Distance
  await page.addStyleTag({ content: ":root { --app-safe-top: 59px !important; }" });
  await page.locator(".mobile-nav").getByRole("tab", { name: "Today", exact: true }).click();
  await page.getByRole("button", { name: /^Log something/ }).click();
  await page.locator(".activity-tile").filter({ hasText: "Run" }).click();
  const header = page.locator(".workout-header");
  const reviewCard = page.locator('[data-v156="quick-activity-review"] section');
  await expect(header).toBeVisible();
  await expect(reviewCard).toBeVisible();
  const headerBox = await header.boundingBox();
  const cardBox = await reviewCard.boundingBox();
  expect(headerBox).not.toBeNull();
  expect(cardBox).not.toBeNull();
  expect(cardBox!.y).toBeGreaterThanOrEqual(headerBox!.y + headerBox!.height - 1);
  expect(cardBox!.y - (headerBox!.y + headerBox!.height)).toBeLessThanOrEqual(36);
  const time = page.getByRole("group", { name: "Time", exact: true });
  for (const box of ["Hours", "Minutes", "Seconds"]) expect((await time.locator("label").filter({ has: page.getByLabel(box) }).boundingBox())!.height).toBeGreaterThanOrEqual(44);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);

  // 4. Open full editor shows "Review" button and + Note clears header without 59px void
  await page.locator(".activity-extra summary").click();
  await page.getByRole("button", { name: /Open full editor/i }).click();
  const noteSummary = page.locator(".session-personal-notes > summary");
  await expect(noteSummary).toBeVisible();
  const editorHeaderBox = await page.locator(".workout-header").boundingBox();
  const noteBox = await noteSummary.boundingBox();
  expect(editorHeaderBox).not.toBeNull();
  expect(noteBox).not.toBeNull();
  expect(noteBox!.y).toBeGreaterThanOrEqual(editorHeaderBox!.y + editorHeaderBox!.height - 1);
  expect(noteBox!.y - (editorHeaderBox!.y + editorHeaderBox!.height)).toBeLessThanOrEqual(36);
  const reviewBtn = page.locator(".workout-header").getByRole("button", { name: "Review", exact: true });
  await expect(reviewBtn).toBeVisible();
  const reviewBox = await reviewBtn.boundingBox();
  expect(reviewBox).not.toBeNull();
  expect(reviewBox!.height).toBeLessThanOrEqual(48);
});
