import { expect, test, type Page } from "@playwright/test";
import { makeSet, type TrainingSet } from "../app/domain/training-types";
import { makeSeedState, makeSeedWorkout, seedTrainingState } from "./helpers/seed-training-state";

const set = (extra: Partial<TrainingSet> = {}) => makeSet("lb", { plannedReps: "8", plannedWeight: 50, loadType: "weighted", weightMode: "total", ...extra });

async function openPair(page: Page, row: TrainingSet[], curl: TrainingSet[]) {
  await page.goto("/");
  await expect(async () => {
    const workout = makeSeedWorkout("Pairs", 1), first = workout.exercises[0]!;
    const exercises = [{ ...first, id: "ex-row", name: "Cable Row", supersetId: "pair", restSec: 90, sets: row }, { ...first, id: "ex-curl", name: "Barbell Curl", supersetId: "pair", restSec: 90, sets: curl }];
    const active = { ...workout, status: "active" as const, completedAt: null, startedAt: new Date().toISOString(), exercises, cardio: [], blockOrder: exercises.map((item) => ({ type: "exercise" as const, id: item.id })) };
    await seedTrainingState(page, { ...makeSeedState([]), workouts: [active], activeWorkoutId: active.id });
    await page.reload();
    await page.locator(".active-workout-card").first().click({ timeout: 3000 });
    await expect(page.locator(".exercise-title-line .superset-badge").first()).toBeVisible({ timeout: 3000 });
  }).toPass();
}
/** Rows by their set id, so the test reads the same whatever the button says. */
const row = (page: Page, set: TrainingSet) => page.locator(`[data-set-id="${set.id}"]`);
const tick = async (page: Page, set: TrainingSet) => {
  await row(page, set).getByRole("button", { name: /^(Complete|Mark|Done)/i }).first().click();
  await expect(row(page, set)).toHaveClass(/is-complete/);
};
const next = (page: Page, set: TrainingSet) => expect(row(page, set)).toHaveClass(/is-next/);

test("v238: a drop set in a superset comes before the partner and before the rest", async ({ page }) => {
  const [r1, drop, r2, c1, c2] = [set(), set({ dropSet: true, plannedWeight: 30 }), set(), set(), set()];
  await openPair(page, [r1, drop, r2], [c1, c2]);
  await next(page, r1); await tick(page, r1);
  await next(page, drop); await tick(page, drop);
  await next(page, c1);
  await expect(page.locator(".rest-next")).toHaveCount(0);
  await tick(page, c1);
  await expect(page.locator(".rest-next")).toContainText("Cable Row");
  await next(page, r2);
});

test("v238: after a warm-up is left behind, the superset still takes turns and shows the next set", async ({ page }) => {
  const [warm, r1, r2, c1, c2] = [set({ warmup: true, plannedWeight: 20 }), set(), set(), set(), set()];
  await openPair(page, [warm, r1, r2], [c1, c2]);
  await page.getByRole("button", { name: "Show all 3 sets" }).click();
  await tick(page, r1);
  await page.getByRole("button", { name: "Hide later sets" }).click();
  await next(page, c1); await tick(page, c1);
  await next(page, r2);
  await expect(row(page, r2)).toBeVisible();
});
