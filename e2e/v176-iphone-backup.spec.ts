import { expect, test, type Page } from "@playwright/test";

/** An app opened from the iPhone Home Screen: no real downloads, only the share sheet. */
async function openInstalled(page: Page, outcome: "saved" | "cancelled") {
  await page.addInitScript((result) => {
    Object.defineProperty(navigator, "standalone", { value: true });
    Object.defineProperty(navigator, "canShare", { value: () => true });
    Object.defineProperty(navigator, "share", { value: async (data: { files: File[] }) => {
      (window as unknown as { shared: string[] }).shared = [data.files[0].name, await data.files[0].text()];
      if (result === "cancelled") throw new DOMException("closed", "AbortError");
    } });
  }, outcome);
  await page.goto("/");
  await page.getByRole("button", { name: "Skip for now" }).click();
  await page.locator("#mobile-tab-settings").click();
}

test("v176: closing the iPhone save sheet does not count as a backup", async ({ page }) => {
  await openInstalled(page, "cancelled");
  await page.getByRole("button", { name: "Save full backup" }).click();
  await expect(page.getByText("No backup saved")).toBeVisible();
  await page.getByRole("button", { name: "Backup and restore", exact: true }).click();
  await expect(page.locator("#backup")).toContainText("Last backup export requested: Never");
});

test("v176: saving through the iPhone sheet records the backup and sends the whole file", async ({ page }) => {
  await openInstalled(page, "saved");
  await page.getByRole("button", { name: "Save full backup" }).click();
  await expect(page.getByText("Backup saved or shared")).toBeVisible();
  await page.getByRole("button", { name: "Backup and restore", exact: true }).click();
  await expect(page.locator("#backup")).not.toContainText("Never");
  const [name, text] = await page.evaluate(() => (window as unknown as { shared: string[] }).shared);
  expect(name).toMatch(/^coach-loop-backup-\d{4}-\d{2}-\d{2}\.json$/);
  expect(JSON.stringify(JSON.parse(text))).toContain("workouts");
  await expect(page.getByRole("button", { name: "Share backup / Save to Files" })).toHaveCount(0);
});
