import { expect, test, type Page } from "@playwright/test";

import { makeSeedState, makeSeedWorkout, seedTrainingState } from "./helpers/seed-training-state";

const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
const cue = "Keep your ribs down and stop two reps early. ".repeat(6);
const seedActive = async (page: Page) => {
  const base = makeSeedWorkout("Upper Strength With Weighted Pulls and a Long Bench Push", 1);
  await page.setViewportSize({ width: 402, height: 874 });
  await page.goto("/");
  await seedTrainingState(page, { ...makeSeedState([]), workouts: [{ ...base, date: today(), status: "active", completedAt: null, startedAt: new Date().toISOString(), coachNotes: cue,
    exercises: base.exercises.map((item) => ({ ...item, coachNotes: "Short cue.", sets: item.sets.map((set) => ({ ...set, completed: false, actualReps: "", actualWeight: null })) })) }] });
  await page.reload();
};
const noOverflow = async (page: Page) => expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);

test("v186: a running workout shows its whole name on Today and in the editor, at every size", async ({ page }) => {
  await seedActive(page);
  const card = page.locator(".active-workout-card");
  await expect(card).toContainText("Workout in progress");
  expect(await card.locator("h2").evaluate((e) => e.scrollWidth <= e.clientWidth + 1)).toBe(true);
  await card.click();
  await expect(page.locator(".workout-header")).toBeVisible();
  for (const size of [{ width: 320, height: 640 }, { width: 402, height: 874 }, { width: 874, height: 402 }, { width: 1280, height: 800 }]) {
    await page.setViewportSize(size);
    await noOverflow(page);
    // The header never covers the first thing below it.
    const header = (await page.locator(".workout-header").boundingBox())!, first = (await page.locator(".workout-main .coach-cue").first().boundingBox())!;
    expect(first.y).toBeGreaterThanOrEqual(header.y + header.height - 1);
  }
});

test("v186: coach cues show two lines, and More only when something is hidden", async ({ page }) => {
  await seedActive(page);
  await page.locator(".active-workout-card").click();
  const session = page.locator(".compact-coach-cue").filter({ hasText: "Session coach cue" });
  const more = session.getByRole("button", { name: "More" });
  await expect(more).toBeVisible();
  const closed = (await session.boundingBox())!.height;
  await more.click();
  expect((await session.boundingBox())!.height).toBeGreaterThan(closed + 20);
  await session.getByRole("button", { name: "Less" }).click();
  await expect(page.locator(".compact-coach-cue").filter({ hasText: "Short cue." }).getByRole("button")).toHaveCount(0);
});

test("v186: set boxes and round checks stay easy to tap, and tab labels are at least 12px", async ({ page }) => {
  await seedActive(page);
  expect(await page.locator(".mobile-nav [role=tab]").first().evaluate((e) => parseFloat(getComputedStyle(e).fontSize))).toBeGreaterThanOrEqual(12);
  await page.locator(".active-workout-card").click();
  const row = page.locator(".compact-set-row").first();
  for (const target of [row.locator("input").first(), row.locator(".set-check").first()]) {
    const box = (await target.boundingBox())!;
    expect(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(44);
  }
  await row.locator("input").nth(0).fill("100");
  await row.locator("input").nth(1).fill("5");
  await row.locator(".set-check").first().click();
  await expect(page.locator(".completed-block").first()).toBeVisible();
});

test("v186: Settings has no panel behind its groups", async ({ page }) => {
  await page.setViewportSize({ width: 402, height: 874 });
  await page.goto("/");
  await page.getByRole("button", { name: "Skip for now", exact: true }).click();
  await page.locator(".mobile-nav").getByRole("tab", { name: "Settings", exact: true }).click();
  const list = page.locator(".settings-list");
  await expect(list).toBeVisible();
  expect(await list.evaluate((node) => getComputedStyle(node).backgroundColor)).toBe("rgba(0, 0, 0, 0)");
});
