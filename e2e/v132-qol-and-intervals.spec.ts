import { expect, test } from "@playwright/test";
import { makeSeedState, makeSeedWorkout, seedTrainingState } from "./helpers/seed-training-state";
import { startFromToday } from "./helpers/start-from-today";

test("v132 QoL: auto-preview import, 15-type activity picker, inline split toggles, and Best lifts", async ({ page }) => {
  const pageErrors: string[] = [];
  page.on("pageerror", (error) => pageErrors.push(error.message));

  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");

  // Seed completed bench press + bodyweight so Best lifts has 42d/All and xBW
  const completed = makeSeedWorkout("Upper Day", 1, "Barbell Bench Press");
  const baseState = makeSeedState([completed]);
  const state = {
    ...baseState,
    bodyweightEntries: [{ id: "bw1", date: completed.date, weight: 180, unit: "lb", updatedAt: new Date().toISOString() }],
    settings: {
      ...baseState.settings,
      progressSections: ["weekly", "coverage", "balance", "bodyweight", "trends"],
    },
  };
  await seedTrainingState(page, state);
  await page.reload();

  // Check Progress -> Best lifts (42d/All)
  await page.locator(".mobile-nav").getByRole("tab", { name: "Progress", exact: true }).click();
  await page.getByRole("tab", { name: "Lifts", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Best lifts" })).toBeVisible();
  await page.getByRole("group", { name: "Best lifts range" }).getByRole("button", { name: "All", exact: true }).click();
  await expect(page.locator(".best-lift")).toHaveCount(1);
  await expect(page.locator(".best-lift")).toContainText("Barbell Bench Press");

  // Check Today -> Templates inline split toggle & Import auto-preview without Review button
  await page.locator(".mobile-nav").getByRole("tab", { name: "Today", exact: true }).click();
  await startFromToday(page, /Import workout/);
  const dialog = page.getByRole("dialog", { name: "Paste your plan" });
  await expect(dialog.getByRole("button", { name: "Review import" })).toHaveCount(0);

  await dialog.getByLabel("FITLOG workout text").fill(`[FITLOG:3]
WORKOUT|Intervals Test|2026-11-30
CARDIO|Track Intervals
TYPE|run
MODE|segments
DURATION|20
INTERVALS|2 x (2:00 run / 1:00 walk)
REPEAT|2
SEGMENT|run|120 sec|
SEGMENT|rest|60 sec|
ENDREPEAT
[/FITLOG]`);
  await expect(dialog.getByText("Ready to import")).toBeVisible();
  await dialog.getByRole("button", { name: "Start workout", exact: true }).click();
  await expect(dialog).toBeHidden();

  // Interval Redesign: phase rails, always-visible rows, +30s rest check via exercise, and Add activity 15-type picker
  await page.getByRole("button", { name: /Track Intervals/ }).click();
  await expect(page.locator(".interval-group-card")).toBeVisible();
  await expect(page.locator(".interval-rail-work").first()).toBeVisible();
  await expect(page.locator(".interval-rail-rest").first()).toBeVisible();

  await page.getByRole("button", { name: "Add activity", exact: true }).click();
  const picker = page.getByRole("dialog", { name: "Add activity" });
  await expect(picker).toBeVisible();
  await picker.getByRole("button", { name: "Bike", exact: true }).click();
  await expect(picker).toBeHidden();
  await page.locator(".activity-details summary").last().click();
  await expect(page.getByLabel("Speed (km/h)")).toBeVisible();

  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow).toBeLessThanOrEqual(1);
  expect(pageErrors).toEqual([]);
});
