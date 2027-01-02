import { expect, test, type Page } from "@playwright/test";
import { addDays, weekOf } from "../app/domain/training-streak";
import { defaultState, localDate, makeCardio, makeWorkout, type StreakBreak, type TrainingState } from "../app/domain/training-types";
import { seedTrainingState } from "./helpers/seed-training-state";

const today = localDate(), monday = weekOf(today), week = (back: number) => addDays(monday, -7 * back);
async function open(page: Page, weeks: number[], streakBreaks: StreakBreak[] = []) {
  const base = defaultState();
  const workouts = weeks.flatMap((days, index) => Array.from({ length: days }, (_, day) => ({ ...makeWorkout("lb", 90, "Run"), id: `w${index}-${day}`, date: addDays(week(weeks.length - index), day), status: "completed" as const, completedAt: `${addDays(week(weeks.length - index), day)}T12:00:00.000Z`, exercises: [], cardio: [{ ...makeCardio("run"), completed: true, actualDurationMin: 20 }] })));
  const state: TrainingState = { ...base, workouts, streakBreaks, settings: { ...base.settings, welcomeChoice: "blank", coachingPromptDismissed: true, streakGoals: [{ from: week(60), days: 3 }] } };
  await page.goto("/");
  await seedTrainingState(page, state);
  await page.reload();
  await expect(page.locator(".today-streak-link")).toBeVisible();
}
const freeze = (start: string): StreakBreak => ({ id: `f-${start}`, kind: "freeze", start, end: addDays(start, 6), updatedAt: new Date().toISOString() });
/** Two quick taps on the same spot, like a thumb that taps twice. */
const tapTwice = async (page: Page, name: string | RegExp) => {
  const button = page.getByRole("dialog").getByRole("button", { name }).last();
  await button.scrollIntoViewIfNeeded();
  const box = (await button.boundingBox())!, x = box.x + box.width / 2, y = box.y + box.height / 2;
  await page.mouse.click(x, y);
  await page.waitForTimeout(120);
  await page.mouse.click(x, y);
};

test("v250: tapping Save twice saves once and opens nothing else", async ({ page }) => {
  await open(page, [3, 3, 3, 3]);
  await page.locator(".today-streak-link").click();
  await page.getByRole("button", { name: "Add a pause" }).click();
  await page.getByRole("dialog").locator("button.streak-day").first().click();
  await tapTwice(page, "Save pause");
  await page.waitForTimeout(600);
  await expect(page.getByRole("dialog", { name: "Your streak" })).toBeVisible();
  await page.getByRole("button", { name: "Freeze a week" }).click();
  await page.locator("button.streak-week:not([disabled])").first().click();
  await tapTwice(page, /^Freeze .*\d$/);
  await page.waitForTimeout(600);
  await expect(page.getByRole("dialog", { name: "Your streak" })).toBeVisible();
  await expect(page.locator(".streak-tiles")).toContainText("0freezes ready");
  // A later tap on the same spot works as usual.
  await page.getByRole("button", { name: "Open training calendar" }).click();
  await expect(page.getByRole("dialog", { name: "Your streak" })).toHaveCount(0);
});

test("v250: tapping Save twice from the card on Today stays on Today", async ({ page }) => {
  await open(page, [3, 3, 3, 3, 1]);
  await page.getByRole("button", { name: "I was sick or away" }).click();
  await tapTwice(page, "Save pause");
  await page.waitForTimeout(600);
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(page.getByRole("heading", { name: "Today", exact: true })).toBeVisible();
});

test("v250: a planned week says so when its freeze was already used", async ({ page }) => {
  await open(page, [3, 3, 3, 3, 1], [freeze(monday)]);
  await page.locator(".today-streak-link").click();
  await expect(page.getByRole("list", { name: "Pauses and freezes this month" })).toContainText("No freeze left for it");
  const row = page.locator(".streak-calendar .streak-week", { has: page.locator(".is-today") });
  await expect(row).toHaveCount(1);
  await expect(row).not.toContainText("frozen");
});

test("v250: with a freeze set aside, the numbers agree", async ({ page }) => {
  await open(page, [3, 3, 3, 3, 3, 3, 3, 3], [freeze(monday)]);
  await page.locator(".today-streak-link").click();
  await expect(page.locator(".streak-tiles")).toContainText("1freeze ready");
  await expect(page.locator(".streak-next")).toHaveText("You have 2 freezes, the most you can keep. 1 is set aside for a week you picked.");
});
