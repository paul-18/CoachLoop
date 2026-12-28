import { expect, test, type Page } from "@playwright/test";
import { openHyrox } from "./helpers/open-hyrox";

import { makeSeedState, makeSeedWorkout, seedTrainingState } from "./helpers/seed-training-state";

const day = (offset: number) => {
  const date = new Date();
  date.setDate(date.getDate() + offset);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
};
const planned = (name: string, index: number, offset: number) => {
  const workout = makeSeedWorkout(name, index);
  return {
    ...workout, date: day(offset), status: "planned", startedAt: null, completedAt: null,
    exercises: workout.exercises.map((item) => ({ ...item, sets: item.sets.map((set) => ({ ...set, completed: false, actualReps: "", actualWeight: null })) })),
  };
};
const seed = async (page: Page, workouts: unknown[], extra = {}) => {
  await page.setViewportSize({ width: 402, height: 874 });
  await page.goto("/");
  await seedTrainingState(page, { ...makeSeedState([]), workouts, ...extra });
  await page.reload();
};
const noOverflow = async (page: Page) => expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
const activity = (activityType: string, name: string) => ({
  id: "act-1", activityType, name, loggingStyle: "single", plannedDurationMin: 30, actualDurationMin: null, plannedDistanceKm: null, actualDistanceKm: null,
  averageHr: null, elevationM: null, ruckLoad: null, ruckLoadUnit: "lb", pace: "", intensity: "", intervals: "4 x (3 min run / 1 min walk)", effort: "", notes: "", coachNotes: "",
  mobilityMoves: [], efforts: [], segments: [{ id: "seg-1", kind: "run", plannedDurationSec: 180, actualDurationSec: null, plannedDistanceM: null, actualDistanceM: null, status: "unknown" }],
  completed: false, completedAsPlanned: false, updatedAt: "2026-12-01T10:00:00.000Z",
});
const activeWith = (block: ReturnType<typeof activity>) => ({
  ...makeSeedWorkout("Live session", 0), date: day(0), status: "active", completedAt: null, startedAt: new Date().toISOString(),
  exercises: [], cardio: [block], blockOrder: [{ type: "activity", id: block.id }],
});

