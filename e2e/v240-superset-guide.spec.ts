import { expect, test, type Page } from "@playwright/test";
import { makeSet, type TrainingSet } from "../app/domain/training-types";
import { makeSeedState, makeSeedWorkout, seedTrainingState } from "./helpers/seed-training-state";

const set = (extra: Partial<TrainingSet> = {}) => makeSet("lb", { plannedReps: "8", plannedWeight: 95, loadType: "weighted", weightMode: "total", ...extra });
async function open(page: Page, rests: [number, number], paired = true) {
  const rows = [set(), set(), set()], curls = [set(), set(), set()];
  await page.goto("/");
  await expect(async () => {
    const workout = makeSeedWorkout("Pairs", 1), first = workout.exercises[0]!, supersetId = paired ? "pair" : undefined;
    const exercises = [{ ...first, id: "ex-row", name: "Barbell Row", supersetId, restSec: rests[0], sets: rows }, { ...first, id: "ex-curl", name: "Barbell Curl", supersetId, restSec: rests[1], sets: curls }];
    const active = { ...workout, status: "active" as const, completedAt: null, startedAt: new Date().toISOString(), exercises, cardio: [], blockOrder: exercises.map((item) => ({ type: "exercise" as const, id: item.id })) };
    await seedTrainingState(page, { ...makeSeedState([]), workouts: [active], activeWorkoutId: active.id });
    await page.reload();
    await page.locator(".active-workout-card").first().click({ timeout: 3000 });
    await expect(page.locator(".exercise-title-line").first()).toBeVisible({ timeout: 3000 });
  }).toPass();
  return { rows, curls };
}
const row = (page: Page, item: TrainingSet) => page.locator(`[data-set-id="${item.id}"]`);
const tick = async (page: Page, item: TrainingSet) => { await row(page, item).getByRole("button", { name: /^(Complete|Mark|Done)/i }).first().click(); await expect(row(page, item)).toHaveClass(/is-complete/); };
const cue = (page: Page) => page.locator(".superset-cue");
const chips = (page: Page) => page.locator(".exercise-setup > summary");
const wide = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth - innerWidth);

test("v240: a superset says what comes next and rests once for both", async ({ page }) => {
  const { rows, curls } = await open(page, [90, 0]);
  await expect(cue(page)).toHaveText("Then straight to A2, no rest.");
  await expect(chips(page)).toHaveCount(1);
  await expect(chips(page)).toHaveText("90safter both");
  await expect(page.getByRole("button", { name: "2 more sets" })).toHaveCount(2);
  await tick(page, rows[0]!);
  await expect(cue(page)).toHaveText("Straight from A1, no rest. Then rest 90s.");
  await expect(cue(page)).toBeInViewport();
  await expect(page.locator(".rest-timer")).toHaveCount(0);
  await tick(page, curls[0]!);
  await expect(page.locator(".rest-timer")).toBeVisible();
  await expect(cue(page)).toHaveText("Then straight to A2, no rest.");
  expect(await wide(page)).toBeLessThanOrEqual(0);
});

test("v240: changing the shared rest counts for both, lower as well as higher", async ({ page }) => {
  await open(page, [90, 60]);
  await chips(page).click();
  await page.getByRole("button", { name: "30s", exact: true }).click();
  await expect(chips(page)).toHaveText("30safter both");
  await page.getByRole("button", { name: "Increase rest 15 seconds" }).click();
  await expect(chips(page)).toHaveText("45safter both");
  await page.getByRole("button", { name: "Options for Barbell Row", exact: true }).click();
  await page.getByRole("menuitem", { name: /unlink/i }).click();
  await expect(chips(page)).toHaveText(["45srest", "45srest"]);
  await expect(cue(page)).toHaveCount(0);
});

test("v240: pairing by hand explains itself", async ({ page }) => {
  await open(page, [60, 60], false);
  await expect(cue(page)).toHaveCount(0);
  await page.getByRole("button", { name: "Options for Barbell Row", exact: true }).click();
  await page.getByRole("menuitem", { name: "Superset with…" }).click();
  await page.getByRole("dialog").getByRole("button", { name: /Barbell Curl/ }).click();
  await expect(page.getByText("Paired. One set of each, then rest.")).toBeVisible();
  await expect(cue(page)).toHaveText("Then straight to A2, no rest.");
});

test("v240: the import preview shows which exercises are paired", async ({ page }) => {
  await page.goto("/");
  await seedTrainingState(page, makeSeedState([makeSeedWorkout("Done", 1)]));
  await page.reload();
  await page.locator(".mobile-nav").getByRole("tab", { name: "Coach", exact: true }).click();
  await page.getByRole("button", { name: "Paste workout" }).click();
  const dialog = page.getByRole("dialog"), lift = (name: string, pair: string) => `EXERCISE|${name}${pair}\nREST|60\nSET|8|95 lb\nSET|8|95 lb`;
  const plan = (day: string) => `[FITLOG:3]\nWORKOUT|Pull ${day}|${day}\n${lift("Barbell Row", "\nSUPERSET|A")}\n${lift("Barbell Curl", "\nSUPERSET|A")}\n${lift("Lat Pulldown", "")}\n[/FITLOG]`;
  const box = dialog.getByLabel("FITLOG workout text");
  await box.fill(plan("2027-01-02"));
  await expect(dialog.locator(".superset-badge")).toHaveText(["A1", "A2"]);
  await expect(dialog.getByText("2 sets · 60s rest after both")).toHaveCount(1);
  await expect(dialog.getByText("2 sets · 60s rest", { exact: true })).toHaveCount(1);
  await box.fill(`${plan("2027-01-02")}\n\n${plan("2027-01-04")}`);
  await expect(dialog.getByText("3 exercises · 6 sets · 1 superset")).toHaveCount(2);
});
