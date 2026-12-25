import { expect, test } from "@playwright/test";
import { closeFirstQuestion } from "./helpers/close-first-question";

test("v165: slidable exercise/activity picker, 64px SVGs, alias search, multi-select, + Custom, card thumbnails & failure/drop sets", async ({ page }) => {
  const consoleErrors: string[] = [];
  const pageErrors: string[] = [];
  const failedAssetRequests: string[] = [];

  page.on("console", (msg) => {
    if (msg.type() === "error") consoleErrors.push(msg.text());
  });
  page.on("pageerror", (err) => pageErrors.push(err.message));
  page.on("response", (res) => {
    if (res.url().includes("/assets/exercises/") && res.status() >= 400) {
      failedAssetRequests.push(`${res.status()} ${res.url()}`);
    }
  });

  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");

  await page.getByRole("button", { name: "Skip for now", exact: true }).click();
  await page.getByRole("button", { name: /^(?:Blank workout|Start my first workout)$/ }).click();
  await closeFirstQuestion(page);
  await expect(page.locator(".workout-header")).toBeVisible();

  // 1. Open Add exercise picker -> horizontal category strip + 0px page overflow
  await page.getByRole("button", { name: "Add exercise", exact: true }).click();
  const picker = page.getByRole("dialog", { name: "Add exercise" });
  await expect(picker).toBeVisible();
  await expect(picker.getByRole("tab", { name: "For you" })).toBeVisible();
  await expect(picker.getByRole("tab", { name: "Chest" })).toBeVisible();
  await expect(picker.getByLabel("Search exercises and activities")).not.toBeFocused();

  const overflowInPicker = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflowInPicker).toBeLessThanOrEqual(1);

  // 2. Alias search ("Bench Press" matches Barbell Bench Press) & single-tap add
  await picker.getByLabel("Search exercises and activities").fill("Bench Press");
  await expect(picker.getByText("Barbell Bench Press", { exact: true })).toBeVisible();
  await picker.getByRole("button", { name: /Barbell Bench Press/i }).first().click();
  await expect(picker).toBeHidden();

  // 3. Live card 48x48 thumbnail + tap-to-enlarge preview dialog
  const previewBtn = page.getByRole("button", { name: "Preview illustration for Barbell Bench Press" });
  await expect(previewBtn).toBeVisible();
  await previewBtn.click();
  const previewDialog = page.getByRole("dialog", { name: "Barbell Bench Press" });
  await expect(previewDialog).toBeVisible();
  await previewDialog.getByRole("button", { name: "Close" }).click();
  await expect(previewDialog).toBeHidden();

  // 4. Multi-select 2 items -> sticky "Add 2 exercises" bar
  await page.getByRole("button", { name: "Add exercise", exact: true }).click();
  await picker.getByRole("tab", { name: "Back" }).click();
  await picker.getByRole("checkbox", { name: "Select Pull-Up" }).click();
  await picker.getByRole("checkbox", { name: "Select Barbell Bent-Over Row" }).click();
  await picker.getByRole("button", { name: "Add 2 exercises" }).click();
  await expect(picker).toBeHidden();

  // 5. + Custom inline creation
  await page.getByRole("button", { name: "Add exercise", exact: true }).click();
  await picker.getByRole("tab", { name: "Create" }).click();
  await picker.getByLabel("Custom exercise name").fill("Zercher Squat");
  await picker.getByRole("button", { name: /Save & add to workout/i }).click();
  await expect(picker).toBeHidden();
  await expect(page.locator('input[aria-label="Exercise name"][value="Zercher Squat"]')).toBeVisible();

  // 6. Failure set & Drop set toggles via compact Set type chips
  const optionsTrigger = page.getByRole("button", { name: /Options for Barbell Bench Press, Set 1/i });
  await optionsTrigger.click();
  await page.getByRole("menuitemcheckbox", { name: "Failure set" }).click();
  await page.getByRole("menuitemcheckbox", { name: "Drop set" }).click();
  await page.keyboard.press("Escape");
  await expect(page.locator(".set-row.is-failure.is-drop-set")).toBeVisible();
  await expect(page.locator(".set-row.is-failure.is-drop-set .set-number-top")).toHaveText("DF1");

  expect(failedAssetRequests).toEqual([]);
  expect(pageErrors).toEqual([]);
  expect(consoleErrors).toEqual([]);
});
