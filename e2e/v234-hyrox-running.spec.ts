import { expect, test } from "@playwright/test";

test("v234: demo Cardio counts HYROX running and lists it once", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Skip for now", exact: true }).click();
  await page.locator("#mobile-tab-settings").click();
  await page.getByRole("button", { name: "About and updates" }).click();
  await page.getByText("Look around with sample data", { exact: true }).click();
  await page.getByRole("button", { name: "Explore a sample log" }).click();
  await expect(page.locator(".demo-bar")).toBeVisible();
  await page.locator("#mobile-tab-progress").click();
  await page.locator("#progress-tab-cardio").click();
  const card = page.getByRole("region", { name: "Cardio by week" });
  await expect(card).toContainText("55.8 km");
  const list = page.getByRole("region", { name: "Last runs" });
  const more = list.getByRole("button", { name: "Show more" });
  if (await more.count()) await more.click();
  await expect(list.getByText(/HYROX runs/)).toHaveCount(1);
  await expect(list.locator("button", { hasText: "HYROX runs" })).toContainText("8 km");
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});
