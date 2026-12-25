import { expect, test } from "@playwright/test";
import { closeFirstQuestion } from "./helpers/close-first-question";

const skip = async (page: import("@playwright/test").Page) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Skip for now", exact: true }).click();
};

test("v188: a saved hold is edited as a number and keeps its seconds", async ({ page }) => {
  await page.setViewportSize({ width: 402, height: 874 });
  await skip(page);
  await page.getByRole("button", { name: /^(?:Blank workout|Start my first workout)$/ }).click();
  await closeFirstQuestion(page);
  await page.getByRole("button", { name: "Add exercise", exact: true }).click();
  const picker = page.getByRole("dialog", { name: "Add exercise" });
  await picker.getByPlaceholder(/Search/).fill("Plank");
  await picker.getByRole("button", { name: /^Plank/ }).first().click();
  const time = page.locator(".exercise-card").filter({ has: page.locator('input[value="Plank"]') }).getByLabel(/actual time/).first();
  await time.fill("50");
  await time.blur();
  await expect(time).toHaveValue("50 sec");
  await time.focus();
  await expect(time).toHaveValue("50");
  await time.press("End");
  await time.press("Backspace");
  await time.pressSequentially("5");
  await time.blur();
  await expect(time).toHaveValue("55 sec");
});

test("v188: an iPhone stuck on offline can still check for updates", async ({ page }) => {
  await page.addInitScript(() => Object.defineProperty(Navigator.prototype, "onLine", { configurable: true, get: () => false }));
  await page.setViewportSize({ width: 402, height: 874 });
  await skip(page);
  await expect(page.getByText("Offline", { exact: true })).toBeHidden({ timeout: 8000 });
  await page.locator(".mobile-nav").getByRole("tab", { name: "Settings", exact: true }).click();
  await page.locator("#settings-about").click();
  await page.getByRole("button", { name: "Check updates" }).click();
  await expect(page.getByText(/up to date|latest/i).first()).toBeVisible();
});
