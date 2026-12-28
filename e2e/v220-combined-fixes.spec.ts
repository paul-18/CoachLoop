import { expect, test, type Page } from "@playwright/test";
import { defaultState, makeCardio, makeExercise, makeSet, makeWorkout, type CardioEntry, type TrainingSet, type TrainingState, type WorkoutSession } from "../app/domain/training-types";
import { seedTrainingState } from "./helpers/seed-training-state";

const now = () => new Date().toISOString();
const day = (ago = 0) => { const date = new Date(); date.setDate(date.getDate() - ago); return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`; };
const set = (changes: Partial<TrainingSet> = {}) => makeSet("lb", { plannedReps: "5", plannedWeight: 100, loadType: "weighted", weightMode: "total", ...changes });
function plan(lifts: [string, TrainingSet[]][], cardio: CardioEntry[] = [], changes: Partial<WorkoutSession> = {}): WorkoutSession {
  const exercises = lifts.map(([name, sets]) => ({ ...makeExercise("lb", 90, name), sets }));
  return { ...makeWorkout("lb", 90, "Push day"), date: day(), status: "planned", exercises, cardio, blockOrder: [...exercises.map((item) => ({ type: "exercise" as const, id: item.id })), ...cardio.map((item) => ({ type: "activity" as const, id: item.id }))], ...changes };
}
async function load(page: Page, changes: Partial<TrainingState>) {
  await page.goto("/");
  await expect(async () => {
    await seedTrainingState(page, { ...defaultState(), ...changes });
    await page.reload();
    await expect(page.locator(".topline")).toContainText("Today", { timeout: 3000 });
    await expect(page.getByRole("button", { name: /Start Push day|^Log something/ }).first()).toBeVisible({ timeout: 3000 });
  }).toPass();
}
const start = (page: Page) => page.getByRole("button", { name: "Start Push day" }).first().click();
const noOverflow = async (page: Page) => expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);

test("v220: Return to planned gives back what was taken out", async ({ page }) => {
  await load(page, { workouts: [plan([["Barbell Bench Press", [set(), set()]], ["Barbell Row", [set()]]])] });
  await start(page);
  // Before the first set, the rest leads to set 1.
  await page.getByRole("button", { name: "Start rest" }).first().click();
  await expect(page.locator(".rest-next")).toContainText("Set 1");
  await page.getByRole("button", { name: "Options for Barbell Row", exact: true }).click();
  await page.getByRole("menuitem", { name: /Remove/ }).last().click();
  const sure = page.getByRole("alertdialog");
  if (await sure.isVisible().catch(() => false)) await sure.getByRole("button").last().click();
  await expect(page.getByRole("button", { name: "Options for Barbell Row", exact: true })).toHaveCount(0);
  await page.getByRole("button", { name: "Discard", exact: true }).click();
  await page.getByRole("button", { name: "Return to planned" }).click();
  await expect(page.getByText("Barbell Row").first()).toBeVisible();
  await noOverflow(page);
});

test("v220: a quick double tap on Undo takes off one round", async ({ page }) => {
  await load(page, { workouts: [plan([["Barbell Row", [set()]]], [makeCardio("grappling", "Grappling")])] });
  await start(page);
  await page.getByText("Log", { exact: true }).first().click();
  const count = page.locator(".routine-rounds-count"), add = page.getByRole("button", { name: "Done round" });
  for (let round = 1; round <= 3; round += 1) { await add.click(); await expect(count).toContainText(`${round} round`); }
  const undo = (await page.locator("[data-sonner-toast][data-front=true] [data-button]").boundingBox())!;
  const x = undo.x + undo.width / 2, y = undo.y + undo.height / 2;
  await page.mouse.click(x, y);
  await page.mouse.click(x, y);
  await expect(count).toContainText("2 round");
  await page.waitForTimeout(600);
  await expect(count).toContainText("2 round");
});

test("v220: bodyweight on Progress follows the unit you picked", async ({ page }) => {
  const settings = { ...defaultState().settings, defaultUnit: "kg" as const };
  await load(page, { settings, workouts: [plan([["Barbell Row", [set({ completed: true, actualReps: "5", actualWeight: 100 })]]], [], { status: "completed", completedAt: now(), date: day(1) })], bodyweightEntries: [{ id: "b1", date: day(5), weight: 149, unit: "lb", updatedAt: now() }] });
  await page.getByRole("tab", { name: "Progress", exact: true }).click();
  await page.locator("#progress-tab-body").click();
  const card = page.locator(".bodyweight-quicklog");
  await expect(card).toContainText("67.6 kg");
  await expect(card).toContainText("as 149 lb");
  await noOverflow(page);
});
