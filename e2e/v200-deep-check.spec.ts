import { expect, test, type Page } from "@playwright/test";
import { makeSeedState, makeSeedWorkout, seedTrainingState } from "./helpers/seed-training-state";
import { closeFirstQuestion } from "./helpers/close-first-question";

const noOverflow = async (page: Page) => expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
const tab = (page: Page, name: string) => page.locator(".mobile-nav").getByRole("tab", { name, exact: true }).click();
const planned = () => {
  const workout = makeSeedWorkout("Push Day", 0, "Barbell Bench Press");
  const now = new Date(), today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
  return { ...workout, date: today, status: "planned", startedAt: null, completedAt: null, exercises: workout.exercises.map((exercise) => ({ ...exercise, sets: [1, 2, 3].map((number) => ({ ...exercise.sets[0]!, id: `set-${number}`, completed: false, actualReps: "", actualWeight: null, plannedReps: "5", plannedWeight: 100, loadType: "weighted" })) })) };
};
async function seed(page: Page, workouts: unknown[]) {
  await page.goto("/");
  await seedTrainingState(page, makeSeedState(workouts as Parameters<typeof makeSeedState>[0]));
  await page.reload();
}
const discard = async (page: Page) => {
  await page.getByRole("button", { name: "Workout options" }).click();
  await page.getByRole("menuitem", { name: "Discard workout" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: /^(Discard|Return)/ }).click();
};

test("v200: Undo stays after discarding, and brings a started plan back with its sets", async ({ page }) => {
  await seed(page, [planned()]);
  await page.getByRole("button", { name: "Start Push Day" }).click();
  await page.locator(".set-check").first().click();
  await expect(page.locator(".set-check.complete")).toHaveCount(1);
  await discard(page);
  await expect(page.getByText("Returned to planned workouts")).toBeVisible();
  await page.waitForTimeout(1200);
  await page.getByRole("button", { name: "Undo", exact: true }).click();
  await expect(page.getByText("Returned to planned workouts")).toHaveCount(0);
  await page.locator(".active-workout-card").first().click();
  await expect(page.locator(".set-check.complete")).toHaveCount(1);
});

test("v200: Undo stays after discarding a workout without a plan", async ({ page }) => {
  await seed(page, [makeSeedWorkout("Push Day", 3, "Barbell Bench Press")]);
  await page.getByRole("button", { name: "Blank workout", exact: true }).click();
  await closeFirstQuestion(page);
  await page.locator(".workout-shell").getByRole("button", { name: "Workout options" }).click();
  await page.getByRole("menuitem", { name: "Discard workout" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: /^Discard/ }).click();
  await page.waitForTimeout(1200);
  await page.getByRole("button", { name: "Undo", exact: true }).click();
  await expect(page.locator(".active-workout-card")).toHaveCount(1);
});

test("v200: a run time can be a watch time, and a slip never becomes another number", async ({ page }) => {
  await seed(page, [makeSeedWorkout("Push Day", 3, "Barbell Bench Press")]);
  await page.getByRole("button", { name: "Log something else" }).click();
  await page.getByRole("button", { name: /^Run/ }).first().click();
  const minutes = page.getByLabel("Minutes"), seconds = page.getByLabel("Seconds");
  await minutes.fill("27:30");
  await expect(minutes).toHaveValue("27");
  await expect(seconds).toHaveValue("30");
  await minutes.fill("2730");
  await expect(minutes).toHaveValue("27");
  await noOverflow(page);
  await page.getByRole("button", { name: "Back to today" }).click();
  await page.getByRole("alertdialog", { name: "Not saved yet" }).getByRole("button", { name: "Keep for later" }).click();
  await page.locator(".active-workout-card").first().click();
  await expect(minutes).toHaveValue("27");
  await expect(seconds).toHaveValue("30");
});

test("v200: retyping the reps of a done set keeps it done", async ({ page }) => {
  await seed(page, [planned()]);
  await page.getByRole("button", { name: "Start Push Day" }).click();
  await page.locator(".set-check").first().click();
  const reps = page.locator('input[id^="reps-"]').first();
  await reps.fill("");
  await expect(page.locator(".set-check.complete")).toHaveCount(1);
  await reps.pressSequentially("12");
  await reps.blur();
  await expect(reps).toHaveValue("12");
  await expect(page.locator(".set-check.complete")).toHaveCount(1);
  await reps.fill("");
  await reps.blur();
  await expect(page.locator(".set-check.complete")).toHaveCount(0);
});

