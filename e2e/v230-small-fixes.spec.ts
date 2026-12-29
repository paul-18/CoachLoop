import { expect, test, type Page } from "@playwright/test";
import { defaultState, localDate, makeExercise, makeSet, makeWorkout, type TrainingState, type WorkoutSession } from "../app/domain/training-types";
import { templateWorkoutDraft } from "../app/domain/workout-copy";
import { seedTrainingState } from "./helpers/seed-training-state";

const session = (name: string, ago: number, status: WorkoutSession["status"] = "completed"): WorkoutSession => {
  const date = new Date(); date.setDate(date.getDate() - ago);
  const exercise = { ...makeExercise("lb", 90, "Barbell Bench Press"), sets: [0, 1, 2].map((index) => makeSet("lb", { plannedReps: "5", plannedWeight: 180, actualReps: "5", actualWeight: 180, loadType: "weighted", weightMode: "total", completed: status === "completed" || index < 2 })) };
  return { ...makeWorkout("lb", 90, name), date: localDate(date), status, completedAt: status === "completed" ? date.toISOString() : null, exercises: [exercise], cardio: [], blockOrder: [{ type: "exercise", id: exercise.id }] };
};
async function load(page: Page, changes: Partial<TrainingState>) {
  await page.goto("/");
  await expect(async () => {
    await seedTrainingState(page, { ...defaultState(), ...changes });
    await page.reload();
    await expect(page.locator(".topline")).toContainText("Today", { timeout: 3000 });
  }).toPass();
}
const noOverflow = async (page: Page) => expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);

test("v230: Remove set is in sight without scrolling, and works", async ({ page }) => {
  const active = session("Push", 0, "active");
  await load(page, { workouts: [active], activeWorkoutId: active.id });
  await page.getByRole("button", { name: /Workout in progress/ }).first().click();
  await page.getByRole("button", { name: /Options for Barbell Bench Press, Set 1/ }).click();
  const menu = page.getByRole("menu"), remove = page.getByRole("menuitem", { name: "Remove set" });
  await expect(remove).toBeVisible();
  // The menu grows a little while it opens.
  await expect.poll(async () => (await remove.boundingBox())!.height).toBeGreaterThanOrEqual(44);
  const [box, area] = [(await remove.boundingBox())!, (await menu.boundingBox())!];
  expect(box.y + box.height).toBeLessThanOrEqual(area.y + area.height + 1);
  // The last ordinary choice can still be reached above it.
  const last = page.getByRole("menuitem").nth(-2);
  await last.scrollIntoViewIfNeeded();
  await menu.evaluate((element) => { element.scrollTop = element.scrollHeight; });
  await expect.poll(async () => { const item = (await last.boundingBox())!; return item.y + item.height <= (await remove.boundingBox())!.y + 1; }).toBe(true);
  await remove.click();
  await expect(page.getByRole("button", { name: /Options for Barbell Bench Press, Set 3/ })).toHaveCount(0);
});

test("v230: a split day added to Today is shown once", async ({ page }) => {
  const push = templateWorkoutDraft(session("Push", 1)), pull = templateWorkoutDraft(session("Pull", 2));
  await load(page, { workouts: [session("Push", 1), push, pull], settings: { ...defaultState().settings, splitRotation: { templateIds: [push.id, pull.id], lastCompletedTemplateId: null } } });
  await expect(page.locator(".split-next-card")).toBeVisible();
  await page.locator(".split-next-card").getByRole("button", { name: "Preview" }).click();
  await page.getByRole("button", { name: "Queue for Today" }).click();
  await expect(page.getByRole("button", { name: "Preview Push", exact: true })).toBeVisible();
  await expect(page.locator(".split-next-card")).toHaveCount(0);
});

test("v230: Log an activity on an empty Cardio page opens the list on Today", async ({ page }) => {
  await load(page, { workouts: [session("Push", 1)] });
  await page.locator("#mobile-tab-progress").click();
  await page.getByRole("tab", { name: "Cardio", exact: true }).click();
  await page.getByRole("button", { name: "Log an activity" }).click();
  const list = page.getByRole("dialog");
  await expect(list.getByRole("button", { name: "Run", exact: true })).toBeVisible();
  await list.getByRole("button", { name: "Close" }).click();
  await expect(list).toHaveCount(0);
  // Coming back to Today later does not open it again.
  await page.locator("#mobile-tab-progress").click();
  await page.locator("#mobile-tab-today").click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
});

test("v230: the result ranges take two rows", async ({ page }) => {
  await load(page, { workouts: [session("Push", 1)] });
  await page.locator("#mobile-tab-coach").click();
  await page.getByRole("button", { name: "Talk about my results" }).click();
  // Verdana is much wider than the iPhone font.
  for (const [width, height, font] of [[390, 844, ""], [402, 874, ""], [390, 844, "Verdana, DejaVu Sans"]] as const) {
    if (font) await page.addStyleTag({ content: `.coach-range * { font-family:${font} !important; }` });
    await page.setViewportSize({ width, height });
    const tops = await page.locator(".coach-range button").evaluateAll((buttons) => buttons.map((button) => Math.round(button.getBoundingClientRect().top)));
    expect(tops).toHaveLength(7);
    expect(new Set(tops).size).toBe(2);
    await noOverflow(page);
  }
});
