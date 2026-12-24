import { expect, test, type Page } from "@playwright/test";
import { makeSeedState, makeSeedWorkout, seedTrainingState } from "./helpers/seed-training-state";

const open = async (page: Page, goals = ["Bench 225"]) => {
  await page.goto("/");
  await seedTrainingState(page, { ...makeSeedState([makeSeedWorkout("First", 1)]), goals });
  await page.reload();
  await page.locator(".mobile-nav").getByRole("tab", { name: "Settings", exact: true }).click();
};
const pages = ["Goals and events", "About you", "Workout defaults", "Exercises and tests", "Colors and pictures", "What shows on screen", "Backup and restore", "About and updates"];
const row = (page: Page, name: string) => page.locator(".settings-list").getByRole("button", { name: new RegExp(`^${name}`) });

test("v183: each page opens, fits the screen, and goes back to the same row", async ({ page }) => {
  await open(page);
  for (const name of pages) {
    await row(page, name).click();
    await expect(page.getByRole("heading", { level: 1, name, exact: true })).toBeFocused();
    for (const size of [{ width: 390, height: 844 }, { width: 874, height: 402 }, { width: 1280, height: 800 }, { width: 402, height: 874 }]) {
      await page.setViewportSize(size);
      expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), `${name} at ${size.width}`).toBeLessThanOrEqual(0);
    }
    const small = await page.locator(".settings-page").evaluate((element) => [...element.querySelectorAll<HTMLElement>("button:not([role=checkbox]), summary, input:not([type=file])")].filter((item) => item.offsetParent && item.getBoundingClientRect().height < 43.5).map((item) => item.getAttribute("aria-label") ?? item.textContent));
    expect(small, name).toEqual([]);
    await page.getByRole("button", { name: "Settings", exact: true }).click();
    await expect(row(page, name)).toBeFocused();
  }
});

test("v183: the back swipe and the Settings tab both return to the list", async ({ page }) => {
  await open(page);
  await row(page, "Workout defaults").click();
  await page.goBack();
  await expect(page.locator(".settings-list")).toBeVisible();
  await row(page, "Colors and pictures").click();
  await page.locator(".mobile-nav").getByRole("tab", { name: "Settings", exact: true }).click();
  await expect(page.locator(".settings-list")).toBeVisible();
  await row(page, "About you").click();
  await page.locator(".mobile-nav").getByRole("tab", { name: "Today", exact: true }).click();
  await page.locator(".mobile-nav").getByRole("tab", { name: "Settings", exact: true }).click();
  await expect(page.locator(".settings-list")).toBeVisible();
});

test("v183: a goal, a unit and a hidden section are kept", async ({ page }) => {
  await open(page);
  await expect(row(page, "Goals and events")).toContainText("1 goal");
  await row(page, "Goals and events").click();
  await page.getByRole("button", { name: "Add goal" }).click();
  await page.getByRole("dialog").getByRole("textbox").fill("Run 5 km under 25 min");
  await page.getByRole("dialog").getByRole("button", { name: "Save", exact: true }).click();
  await page.getByRole("button", { name: "Settings", exact: true }).click();
  await expect(row(page, "Goals and events")).toContainText("2 goals");
  await row(page, "Workout defaults").click();
  await page.getByRole("button", { name: "Kilograms (kg)" }).click();
  await page.getByRole("button", { name: "Settings", exact: true }).click();
  await expect(row(page, "Workout defaults")).toContainText("kg");
  await row(page, "What shows on screen").click();
  await page.getByRole("checkbox", { name: "Show HYROX simulation on Today" }).click();
  // What Progress shows is chosen in one place, on Progress itself.
  await page.getByRole("button", { name: "Choose what Progress shows" }).click();
  await page.getByRole("dialog").getByRole("checkbox", { name: "Bodyweight", exact: true }).click();
  await expect(page.getByRole("dialog").getByRole("checkbox", { name: "Bodyweight", exact: true })).not.toBeChecked();
  await page.keyboard.press("Escape");
  await page.locator(".mobile-nav").getByRole("tab", { name: "Today", exact: true }).click();
  await expect(page.locator(".hyrox-entry")).toBeVisible();
});

test("v183: adding goals from Coach lands on the goals page", async ({ page }) => {
  await open(page, []);
  await page.locator(".mobile-nav").getByRole("tab", { name: "Coach", exact: true }).click();
  await page.locator(".coach-goals summary").click();
  await page.locator(".coach-goals").getByRole("button").first().click();
  await expect(page.getByRole("dialog", { name: "Add training goal" })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("heading", { level: 1, name: "Goals and events" })).toBeVisible();
});
