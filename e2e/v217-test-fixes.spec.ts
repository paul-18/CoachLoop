import { expect, test, type Page } from "@playwright/test";
import { defaultState, makeCardio, makeExercise, makeSet, makeWorkout, type CardioEntry, type TrainingSet, type TrainingState, type WorkoutSession } from "../app/domain/training-types";
import { seedTrainingState } from "./helpers/seed-training-state";

const SHOTS = process.env.SHOTS;
const shot = async (page: Page, name: string) => { if (SHOTS) await page.screenshot({ path: `${SHOTS}/v217-${name}.png` }); };
const now = () => new Date().toISOString();
/** The day on this phone, some days ago. */
const day = (ago = 0) => { const date = new Date(); date.setDate(date.getDate() - ago); return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`; };
const set = (changes: Partial<TrainingSet> = {}) => makeSet("lb", { plannedReps: "5", plannedWeight: 100, loadType: "weighted", weightMode: "total", ...changes });

function workout(name: string, sets: TrainingSet[], cardio: CardioEntry[] = [], changes: Partial<WorkoutSession> = {}): WorkoutSession {
  const exercises = sets.length ? [{ ...makeExercise("lb", 90, "Barbell Bench Press"), sets }] : [];
  return {
    ...makeWorkout("lb", 90, name), date: day(), status: "active", startedAt: now(), exercises, cardio,
    blockOrder: [...exercises.map((item) => ({ type: "exercise" as const, id: item.id })), ...cardio.map((item) => ({ type: "activity" as const, id: item.id }))], ...changes,
  };
}
const done = (changes: Partial<WorkoutSession> = {}) => ({ status: "completed" as const, completedAt: now(), ...changes });

async function load(page: Page, changes: Partial<TrainingState>, ready: () => Promise<void>) {
  await page.goto("/");
  await expect(async () => {
    await seedTrainingState(page, { ...defaultState(), ...changes });
    await page.reload();
    await ready();
  }).toPass();
}
async function openActive(page: Page, active: WorkoutSession, changes: Partial<TrainingState> = {}) {
  const card = page.locator(".active-workout-card");
  await load(page, { ...changes, workouts: [active, ...(changes.workouts ?? [])], activeWorkoutId: active.id }, () => expect(card).toContainText(active.name, { timeout: 3000 }));
  return card;
}
const tab = (page: Page, name: string) => page.getByRole("tab", { name, exact: true }).click();
const noOverflow = async (page: Page) => expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);

test("v217: a tap beside an open menu only closes the menu", async ({ page }) => {
  await (await openActive(page, workout("Menu day", [set(), set(), set()]))).click();
  const rows = page.locator("[data-set-id]"), add = page.getByRole("button", { name: "Add set" });
  await rows.nth(2).locator(".set-number").tap();
  await expect(page.getByRole("menu")).toBeVisible();
  // Hidden from screen readers while the menu is open, but still there to be touched.
  const box = (await page.locator("button", { hasText: "Add set" }).boundingBox())!;
  await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2);
  await expect(page.getByRole("menu")).toHaveCount(0);
  await page.waitForTimeout(500);
  await expect(rows).toHaveCount(3);
  await add.tap();
  await expect(rows).toHaveCount(4);
});

test("v217: typing while you rest keeps the rest going, and a new set starts from the weight you used", async ({ page }) => {
  await (await openActive(page, workout("Rest day", [set({ completed: true, actualReps: "5", actualWeight: 105 }), set()]))).click();
  await page.getByRole("button", { name: "Start rest" }).click();
  const timer = page.getByRole("timer", { name: "Rest remaining" });
  await expect(timer).toBeVisible();
  const open = page.locator("[data-set-id]").nth(1);
  await open.locator("input").first().fill("115");
  await open.locator("input").nth(1).fill("6");
  await page.waitForTimeout(300);
  await expect(timer).toBeVisible();
  await page.getByRole("button", { name: "Add set" }).click();
  await expect(page.locator("[data-set-id]").nth(2).locator("input").first()).toHaveAttribute("placeholder", "115");
  // Taking a finished set back still ends its rest.
  await open.locator(".set-check").click();
  await expect(timer).toBeVisible();
  // A second tap right after the first is taken for a slip.
  await page.waitForTimeout(600);
  await open.locator(".set-check").click();
  await expect(timer).toHaveCount(0);
});

test("v217: Today shows the numbers you typed for the next set", async ({ page }) => {
  const card = await openActive(page, workout("Card day", [set({ warmup: true }), set({ completed: true, actualReps: "5", actualWeight: 105 }), set({ actualWeight: 115, actualReps: "6" })]));
  await expect(card).toContainText("115 lb × 6");
  await shot(page, "today-card");
});

test("v217: the rest settings open where you can see them", async ({ page }) => {
  const exercises = ["Barbell Bench Press", "Cable Fly", "Push-Up"].map((name) => ({ ...makeExercise("lb", 90, name), sets: [set(), set()] }));
  await (await openActive(page, { ...workout("Panel day", []), exercises, blockOrder: exercises.map((item) => ({ type: "exercise" as const, id: item.id })) })).click();
  const summary = page.locator(".exercise-setup > summary").nth(1);
  await summary.evaluate((item) => window.scrollBy(0, item.getBoundingClientRect().bottom - innerHeight + 20));
  await summary.click();
  const panel = page.locator(".rest-only-popover").nth(1);
  await expect.poll(() => panel.evaluate((item) => Math.round(item.getBoundingClientRect().bottom - innerHeight))).toBeLessThanOrEqual(0);
});

test("v217: History shows your words for a skip, counts training apart, and never dead-ends", async ({ page }) => {
  const lift = workout("Leg day", [set({ completed: true, actualReps: "5", actualWeight: 100 })], [], done());
  const skipped = workout("Push day", [set({ skipped: true })], [], { status: "skipped", skippedAt: now(), completedAt: null, startedAt: null, skipReason: "Recovery / fatigue" });
  await load(page, { workouts: [lift, skipped] }, () => expect(page.getByRole("tab", { name: "History", exact: true })).toBeVisible({ timeout: 3000 }));
  await tab(page, "History");
  await expect(page.locator(".history-line").filter({ hasText: "Skipped" })).toHaveText("Skipped · Tired");
  await expect(page.locator(".history-weeks .today-heading").first()).toContainText("1 workout · 1 skipped");
  await page.getByRole("button", { name: "Cardio", exact: true }).click();
  await expect(page.getByText("No cardio yet")).toBeVisible();
  await shot(page, "history-empty");
  await page.getByRole("button", { name: "Show all workouts" }).click();
  await expect(page.getByText("Leg day")).toBeVisible();
});

test("v217: an activity of your own keeps its picture, and only asks for time when that is what you write down", async ({ page }) => {
  const own = { id: "own-1", name: "Tennis", category: "Activity", trackingType: "time" as const, svgSlug: "own-golf", updatedAt: now() };
  const played = { ...makeCardio("other", "Tennis"), completed: true, actualDurationMin: 40 };
  const sled = { ...makeCardio("force", "Sled Push"), completed: true, actualDistanceKm: 0.04, actualDurationMin: 25 / 60 };
  const old = workout("Court", [], [played, sled], done());
  const card = await openActive(page, workout("Mixed", [set()], [makeCardio("other", "Tennis")]), { workouts: [old], customExercises: [own] });
  await tab(page, "Progress");
  await page.getByRole("tab", { name: "Cardio", exact: true }).click();
  await expect(page.getByRole("heading", { name: "40 m" })).toBeVisible();
  await expect(page.locator(".cardio-last")).toContainText("40 m · 0:25");
  await page.getByRole("button", { name: "Other", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Last other activities" })).toBeVisible();
  await expect(page.locator(".cardio-last img").first()).toHaveAttribute("src", /own-golf/);
  await shot(page, "own-picture");
  await tab(page, "Today");
  await card.click();
  await page.getByRole("button", { name: "Log Tennis" }).click();
  await expect(page.getByLabel(/^Hours|^Minutes|Time/).first()).toBeVisible();
  await expect(page.getByText("Distance", { exact: true })).toHaveCount(0);
});

test("v217: Modify Progress keeps still while you switch things off", async ({ page }) => {
  await load(page, { workouts: [workout("Leg day", [set({ completed: true, actualReps: "5", actualWeight: 100 })], [], done())] }, () => expect(page.getByRole("tab", { name: "Progress", exact: true })).toBeVisible({ timeout: 3000 }));
  await tab(page, "Progress");
  await page.getByRole("button", { name: "Modify Progress" }).click();
  const switches = page.locator("fieldset").filter({ hasText: "Progress sections" }).getByRole("checkbox");
  expect(await switches.count()).toBeGreaterThan(5);
  for (let index = 0; index < await switches.count(); index += 1) {
    const one = switches.nth(index);
    await one.scrollIntoViewIfNeeded();
    const before = (await one.boundingBox())!.y;
    await one.click();
    expect(Math.abs((await one.boundingBox())!.y - before), `switch ${index}`).toBeLessThan(1);
  }
});

test("v217: Log waist opens without the calendar or keyboard", async ({ page }) => {
  await load(page, { settings: { ...defaultState().settings, progressSections: ["bodyweight", "waist"] }, bodyweightEntries: [{ id: "kg", date: day(1), weight: 180, unit: "lb", updatedAt: now() }] }, () => expect(page.getByRole("tab", { name: "Progress", exact: true })).toBeVisible({ timeout: 3000 }));
  await tab(page, "Progress");
  await page.getByRole("tab", { name: "Body", exact: true }).click();
  await page.locator("summary").filter({ hasText: "Waist measurements" }).click();
  await page.getByRole("button", { name: "Log waist" }).click();
  await expect(page.getByRole("dialog")).toBeVisible();
  expect(await page.evaluate(() => document.activeElement?.tagName)).not.toBe("INPUT");
});

test("v217: the split window fits long names", async ({ page }) => {
  const templates = ["Upper body power and heavy pressing with extra shoulder work", "Lower body strength with hinges, carries and long stretches"].map((name) => workout(name, [set()], [makeCardio("run")], { status: "planned", isTemplate: true, startedAt: null }));
  await load(page, { workouts: templates, settings: { ...defaultState().settings, splitRotation: { templateIds: templates.map((item) => item.id) } } }, () => expect(page.locator(".split-next-card")).toBeVisible({ timeout: 3000 }));
  // A run is an activity, not an exercise.
  await expect(page.locator(".split-next-card")).toContainText("1 exercise");
  await expect(page.locator(".split-next-card")).not.toContainText("2 exercises");
  await page.locator(".split-next-card").getByRole("button", { name: "Edit" }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toBeVisible();
  expect(await dialog.evaluate((item) => item.scrollWidth - item.clientWidth)).toBeLessThanOrEqual(0);
  for (const button of await dialog.getByRole("button", { name: /from split$/ }).all()) {
    const box = (await button.boundingBox())!, frame = (await dialog.boundingBox())!;
    expect(box.x + box.width).toBeLessThanOrEqual(frame.x + frame.width);
  }
  await shot(page, "split");
  await noOverflow(page);
});

test("v217: a pop-up stays above the keyboard on a sideways phone, and turning closes the keyboard", async ({ page }) => {
  await page.setViewportSize({ width: 874, height: 402 });
  await load(page, {}, () => expect(page.getByRole("tab", { name: "Progress", exact: true })).toBeVisible({ timeout: 3000 }));
  await tab(page, "Progress");
  await page.getByRole("tab", { name: "Body", exact: true }).click();
  await page.getByRole("button", { name: "Log bodyweight" }).click();
  const weight = page.getByRole("textbox", { name: "Weight" }), dialog = page.getByRole("dialog");
  await weight.fill("181");
  /** What an iPhone 17 on iOS 27.3 reports: only the bar above the keys. */
  const keyboard = (height: number | null) => page.evaluate((covered) => {
    const viewport = window.visualViewport!;
    if (covered === null) Reflect.deleteProperty(viewport, "height");
    else Object.defineProperty(viewport, "height", { configurable: true, get: () => innerHeight - covered });
    viewport.dispatchEvent(new Event("resize"));
  }, height);
  await keyboard(68);
  await expect.poll(async () => { const box = (await dialog.boundingBox())!; return Math.round(box.y + box.height); }).toBeLessThanOrEqual(162);
  await expect.poll(async () => { const box = (await weight.boundingBox())!; return Math.round(box.y + box.height); }).toBeLessThanOrEqual(162);
  await shot(page, "sideways");
  await expect(weight).toBeFocused();
  await page.setViewportSize({ width: 402, height: 874 });
  await expect(weight).not.toBeFocused();
  await expect(weight).toHaveValue("181");
  await keyboard(null);
  await expect.poll(() => page.evaluate(() => document.documentElement.hasAttribute("data-keyboard"))).toBe(false);
});

test("v217: sharing a card sends only the picture", async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "canShare", { configurable: true, value: () => true });
    Object.defineProperty(navigator, "share", { configurable: true, value: async (data: ShareData) => { document.documentElement.dataset.shared = Object.keys(data).join(","); } });
  });
  await load(page, { workouts: [workout("Leg day", [set({ completed: true, actualReps: "5", actualWeight: 100 })], [], done())] }, () => expect(page.getByRole("tab", { name: "History", exact: true })).toBeVisible({ timeout: 3000 }));
  await tab(page, "History");
  await page.getByRole("button", { name: /^Share/ }).first().click();
  await page.getByRole("dialog").getByRole("button", { name: /^Share/ }).click();
  await expect(page.locator("html")).toHaveAttribute("data-shared", "files");
});