test("v169: planned workouts share one card, open one at a time, and Skip can be undone", async ({ page }) => {
  await seed(page, [
    planned("Missed Upper Session", 1, -1),
    planned("Easy Aerobic Run and Trunk Reset With a Long Name", 2, 1),
    planned("Lower Strength and Heavy Drags", 3, 2),
    planned("Upper Strength", 4, 3),
  ]);
  const rows = page.locator(".planned-row");
  // Four or more plans start with two.
  await expect(rows).toHaveCount(2);
  await page.getByRole("button", { name: "Show 2 more" }).click();
  await expect(rows).toHaveCount(4);
  await expect(page.locator(".plan-card")).toHaveCount(0);
  await expect(page.locator('.planned-row-header[aria-expanded="true"]')).toHaveCount(0);
  await expect(rows.nth(1).locator(".planned-date")).toHaveClass(/is-next/);
  await expect(page.getByRole("button", { name: "Skip Lower Strength and Heavy Drags" })).toHaveCount(0);
  for (const header of await page.locator(".planned-row-header").all()) expect((await header.boundingBox())!.height).toBeGreaterThanOrEqual(44);

  await rows.nth(1).locator(".planned-row-header").click();
  await rows.nth(2).locator(".planned-row-header").click();
  await expect(page.locator('.planned-row-header[aria-expanded="true"]')).toHaveCount(1);
  const skip = page.getByRole("button", { name: "Skip Lower Strength and Heavy Drags" });
  await expect(skip).toBeVisible();
  for (const name of [/^Preview Lower/, /^Skip Lower/, /^Delete Lower/]) {
    const box = (await page.getByRole("button", { name }).boundingBox())!;
    expect(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(44);
  }
  await noOverflow(page);
  await page.setViewportSize({ width: 874, height: 402 });
  await noOverflow(page);
  await page.setViewportSize({ width: 402, height: 874 });

  await skip.click();
  await page.getByRole("dialog").getByRole("button", { name: /^(Mark skipped|Skip)/ }).last().click();
  await expect(rows).toHaveCount(3);
  await page.getByRole("button", { name: "Undo", exact: true }).click();
  await expect(rows).toHaveCount(4);

  // An overdue row still offers Start, with the date choice.
  await rows.nth(0).locator(".planned-row-header").click();
  await page.getByRole("button", { name: "Start Missed Upper Session" }).click();
  await expect(page.getByRole("alertdialog")).toContainText("overdue");
});

test("v169: a single later workout is one calm row", async ({ page }) => {
  await seed(page, [planned("Only One", 1, 2)]);
  await expect(page.locator(".plan-card")).toHaveCount(0);
  await page.locator(".planned-row-header").click();
  await expect(page.getByRole("button", { name: "Preview Only One" })).toBeVisible();
});

test("v169: changing the activity type can be undone, and the activity shows artwork", async ({ page }) => {
  const workout = activeWith(activity("run", "Easy aerobic run"));
  await seed(page, [workout], { activeWorkoutId: workout.id });
  await page.getByRole("button", { name: /Resume/ }).first().click();
  await page.getByRole("button", { name: /^(Edit|Log) Easy aerobic run/ }).click();
  await expect(page.locator(".activity-card img.exercise-thumb")).toHaveAttribute("src", /running\.svg/);
  await page.locator(".activity-details > summary").click();
  const type = page.getByRole("button", { name: /^Activity type/ });
  await type.click();
  await page.getByRole("dialog", { name: "Activity type" }).getByRole("button", { name: "Grappling" }).click();
  await expect(page.locator(".activity-card img.exercise-thumb")).toHaveAttribute("src", /grappling\.svg/);
  await expect(page.getByText(/Removed intervals, plan text/)).toBeVisible();
  await page.getByRole("button", { name: "Undo", exact: true }).click();
  await expect(type).toHaveText("Run");
  await expect(page.getByLabel("Activity name")).toHaveValue("Easy aerobic run");
  await expect(page.getByRole("textbox", { name: /Plan \/ intervals/ })).toHaveValue("4 x (3 min run / 1 min walk)");
});

test("v169: a rest that ends after leaving the workout, or while away, is announced", async ({ page }) => {
  const workout = activeWith(activity("run", "Easy run"));
  await seed(page, [workout], { activeWorkoutId: workout.id });
  await page.evaluate((id) => localStorage.setItem(`coach-loop-rest-${id}`, String(Date.now() + 2500)), workout.id);
  await page.reload();
  await expect(page.getByText("Rest complete")).toBeVisible();
  await page.evaluate((id) => localStorage.setItem(`coach-loop-rest-${id}`, String(Date.now() - 125_000)), workout.id);
  await page.reload();
  await expect(page.getByText("Rest finished 2 min ago")).toBeVisible();
  expect(await page.evaluate((id) => localStorage.getItem(`coach-loop-rest-${id}`), workout.id)).toBeNull();
});

test("v169: double-tapping the last HYROX segment does not save the session", async ({ page }) => {
  await page.setViewportSize({ width: 402, height: 874 });
  await page.goto("/");
  await page.getByRole("button", { name: "Skip for now", exact: true }).click();
  await openHyrox(page);
  const setup = page.getByRole("dialog", { name: "HYROX gym simulation" });
  await setup.getByRole("button", { name: "Choose parts" }).click();
  const boxes = setup.getByRole("checkbox");
  for (let index = 0; index < await boxes.count(); index += 1) {
    const wanted = index === 0 ? "true" : "false";
    if (await boxes.nth(index).getAttribute("aria-checked") !== wanted) await boxes.nth(index).click();
  }
  await setup.getByRole("button", { name: "Open session" }).click();
  await page.getByRole("button", { name: "Start timer" }).click();
  await page.waitForTimeout(700);
  const complete = page.getByRole("button", { name: "Done", exact: true });
  const box = (await complete.boundingBox())!;
  await page.mouse.dblclick(box.x + box.width / 2, box.y + box.height / 2, { delay: 30 });
  const save = page.getByRole("button", { name: "Save to history" });
  await expect(save).toBeEnabled();
  await save.click();
  await expect(page.locator(".hyrox-controls")).toBeHidden();
});
