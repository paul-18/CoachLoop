import { expect, test, type Page } from "@playwright/test";
import { makeSeedState, makeSeedWorkout, seedTrainingState } from "./helpers/seed-training-state";

const noOverflow = async (page: Page) => expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
const tab = (page: Page, name: string) => page.locator(".mobile-nav").getByRole("tab", { name, exact: true }).click();

async function seed(page: Page, extra: Record<string, unknown> = {}) {
  await page.goto("/");
  await seedTrainingState(page, { ...makeSeedState([makeSeedWorkout("Earlier session", 3)]), ...extra });
  await page.reload();
}
async function startPlan(page: Page) {
  await page.getByRole("button", { name: "Log something else" }).click();
  await page.locator(".log-choices").getByRole("button", { name: "Import workout" }).click();
  await page.getByLabel("FITLOG workout text").fill("[FITLOG:3]\nWORKOUT|Push day|2026-12-24\nEXERCISE|Barbell Bench Press\nREST|90\nSET|5|185 lb total\nSET|5|185 lb total\n[/FITLOG]");
  await page.getByRole("button", { name: "Start workout" }).click();
  await expect(page.locator(".workout-header")).toBeVisible();
}

test("v194: Today shows the next set and the rest left, and a double tap keeps the set done", async ({ page }) => {
  await seed(page);
  await startPlan(page);
  const tick = page.locator("button.set-check").first();
  await tick.dblclick();
  await page.waitForTimeout(150);
  await expect(tick).toHaveAttribute("aria-pressed", "true");
  // A deliberate second tap still undoes it.
  await page.waitForTimeout(500);
  await tick.click();
  await expect(tick).toHaveAttribute("aria-pressed", "false");
  await tick.click();
  await page.locator(".workout-back-btn").click();
  const card = page.locator(".active-workout-card");
  await expect(card).toContainText("Barbell Bench Press");
  await expect(card).toContainText("Set 2 of 2");
  await expect(card).toContainText("185 lb × 5");
  await expect(card).toContainText(/Rest\s*1:[0-3]\d/);
  await expect(page.getByRole("button", { name: "Import a plan" })).toHaveCount(0);
  await noOverflow(page);
});

test("v194: a message during a workout never covers Back or Review", async ({ page }) => {
  await seed(page);
  await startPlan(page);
  await page.locator("button.set-check").first().click();
  await page.getByRole("button", { name: "Add set" }).first().click();
  await page.getByRole("button", { name: /^Options for Barbell Bench Press, Set 3/ }).click();
  await page.getByRole("menuitem", { name: /^(Remove|Delete)/ }).click();
  const toast = page.locator("[data-sonner-toast]").first();
  await expect(toast).toBeVisible();
  await expect.poll(async () => {
    const [message, bar, rest] = await Promise.all([toast, page.locator(".workout-header"), page.locator(".rest-timer")].map((part) => part.boundingBox()));
    return message!.y >= bar!.y + bar!.height && message!.y >= rest!.y + rest!.height;
  }).toBe(true);
});

