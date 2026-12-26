import { expect, test, type Page } from "@playwright/test";
import { makeSeedState, makeSeedWorkout, seedTrainingState } from "./helpers/seed-training-state";

async function openRun(page: Page) {
  const now = new Date().toISOString();
  const seeded = makeSeedWorkout("Run day", 1);
  // A lift next to the run opens the full editor; a run on its own has a simpler screen.
  const workout = {
    ...seeded, status: "active", source: "fitlog", completedAt: null, startedAt: now, updatedAt: now,
    blockOrder: [{ type: "activity", id: "run" }, ...seeded.blockOrder],
    cardio: [{
      id: "run", activityType: "run", name: "Easy run", plannedDurationMin: 30, actualDurationMin: null, plannedDistanceKm: 5, actualDistanceKm: null, intensity: "", intervals: "", ruckLoad: null, ruckLoadUnit: "lb",
      averageHr: null, elevationM: null, pace: "", mobilityMoves: [], effort: "", notes: "", coachNotes: "", completed: false, completedAsPlanned: false, updatedAt: now,
    }],
  };
  await page.goto("/");
  await seedTrainingState(page, { ...makeSeedState([]), workouts: [workout] as never, activeWorkoutId: workout.id } as never);
  await page.reload();
  await page.locator(".active-workout-card").click();
  const minutes = page.getByLabel("Minutes", { exact: true });
  const folded = page.getByRole("button", { name: "Log Easy run" });
  await expect(folded.or(minutes)).toBeVisible();
  if (await folded.count()) await folded.click();
  await expect(minutes).toBeVisible();
}
const complete = (page: Page) => page.getByRole("button", { name: /Mark activity complete/ });
const doneRow = (page: Page) => page.getByRole("button", { name: "Edit completed Easy run" });

test("v210: typing only the time saves only the time, and the button says so", async ({ page }) => {
  await openRun(page);
  await expect(complete(page)).toContainText("30 min 5 km");
  await page.getByLabel("Minutes", { exact: true }).fill("20");
  await expect(complete(page)).toContainText("20 min");
  await expect(complete(page)).not.toContainText("5 km");
  await complete(page).click();
  await expect(doneRow(page)).toContainText("20 min");
  await expect(doneRow(page)).not.toContainText("km");
});

test("v210: typing only the distance saves only the distance", async ({ page }) => {
  await openRun(page);
  await page.getByLabel("Distance (km)").fill("4");
  await expect(complete(page)).not.toContainText("min");
  await complete(page).click();
  await expect(doneRow(page)).toContainText("4 km");
  await expect(doneRow(page)).not.toContainText("30 min");
});

test("v210: typing nothing still saves it as planned", async ({ page }) => {
  await openRun(page);
  await complete(page).click();
  await expect(doneRow(page)).toContainText("30 min");
  await expect(doneRow(page)).toContainText("5 km");
});

test("v210: Finish workout follows the same rule", async ({ page }) => {
  await openRun(page);
  await page.getByLabel("Minutes", { exact: true }).fill("20");
  await page.getByRole("button", { name: /^Finish/ }).first().click();
  await page.getByRole("button", { name: "Mark complete and finish" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: /^(Finish workout|Save unusual entry)/ }).click();
  await page.locator(".mobile-nav").getByRole("tab", { name: "History", exact: true }).click();
  await expect(page.locator(".history-card").first()).toContainText("20 min");
  await expect(page.locator(".history-card").first()).not.toContainText("5 km");
});
