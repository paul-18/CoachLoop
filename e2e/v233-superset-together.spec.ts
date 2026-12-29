import { expect, test } from "@playwright/test";
import { makeSeedState, makeSeedWorkout, seedTrainingState } from "./helpers/seed-training-state";

test("v233: a superset moves together and is never split", async ({ page }) => {
  await page.goto("/");
  await expect(async () => {
    const base = makeSeedState([]);
    const workout = makeSeedWorkout("Upper", 1);
    const first = workout.exercises[0]!;
    const exercise = (name: string, supersetId?: string) => ({ ...first, id: `ex-${name}`, name, sets: first.sets.map((set, index) => ({ ...set, id: `${name}-${index}`, completed: false })), ...(supersetId ? { supersetId } : {}) });
    const exercises = [exercise("Bench Press", "pair"), exercise("Cable Row", "pair"), exercise("Cable Fly")];
    const active = { ...workout, status: "active" as const, completedAt: null, startedAt: new Date().toISOString(), exercises, cardio: [], blockOrder: exercises.map((item) => ({ type: "exercise" as const, id: item.id })) };
    await seedTrainingState(page, { ...base, workouts: [active], activeWorkoutId: active.id });
    await page.reload();
    await page.locator(".active-workout-card").first().click({ timeout: 3000 });
    await expect(page.locator(".exercise-title-line .superset-badge").first()).toBeVisible({ timeout: 3000 });
  }).toPass();
  const names = () => page.getByRole("button", { name: /^Options for (Bench Press|Cable Row|Cable Fly)$/ }).evaluateAll((all) => all.map((item) => item.getAttribute("aria-label")!.replace("Options for ", "")));
  const choose = async (name: string, item: RegExp) => {
    await page.getByRole("button", { name: `Options for ${name}`, exact: true }).click();
    await page.getByRole("menuitem", { name: item }).click();
  };
  await expect.poll(names).toEqual(["Bench Press", "Cable Row", "Cable Fly"]);
  await choose("Bench Press", /^Do later/);
  await expect(page.getByText("Superset moved to the end of this workout")).toBeVisible();
  await expect.poll(names).toEqual(["Cable Fly", "Bench Press", "Cable Row"]);
  await expect(page.locator(".exercise-title-line .superset-badge")).toHaveText(["A1", "A2"]);
  await choose("Cable Fly", /^Move down/);
  await expect.poll(names).toEqual(["Bench Press", "Cable Row", "Cable Fly"]);
  await choose("Bench Press", /^Move down/);
  await expect.poll(names).toEqual(["Cable Row", "Bench Press", "Cable Fly"]);
  await expect(page.locator(".exercise-title-line .superset-badge")).toHaveText(["A1", "A2"]);
});
