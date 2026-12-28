import { expect, test, type Page } from "@playwright/test";
import { defaultState, makeExercise, makeSet, makeWorkout, type TrainingState, type WorkoutSession } from "../app/domain/training-types";
import { seedTrainingState } from "./helpers/seed-training-state";

const day = (ago = 0) => { const date = new Date(); date.setDate(date.getDate() - ago); return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`; };
const lift = (name: string, done: boolean, weight = 175) => ({ ...makeExercise("lb", 90, name), sets: [makeSet("lb", { plannedReps: "5", plannedWeight: null, actualReps: "5", actualWeight: weight, loadType: "weighted", weightMode: "total", completed: done })] });
const workout = (status: WorkoutSession["status"], ago: number, exercises: WorkoutSession["exercises"]): WorkoutSession => ({ ...makeWorkout("lb", 90, "Bench day"), date: day(ago), status, completedAt: status === "completed" ? `${day(ago)}T12:00:00.000Z` : null, exercises, cardio: [], blockOrder: exercises.map((item) => ({ type: "exercise" as const, id: item.id })) });
async function load(page: Page, changes: Partial<TrainingState>) {
  await page.goto("/");
  await expect(async () => {
    await seedTrainingState(page, { ...defaultState(), ...changes });
    await page.reload();
    await expect(page.locator(".topline")).toContainText("Today", { timeout: 3000 });
  }).toPass();
}
const noOverflow = async (page: Page) => expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);

for (const [width, height] of [[402, 874], [390, 844], [874, 402]] as const) {
  test(`v222: a message never covers Finish workout at ${width}x${height}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await load(page, { workouts: [workout("active", 0, [lift("Bench Press", true), lift("Barbell Row", false)])] });
    await page.getByRole("button", { name: /Workout in progress/ }).first().click();
    await page.getByRole("button", { name: "Options for Barbell Row", exact: true }).click();
    await page.getByRole("menuitem", { name: "Remove exercise" }).click();
    const message = page.locator("[data-sonner-toast][data-front=true]");
    await expect(message).toContainText("Barbell Row removed");
    await page.getByRole("button", { name: "Finish workout" }).last().click();
    const footer = page.locator("[data-slot=alert-dialog-footer]");
    await expect(footer).toBeVisible();
    await expect.poll(async () => { const box = (await message.boundingBox())!, below = (await footer.boundingBox())!; return box.y >= 0 && box.y + box.height <= below.y + 12; }).toBe(true);
    await noOverflow(page);
    await footer.getByRole("button", { name: "Finish workout" }).click();
    await expect(page.getByText("Session saved")).toBeVisible();
  });
}

test("v222: 1750 for 175 is asked about and fixed with one tap", async ({ page }) => {
  await load(page, { workouts: [workout("active", 0, [lift("Bench Press", true, 1750)]), workout("completed", 3, [lift("Bench Press", true)])] });
  await page.getByRole("button", { name: /Workout in progress/ }).first().click();
  const ask = page.locator(".odd-weight");
  await expect(ask).toContainText("1750 lb? Your best is 175 lb.");
  for (const button of await ask.getByRole("button").all()) expect((await button.boundingBox())!.height).toBeGreaterThanOrEqual(44);
  await noOverflow(page);
  await ask.getByRole("button", { name: "Use 175 lb" }).click();
  await expect(ask).toHaveCount(0);
  await page.getByRole("button", { name: "Finish workout" }).last().click();
  await expect(page.getByRole("alertdialog")).not.toContainText("far above your best");
});

test("v222: an impossible run is asked about once", async ({ page }) => {
  await load(page, { workouts: [workout("completed", 3, [lift("Bench Press", true)])] });
  await page.getByRole("button", { name: /^Log something/ }).click();
  await page.getByRole("button", { name: "Run", exact: true }).click();
  await page.getByLabel(/Distance/).first().fill("50");
  await page.getByLabel("Minutes").first().fill("30");
  await page.getByRole("button", { name: "Save run" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "look unusual" })).toBeVisible();
  await page.getByRole("button", { name: "Save unusual entry" }).click();
  await expect(page.getByText("Session saved")).toBeVisible();
});
