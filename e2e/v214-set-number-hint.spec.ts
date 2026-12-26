import { expect, test, type Page } from "@playwright/test";
import { makeSeedState, makeSeedWorkout, seedTrainingState } from "./helpers/seed-training-state";

const SHOTS = process.env.SHOTS;
const shot = async (page: Page, name: string) => { if (SHOTS) await page.screenshot({ path: `${SHOTS}/v214-${name}.png` }); };
const TIP = "Tap a set number for warm-up, skip or a note.";
const tip = (page: Page) => page.getByText(TIP);
const number = (page: Page, index: number) => page.locator("[data-set-id] .set-number").nth(index);
const arrows = (page: Page) => page.locator(".set-number-top").evaluateAll((items) => items.map((item) => getComputedStyle(item, "::after").content !== "none"));
/** Where the number ends, and where the arrow drawn beside it starts and ends. */
const arrowEdges = (page: Page, index: number) => number(page, index).locator(".set-number-top").evaluate((item) => {
  const text = document.createRange(), arrow = getComputedStyle(item, "::after"), size = parseFloat(arrow.width);
  text.selectNodeContents(item);
  const middle = item.getBoundingClientRect().right - parseFloat(arrow.right) - size / 2, half = size * Math.SQRT2 / 2;
  return { label: text.getBoundingClientRect().right, left: middle - half, right: middle + half };
});
const noOverflow = async (page: Page) => {
  const own = page.viewportSize()!;
  for (const size of [{ width: 390, height: 844 }, { width: 874, height: 402 }, { width: 1280, height: 800 }, own]) {
    await page.setViewportSize(size);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), `${size.width}px`).toBeLessThanOrEqual(0);
  }
};

/** One open workout with the sets given, all to do. */
async function open(page: Page, id: string, sets: Array<Record<string, unknown>>, cardio: unknown[] = []) {
  const now = new Date().toISOString(), seeded = makeSeedWorkout(`Day ${id}`, 1), base = seeded.exercises[0]!.sets[0]!;
  const workout = {
    ...seeded, id, status: "active", completedAt: null, startedAt: now, updatedAt: now, date: now.slice(0, 10),
    cardio, blockOrder: [...(sets.length ? seeded.blockOrder : []), ...(cardio as Array<{ id: string }>).map((item) => ({ type: "activity", id: item.id }))],
    exercises: !sets.length ? [] : [{ ...seeded.exercises[0]!, sets: sets.map((set, index) => ({ ...base, id: `set-${index}`, completed: false, actualReps: "", actualWeight: null, plannedWeight: 100, ...set })) }],
  };
  await page.goto("/");
  // The open page may save its own workout over the new one, so check that the right one is there.
  await expect(async () => {
    await seedTrainingState(page, { ...makeSeedState([]), workouts: [workout] as never, activeWorkoutId: id } as never);
    await page.reload();
    await expect(page.locator(".active-workout-card")).toContainText(`Day ${id}`, { timeout: 3000 });
  }).toPass();
  await page.locator(".active-workout-card").click();
  const folded = page.getByRole("button", { name: "Log Sled Drag" }), numbers = page.locator(".set-number").first();
  await expect(folded.or(numbers).first()).toBeVisible();
  if (await folded.count()) await folded.click();
  await expect(numbers).toBeVisible();
}
const SETS = [{ plannedRpe: "8" }, { plannedRpe: "8-9" }, {}];

test("v214: only the set you are on has the arrow, and it moves on with you", async ({ page }) => {
  await open(page, "one", SETS);
  expect(await arrows(page)).toEqual([true, false, false]);
  await shot(page, "first");
  await page.locator(".set-check").first().click();
  await expect.poll(() => arrows(page)).toEqual([false, true, false]);
  await expect(number(page, 1)).toContainText("@8-9");
  const { label, left } = await arrowEdges(page, 1);
  expect(left - label, "a little away from the number").toBeGreaterThan(5);
  expect(left - label, "but still beside it").toBeLessThan(10);
  await shot(page, "second");
  await noOverflow(page);
  await number(page, 1).click();
  await expect(page.getByRole("group", { name: "Set type" })).toBeVisible();
});

test("v214: the arrow stays inside its column with a long label", async ({ page }) => {
  await open(page, "long", [{ failure: true, dropSet: true, notes: "Slow" }, {}]);
  await expect(number(page, 0)).toContainText("DF1•");
  const { label, left, right } = await arrowEdges(page, 0);
  const box = (await page.locator("[data-set-id] .set-input input").first().boundingBox())!;
  expect(left, "clear of the label").toBeGreaterThanOrEqual(label);
  expect(right, "clear of the box").toBeLessThanOrEqual(box.x);
  await shot(page, "long");
});

test("v214: the X closes the tip for good", async ({ page }) => {
  await open(page, "one", SETS);
  await expect(tip(page)).toBeVisible();
  const close = page.getByRole("button", { name: "Close tip" }), size = (await close.boundingBox())!;
  expect(Math.min(size.width, size.height)).toBeGreaterThanOrEqual(44);
  await close.click();
  await expect(tip(page)).toHaveCount(0);
  await open(page, "two", SETS);
  await expect(tip(page)).toHaveCount(0);
});

test("v214: tapping a set number also closes the tip", async ({ page }) => {
  await open(page, "one", SETS);
  await expect(tip(page)).toBeVisible();
  await number(page, 0).click();
  await page.keyboard.press("Escape");
  await expect(tip(page)).toHaveCount(0);
});

test("v214: left alone, the tip shows in one workout only", async ({ page }) => {
  await open(page, "one", SETS);
  await expect(tip(page)).toBeVisible();
  await page.reload();
  await page.locator(".active-workout-card").click();
  await expect(tip(page)).toBeVisible();
  await open(page, "two", SETS);
  await expect(tip(page)).toHaveCount(0);
});

test("v214: sled sets get the same arrow", async ({ page }) => {
  const at = new Date().toISOString();
  const effort = (id: string, completed: boolean) => ({ id, plannedDistanceM: 20, actualDistanceM: completed ? 20 : null, plannedDurationSec: null, actualDurationSec: null, plannedLoad: 180, actualLoad: completed ? 180 : null, completed });
  await open(page, "sled", [], [{
    id: "sled-1", activityType: "force", name: "Sled Drag", loggingStyle: "efforts", effortLoadUnit: "lb", effortRestSec: 0, efforts: [effort("a", true), effort("b", false), effort("c", false)],
    plannedDurationMin: null, actualDurationMin: null, plannedDistanceKm: null, actualDistanceKm: null, intensity: "", intervals: "", ruckLoad: null, ruckLoadUnit: "lb", averageHr: null, elevationM: null, pace: "", mobilityMoves: [], effort: "", notes: "", coachNotes: "", completed: false, completedAsPlanned: false, updatedAt: at,
  }]);
  expect(await arrows(page)).toEqual([false, true, false]);
  await expect(tip(page)).toHaveCount(0);
  await shot(page, "sled");
});
