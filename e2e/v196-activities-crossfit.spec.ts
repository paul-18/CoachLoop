import { expect, test, type Page } from "@playwright/test";
import { makeSeedState, makeSeedWorkout, seedTrainingState } from "./helpers/seed-training-state";
import { closeFirstQuestion } from "./helpers/close-first-question";

const noOverflow = async (page: Page) => expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
const tab = (page: Page, name: string) => page.locator(".mobile-nav").getByRole("tab", { name, exact: true }).click();
async function seed(page: Page) {
  await page.goto("/");
  await seedTrainingState(page, makeSeedState([makeSeedWorkout("Earlier session", 3)]));
  await page.reload();
}
const openList = (page: Page) => page.getByRole("button", { name: "Log something else" }).click();
async function start(page: Page, name: string) {
  await openList(page);
  await page.getByRole("dialog").getByRole("button", { name, exact: true }).click();
}

test("v196: your own activity gets a button that stays, can be changed and removed with Undo", async ({ page }) => {
  await seed(page);
  await openList(page);
  const sheet = page.getByRole("dialog");
  await sheet.getByRole("button", { name: "New", exact: true }).click();
  await sheet.getByLabel("Name").fill("Kayaking");
  await expect(sheet.locator(".own-picture img")).toHaveAttribute("src", /own-paddling/);
  await sheet.getByRole("button", { name: "Time and distance" }).click();
  await noOverflow(page);
  await sheet.getByRole("button", { name: "Save Kayaking" }).click();
  await expect(sheet.getByRole("button", { name: "Kayaking", exact: true })).toBeVisible();
  await page.waitForTimeout(400);
  await page.reload();
  await start(page, "Kayaking");
  await page.getByLabel("Distance (km)").fill("6");
  await page.getByLabel("Time (min)").fill("55");
  await page.getByRole("button", { name: "Save kayaking" }).click();
  await tab(page, "History");
  await expect(page.getByText("Kayaking session").first()).toBeVisible();
  await tab(page, "Today");
  await openList(page);
  await sheet.getByRole("button", { name: "Choose which come first" }).click();
  await sheet.getByRole("button", { name: "Change Kayaking" }).click();
  await sheet.getByRole("button", { name: "Remove" }).click();
  await expect(sheet.getByRole("button", { name: "Change Kayaking" })).toHaveCount(0);
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(sheet.getByRole("button", { name: "Change Kayaking" })).toBeVisible();
});

test("v196: Other asks what you did and keeps a button for next time", async ({ page }) => {
  await seed(page);
  await start(page, "Other");
  await page.getByLabel("Time (min)").fill("50");
  await page.getByRole("button", { name: "Save activity" }).click();
  await expect(page.getByRole("alert")).toContainText("name first");
  await page.getByLabel("What did you do?").fill("Tennis");
  await noOverflow(page);
  await page.getByRole("button", { name: "Save tennis" }).click();
  await expect(page.getByText("Tennis session").first()).toBeVisible();
  await tab(page, "Today");
  await openList(page);
  await expect(page.getByRole("dialog").getByRole("button", { name: "Tennis", exact: true })).toBeVisible();
});

test("v196: a pasted CrossFit workout is timed, counted and compared with last time", async ({ page }) => {
  await seed(page);
  await start(page, "CrossFit");
  const moves = page.getByLabel(/^Moves/);
  await moves.fill("Cindy\n12 min AMRAP\n5 pull-ups\n10 push-ups");
  await moves.blur();
  await expect(page.getByLabel("Minutes", { exact: true })).toHaveText("12 min");
  await expect(moves).toHaveValue("5 pull-ups\n10 push-ups");
  await noOverflow(page);
  await page.getByRole("button", { name: "Start clock" }).click();
  const round = page.getByRole("button", { name: "1 round", exact: true });
  await expect(round).toBeDisabled();
  await expect(round).toBeEnabled({ timeout: 13_000 });
  await round.click();
  await round.click();
  await page.getByRole("button", { name: "Take one round off" }).click();
  await round.click();
  await noOverflow(page);
  await page.getByRole("button", { name: "Finish now" }).click();
  await expect(page.getByLabel("Rounds done")).toHaveText("2");
  await page.getByLabel("Extra reps").fill("7");
  await page.getByLabel("Extra reps").blur();
  await page.getByRole("button", { name: "Save CrossFit" }).click();
  await expect(page.getByText("Cindy").first()).toBeVisible();
  await tab(page, "Today");
  await start(page, "CrossFit");
  await moves.fill("AMRAP 12: 5 pull-ups, 10 push-ups");
  await moves.blur();
  await expect(page.locator(".wod-last")).toContainText("2 rounds + 7 reps");
});

test("v196: Import workout reads a CrossFit workout, and adding CrossFit to a lifting day keeps the editor", async ({ page }) => {
  await seed(page);
  await openList(page);
  await page.getByRole("dialog").getByRole("button", { name: "Import workout" }).click();
  await page.getByLabel("FITLOG workout text").fill("Fran\n21-15-9 reps for time of:\nThrusters (95 lb)\nPull-ups");
  await expect(page.getByText("21-15-9 for time")).toBeVisible();
  await noOverflow(page);
  await page.getByRole("button", { name: "Start workout" }).click();
  await page.getByRole("button", { name: "I already did this" }).click();
  await page.getByLabel("Minutes", { exact: true }).fill("6");
  await page.getByLabel("Seconds", { exact: true }).fill("42");
  await page.getByLabel("Seconds", { exact: true }).blur();
  await page.getByRole("button", { name: "Save CrossFit" }).click();
  await expect(page.getByText("6:42").first()).toBeVisible();
  await tab(page, "Today");
  await openList(page);
  await page.getByRole("dialog").getByRole("button", { name: "Blank workout" }).click();
  await closeFirstQuestion(page);
  await page.getByRole("button", { name: "Add activity" }).first().click();
  await page.getByRole("dialog").getByRole("button", { name: "CrossFit", exact: true }).click();
  await expect(page.getByRole("group", { name: "Kind of CrossFit workout" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Add exercise" }).first()).toBeVisible();
  await noOverflow(page);
});

test("v196: rounds for grappling fill the time, and a swim can be intervals", async ({ page }) => {
  await seed(page);
  await start(page, "Grappling");
  for (let count = 0; count < 5; count += 1) await page.getByRole("button", { name: "One round more" }).click();
  await page.getByLabel("Each round (min)").fill("5");
  await page.getByLabel("Each round (min)").blur();
  await expect(page.getByText("5 rounds of 5 min is 25 min", { exact: false })).toBeVisible();
  await page.getByRole("button", { name: "Save grappling" }).click();
  await expect(page.getByText("25 min").first()).toBeVisible();
  await tab(page, "Today");
  await start(page, "Swim");
  await page.getByRole("button", { name: "Intervals", exact: true }).click();
  await page.getByRole("button", { name: "Less hard" }).click();
  await expect(page.getByLabel("Hard", { exact: true })).toHaveText("75 m");
  await page.getByRole("button", { name: "Start", exact: true }).click();
  await expect(page.locator(".interval-run-number")).toBeVisible();
  await noOverflow(page);
});
