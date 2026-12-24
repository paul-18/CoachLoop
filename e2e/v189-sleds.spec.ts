import { expect, test, type Page } from "@playwright/test";

import { makeSeedState, makeSeedWorkout, seedTrainingState } from "./helpers/seed-training-state";

interface Planned { distance: number; load: number; seconds?: number; level?: number }

async function start(page: Page, rows: Planned[]) {
  const now = new Date().toISOString();
  const workout = {
    ...makeSeedWorkout("Sled day", 1), status: "active", completedAt: null, startedAt: now, updatedAt: now, exercises: [], blockOrder: [{ type: "activity", id: "sled" }],
    cardio: [{
      id: "sled", activityType: "force", name: "Sled Push", loggingStyle: "efforts", effortLoadUnit: "lb", effortRestSec: 90,
      efforts: rows.map((row, index) => ({ id: `row-${index}`, plannedDistanceM: row.distance, actualDistanceM: null, plannedLoad: row.load, actualLoad: null, plannedDurationSec: row.seconds ?? null, actualDurationSec: null, ...(row.level ? { plannedLevel: row.level } : {}), completed: false })),
      plannedDurationMin: null, actualDurationMin: null, plannedDistanceKm: null, actualDistanceKm: null, intensity: "", intervals: "", ruckLoad: null, ruckLoadUnit: "lb", averageHr: null, elevationM: null, pace: "", mobilityMoves: [], effort: "", notes: "", coachNotes: "", completed: false, completedAsPlanned: false, updatedAt: now,
    }],
  };
  await page.goto("/");
  await seedTrainingState(page, { ...makeSeedState([]), workouts: [workout] });
  await page.reload();
  await open(page);
}
async function open(page: Page) {
  await page.locator(".active-workout-card").click();
  // Folded to one row at first; a session with something logged can reopen unfolded.
  const row = page.getByRole("button", { name: "Log Sled Push" });
  await expect(row.or(page.locator(".effort-table"))).toBeVisible();
  if (await row.count()) await row.click();
  await expect(page.locator(".effort-table")).toBeVisible();
}
const noOverflow = async (page: Page) => expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);

for (const [width, height] of [[390, 844], [402, 874], [874, 402], [1280, 800]]) {
  test(`v189: a sled logs like a lift, with the level hidden until asked for, at ${width}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await start(page, [{ distance: 20, load: 90, seconds: 10 }, { distance: 20, load: 90, seconds: 10 }]);
    const level = page.getByLabel("Set 1, level");
    await expect(level).toHaveCount(0);
    await page.getByLabel("Set 1, weight").fill("110");
    await page.getByRole("button", { name: "Complete set 1", exact: true }).click();
    await expect(page.getByText("Plan was 20 m · 90 lb · 10 sec")).toBeVisible();
    await expect(page.getByText("Sled Push 1/2 sets").first()).toBeAttached();
    await page.getByRole("button", { name: "Options for set 1" }).click();
    await page.getByRole("menuitem", { name: "Add level (Tank sled)" }).click();
    await level.fill("3");
    await level.blur();
    await noOverflow(page);
    // Every box still fits its own number with all four showing.
    const cramped = await page.locator(".effort-table input").evaluateAll((boxes) => boxes.filter((box) => box.scrollWidth > box.clientWidth + 1 || parseFloat(getComputedStyle(box).fontSize) < 16 || box.getBoundingClientRect().height < 44).length);
    expect(cramped).toBe(0);
    await page.waitForTimeout(400);
    await page.reload();
    await open(page);
    await expect(level).toHaveValue("3");
  });
}

test("v189: a plan with a level shows the box straight away", async ({ page }) => {
  await page.setViewportSize({ width: 402, height: 874 });
  await start(page, [{ distance: 16, load: 38, level: 3 }]);
  await expect(page.getByLabel("Set 1, level")).toHaveAttribute("placeholder", "3");
  await expect(page.getByLabel("Set 1, seconds")).toHaveCount(0);
});
