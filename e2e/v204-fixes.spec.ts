import { expect, test, type Page } from "@playwright/test";
import { makeSeedState, makeSeedWorkout, seedTrainingState } from "./helpers/seed-training-state";

async function finishWithOtherReps(page: Page, changes: Record<string, unknown>) {
  const base = makeSeedWorkout("Pull day", 0) as unknown as { exercises: Array<{ sets: Array<Record<string, unknown>> }> };
  const workout = { ...base, status: "active", completedAt: null, startedAt: new Date().toISOString(), ...changes } as unknown as { id: string; exercises: Array<{ sets: Array<Record<string, unknown>> }> };
  workout.exercises[0]!.sets = [{ ...workout.exercises[0]!.sets[0]!, plannedReps: "10", plannedWeight: 100, actualReps: "8", actualWeight: 100, completed: true, completedAsPlanned: false, skipped: false }];
  await page.goto("/");
  await seedTrainingState(page, { ...makeSeedState([workout] as unknown as Parameters<typeof makeSeedState>[0]), activeWorkoutId: workout.id } as Parameters<typeof seedTrainingState>[1]);
  await page.reload();
  await page.getByRole("button", { name: /^Workout in progress/ }).click();
  await page.getByRole("button", { name: "Review", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Finish workout" })).toBeVisible();
}

test("v204: finishing a workout nobody planned does not say it changed from a plan", async ({ page }) => {
  await finishWithOtherReps(page, { startedFromPlan: undefined, source: "manual" });
  await expect(page.getByText(/Changed from plan/)).toHaveCount(0);
});

test("v204: finishing a planned workout still lists what changed", async ({ page }) => {
  await finishWithOtherReps(page, { startedFromPlan: true });
  await expect(page.getByText("Changed from plan · 1")).toBeVisible();
});
