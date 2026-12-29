import { expect, test } from "@playwright/test";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

// v126 regression test (P1-6): a backup over the 10 MB large-file line parses in
// a worker — the restore review opens and the page stays usable.
test("large backup restores through the worker", async ({ page }) => {
  const pageErrors: string[] = [];
  page.on("pageerror", (error) => pageErrors.push(error.message));

  await page.goto("/?view=settings");
  await expect(page.getByRole("button", { name: "Save a backup" })).toBeVisible();
  const downloadPromise = page.waitForEvent("download");
  await page.getByRole("button", { name: "Save a backup" }).click();
  const download = await downloadPromise;
  const downloadedPath = await download.path();
  expect(downloadedPath).not.toBeNull();
  const raw = JSON.parse(readFileSync(downloadedPath!, "utf8")) as Record<string, unknown>;
  raw.coachProfile = "x".repeat(11_000_000);
  const dir = mkdtempSync(join(tmpdir(), "coach-loop-large-backup-"));
  const largePath = join(dir, "large-backup.json");
  writeFileSync(largePath, JSON.stringify(raw));

  // The list moves up a little when the card above it says so.
  await expect(page.getByText("Backed up today")).toBeVisible();
  await page.getByRole("button", { name: "Backup and restore", exact: true }).click();
  await page.getByLabel("Choose a backup to restore").setInputFiles(largePath);
  await expect(page.getByRole("dialog", { name: "Restore this backup?" })).toBeVisible({ timeout: 30000 });
  // Since v231 older messages leave when the review opens; they used to cover Cancel. Shorter than their own 4 seconds.
  await expect(page.locator("[data-sonner-toast]")).toHaveCount(0, { timeout: 2000 });
  const resources = await page.evaluate(() => performance.getEntriesByType("resource").map((entry) => entry.name));
  expect(resources.some((name) => name.includes("backup-worker"))).toBe(true);
  await page.getByRole("button", { name: "Cancel", exact: true }).click();
  await expect(page.getByRole("dialog", { name: "Restore this backup?" })).toBeHidden();

  expect(pageErrors).toEqual([]);
});
