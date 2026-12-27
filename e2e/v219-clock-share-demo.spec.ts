import { expect, test, type Page } from "@playwright/test";
import { makeSeedState, makeSeedWorkout, seedTrainingState } from "./helpers/seed-training-state";

const SHOTS = process.env.SHOTS;
const shot = async (page: Page, name: string) => { if (SHOTS) await page.screenshot({ path: `${SHOTS}/v219-${name}.png` }); };
const tab = (page: Page, name: string) => page.locator(".mobile-nav").getByRole("tab", { name, exact: true }).click();
const noOverflow = async (page: Page) => expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
async function seeded(page: Page) {
  await page.goto("/");
  await expect(async () => {
    await seedTrainingState(page, makeSeedState([makeSeedWorkout("Push day", 1)]));
    await page.reload();
    await expect(page.getByRole("button", { name: /^Log something/ })).toBeVisible({ timeout: 3000 });
  }).toPass();
}
async function clock(page: Page, workout: string) {
  await page.getByRole("button", { name: /^Log something/ }).click();
  await page.getByRole("dialog").getByRole("button", { name: "CrossFit", exact: true }).click();
  const moves = page.getByLabel(/^Moves/);
  await moves.fill(workout);
  await moves.blur();
  await page.getByRole("button", { name: "Start clock" }).click();
  await expect(page.getByRole("timer")).toBeVisible();
}
/** How far the middle of the clock is from the middle of the screen, and whether it can be seen. */
const middle = async (page: Page) => { const box = (await page.locator(".interval-run-now").boundingBox())!; return { x: box.x + box.width / 2, top: box.y, bottom: box.y + box.height }; };

test("v219: the CrossFit clock is in the middle, upright and sideways", async ({ page }) => {
  await seeded(page);
  await clock(page, "12 min AMRAP\n5 pull-ups\n10 push-ups\n15 air squats");
  await expect(page.getByRole("button", { name: "1 round", exact: true })).toBeEnabled({ timeout: 13_000 });
  const upright = await middle(page);
  expect(Math.abs(upright.x - 201)).toBeLessThan(2);
  const moves = (await page.locator(".wod-moves").boundingBox())!, foot = (await page.locator(".wod-foot").boundingBox())!, head = (await page.locator(".interval-run-head").boundingBox())!;
  expect(Math.abs((upright.top - head.y - head.height) - (foot.y - moves.y - moves.height)), "even space above and below").toBeLessThan(16);
  await noOverflow(page);
  await shot(page, "clock");
  await page.setViewportSize({ width: 874, height: 402 });
  const sideways = await middle(page), list = (await page.locator(".wod-moves").boundingBox())!;
  expect(list.x).toBeGreaterThan(437 - 2);
  expect(sideways.x).toBeLessThan(437);
  expect(sideways.top).toBeGreaterThan(0);
  await noOverflow(page);
  const frame = (await page.locator(".wod-clock").boundingBox())!;
  expect(list.y + list.height, "three moves fit").toBeLessThanOrEqual(frame.y + frame.height + 1);
  await shot(page, "clock-sideways");
  await page.setViewportSize({ width: 390, height: 844 });
  expect(Math.abs((await middle(page)).x - 195)).toBeLessThan(2);
  await noOverflow(page);
});

test("v219: a long list starts at its top, and the clock stays in view beside it", async ({ page }) => {
  await seeded(page);
  await clock(page, ["For time", ...Array.from({ length: 16 }, (_, index) => `${index + 5} burpees over the bar`)].join("\n"));
  const box = await middle(page), head = (await page.locator(".interval-run-head").boundingBox())!;
  expect(box.top).toBeGreaterThanOrEqual(head.y + head.height);
  await page.setViewportSize({ width: 874, height: 402 });
  const body = page.locator(".wod-clock");
  for (const to of [0, 10_000]) {
    await body.evaluate((item, top) => { item.scrollTop = top; }, to);
    const now = await middle(page), frame = (await body.boundingBox())!;
    expect(now.top).toBeGreaterThanOrEqual(frame.y - 1);
    expect(now.bottom).toBeLessThanOrEqual(frame.y + frame.height + 1);
    expect(Math.abs((now.top + now.bottom) / 2 - frame.y - frame.height / 2)).toBeLessThan(20);
  }
  await body.evaluate((item) => { item.scrollTop = 0; });
  expect((await page.locator(".wod-moves li").first().boundingBox())!.y).toBeGreaterThanOrEqual((await body.boundingBox())!.y);
  await shot(page, "clock-long");
});

test("v219: the share card keeps its switches under More options", async ({ page }) => {
  await seeded(page);
  await tab(page, "History");
  await page.getByRole("button", { name: /^Share/ }).first().click();
  const dialog = page.getByRole("dialog"), more = dialog.locator("summary");
  await expect(more).toContainText("All shown");
  const volume = dialog.locator(".share-more").getByLabel("Total volume");
  await expect(volume).toBeAttached();
  await expect(volume).toBeHidden();
  expect((await more.boundingBox())!.height).toBeGreaterThanOrEqual(44);
  await shot(page, "share");
  await more.click();
  await volume.click();
  await expect(more).toContainText("1 hidden");
  await page.waitForTimeout(400);
  await shot(page, "share-open");
  await noOverflow(page);
});

test("v219: the demo is filled in on every page", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "See an example log", exact: true }).click();
  await expect(page.locator(".demo-bar")).toBeVisible();
  await shot(page, "demo-today");
  await tab(page, "History");
  await expect(page.getByText("Tempo interval run").first()).toBeVisible();
  await shot(page, "demo-history");
  await tab(page, "Progress");
  await noOverflow(page);
  await shot(page, "demo-progress");
  for (const name of ["Lifts", "Cardio", "Body"]) {
    await page.getByRole("tab", { name, exact: true }).click();
    await page.waitForTimeout(300);
    await noOverflow(page);
    await shot(page, `demo-${name.toLowerCase()}`);
  }
  await tab(page, "Settings");
  await page.getByRole("button", { name: /^Goals/ }).click();
  await expect(page.getByText("10 pull-ups in a row")).toBeVisible();
  await page.waitForTimeout(300);
  await shot(page, "demo-goals");
});
