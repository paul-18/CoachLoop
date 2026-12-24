import { expect, test, type Page } from "@playwright/test";

import { makeSeedState, makeSeedWorkout, seedTrainingState } from "./helpers/seed-training-state";

const today = () => {
  const date = new Date();
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
};
const open = async (page: Page, workouts: unknown[] = []) => {
  await page.setViewportSize({ width: 402, height: 874 });
  await page.goto("/");
  await seedTrainingState(page, { ...makeSeedState([]), workouts });
  await page.reload();
};
const importPlan = async (page: Page, sets: string) => {
  await page.getByRole("tab", { name: "Coach" }).first().click();
  await page.getByRole("button", { name: /Paste/ }).first().click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("textbox").first().fill(`[FITLOG:3]\nWORKOUT|Push|${today()}\nEXERCISE|Barbell Bench Press\n${sets}\nREST|90\n[/FITLOG]`);
  await dialog.getByRole("button", { name: "Start workout" }).click();
};

test("v174: a short page is as tall as the screen when iOS reports it too short on launch, and the bar stays inside", async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "standalone", { value: true });
    Object.defineProperty(window.screen, "height", { value: 874 });
  });
  await open(page);
  const pageHeight = () => page.evaluate(() => Math.round(document.body.getBoundingClientRect().height));
  await page.setViewportSize({ width: 402, height: 812 });
  // The extra height is what makes iOS correct itself; a real iPhone then reports 874.
  await expect.poll(() => page.evaluate(() => getComputedStyle(document.body).minHeight)).toBe("874px");
  expect(await pageHeight()).toBeGreaterThanOrEqual(874);
  const bar = (await page.locator(".mobile-nav").boundingBox())!;
  // iOS draws nothing below the height it reports, so the bar must not be pushed there.
  expect(bar.y + bar.height).toBeLessThanOrEqual(812);
  await page.setViewportSize({ width: 402, height: 874 });
  await expect.poll(() => page.evaluate(() => getComputedStyle(document.body).minHeight)).toBe("874px");
});

test("v174: rows with their own icon hide the browser triangle", async ({ page }) => {
  await open(page);
  await page.getByRole("tab", { name: "Settings" }).first().click();
  await page.getByRole("button", { name: /^Exercises and tests/ }).click();
  await expect(page.locator(".settings-page > details > summary")).toHaveCount(2);
  await expect(page.locator(".test-add > summary")).toHaveCount(1);
  const styles = await page.locator("summary").evaluateAll((rows) => rows.filter((row) => row.querySelector(":scope > svg")).map((row) => getComputedStyle(row).listStyleType));
  expect(styles.length).toBeGreaterThanOrEqual(3);
  expect(new Set(styles)).toEqual(new Set(["none"]));
});

test("v174: the rest timer stops when a drop set comes next", async ({ page }) => {
  await open(page);
  await importPlan(page, "SET|8|100 lb total||\nSET|8|100 lb total||\nSET|10|70 lb total||DROP");
  const done = page.locator(".compact-set-row .set-complete, .compact-set-row button[aria-label*='complete' i]");
  await done.nth(0).click();
  await expect(page.locator(".rest-timer")).toBeVisible();
  await done.nth(1).click();
  await expect(page.locator(".compact-set-row.is-complete")).toHaveCount(2);
  await expect(page.locator(".rest-timer")).toHaveCount(0);
});

test("v174: Save and Share fit on the share card without scrolling", async ({ page }) => {
  await open(page, [{ ...makeSeedWorkout("Push", 1), date: today() }]);
  await page.getByRole("tab", { name: "History" }).first().click();
  await page.locator(".history-card, article").filter({ hasText: "Push" }).first().getByRole("button").first().click();
  await page.getByRole("button", { name: "Share card" }).first().click();
  const dialog = page.getByRole("dialog");
  const share = dialog.getByRole("button", { name: "Share", exact: true });
  await expect(share).toBeVisible();
  const [box, frame] = [(await share.boundingBox())!, (await dialog.boundingBox())!];
  expect(box.y + box.height).toBeLessThanOrEqual(frame.y + frame.height);
});

test("v174: the import window has no empty strip before a plan is pasted", async ({ page }) => {
  await open(page);
  await page.getByRole("tab", { name: "Coach" }).first().click();
  await page.getByRole("button", { name: /Paste/ }).first().click();
  await expect(page.getByRole("dialog").locator('[data-slot="dialog-footer"]')).toHaveCount(0);
});

test("v174: mobility moves show the full name and dose, and can still be edited", async ({ page }) => {
  await open(page);
  await page.getByRole("tab", { name: "Coach" }).first().click();
  await page.getByRole("button", { name: /Paste/ }).first().click();
  const dialog = page.getByRole("dialog");
  const long = "Half-kneeling hip flexor stretch with overhead reach";
  await dialog.getByRole("textbox").first().fill(`[FITLOG:3]\nWORKOUT|Recovery|${today()}\nMOBILITY|Lower Flush\nTYPE|mobility\nMODE|summary\nDURATION|6\nMOVE|${long}|2 x 30 sec/side\nMOVE|Doorway chest stretch|1 x 30 sec/side\n[/FITLOG]`);
  await expect(dialog.locator(".mobility-list li")).toHaveCount(2);
  await dialog.getByRole("button", { name: "Start workout" }).click();
  const list = page.locator(".mobility-list");
  // The closed card already says what to do.
  await expect(list.getByText(long, { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Log Lower Flush" }).click();
  // The arrow and options buttons stay beside the activity name.
  const [name, actions] = [(await page.getByLabel("Activity name").first().boundingBox())!, (await page.locator(".activity-card .exercise-header-actions").first().boundingBox())!];
  expect(actions.y).toBeLessThan(name.y + name.height);
  for (const width of [402, 390, 320]) {
    await page.setViewportSize({ width, height: 844 });
    await expect(list.getByText("2 × 30 sec/side", { exact: true })).toBeVisible();
    expect(await list.locator("span, strong").evaluateAll((nodes) => nodes.every((node) => node.scrollWidth <= node.clientWidth + 1))).toBe(true);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
  }
  await page.getByRole("button", { name: "Edit moves" }).click();
  await page.getByLabel("Mobility drill 2").fill("Lat stretch");
  await expect(page.getByLabel("Move 2 prescription")).toHaveValue("1 x 30 sec/side");
  await page.getByRole("button", { name: "Add move" }).click();
  await page.getByLabel("Mobility drill 3").fill("Neck");
  await page.getByRole("button", { name: "Done editing" }).click();
  await expect(list.locator("li")).toHaveCount(3);
  await expect(list.getByText("Lat stretch", { exact: true })).toBeVisible();
});
