import { expect, test, type Page } from "@playwright/test";
import { defaultState, localDate, makeCardio, makeExercise, makeSet, makeWorkout, type TrainingState, type WorkoutSession } from "../app/domain/training-types";
import { seedTrainingState } from "./helpers/seed-training-state";

/** A dead hang saved with the boxes of a sled, as an older paste left it, beside a lift. */
async function open(page: Page) {
  const effort = (id: string) => ({ id, plannedDistanceM: null, actualDistanceM: null, plannedDurationSec: 30, actualDurationSec: null, plannedLoad: null, actualLoad: null, completed: false });
  const hang = { ...makeCardio("force", "Dead Hang"), id: "hang", loggingStyle: "efforts" as const, effortRestSec: 60, efforts: [effort("a"), effort("b")] };
  const row = { ...makeExercise("lb", 90, "Barbell Row"), sets: [makeSet("lb", { plannedReps: "8", plannedWeight: 100, loadType: "weighted" })] };
  const workout: WorkoutSession = { ...makeWorkout("lb", 90, "Pull"), status: "active", startedAt: new Date().toISOString(), date: localDate(), exercises: [row], cardio: [hang], blockOrder: [{ type: "activity", id: "hang" }, { type: "exercise", id: row.id }] };
  await page.goto("/");
  await seedTrainingState(page, { ...defaultState(), workouts: [workout], activeWorkoutId: workout.id });
  await page.reload();
  await page.locator(".active-workout-card").click();
  const folded = page.getByRole("button", { name: "Log Dead Hang" });
  await expect(folded.or(page.locator(".effort-table"))).toBeVisible();
  if (await folded.count()) await folded.click();
}
const saved = (page: Page) => page.evaluate(() => new Promise<unknown>((resolve, reject) => {
  const request = indexedDB.open("coach-loop", 4);
  request.onerror = () => reject(request.error);
  request.onsuccess = () => { const get = request.result.transaction("app").objectStore("app").get("training-state"); get.onsuccess = () => { request.result.close(); resolve(get.result); }; };
})) as Promise<TrainingState>;
const ask = async (page: Page, name: string) => {
  await page.getByRole("button", { name: `Options for ${name}`, exact: true }).click();
  await page.getByRole("menuitem", { name: "Not showing right?" }).click();
  await expect(page.getByRole("dialog", { name: "How do you log it?" })).toBeVisible();
};

test("v248: a dead hang with sled boxes becomes a timed hold in three taps, and it is remembered", async ({ page }) => {
  await open(page);
  await expect(page.locator(".effort-table")).toBeVisible();
  await ask(page, "Dead Hang");
  const choices = page.locator(".log-as button");
  await expect(choices).toHaveCount(7);
  await expect(page.locator(".log-as button[aria-pressed=true]")).toContainText("Distance and load");
  for (const box of await choices.all()) expect((await box.boundingBox())!.height).toBeGreaterThanOrEqual(44);
  expect(await page.evaluate(() => document.activeElement?.matches("input, textarea"))).toBe(false);
  await choices.filter({ hasText: "Hold for time" }).click();
  await expect(page.locator(".effort-table")).toHaveCount(0);
  await expect(page.getByRole("button", { name: /^Start the timer for Dead Hang/ })).toContainText("Start 30 sec");
  for (const [width, height] of [[390, 844], [874, 402], [1280, 800], [402, 874]] as const) { await page.setViewportSize({ width, height }); expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0); }
  await page.reload();
  await page.locator(".active-workout-card").click();
  await expect(page.getByRole("button", { name: /^Start the timer for Dead Hang/ })).toBeVisible();
  const state = await saved(page);
  expect(state.customExercises?.map((item) => [item.name, item.trackingType])).toEqual([["Dead Hang", "bodyweight_optional_load_time"]]);
  expect(state.workouts[0]!.blockOrder?.map((item) => item.type)).toEqual(["exercise", "exercise"]);
});

test("v248: boxes that would lose a logged set cannot be picked", async ({ page }) => {
  await open(page);
  await page.getByRole("button", { name: "Complete Barbell Row, Set 1", exact: true }).click();
  await page.getByRole("button", { name: "Review Barbell Row" }).click();
  await ask(page, "Barbell Row");
  const choice = (text: string) => page.locator(".log-as button").filter({ hasText: text });
  await expect(choice("Hold for time")).toBeDisabled();
  await expect(choice("Distance and load")).toBeDisabled();
  await expect(choice("Bodyweight reps")).toBeEnabled();
  await expect(page.getByRole("dialog")).toContainText("would lose sets you already logged");
});

test("v248: just tick it off, and back again, on every screen size", async ({ page }) => {
  await open(page);
  await ask(page, "Dead Hang");
  for (const [width, height] of [[390, 844], [874, 402], [1280, 800], [402, 874]] as const) {
    await page.setViewportSize({ width, height });
    const last = page.locator(".log-as button").last();
    await last.scrollIntoViewIfNeeded();
    const box = (await last.boundingBox())!;
    expect(box.y + box.height).toBeLessThanOrEqual(height);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
  }
  await page.locator(".log-as button").filter({ hasText: "Just tick it off" }).click();
  await expect(page.getByRole("button", { name: "Complete Dead Hang", exact: true })).toBeVisible();
  await ask(page, "Dead Hang");
  await page.locator(".log-as button").filter({ hasText: "Time only" }).click();
  await expect(page.locator(".tick-item")).toHaveCount(0);
  await ask(page, "Dead Hang");
  await expect(page.locator(".log-as button[aria-pressed=true]")).toContainText("Time only");
  await page.locator(".log-as button").filter({ hasText: "Hold for time" }).click();
  await expect(page.getByRole("button", { name: /^Start the timer for Dead Hang/ })).toBeVisible();
});
