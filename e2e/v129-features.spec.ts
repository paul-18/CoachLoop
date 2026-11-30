import { expect, test } from "@playwright/test";
import { makeSeedState, makeSeedWorkout, seedTrainingState } from "./helpers/seed-training-state";

function localDaysAgo(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() - days);
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

test("FITLOG Save as template + Split rotation Skip day + Week multi-day batch import with 0px overflow", async ({ page }) => {
  const pageErrors: string[] = [];
  page.on("pageerror", (error) => pageErrors.push(error.message));

  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await page.getByRole("button", { name: "Start blank", exact: true }).click();

  const twoTemplatesFitlog = `[FITLOG:3]
WORKOUT|Upper A|2026-12-01
NOTES|Focus on controlled eccentrics.
EXERCISE|Barbell Bench Press
SET|8|135 lb total|RIR 2
REST|120
[/FITLOG]

[FITLOG:3]
WORKOUT|Lower A|2026-12-03
EXERCISE|Back Squat
SET|5|185 lb total|RIR 2
REST|150
[/FITLOG]`;

  await page.getByRole("button", { name: "Import template", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "Bring a workout in" });
  await expect(dialog.getByRole("tab", { name: "Save as template" })).toHaveAttribute("aria-selected", "true");
  await dialog.getByLabel("FITLOG workout text").fill(twoTemplatesFitlog);
  await dialog.getByRole("button", { name: "Review import" }).click();

  await expect(dialog.getByText("Found 2 workouts")).toBeVisible();
  await dialog.getByLabel("Also add to split rotation on Today").click();
  await dialog.getByRole("button", { name: "Save 2 templates" }).click();

  const splitCard = page.locator(".split-next-card");
  await expect(splitCard).toBeVisible();
  await expect(splitCard).toContainText("Day 1 of 2");
  await expect(splitCard).toContainText("Upper A");

  await splitCard.getByRole("button", { name: "Skip day", exact: true }).click();
  await expect(splitCard).toContainText("Day 2 of 2");
  await expect(splitCard).toContainText("Lower A");

  // Multi-day week schedule import
  await page.getByRole("button", { name: /Import workout/ }).click();
  await dialog.getByRole("tab", { name: "Week / multi-day" }).click();
  await dialog.getByLabel("FITLOG workout text").fill(twoTemplatesFitlog);
  await dialog.getByRole("button", { name: "Review import" }).click();
  await expect(dialog.getByText("Found 2 workouts")).toBeVisible();
  await dialog.getByRole("button", { name: "Schedule 2 workouts" }).click();

  await expect(page.locator(".plan-card")).toHaveCount(2);

  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow).toBeLessThanOrEqual(1);
  expect(pageErrors).toEqual([]);
});

test("FITLOG import preview highlights progression diff and large-jump warning", async ({ page }) => {
  const pageErrors: string[] = [];
  page.on("pageerror", (error) => pageErrors.push(error.message));

  const prior = makeSeedWorkout("Prior Bench", 0, "Barbell Bench Press");
  prior.date = localDaysAgo(3);
  await page.goto("/");
  await seedTrainingState(page, makeSeedState([prior]));
  await page.reload();

  await page.getByRole("button", { name: /Import workout/ }).click();
  const dialog = page.getByRole("dialog", { name: "Bring a workout in" });
  await dialog.getByLabel("FITLOG workout text").fill(`[FITLOG:3]
WORKOUT|Heavy Bench + OHP|2026-12-01
EXERCISE|Barbell Bench Press
SET|8|185 lb total|RIR 2
EXERCISE|Overhead Press
SET|8|95 lb total|RIR 2
[/FITLOG]`);
  await dialog.getByRole("button", { name: "Review import" }).click();

  await expect(dialog.locator(".import-diff-badge--warn")).toContainText("+85 lb");
  await expect(dialog.locator(".import-diff-warning")).toContainText("Large load jump");
  await expect(dialog.locator(".import-diff-badge--new")).toContainText("New exercise");
  expect(pageErrors).toEqual([]);
});

