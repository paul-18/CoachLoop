import { expect, test, type Page } from "@playwright/test";

import { makeSeedState, makeSeedWorkout, seedTrainingState } from "./helpers/seed-training-state";

const day = (offset: number) => {
  const date = new Date();
  date.setDate(date.getDate() + offset);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
};
const logged = (offset: number, name = "Barbell Bench Press") => ({ ...makeSeedWorkout("Push", Math.abs(offset), name), date: day(offset) });
const planned = (offset: number, name: string, exercise: string) => {
  const base = makeSeedWorkout(name, 500 + offset, exercise);
  return { ...base, date: day(offset), status: "planned", completedAt: null, startedAt: null, exercises: base.exercises.map((item) => ({ ...item, sets: item.sets.map((set) => ({ ...set, completed: false, actualReps: "", actualWeight: null, plannedWeight: 25, loadType: "bodyweight", weightMode: "added" })) })) };
};
const open = async (page: Page, workouts: unknown[], settings: Record<string, unknown> = {}, width = 402) => {
  await page.setViewportSize({ width, height: 874 });
  await page.goto("/");
  const state = makeSeedState([]);
  await seedTrainingState(page, { ...state, workouts, settings: { ...state.settings, ...settings } });
  await page.reload();
};
const noOverflow = async (page: Page) => {
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
  const dialog = page.getByRole("dialog");
  if (await dialog.count()) expect(await dialog.first().evaluate((node) => node.scrollWidth - node.clientWidth)).toBeLessThanOrEqual(0);
};

test("v172: the streak pill sets a weekly goal that is kept after a reload", async ({ page }) => {
  await open(page, [logged(-1)]);
  const pill = page.locator(".today-streak-link");
  await expect(pill).toContainText("of 5 days");
  await pill.click();
  const dialog = page.getByRole("dialog", { name: "Your streak" });
  await dialog.getByRole("button", { name: /^Goal: 5 days a week/ }).click();
  await expect(dialog.getByRole("button", { name: "5 days a week", exact: true })).toHaveAttribute("aria-pressed", "true");
  await dialog.getByRole("button", { name: "7 days a week", exact: true }).click();
  await expect(dialog.getByText(/no rest day/)).toBeVisible();
  await dialog.getByRole("button", { name: "3 days a week", exact: true }).click();
  await expect(dialog.getByText(/of 3 days this week/)).toBeVisible();
  for (const width of [320, 402]) { await page.setViewportSize({ width, height: 874 }); await noOverflow(page); }
  expect((await dialog.getByRole("button", { name: "3 days a week", exact: true }).boundingBox())!.height).toBeGreaterThanOrEqual(44);
  await page.keyboard.press("Escape");
  await expect(pill).toContainText("of 3 days");
  await page.waitForTimeout(500);
  await page.reload();
  await expect(pill).toContainText("of 3 days");
});

test("v172: the next planned date follows the theme, and calendar marks never share a colour", async ({ page }) => {
  await open(page, [logged(-1), planned(1, "Upper", "Pull-Up"), planned(3, "Lower", "Pull-Up")], { colorTheme: "teal" });
  await expect(page.locator(".planned-date.is-next")).toHaveCSS("color", "rgb(67, 217, 195)");
  for (const theme of ["lime", "peach", "sky", "violet", "red", "teal", "amber", "rose"]) {
    const colours = await page.evaluate((id) => {
      document.documentElement.dataset.coachTheme = id;
      const style = getComputedStyle(document.documentElement);
      return ["--lime", "--mark-cardio", "--mark-planned", "--mark-skipped", "--mark-event"].map((name) => style.getPropertyValue(name).trim());
    }, theme);
    const rgb = colours.map((hex) => [1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16)));
    for (let a = 0; a < rgb.length; a += 1) for (let b = a + 1; b < rgb.length; b += 1) {
      expect(Math.hypot(...rgb[a].map((value, index) => value - rgb[b][index])), `${theme}: ${colours[a]} and ${colours[b]}`).toBeGreaterThan(45);
    }
  }
});

for (const width of [320, 402]) test(`v172: the exercise drawing never covers the last result (${width}px)`, async ({ page }) => {
  const last = logged(-2, "Weighted Pull-Up");
  last.exercises[0].sets[0] = { ...last.exercises[0].sets[0], loadType: "bodyweight", weightMode: "added", actualWeight: 127.5, actualReps: "12" };
  await open(page, [last, planned(0, "Pull", "Weighted Pull-Up")], {}, width);
  await page.getByRole("button", { name: /^Start/ }).first().click();
  const chip = page.getByRole("button", { name: "Last session" });
  const art = page.getByRole("button", { name: /^Preview illustration/ });
  await expect(chip).toContainText("127.5");
  const [a, b] = [(await chip.boundingBox())!, (await art.boundingBox())!];
  const apart = a.x + a.width <= b.x + 0.5 || b.x + b.width <= a.x + 0.5 || a.y + a.height <= b.y + 0.5 || b.y + b.height <= a.y + 0.5;
  expect(apart, "the drawing and the last result overlap").toBe(true);
  await noOverflow(page);
});
