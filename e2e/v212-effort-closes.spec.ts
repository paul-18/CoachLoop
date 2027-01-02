import { expect, test, type Page } from "@playwright/test";
import { makeSeedState, makeSeedWorkout, seedTrainingState } from "./helpers/seed-training-state";

/** A sled with one set left to tick, beside a lift. */
async function start(page: Page) {
  const now = new Date().toISOString();
  const seeded = makeSeedWorkout("Sled day", 1);
  const workout = {
    ...seeded, status: "active", completedAt: null, startedAt: now, updatedAt: now, blockOrder: [...seeded.blockOrder, { type: "activity", id: "sled" }],
    exercises: seeded.exercises.map((exercise) => ({ ...exercise, sets: exercise.sets.map((set) => ({ ...set, completed: false, actualReps: "", actualWeight: null })) })),
    cardio: [{
      id: "sled", activityType: "force", name: "Sled Drag", loggingStyle: "efforts", effortLoadUnit: "lb", effortRestSec: 0,
      efforts: [0, 1].map((index) => ({ id: `row-${index}`, plannedDistanceM: 20, actualDistanceM: index ? null : 20, plannedLoad: 90, actualLoad: index ? null : 90, plannedDurationSec: null, actualDurationSec: null, completed: index === 0 })),
      plannedDurationMin: null, actualDurationMin: null, plannedDistanceKm: null, actualDistanceKm: null, intensity: "", intervals: "", ruckLoad: null, ruckLoadUnit: "lb", averageHr: null, elevationM: null, pace: "", mobilityMoves: [], effort: "", notes: "", coachNotes: "", completed: false, completedAsPlanned: false, updatedAt: now,
    }],
  };
  await page.goto("/");
  await seedTrainingState(page, { ...makeSeedState([]), workouts: [workout] as never, activeWorkoutId: workout.id } as never);
  await page.reload();
  await page.locator(".active-workout-card").click();
  const folded = page.getByRole("button", { name: "Log Sled Drag" }), table = page.locator(".effort-table");
  await expect(folded.or(table)).toBeVisible();
  if (await folded.count()) await folded.click();
  await page.getByRole("button", { name: "Complete set 2", exact: true }).click();
  await expect(question(page)).toBeVisible();
}
const question = (page: Page) => page.getByRole("group", { name: "How hard was it?" });
const row = (page: Page) => page.getByRole("button", { name: "Edit completed Sled Drag" });
const ring = (page: Page) => page.locator(".effort-passing-close circle").nth(1).evaluate((circle) => Number(circle.getAttribute("stroke-dashoffset")));

test("v212: with no answer the wheel empties and the question leaves after about twelve seconds", async ({ page }) => {
  await start(page);
  const began = Date.now(), first = await ring(page);
  await page.waitForTimeout(2000);
  expect(await ring(page)).toBeGreaterThan(first + 12);
  await expect(question(page)).toBeVisible();
  await expect(question(page)).toHaveCount(0, { timeout: 13_000 });
  expect(Date.now() - began).toBeGreaterThan(10_000);
  await expect(row(page)).toBeVisible();
  await expect(row(page)).not.toContainText("Effort");
  // It can still be answered: open the sled again.
  await row(page).click();
  await expect(question(page)).toBeVisible();
  await page.waitForTimeout(6000);
  await expect(question(page)).toBeVisible();
});

test("v212: an answer is saved and the question leaves soon after, with time to change it", async ({ page }) => {
  await start(page);
  await question(page).getByRole("button", { name: "Hard", exact: true }).click();
  await expect(row(page)).toContainText("Effort 8");
  await question(page).getByRole("button", { name: "Easy", exact: true }).click();
  await expect(row(page)).toContainText("Effort 6");
  await expect(question(page)).toHaveCount(0, { timeout: 3000 });
  await expect(row(page)).toContainText("Effort 6");
});

test("v212: the wheel closes the question at once, and leaving the workout does not bring it back", async ({ page }) => {
  await start(page);
  const close = page.getByRole("button", { name: "Close this question" });
  const size = (await close.boundingBox())!;
  expect(Math.min(size.width, size.height)).toBeGreaterThanOrEqual(44);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
  await close.click();
  await expect(question(page)).toHaveCount(0, { timeout: 1000 });
  await page.reload();
  await page.locator(".active-workout-card").click();
  await expect(row(page)).toBeVisible();
  await expect(question(page)).toHaveCount(0);
});

test("v212: the question waits while a finger rests on it", async ({ page }) => {
  await start(page);
  await question(page).locator("legend").dispatchEvent("pointerdown", { bubbles: true, pointerType: "touch" });
  await page.waitForTimeout(6000);
  await expect(question(page)).toBeVisible();
  await page.evaluate(() => window.dispatchEvent(new PointerEvent("pointerup")));
  await expect(question(page)).toHaveCount(0, { timeout: 13_500 });
});
