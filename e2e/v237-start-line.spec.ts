import { expect, test, type Page } from "@playwright/test";
import { defaultState, localDate, makeExercise, makeSet, makeWorkout, type AppSettings, type TrainingState, type WorkoutSession } from "../app/domain/training-types";
import { seedTrainingState } from "./helpers/seed-training-state";

const ago = (days: number) => { const date = new Date(); date.setDate(date.getDate() - days); return localDate(date); };
const at = new Date().toISOString();
const bench = (days: number, weight: number): WorkoutSession => ({ ...makeWorkout("lb", 90, "Push"), date: ago(days), status: "completed", completedAt: `${ago(days)}T18:00:00.000Z`, cardio: [], exercises: [{ ...makeExercise("lb", 90, "Barbell Bench Press"), sets: [makeSet("lb", { plannedReps: "1", actualReps: "1", plannedWeight: weight, actualWeight: weight, loadType: "weighted", weightMode: "total", completed: true })] }] });
const log = (settings: Partial<AppSettings> = {}, more: Partial<TrainingState> = {}): TrainingState => {
  const base = defaultState();
  return { ...base, goals: ["Bench 225 lb", "2 mile run under 14:00"],
    bodyweightEntries: [40, 34, 27, 24, 20, 16, 12, 8, 4, 1].map((days, index) => ({ id: `w${days}`, date: ago(days), weight: 184.2 - index * 0.35, unit: "lb" as const, updatedAt: at })),
    waistEntries: [{ id: "a", date: ago(28), cm: 90.5, updatedAt: at }, { id: "b", date: ago(2), cm: 88.9, updatedAt: at }],
    benchmarks: [{ id: "run", name: "2 mile run", protocol: "Track", result: "14:32", testedOn: ago(3), attempts: [{ id: "1", date: ago(28), result: "15:10", protocol: "Track", updatedAt: at }, { id: "2", date: ago(3), result: "14:32", protocol: "Track", updatedAt: at }], retestDays: null, updatedAt: at }],
    workouts: [bench(30, 205), bench(5, 215)], ...more, settings: { ...base.settings, ...settings } };
};
async function open(page: Page, state: TrainingState, tab?: string, text = "") {
  await page.goto("/");
  await seedTrainingState(page, state);
  await page.reload();
  if (text) await page.addStyleTag({ content: `html { font-size: ${text} !important; }` });
  await page.getByRole("tab", { name: "Progress", exact: true }).or(page.locator("#mobile-tab-progress")).first().click();
  if (tab) await page.getByRole("tab", { name: tab, exact: true }).click();
}
const wide = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
const box = (page: Page, name: string) => page.locator(".since-card li").filter({ hasText: name });
/** The two labels, the latest dot and the dates under the graph never touch. */
async function apart(page: Page) {
  const boxes = await page.locator(".start-line-label, .bodyweight-chart-now, .bodyweight-chart .trend-axis-label").evaluateAll((all) => all.map((item) => { const { left, right, top, bottom } = item.getBoundingClientRect(); return { text: item.textContent, axis: item.classList.contains("trend-axis-label"), left, right, top, bottom }; }));
  for (const [index, a] of boxes.entries()) for (const b of boxes.slice(index + 1)) {
    if (a.axis && b.axis) continue;
    expect(a.left < b.right && b.left < a.right && a.top < b.bottom - 2 && b.top < a.bottom - 2, `${a.text || "dot"} and ${b.text || "dot"}`).toBe(false);
  }
}

test("v237: setting, changing, removing and undoing a start line", async ({ page }) => {
  await open(page, log(), "Body");
  await expect(page.locator(".start-line-label")).toHaveCount(0);
  await expect(page.locator(".bodyweight-chart-change")).toHaveText(/^Trend down/);
  await page.getByRole("button", { name: "Set a start line" }).click();
  const form = page.getByRole("dialog", { name: "Start line" });
  expect(await page.evaluate(() => document.activeElement?.matches("input"))).toBe(false);
  await form.getByLabel("Date").fill(ago(27));
  await expect(form.getByLabel(/^Starting weight/)).not.toHaveValue("");
  await expect(form.getByText(/^From your trend on/)).toBeVisible();
  await form.getByLabel(/^Goal weight/).fill("180");
  await form.getByRole("button", { name: "Save" }).click();
  await expect(page.locator(".start-line-label")).toHaveCount(2);
  await expect(page.locator(".bodyweight-chart-change")).toHaveText(/lb down since/);
  await expect(page.getByRole("slider", { name: /Start [\d.]+ lb on .+\. Goal 180 lb/ })).toBeVisible();
  await page.getByRole("button", { name: /^Start line: .+ Change$/ }).click();
  await form.getByLabel(/^Starting weight/).fill("186");
  await expect(form.getByText(/^Typed\./)).toBeVisible();
  await form.getByRole("button", { name: "Save" }).click();
  await expect(page.locator(".start-line-label").first()).toHaveText("Start 186");
  await page.getByRole("button", { name: /^Start line:/ }).click();
  await form.getByRole("button", { name: "Remove" }).click();
  await expect(page.locator(".start-line-label")).toHaveCount(0);
  await expect(page.getByText("10 entries")).toBeVisible();
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(page.locator(".start-line-label").first()).toHaveText("Start 186");
  expect(await wide(page)).toBeLessThanOrEqual(0);
});

