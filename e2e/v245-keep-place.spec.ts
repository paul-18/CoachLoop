import { expect, test, type Page } from "@playwright/test";
import { makeSet } from "../app/domain/training-types";
import { makeSeedState, makeSeedWorkout, seedTrainingState } from "./helpers/seed-training-state";

const NAMES = ["Barbell Row", "Barbell Curl", "Back Squat", "Lat Pulldown", "Leg Press"];
const top = (page: Page, name: string) => page.getByRole("button", { name: `Options for ${name}`, exact: true }).evaluate((button) => button.getBoundingClientRect().top);

test("v245: the exercise you pair from stays where it is on the screen, and Undo too", async ({ page }) => {
  await page.goto("/");
  await expect(async () => {
    const workout = makeSeedWorkout("Place", 1), first = workout.exercises[0]!;
    const exercises = NAMES.map((name, index) => ({ ...first, id: `ex-${index}`, name, restSec: 60, supersetId: index < 2 ? "pair" : undefined, sets: [0, 1].map(() => makeSet("lb", { plannedReps: "8", plannedWeight: 95, loadType: "weighted", weightMode: "total" })) }));
    const active = { ...workout, status: "active" as const, completedAt: null, startedAt: new Date().toISOString(), exercises, cardio: [], blockOrder: exercises.map((item) => ({ type: "exercise" as const, id: item.id })) };
    await seedTrainingState(page, { ...makeSeedState([]), workouts: [active], activeWorkoutId: active.id });
    await page.reload();
    await page.locator(".active-workout-card").first().click({ timeout: 3000 });
    await expect(page.locator(".exercise-title-line").first()).toBeVisible({ timeout: 3000 });
  }).toPass();
  // Picking a pair above brings two cards from over this one to under it.
  const squat = page.getByRole("button", { name: "Options for Back Squat", exact: true });
  await squat.evaluate((button) => window.scrollBy({ top: button.getBoundingClientRect().top - 420, behavior: "instant" }));
  const start = await top(page, "Back Squat");
  await squat.click();
  await page.getByRole("menuitem", { name: "Superset with…" }).click();
  await page.getByRole("dialog").getByRole("button", { name: /^Barbell Row/ }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(page.locator(".superset-badge").filter({ hasText: "A3" }).first()).toBeVisible();
  expect(await page.locator(".exercise-title-line input").evaluateAll((inputs) => inputs.map((input) => (input as HTMLInputElement).value))).toEqual(["Back Squat", "Barbell Row", "Barbell Curl", "Lat Pulldown", "Leg Press"]);
  // It is the first card now, so the page can only scroll up as far as its top.
  await expect(squat).toBeInViewport();
  await page.getByRole("button", { name: "Undo", exact: true }).click();
  await expect(squat).toBeInViewport();
  expect(await page.locator(".exercise-title-line input").evaluateAll((inputs) => inputs.map((input) => (input as HTMLInputElement).value))).toEqual(NAMES);
  // Lower down there is room, so it does not move at all.
  const press = page.getByRole("button", { name: "Options for Leg Press", exact: true });
  await press.evaluate((button) => window.scrollBy({ top: button.getBoundingClientRect().top - 420, behavior: "instant" }));
  const pressTop = await top(page, "Leg Press");
  await press.click();
  await page.getByRole("menuitem", { name: "Superset with…" }).click();
  await page.getByRole("dialog").getByRole("button", { name: /^Lat Pulldown/ }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  expect(Math.abs(await top(page, "Leg Press") - pressTop)).toBeLessThan(3);
  expect(start).toBeGreaterThan(0);
});
