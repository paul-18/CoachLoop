import type { Page } from "@playwright/test";

/** A blank workout opens on "What are you doing first?". Close it to start from the empty exercise. */
export async function closeFirstQuestion(page: Page) {
  await page.getByRole("dialog", { name: "What are you doing first?" }).getByRole("button", { name: "Close", exact: true }).click();
}
