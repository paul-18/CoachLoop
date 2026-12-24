import { expect, test } from "@playwright/test";

import { makeSeedState, makeSeedWorkout, seedTrainingState } from "./helpers/seed-training-state";

// Wheel scrolling needs a page without touch emulation; the layout is the same one the phone gets.
test.use({ isMobile: false, hasTouch: false });

for (const [width, height] of [[320, 568], [402, 874], [874, 402]]) {
  test(`v191: a long plan preview scrolls to its last exercise at ${width}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    const base = makeSeedWorkout("Long day", 1), now = new Date(), day = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
    const exercises = Array.from({ length: 9 }, (_, index) => ({
      ...base.exercises[0], id: `x${index}`, name: `Exercise number ${index + 1}`, coachNotes: "Slow on the way down.",
      sets: Array.from({ length: 5 }, (_unused, set) => ({ ...base.exercises[0].sets[0], id: `x${index}-${set}`, plannedReps: "8", plannedWeight: 100, actualReps: "", actualWeight: null, completed: false })),
    }));
    await page.goto("/");
    await seedTrainingState(page, { ...makeSeedState([]), workouts: [{ ...base, status: "planned", date: day, completedAt: null, startedAt: null, coachNotes: "The gym closes early, so pull first. ".repeat(12), exercises, blockOrder: exercises.map((item) => ({ type: "exercise", id: item.id })) }] });
    await page.reload();
    await page.locator(".today-hero-open").click();
    const dialog = page.locator(".plan-preview-dialog"), rows = dialog.locator(".preview-row");
    await expect(rows).toHaveCount(9);
    const pageTop = await page.evaluate(() => scrollY);
    const box = (await dialog.boundingBox())!;
    const wheelTo = async (target: ReturnType<typeof rows.nth>) => {
      await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
      await expect(async () => { await page.mouse.wheel(0, 500); await expect(target).toBeInViewport({ ratio: 0.95, timeout: 150 }); }).toPass({ timeout: 10_000 });
    };
    await wheelTo(rows.last().locator("summary"));
    // An open row is longer than the window; its last line must be reachable too.
    await rows.last().locator("summary").click();
    await wheelTo(rows.last().getByText("Slow on the way down."));
    // Nothing hides behind the Start button, and the page underneath never moved.
    const cue = (await rows.last().getByText("Slow on the way down.").boundingBox())!, start = dialog.getByRole("button", { name: "Start workout" });
    await expect(start).toBeInViewport({ ratio: 1 });
    expect(cue.y + cue.height).toBeLessThanOrEqual((await start.boundingBox())!.y + 1);
    expect(await page.evaluate(() => scrollY)).toBe(pageTop);
    // Only the list moves: a window that can slide as well takes the swipe on an iPhone.
    if (height > 500) expect(await dialog.evaluate((element) => element.scrollHeight - element.clientHeight)).toBeLessThanOrEqual(1);
    if (height > 500) await expect(dialog.locator(".plan-preview-title")).toBeInViewport({ ratio: 1 });
  });
}
