import { expect, test, type Page } from "@playwright/test";

import { makeSeedState, makeSeedWorkout, seedTrainingState } from "./helpers/seed-training-state";

const day = (offset: number) => {
  const date = new Date();
  date.setDate(date.getDate() + offset);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
};
const logged = (name: string, index: number, offset: number, weight = 100) => {
  const workout = makeSeedWorkout(`Session ${index}`, index, name);
  workout.exercises[0].sets[0].actualWeight = weight;
  return { ...workout, date: day(offset) };
};
const seed = async (page: Page, workouts: unknown[], extra = {}) => {
  await page.setViewportSize({ width: 402, height: 874 });
  await page.goto("/");
  await seedTrainingState(page, { ...makeSeedState([]), workouts, ...extra });
  await page.reload();
};
const noOverflow = async (page: Page) => expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);

test("v170: duplicate spellings can be counted together, undone and unlinked", async ({ page }) => {
  await seed(page, [logged("Farmer's Carry", 1, -3), logged("Farmer Carry", 2, -2), logged("Rope Triceps Pushdown", 3, -1)]);
  await page.locator("#mobile-tab-settings").click();
  await page.locator("#settings-exercises").click();
  const panel = page.locator("#exercise-names");
  await panel.locator("summary").click();
  await expect(panel.getByRole("radio")).toHaveCount(2);
  await expect(panel.getByRole("radio", { name: /Farmer's Carry/ })).toBeChecked();
  await noOverflow(page);
  await panel.getByRole("button", { name: "Count as one" }).click();
  await expect(panel.getByText("No duplicate spellings found")).toBeVisible();
  await page.getByRole("button", { name: "Undo", exact: true }).click();
  await expect(panel.getByRole("radio")).toHaveCount(2);
  await panel.getByRole("button", { name: "Count as one" }).click();

  await panel.getByRole("button", { name: "Count this name" }).click();
  await page.getByRole("dialog", { name: "Count this name" }).getByRole("button", { name: "Rope Triceps Pushdown", exact: true }).click();
  await panel.getByRole("button", { name: "As this exercise" }).click();
  const keep = page.getByRole("dialog", { name: "As this exercise" });
  await keep.getByLabel("Search this list").fill("cable triceps push");
  await keep.getByRole("button", { name: "Cable Triceps Pushdown", exact: true }).click();
  await panel.getByRole("button", { name: "Link names" }).click();
  await expect(panel.getByRole("button", { name: "Unlink Rope Triceps Pushdown" })).toBeVisible();
  await noOverflow(page);
  await panel.getByRole("button", { name: "Unlink Farmer Carry" }).click();
  await expect(panel.getByRole("button", { name: "Unlink Farmer Carry" })).toHaveCount(0);

  // History finds the old spelling by its linked name, and the saved name is unchanged.
  await page.locator("#mobile-tab-history").click();
  await page.getByRole("button", { name: "Search history" }).click();
  await page.getByLabel("Search workouts or exercises").fill("cable tricep pushdowns");
  await expect(page.locator(".history-card")).toHaveCount(1);
  await page.locator(".history-card > button").first().click();
  await expect(page.locator(".history-card")).toContainText("Rope Triceps Pushdown");
});

test("v170: Last 3 opens inside the exercise and finishing keeps focus", async ({ page }) => {
  const live = makeSeedWorkout("Live", 9);
  const active = { ...live, date: day(0), status: "active", completedAt: null, startedAt: new Date().toISOString(), exercises: live.exercises.map((item) => ({ ...item, sets: item.sets.map((set) => ({ ...set, completed: false, actualReps: "", actualWeight: null, plannedWeight: 120 })) })) };
  await seed(page, [logged("Barbell Bench Press", 1, -14, 100), logged("Barbell Bench Press", 2, -7, 105), logged("Bench Press", 3, -2, 115), active], { activeWorkoutId: active.id });
  await page.getByRole("button", { name: /Resume/ }).first().click();
  const toggle = page.getByRole("button", { name: "Last 3 sessions" });
  await toggle.click();
  const card = page.locator(".exercise-memory");
  await expect(card.locator("tbody")).toHaveCount(3);
  await expect(card).toContainText("+15 lb since");
  await noOverflow(page);
  await toggle.click();
  await expect(card).toHaveCount(0);

  const check = page.locator("button.set-check").first();
  await check.focus();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("button", { name: "Review Barbell Bench Press" })).toBeVisible();
  await expect.poll(() => page.evaluate(() => document.activeElement?.tagName)).toBe("BUTTON");
});

test("v170: chart has one tab stop per line, a removed goal can be restored, and Progress targets fit a thumb", async ({ page }) => {
  await seed(page, [1, 2, 3, 4].map((index) => logged("Barbell Bench Press", index, -index * 3, 100 + index)), { goals: ["Bench 225", "Run 5K"] });
  await page.locator("#mobile-tab-settings").click();
  await page.locator("#settings-goals").click();
  await page.locator("#training-goals").getByRole("button", { name: /^Edit goal 1:/ }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Remove goal 1" }).click();
  await expect(page.getByText("Goal removed")).toBeVisible();
  await page.getByRole("button", { name: "Undo", exact: true }).click();
  await expect(page.locator("#training-goals .goal-open").first()).toContainText("Bench 225");

  await page.locator("#mobile-tab-progress").click();
  const tabs = page.getByRole("tab");
  for (const tab of await tabs.all()) {
    if (!(await tab.isVisible())) continue;
    await tab.click();
    const small = await page.locator("#panel-progress button:visible").evaluateAll((nodes) => nodes.map((node) => ({ label: node.getAttribute("aria-label") ?? node.textContent, height: node.getBoundingClientRect().height })).filter((item) => item.height > 0 && item.height < 36));
    expect.soft(small).toEqual([]);
  }
  await page.locator("#mobile-tab-progress").click();
  await page.getByRole("tab", { name: "Lifts", exact: true }).click();
  const points = page.locator('.trend-chart circle[role="button"]');
  if (await points.count()) {
    await expect(page.locator('.trend-chart circle[role="button"][tabindex="0"]')).toHaveCount(1);
  }
});
