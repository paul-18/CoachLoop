import { expect, test, type Page } from "@playwright/test";
import { defaultState, makeExercise, makeSet, makeWorkout, type TrainingState, type WorkoutSession } from "../app/domain/training-types";
import { seedTrainingState } from "./helpers/seed-training-state";

/** A Thursday, so "this week", "last week" and "yesterday" are always the same days. */
const NOW = new Date("2026-12-24T12:00:00");
const day = (ago = 0) => { const date = new Date(NOW); date.setDate(date.getDate() - ago); return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`; };
function session(name: string, ago: number, lifts: Array<[string, number]>, status: WorkoutSession["status"] = "completed"): WorkoutSession {
  const done = status === "completed";
  const exercises = lifts.map(([lift, weight]) => ({ ...makeExercise("lb", 90, lift), sets: [0, 1].map(() => makeSet("lb", { plannedReps: "5", plannedWeight: weight, actualReps: done ? "5" : "", actualWeight: done ? weight : null, loadType: "weighted", weightMode: "total", completed: done })) }));
  return { ...makeWorkout("lb", 90, name), date: day(ago), status, completedAt: done ? `${day(ago)}T10:00:00.000Z` : null, exercises, cardio: [], blockOrder: exercises.map((item) => ({ type: "exercise" as const, id: item.id })) };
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
const fits = async (page: Page, area: string) => {
  for (const [width, height] of [[390, 844], [874, 402], [1280, 800], [402, 874]] as const) {
    await page.setViewportSize({ width, height });
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
  }
  for (const button of await page.locator(area).getByRole("button").all()) { const box = (await button.boundingBox())!; expect(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(44); }
};
const older = () => [session("Legs", 6, [["Back Squat", 200]]), session("Push", 8, [["Bench Press", 150]]), session("Push", 15, [["Bench Press", 145]])];

test("v223: between workouts Today offers the last ones and last week's result", async ({ page }) => {
  await load(page, { workouts: older() });
  await expect(page.locator(".quiet-card")).toHaveCount(0);
  const again = page.getByRole("region", { name: "Do one again" });
  await expect(again.getByRole("button")).toHaveCount(2);
  const week = page.getByRole("region", { name: "Last week" });
  await expect(week).toContainText("workouts");
  await expect(week).toContainText("Heaviest Bench Press: 150 lb × 5");
  await fits(page, ".recap-card");
  await again.getByRole("button", { name: "Do Legs again" }).click();
  await expect(page.locator(".workout-header")).toContainText("0/2 sets");
});

test("v223: after training Today says what was done and what is rested", async ({ page }) => {
  await load(page, { workouts: [session("Pull", 0, [["Lat Pulldown", 100]]), ...older()] });
  await expect(page.locator(".today-done-strip")).toContainText("Lats");
  await expect(page.getByRole("region", { name: "Rested and ready" })).toContainText("Chest and shoulders have had 7 days off.");
  await expect(page.getByRole("region", { name: "Last week" })).toHaveCount(0);
  await expect(page.getByRole("region", { name: "Do one again" })).toHaveCount(0);
  await fits(page, ".today-done-strip");
});

test("v223: with the muscle map hidden, Today leaves muscles out", async ({ page }) => {
  await load(page, { workouts: [session("Pull", 0, [["Lat Pulldown", 100]]), ...older()], settings: { ...defaultState().settings, progressSections: ["weekly"] } });
  await expect(page.locator(".today-done-strip")).toContainText("Pull");
  await expect(page.locator(".done-muscles")).toHaveCount(0);
  await expect(page.getByRole("region", { name: "Rested and ready" })).toHaveCount(0);
});

test("v223: a busy Today keeps the log button near the plan and shortens the list", async ({ page }) => {
  await load(page, { workouts: [...older(), session("Now", 0, [["Bench Press", 150]], "planned"), ...[1, 2, 3, 4].map((ahead) => session(`Later ${ahead}`, -ahead, [["Back Squat", 200]], "planned")), { ...session("Saved", 0, [["Bench Press", 100]], "planned"), isTemplate: true }] });
  await expect(page.locator(".planned-row")).toHaveCount(2);
  const log = (await page.getByRole("button", { name: "Log something else" }).boundingBox())!, list = (await page.locator(".planned-accordion").boundingBox())!;
  expect(log.y).toBeLessThan(list.y);
  await expect(page.locator(".template-library")).not.toHaveAttribute("open", /.*/);
  await page.getByRole("button", { name: "Show 2 more" }).click();
  await expect(page.locator(".planned-row")).toHaveCount(4);
  await fits(page, ".planned-accordion .planned-row h3");
});

test("v223: +5 lb says why, and the finish window names the record once", async ({ page }) => {
  await load(page, { workouts: [...older(), session("Push", 0, [["Bench Press", 150]], "planned")] });
  await page.getByRole("button", { name: "Start Push" }).first().click();
  await expect(page.locator(".more-why")).toHaveText("+5 lb? You got every rep last time.");
  await page.getByRole("button", { name: "+5 lb", exact: true }).click();
  await expect(page.locator(".more-why")).toHaveCount(0);
  for (const box of await page.locator(".set-check").all()) await box.click();
  await page.getByRole("button", { name: "Finish workout" }).last().click();
  await expect(page.locator(".finish-pr-list li")).toHaveText(["Heaviest Bench Press · 155 lb × 5"]);
  await page.getByRole("alertdialog").getByRole("button", { name: "Finish workout" }).click();
  await expect(page.locator(".receipt-records")).toContainText("Heaviest Bench Press · 155 lb × 5");
});

test("v223: muscles show their weekly target, and it can be changed", async ({ page }) => {
  await load(page, { workouts: older() });
  await page.getByRole("tab", { name: "Progress" }).click();
  await page.getByRole("tab", { name: "Lifts" }).click();
  const bars = page.locator(".muscle-bars");
  await expect(bars.locator("li")).toHaveCount(5);
  await bars.getByRole("button", { name: "Show all 14" }).click();
  await expect(bars.locator("li")).toHaveCount(14);
  await fits(page, ".muscle-bars");
  await bars.getByRole("button", { name: /Weekly target: 10 to 20 sets/ }).click();
  await page.getByRole("dialog").getByRole("button", { name: /5 to 10 sets/ }).click();
  await expect(bars.getByRole("button", { name: /Weekly target: 5 to 10 sets/ })).toBeVisible();
  await page.reload();
  await page.getByRole("tab", { name: "Progress" }).click();
  await expect(page.locator(".muscle-bars").getByRole("button", { name: /Weekly target: 5 to 10 sets/ })).toBeVisible();
});

test("v223: the year map counts training days and opens a month", async ({ page }) => {
  await load(page, { workouts: [...older(), session("Old", 400, [["Back Squat", 100]])] });
  await page.getByRole("tab", { name: "Progress" }).click();
  await page.getByRole("button", { name: "Training calendar" }).click();
  const year = page.getByRole("region", { name: "2026" });
  await expect(year).toContainText("3 training days");
  await fits(page, ".year-map");
  await year.getByRole("button", { name: "Previous year" }).click();
  await page.getByRole("button", { name: /^November 2025, 1 training day/ }).click();
  await expect(page.locator(".calendar-head h2")).toHaveText("November 2025");
});

test("v223: tapping the picture shows how to do the exercise", async ({ page }) => {
  await load(page, { workouts: [...older(), session("Push", 0, [["Bench Press", 150]], "planned")] });
  await page.getByRole("button", { name: "Start Push" }).first().click();
  await page.getByRole("button", { name: /illustration|picture/i }).first().click();
  await expect(page.getByRole("list", { name: "How to" }).getByRole("listitem")).toHaveCount(3);
});
