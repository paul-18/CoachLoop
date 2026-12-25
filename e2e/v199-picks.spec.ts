import { expect, test, type Page } from "@playwright/test";
import { makeSeedState, makeSeedWorkout, seedTrainingState } from "./helpers/seed-training-state";
import { closeFirstQuestion } from "./helpers/close-first-question";

const noOverflow = async (page: Page) => expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
const tab = (page: Page, name: string) => page.locator(".mobile-nav").getByRole("tab", { name, exact: true }).click();
async function seed(page: Page) {
  await page.goto("/");
  await seedTrainingState(page, makeSeedState([makeSeedWorkout("Push Day", 3, "Barbell Bench Press")]));
  await page.reload();
}
async function blankWithBench(page: Page) {
  await page.getByRole("button", { name: "Blank workout", exact: true }).click();
  await closeFirstQuestion(page);
  await page.getByRole("button", { name: "Add exercise", exact: true }).click();
  await page.getByPlaceholder(/Search/).fill("Barbell Bench Press");
  await page.getByRole("button", { name: /^(Add )?Barbell Bench Press/ }).first().click();
}

test("v199: swap has search and pictures, and never offers the same lift", async ({ page }) => {
  await seed(page);
  await blankWithBench(page);
  await page.getByRole("button", { name: /^(Swap|Substitute)/ }).first().click();
  const sheet = page.getByRole("dialog", { name: /^Swap/ });
  await expect(sheet.getByText("Good swaps")).toBeVisible();
  await expect(sheet.locator("img, svg image, .picker-row").first()).toBeVisible();
  await expect(sheet.getByRole("button", { name: "Barbell Bench Press", exact: true })).toHaveCount(0);
  await sheet.getByPlaceholder("Search exercises").fill("goblet");
  await sheet.getByRole("button", { name: /Goblet Squat/i }).first().click();
  await noOverflow(page);
  await sheet.getByRole("button", { name: "Swap exercise" }).click();
  await expect(sheet).toHaveCount(0);
  await expect(page.locator(".exercise-name-input").first()).toHaveValue(/Goblet Squat/i);
});

test("v199: your own activity can be made during a workout", async ({ page }) => {
  await seed(page);
  await blankWithBench(page);
  await page.getByRole("button", { name: "Add activity" }).first().click();
  await page.getByRole("button", { name: /^\+? ?New/ }).click();
  await page.getByRole("dialog").getByRole("textbox").first().fill("Rope climbing");
  await page.getByRole("dialog").getByRole("button", { name: /^(Save|Add)/ }).last().click();
  await expect(page.locator('input[value="Rope climbing"]')).toHaveCount(1);
  await noOverflow(page);
});

test("v199: the AI summary uses buttons, not drop-down lists", async ({ page }) => {
  await seed(page);
  await page.getByRole("button", { name: /Log something else/ }).click();
  await page.getByRole("button", { name: /Ask your AI chat/ }).click();
  const dialog = page.getByRole("dialog", { name: "Summary for your AI" });
  await dialog.getByRole("button", { name: "Next few workouts", exact: true }).click();
  const count = dialog.getByRole("group", { name: "How many workouts" });
  await count.getByRole("button", { name: "4", exact: true }).click();
  await expect(count.getByRole("button", { name: "4", exact: true })).toHaveAttribute("aria-pressed", "true");
  await expect(dialog.locator("select")).toHaveCount(0);
  await noOverflow(page);
});

test("v199: the sample log offers no backup button", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "See an example log" }).click();
  await tab(page, "Settings");
  await expect(page.getByText("Sample log", { exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "Save a backup" })).toHaveCount(0);
  await noOverflow(page);
});
