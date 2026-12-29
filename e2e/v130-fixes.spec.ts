import { expect, test } from "@playwright/test";
import { makeSeedState, makeSeedWorkout, seedTrainingState } from "./helpers/seed-training-state";
import { startFromToday } from "./helpers/start-from-today";

function localDaysAgo(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() - days);
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

test("iPhone 17 live header shows workout title, notes textarea avoids cut-off, Swap closes cleanly, final set clears Set-1 rest, and Finish syncs active nav tab", async ({ page }) => {
  const pageErrors: string[] = [];
  page.on("pageerror", (error) => pageErrors.push(error.message));

  await page.setViewportSize({ width: 402, height: 874 });
  await page.goto("/");
  await page.getByRole("button", { name: "Skip for now", exact: true }).click();
  await page.getByRole("button", { name: /Import workout/ }).click();

  const dialog = page.getByRole("dialog", { name: "Paste your plan" });
  await dialog.getByLabel("FITLOG workout text").fill(`[FITLOG:3]
WORKOUT|Upper Body Push Day|2026-12-01
EXERCISE|Barbell Bench Press
SET|8|135 lb total|RIR 2
SET|8|135 lb total|RIR 2
REST|120
[/FITLOG]`);
  await dialog.getByRole("button", { name: "Start workout", exact: true }).click();

  // P0: Import dialog must unmount immediately on Start
  await expect(dialog).toBeHidden();
  await expect(page.locator(".workout-header-title h1")).toBeVisible();

  // Compact labeled back button gives workout title generous room (>= 120px) on iPhone 17
  const titleMetrics = await page.evaluate(() => {
    const title = document.querySelector(".workout-header-title h1")!.getBoundingClientRect();
    const back = document.querySelector(".workout-back-btn")!.getBoundingClientRect();
    return { titleWidth: title.width, backWidth: back.width };
  });
  expect(titleMetrics.backWidth).toBeGreaterThanOrEqual(44);
  expect(titleMetrics.backWidth).toBeLessThanOrEqual(112);
  expect(titleMetrics.titleWidth).toBeGreaterThanOrEqual(120);

  // Notes textarea has generous height (>= 80px) so bottom text is not clipped
  await page.locator("details.session-personal-notes summary").click();
  const notesBox = await page.getByLabel("Your session notes").boundingBox();
  expect(notesBox).not.toBeNull();
  expect(notesBox!.height).toBeGreaterThanOrEqual(80);

  // Swap modal closes cleanly on submit without empty shell remaining
  await page.getByRole("button", { name: "Swap Barbell Bench Press", exact: true }).click();
  const swapDialog = page.getByRole("dialog", { name: /Swap Barbell Bench Press/ });
  await swapDialog.getByRole("button", { name: "Incline dumbbell press", exact: true }).click();
  await swapDialog.getByRole("button", { name: "Swap exercise", exact: true }).click();
  await expect(swapDialog).toBeHidden();

  // M23: Set 1 starts rest; completing final Set 2 dismisses the running Set-1 rest timer immediately
  const repsInputs = page.locator('.exercise-card:not(.is-complete) input[id^="reps-"]');
  const checkBtns = page.locator('.exercise-card:not(.is-complete) button.set-check');
  await repsInputs.nth(0).fill("8");
  await checkBtns.nth(0).click();
  await expect(page.locator(".rest-timer")).toBeVisible();

  await repsInputs.nth(1).fill("8");
  await checkBtns.nth(1).click();
  await expect(page.locator(".rest-timer")).toBeHidden();

  // Finish workout syncs History tab active attribute cleanly
  await page.locator(".workout-header").getByRole("button", { name: "Review", exact: true }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Finish workout", exact: true }).click();
  await expect(page.locator("#mobile-tab-history")).toHaveAttribute("data-active", "true");
  await expect(page.locator("#desktop-tab-history")).toHaveAttribute("data-active", "true");
  expect(pageErrors).toEqual([]);
});

test("Full Split Rotation end-to-end auto-advance, Undo template restore, Queue duplicate guard, and Week date validation", async ({ page }) => {
  const pageErrors: string[] = [];
  page.on("pageerror", (error) => pageErrors.push(error.message));

  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await page.getByRole("button", { name: "Skip for now", exact: true }).click();

  const twoTemplates = `[FITLOG:3]
WORKOUT|Push Day|2026-12-01
EXERCISE|Barbell Bench Press
SET|8|135 lb total|RIR 2
[/FITLOG]

[FITLOG:3]
WORKOUT|Pull Day|2026-12-03
EXERCISE|Barbell Row
SET|8|135 lb total|RIR 2
[/FITLOG]`;

  await page.getByRole("button", { name: /^Log something/ }).click();
  await page.getByRole("button", { name: /^Import template/ }).click();
  const dialog = page.getByRole("dialog", { name: "Paste your plan" });
  await dialog.getByLabel("FITLOG workout text").fill(twoTemplates);
  await dialog.getByLabel("Also add to split rotation on Today").click();
  await dialog.getByRole("button", { name: "Save 2 templates" }).click();
  await expect(dialog).toBeHidden();

  // Start Day 1 -> finish -> Today auto-advances to Day 2
  const splitCard = page.locator(".split-next-card");
  await expect(splitCard).toContainText("Day 1 of 2");
  await splitCard.getByRole("button", { name: "Start", exact: true }).click();
  await page.locator("button.set-check").first().click();
  await page.locator(".workout-header").getByRole("button", { name: "Review", exact: true }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Finish workout", exact: true }).click();

  await page.locator("#mobile-tab-today").click();
  await expect(splitCard).toContainText("Day 2 of 2");
  await expect(splitCard).toContainText("Pull Day");

  // M10: Queue (from Preview) refuses second duplicate for Today
  await splitCard.getByRole("button", { name: "Preview", exact: true }).click();
  await page.getByRole("button", { name: "Queue for Today", exact: true }).click();
  await expect(page.locator(".plan-card")).toHaveCount(1);
  // Since v230 the planned card stands for the split day, so the second try goes through Templates.
  await expect(splitCard).toHaveCount(0);
  await page.locator(".template-library-summary").click();
  await page.getByRole("button", { name: "Preview template Pull Day", exact: true }).click();
  await page.getByRole("button", { name: "Queue for Today", exact: true }).click();
  await expect(page.locator(".plan-card")).toHaveCount(1);

  // M8: Delete Pull Day template -> split drops -> Undo restores both template and split day 2
  // The list stays closed while a plan or a split says what is next.
  await page.getByRole("button", { name: "Remove template Pull Day", exact: true }).click();
  await page.getByRole("button", { name: "Remove template", exact: true }).click();
  await expect(splitCard).toContainText("Push Day");
  await page.getByRole("button", { name: "Undo", exact: true }).click();
  await expect(splitCard).toHaveCount(0);
  await page.getByRole("button", { name: "More options for Pull Day", exact: true }).click();
  await page.getByRole("menuitem", { name: "Delete" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: /Delete|Remove/ }).click();
  await expect(splitCard).toContainText("Day 2 of 2");
  await expect(splitCard).toContainText("Pull Day");

  // B3 + QoL #12: Auto-preview multi-day batch; clearing date disables Schedule
  await page.getByRole("button", { name: /^Log something/ }).click();
  await page.getByRole("button", { name: /Import workout/ }).click();
  await dialog.getByLabel("FITLOG workout text").fill(twoTemplates);
  await expect(dialog.getByLabel("FITLOG workout text")).toBeVisible();
  await dialog.getByLabel("Scheduled date for Pull Day").fill("");
  await expect(dialog.getByText("Choose a valid date")).toBeVisible();
  await expect(dialog.getByRole("button", { name: "Schedule 2 workouts" })).toBeDisabled();
  expect(pageErrors).toEqual([]);
});

test("Diff warning renders without blocking Save/Start, MuscleMappingDialog closes immediately, and Coach Brief supports multi-workout & templates", async ({ page }) => {
  const pageErrors: string[] = [];
  page.on("pageerror", (error) => pageErrors.push(error.message));

  const prior = makeSeedWorkout("Prior Lift", 0, "Barbell Bench Press");
  prior.date = localDaysAgo(2);
  const unmapped = makeSeedWorkout("Unmapped Lift", 1, "Cable Zercher Press");
  unmapped.date = localDaysAgo(1);
  await page.goto("/");
  await seedTrainingState(page, makeSeedState([prior, unmapped]));
  await page.reload();

  // QoL #12: +85 lb jump warning renders immediately without mandatory acknowledgment gate
  await startFromToday(page, /Import workout/);
  const importDialog = page.getByRole("dialog", { name: "Paste your plan" });
  await importDialog.getByLabel("FITLOG workout text").fill(`[FITLOG:3]
WORKOUT|Big Jump|2026-12-01
EXERCISE|Barbell Bench Press
SET|8|185 lb total|RIR 2
[/FITLOG]`);
  await expect(importDialog.locator(".import-diff-badge--warn")).toContainText("+85 lb");
  await expect(importDialog.getByRole("button", { name: "Save for later", exact: true })).toBeEnabled();
  await importDialog.getByRole("button", { name: "Close", exact: true }).first().click();

  // Coach Brief multi-day & templates request options
  await startFromToday(page, /Ask your AI chat/);
  const coachDialog = page.getByRole("dialog", { name: "Summary for your AI" });
  await coachDialog.getByRole("button", { name: "Next few workouts", exact: true }).click();
  await coachDialog.getByRole("group", { name: "How many workouts" }).getByRole("button", { name: "3", exact: true }).click();
  await coachDialog.locator("details", { hasText: "Preview exact text" }).locator("summary").click();
  await expect(coachDialog.locator("pre")).toContainText("provide exactly 3 separate importable workouts");
  await coachDialog.getByRole("button", { name: "Workout templates", exact: true }).click();
  await coachDialog.getByLabel("Split / routine style").fill("Upper / Lower");
  await expect(coachDialog.locator("pre")).toContainText("Upper / Lower");
  await coachDialog.getByRole("button", { name: "Close", exact: true }).first().click();

  // P0: MuscleMappingDialog closes immediately on Save reviewed
  await page.locator(".mobile-nav").getByRole("tab", { name: "Progress", exact: true }).click();
  await page.getByRole("tab", { name: "Lifts", exact: true }).click();
  await page.locator(".coverage-unmapped-chip", { hasText: "Cable Zercher Press" }).click();
  const mapDialog = page.getByRole("dialog", { name: "Cable Zercher Press" });
  await mapDialog.locator("fieldset").first().getByText("Chest", { exact: true }).click();
  await mapDialog.getByRole("button", { name: "Save", exact: true }).click();
  await expect(mapDialog).toBeHidden();
  expect(pageErrors).toEqual([]);
});
