import { expect, test } from "@playwright/test";

const PLAN = `[FITLOG:3]
WORKOUT|Bug check|2026-12-31
EXERCISE|Dip
SET|5|Bodyweight + 25 lb total|RPE 8
NOTES|stop when a note says [/FITLOG] here
CARDIO|Swim
TYPE|swim
MODE|summary
DISTANCE|800
CARDIO|Run walk
TYPE|run
MODE|summary
INTERVALS|4 x (2 min 30 sec run / 1 min 30 sec walk)
[/FITLOG]`;

test("v247: a pasted plan keeps whole times, warns about 800 km, and a double tap on Undo puts one round back", async ({ page }) => {
  await page.goto(`/?text=${encodeURIComponent(PLAN)}`);
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByText("the distance is read as 800 km. For metres, write 800 m.")).toBeVisible();
  await dialog.getByRole("button", { name: "Start workout" }).click();
  await expect(page.getByRole("textbox", { name: "Dip, Set 1, actual weight in pounds added" })).toHaveAttribute("placeholder", "25");
  await page.getByRole("button", { name: "Log Run walk" }).click();
  await expect(page.getByText("Repeat 4x: Run 2:30 + Walk 1:30")).toBeVisible();
  await page.getByRole("button", { name: "Build intervals" }).click();
  await page.getByRole("button", { name: /^Edit/ }).first().click();
  const bars = page.locator(".plan-bar > *");
  await expect(bars).toHaveCount(8);
  await page.getByRole("button", { name: /^Decrease rounds for/ }).click();
  await expect(page.getByText("×3", { exact: true })).toBeVisible();
  await expect(bars).toHaveCount(6);
  // Two taps in a row, before the message has gone.
  await page.locator("[data-sonner-toast]", { hasText: "Trailing round removed" }).getByRole("button", { name: "Undo" }).evaluate(async (button: HTMLButtonElement) => { button.click(); await new Promise((done) => setTimeout(done, 80)); button.click(); });
  await expect(page.getByText("×4", { exact: true })).toBeVisible();
  await page.waitForTimeout(300);
  expect(await bars.count()).toBe(8);
  expect(await page.getByText("This change is invalid").count()).toBe(0);
});
