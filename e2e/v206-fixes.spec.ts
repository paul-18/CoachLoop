import { expect, test, type Page } from "@playwright/test";
import { makeSeedState, makeSeedWorkout, seedTrainingState } from "./helpers/seed-training-state";
import { openHyrox } from "./helpers/open-hyrox";

const open = async (page: Page, state: unknown) => { await page.goto("/"); await seedTrainingState(page, state); await page.reload(); };

test("v206: an exact effort outside 1 to 10 is never saved", async ({ page }) => {
  const workout = { ...(makeSeedWorkout("Effort day", 0) as unknown as Record<string, unknown> & { id: string }), status: "active", completedAt: null, startedAt: new Date().toISOString() };
  await open(page, { ...makeSeedState([workout] as unknown as Parameters<typeof makeSeedState>[0]), activeWorkoutId: workout.id });
  await page.getByRole("button", { name: /^Workout in progress/ }).click();
  const next = page.locator('.set-check[aria-pressed="false"]').first();
  if (await next.count()) await next.click();
  await page.getByRole("button", { name: "Review", exact: true }).click();
  const finish = page.getByRole("alertdialog");
  await finish.locator("details.finish-more > summary").click();
  const box = finish.getByLabel("Session effort out of 10");
  await box.fill("7,5");
  await box.blur();
  await expect(box).toHaveValue("7.5");
  await expect(finish.getByText("7.5 out of 10")).toBeVisible();
  for (const typed of ["99", "abc"]) {
    await box.fill(typed);
    await expect(box).toHaveAttribute("aria-invalid", "true");
    await box.blur();
    await expect(box).toHaveValue("7.5");
  }
  await expect(page.getByText("Effort must be a number from 1 to 10").first()).toBeVisible();
  await box.fill("");
  await box.blur();
  await expect(box).toHaveValue("");
});

test("v206: the paste check shows RIR targets, and small slips by an AI chat are read", async ({ page }) => {
  await open(page, makeSeedState([makeSeedWorkout("Done", 1)] as unknown as Parameters<typeof makeSeedState>[0]));
  await page.locator(".mobile-nav").getByRole("tab", { name: "Coach", exact: true }).click();
  await page.getByRole("button", { name: "Paste workout" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("FITLOG workout text").fill("[FITLOG:3]\nWORKOUT|Push day|2026-12-25|\nEXERCISE|Bench Press|\nSET|5 reps|135 pounds total|2 RIR|\nSET|5|135 lb total|@8\nREST|90 sec|\n[/FITLOG]");
  await expect(dialog.getByText("Ready to import")).toBeVisible();
  await expect(dialog.getByText("target RIR 2")).toBeVisible();
  await expect(dialog.getByText("target RPE 8")).toBeVisible();
  await expect(dialog.getByText("2 sets · 90s rest")).toBeVisible();
});

test("v206: bodyweight, waist and HYROX boxes take a comma as the decimal mark", async ({ page }) => {
  const seed = makeSeedState([makeSeedWorkout("Done", 1)] as unknown as Parameters<typeof makeSeedState>[0]) as unknown as { settings: Record<string, unknown> };
  await open(page, { ...seed, settings: { ...seed.settings, progressSections: ["bodyweight", "waist"] } });
  await page.locator(".mobile-nav").getByRole("tab", { name: "Progress", exact: true }).click();
  await page.locator("#progress-tab-body").click();
  await page.getByRole("button", { name: "Log bodyweight" }).click();
  const weight = page.getByRole("dialog", { name: "Log bodyweight" });
  await weight.getByLabel("Weight").fill("82,5");
  await weight.getByRole("button", { name: "kg", exact: true }).click();
  // Changing the unit converts the number; it used to keep 82,5 and call it kg.
  await expect(weight.getByLabel("Weight")).toHaveValue(/^37\.42/);
  await weight.getByLabel("Weight").fill("82,5");
  await weight.getByRole("button", { name: "Save bodyweight" }).click();
  await expect(weight).toBeHidden();
  await expect(page.getByText("82.5 kg").first()).toBeVisible();
  await page.locator("summary", { hasText: "Waist measurements" }).click();
  await page.getByRole("button", { name: "Log waist" }).click();
  const waist = page.getByRole("dialog");
  await waist.getByLabel("Measurement").fill("32,5");
  // Changing the unit converts the number; it used to keep 32,5 and call it inches.
  await waist.getByRole("button", { name: "inches" }).click();
  await expect(waist.getByLabel("Measurement")).toHaveValue(/^12\.[78]/);
  await waist.getByRole("button", { name: "cm", exact: true }).click();
  await waist.getByLabel("Measurement").fill("82,5");
  await waist.getByRole("button", { name: /save/i }).click();
  await expect(waist).toBeHidden();
  await expect(page.locator(".feature-measurement").first()).toContainText("82.5 cm");

  await page.locator(".mobile-nav").getByRole("tab", { name: "Today", exact: true }).click();
  await openHyrox(page);
  const setup = page.getByRole("dialog", { name: "HYROX gym simulation" });
  await setup.locator("details.hyrox-adjust > summary").nth(3).click();
  const load = setup.getByLabel(/load \(kg\)/).first();
  await load.fill("92,5");
  await load.blur();
  await expect(load).toHaveValue("92.5");
});

test("v206: a set's exact RPE takes a comma", async ({ page }) => {
  const workout = { ...(makeSeedWorkout("RPE day", 0) as unknown as Record<string, unknown> & { id: string }), status: "active", completedAt: null, startedAt: new Date().toISOString() };
  await open(page, { ...makeSeedState([workout] as unknown as Parameters<typeof makeSeedState>[0]), activeWorkoutId: workout.id });
  await page.getByRole("button", { name: /^Workout in progress/ }).click();
  await page.getByRole("button", { name: "Review Barbell Bench Press" }).click();
  await page.locator(".optional-effort summary").first().click();
  await page.getByRole("button", { name: /^How hard was Set 1/ }).click();
  const box = page.getByRole("dialog", { name: "How hard was it?" }).getByRole("textbox");
  await box.fill("7,5");
  await box.blur();
  await expect(box).toHaveValue("7.5");
});
