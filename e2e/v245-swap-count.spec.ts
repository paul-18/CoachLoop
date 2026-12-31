import { expect, test } from "@playwright/test";
import { makeSet, type WorkoutSession } from "../app/domain/training-types";
import { substituteExercise } from "../app/domain/training-workflow";
import { makeSeedState, makeSeedWorkout, seedTrainingState } from "./helpers/seed-training-state";

test("v245: after a swap in round 2, Today and the workout agree on the count and on what is next", async ({ page }) => {
  await page.goto("/");
  await expect(async () => {
    const workout = makeSeedWorkout("Swap count", 1), first = workout.exercises[0]!;
    const exercises = ["Barbell Row", "Barbell Curl"].map((name, index) => ({ ...first, id: `ex-${index}`, name, restSec: 60, supersetId: "pair", sets: [0, 1].map((set) => makeSet("lb", { plannedReps: "8", actualReps: set ? "" : "8", completed: !set, plannedWeight: 95, loadType: "weighted", weightMode: "total" })) }));
    const active = substituteExercise({ ...(workout as WorkoutSession), status: "active", completedAt: null, startedAt: new Date().toISOString(), exercises, cardio: [], blockOrder: exercises.map((item) => ({ type: "exercise" as const, id: item.id })) }, "ex-1", "Dumbbell Curl", "lb", { reason: "gym_busy" });
    await seedTrainingState(page, { ...makeSeedState([]), workouts: [active], activeWorkoutId: active.id });
    await page.reload();
    await expect(page.locator(".active-workout-card")).toContainText("2/4 done", { timeout: 3000 });
  }).toPass();
  await expect(page.locator(".active-next")).toContainText("Barbell Row");
  await page.locator(".active-workout-card").click();
  await expect(page.getByText("2/4 sets").first()).toBeVisible();
  const cue = page.locator(".superset-cue");
  await expect(cue).toHaveText("Then straight to A2, no rest.");
  await page.locator('[data-exercise-id="ex-0"]').getByRole("button", { name: /^Complete .*2$/i }).click();
  await expect(cue).toHaveText("Straight from A1, no rest.");
  await expect(page.locator(".rest-timer")).toHaveCount(0);
});
