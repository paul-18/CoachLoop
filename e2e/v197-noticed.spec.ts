import { expect, test, type Page } from "@playwright/test";
import { makeSeedState, makeSeedWorkout, seedTrainingState } from "./helpers/seed-training-state";
import { startBlank } from "./helpers/start-from-today";

const noOverflow = async (page: Page) => expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
const tab = (page: Page, name: string) => page.locator(".mobile-nav").getByRole("tab", { name, exact: true }).click();
const sections = ["weekly", "coverage", "balance", "bodyweight", "trends", "benchmarks", "activities", "monthly"];
async function seed(page: Page) {
  await page.goto("/");
  const base = makeSeedState([makeSeedWorkout("Push Day", 3, "Barbell Bench Press")]);
  await seedTrainingState(page, { ...base, settings: { ...base.settings, progressSections: sections }, benchmarks: [{ id: "bm", name: "Two-mile run", protocol: "Track", result: "13:42", testedOn: "2026-12-04", retestDays: 28, updatedAt: "2026-12-04T12:00:00.000Z" }] } as unknown as typeof base);
  await page.reload();
}

test("v197: every example goal is in view inside its box", async ({ page }) => {
  await seed(page);
  await tab(page, "Settings");
  await page.getByRole("button", { name: /^Goals and dates/ }).click();
  await page.getByText("Need ideas? Example goals").click();
  const ideas = page.locator(".goal-ideas button");
  await expect(ideas).toHaveCount(5);
  await ideas.last().scrollIntoViewIfNeeded();
  const [button, box] = [(await ideas.last().boundingBox())!, (await page.locator("details", { has: page.locator(".goal-ideas") }).boundingBox())!];
  expect(box.y + box.height - (button.y + button.height)).toBeGreaterThanOrEqual(10);
  await noOverflow(page);
});

test("v197: the month's X stays in reach with all numbers open, and Tests opens the tests", async ({ page }) => {
  await seed(page);
  await tab(page, "Progress");
  await page.getByRole("button", { name: /summary/ }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByText("All numbers, and text to copy").click();
  await expect(dialog.getByRole("button", { name: "Copy", exact: true })).toBeAttached();
  await dialog.locator(".month-summary-body").evaluate((node) => { node.scrollTop = node.scrollHeight; });
  await expect(dialog.getByRole("button", { name: "Close" })).toBeInViewport({ ratio: 1 });
  await noOverflow(page);
  await dialog.getByRole("button", { name: "Close" }).click();
  await expect(dialog).toHaveCount(0);
  await page.getByRole("button", { name: /^Tests/ }).click();
  await expect(page.getByRole("heading", { name: "Tests", exact: true })).toBeInViewport();
});

test("v197: a best lift opens its own chart", async ({ page }) => {
  await seed(page);
  await tab(page, "Progress");
  await page.getByRole("tab", { name: "Lifts", exact: true }).click();
  const row = page.locator(".best-lift", { hasText: "Barbell Bench Press" });
  await expect(row).toContainText("Your best ever");
  await expect(page.getByRole("group", { name: "Best lifts range" }).getByRole("button", { name: "6 weeks", exact: true })).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator(".trend-when")).toHaveText("best in the last 6 weeks");
  await noOverflow(page);
  await row.click();
  await expect(page.locator(".trend-series-name").first()).toHaveText("Barbell Bench Press");
  await expect(page.locator(".trend-series-name").first()).toBeInViewport();
});

test("v197: a new exercise copies last time's sets, and Undo gives the empty ones back", async ({ page }) => {
  await seed(page);
  await startBlank(page);
  const first = page.getByRole("dialog", { name: "What are you doing first?" });
  await first.getByRole("textbox").first().fill("Hammer Curl");
  await first.getByRole("button", { name: /Hammer Curl/ }).first().click();
  await page.getByRole("button", { name: "Add exercise", exact: true }).click();
  await page.getByRole("dialog").getByRole("button", { name: /^Barbell Bench Press/ }).first().click();
  const copy = page.getByRole("group", { name: "Start Barbell Bench Press from" });
  await copy.getByRole("button", { name: /^Last time/ }).click();
  await expect(copy).toHaveCount(0);
  const weight = page.locator("[id^=weight-]").nth(3);
  await expect(weight).toHaveValue("");
  await expect(weight).toHaveAttribute("placeholder", /\d/);
  await noOverflow(page);
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(copy).toBeVisible();
});

test("v205: Share opens on the square card for lifting", async ({ page }) => {
  await seed(page);
  await tab(page, "History");
  await page.getByRole("button", { name: "Share card for Push Day" }).click();
  const dialog = page.getByRole("dialog", { name: "Share card" });
  await expect(dialog.getByRole("button", { name: "Square", exact: true })).toHaveAttribute("aria-pressed", "true");
  await expect.poll(() => dialog.locator("canvas").evaluate((node) => [(node as HTMLCanvasElement).width, (node as HTMLCanvasElement).height])).toEqual([1080, 1080]);
  await expect(dialog.getByRole("button", { name: /^Share/ })).toBeEnabled();
  await noOverflow(page);
});
