import { expect, test, type Page } from "@playwright/test";

import { makeSeedState, makeSeedWorkout, seedTrainingState } from "./helpers/seed-training-state";

const day = (offset: number) => {
  const date = new Date();
  date.setDate(date.getDate() + offset);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
};
const NAME = "Single-Leg Dumbbell Romanian Deadlift";
const plan = (id: string, offset: number, name: string, exercise = NAME) => {
  const base = makeSeedWorkout(name, 900 + offset, exercise);
  return { ...base, id, date: day(offset), status: "planned", completedAt: null, startedAt: null, exercises: base.exercises.map((item) => ({ ...item, sets: item.sets.map((set) => ({ ...set, completed: false, actualReps: "", actualWeight: null })) })) };
};
const open = async (page: Page, workouts: unknown[]) => {
  await page.setViewportSize({ width: 402, height: 874 });
  await page.goto("/");
  await seedTrainingState(page, { ...makeSeedState([]), workouts });
  await page.reload();
};

test("v173: a long exercise name is fully readable and its controls fit underneath", async ({ page }) => {
  await open(page, [plan("p1", 0, "Lower")]);
  await page.getByRole("button", { name: /^Start Lower|^Start$/ }).first().click();
  const name = page.getByLabel("Exercise name").first();
  await expect(name).toHaveValue(NAME);
  for (const [width, height] of [[402, 874], [390, 844], [874, 402], [1280, 800], [320, 640]]) {
    await page.setViewportSize({ width, height });
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
    if (width >= 390) expect(await name.evaluate((node: HTMLInputElement) => node.scrollWidth - node.clientWidth), `${width}px`).toBeLessThanOrEqual(1);
    const nameBox = (await name.boundingBox())!;
    for (const label of [`Swap ${NAME}`, `Collapse ${NAME}`, `Options for ${NAME}`]) {
      const box = (await page.getByRole("button", { name: label }).first().boundingBox())!;
      expect(box.y).toBeGreaterThanOrEqual(nameBox.y + nameBox.height - 1);
      expect(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(44);
      expect(box.x + box.width).toBeLessThanOrEqual(width);
    }
  }
});

test("v173: a pasted plan shows its drop set and failure before and after import", async ({ page }) => {
  await open(page, []);
  await page.getByRole("tab", { name: "Coach" }).first().click();
  await page.getByRole("button", { name: /Paste/ }).first().click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("textbox").first().fill(`[FITLOG:3]\nWORKOUT|Push|${day(0)}\nEXERCISE|Barbell Bench Press\nSET|8|100 lb total|RPE 8|\nSET|10|70 lb total||DROP FAILURE\nREST|90\n[/FITLOG]`);
  await expect(dialog.getByText(/70 lb total × 10 · Drop set · To failure/)).toBeVisible();
  await dialog.getByRole("button", { name: "Start workout" }).click();
  // The plan's marks are on the open set; the first set stays plain.
  await expect(page.locator(".set-number", { hasText: "DF2" })).toBeVisible();
  await expect(page.locator(".compact-set-row.is-failure")).toHaveCount(1);
});

test("v173: opening the exercise list moves focus into it without opening the keyboard", async ({ page }) => {
  await open(page, [plan("p1", 0, "Lower")]);
  await page.getByRole("button", { name: /^Start Lower|^Start$/ }).first().click();
  await page.getByRole("button", { name: /Add exercise/ }).first().click();
  await expect(page.getByLabel("Search exercises and activities")).toBeVisible();
  expect(await page.evaluate(() => { const dialog = document.querySelector('[role="dialog"]'); return [Boolean(dialog?.contains(document.activeElement)), document.activeElement?.tagName]; })).toEqual([true, "DIV"]);
});
