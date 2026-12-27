import { expect, test, type Page } from "@playwright/test";
import { defaultState, makeExercise, makeSet, makeWorkout, type AppSettings, type WorkoutSession } from "../app/domain/training-types";
import { seedTrainingState } from "./helpers/seed-training-state";

const SHOTS = process.env.SHOTS;
const shot = async (page: Page, name: string) => { if (SHOTS) await page.screenshot({ path: `${SHOTS}/v218-${name}.png` }); };
const today = () => { const date = new Date(); return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`; };

/** One finished day that gives every step of the scale something to show. */
function trained(): WorkoutSession {
  const lifts: Array<[string, number]> = [["Barbell Bench Press", 8], ["Pull-Up", 8], ["Barbell Row", 5], ["Lateral Raise", 4], ["Barbell Curl", 3], ["Seated Dumbbell Wrist Curl", 3], ["Barbell Back Squat", 10], ["Romanian Deadlift", 5], ["Standing Calf Raise", 2]];
  const exercises = lifts.map(([name, count]) => ({ ...makeExercise("lb", 90, name), sets: Array.from({ length: count }, () => makeSet("lb", { plannedReps: "8", actualReps: "8", plannedWeight: 100, actualWeight: 100, loadType: "weighted", weightMode: "total", completed: true })) }));
  return { ...makeWorkout("lb", 90, "Everything day"), date: today(), status: "completed", startedAt: new Date().toISOString(), completedAt: new Date().toISOString(), exercises, blockOrder: exercises.map((item) => ({ type: "exercise" as const, id: item.id })) };
}
async function load(page: Page, settings: Partial<AppSettings>) {
  const state = defaultState();
  await page.goto("/");
  await expect(async () => {
    await seedTrainingState(page, { ...state, workouts: [trained()], settings: { ...state.settings, ...settings } });
    await page.reload();
    await expect(page.locator(".mobile-nav").getByRole("tab", { name: "Progress", exact: true })).toBeVisible({ timeout: 3000 });
  }).toPass();
}
const tab = (page: Page, name: string) => page.locator(".mobile-nav").getByRole("tab", { name, exact: true }).click();
const muscles = async (page: Page) => {
  await tab(page, "Progress");
  await page.getByRole("tab", { name: "Lifts", exact: true }).click();
  await expect(page.locator(".coverage-body-map")).toBeVisible();
  await page.locator(".coverage-panel").scrollIntoViewIfNeeded();
};
const colorOf = (page: Page, muscle: string) => page.getByRole("button", { name: `Show ${muscle} coverage` }).first().getAttribute("fill");

for (const body of ["male", "female"] as const) test(`v218: the ${body} picture follows the theme and knows forearms`, async ({ page }) => {
  await load(page, { bodyDiagram: body, colorTheme: "rose" });
  await muscles(page);
  expect(await colorOf(page, "Chest")).toBe("#f77fa0");
  expect(await colorOf(page, "Quads")).toBe("#ffced9");
  await shot(page, `${body}-rose`);
  const forearms = page.getByRole("button", { name: "Show Forearms coverage" }).first();
  // Both arms are one shape on the male picture, so its middle is not on an arm.
  await forearms.focus();
  await page.keyboard.press("Enter");
  await expect(page.locator(".coverage-detail h3")).toHaveText("Forearms");
  await expect(page.locator(".anatomy-muscle.selected").first()).toBeVisible();
  await page.waitForTimeout(400);
  if (SHOTS) await page.locator(".coverage-panel").screenshot({ path: `${SHOTS}/v218-${body}-selected.png` });
});

test("v218: the muscle color changes on its own, and keeps the theme", async ({ page }) => {
  await load(page, { bodyDiagram: "female", colorTheme: "red" });
  await tab(page, "Settings");
  await page.getByRole("button", { name: /^Colors and pictures/ }).click();
  const choices = page.locator("fieldset").filter({ hasText: "Muscle color" });
  await expect(choices.getByRole("button", { name: "App color" })).toHaveAttribute("aria-pressed", "true");
  const preview = page.locator("[data-muscle-preview]");
  await expect(preview.locator("path[fill='#fb8081']").first()).toBeAttached();
  await choices.evaluate((item) => item.scrollIntoView({ block: "start" }));
  await shot(page, "settings");
  await choices.getByRole("button", { name: "Gold" }).click();
  await expect(preview.locator("path[fill='#e6b958']").first()).toBeAttached();
  // Only a picture: nothing to tap or to tab into.
  await expect(preview.locator("[role='button']")).toHaveCount(0);
  await preview.scrollIntoViewIfNeeded();
  await shot(page, "settings-gold");
  await expect(page.locator("html")).toHaveAttribute("data-coach-theme", "red");
  for (const size of [{ width: 390, height: 844 }, { width: 874, height: 402 }, { width: 1280, height: 800 }, { width: 402, height: 874 }]) {
    await page.setViewportSize(size);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), `${size.width}px`).toBeLessThanOrEqual(0);
  }
  await page.waitForTimeout(600);
  await page.reload();
  await muscles(page);
  expect(await colorOf(page, "Quads")).toBe("#ffe3a3");
});

test("v218: the share card draws the same figure", async ({ page }) => {
  await load(page, { bodyDiagram: "female" });
  await tab(page, "History");
  await page.getByRole("button", { name: /^Share/ }).first().click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("button", { name: /Square|Post/ }).first().click();
  await page.waitForTimeout(500);
  await shot(page, "share");
});
