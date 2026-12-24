import { expect, type Page } from "@playwright/test";

/** HYROX is hidden on a new log, so turn it on the way a person would. */
export async function turnOnHyrox(page: Page) {
  const tab = (name: string) => page.locator(".mobile-nav").getByRole("tab", { name, exact: true });
  await tab("Settings").click();
  await page.getByRole("button", { name: "What shows on screen", exact: true }).click();
  await page.getByRole("checkbox", { name: "Show HYROX simulation on Today" }).click();
  await tab("Today").click();
  await expect(page.locator(".hyrox-entry")).toBeVisible();
}
