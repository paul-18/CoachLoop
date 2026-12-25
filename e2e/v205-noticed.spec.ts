import { expect, test, type Locator, type Page } from "@playwright/test";
import { makeSeedState, makeSeedWorkout, seedTrainingState } from "./helpers/seed-training-state";

const open = async (page: Page, state: unknown) => { await page.goto("/"); await seedTrainingState(page, state); await page.reload(); };
const tab = (page: Page, name: string) => page.locator(".mobile-nav").getByRole("tab", { name, exact: true }).click();
/** Fully on screen, below the bars at the top. */
const inView = (row: Locator) => row.evaluate((node) => { const box = node.getBoundingClientRect(), bars = document.querySelector(".workout-header")!.getBoundingClientRect().bottom; return box.top >= bars && box.bottom <= window.innerHeight; });

async function superset(page: Page, benchFirst = false) {
  const base = makeSeedWorkout("Superset day", 0) as unknown as { id: string; exercises: Array<Record<string, unknown> & { sets: Array<Record<string, unknown>> }> };
  const block = (id: string, name: string) => ({ ...base.exercises[0]!, id, name, supersetId: "ss", sets: [1, 2, 3].map((n) => ({ ...base.exercises[0]!.sets[0]!, id: `${id}-${n}`, plannedReps: "10", plannedWeight: 100, actualReps: "", actualWeight: null, completed: false, completedAsPlanned: false, skipped: false })) });
  const workout = { ...base, status: "active", completedAt: null, startedAt: new Date().toISOString(), exercises: [...(benchFirst ? [{ ...block("bench", "Barbell Bench Press"), supersetId: undefined }] : []), block("a", "Dumbbell Row"), block("b", "Rear Delt Fly")], blockOrder: [...(benchFirst ? ["bench"] : []), "a", "b"].map((id) => ({ type: "exercise", id })) };
  await open(page, { ...makeSeedState([workout] as unknown as Parameters<typeof makeSeedState>[0]), activeWorkoutId: base.id });
  await page.getByRole("button", { name: /^Workout in progress/ }).click();
  const at = benchFirst ? 1 : 0;
  return [page.locator(".exercise-card").nth(at), page.locator(".exercise-card").nth(at + 1)] as const;
}

test("v205: finished superset sets stay on screen in both exercises", async ({ page }) => {
  const [row, fly] = await superset(page);
  await expect(row.locator(".set-row")).toHaveCount(1);
  await row.locator("button.set-check").first().click();
  await fly.locator("button.set-check").first().click();
  for (const card of [row, fly]) {
    await expect(card.locator(".set-row")).toHaveCount(2);
    await expect(card.locator(".set-row.is-complete")).toHaveCount(1);
  }
});

test("v205: the page follows a superset to the partner and back", async ({ page }) => {
  await page.setViewportSize({ width: 402, height: 560 });
  const [row, fly] = await superset(page);
  await row.locator("button.set-check").first().click();
  await expect(fly.locator(".set-row.is-next")).toHaveCount(1);
  await expect.poll(() => inView(fly.locator(".set-row.is-next"))).toBe(true);
  const down = await page.evaluate(() => window.scrollY);
  await fly.locator("button.set-check").first().click();
  await expect(row.locator(".set-row.is-next")).toHaveCount(1);
  await expect.poll(() => inView(row.locator(".set-row.is-next"))).toBe(true);
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBeLessThan(down);
});

test("v205: the page follows the superset when an earlier exercise is still open", async ({ page }) => {
  await page.setViewportSize({ width: 402, height: 560 });
  const [row, fly] = await superset(page, true);
  await row.locator("button.set-check").first().click();
  await expect.poll(() => inView(fly.locator(".set-row").first())).toBe(true);
  await fly.locator("button.set-check").first().click();
  await expect.poll(() => inView(row.locator(".set-row:not(.is-complete)"))).toBe(true);
});

test("v205: the Lifts page can be put in another order, and it is kept", async ({ page }) => {
  const base = makeSeedState([makeSeedWorkout("Push Day", 3)]);
  await open(page, { ...base, settings: { ...base.settings, progressSections: ["weekly", "coverage", "balance", "trends"] } });
  const lifts = async () => { await tab(page, "Progress"); await page.getByRole("tab", { name: "Lifts" }).click(); };
  const muscles = () => page.locator("#progress-muscles"), chart = () => page.locator("#progress-chart");
  const above = async (a: Locator, b: Locator) => (await a.boundingBox())!.y < (await b.boundingBox())!.y;
  await lifts();
  expect(await above(chart(), muscles())).toBe(true);
  await page.getByRole("button", { name: "Change order" }).click();
  const handle = page.getByRole("button", { name: /^Move Muscles\./ });
  await handle.press("ArrowUp");
  await handle.press("ArrowUp");
  await expect(page.locator("[data-lifts-section]").first()).toContainText("Muscles");
  await page.keyboard.press("Escape");
  expect(await above(muscles(), chart())).toBe(true);
  await page.waitForTimeout(500);
  await page.reload();
  await lifts();
  await expect(chart()).toBeVisible();
  expect(await above(muscles(), chart())).toBe(true);
});

test("v205: with nothing planned, Today has one button that holds everything", async ({ page }) => {
  await open(page, makeSeedState([makeSeedWorkout("Push Day", 3)]));
  await expect(page.locator(".today-start button")).toHaveCount(1);
  await page.getByRole("button", { name: "Log something", exact: true }).click();
  for (const name of ["Blank workout", "Import workout", "Ask your AI chat"]) await expect(page.locator(".log-choices").getByRole("button", { name })).toBeVisible();
});

test("v205: a bad answer has one message to copy, and goals are the same size as the rest", async ({ page }) => {
  const base = makeSeedState([makeSeedWorkout("Push Day", 3)]);
  await open(page, { ...base, goals: ["Bench 225 lb"] });
  await tab(page, "Coach");
  await page.getByText("See or change").click();
  const sizes = await page.locator(".coach-change-body > .sheet-more > summary > span:first-child").evaluateAll((items) => items.map((item) => getComputedStyle(item).fontSize));
  expect(sizes.length).toBeGreaterThan(2);
  expect(new Set(sizes).size).toBe(1);
  await page.getByText("Paste didn’t work?").click();
  await expect(page.locator(".coach-format-disclosure").getByRole("button")).toHaveCount(1);
  await expect(page.locator(".coach-format-disclosure")).not.toContainText("[FITLOG");
});
