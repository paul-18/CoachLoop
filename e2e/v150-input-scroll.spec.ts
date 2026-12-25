import { expect, test } from "@playwright/test";
import { closeFirstQuestion } from "./helpers/close-first-question";

test("Step 18: focusing and typing weight and reps on a tall workout does not jump scroll to bottom", async ({ page }) => {
  await page.setViewportSize({ width: 402, height: 874 });
  await page.goto("/");

  // Start blank workout and add 5 more exercises (6 total) so page is tall and scrollable
  await page.getByRole("button", { name: "Skip for now", exact: true }).click();
  await page.getByRole("button", { name: /^(?:Blank workout|Start my first workout)$/ }).click();
  await closeFirstQuestion(page);
  await expect(page.locator(".workout-header")).toBeVisible();

  const addExercise = page.getByRole("button", { name: "Add exercise", exact: true });
  for (let i = 0; i < 5; i += 1) {
    await addExercise.click();
    await page.getByRole("button", { name: /Blank exercise/i }).click();
  }

  // Scroll back to top so Exercise 1 & 2 are near the top/middle
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.waitForTimeout(100);

  const metricsBefore = await page.evaluate(() => ({
    scrollY: window.scrollY,
    maxScroll: document.documentElement.scrollHeight - window.innerHeight,
  }));
  expect(metricsBefore.maxScroll).toBeGreaterThan(600);

  // Focus and type into Exercise 2's Set 1 weight and reps inputs
  const weightInputs = page.locator(".exercise-card").nth(1).locator('input[aria-label*="actual weight"]');
  const repsInputs = page.locator(".exercise-card").nth(1).locator('input[aria-label*="actual reps"]');

  await weightInputs.first().click();
  await weightInputs.first().fill("185");
  await page.waitForTimeout(250);

  const afterWeight = await page.evaluate(() => {
    const active = document.activeElement as HTMLElement | null;
    const rect = active?.getBoundingClientRect();
    return {
      scrollY: window.scrollY,
      maxScroll: document.documentElement.scrollHeight - window.innerHeight,
      inViewport: Boolean(rect && rect.top >= 0 && rect.bottom <= window.innerHeight),
    };
  });
  expect(afterWeight.scrollY).toBeLessThan(afterWeight.maxScroll - 150);
  expect(afterWeight.inViewport).toBe(true);

  await repsInputs.first().click();
  await repsInputs.first().fill("5");
  await page.waitForTimeout(250);

  const afterReps = await page.evaluate(() => {
    const active = document.activeElement as HTMLElement | null;
    const rect = active?.getBoundingClientRect();
    return {
      scrollY: window.scrollY,
      maxScroll: document.documentElement.scrollHeight - window.innerHeight,
      inViewport: Boolean(rect && rect.top >= 0 && rect.bottom <= window.innerHeight),
    };
  });
  expect(afterReps.scrollY).toBeLessThan(afterReps.maxScroll - 150);
  expect(afterReps.inViewport).toBe(true);

  // Also check .set-input has position: relative so sr-only span doesn't anchor to document
  const setInputPosition = await page.locator(".set-input").first().evaluate((el) => getComputedStyle(el).position);
  expect(setInputPosition).toBe("relative");
});
