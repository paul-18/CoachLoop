import { expect, test, type Page } from "@playwright/test";
import { makeSeedState, makeSeedWorkout, seedTrainingState } from "./helpers/seed-training-state";

const SHOTS = process.env.SHOTS;
const shot = async (page: Page, name: string) => { if (SHOTS) await page.screenshot({ path: `${SHOTS}/v215-${name}.png` }); };
/** What iPhone Safari (false) and the installed app (true) answer. */
const iphone = (page: Page, installed: boolean) => page.addInitScript((standalone) => {
  Object.defineProperty(navigator, "standalone", { configurable: true, value: standalone });
  Object.defineProperty(navigator, "maxTouchPoints", { configurable: true, value: 5 });
}, installed);
const card = (page: Page) => page.getByRole("region", { name: "Add to Home Screen" });
const noOverflow = async (page: Page) => {
  const own = page.viewportSize()!;
  for (const size of [{ width: 390, height: 844 }, { width: 874, height: 402 }, { width: 1280, height: 800 }, own]) {
    await page.setViewportSize(size);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), `${size.width}px`).toBeLessThanOrEqual(0);
  }
};
const withLog = async (page: Page) => {
  await page.goto("/");
  await seedTrainingState(page, makeSeedState([makeSeedWorkout("Push day", 1)]));
  await page.reload();
  await expect(page.locator(".today-start")).toBeVisible();
};

test("v215: a new person in Safari sees the card, can open the steps, and can close it for good", async ({ page }) => {
  await iphone(page, false);
  await page.goto("/");
  await expect(card(page)).toBeInViewport();
  await expect(page.getByRole("button", { name: /^Lifting/ })).toBeInViewport();
  await shot(page, "card-new");
  await card(page).getByRole("button", { name: /Use it like an app/ }).click();
  await expect(card(page)).toContainText("Add to Home Screen, then Add.");
  await expect(card(page).getByRole("button", { name: "Save a backup first" })).toHaveCount(0);
  await noOverflow(page);
  await shot(page, "steps-new");
  const close = card(page).getByRole("button", { name: "Close and keep using the browser" }), size = (await close.boundingBox())!;
  expect(Math.min(size.width, size.height)).toBeGreaterThanOrEqual(44);
  await close.click();
  await expect(card(page)).toHaveCount(0);
  await page.reload();
  await expect(page.getByRole("button", { name: /^Lifting/ })).toBeVisible();
  await expect(card(page)).toHaveCount(0);
});

test("v215: someone with a log is sent to the backup first", async ({ page }) => {
  await iphone(page, false);
  await withLog(page);
  await shot(page, "card-log");
  await card(page).getByRole("button", { name: /Use it like an app/ }).click();
  await expect(card(page)).toContainText("The new app starts empty.");
  await noOverflow(page);
  await shot(page, "steps-log");
  await card(page).getByRole("button", { name: "Save a backup first" }).click();
  await expect(page.getByRole("heading", { name: "Backup and restore" })).toBeVisible();
  await expect(card(page)).toHaveCount(0);
});

test("v215: no card in the installed app", async ({ page }) => {
  await iphone(page, true);
  await withLog(page);
  await expect(card(page)).toHaveCount(0);
});

test("v215: no card in the sample log or during a workout", async ({ page }) => {
  await iphone(page, false);
  await page.goto("/");
  await page.getByRole("button", { name: "See an example log" }).click();
  await expect(page.locator(".demo-bar")).toBeVisible();
  await expect(card(page)).toHaveCount(0);
  await page.goto("/");
  await page.getByRole("button", { name: /^Lifting/ }).click();
  await page.locator(".start-main").click();
  await expect(page.locator(".workout-header")).toBeVisible();
  await expect(card(page)).toHaveCount(0);
});

test("v215: About says what the last three updates did and links to GitHub", async ({ page }) => {
  await iphone(page, false);
  await withLog(page);
  await page.locator(".mobile-nav").getByRole("tab", { name: "Settings", exact: true }).click();
  await page.getByRole("button", { name: /^About and updates/ }).click();
  const news = page.getByRole("region", { name: "What’s new" });
  await expect(news.getByRole("listitem")).toHaveCount(3);
  const link = news.getByRole("link", { name: "All updates on GitHub" });
  await expect(link).toHaveAttribute("href", "https://github.com/paul-18/CoachLoop/releases");
  expect((await link.boundingBox())!.height).toBeGreaterThanOrEqual(44);
  await noOverflow(page);
  await shot(page, "about");
  await page.getByText("Install on iPhone").click();
  await expect(page.getByText("The new app starts empty.")).toBeVisible();
});
