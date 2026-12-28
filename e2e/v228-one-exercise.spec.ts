import { expect, test, type Page } from "@playwright/test";
import { defaultState, makeExercise, makeSet, makeWorkout, type TrainingState, type WorkoutSession } from "../app/domain/training-types";
import { seedTrainingState } from "./helpers/seed-training-state";

/** A Thursday, so "this week", "last week" and "yesterday" are always the same days. */
const NOW = new Date("2026-12-24T12:00:00");
const day = (ago = 0) => { const date = new Date(NOW); date.setDate(date.getDate() - ago); return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`; };
function session(name: string, ago: number, lifts: Array<[string, number]>, status: WorkoutSession["status"] = "completed"): WorkoutSession {
  const done = status === "completed";
  const exercises = lifts.map(([lift, weight]) => ({ ...makeExercise("lb", 90, lift), sets: [0, 1].map(() => makeSet("lb", { plannedReps: "5", plannedWeight: weight, actualReps: done ? "5" : "", actualWeight: done ? weight : null, loadType: "weighted", weightMode: "total", completed: done })) }));
  return { ...makeWorkout("lb", 90, name), date: day(ago), status, completedAt: done ? `${day(ago)}T10:00:00.000Z` : null, exercises, cardio: [], blockOrder: exercises.map((item) => ({ type: "exercise" as const, id: item.id })) };
}
async function load(page: Page, changes: Partial<TrainingState>) {
  await page.clock.setFixedTime(NOW);
  await page.goto("/");
  await expect(async () => {
    await seedTrainingState(page, { ...defaultState(), ...changes });
    await page.reload();
    await expect(page.locator(".topline")).toContainText("Today", { timeout: 3000 });
  }).toPass();
}
const fits = async (page: Page, area: string) => {
  for (const [width, height] of [[390, 844], [874, 402], [1280, 800], [402, 874]] as const) {
    await page.setViewportSize({ width, height });
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
  }
  for (const button of await page.locator(area).getByRole("button").all()) { const box = (await button.boundingBox())!; expect(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(44); }
};

test("v228: one exercise under two names is asked about, joined and undone", async ({ page }) => {
  await load(page, { workouts: [session("Legs", 1, [["Barbell Back Squat", 210]]), session("Legs", 4, [["Back Squat", 205]]), session("Legs", 8, [["Back Squat", 200]])] });
  await page.locator("#mobile-tab-settings").click();
  await expect(page.locator("#settings-exercises")).toContainText("1 to check");
  await page.locator("#settings-exercises").click();
  const card = page.getByRole("region", { name: "Same exercise?" });
  await expect(card).toContainText("Back Squat");
  await expect(card).toContainText("and Barbell Back Squat");
  await fits(page, ".same-exercise");
  await card.getByRole("button", { name: "Count as one" }).click();
  await expect(card).toHaveCount(0);
  await page.getByRole("button", { name: "Undo", exact: true }).click();
  await expect(card).toBeVisible();
  await card.getByRole("button", { name: "Count as one" }).click();

  // One history now, and the saved workout keeps its own name.
  await page.locator("#mobile-tab-progress").click();
  await page.getByRole("tab", { name: "Lifts", exact: true }).click();
  await expect(page.locator("#panel-progress")).toContainText("210");
  await page.locator("#mobile-tab-history").click();
  await page.locator(".history-card > button").first().click();
  await expect(page.locator(".history-card").first()).toContainText("Barbell Back Squat");
});

test("v228: kept apart is not asked again", async ({ page }) => {
  await load(page, { workouts: [session("Legs", 1, [["Barbell Back Squat", 210]]), session("Legs", 4, [["Back Squat", 205]])] });
  await page.locator("#mobile-tab-settings").click();
  await page.locator("#settings-exercises").click();
  await page.getByRole("region", { name: "Same exercise?" }).getByRole("button", { name: "Keep apart" }).click();
  await expect(page.getByRole("region", { name: "Same exercise?" })).toHaveCount(0);
  await page.reload();
  await page.locator("#mobile-tab-settings").click();
  await expect(page.locator("#settings-exercises")).not.toContainText("to check");
});

test("v228: two workouts today each have a line that opens in History", async ({ page }) => {
  const late = session("Pull", 0, [["Lat Pulldown", 100]]);
  await load(page, { workouts: [{ ...late, completedAt: `${day()}T11:00:00.000Z` }, session("Legs", 0, [["Squat", 200]])] });
  const strip = page.locator(".today-done-strip");
  await expect(strip.getByRole("button")).toHaveCount(2);
  await expect(strip).toContainText("Lats");
  await expect(strip).toContainText("Quads");
  await fits(page, ".today-done-strip");
  await strip.getByRole("button", { name: /Legs/ }).click();
  await expect(page.locator("#mobile-tab-history")).toHaveAttribute("aria-current", "page");
  await expect(page.locator(".history-card", { hasText: "Legs" })).toContainText("Squat");
});

test("v228: a short name shows the closest drawing", async ({ page }) => {
  await load(page, { workouts: [session("Leg day", 0, [["Squat", 185], ["Leg Curl", 70]], "planned")] });
  await expect(page.locator(".plan-list-row img")).toHaveCount(2);
});
