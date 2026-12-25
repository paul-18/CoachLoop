import { expect, test } from "@playwright/test";
import { makeSeedState, makeSeedWorkout, seedTrainingState } from "./helpers/seed-training-state";

function localDaysAgo(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() - days);
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

test("Coach template shortcut opens focused dialog, planned cards & exercise headers stay clean, and Bodyweight history supports Edit + Remove/Undo", async ({ page }) => {
  const pageErrors: string[] = [];
  page.on("pageerror", (error) => pageErrors.push(error.message));

  const prior = makeSeedWorkout("Prior Strength", 0, "Barbell Bench Press");
  prior.date = localDaysAgo(2);
  const basePlan = makeSeedWorkout("Upper Body Hypertrophy & Arms", 1, "Incline Dumbbell Bench Press");
  const planned = {
    ...basePlan,
    id: "plan-1",
    status: "planned",
    date: localDaysAgo(0),
    completedAt: null,
    exercises: basePlan.exercises.map((ex) => ({
      ...ex,
      sets: ex.sets.map((s) => ({ ...s, completed: false, actualReps: "", actualWeight: null, plannedWeight: 60 })),
    })),
  };
  const seed = {
    ...makeSeedState([prior, planned as unknown as typeof prior]),
    bodyweightEntries: [
      { id: "bw-2", date: localDaysAgo(1), weight: 180.5, unit: "lb" as const, updatedAt: new Date().toISOString() },
      { id: "bw-1", date: localDaysAgo(5), weight: 181.2, unit: "lb" as const, updatedAt: new Date().toISOString() },
    ],
  };

  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await seedTrainingState(page, seed as unknown as Parameters<typeof seedTrainingState>[1]);
  await page.reload();

  // Today .plan-card full-width action row & 0px overflow
  await expect(page.locator(".plan-card")).toBeVisible();
  const planLayout = await page.evaluate(() => {
    const card = document.querySelector(".plan-card")!.getBoundingClientRect();
    const start = document.querySelector(".today-hero-card .today-main-button")!.getBoundingClientRect();
    return {
      overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
      startWidth: start.width,
      cardWidth: card.width,
    };
  });
  expect(planLayout.overflow).toBe(0);
  expect(planLayout.startWidth).toBeGreaterThanOrEqual(planLayout.cardWidth - 48);

  // Start planned workout -> exercise header title has generous room (>= 135px) with right-aligned controls
  await page.locator(".today-hero-open").click();
  await page.getByRole("button", { name: "Start workout", exact: true }).click();
  await expect(page.locator('input[aria-label="Exercise name"]')).toBeVisible();
  const exHeader = await page.evaluate(() => {
    const nameInput = document.querySelector('input[aria-label="Exercise name"]')!.getBoundingClientRect();
    const setup = document.querySelector(".exercise-setup")!.getBoundingClientRect();
    return {
      overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
      nameWidth: nameInput.width,
      setupWidth: setup.width,
    };
  });
  expect(exHeader.overflow).toBe(0);
  expect(exHeader.nameWidth).toBeGreaterThanOrEqual(135);

  // Return to Today, open Coach -> Design templates outside button
  await page.locator(".workout-back-btn").click();
  await page.locator(".mobile-nav").getByRole("tab", { name: "Coach", exact: true }).click();
  await expect(page.getByRole("button", { name: "A week of workouts", exact: true })).toBeVisible();
  await page.locator(".coach-change > summary").click();
  await page.getByRole("button", { name: "All options and templates", exact: true }).click();

  const templateDialog = page.getByRole("dialog", { name: "Summary for your AI" });
  await expect(templateDialog).toBeVisible();
  await templateDialog.getByRole("button", { name: "Workout templates", exact: true }).click();
  await expect(templateDialog.getByRole("button", { name: "Workout templates", exact: true })).toHaveAttribute("aria-pressed", "true");
  await expect(templateDialog.getByLabel("Energy (1–10)")).toBeHidden();
  await templateDialog.getByLabel("Split / routine style").fill("Upper / Lower");
  await templateDialog.getByLabel("Equipment available").fill("Barbells and cables");
  await templateDialog.locator("details", { hasText: "Preview exact text" }).locator("summary").click();
  await expect(templateDialog.locator("pre")).toContainText("TEMPLATE REQUIREMENTS");
  await expect(templateDialog.locator("pre")).not.toContainText("Energy:");
  await templateDialog.getByRole("button", { name: "Close", exact: true }).first().click();
  await expect(templateDialog).toBeHidden();

  // Progress -> Bodyweight history view, edit, and remove + Undo
  await page.locator(".mobile-nav").getByRole("tab", { name: "Progress", exact: true }).click();
  await page.getByRole("tab", { name: "Body", exact: true }).click();
  await page.locator(".bodyweight-history > summary").click();
  await expect(page.locator(".bodyweight-history-row")).toHaveCount(2);

  await page.getByRole("button", { name: `Edit bodyweight for ${localDaysAgo(1)}` }).click();
  const editDialog = page.getByRole("dialog", { name: "Edit bodyweight" });
  await editDialog.getByLabel("Weight").fill("179.8");
  await editDialog.getByRole("button", { name: "Save bodyweight", exact: true }).click();
  await expect(editDialog).toBeHidden();
  await expect(page.locator(".bodyweight-history-list")).toContainText("179.8 lb");

  await page.getByRole("button", { name: `Remove bodyweight for ${localDaysAgo(5)}` }).click();
  await expect(page.locator(".bodyweight-history-row")).toHaveCount(1);
  await page.getByRole("button", { name: "Undo", exact: true }).click();
  await expect(page.locator(".bodyweight-history-row")).toHaveCount(2);
  expect(pageErrors).toEqual([]);
});
