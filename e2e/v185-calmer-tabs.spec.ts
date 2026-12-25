import { expect, test, type Page } from "@playwright/test";

import { makeSeedState, makeSeedWorkout, seedTrainingState } from "./helpers/seed-training-state";
import { closeFirstQuestion } from "./helpers/close-first-question";

const day = (offset: number) => {
  const date = new Date();
  date.setDate(date.getDate() + offset);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
};
const done = (name: string, index: number, offset: number) => ({ ...makeSeedWorkout(name, index), date: day(offset) });
const planned = (name: string, index: number, offset: number) => {
  const workout = makeSeedWorkout(name, index);
  return {
    ...workout, date: day(offset), status: "planned", startedAt: null, completedAt: null,
    exercises: workout.exercises.map((item) => ({ ...item, sets: item.sets.map((set) => ({ ...set, completed: false, actualReps: "", actualWeight: null })) })),
  };
};
const seed = async (page: Page, workouts: unknown[]) => {
  await page.setViewportSize({ width: 402, height: 874 });
  await page.goto("/");
  await seedTrainingState(page, { ...makeSeedState([]), workouts });
  await page.reload();
};
const tab = (page: Page, name: string) => page.locator(".mobile-nav").getByRole("tab", { name, exact: true }).click();
const noOverflow = async (page: Page) => expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);

test("v185: Today shows the week, today's plan with pictures, and one button for everything else", async ({ page }) => {
  await seed(page, [done("Yesterday Push", 1, -1), planned("Upper Strength with a Long Name That Must Wrap", 2, 0), planned("Lower Day", 3, 2)]);
  await expect(page.locator(".week-row > span")).toHaveCount(7);
  await expect(page.locator(".week-row .is-today")).toHaveCount(1);
  const hero = page.locator(".today-hero-card");
  await expect(hero.locator(".plan-list-row")).toHaveCount(1);
  await expect(hero.locator(".plan-list img").first()).toBeVisible();
  await expect(page.locator('[data-primary-start="true"]')).toHaveCount(1);
  await expect(page.locator(".planned-row")).toHaveCount(1);
  for (const size of [{ width: 320, height: 640 }, { width: 402, height: 874 }, { width: 874, height: 402 }]) { await page.setViewportSize(size); await noOverflow(page); }
  await page.setViewportSize({ width: 402, height: 874 });

  // Skip lives behind the dots and can still be undone.
  await hero.getByRole("button", { name: /^More options for Upper Strength/ }).click();
  await page.getByRole("menuitem", { name: "Skip" }).click();
  await page.getByRole("dialog").getByRole("button", { name: /^(Mark skipped|Skip)/ }).last().click();
  await expect(hero).toHaveCount(0);
  await page.getByRole("button", { name: "Undo", exact: true }).click();
  await expect(hero).toHaveCount(1);

  // The rest is one tap away, and closing it leaves Today usable.
  await page.getByRole("button", { name: "Log something else" }).click();
  await expect(page.locator(".log-choices button")).toHaveCount(3);
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "Log something else" }).click();
  await page.locator(".log-choices").getByRole("button", { name: "Blank workout" }).click();
  await closeFirstQuestion(page);
  await expect(page.locator(".workout-header")).toBeVisible();
  await expect(page.getByRole("dialog")).toHaveCount(0);
});

test("v185: History groups by week, filters, searches and keeps Share above the arrow", async ({ page }) => {
  await seed(page, [done("Bench Day", 1, 0), done("Squat Day", 2, -8), done("Old Day", 3, -30), { ...planned("Missed Day", 4, -9), status: "skipped", skipReason: "Busy" }]);
  await tab(page, "History");
  await expect(page.locator(".history-weeks h2").first()).toHaveText("This week · 1 workout");
  await expect(page.locator(".history-card")).toHaveCount(4);
  const row = page.locator(".history-card").first();
  const share = (await row.locator(".history-share").boundingBox())!, arrow = (await row.locator("button:first-child > svg").boundingBox())!;
  expect(share.height).toBeGreaterThanOrEqual(44);
  expect(share.y + share.height).toBeLessThanOrEqual(arrow.y + 2);

  await page.getByRole("button", { name: "Skipped", exact: true }).click();
  await expect(page.locator(".history-card")).toHaveCount(1);
  await expect(page.locator(".history-card")).toContainText("Skipped · Busy");
  await page.getByRole("button", { name: "Cardio", exact: true }).click();
  await expect(page.locator(".history-card")).toHaveCount(0);
  await page.getByRole("button", { name: "Lifting", exact: true }).click();
  await expect(page.locator(".history-card")).toHaveCount(3);
  await page.getByRole("button", { name: "All", exact: true }).click();

  await page.getByRole("button", { name: "Search history" }).click();
  await expect(page.getByLabel("Search workouts or exercises")).toBeFocused();
  await page.getByLabel("Search workouts or exercises").fill("squat");
  await expect(page.locator(".history-card")).toHaveCount(1);
  await page.getByRole("button", { name: "Close search" }).click();
  await expect(page.locator(".history-card")).toHaveCount(4);

  // Edit and Repeat come first when a workout is opened.
  await row.locator("button").first().click();
  const edit = (await row.getByRole("button", { name: "Edit", exact: true }).boundingBox())!, exercise = (await row.getByText("Barbell Bench Press").first().boundingBox())!;
  expect(edit.y).toBeLessThan(exercise.y);
  await noOverflow(page);
});

test("v185: Coach is one question and one answer, and the copied text matches what was asked for", async ({ page, context }) => {
  void context;
  await seed(page, [done("Bench Day", 1, 0)]);
  await tab(page, "Coach");
  await expect(page.locator(".coach-step > h2")).toHaveText(["What do you want?", "Got an answer?"]);
  const text = async () => (await page.locator(".coach-change pre").textContent()) ?? "";
  await page.locator(".coach-change > summary").click();
  await page.getByText("Preview exact text", { exact: true }).click();
  const single = await text();
  await page.getByRole("button", { name: "A week of workouts", exact: true }).click();
  await page.getByRole("group", { name: "How many workouts" }).getByRole("button", { name: "4", exact: true }).click();
  await expect.poll(text).not.toBe(single);
  expect(await text()).toMatch(/4 (separate |distinct |planned )?(workouts|\[?FITLOG|blocks|training)/i);
  await page.getByLabel("Anything to add for your AI").fill("sore legs");
  await expect.poll(text).toContain("sore legs");
  await noOverflow(page);
  await page.getByRole("button", { name: "Paste workout" }).click();
  await expect(page.getByRole("dialog")).toBeVisible();
});
