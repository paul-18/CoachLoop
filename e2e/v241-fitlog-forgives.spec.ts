import { expect, test, type Page } from "@playwright/test";
import { makeSeedState, makeSeedWorkout, seedTrainingState } from "./helpers/seed-training-state";

async function paste(page: Page, text: string) {
  await page.goto("/");
  await seedTrainingState(page, makeSeedState([makeSeedWorkout("Done", 1)]));
  await page.reload();
  await page.locator(".mobile-nav").getByRole("tab", { name: "Coach", exact: true }).click();
  await page.getByRole("button", { name: "Paste workout" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("FITLOG workout text").fill(text);
  return dialog;
}
const wide = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
const day = (name: string, date: string, body: string, end = "[/FITLOG]") => `[FITLOG:3]\nWORKOUT|${name}|${date}\n${body}\n${end}`;

test("v241: 3x5 and A1/A2 names go straight in, and the preview says how they were read", async ({ page }) => {
  const dialog = await paste(page, day("Upper", "January 2, 2030", "EXERCISE|A1. Barbell Row\nSET|3x5|95 lb total|RPE 7|TOP\nREST|2-3 min\nEXERCISE|A2. Barbell Curl\nSET|3x5|50 lb total|RPE 7", "[END FITLOG]"));
  await expect(dialog.getByText("Ready to import")).toBeVisible();
  await expect(dialog.getByText("Valid FITLOG")).toBeVisible();
  await expect(dialog.getByText("How it was read")).toBeVisible();
  await expect(dialog.getByText("“3x5” is read as 3 sets of 5 (Barbell Row).")).toBeVisible();
  await expect(dialog.getByText("“2-3 min” is read as 3 min of rest (Barbell Row).")).toBeVisible();
  await expect(dialog.locator(".superset-badge")).toHaveText(["A1", "A2"]);
  await expect(dialog.getByText("95 lb total × 5 · target RPE 7")).toHaveCount(3);
  await expect(dialog.getByText("All sets: TOP.")).toBeVisible();
  await expect(dialog.getByText("Heads up")).toHaveCount(0);
  expect(await wide(page)).toBeLessThanOrEqual(0);
  await dialog.getByRole("button", { name: "Start workout" }).click();
  await expect(page.locator(".superset-cue")).toHaveText("Then straight to A2, no rest.");
});

test("v241: a set that had to be left out is said in plain words", async ({ page }) => {
  const dialog = await paste(page, day("Upper", "2030-01-02", "EXERCISE|Barbell Row\nSET|5|95 lb total\nSET|8+|95 lb total"));
  await expect(dialog.getByText("Check before saving")).toBeVisible();
  await expect(dialog.getByText("Barbell Row: 1 set was left out. Line 5 says “SET|8+|95 lb total”.")).toBeVisible();
});

test("v241: a cut-off day costs only that day", async ({ page }) => {
  const row = "EXERCISE|Barbell Row\nSET|5|95 lb total";
  const dialog = await paste(page, `${day("Push", "2030-01-02", row)}\n${day("Pull", "2030-01-04", row)}\n${day("Legs", "2030-01-06", row, "")}`);
  await expect(dialog.getByText("Found 2 of 3 workouts")).toBeVisible();
  await expect(dialog.getByText("Workout 3 (Legs) is cut off, so it was left out. Ask your AI to send it again.")).toBeVisible();
  await dialog.getByLabel("Scheduled date for Pull").fill("2030-01-05");
  await dialog.getByRole("button", { name: "Schedule 2 workouts" }).click();
  await expect(dialog).toHaveCount(0);
  await page.locator(".mobile-nav").getByRole("tab", { name: "Today", exact: true }).click();
  expect(await wide(page)).toBeLessThanOrEqual(0);
});
