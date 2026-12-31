import { expect, test, type Page } from "@playwright/test";
import { makeSet, type TrainingSet } from "../app/domain/training-types";
import { makeSeedState, makeSeedWorkout, seedTrainingState } from "./helpers/seed-training-state";

const set = (extra: Partial<TrainingSet> = {}) => makeSet("lb", { plannedReps: "8", plannedWeight: 50, loadType: "weighted", weightMode: "total", ...extra });

async function openPair(page: Page, row: TrainingSet[], curl: TrainingSet[]) {
  await page.goto("/");
  await expect(async () => {
    const workout = makeSeedWorkout("Pairs", 1), first = workout.exercises[0]!;
    const exercises = [{ ...first, id: "ex-row", name: "Barbell Row", supersetId: "pair", restSec: 90, sets: row }, { ...first, id: "ex-curl", name: "Barbell Curl", supersetId: "pair", restSec: 90, sets: curl }];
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

test("v239: a skipped warm-up neither shows its plates for the next set nor pulls the page away at the end", async ({ page }) => {
  const heavy = { plannedWeight: 135 }, [warm, r1, r2] = [set({ warmup: true, plannedWeight: 95 }), set(heavy), set(heavy)];
  const [c1, c2] = [set({ plannedWeight: 65 }), set({ plannedWeight: 65, plannedRpe: "8" })];
  await openPair(page, [warm, r1, r2], [c1, c2]);
  await page.getByRole("button", { name: "Show all 3 sets" }).click();
  await tick(page, r1); await tick(page, c1);
  await next(page, r2);
  const plates = page.locator(".superset-plate-visualizers");
  await expect(plates).toContainText("45 lb per side");
  await expect(plates).not.toContainText("25 lb per side");
  await tick(page, r2); await next(page, c2);
  await expect(plates).toContainText("10 lb per side");
  await expect(plates).not.toContainText("25 lb per side");
  await row(page, c2).getByRole("button", { name: /^(Complete|Mark|Done)/i }).first().click();
  await expect(page.getByRole("group", { name: "How hard was the last set?" })).toBeInViewport();
});
