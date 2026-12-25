import { expect, test, type Page } from "@playwright/test";
import { makeSeedState, makeSeedWorkout, seedTrainingState } from "./helpers/seed-training-state";

type Block = Record<string, unknown> & { sets: Array<Record<string, unknown>> };
const today = () => { const now = new Date(); return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`; };
const workout = (name: string, exercises: (first: Block) => Block[], changes: Record<string, unknown>) => {
  const base = makeSeedWorkout(name, 0) as unknown as Record<string, unknown> & { id: string; exercises: Block[] };
  const blocks = exercises(base.exercises[0]!);
  return { ...base, id: name, date: today(), exercises: blocks, blockOrder: blocks.map((block) => ({ type: "exercise", id: block.id })), ...changes };
};
const lift = (first: Block, id: string, name: string, plannedReps = "10", changes: Record<string, unknown> = {}): Block => ({
  ...first, id, name, ...changes, sets: [1, 2, 3].map((n) => ({ ...first.sets[0]!, id: `${id}-${n}`, plannedReps, plannedWeight: 100, actualReps: "", actualWeight: null, completed: false, completedAsPlanned: false, skipped: false })),
});
const planned = { status: "planned", startedAt: null, completedAt: null };
const active = () => ({ status: "active", completedAt: null, startedAt: new Date().toISOString() });
async function open(page: Page, workouts: Array<{ id: string; status?: unknown }>) {
  await page.goto("/");
  await seedTrainingState(page, { ...makeSeedState(workouts as unknown as Parameters<typeof makeSeedState>[0]), activeWorkoutId: workouts.find((item) => item.status === "active")?.id ?? null });
  await page.reload();
}
const resume = (page: Page) => page.getByRole("button", { name: /^Workout in progress/ }).click();

test("v207: a superset opens its folded partner and shows its set", async ({ page }) => {
  await page.setViewportSize({ width: 402, height: 600 });
  await open(page, [workout("Superset", (first) => [lift(first, "a", "Dumbbell Row", "10", { supersetId: "ss" }), lift(first, "b", "Rear Delt Fly", "10", { supersetId: "ss" })], active())]);
  await resume(page);
  await page.getByRole("button", { name: "Workout options" }).click();
  await page.getByRole("menuitem", { name: /^Show only/ }).click();
  await expect(page.locator('[data-set-id="b-1"]')).toHaveCount(0);
  await page.locator('[data-set-id="a-1"] button.set-check').click();
  await expect(page.locator('[data-set-id="b-1"]')).toBeInViewport();
});

test("v207: changing an old superset in History does not move the page", async ({ page }) => {
  await page.setViewportSize({ width: 402, height: 560 });
  await open(page, [workout("Old superset", (first) => [lift(first, "a", "Dumbbell Row", "10", { supersetId: "ss" }), lift(first, "b", "Rear Delt Fly", "10", { supersetId: "ss" })].map((block) => ({ ...block, sets: block.sets.map((set, index) => index ? set : { ...set, completed: true, actualReps: "10", actualWeight: 100 }) })), {})]);
  await page.locator(".mobile-nav").getByRole("tab", { name: "History", exact: true }).click();
  await page.locator(".history-card").first().getByRole("button").first().click();
  await page.getByRole("button", { name: /^Edit/ }).first().click();
  const check = page.locator('[data-set-id="a-2"] button.set-check');
  await check.scrollIntoViewIfNeeded();
  const before = await page.evaluate(() => window.scrollY);
  await check.click();
  await expect(check).toHaveAttribute("aria-pressed", "true");
  await page.waitForTimeout(700);
  expect(Math.abs(await page.evaluate(() => window.scrollY) - before)).toBeLessThan(4);
});

test("v207: a plain number typed for a hold keeps its countdown and both sides", async ({ page }) => {
  await open(page, [workout("Core", (first) => [lift(first, "p", "Side Plank", "30 sec/side")], active())]);
  await resume(page);
  await page.locator("[id^=reps-]").first().fill("45");
  await expect(page.getByRole("button", { name: /^Start the timer for Side Plank.*, 45 sec each side$/ })).toBeVisible();
});

for (const choice of ["Add weight", "Add help (machine or band)"]) test(`v207: ${choice} leaves the cursor in the new box`, async ({ page }) => {
  const bodyweight = (first: Block) => { const block = lift(first, "u", "Pull-Up"); return [{ ...block, sets: block.sets.map((set) => ({ ...set, loadType: "bodyweight", plannedWeight: null })) }]; };
  await open(page, [workout("Pull", bodyweight, active())]);
  await resume(page);
  await page.locator(".set-number").first().click();
  await page.getByRole("menuitem", { name: choice }).click();
  await expect(page.getByRole("menu")).toHaveCount(0);
  await page.waitForTimeout(400);
  await expect(page.locator("#weight-u-1")).toBeFocused();
  await page.keyboard.type("25");
  await expect(page.locator("#weight-u-1")).toHaveValue("25");
  // Any other choice still hands the focus back to the button.
  await page.locator(".set-number").first().click();
  await page.getByRole("menuitem", { name: "Insert set after" }).click();
  await expect(page.locator(".set-number").first()).toBeFocused();
});

test("v207: Undo after starting another workout never opens two", async ({ page }) => {
  await open(page, [workout("Push Day", (first) => [lift(first, "a", "Barbell Bench Press")], planned), workout("Leg Day", (first) => [lift(first, "b", "Back Squat")], planned)]);
  await page.getByRole("button", { name: "Start Push Day" }).click();
  await page.locator(".set-check").first().click();
  await page.getByRole("button", { name: "Workout options" }).click();
  await page.getByRole("menuitem", { name: "Discard workout" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: /^(Discard|Return)/ }).click();
  await expect(page.locator(".mobile-nav")).toBeVisible();
  await page.getByRole("button", { name: "Start Leg Day" }).click();
  await expect(page.locator(".mobile-nav")).toHaveCount(0);
  await page.getByRole("button", { name: "Undo", exact: true }).click();
  await expect(page.getByText("Returned to planned workouts")).toHaveCount(0);
  await expect(page.getByText("“Leg Day” is open, so “Push Day” is kept in your plan")).toBeVisible();
  await page.getByRole("button", { name: "Back to today" }).click();
  await expect(page.locator(".active-workout-card")).toHaveCount(1);
  await expect(page.locator(".active-workout-card")).toContainText("Leg Day");
});

test("v207: pop-ups cover the demo bar, and boxes stay big on a computer", async ({ page, browser }) => {
  await page.goto("/");
  await page.getByRole("button", { name: /demo|example/i }).first().click();
  await expect(page.locator(".demo-bar")).toBeVisible();
  await page.getByRole("button", { name: /^Log something/ }).first().click();
  await expect(page.getByRole("dialog")).toBeVisible();
  expect(await page.evaluate(() => { const bar = document.querySelector(".demo-bar")!.getBoundingClientRect(); return Boolean(document.elementFromPoint(bar.left + 20, bar.top + bar.height / 2)?.closest(".demo-bar")); })).toBe(false);
  const mouse = await browser.newContext({ viewport: { width: 1280, height: 800 }, isMobile: false, hasTouch: false, baseURL: "http://127.0.0.1:4173" });
  const desk = await mouse.newPage();
  await open(desk, [workout("Core", (first) => [lift(first, "p", "Barbell Bench Press")], active())]);
  await resume(desk);
  await expect(desk.locator(".set-row input").first()).toBeVisible();
  const boxes = await desk.locator("input:visible:not([type=checkbox]), textarea:visible").evaluateAll((all) => all.map((box) => parseFloat(getComputedStyle(box).fontSize)));
  expect(boxes.length).toBeGreaterThan(0);
  expect(Math.min(...boxes)).toBeGreaterThanOrEqual(16);
  await mouse.close();
});
