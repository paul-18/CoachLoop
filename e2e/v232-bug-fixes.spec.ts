import { expect, test, type Page } from "@playwright/test";
import { defaultState, type AppSettings } from "../app/domain/training-types";
import { makeSeedState, makeSeedWorkout, seedTrainingState } from "./helpers/seed-training-state";

const withGym: Partial<AppSettings> = { gyms: [{ id: "g1", name: "Home", equipment: "Bands" }], activeGymId: "g1", coachCheckIn: { ...defaultState().settings.coachCheckIn, equipment: "Home: Bands" } };
async function coach(page: Page, settings: Partial<AppSettings> = {}) {
  const base = makeSeedState([makeSeedWorkout("Push", 1)]);
  await page.goto("/");
  await expect(async () => {
    await seedTrainingState(page, { ...base, settings: { ...base.settings, ...settings } });
    await page.reload();
    await page.locator("#mobile-tab-coach").click({ timeout: 3000 });
    await expect(page.locator(".coach-wants")).toBeVisible({ timeout: 3000 });
  }).toPass();
}
const demo = async (page: Page) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Skip for now", exact: true }).click();
  await page.locator("#mobile-tab-settings").click();
  await page.getByRole("button", { name: "About and updates" }).click();
  await page.getByText("Look around with sample data", { exact: true }).click();
  await page.getByRole("button", { name: "Explore a sample log" }).click();
  await expect(page.locator(".demo-bar")).toBeVisible();
};

test("v232: typing other equipment never presses the buttons", async ({ page }) => {
  await coach(page);
  await page.getByRole("button", { name: "Add a gym" }).click();
  const sheet = page.getByRole("dialog"), other = sheet.getByLabel("Anything else?");
  await sheet.getByLabel("Name").fill("Base gym");
  await other.pressSequentially("Rower machine");
  await other.fill("");
  await other.pressSequentially("Bike rack, dumbbells up to 50 lb");
  await expect(sheet.locator('.gym-equipment [aria-pressed="true"]')).toHaveCount(0);
  await sheet.getByRole("button", { name: "Cables" }).click();
  await expect(other).toHaveValue("Bike rack, dumbbells up to 50 lb");
  await sheet.getByRole("button", { name: "Save gym" }).click();
  await expect(page.locator(".gym-has")).toHaveText("Cables, Bike rack, dumbbells up to 50 lb");
  // Removing it and tapping Undo brings back the typed part too.
  await page.getByRole("button", { name: "Change Base gym" }).click();
  await expect(other).toHaveValue("Bike rack, dumbbells up to 50 lb");
  await sheet.getByRole("button", { name: "Remove" }).click();
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(page.locator(".gym-has")).toHaveText("Cables, Bike rack, dumbbells up to 50 lb");
});

test("v232: Coach shows the equipment that is really copied", async ({ page }) => {
  await coach(page, withGym);
  const home = page.locator(".gym-line").getByRole("button", { name: "Home", exact: true });
  await expect(home).toHaveAttribute("aria-pressed", "true");
  await page.locator(".coach-change > summary").click();
  await page.getByRole("button", { name: /All options/ }).click();
  await page.getByRole("dialog").getByLabel("Equipment", { exact: true }).fill("Hotel: treadmill only");
  await page.keyboard.press("Escape");
  await expect(home).toHaveAttribute("aria-pressed", "false");
  await expect(page.locator(".gym-has")).toHaveText("Hotel: treadmill only");
  await home.click();
  await expect(home).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator(".gym-has")).toHaveText("Bands");
});

test("v232: the demo bar stays when a menu opens further down", async ({ page }) => {
  await page.setViewportSize({ width: 402, height: 874 });
  await demo(page);
  await page.getByRole("button", { name: /^Start Upper Power/ }).click();
  await expect(page.locator(".workout-header")).toBeVisible();
  await expect(page.locator(".workout-header")).not.toContainText("not saved");
  await page.evaluate(() => scrollTo(0, 400));
  await page.waitForTimeout(400);
  const before = await page.evaluate(() => scrollY);
  await page.getByRole("button", { name: /^Options for Barbell Bench Press, Set 2/ }).click();
  await expect(page.getByRole("menu")).toBeVisible();
  expect((await page.locator(".demo-bar").boundingBox())!.y).toBe(0);
  // Every line starts at the same place.
  const starts = await page.locator('[role="menu"] > [role="menuitem"]').evaluateAll((all) => all.map((one) => Boolean(one.querySelector("svg"))));
  expect(starts.every(Boolean)).toBe(true);
  await page.mouse.wheel(0, 300).catch(() => undefined);
  await page.waitForTimeout(200);
  expect(await page.evaluate(() => scrollY)).toBe(before);
});

test("v232: your own activity is recognised however its name is typed", async ({ page }) => {
  const base = makeSeedState([makeSeedWorkout("Push", 1)]);
  await page.setViewportSize({ width: 402, height: 874 });
  await page.goto("/");
  await expect(async () => {
    await seedTrainingState(page, { ...base, customExercises: [{ id: "cex1", name: "Kayaking", category: "Activity", trackingType: "distance_time", svgSlug: "own-kayak", updatedAt: new Date().toISOString() }] as never });
    await page.reload();
    await page.getByRole("button", { name: /^Log something/ }).first().click({ timeout: 3000 });
  }).toPass();
  await page.getByRole("dialog").getByRole("button", { name: "Other", exact: true }).click();
  await page.getByLabel("What did you do?").fill("KAYAKING ");
  await expect(page.getByLabel(/^Distance/)).toBeVisible();
  await expect(page.getByText("Give it its own button for next time")).toHaveCount(0);
  await page.getByLabel(/^Distance/).fill("4");
  await page.getByLabel("Minutes").fill("30");
  await page.getByRole("button", { name: /^Save/ }).click();
  await expect(page.getByText("Session saved")).toBeVisible();
  await expect(page.locator(".app-main")).not.toContainText("KAYAKING");
  await page.locator("#mobile-tab-today").click();
  await page.getByRole("button", { name: /^Log something/ }).first().click();
  await expect(page.getByRole("dialog").getByRole("button", { name: "Kayaking", exact: true })).toBeVisible();
});

test("v232: a long set menu shows that more is below, until its end", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 667 });
  await demo(page);
  await page.getByRole("button", { name: /^Start Upper Power/ }).click();
  await page.getByRole("button", { name: /^Options for Barbell Bench Press, Set 2/ }).click();
  const menu = page.locator(".set-menu");
  await expect(menu).toHaveAttribute("data-more", "");
  await menu.evaluate((box) => { box.scrollTop = box.scrollHeight; });
  await expect(menu).not.toHaveAttribute("data-more", "");
  await expect(page.getByRole("menuitem", { name: "Add set note" })).toBeVisible();
});

test("v232: Progress with everything turned off says so", async ({ page }) => {
  await page.goto("/");
  const base = makeSeedState([makeSeedWorkout("Push", 1)]);
  await expect(async () => {
    await seedTrainingState(page, { ...base, settings: { ...base.settings, progressSections: ["calendar"], weeklyCards: [] } });
    await page.reload();
    await page.locator("#mobile-tab-progress").click({ timeout: 3000 });
    await expect(page.getByText("Everything on this page is hidden.")).toBeVisible({ timeout: 3000 });
  }).toPass();
  await page.getByRole("button", { name: "Training calendar" }).click();
  await expect(page.getByText("Everything on this page is hidden.")).toHaveCount(0);
});
