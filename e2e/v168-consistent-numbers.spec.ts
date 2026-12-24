import { expect, test } from "@playwright/test";

test("v168: an imported per-side set completes in one tap and counts both sides in volume", async ({ page }) => {
  await page.setViewportSize({ width: 402, height: 874 });
  await page.goto("/");
  await page.getByRole("button", { name: "Skip for now", exact: true }).click();
  await page.getByRole("button", { name: /Import workout/ }).click();
  const dialog = page.getByRole("dialog", { name: "Paste your plan" });
  await dialog.getByLabel("FITLOG workout text").fill(`[FITLOG:3]
WORKOUT|Per side|2026-12-20
EXERCISE|Reverse Lunge
SET|12/side|50 lb total|RPE 7
[/FITLOG]`);
  await dialog.getByRole("button", { name: /^Start/ }).first().click();
  await expect(page.locator(".workout-header")).toBeVisible();
  await page.getByRole("button", { name: /^Complete .*Set 1/i }).first().click();
  await page.getByRole("button", { name: /^Finish/ }).first().click();
  const finish = page.getByRole("alertdialog");
  await finish.locator(".finish-more > summary").click();
  await expect(finish.getByText("1,200 lb × reps")).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
});
