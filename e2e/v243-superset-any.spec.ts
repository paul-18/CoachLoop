import { expect, test, type Page } from "@playwright/test";
import { makeSet } from "../app/domain/training-types";
import { makeSeedState, makeSeedWorkout, seedTrainingState } from "./helpers/seed-training-state";

const NAMES = ["Barbell Row", "Back Squat", "Lat Pulldown", "Barbell Curl"];
async function open(page: Page) {
  await page.goto("/");
  await expect(async () => {
    const workout = makeSeedWorkout("Pick", 1), first = workout.exercises[0]!;
    const exercises = NAMES.map((name, index) => ({ ...first, id: `ex-${index}`, name, restSec: 60, sets: [0, 1].map(() => makeSet("lb", { plannedReps: "8", plannedWeight: 95, loadType: "weighted", weightMode: "total" })) }));
    const active = { ...workout, status: "active" as const, completedAt: null, startedAt: new Date().toISOString(), exercises, cardio: [], blockOrder: exercises.map((item) => ({ type: "exercise" as const, id: item.id })) };
    await seedTrainingState(page, { ...makeSeedState([]), workouts: [active], activeWorkoutId: active.id });
    await page.reload();
    await page.locator(".active-workout-card").first().click({ timeout: 3000 });
    await expect(page.locator(".exercise-title-line").first()).toBeVisible({ timeout: 3000 });
  }).toPass();
}
const names = (page: Page) => page.locator(".exercise-title-line input").evaluateAll((inputs) => inputs.map((input) => (input as HTMLInputElement).value));
const badges = (page: Page) => page.locator(".exercise-title-line .superset-badge");
async function choose(page: Page, from: string, item: string, pick: string) {
  await page.getByRole("button", { name: `Options for ${from}`, exact: true }).click();
  await page.getByRole("menuitem", { name: item }).click();
  await page.getByRole("dialog").getByRole("button", { name: new RegExp(`^${pick}`) }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
}
const wide = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth - innerWidth);

test("v243: pick any exercise for a superset, then a third, and it moves next to this one", async ({ page }) => {
  await open(page);
  await page.getByRole("button", { name: "Options for Barbell Row", exact: true }).click();
  await page.getByRole("menuitem", { name: "Superset with…" }).click();
  const dialog = page.getByRole("dialog"), rows = dialog.locator(".pick-rows button");
  await expect(dialog.getByRole("heading", { name: "Superset with Barbell Row" })).toBeVisible();
  await expect(rows).toHaveCount(3);
  for (const row of await rows.all()) expect((await row.boundingBox())!.height).toBeGreaterThanOrEqual(44);
  // The number of sets has its own line under the name.
  const [row, note] = [await rows.first().locator("> span").boundingBox(), await rows.first().locator("small").boundingBox()];
  expect(Math.abs(note!.x - row!.x)).toBeLessThan(1);
  expect(await wide(page)).toBeLessThanOrEqual(0);
  await rows.filter({ hasText: "Barbell Curl" }).click();
  await expect(page.getByText("Paired. One set of each, then rest.")).toBeVisible();
  await expect(badges(page)).toHaveText(["A1", "A2"]);
  expect(await names(page)).toEqual(["Barbell Row", "Barbell Curl", "Back Squat", "Lat Pulldown"]);
  await expect(page.locator(".superset-cue")).toHaveText("Then straight to A2, no rest.");
  await choose(page, "Barbell Curl", "Add to superset…", "Lat Pulldown");
  await expect(badges(page)).toHaveText(["A1", "A2", "A3"]);
  expect(await names(page)).toEqual(["Barbell Row", "Barbell Curl", "Lat Pulldown", "Back Squat"]);
});

test("v243: picking one above works, and Undo puts everything back", async ({ page }) => {
  await open(page);
  await choose(page, "Barbell Curl", "Superset with…", "Barbell Row");
  expect(await names(page)).toEqual(["Back Squat", "Lat Pulldown", "Barbell Curl", "Barbell Row"]);
  await expect(page.locator('input[value="Barbell Curl"]').first()).toBeInViewport();
  await page.getByRole("button", { name: "Undo", exact: true }).click();
  await expect(badges(page)).toHaveCount(0);
  expect(await names(page)).toEqual(NAMES);
});
