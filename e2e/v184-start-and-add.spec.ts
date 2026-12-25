import { expect, test, type Page } from "@playwright/test";
import { closeFirstQuestion } from "./helpers/close-first-question";

const noOverflow = async (page: Page) => expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);

test("v184: a new person starts a ready-made workout in two taps, on every screen size", async ({ page }) => {
  for (const [width, height] of [[402, 874], [320, 640], [874, 402]] as const) {
    await page.setViewportSize({ width, height });
    await page.goto("/");
    await expect(page.getByRole("heading", { name: "What are you doing today?" })).toBeVisible();
    await noOverflow(page);
    await page.getByRole("button", { name: /^Lifting/ }).click();
    await expect(page.getByRole("heading", { name: "Pick a first workout" })).toBeFocused();
    await noOverflow(page);
  }
  await page.getByRole("button", { name: "Start Full body" }).click();
  await expect(page.locator('input[aria-label="Exercise name"]')).toHaveCount(3);
  // The same start screen never comes back once something was chosen.
  await page.getByRole("button", { name: "Back to today" }).click();
  await expect(page.getByRole("heading", { name: "What are you doing today?" })).toHaveCount(0);
  await expect(page.locator(".active-workout-card")).toContainText("Full body");
});

test("v184: the first screen also starts a sport, opens a pasted plan, and going back changes nothing", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: /^Lifting/ }).click();
  await page.getByRole("button", { name: "Back", exact: true }).click();
  await page.getByRole("button", { name: /^I have a plan/ }).click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: /^Run, bike or sport/ }).click();
  await page.getByRole("dialog", { name: "Add activity" }).getByRole("button", { name: "Run", exact: true }).click();
  await page.getByLabel("Distance (km)").fill("5");
  await page.getByLabel("Minutes").fill("28");
  await page.getByLabel("Seconds").fill("30");
  await expect(page.getByText("5:42 per km")).toBeVisible();
  await page.getByRole("button", { name: "Treadmill" }).click();
  await page.getByRole("button", { name: "Comfortable" }).click();
  await expect(page.getByRole("button", { name: "Comfortable" })).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("button", { name: "Save treadmill run" }).click();
  await page.getByRole("tab", { name: "History" }).filter({ visible: true }).click();
  await expect(page.locator(".history-card").first()).toContainText(/run/i);
});

test("v184: Add exercise starts with what you do next, says what you did last time, and never repeats what is here", async ({ page }) => {
  const day = (back: number) => { const d = new Date(Date.now() - back * 86400000); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
  await page.goto("/");
  await page.getByRole("button", { name: "Skip for now", exact: true }).click();
  for (const back of [7, 3]) {
    await page.getByRole("tab", { name: "Coach" }).filter({ visible: true }).click();
    await page.getByRole("button", { name: /Paste/ }).first().click();
    const dialog = page.getByRole("dialog");
    await dialog.getByRole("textbox").first().fill(`[FITLOG:3]\nWORKOUT|Push|${day(0)}\nEXERCISE|Barbell Bench Press\nSET|5|185 lb total|\nEXERCISE|Cable Fly\nSET|${back + 5}|40 lb total|\n[/FITLOG]`);
    await dialog.getByRole("button", { name: "Start workout" }).click();
    for (let i = 0; i < 2; i += 1) await page.locator(".compact-set-row button[aria-label*='complete' i]").nth(0).click();
    await page.getByRole("button", { name: "Finish workout" }).last().click();
    await page.getByRole("alertdialog").getByRole("button", { name: /Finish workout|Save unusual entry/ }).click();
    await expect(page.getByRole("region", { name: "Session complete summary" })).toBeVisible();
    await page.getByRole("button", { name: "Dismiss session summary" }).click();
  }
  await page.getByRole("tab", { name: "Today" }).filter({ visible: true }).click();
  await page.getByRole("button", { name: "Log something else" }).click();
  await page.getByRole("button", { name: /^(?:Blank workout|Start my first workout)$/ }).click();
  await closeFirstQuestion(page);
  await page.getByRole("button", { name: "Add exercise", exact: true }).click();
  const picker = page.getByRole("dialog", { name: "Add exercise" });
  await picker.getByRole("button", { name: /Barbell Bench Press/ }).click();
  await page.getByRole("button", { name: "Add exercise", exact: true }).click();
  const next = picker.getByRole("region", { name: "You usually do these next" });
  await expect(next).toContainText("Cable Fly");
  await expect(next).toContainText("Last: 40 lb × 8");
  await expect(picker.getByRole("button", { name: /Barbell Bench Press/ })).toHaveCount(0);
  const check = (await next.getByRole("checkbox").first().boundingBox())!;
  expect(Math.min(check.width, check.height)).toBeGreaterThanOrEqual(44);
});

test("v184: the activities that come first are chosen from the same pictures", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Skip for now", exact: true }).click();
  await page.getByRole("button", { name: "Log something else" }).click();
  await page.getByRole("button", { name: "HYROX race or practice" }).click();
  await expect(page.getByRole("dialog").getByText(/HYROX/).first()).toBeVisible();
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "Log something else" }).click();
  await page.getByRole("button", { name: "Choose which come first" }).click();
  await page.getByRole("button", { name: "Pin Soccer" }).click();
  await expect(page.getByRole("button", { name: "Unpin Soccer" })).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("button", { name: "Done", exact: true }).click();
  await expect(page.locator(".activity-tiles:not(.own-tiles)").first().getByRole("button", { name: "Soccer" })).toBeVisible();
});
