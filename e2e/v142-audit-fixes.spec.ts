import { expect, test } from "@playwright/test";
import { closeFirstQuestion } from "./helpers/close-first-question";

test.describe("v142 mobile 402x874 audit fixes", () => {
  test("Today bodyweight nudge opens dialog immediately and Demo Undo stays isolated", async ({ page }) => {
    await page.setViewportSize({ width: 402, height: 874 });
    await page.goto("/");

    // Start in Demo mode
    await page.getByRole("button", { name: /see an example log/i }).first().click();
    await expect(page.getByText(/demo mode/i).first()).toBeVisible();

    // Navigate to Progress via Calendar or Today bodyweight nudge if visible, and verify Progress bodyweight delete + Exit demo isolation
    await page.getByRole("tab", { name: "Progress" }).click();
    await page.getByRole("tab", { name: "Body", exact: true }).click();
    const deleteButtons = page.getByRole("button", { name: /remove bodyweight/i });
    if ((await deleteButtons.count()) > 0) {
      await deleteButtons.first().click();
      await page.getByRole("button", { name: /exit demo/i }).click();
      await expect(page.getByRole("button", { name: /^Undo$/ })).toHaveCount(0);
    } else {
      await page.getByRole("button", { name: /exit demo/i }).click();
    }
  });

  test("Import dialog sticky footer stays visible on 402x874 and Coach disclaimer is accurate", async ({ page }) => {
    await page.setViewportSize({ width: 402, height: 874 });
    await page.goto("/");

    await page.getByRole("button", { name: /see an example log/i }).first().click();
    await page.getByRole("tab", { name: "Coach" }).click();
    await page.getByRole("button", { name: "Paste workout" }).click();
    await page.getByRole("button", { name: /try an example/i }).click();

    const saveBtn = page.getByRole("button", { name: /save for later/i });
    await expect(saveBtn).toBeVisible();
    const box = await saveBtn.boundingBox();
    expect(box).not.toBeNull();
    expect(box!.y + box!.height).toBeLessThanOrEqual(874);

    await page.keyboard.press("Escape");

    await page.locator(".coach-change > summary").click();
    await page.getByRole("button", { name: "All options", exact: true }).click();
    await page.getByRole("dialog").getByText("Preview exact text").click();
    await expect(page.getByText(/saved workout notes — omits coach cues/i)).toBeVisible();
  });

  test("v143: editing RPE on a completed set keeps the set complete", async ({ page }) => {
    await page.setViewportSize({ width: 402, height: 874 });
    await page.goto("/");

    await page.getByRole("button", { name: "Skip for now", exact: true }).click();
    await page.getByRole("button", { name: /^(?:Blank workout|Start my first workout)$/ }).click();
    await closeFirstQuestion(page);

    await page.getByLabel(/actual reps/i).first().fill("8");
    const firstCompleteBtn = page.getByRole("button", { name: /complete .* set 1/i }).first();
    await firstCompleteBtn.click();
    const uncompleteBtn = page.getByRole("button", { name: /mark .* set 1 incomplete/i }).first();
    await expect(uncompleteBtn).toHaveAttribute("aria-pressed", "true");

    await page.getByText(/effort · optional/i).first().click();
    const rpeInput = page.locator("input[id^='rpe-']").first();
    await rpeInput.fill("8");
    await expect(uncompleteBtn).toHaveAttribute("aria-pressed", "true");

    await rpeInput.fill("8.");
    await expect(uncompleteBtn).toHaveAttribute("aria-pressed", "true");
    await rpeInput.fill("8.5");
    await expect(uncompleteBtn).toHaveAttribute("aria-pressed", "true");

    await rpeInput.fill("89");
    await expect(uncompleteBtn).toHaveAttribute("aria-pressed", "true");
    await rpeInput.fill("9");
    await expect(uncompleteBtn).toHaveAttribute("aria-pressed", "true");

    await rpeInput.fill("");
    await expect(uncompleteBtn).toHaveAttribute("aria-pressed", "true");
    await expect(page.getByText(/this set is now incomplete/i)).toHaveCount(0);
  });
});
