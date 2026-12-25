import { expect, test } from "@playwright/test";
import { makeSeedState, makeSeedWorkout, seedTrainingState } from "./helpers/seed-training-state";
import { closeFirstQuestion } from "./helpers/close-first-question";

test("Modal close button meets 44x44 touch target and Coach tab shows Build coach brief with 0 goals", async ({ page }) => {
  const pageErrors: string[] = [];
  page.on("pageerror", (error) => pageErrors.push(error.message));

  await page.goto("/");
  await page.getByRole("button", { name: "Skip for now", exact: true }).click();
  await page.locator(".mobile-nav").getByRole("tab", { name: "Coach", exact: true }).click();

  await page.locator(".coach-change > summary").click();
  const buildBtn = page.getByRole("button", { name: "All options and templates", exact: true });
  await expect(buildBtn).toBeVisible();
  await buildBtn.click();

  const dialog = page.getByRole("dialog", { name: "Summary for your AI" });
  await expect(dialog).toBeVisible();
  const closeBtn = dialog.getByRole("button", { name: "Close", exact: true });
  const box = await closeBtn.boundingBox();
  expect(box).not.toBeNull();
  expect(box!.width).toBeGreaterThanOrEqual(44);
  expect(box!.height).toBeGreaterThanOrEqual(44);
  await closeBtn.click();
  await expect(dialog).toBeHidden();

  expect(pageErrors).toEqual([]);
});

test("Workout Preview Close fits inside 390px phone viewport and plans can be deleted", async ({ page }) => {
  const pageErrors: string[] = [];
  page.on("pageerror", (error) => pageErrors.push(error.message));

  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await page.getByRole("button", { name: "Skip for now", exact: true }).click();
  await page.getByRole("button", { name: /Import workout/ }).click();
  await page.getByRole("button", { name: "Try an example", exact: true }).click();
  await page.getByRole("button", { name: "Save for later", exact: true }).click();

  const row = page.locator(".planned-row-header").first();
  if (await row.isVisible()) await row.click();
  await page.getByRole("button", { name: /^Preview / }).first().click();
  const dialog = page.locator(".plan-preview-dialog");
  await expect(dialog).toBeVisible();

  const clipped = await dialog.evaluate((el) => {
    const dialogRect = el.getBoundingClientRect();
    return Array.from(el.querySelectorAll(".plan-preview-actions button")).some((btn) => {
      const r = btn.getBoundingClientRect();
      return r.left < dialogRect.left - 1 || r.right > dialogRect.right + 1;
    });
  });
  expect(clipped).toBe(false);

  await dialog.getByRole("button", { name: "Close", exact: true }).first().click();
  await expect(dialog).toBeHidden();

  await page.getByRole("button", { name: /^More options for / }).first().click();
  await page.getByRole("menuitem", { name: "Delete" }).click();
  await page.getByRole("button", { name: "Delete plan", exact: true }).click();
  await expect(page.locator(".plan-card, .planned-row")).toHaveCount(0);

  expect(pageErrors).toEqual([]);
});

test("Active workout shows visible Back label, closes on Browser Back, and persists rest mute", async ({ page }) => {
  const pageErrors: string[] = [];
  page.on("pageerror", (error) => pageErrors.push(error.message));

  await page.goto("/");
  await page.getByRole("button", { name: "Skip for now", exact: true }).click();
  await page.getByRole("button", { name: /^(?:Blank workout|Start my first workout)$/ }).click();
  await closeFirstQuestion(page);

  const backBtn = page.getByRole("button", { name: "Back to today", exact: true });
  await expect(backBtn).toBeVisible();
  const backBox = await backBtn.boundingBox();
  expect(backBox).not.toBeNull();
  expect(backBox!.width).toBeGreaterThanOrEqual(44);

  // Trigger rest timer and mute it; verify mute persists across navigation
  await page.locator('input[id^="reps-"]').nth(0).fill("5");
  await page.locator("button.set-check").nth(0).click();
  await expect(page.locator(".rest-timer")).toBeVisible();

  const muteBtn = page.getByRole("button", { name: "Mute rest timer chime", exact: true });
  await muteBtn.click();
  await expect(page.getByRole("button", { name: "Unmute rest timer chime", exact: true })).toBeVisible();

  // Browser Back closes active workout cleanly back to Today
  await page.goBack();
  await expect(page.locator(".workout-header")).toHaveCount(0);
  await expect(page.locator(".active-workout-card")).toBeVisible();

  // Reopen active workout: timer still muted
  await page.locator(".active-workout-card").click();
  await expect(page.getByRole("button", { name: "Unmute rest timer chime", exact: true })).toBeVisible();

  expect(pageErrors).toEqual([]);
});

test("History workout delete offers Undo that restores the workout", async ({ page }) => {
  const pageErrors: string[] = [];
  page.on("pageerror", (error) => pageErrors.push(error.message));

  await page.goto("/");
  const state = makeSeedState([makeSeedWorkout("Undo Delete Session", 1)]);
  await seedTrainingState(page, state);
  await page.reload();

  await page.locator(".mobile-nav").getByRole("tab", { name: "History", exact: true }).click();
  const card = page.locator(".history-card").filter({ hasText: "Undo Delete Session" }).first();
  await card.getByRole("button").first().click();
  await card.getByRole("button", { name: "More options for Undo Delete Session", exact: true }).click();
  await page.getByRole("menuitem", { name: "Delete", exact: true }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Delete", exact: true }).click();

  await expect(page.locator(".history-card").filter({ hasText: "Undo Delete Session" })).toHaveCount(0);
  const undoBtn = page.getByRole("button", { name: "Undo", exact: true });
  await expect(undoBtn).toBeVisible();
  await undoBtn.click();
  await expect(page.locator(".history-card").filter({ hasText: "Undo Delete Session" })).toHaveCount(1);

  expect(pageErrors).toEqual([]);
});
