import { expect, test, type Page } from "@playwright/test";
import { addDays, weekOf } from "../app/domain/training-streak";
import { defaultState, localDate, makeCardio, makeWorkout, type StreakBreak, type TrainingState } from "../app/domain/training-types";
import { seedTrainingState } from "./helpers/seed-training-state";

const today = localDate(), monday = weekOf(today), week = (back: number) => addDays(monday, -7 * back);
/** Days trained in each of the last weeks, newest last; this week has none yet. */
async function open(page: Page, weeks: number[], streakBreaks: StreakBreak[] = [], goal = 3) {
  const base = defaultState();
  const workouts = weeks.flatMap((days, index) => Array.from({ length: days }, (_, day) => ({ ...makeWorkout("lb", 90, "Run"), id: `w${index}-${day}`, date: addDays(week(weeks.length - index), day), status: "completed" as const, completedAt: `${addDays(week(weeks.length - index), day)}T12:00:00.000Z`, exercises: [], cardio: [{ ...makeCardio("run"), completed: true, actualDurationMin: 20 }] })));
  const state: TrainingState = { ...base, workouts, streakBreaks, settings: { ...base.settings, welcomeChoice: "blank", coachingPromptDismissed: true, streakGoals: [{ from: week(60), days: goal }] } };
  await page.goto("/");
  await seedTrainingState(page, state);
  await page.reload();
  await expect(page.locator(".today-streak-link")).toBeVisible();
}
const pill = (page: Page) => page.locator(".today-streak-link");
const dayName = (date: string) => new Intl.DateTimeFormat("en-US", { weekday: "short", month: "short", day: "numeric" }).format(new Date(`${date}T12:00:00`));
const showMonth = async (page: Page, date: string, from = today) => {
  const months = (Number(date.slice(0, 4)) - Number(from.slice(0, 4))) * 12 + Number(date.slice(5, 7)) - Number(from.slice(5, 7));
  for (let step = 0; step < Math.abs(months); step += 1) await page.getByRole("button", { name: months > 0 ? "Later month" : "Earlier month" }).click();
};
const fits = async (page: Page) => {
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
  expect(await page.getByRole("dialog").evaluate((node) => node.scrollWidth - node.clientWidth)).toBeLessThanOrEqual(0);
  const box = (await page.getByRole("dialog").boundingBox())!;
  expect(box.y).toBeGreaterThanOrEqual(0);
  expect(box.y + box.height).toBeLessThanOrEqual(page.viewportSize()!.height + 1);
};

test("v249: a freeze saved last week; sick then gives it back, and it is kept after a reload", async ({ page }) => {
  await open(page, [3, 3, 3, 3, 1]);
  const card = page.getByRole("region", { name: "Your streak" });
  await expect(card).toContainText("A freeze saved last week");
  await expect(card).toContainText("Still 4 weeks in a row.");
  await expect(pill(page)).toContainText("4w");
  await card.getByRole("button", { name: "I was sick or away" }).click();
  const dialog = page.getByRole("dialog", { name: "Add a pause" });
  await expect(dialog.getByRole("button", { name: "Sick" })).toHaveAttribute("aria-pressed", "true");
  await expect(dialog.locator(".streak-note")).toContainText("7 days. That week can’t break your streak. You get a freeze back.");
  await dialog.getByRole("button", { name: "Save pause" }).click();
  await expect(card).toHaveCount(0);
  await pill(page).click();
  await expect(page.locator(".streak-tiles")).toContainText("1freeze ready");
  await page.keyboard.press("Escape");
  await page.waitForTimeout(500);
  await page.reload();
  await expect(pill(page)).toContainText("4w");
  await expect(card).toHaveCount(0);
});

test("v249: OK closes the message for good", async ({ page }) => {
  await open(page, [3, 3, 3, 3]);
  const card = page.getByRole("region", { name: "Your streak" });
  await expect(card).toContainText("Good job! 4 full weeks");
  await card.getByRole("button", { name: "OK" }).click();
  await expect(card).toHaveCount(0);
  await page.waitForTimeout(500);
  await page.reload();
  await expect(pill(page)).toBeVisible();
  await expect(card).toHaveCount(0);
});

