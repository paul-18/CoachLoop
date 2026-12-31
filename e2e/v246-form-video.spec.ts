import { expect, test, type Page } from "@playwright/test";
import { makeCardio, type WorkoutSession } from "../app/domain/training-types";
import { makeSeedState, makeSeedWorkout, seedTrainingState } from "./helpers/seed-training-state";

const LONG = "Half-Kneeling Thoracic Rotation With Reach and Slow Exhale";
const query = (href: string | null) => new URL(href!).searchParams.get("search_query");
async function open(page: Page) {
  await page.goto("/");
  await expect(async () => {
    const workout = makeSeedWorkout("Hips and Bench", 1), first = workout.exercises[0]!, now = new Date().toISOString();
    const exercises = ["Barbell Bench Press", "Zorbo Wobble Lift"].map((name, index) => ({ ...first, id: `ex-${index}`, name, sets: [{ ...first.sets[0]!, id: `set-${index}`, completed: false, actualReps: "", actualWeight: null }] }));
    const mobility = { ...makeCardio("mobility", "Hip mobility"), id: "mob", mobilityMoves: [["90/90 Hip Switch", "2 x 8/side"], [LONG, "2 x 45 sec/side, easy"], ["", "2 min"]].map(([name, prescription], index) => ({ id: `move-${index}`, name: name!, prescription: prescription! })) };
    const active = { ...(workout as WorkoutSession), status: "active", completedAt: null, startedAt: now, exercises, cardio: [mobility], blockOrder: [{ type: "activity", id: "mob" }, ...exercises.map((item) => ({ type: "exercise", id: item.id }))] };
    await seedTrainingState(page, { ...makeSeedState([]), workouts: [active], activeWorkoutId: active.id });
    await page.reload();
    await expect(page.locator(".active-workout-card")).toBeVisible({ timeout: 3000 });
  }).toPass();
  await page.locator(".active-workout-card").click();
  await expect(page.locator(".mobility-list").first()).toBeVisible();
}

for (const [width, height] of [[320, 640], [390, 844], [402, 874], [874, 402], [1280, 800]] as const) {
  test(`v246: each mobility move has a form video link left of its name at ${width}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await open(page);
    const rows = page.locator(".mobility-list").first().locator("li");
    await expect(rows).toHaveCount(3);
    await expect(rows.nth(2).locator("a")).toHaveCount(0);
    for (const [index, name] of ["90/90 Hip Switch", LONG].entries()) {
      const link = rows.nth(index).getByRole("link", { name: `Watch ${name} form on YouTube` });
      expect(query(await link.getAttribute("href"))).toBe(`${name} form`);
      await expect(link).toHaveAttribute("target", "_blank");
      await expect(link).toHaveAttribute("rel", "noopener noreferrer");
      const box = (await link.boundingBox())!, text = (await rows.nth(index).locator("span").boundingBox())!, dose = (await rows.nth(index).locator("strong").boundingBox())!;
      expect(box.width).toBeGreaterThanOrEqual(44); expect(box.height).toBeGreaterThanOrEqual(44);
      expect(box.x + box.width).toBeLessThanOrEqual(text.x + 1);
      expect(text.x + text.width).toBeLessThanOrEqual(dose.x + 1);
    }
    const names = await rows.locator("span").evaluateAll((items) => items.map((item) => Math.round(item.getBoundingClientRect().x)));
    expect(new Set(names).size).toBe(1);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
  });
}

test("v246: the exercise picture has a YouTube button, and an exercise without one has it in its menu", async ({ page }) => {
  await open(page);
  await page.getByRole("button", { name: "Preview illustration for Barbell Bench Press" }).click();
  const button = page.getByRole("dialog").getByRole("link", { name: "Watch Barbell Bench Press form on YouTube" });
  await expect(button).toContainText("Watch form on YouTube");
  expect(query(await button.getAttribute("href"))).toBe("Barbell Bench Press form");
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await page.getByRole("button", { name: "Options for Barbell Bench Press", exact: true }).click();
  await expect(page.getByRole("menuitem", { name: "Move down" })).toBeVisible();
  await expect(page.getByRole("menuitem", { name: /YouTube/ })).toHaveCount(0);
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "Options for Zorbo Wobble Lift", exact: true }).click();
  const item = page.getByRole("menuitem", { name: "Watch Zorbo Wobble Lift form on YouTube" });
  await expect(item).toBeVisible();
  await page.context().route("https://www.youtube.com/**", (route) => route.fulfill({ body: "ok" }));
  const [opened] = await Promise.all([page.waitForEvent("popup"), item.click()]);
  expect(query(opened.url())).toBe("Zorbo Wobble Lift form");
  await expect(page.locator(".mobility-list").first()).toBeVisible();
});
