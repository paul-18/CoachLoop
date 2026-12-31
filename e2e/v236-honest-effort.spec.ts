import { expect, test, type Page } from "@playwright/test";
import { defaultState, localDate, makeExercise, makeSet, makeWorkout, type ExerciseBlock, type TrainingSet, type WorkoutSession } from "../app/domain/training-types";
import { seedTrainingState } from "./helpers/seed-training-state";

const todo = (more: Partial<TrainingSet> = {}) => makeSet("lb", { plannedReps: "5", plannedWeight: 185, loadType: "weighted", weightMode: "total", plannedRpe: "7", ...more });
const did = (more: Partial<TrainingSet> = {}) => todo({ actualReps: "5", actualWeight: 185, completed: true, completedAsPlanned: true, ...more });
const lift = (name: string, sets: TrainingSet[], supersetId?: string): ExerciseBlock => ({ ...makeExercise("lb", 90, name), sets, ...(supersetId ? { supersetId } : {}) });
const live = (exercises: ExerciseBlock[]): WorkoutSession => ({ ...makeWorkout("lb", 90, "Push"), status: "active", startedAt: new Date().toISOString(), startedFromPlan: true, date: localDate(), exercises, cardio: [], blockOrder: exercises.map((item) => ({ type: "exercise" as const, id: item.id })) });

async function open(page: Page, exercises: ExerciseBlock[], older: WorkoutSession[] = []) {
  const workout = live(exercises);
  await page.goto("/");
  await seedTrainingState(page, { ...defaultState(), workouts: [workout, ...older], activeWorkoutId: workout.id });
  await page.reload();
  await page.locator(".active-workout-card").click();
}
const tick = (page: Page, name: string, set: number) => page.getByRole("button", { name: `Complete ${name}, Set ${set}`, exact: true }).click();
const question = (page: Page) => page.getByRole("group", { name: "How hard was the last set?" });
const add = (page: Page) => page.getByRole("button", { name: "Add effort" });
const wide = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth - innerWidth);

test("v236: the question appears after the last working set, leaves, and Add effort stays", async ({ page }) => {
  await open(page, [lift("Barbell Bench Press", [todo(), todo()]), lift("Barbell Row", [todo(), todo()])]);
  await tick(page, "Barbell Bench Press", 1);
  await expect(question(page)).toHaveCount(0);
  // A rest from another exercise is running while the last set is ticked.
  await tick(page, "Barbell Row", 1);
  await expect(question(page)).toHaveCount(0);
  await tick(page, "Barbell Bench Press", 2);
  await expect(question(page)).toContainText("185 lb × 5 · plan was RPE 7");
  // Nothing takes the focus into a box, so no keyboard, and the rest runs on in full view.
  expect(await page.evaluate(() => document.activeElement?.matches("input, textarea"))).toBe(false);
  const rest = page.locator(".rest-timer");
  await expect(rest).toBeVisible();
  await page.waitForTimeout(600);
  const bar = (await rest.boundingBox())!, box = (await page.locator(".effort-passing").boundingBox())!;
  expect(box.y).toBeGreaterThanOrEqual(bar.y + bar.height - 1);
  await expect(question(page)).toHaveCount(0, { timeout: 8000 });
  await expect(rest).toBeVisible();
  await expect(add(page)).toBeVisible();
  const size = (await add(page).boundingBox())!;
  expect(Math.min(size.width, size.height)).toBeGreaterThanOrEqual(44);
  // It is still there after leaving and coming back.
  await page.reload();
  await page.locator(".active-workout-card").click();
  await expect(question(page)).toHaveCount(0);
  await add(page).click();
  await page.waitForTimeout(6000);
  await expect(question(page)).toBeVisible();
  await question(page).getByRole("button", { name: "Very hard" }).click();
  await expect(question(page)).toHaveCount(0, { timeout: 4000 });
  await expect(add(page)).toHaveCount(0);
  await page.getByRole("button", { name: "Review Barbell Bench Press" }).click();
  await expect(page.getByRole("button", { name: "Mark Barbell Bench Press, Set 2 incomplete" })).toBeVisible();
  await page.getByText("Effort · optional · recorded").click();
  await expect(page.getByRole("button", { name: "How hard was Set 2? Very hard" })).toContainText("RPE 9");
  await expect(page.getByRole("button", { name: "How hard was Set 1?", exact: true })).toContainText("Choose");
  for (const [width, height] of [[390, 844], [874, 402], [1280, 800], [402, 874]] as const) { await page.setViewportSize({ width, height }); expect(await wide(page)).toBeLessThanOrEqual(0); }
});

