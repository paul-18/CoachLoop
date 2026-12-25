import { expect, test, type Page } from "@playwright/test";
import { makeSeedState, makeSeedWorkout, seedTrainingState } from "./helpers/seed-training-state";

const day = (ahead: number) => { const d = new Date(); d.setDate(d.getDate() + ahead); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
const answer = [1, 2, 3, 4, 5].map((n) => `(FITLOG ${n})\n[FITLOG:3]\nWORKOUT|Session ${n}|${day(n)}\nEXERCISE|Barbell Bench Press\nSET|8|100 lb total|RPE 7\nREST|120\n[/FITLOG]`).join("\n\n");

async function open(page: Page) {
  await page.goto("/");
  await seedTrainingState(page, makeSeedState([makeSeedWorkout("Push Day", 3, "Barbell Bench Press")]));
  await page.reload();
}

test("v209: next few workouts and templates ask for one box, in a new chat and an old one", async ({ page }) => {
  await open(page);
  await page.locator(".mobile-nav").getByRole("tab", { name: "Coach", exact: true }).click();
  await page.getByText(/See or change/).first().click();
  await page.getByRole("button", { name: /All options and templates/ }).first().click();
  const dialog = page.getByRole("dialog", { name: "Summary for your AI" });
  await dialog.getByRole("button", { name: "Next few workouts", exact: true }).click();
  await dialog.getByRole("group", { name: "How many workouts" }).getByRole("button", { name: "5", exact: true }).click();
  await dialog.locator("details", { hasText: "Preview exact text" }).locator("summary").click();
  const text = dialog.locator("pre");
  const oneBox = async () => {
    await expect(text).toContainText("all together in ONE fenced plain-text code block");
    await expect(text).toContainText("(FITLOG 1), (FITLOG 2)");
    await expect(text).not.toContainText("its own fenced");
  };
  for (const chat of [/Start a new chat/, /Continue existing chat/]) {
    const choice = dialog.getByRole("button", { name: chat });
    await choice.click();
    await expect(choice).toHaveAttribute("aria-pressed", "true");
    await expect(text).toContainText("exactly 5 separate importable workouts");
    await oneBox();
  }
  await dialog.getByRole("button", { name: "Workout templates", exact: true }).click();
  await expect(text).toContainText("exactly 5 reusable workout templates");
  await oneBox();
});

test("v209: one paste of five labelled workouts plans all five, or saves five templates", async ({ page }) => {
  await open(page);
  const dialog = page.getByRole("dialog", { name: "Paste your plan" });
  await page.getByRole("button", { name: /^Log something/ }).first().click();
  await page.getByRole("button", { name: /Import workout/ }).click();
  await dialog.getByLabel("FITLOG workout text").fill(answer);
  await expect(dialog.getByText("Found 5 workouts")).toBeVisible();
  await expect(dialog.getByText("Heads up")).toHaveCount(0);
  await dialog.getByRole("button", { name: "Schedule 5 workouts" }).click();
  await expect(page.getByText(/Session 1/).first()).toBeVisible();

  await page.getByRole("button", { name: /^Log something/ }).first().click();
  await page.getByRole("button", { name: /Import workout/ }).click();
  await dialog.getByRole("button", { name: "Template", exact: true }).click();
  await dialog.getByLabel("FITLOG workout text").fill(answer);
  await expect(dialog.getByText("Found 5 workouts")).toBeVisible();
  await dialog.getByRole("button", { name: "Save 5 templates" }).click();
  await expect(dialog).toBeHidden();
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(1);
});
