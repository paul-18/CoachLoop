import { expect, test, type Page } from "@playwright/test";

import { makeSeedState, makeSeedWorkout, seedTrainingState } from "./helpers/seed-training-state";

const day = (offset: number) => { const date = new Date(); date.setDate(date.getDate() + offset); return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`; };

const NAMES = ["Barbell Bench Press", "Barbell Row", "Single-Arm Half-Kneeling Landmine Shoulder Press", "Plank", "Lat Pulldown", "Face Pull"];
function planned(name: string, index: number, offset: number, exercises = NAMES) {
  const base = makeSeedWorkout(name, index), now = new Date().toISOString();
  const blocks = exercises.map((exercise, position) => ({
    ...base.exercises[0], id: `${index}-${position}`, name: exercise, coachNotes: position ? "" : "Pause on the chest.",
    sets: ["7", "8", "8"].map((rpe, set) => ({ ...base.exercises[0].sets[0], id: `${index}-${position}-${set}`, plannedReps: "8", plannedWeight: 135, plannedRpe: rpe, actualReps: "", actualWeight: null, completed: false, updatedAt: now })),
  }));
  return { ...base, status: "planned", date: day(offset), completedAt: null, startedAt: null, updatedAt: now, exercises: blocks, blockOrder: blocks.map((block) => ({ type: "exercise", id: block.id })) };
}
const seed = async (page: Page) => {
  await page.goto("/");
  await seedTrainingState(page, { ...makeSeedState([]), workouts: [planned("Upper Strength", 1, 0), planned("Lower Strength", 2, 2, ["Back Squat", "Romanian Deadlift", "Walking Lunge", "Calf Raise"])] });
  await page.reload();
};
const noOverflow = async (page: Page) => expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);

for (const [width, height] of [[320, 640], [390, 844], [402, 874], [874, 402], [1280, 800]]) {
  test(`v190: Today and the preview show the plan in lines that fit at ${width}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await seed(page);
    const hero = page.locator(".today-hero-card");
    await expect(hero.locator(".plan-list-row")).toHaveCount(4);
    await expect(hero).toContainText("3 × 8 · 135 lb");
    await expect(hero).toContainText("+2 more");
    await expect(page.locator(".planned-row-meta")).toContainText("Back Squat, Romanian Deadlift, Walking Lunge +1");
    await noOverflow(page);

    await hero.locator(".today-hero-open").click();
    const dialog = page.locator(".plan-preview-dialog");
    await expect(dialog.locator(".preview-row")).toHaveCount(6);
    await expect(dialog.getByText(/3\s×\s8 · 135\slb · RPE\s7–\u2060?8/).first()).toBeVisible();
    await expect(dialog.getByText("Set 1").first()).toBeHidden();
    await dialog.locator("summary").first().click();
    await expect(dialog.getByText("Set 1").first()).toBeVisible();
    await expect(dialog.getByText("Pause on the chest.")).toBeVisible();
    // Start stays on screen, every control is big enough, and nothing sticks out or sits on the title.
    await expect(dialog.getByRole("button", { name: "Start workout" })).toBeInViewport({ ratio: 1 });
    const problems = await dialog.evaluate((element) => {
      const box = element.getBoundingClientRect(), found: string[] = [];
      for (const control of element.querySelectorAll("button, summary, .plan-date")) { const r = control.getBoundingClientRect(); if (r.height < 44 || r.left < box.left - 1 || r.right > box.right + 1) found.push(`${control.className} ${r.width}x${r.height}`); }
      for (const part of element.querySelectorAll("*")) if (part.scrollWidth > part.clientWidth + 1 && getComputedStyle(part).overflowX === "auto") found.push(`scrolls sideways: ${part.className}`);
      const dots = element.querySelector(".plan-preview-options")!.getBoundingClientRect(), close = element.querySelector('[data-slot="dialog-close"]')!.getBoundingClientRect();
      if (dots.right > close.left + 1) found.push("dots touch close");
      return found;
    });
    expect(problems).toEqual([]);
  });
}

test("v190: a plan moves by its date, and Copy, template and Delete are behind the dots", async ({ page }) => {
  await page.setViewportSize({ width: 402, height: 874 });
  await seed(page);
  await page.locator(".today-hero-open").click();
  const dialog = page.locator(".plan-preview-dialog");
  await dialog.getByRole("button", { name: "Plan options" }).click();
  await expect(page.getByRole("menuitem")).toHaveText(["Copy FITLOG", "Save as template", "Delete"]);
  await page.keyboard.press("Escape");
  await dialog.getByLabel("Planned date").fill(day(1));
  await dialog.getByRole("button", { name: "Move to Tomorrow" }).click();
  await page.keyboard.press("Escape");
  await expect(page.locator(".today-hero-card")).toHaveCount(0);
  await expect(page.locator(".planned-row")).toHaveCount(2);
  // Delete still asks first.
  await page.locator(".planned-row-header").first().click();
  await page.getByRole("button", { name: /^Preview / }).first().click();
  await dialog.getByRole("button", { name: "Plan options" }).click();
  await page.getByRole("menuitem", { name: "Delete" }).click();
  await expect(page.getByRole("alertdialog")).toBeVisible();
  await page.getByRole("alertdialog").getByRole("button", { name: /^(Cancel|Keep)/ }).click();
  await expect(page.locator(".planned-row")).toHaveCount(2);
});
