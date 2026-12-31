import { expect, test } from "@playwright/test";
import { makeSeedState, makeSeedWorkout, seedTrainingState } from "./helpers/seed-training-state";

test("v244: a message on top of a window does not catch the tap meant for its button", async ({ page }) => {
  await page.goto("/");
  await seedTrainingState(page, { ...makeSeedState([makeSeedWorkout("Done", 1)]), bodyweightEntries: [{ id: "w", date: "2026-11-20", weight: 180, unit: "lb", updatedAt: "2026-11-20T08:00:00.000Z" }] });
  await page.reload();
  await page.locator("#mobile-tab-progress").or(page.getByRole("tab", { name: "Progress", exact: true })).first().click();
  await page.getByRole("tab", { name: "Body", exact: true }).click();
  await page.getByRole("button", { name: "Set a start line" }).click();
  const form = page.getByRole("dialog", { name: "Start line" });
  await form.getByRole("button", { name: "Save" }).click();
  const message = page.locator("[data-sonner-toast]").filter({ hasText: "Start line saved" });
  await expect(message).toBeVisible();
  // With no window open it is an ordinary message; with one open, taps go through it.
  await expect(form).toHaveCount(0);
  await expect(message).not.toHaveCSS("pointer-events", "none");
  await page.getByRole("button", { name: /^Start line:/ }).click();
  await expect(message).toHaveCSS("pointer-events", "none");
  await form.getByRole("button", { name: "Remove" }).click({ timeout: 2000 });
  await expect(form).toHaveCount(0);
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(page.getByRole("button", { name: /^Start line:/ })).toBeVisible();
});
