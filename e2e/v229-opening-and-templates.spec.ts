import { expect, test, type Page } from "@playwright/test";
import { defaultState, makeExercise, makeSet, makeWorkout, type ExerciseBlock, type TrainingState, type WorkoutSession } from "../app/domain/training-types";
import { repeatWorkoutDraft, templateWorkoutDraft } from "../app/domain/workout-copy";
import { seedTrainingState } from "./helpers/seed-training-state";

const lift = (name: string, weight: number): ExerciseBlock => ({ ...makeExercise("lb", 90, name), sets: [0, 1].map(() => makeSet("lb", { plannedReps: "5", plannedWeight: weight, loadType: "weighted", weightMode: "total" })) });
const session = (exercises: ExerciseBlock[]): WorkoutSession => ({ ...makeWorkout("lb", 90, "Push day"), exercises, cardio: [], blockOrder: exercises.map(({ id }) => ({ type: "exercise" as const, id })) });
const template = () => templateWorkoutDraft(session([lift("Barbell Bench Press", 180), lift("Barbell Row", 100), lift("Lat Pulldown", 120)]));
/** The workout as it stands right before Finish: the first two went up 5 lb. */
function underWay(from: WorkoutSession, changes: Partial<WorkoutSession> = {}): WorkoutSession {
  const draft = repeatWorkoutDraft(from);
  return { ...draft, ...changes, exercises: draft.exercises.map((item, index) => ({ ...item, sets: item.sets.map((set) => ({ ...set, actualReps: "5", actualWeight: set.plannedWeight! + (index < 2 ? 5 : 0), completed: true })) })) };
}
async function load(page: Page, changes: Partial<TrainingState>) {
  await page.goto("/");
  await expect(async () => {
    await seedTrainingState(page, { ...defaultState(), ...changes });
    await page.reload();
    await expect(page.locator(".topline")).toContainText("Today", { timeout: 3000 });
  }).toPass();
}
async function finish(page: Page) {
  await page.getByRole("button", { name: /Workout in progress/ }).first().click();
  await page.getByRole("button", { name: "Finish workout" }).last().click();
  const ask = page.locator("[data-slot=alert-dialog-footer]").getByRole("button", { name: "Finish workout" });
  await expect(ask.or(page.getByText("Session saved"))).toBeVisible();
  if (await ask.isVisible()) await ask.click();
  await expect(page.getByText("Session saved")).toBeVisible();
}
const card = (page: Page) => page.getByRole("region", { name: "Keep for next time?" });
const previewText = async (page: Page) => {
  await page.locator("#mobile-tab-today").click();
  await page.getByRole("button", { name: "Preview template Push day" }).click();
  const text = await page.getByRole("dialog").innerText();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  return text;
};

test("v229: heavier sets are kept in the template, only the ticked ones", async ({ page }) => {
  const from = template(), active = underWay(from);
  await load(page, { workouts: [active, from], activeWorkoutId: active.id });
  await finish(page);
  await expect(card(page)).toContainText("180 → 185 lb");
  await expect(card(page).getByRole("checkbox")).toHaveCount(2);
  for (const [width, height] of [[390, 844], [874, 402], [1280, 800], [402, 874]] as const) {
    await page.setViewportSize({ width, height });
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
  }
  for (const target of [...await card(page).getByRole("button").all(), ...await card(page).locator("label").all()]) expect((await target.boundingBox())!.height).toBeGreaterThanOrEqual(44);
  await card(page).getByRole("checkbox", { name: /Barbell Row/ }).uncheck();
  await card(page).getByRole("button", { name: "Keep", exact: true }).click();
  await expect(card(page)).toHaveCount(0);
  await expect(page.getByText("“Push day” updated for next time")).toBeVisible();
  const text = await previewText(page);
  expect(text).toContain("185");
  expect(text).not.toContain("105");
});

test("v229: Undo and Not now leave the template alone", async ({ page }) => {
  const from = template(), active = underWay(from);
  await load(page, { workouts: [active, from], activeWorkoutId: active.id });
  await finish(page);
  await card(page).getByRole("button", { name: "Keep", exact: true }).click();
  await page.getByRole("button", { name: "Undo", exact: true }).click();
  await expect(card(page)).toBeVisible();
  await card(page).getByRole("button", { name: "Not now" }).click();
  await expect(card(page)).toHaveCount(0);
  expect(await previewText(page)).not.toContain("185");
});

test("v229: a workout from an AI chat is never asked about", async ({ page }) => {
  const from = template(), active = underWay(from, { templateId: undefined, source: "fitlog", startedFromPlan: true });
  await load(page, { workouts: [active, from], activeWorkoutId: active.id });
  await finish(page);
  await expect(card(page)).toHaveCount(0);
});

for (const reducedMotion of ["no-preference", "reduce"] as const) {
  test(`v229: the opening animation leaves by itself (${reducedMotion})`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion });
    await page.goto("/");
    await expect(page.locator("#opening")).toHaveCount(0);
    await expect(page.locator("#root button:visible").first()).toBeVisible();
  });
}
