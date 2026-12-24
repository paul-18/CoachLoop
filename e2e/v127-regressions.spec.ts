import { expect, test } from "@playwright/test";
import { makeSeedState, makeSeedWorkout, seedTrainingState } from "./helpers/seed-training-state";

test("Demo mode keeps zero horizontal overflow across all tabs at 390px phone viewport", async ({ page }) => {
  const pageErrors: string[] = [];
  page.on("pageerror", (error) => pageErrors.push(error.message));

  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");

  // Enter demo mode from FirstSteps (or Settings if already configured)
  const sampleBtn = page.getByRole("button", { name: "Explore sample log", exact: true });
  await sampleBtn.click();
  await expect(page.locator(".demo-bar")).toBeVisible();

  const navigation = page.locator(".mobile-nav");
  for (const name of ["Today", "History", "Coach", "Progress", "Settings"]) {
    const tab = navigation.getByRole("tab", { name, exact: true });
    await tab.click();
    await expect(tab).toHaveAttribute("aria-selected", "true");
    await expect(page.locator(`#panel-${name.toLowerCase()}`)).toHaveAttribute("data-state", "active");
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth);
    expect(overflow, `${name} panel should have zero horizontal overflow in Demo mode`).toBe(false);
  }

  expect(pageErrors).toEqual([]);
});

test("Browser Back closes History workout editor and returns cleanly to History", async ({ page }) => {
  const pageErrors: string[] = [];
  page.on("pageerror", (error) => pageErrors.push(error.message));

  await page.goto("/");
  const state = makeSeedState([makeSeedWorkout("Upper Strength Session", 1)]);
  await seedTrainingState(page, state);
  await page.reload();

  const navigation = page.locator(".mobile-nav");
  await navigation.getByRole("tab", { name: "History", exact: true }).click();
  await expect(page.locator("#panel-history")).toHaveAttribute("data-state", "active");

  const card = page.locator(".history-card").filter({ hasText: "Upper Strength Session" }).first();
  await card.getByRole("button").first().click();
  await card.getByRole("button", { name: "Edit", exact: true }).click();
  await expect(page.locator(".workout-header")).toBeVisible();

  await page.goBack();
  await expect(page.locator(".workout-header")).toHaveCount(0);
  await expect(page.locator("#panel-history")).toHaveAttribute("data-state", "active");

  expect(pageErrors).toEqual([]);
});

test("Today streak pill opens the Training Calendar through its goal dialog", async ({ page }) => {
  const pageErrors: string[] = [];
  page.on("pageerror", (error) => pageErrors.push(error.message));

  await page.goto("/");
  const state = makeSeedState([makeSeedWorkout("Morning Push", 1)]);
  await seedTrainingState(page, state);
  await page.reload();

  const streakLink = page.locator(".today-streak-link");
  await expect(streakLink).toBeVisible();
  await streakLink.click();
  await page.getByRole("dialog", { name: "Weekly streak goal" }).getByRole("button", { name: "Open training calendar" }).click();

  await expect(page.locator("#panel-progress")).toHaveAttribute("data-state", "active");
  const calendarDisclosure = page.locator("details.training-calendar-disclosure");
  await expect(calendarDisclosure).toHaveAttribute("open", "");

  expect(pageErrors).toEqual([]);
});
