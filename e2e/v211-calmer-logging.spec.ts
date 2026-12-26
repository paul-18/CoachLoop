import { expect, test, type Locator, type Page } from "@playwright/test";
import { APP_RELEASE, APP_VERSION } from "../app/app-release";
import { makeSeedState, makeSeedWorkout, seedTrainingState } from "./helpers/seed-training-state";

async function start(page: Page, sets = 3) {
  const now = new Date().toISOString();
  const seeded = makeSeedWorkout("Sled day", 1);
  const workout = {
    ...seeded, status: "active", completedAt: null, startedAt: now, updatedAt: now, blockOrder: [...seeded.blockOrder, { type: "activity", id: "sled" }],
    exercises: seeded.exercises.map((exercise) => ({ ...exercise, sets: exercise.sets.map((set) => ({ ...set, completed: false, actualReps: "", actualWeight: null })) })),
    cardio: [{
      id: "sled", activityType: "force", name: "Sled Drag", loggingStyle: "efforts", effortLoadUnit: "lb", effortRestSec: 0,
      efforts: Array.from({ length: sets }, (_, index) => ({ id: `row-${index}`, plannedDistanceM: 20, actualDistanceM: null, plannedLoad: 90, actualLoad: null, plannedDurationSec: null, actualDurationSec: null, completed: false })),
      plannedDurationMin: null, actualDurationMin: null, plannedDistanceKm: null, actualDistanceKm: null, intensity: "", intervals: "", ruckLoad: null, ruckLoadUnit: "lb", averageHr: null, elevationM: null, pace: "", mobilityMoves: [], effort: "", notes: "", coachNotes: "", completed: false, completedAsPlanned: false, updatedAt: now,
    }],
  };
  await page.goto("/");
  await seedTrainingState(page, { ...makeSeedState([]), workouts: [workout] as never, activeWorkoutId: workout.id } as never);
  await page.reload();
  await page.locator(".active-workout-card").click();
  const folded = page.getByRole("button", { name: "Log Sled Drag" });
  await expect(folded.or(page.locator(".effort-table"))).toBeVisible();
  if (await folded.count()) await folded.click();
  await expect(page.locator(".effort-table")).toBeVisible();
}
const question = (page: Page) => page.getByRole("group", { name: "How hard was it?" });
/** A finger that lands on the button and then scrolls: the browser takes the touch over and never sends a click. */
const scrollFrom = (button: Locator) => button.evaluate((element) => {
  const touch = (type: string) => element.dispatchEvent(new PointerEvent(type, { bubbles: true, cancelable: true, pointerType: "touch", pointerId: 7, isPrimary: true, button: type === "pointerdown" ? 0 : -1 }));
  touch("pointerdown"); touch("pointermove"); touch("pointercancel");
});

test("v211: a finger that scrolls from a set number opens nothing, and a tap still does", async ({ page }) => {
  await start(page);
  for (const button of [page.locator("[data-set-id] .set-number").first(), page.getByRole("button", { name: "Options for set 1" }), page.getByRole("button", { name: "Options for Sled Drag" })]) {
    await scrollFrom(button);
    await page.waitForTimeout(150);
    await expect(page.getByRole("menu")).toHaveCount(0);
    await button.tap();
    await expect(page.getByRole("menu")).toBeVisible();
    await page.waitForTimeout(300);
    await expect(page.getByRole("menu")).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.getByRole("menu")).toHaveCount(0);
  }
});

test("v211: a menu opened by touch closes with a tap outside, and its items work", async ({ page }) => {
  await start(page);
  const button = page.getByRole("button", { name: "Options for set 1" });
  await button.tap();
  await expect(page.getByRole("menu")).toBeVisible();
  await page.waitForTimeout(200);
  await page.touchscreen.tap(200, 20);
  await expect(page.getByRole("menu")).toHaveCount(0);
  await button.tap();
  await page.getByRole("menuitem", { name: "Remove set" }).tap();
  await expect(page.locator(".effort-table .compact-set-row")).toHaveCount(2);
});

test("v211: a mouse and the keyboard open the menu as before", async ({ page }) => {
  await start(page);
  const button = page.getByRole("button", { name: "Options for set 1" });
  await button.click();
  await expect(page.getByRole("menu")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("menu")).toHaveCount(0);
  await button.focus();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("menu")).toBeVisible();
});

test("v211: a sled asks how hard it was once, after the last set", async ({ page }) => {
  await start(page, 3);
  const table = (await page.locator(".effort-table").boundingBox())!;
  const details = (await page.locator(".activity-card", { has: page.locator(".effort-table") }).getByText("More details").boundingBox())!;
  expect(details.y).toBeGreaterThan(table.y + table.height - 1);
  for (const set of [1, 2]) {
    await page.getByRole("button", { name: `Complete set ${set}`, exact: true }).click();
    await expect(question(page)).toHaveCount(0);
  }
  await page.getByRole("button", { name: "Complete set 3", exact: true }).click();
  const row = page.getByRole("button", { name: "Edit completed Sled Drag" });
  await expect(row).toBeVisible();
  await expect(page.locator(".effort-table")).toHaveCount(0);
  await expect(question(page)).toBeInViewport();
  await question(page).getByRole("button", { name: "Hard", exact: true }).click();
  await expect(row).toContainText("Effort");
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
  // Reopened, the sets come first and the answer last.
  await row.click();
  const open = (await page.locator(".effort-table").boundingBox())!, asked = (await question(page).boundingBox())!;
  expect(asked.y).toBeGreaterThan(open.y + open.height - 1);
});

for (const [width, height] of [[390, 844], [874, 402], [1280, 800]]) test(`v211: the question after eight sets is on screen at ${width}`, async ({ page }) => {
  await page.setViewportSize({ width: width!, height: height! });
  await start(page, 8);
  for (let set = 1; set <= 8; set += 1) await page.getByRole("button", { name: `Complete set ${set}`, exact: true }).click();
  await expect(question(page).getByText("How hard was it?")).toBeInViewport({ ratio: 1 });
  await expect(question(page).getByRole("button", { name: "Everything I had" })).toBeInViewport({ ratio: 1 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
});

test("v211: the long version number is only in About", async ({ page }) => {
  await start(page);
  await page.goto("/");
  await page.locator(".mobile-nav").getByRole("tab", { name: "Settings", exact: true }).click();
  await expect(page.locator("#settings-about")).toContainText(/2\.\d+(?!\.)/);
  await expect(page.locator("#panel-settings")).not.toContainText(/\d+\.\d+\.\d+/);
  await page.locator("#settings-about").click();
  await expect(page.getByRole("heading", { name: /^Coach Loop \d+\.\d+$/ })).toBeVisible();
  await expect(page.getByText(`Version ${APP_VERSION} · build ${APP_RELEASE.slice(1)}`)).toBeVisible();
});