test("v236: an answer keeps the set ticked and the rest running, and unticking closes the question", async ({ page }) => {
  await open(page, [lift("Barbell Bench Press", [todo({ plannedRpe: "", plannedRir: "2" })]), lift("Barbell Row", [todo(), todo()])]);
  await tick(page, "Barbell Row", 1);
  await tick(page, "Barbell Bench Press", 1);
  await question(page).getByRole("button", { name: "Hard", exact: true }).click();
  await expect(page.getByRole("button", { name: "Review Barbell Bench Press" })).toContainText("185 lb × 5");
  await expect(page.locator(".rest-timer")).toBeVisible();
  await expect(question(page)).toHaveCount(0, { timeout: 4000 });
  await page.getByRole("button", { name: "Review Barbell Bench Press" }).click();
  await page.getByText("Effort · optional · recorded").click();
  await expect(page.getByRole("button", { name: "How hard was Set 1? Hard" })).toContainText("RIR 2");
  await tick(page, "Barbell Row", 2);
  await expect(question(page)).toBeVisible();
  await page.getByRole("button", { name: "Review Barbell Row" }).click();
  await expect(question(page)).toHaveCount(0);
  await page.waitForTimeout(600);
  await page.getByRole("button", { name: "Mark Barbell Row, Set 2 incomplete" }).click();
  await expect(question(page)).toHaveCount(0);
  await expect(add(page)).toHaveCount(0);
});

test("v236: a superset asks once both are done, A1 and then A2", async ({ page }) => {
  await open(page, [lift("Barbell Bench Press", [todo()], "pair"), lift("Barbell Row", [todo()], "pair")]);
  await tick(page, "Barbell Bench Press", 1);
  await expect(question(page)).toHaveCount(0);
  await expect(add(page)).toHaveCount(0);
  await tick(page, "Barbell Row", 1);
  await expect(question(page)).toHaveCount(1);
  await expect(add(page)).toHaveCount(0);
  const first = (await question(page).boundingBox())!;
  await question(page).getByRole("button", { name: "Comfortable" }).click();
  await expect(async () => { const next = (await question(page).boundingBox())!; expect(next.y).toBeGreaterThan(first.y + 40); await expect(question(page)).toHaveCount(1); }).toPass({ timeout: 5000 });
  await page.getByRole("button", { name: "Close this question" }).click();
  await expect(add(page)).toHaveCount(1);
});

test("v236: no question without a target or for a set to failure", async ({ page }) => {
  await open(page, [lift("Barbell Bench Press", [todo({ plannedRpe: "" })]), lift("Barbell Row", [todo({ failure: true, plannedFailure: true })]), lift("Deadlift", [todo()])]);
  await tick(page, "Barbell Bench Press", 1);
  await tick(page, "Barbell Row", 1);
  await page.waitForTimeout(300);
  await expect(question(page)).toHaveCount(0);
  await expect(add(page)).toHaveCount(0);
});

test("v236: a workout from History has the honest badge and asks nothing", async ({ page }) => {
  const old = { ...live([lift("Overhead Press", [did()])]), id: "old", name: "Old push", status: "completed" as const, completedAt: new Date().toISOString() };
  await page.goto("/");
  await seedTrainingState(page, { ...defaultState(), workouts: [old] });
  await page.reload();
  await page.locator("#mobile-tab-history").click();
  await page.locator("#history-old > button").first().click();
  await expect(page.locator("#history-old .history-plan")).toContainText("Reps and load as planned");
  await page.locator("#history-old").getByRole("button", { name: "Edit", exact: true }).click();
  await expect(page.getByRole("button", { name: "Review Overhead Press" })).toBeVisible();
  await expect(add(page)).toHaveCount(0);
});
