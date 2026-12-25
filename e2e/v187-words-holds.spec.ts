import { expect, test } from "@playwright/test";

import { makeSeedState, makeSeedWorkout, seedTrainingState } from "./helpers/seed-training-state";
import { closeFirstQuestion } from "./helpers/close-first-question";

test("v187: a plank is logged in seconds and stays seconds in History", async ({ page }) => {
  await page.setViewportSize({ width: 402, height: 874 });
  await page.goto("/");
  await page.getByRole("button", { name: "Skip for now", exact: true }).click();
  await page.getByRole("button", { name: /^(?:Blank workout|Start my first workout)$/ }).click();
  await closeFirstQuestion(page);
  await page.getByRole("button", { name: "Add exercise", exact: true }).click();
  const picker = page.getByRole("dialog", { name: "Add exercise" });
  await picker.getByPlaceholder(/Search/).fill("Plank");
  await picker.getByRole("button", { name: /^Plank/ }).first().click();
  const plank = page.locator(".exercise-card").filter({ has: page.locator('input[value="Plank"]') });
  await expect(plank.locator(".set-table-heading")).toContainText("Seconds");
  const time = plank.getByLabel(/actual time/).first();
  await time.fill("45");
  await plank.getByRole("button", { name: /^Complete / }).first().click();
  await expect(page.getByLabel(/^Plank.*actual time/).first().or(page.locator(".completed-block")).first()).toBeVisible();
  await page.getByRole("button", { name: "Finish workout" }).last().click();
  await page.getByRole("alertdialog").getByRole("button", { name: /^(Finish workout|Save)/ }).last().click();
  await page.locator(".mobile-nav").getByRole("tab", { name: "History", exact: true }).click();
  await page.locator(".history-card > button").first().click();
  await expect(page.locator(".history-card").first()).toContainText("45 sec");
});

test("v187: a workout left open since yesterday asks if it is still going", async ({ page }) => {
  const base = makeSeedWorkout("Left Open", 1), then = new Date(Date.now() - 26 * 3600000);
  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto("/");
  await seedTrainingState(page, { ...makeSeedState([]), workouts: [{ ...base, status: "active", completedAt: null, startedAt: then.toISOString(), updatedAt: then.toISOString() }] });
  await page.reload();
  const card = page.locator(".active-workout-card");
  await expect(card).toContainText("Still going?");
  await expect(card).toContainText(/Started (yesterday|2 days ago)/);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
  await card.click();
  await expect(page.locator(".workout-header")).toBeVisible();
});
