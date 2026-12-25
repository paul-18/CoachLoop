import type { Page } from "@playwright/test";

/** Opens something from Today: its own button on a new log, or under "Log something" once there is history. */
export async function startFromToday(page: Page, name: RegExp) {
  const more = page.locator(".today-start .log-something-else");
  const direct = page.locator(".today-start, .starter-guide").getByRole("button", { name });
  await more.or(direct).first().waitFor();
  if (await direct.count()) return direct.first().click();
  await more.click();
  await page.locator(".log-choices").getByRole("button", { name }).click();
}
export const startBlank = (page: Page) => startFromToday(page, /^(?:Blank workout|Start my first workout)/);
