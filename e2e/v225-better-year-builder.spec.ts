import { expect, test, type Page } from "@playwright/test";
import { defaultState, makeCardio, makeExercise, makeSet, makeWorkout, type TrainingState, type WorkoutSession } from "../app/domain/training-types";
import { seedTrainingState } from "./helpers/seed-training-state";

const NOW = new Date("2026-12-28T12:00:00");
const SHOTS = process.env.V225_SHOTS;
const shot = async (page: Page, name: string) => { if (SHOTS) await page.screenshot({ path: `${SHOTS}/${name}.png` }); };
function session(name: string, date: string, lifts: Array<[string, number, string]>, status: WorkoutSession["status"] = "completed", km = 0): WorkoutSession {
  const done = status === "completed";
  const exercises = lifts.map(([lift, weight, reps]) => ({ ...makeExercise("lb", 90, lift), sets: [0, 1].map(() => makeSet("lb", { plannedReps: reps, plannedWeight: weight, actualReps: done ? reps : "", actualWeight: done ? weight : null, loadType: "weighted", weightMode: "total", completed: done })) }));
  return { ...makeWorkout("lb", 90, name), date, status, completedAt: done ? `${date}T10:00:00.000Z` : null, exercises, cardio: km ? [{ ...makeCardio("run"), completed: true, actualDistanceKm: km, actualDurationMin: km * 6 }] : [], blockOrder: exercises.map((item) => ({ type: "exercise" as const, id: item.id })) };
}
async function load(page: Page, changes: Partial<TrainingState>) {
  await page.clock.setFixedTime(NOW);
  await page.goto("/");
  await expect(async () => {
    await seedTrainingState(page, { ...defaultState(), ...changes });
    await page.reload();
    await expect(page.locator(".topline")).toContainText("Today", { timeout: 3000 });
  }).toPass();
}
const noSideways = async (page: Page) => {
  for (const [width, height] of [[390, 844], [874, 402], [1280, 800], [402, 874]] as const) {
    await page.setViewportSize({ width, height });
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
  }
};
const older = () => [
  session("Pull", "2026-12-26", [["Barbell Row", 135, "8"], ["Lat Pulldown", 120, "10"], ["Barbell Biceps Curl", 60, "10"], ["Face Pull", 50, "12"]]),
  session("Legs", "2026-10-06", [["Barbell Back Squat", 225, "5"]], "completed", 12.4), session("Push", "2026-10-08", [["Barbell Bench Press", 175, "5"], ["Cable Fly", 30, "12"]])];

test("v225: the saved card says what went up since last time", async ({ page }) => {
  await load(page, { workouts: [...older(), session("Pull", "2026-12-28", [["Barbell Row", 140, "8"], ["Lat Pulldown", 120, "12"], ["Barbell Biceps Curl", 60, "10"], ["Face Pull", 40, "12"]], "planned")] });
  await page.getByRole("button", { name: "Start Pull" }).first().click();
  for (let left = 8; left; left -= 1) await page.locator(".set-check:not([aria-pressed='true'])").first().click();
  await page.getByRole("button", { name: "Finish workout" }).last().click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Finish workout" }).click();
  const since = page.getByRole("region", { name: "Since last time (Dec 26)" });
  await expect(since.getByRole("listitem")).toHaveText(["Barbell Row+5 lb", "Lat Pulldown+2 reps", "Barbell Biceps CurlSame"]);
  await noSideways(page);
  await shot(page, "since");
  // With very large text the numbers still fit in their boxes.
  await page.addStyleTag({ content: "html { font-size: 24px !important; }" });
  expect(await page.locator(".receipt-numbers dd").evaluateAll((items) => items.every((item) => { const text = document.createRange(); text.selectNodeContents(item); return text.getBoundingClientRect().right <= item.parentElement!.getBoundingClientRect().right; }))).toBe(true);
});

test("v225: the year map opens one card for the year, ready to share", async ({ page }) => {
  await load(page, { workouts: older() });
  await page.getByRole("button", { name: /Open training calendar/ }).click();
  const open = page.getByRole("button", { name: "Your 2026 in one card" });
  await open.scrollIntoViewIfNeeded();
  await shot(page, "year-button");
  await open.click();
  const dialog = page.getByRole("dialog", { name: "Your 2026 in one card" });
  await expect(dialog.getByRole("img")).toHaveAttribute("aria-label", "Your 2026. 3 training days. 14 sets. 12.4 km run. Best month: October, 2 days. Heaviest Barbell Back Squat: 225 lb. Longest run: 12.4 km.");
  await expect(dialog.getByRole("button", { name: /^Share/ })).toBeEnabled();
  expect(await dialog.locator("canvas").evaluate((canvas: HTMLCanvasElement) => [canvas.width, canvas.height, canvas.getContext("2d")!.getImageData(84, 260, 300, 60).data.some((value) => value > 240)])).toEqual([1080, 1350, true]);
  await noSideways(page);
  await expect(async () => { const box = (await dialog.boundingBox())!; expect(Math.abs(box.x * 2 + box.width - 402)).toBeLessThan(3); }).toPass();
  await shot(page, "year");
  for (const button of await dialog.getByRole("button", { name: /Share|Save/ }).all()) { await expect(button).toBeInViewport(); }
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
});

test("v225: tapping muscles builds a workout from your own exercises and starts it", async ({ page }) => {
  await load(page, { workouts: older() });
  await page.getByRole("button", { name: "Log something" }).click();
  await shot(page, "log");
  await page.getByRole("button", { name: "Pick muscles" }).click();
  const dialog = page.getByRole("dialog", { name: "Build a workout" }), start = dialog.getByRole("button", { name: "Start" });
  await expect(start).toBeDisabled();
  await dialog.getByRole("button", { name: "Chest on the picture" }).click();
  await expect(dialog.getByRole("listitem")).toHaveText(["Barbell Bench Press2 × 5 · 175 lb", "Cable Fly2 × 12 · 30 lb", "Incline Dumbbell Press3 × 10"]);
  await dialog.getByRole("button", { name: "More" }).click();
  await dialog.getByRole("button", { name: "Triceps", exact: true }).click();
  await expect(dialog.getByRole("heading", { name: "Chest and triceps" })).toBeVisible();
  await expect(dialog.getByRole("listitem")).toHaveCount(4);
  await noSideways(page);
  for (const button of await dialog.locator(".muscle-chips button, .picker-footer button").all()) await expect.poll(async () => { const box = (await button.boundingBox())!; return Math.min(box.width, box.height); }).toBeGreaterThanOrEqual(44); // the panel may still be sliding in
  await dialog.getByRole("button", { name: "Show less" }).click();
  await expect(dialog.locator(".muscle-chips button")).toHaveText(["Chest", "Triceps", "More"]);
  await shot(page, "muscles");
  await dialog.getByRole("button", { name: "Triceps", exact: true }).click();
  await expect(dialog.getByRole("listitem")).toHaveCount(3);
  await start.click();
  await expect(page.locator(".workout-header")).toContainText("0/7 sets");
  await expect(page.locator(".workout-header")).toContainText("Chest");
  await shot(page, "started");
});