test("v249: add a pause by tapping two days, see it on Today, come back early, undo", async ({ page }) => {
  await open(page, [4, 4], [], 4);
  await pill(page).click();
  await page.getByRole("button", { name: "Add a pause" }).click();
  const dialog = page.getByRole("dialog", { name: "Add a pause" }), last = addDays(today, 20);
  await expect(dialog.getByRole("button", { name: "Save pause" })).toBeDisabled();
  // The later day first works too.
  await showMonth(page, last);
  await dialog.getByRole("button", { name: dayName(last), exact: true }).click();
  await showMonth(page, today, last);
  await dialog.getByRole("button", { name: dayName(today), exact: true }).click();
  await expect(dialog.locator(".streak-note")).toContainText("21 days.");
  await dialog.getByRole("button", { name: "Save pause" }).click();
  await expect(page.getByRole("list", { name: "Pauses and freezes this month" })).toContainText("Away");
  await page.keyboard.press("Escape");
  const line = page.locator(".streak-line");
  await expect(line).toContainText("Away until");
  await line.getByRole("button", { name: "I’m back" }).click();
  await expect(line).toHaveCount(0);
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(line).toContainText("Away until");
});

test("v249: away part of the week makes the goal smaller, in words", async ({ page }) => {
  await open(page, [4, 4], [{ id: "p", kind: "away", start: monday, end: addDays(monday, 3), updatedAt: new Date().toISOString() }], 4);
  await expect(pill(page)).toContainText("0 of 2 days");
  await expect(page.locator(".streak-line")).toContainText("Goal: 2 instead of 4.");
  await pill(page).click();
  await expect(page.getByRole("button", { name: /^Goal: 4 days a week/ })).toBeVisible();
});

test("v249: freeze a week, remove it, undo", async ({ page }) => {
  await open(page, [3, 3, 3, 3]);
  await pill(page).click();
  await page.getByRole("button", { name: "Freeze a week" }).click();
  const dialog = page.getByRole("dialog", { name: "Freeze a week" });
  const weeks = dialog.locator("button.streak-week:not([disabled])");
  await weeks.first().click();
  await expect(weeks.first()).toHaveAttribute("aria-pressed", "true");
  await dialog.getByRole("button", { name: /^Freeze .*\d$/ }).last().click();
  await expect(page.locator(".streak-tiles")).toContainText("0freezes ready");
  await expect(page.getByRole("button", { name: "Freeze a week" })).toBeDisabled();
  await page.keyboard.press("Escape");
  await expect(pill(page)).toContainText("frozen");
  await pill(page).click();
  await page.getByRole("button", { name: /^Remove Freeze/ }).click();
  await expect(page.locator(".streak-tiles")).toContainText("1freeze ready");
});

test("v249: the question mark explains it, and every page fits every screen with no keyboard", async ({ page }) => {
  await open(page, [3, 3, 3, 3], [{ id: "p", kind: "sick", start: today, end: today, updatedAt: new Date().toISOString() }]);
  for (const [width, height] of [[390, 844], [402, 874], [874, 402], [1280, 800]] as const) {
    await page.setViewportSize({ width, height });
    await pill(page).click();
    await fits(page);
    await page.getByRole("button", { name: "How your streak works" }).click();
    await expect(page.getByRole("dialog", { name: "How your streak works" })).toContainText("one freeze saves that whole week");
    await fits(page);
    await page.getByRole("button", { name: "Back to your streak" }).click();
    for (const name of ["Add a pause", "Freeze a week"]) {
      await page.getByRole("button", { name }).click();
      await fits(page);
      const small = await page.getByRole("dialog").locator("button:visible").evaluateAll((items) => items.filter((item) => !item.closest("[data-slot=dialog-close]") && !item.matches("[data-slot=dialog-close]")).map((item) => { const box = item.getBoundingClientRect(); return [item.getAttribute("aria-label") ?? item.textContent, Math.round(box.width * 10) / 10, box.height] as const; }).filter(([, w, h]) => w < 44 || h < 44));
      expect(small).toEqual([]);
      await page.getByRole("button", { name: "Back to your streak" }).click();
    }
    expect(await page.evaluate(() => document.activeElement?.tagName)).not.toBe("INPUT");
    await page.keyboard.press("Escape");
  }
});