test("v237: a future date and a nonsense weight are not saved", async ({ page }) => {
  await open(page, log(), "Body");
  await page.getByRole("button", { name: "Set a start line" }).click();
  const form = page.getByRole("dialog", { name: "Start line" });
  await form.getByLabel(/^Goal weight/).fill("abc");
  await form.getByRole("button", { name: "Save" }).click();
  await expect(form).toBeVisible();
  await form.getByLabel(/^Goal weight/).fill("");
  await form.getByLabel("Date").fill(ago(-3));
  await form.getByRole("button", { name: "Save" }).click();
  await expect(form).toBeVisible();
});

for (const [name, text, goal] of [["normal text, goal below", "", 180], ["normal text, goal above", "", 187], ["very large text", "30px", 180]] as const) {
  test(`v237: the labels never overlap: ${name}`, async ({ page }) => {
    await open(page, log({ startLine: { date: ago(27), goalWeight: { value: goal, unit: "lb" } } }), "Body", text);
    for (const range of ["30 days", "90 days", "All"]) { await page.getByRole("button", { name: range, exact: true }).click(); await expect(page.locator(".start-line-label")).toHaveCount(2); await apart(page); }
    expect(await wide(page)).toBeLessThanOrEqual(0);
    await page.getByRole("tab", { name: "Overview", exact: true }).click();
    await expect(page.locator(".since-card li")).toHaveCount(4);
    const cut = await page.locator(".since-card li, .since-card li *").evaluateAll((all) => all.filter((item) => item.scrollWidth > item.clientWidth + 1 && getComputedStyle(item).display !== "inline").length);
    expect(cut).toBe(0);
    expect(await wide(page)).toBeLessThanOrEqual(0);
  });
}

test("v237: an older start line shows only the dashed line in 30 days, and a far goal is written below", async ({ page }) => {
  await open(page, log({ startLine: { date: ago(34), goalWeight: { value: 150, unit: "lb" } } }), "Body");
  await expect(page.locator(".start-line-day")).toHaveCount(1);
  await expect(page.locator(".start-line-label")).toHaveCount(1);
  await expect(page.getByText("Goal 150 lb", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "30 days", exact: true }).click();
  await expect(page.locator(".start-line-day")).toHaveCount(0);
  await expect(page.locator(".start-line-mark.is-start")).toHaveCount(1);
});

test("v237: the Since card shows real changes and hides in Modify Progress", async ({ page }) => {
  await open(page, log({ startLine: { date: ago(27) } }));
  await expect(box(page, "Barbell Bench Press")).toContainText("205 → 215 lb");
  await expect(box(page, "Barbell Bench Press").locator("b")).toHaveClass("is-better");
  await expect(box(page, "2 mile run")).toContainText("38 s faster");
  await expect(box(page, "Bodyweight").locator("b")).not.toHaveClass("is-better");
  await page.getByRole("button", { name: "Change start line" }).click();
  await page.getByRole("dialog", { name: "Start line" }).getByRole("button", { name: "Close" }).click();
  await page.getByRole("button", { name: "Modify Progress" }).click();
  await page.getByRole("checkbox", { name: "Since your start line" }).click();
  await page.getByRole("button", { name: "Done" }).click();
  await expect(page.locator(".since-card")).toHaveCount(0);
});

// Its own test, so no save from another log can still be on its way.
test("v237: without a start line there is no Since card and no switch for it", async ({ page }) => {
  await open(page, log());
  await expect(page.locator(".since-card")).toHaveCount(0);
  await page.getByRole("button", { name: "Modify Progress" }).click();
  await expect(page.getByRole("checkbox", { name: "Since your start line" })).toHaveCount(0);
});

test("v237: nothing to compare yet says so, and everything else hidden still shows the card", async ({ page }) => {
  await open(page, log({ startLine: { date: localDate() }, progressSections: [] }));
  await expect(page.getByText("Your changes show here after your next workouts.")).toBeVisible();
  await expect(page.getByText(/Everything on this page is hidden/)).toHaveCount(0);
});
