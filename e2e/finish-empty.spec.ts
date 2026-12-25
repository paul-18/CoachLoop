import { expect, test } from "@playwright/test";
import { closeFirstQuestion } from "./helpers/close-first-question";

// v126 regression tests (P1-4): a workout with nothing marked complete cannot
// be finished, and duplicate exercise names warn at entry and in the finish
// dialog.
test("empty workout cannot be finished", async ({ page }) => {
  const pageErrors: string[] = [];
  page.on("pageerror", (error) => pageErrors.push(error.message));

  await page.goto("/");
  await page.getByRole("button", { name: "Skip for now", exact: true }).click();
  await page.getByRole("button", { name: /^(?:Blank workout|Start my first workout)$/ }).click();
  await closeFirstQuestion(page);
  await expect(page.getByRole("button", { name: "Review", exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Review", exact: true }).click();
  await expect(page.getByText(/Nothing is marked complete yet/)).toBeVisible();
  await expect(page.getByRole("heading", { name: "Finish workout" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Review", exact: true })).toBeVisible();

  expect(pageErrors).toEqual([]);
});

test("duplicate exercise names warn at entry and in the finish dialog", async ({ page }) => {
  const pageErrors: string[] = [];
  page.on("pageerror", (error) => pageErrors.push(error.message));

  await page.goto("/");
  await page.getByRole("button", { name: "Skip for now", exact: true }).click();
  await page.getByRole("button", { name: /^(?:Blank workout|Start my first workout)$/ }).click();
  await closeFirstQuestion(page);
  const names = page.getByLabel("Exercise name");
  await expect(names).toHaveCount(1);
  await names.first().fill("Bench Press");
  await page.getByRole("button", { name: "Add exercise", exact: true }).click();
  await page.getByRole("button", { name: /Blank exercise/i }).click();
  await expect(names).toHaveCount(2);
  await names.nth(1).fill("Bench Press");
  await expect(page.getByText(/is already in this workout/)).toBeVisible();
  await page.getByLabel("Bench Press, Set 1, actual reps").first().fill("8");
  await page.getByRole("button", { name: "Complete Bench Press, Set 1", exact: true }).first().click();
  await page.getByRole("button", { name: "Review", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Finish workout" })).toBeVisible();
  await expect(page.getByRole("alertdialog")).not.toContainText(/appears twice/);

  expect(pageErrors).toEqual([]);
});