test("v200: adding weight covers every open set, and swap, skip and weight can be undone", async ({ page }) => {
  await seed(page, [planned()]);
  await page.getByRole("button", { name: "Start Push Day" }).click();
  const weights = page.locator('input[id^="weight-"]');
  const count = 3;
  await expect(weights).toHaveCount(count);
  await page.getByRole("button", { name: /^\+\d.* lb$/ }).click();
  for (let index = 0; index < count; index += 1) await expect(weights.nth(index)).toHaveAttribute("placeholder", "105");
  await page.getByRole("button", { name: "Undo", exact: true }).click();
  await expect(weights.first()).toHaveAttribute("placeholder", "100");
  await page.getByRole("button", { name: /^Options for Barbell Bench Press$/ }).click();
  await page.getByRole("menuitem", { name: "Skip the sets left" }).click();
  await page.getByRole("button", { name: "Undo", exact: true }).click();
  await expect(page.locator(".set-check")).toHaveCount(count);
  await page.getByRole("button", { name: "Swap Barbell Bench Press" }).click();
  const sheet = page.getByRole("dialog", { name: /^Swap/ });
  await sheet.getByPlaceholder("Search exercises").fill("goblet");
  await sheet.getByRole("button", { name: /Goblet Squat/i }).first().click();
  await sheet.getByRole("button", { name: "Swap exercise" }).click();
  await page.getByRole("button", { name: "Undo", exact: true }).click();
  await expect(page.locator(".exercise-name-input")).toHaveCount(1);
  await expect(page.locator(".exercise-name-input")).toHaveValue("Barbell Bench Press");
});

test("v200: search finds db press and a misspelled deadlift", async ({ page }) => {
  await seed(page, [makeSeedWorkout("Push Day", 3, "Barbell Bench Press")]);
  await page.getByRole("button", { name: "Blank workout", exact: true }).click();
  await closeFirstQuestion(page);
  await page.getByRole("button", { name: "Add exercise", exact: true }).click();
  const search = page.getByPlaceholder(/Search/);
  await search.fill("db press");
  await expect(page.getByRole("dialog").getByRole("button", { name: /Dumbbell.*Press/i }).first()).toBeVisible();
  await search.fill("deadlfit");
  await expect(page.getByRole("dialog").getByRole("button", { name: /Deadlift/i }).first()).toBeVisible();
});

test("v200: menu rows are easy to hit and the card fits the smallest phone", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await seed(page, [planned()]);
  await page.getByRole("button", { name: "Start Push Day" }).click();
  const more = await page.getByRole("button", { name: "Options for Barbell Bench Press", exact: true }).boundingBox();
  expect(more!.x + more!.width).toBeLessThanOrEqual(320);
  await page.getByRole("button", { name: "Workout options" }).click();
  // The layout height, as the menu grows into place.
  for (const row of await page.getByRole("menuitem").all()) expect(await row.evaluate((item) => (item as HTMLElement).offsetHeight)).toBeGreaterThanOrEqual(44);
  await noOverflow(page);
});

test("v200: logging bodyweight waits for a tap before the keyboard and has no drop-down", async ({ page }) => {
  await seed(page, [makeSeedWorkout("Push Day", 3, "Barbell Bench Press")]);
  await tab(page, "Progress");
  await page.locator("#progress-tab-body").click();
  await page.getByRole("button", { name: "Log bodyweight" }).first().click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.locator("select")).toHaveCount(0);
  expect(await page.evaluate(() => document.activeElement?.tagName)).not.toBe("INPUT");
});

test("v200: Undo for a deleted workout survives a tab change", async ({ page }) => {
  await seed(page, [planned()]);
  await page.getByRole("button", { name: "More options for Push Day" }).click();
  await page.getByRole("menuitem", { name: /Delete/ }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: /Delete/ }).click();
  await expect(page.getByRole("button", { name: "Undo", exact: true })).toBeVisible();
  await tab(page, "History");
  await page.getByRole("button", { name: "Undo", exact: true }).click();
  await tab(page, "Today");
  await expect(page.getByRole("button", { name: "Start Push Day" })).toBeVisible();
});

test("v200: a blank workout with one activity reopens as a full workout, and its first card is named, not swapped", async ({ page }) => {
  await seed(page, [makeSeedWorkout("Push Day", 3, "Barbell Bench Press")]);
  await page.getByRole("button", { name: "Blank workout", exact: true }).click();
  await closeFirstQuestion(page);
  await page.getByRole("button", { name: "Choose exercise" }).click();
  const sheet = page.getByRole("dialog", { name: "Choose exercise" });
  await sheet.getByPlaceholder("Search exercises").fill("goblet");
  await sheet.getByRole("button", { name: /Goblet Squat/i }).first().click();
  await expect(sheet.getByText("The machine was busy")).toHaveCount(0);
  await sheet.getByRole("button", { name: "Use exercise" }).click();
  await expect(page.locator(".exercise-name-input")).toHaveCount(1);
  await expect(page.locator(".exercise-name-input")).toHaveValue(/Goblet Squat/);
});