test("v194: goals open with a tap, reorder by keys or drag, and keep their order", async ({ page }) => {
  await seed(page, { goals: ["Bench 225", "Run a 5 km", "Sleep more"] });
  await tab(page, "Settings");
  await page.getByRole("button", { name: /^Goals and events/ }).click();
  const goals = page.locator(".goal-text");
  await page.locator(".goal-handle").nth(2).press("ArrowUp");
  await expect(goals).toContainText(["Bench 225", "Sleep more", "Run a 5 km"]);
  const handle = (await page.locator(".goal-handle").nth(2).boundingBox())!;
  await page.mouse.move(handle.x + 20, handle.y + 20);
  await page.mouse.down();
  await page.mouse.move(handle.x + 20, handle.y - 130, { steps: 8 });
  await page.mouse.up();
  await expect(goals).toContainText(["Run a 5 km", "Bench 225", "Sleep more"]);
  await page.getByRole("button", { name: "Edit goal 1: Run a 5 km" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Move goal 1 down" }).click();
  await page.getByRole("dialog").getByRole("textbox").fill("Run a fast 5 km");
  await page.getByRole("dialog").getByRole("button", { name: "Save" }).click();
  await expect(goals).toContainText(["Bench 225", "Run a fast 5 km", "Sleep more"]);
  await noOverflow(page);
});

test("v194: a test is one line, opens to a chart, and removing it can be undone", async ({ page }) => {
  const attempt = (id: string, date: string, result: string) => ({ id, date, result, protocol: "Flat course", updatedAt: `${date}T12:00:00.000Z` });
  await seed(page, { benchmarks: [{ id: "run", name: "5 km run", protocol: "Flat course", result: "24:30", testedOn: "2026-11-20", retestDays: null, updatedAt: "2026-11-20T12:00:00.000Z", attempts: [attempt("a", "2026-09-01", "25:22"), attempt("b", "2026-11-20", "24:30")] }] });
  await tab(page, "Settings");
  await page.getByRole("button", { name: /^Exercises and tests/ }).click();
  const card = page.locator(".test-card");
  await expect(card).toContainText("52 s faster");
  await card.locator("summary").click();
  await expect(card.getByRole("img", { name: /25:22 on .*24:30 on/ })).toBeVisible();
  await card.getByRole("button", { name: "Add a result" }).click();
  await card.getByLabel("New result").fill("24:00");
  await card.getByRole("button", { name: "Save test" }).click();
  await expect(card).toContainText("30 s faster");
  await card.getByRole("button", { name: "Add a result" }).click();
  await card.getByRole("button", { name: "Remove test" }).click();
  await expect(card).toHaveCount(0);
  await page.getByRole("button", { name: "Undo", exact: true }).click();
  await expect(card).toContainText("24:00");
  await noOverflow(page);
});

test("v194: Coach options and the finish screen fit every screen size", async ({ page }) => {
  await seed(page);
  for (const [width, height] of [[390, 844], [402, 874], [874, 402]] as const) {
    await page.setViewportSize({ width, height });
    await tab(page, "Coach");
    if (!(await page.getByRole("button", { name: "All options and templates", exact: true }).isVisible())) await page.locator(".coach-change > summary").click();
    await page.getByRole("button", { name: "All options and templates", exact: true }).click();
    const dialog = page.getByRole("dialog", { name: "Summary for your AI" });
    await dialog.locator("summary", { hasText: "What is included" }).click();
    await dialog.getByRole("checkbox", { name: "FITLOG format rules" }).scrollIntoViewIfNeeded();
    const short = await dialog.locator("button, input, textarea, select, summary, label.switch-row").evaluateAll((nodes) => nodes.filter((node) => { const box = node.getBoundingClientRect(); return box.height > 0 && !node.closest("label.switch-row > *") && !node.matches("[role=checkbox]") && box.height < 43.5 && node.getAttribute("aria-hidden") !== "true"; }).map((node) => (node.textContent || node.getAttribute("aria-label") || node.tagName).slice(0, 40)));
    expect(short).toEqual([]);
    await noOverflow(page);
    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();
  }
  await page.setViewportSize({ width: 402, height: 874 });
  await tab(page, "Today");
  await startPlan(page);
  await page.locator("button.set-check").first().click();
  await page.getByRole("button", { name: "Review", exact: true }).click();
  const finish = page.getByRole("alertdialog");
  await expect(finish.locator(".finish-counts dt")).toHaveText(["set", "not done"]);
  await expect(finish.locator(".finish-counts dd")).toHaveText(["1", "1"]);
  await expect(finish.getByText("Workout date:")).toBeHidden();
  await finish.locator(".finish-more > summary").click();
  await expect(finish.getByText("Workout date:")).toBeVisible();
  await noOverflow(page);
});
