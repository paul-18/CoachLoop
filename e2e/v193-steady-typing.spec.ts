import { expect, test, type Page } from "@playwright/test";
import { makeSeedState, makeSeedWorkout, seedTrainingState } from "./helpers/seed-training-state";
import { closeFirstQuestion } from "./helpers/close-first-question";

async function openBlank(page: Page, exercises = 3) {
  await page.goto("/");
  await page.getByRole("button", { name: "Skip for now", exact: true }).click();
  await page.getByRole("button", { name: /^(?:Blank workout|Start my first workout)$/ }).click();
  await closeFirstQuestion(page);
  for (let i = 1; i < exercises; i += 1) {
    await page.getByRole("button", { name: "Add exercise", exact: true }).click();
    await page.getByRole("button", { name: /Blank exercise/i }).click();
  }
  await page.evaluate(() => window.scrollTo(0, 0));
}

test("v193: typing a weight or a note never changes the bar at the top", async ({ page }) => {
  await openBlank(page);
  await page.evaluate(() => {
    const header = document.querySelector(".workout-header")!;
    const seen = new Set<string>([`${header.textContent}|${header.getBoundingClientRect().height}`]);
    new MutationObserver(() => seen.add(`${header.textContent}|${header.getBoundingClientRect().height}`)).observe(header, { childList: true, characterData: true, subtree: true, attributes: true });
    (window as unknown as { headerLooks: Set<string> }).headerLooks = seen;
  });
  await page.locator('input[aria-label*="actual weight"]').first().click();
  await page.keyboard.type("185", { delay: 60 });
  await page.locator(".session-personal-notes summary").click();
  await page.getByLabel("Your session notes").click();
  await page.keyboard.type("Felt good today", { delay: 30 });
  await expect(page.getByLabel("Your session notes")).toHaveValue("Felt good today");
  const looks = await page.evaluate(() => [...(window as unknown as { headerLooks: Set<string> }).headerLooks]);
  expect(looks).toHaveLength(1);
});

test("v193: tapping a low field lifts the workout, keeps the bar still, and stays put afterwards", async ({ page }) => {
  await openBlank(page);
  const field = page.locator(".exercise-card").first().locator('input[aria-label*="actual reps"]').nth(2);
  const before = await field.evaluate((node) => node.getBoundingClientRect().top);
  expect(before).toBeGreaterThan(494);
  await field.tap();
  await expect(field).toBeFocused();
  await expect.poll(() => field.evaluate((node) => node.getBoundingClientRect().bottom)).toBeLessThan(480);
  const lifted = await page.evaluate(() => ({ scroll: window.scrollY, bar: document.querySelector(".workout-header")!.getBoundingClientRect().top }));
  expect(lifted).toEqual({ scroll: 0, bar: 0 });
  await page.keyboard.type("8");
  await expect(field).toHaveValue("8");
  await page.waitForTimeout(300);
  const typed = await field.evaluate((node) => node.getBoundingClientRect().top);
  await field.evaluate((node) => (node as HTMLElement).blur());
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(0);
  const after = await field.evaluate((node) => ({ top: node.getBoundingClientRect().top, lift: getComputedStyle(node.closest(".workout-main")!).transform }));
  expect(Math.abs(after.top - typed)).toBeLessThanOrEqual(1);
  expect(after.lift).toBe("none");
});

test("v193: with the keyboard open, exercise search stays on screen and shows its best matches first", async ({ page }) => {
  await openBlank(page, 1);
  await page.getByRole("button", { name: "Add exercise", exact: true }).click();
  const picker = page.getByRole("dialog", { name: "Add exercise" });
  await picker.getByRole("tab", { name: "All" }).click();
  const row = picker.locator(".picker-row").first();
  await expect(row).toBeVisible();
  const list = row.locator("xpath=ancestor::div[contains(@class,'overflow-y-auto')][1]");
  await list.evaluate((node) => node.scrollTo(0, 1500));
  await page.evaluate(() => document.documentElement.style.setProperty("--kb-inset", "380px"));
  const search = picker.getByLabel("Search exercises and activities");
  // The tap focuses the box itself, without letting the page slide behind the sheet.
  await page.evaluate(() => {
    const focus = HTMLElement.prototype.focus;
    HTMLElement.prototype.focus = function (options) { document.documentElement.dataset.focusedWithoutSlide = String(options?.preventScroll === true); focus.call(this, options); };
  });
  await search.tap();
  await expect(search).toBeFocused();
  await expect(page.locator("html")).toHaveAttribute("data-focused-without-slide", "true");
  await page.keyboard.type("press");
  await expect(row).toContainText(/press/i);
  // The sheet slides into place, so wait for it before measuring.
  await expect.poll(() => picker.evaluate((node) => node.getBoundingClientRect().bottom)).toBeLessThanOrEqual(494);
  const view = await page.evaluate(() => {
    const top = (selector: string) => document.querySelector(selector)!.getBoundingClientRect();
    return { sheet: top(".picker-sheet").top, search: top(".picker-sheet input").top, first: top(".picker-row").top, firstEnd: top(".picker-row").bottom };
  });
  expect(view.sheet).toBeGreaterThanOrEqual(0);
  expect(view.search).toBeGreaterThan(view.sheet);
  expect(view.first).toBeGreaterThan(view.search);
  expect(view.firstEnd).toBeLessThan(494);
});

test("v193: exercise history says what was done, without mentioning the plan", async ({ page }) => {
  const workout = makeSeedWorkout("Push day", 3);
  workout.exercises.forEach((exercise) => exercise.sets.forEach((set) => Object.assign(set, { completed: true, completedAsPlanned: true })));
  await page.goto("/");
  await seedTrainingState(page, makeSeedState([workout]));
  await page.reload();
  await page.getByRole("tab", { name: "Progress" }).click();
  await page.getByRole("tab", { name: /Lifts/ }).click();
  await page.getByRole("button", { name: /^View .* history$/ }).click();
  const history = page.getByRole("dialog");
  await expect(history.getByRole("listitem").first()).toContainText("×");
  await expect(history).not.toContainText(/prescribed/i);
});

test("v193: Intervals keeps its own name after Treadmill", async ({ page }) => {
  await page.goto("/");
  await seedTrainingState(page, makeSeedState([makeSeedWorkout("Earlier session", 3)]));
  await page.reload();
  await page.getByRole("button", { name: "Log something else" }).first().click();
  await page.getByRole("dialog").getByRole("button", { name: "Run", exact: true }).click();
  const title = page.locator(".workout-header h1");
  await page.getByRole("button", { name: "Treadmill", exact: true }).click();
  await expect(title).toHaveText("Treadmill run");
  await page.getByRole("button", { name: "Intervals", exact: true }).click();
  await expect(title).toHaveText("Interval run");
  await page.getByRole("button", { name: "Treadmill", exact: true }).click();
  await expect(title).toHaveText("Treadmill run");
  await page.getByRole("button", { name: "Outside", exact: true }).click();
  await expect(title).toHaveText("Run");
});
