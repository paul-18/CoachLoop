import type { Page } from "@playwright/test";

/** HYROX is the last button under Log something else (all open on a new log). */
export async function openHyrox(page: Page) {
  const more = page.getByRole("button", { name: "Log something else" });
  const hyrox = page.getByRole("button", { name: "HYROX race or practice" });
  await more.or(hyrox).first().waitFor();
  if (await more.isVisible()) await more.click();
  await hyrox.click();
}