test("One-tap Swap exercise (busy machine), separated coach/personal notes, and final-set rest suppression", async ({ page }) => {
  const pageErrors: string[] = [];
  page.on("pageerror", (error) => pageErrors.push(error.message));

  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await page.getByRole("button", { name: "Start blank", exact: true }).click();
  await page.getByRole("button", { name: /Import workout/ }).click();

  const dialog = page.getByRole("dialog", { name: "Bring a workout in" });
  await dialog.getByLabel("FITLOG workout text").fill(`[FITLOG:3]
WORKOUT|Push Focus|2026-12-01
NOTES|Keep scapulae packed on pressing sets.
EXERCISE|Barbell Bench Press
SET|8|135 lb total|RIR 2
SET|8|135 lb total|RIR 2
REST|90
[/FITLOG]`);
  await dialog.getByRole("button", { name: "Review import" }).click();
  await dialog.getByRole("button", { name: "Start workout", exact: true }).click();

  await expect(page.getByText("Session coach cue")).toBeVisible();
  await page.locator("details.session-personal-notes summary").click();
  await page.getByLabel("Your session notes").fill("Bench rack felt crowded");

  // One-tap Swap exercise
  await page.getByRole("button", { name: "Swap Barbell Bench Press", exact: true }).click();
  const swapDialog = page.getByRole("dialog", { name: /Swap Barbell Bench Press/ });
  await swapDialog.getByRole("button", { name: "Dumbbell bench press", exact: true }).click();
  await swapDialog.getByRole("button", { name: "Swap exercise", exact: true }).click();

  await expect(page.getByText("Gym swap for Barbell Bench Press")).toBeVisible();

  // Set 1 triggers rest timer; Skip it; Final Set 2 must NOT auto-start rest timer.
  const repsInputs = page.locator('.exercise-card:not(.is-complete) input[id^="reps-"]');
  const checkBtns = page.locator('.exercise-card:not(.is-complete) button.set-check');
  await repsInputs.nth(0).fill("8");
  await checkBtns.nth(0).click();
  await expect(page.locator(".rest-timer")).toBeVisible();
  await page.locator(".rest-timer").getByRole("button", { name: "Skip", exact: true }).click();
  await expect(page.locator(".rest-timer")).toBeHidden();

  await repsInputs.nth(1).fill("8");
  await checkBtns.nth(1).click();
  await expect(page.locator(".rest-timer")).toBeHidden();
  expect(pageErrors).toEqual([]);
});

test("One-tap muscle mapping from Progress and quiet 14-day backup nudge with dismiss", async ({ page }) => {
  const pageErrors: string[] = [];
  page.on("pageerror", (error) => pageErrors.push(error.message));

  const oldWorkout = makeSeedWorkout("Custom Strongman", 0, "Zercher Custom Move");
  oldWorkout.date = localDaysAgo(16);
  const recentUnmapped = makeSeedWorkout("Recent Custom", 1, "Zercher Custom Move");
  recentUnmapped.date = localDaysAgo(1);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await seedTrainingState(page, makeSeedState([oldWorkout, recentUnmapped]));
  await page.reload();

  // Quiet 14-day backup nudge appears and snoozes across reload
  const backupNudge = page.locator(".today-backup-nudge");
  await expect(backupNudge).toBeVisible();
  await page.getByRole("button", { name: "Dismiss backup reminder", exact: true }).click();
  await expect(backupNudge).toBeHidden();
  await page.reload();
  await expect(page.locator(".today-backup-nudge")).toBeHidden();

  // Navigate to Progress and map the unmapped exercise directly inside Strength coverage
  await page.locator(".mobile-nav").getByRole("tab", { name: "Progress", exact: true }).click();
  const chip = page.locator(".coverage-unmapped-chip", { hasText: "Zercher Custom Move" });
  await expect(chip).toBeVisible();
  await chip.click();

  const mapDialog = page.getByRole("dialog", { name: "Zercher Custom Move" });
  await mapDialog.locator("fieldset").first().getByText("Quads", { exact: true }).click();
  await mapDialog.getByRole("button", { name: "Save reviewed", exact: true }).click();

  await expect(mapDialog).toBeHidden();
  await expect(page.locator(".coverage-unmapped")).toHaveCount(0);
  expect(pageErrors).toEqual([]);
});
