import { expect, test, type Page } from "@playwright/test";
import { defaultState, makeCardio, makeExercise, makeSet, makeWorkout, type CardioEntry, type TrainingState, type WorkoutSession } from "../app/domain/training-types";
import { seedTrainingState } from "./helpers/seed-training-state";

const day = (ago = 0) => { const date = new Date(); date.setDate(date.getDate() - ago); return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`; };
function done(name: string, ago: number, lifts: string[], cardio: CardioEntry[] = []): WorkoutSession {
  const at = `${day(ago)}T12:00:00.000Z`;
  const exercises = lifts.map((lift) => ({ ...makeExercise("lb", 90, lift), sets: [makeSet("lb", { plannedReps: "8", plannedWeight: 60, actualReps: "8", actualWeight: 60, loadType: "weighted", weightMode: "total", completed: true })] }));
  const activities = cardio.map((item) => ({ ...item, completed: true, actualDurationMin: 40 }));
  return { ...makeWorkout("lb", 90, name), date: day(ago), status: "completed", completedAt: at, exercises, cardio: activities, blockOrder: [...exercises.map((item) => ({ type: "exercise" as const, id: item.id })), ...activities.map((item) => ({ type: "activity" as const, id: item.id }))] };
}
const log = (gap: number) => [done("Legs", gap, ["Goblet Squat", "Leg Curl", "Hip Thrust"]), done("Yoga", gap + 2, [], [makeCardio("yoga")]), done("Walk", gap + 4, [], [makeCardio("walk")])];
async function load(page: Page, changes: Partial<TrainingState>) {
  await page.goto("/");
  await expect(async () => {
    await seedTrainingState(page, { ...defaultState(), ...changes });
    await page.reload();
    await expect(page.locator(".topline")).toContainText("Today", { timeout: 3000 });
    await expect(page.getByRole("button", { name: /^Log something/ })).toBeVisible({ timeout: 3000 });
  }).toPass();
}
const card = (page: Page) => page.locator(".quiet-card");
const noOverflow = async (page: Page) => expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);

test("v221: Today stays as it was for six days", async ({ page }) => {
  await load(page, { workouts: log(6) });
  await expect(card(page)).toHaveCount(0);
});

test("v221: after a week, one tap starts something familiar", async ({ page }) => {
  await load(page, { workouts: log(7) });
  await expect(card(page).getByRole("heading", { name: "7 days since your last workout" })).toBeVisible();
  await expect(card(page).locator(".quiet-usuals button")).toHaveText(["Yoga", "Walk"]);
  await expect(card(page)).not.toContainText("Short on time");
  for (const button of await card(page).getByRole("button").all()) { const box = (await button.boundingBox())!; expect(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(44); }
  for (const [width, height] of [[390, 844], [874, 402], [1280, 800], [402, 874]] as const) { await page.setViewportSize({ width, height }); await noOverflow(page); }
  await card(page).getByRole("button", { name: "Do Legs again" }).click();
  await expect(page.locator(".workout-header")).toContainText("0/3 sets");
  await expect(page.locator(".set-check[aria-pressed='true']")).toHaveCount(0);
});

test("v221: a hidden activity is not suggested, and the X hides the card for good", async ({ page }) => {
  await load(page, { workouts: log(12), settings: { ...defaultState().settings, hiddenActivities: ["yoga"], quickLogActivities: [] } });
  await expect(card(page).locator(".quiet-usuals button")).toHaveText(["Walk"]);
  await card(page).getByRole("button", { name: "Hide this until after my next workout" }).click();
  await expect(card(page)).toHaveCount(0);
  await page.reload();
  await expect(page.getByRole("button", { name: /^Log something/ })).toBeVisible();
  await expect(card(page)).toHaveCount(0);
});

test("v221: messages sit at the bottom and leave the title and the tabs free", async ({ page }) => {
  await load(page, { workouts: [{ ...makeWorkout("lb", 90, "Push day"), date: day(), status: "planned", exercises: [makeExercise("lb", 90, "Barbell Row")], cardio: [] }, ...log(2)] });
  await page.getByRole("button", { name: "Start Push day" }).first().click();
  await page.getByRole("button", { name: "Discard", exact: true }).click();
  await page.getByRole("button", { name: "Return to planned" }).click();
  const message = page.locator("[data-sonner-toast][data-front=true]");
  await expect(message).toContainText("Returned to planned");
  const nav = (await page.locator(".mobile-nav").boundingBox())!;
  await expect.poll(async () => { const box = (await message.boundingBox())!; return box.y > 500 && box.y + box.height <= nav.y; }).toBe(true);
  await noOverflow(page);
});
