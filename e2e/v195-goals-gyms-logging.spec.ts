import { expect, test, type Page } from "@playwright/test";
import { makeSeedState, makeSeedWorkout, seedTrainingState } from "./helpers/seed-training-state";
import { closeFirstQuestion } from "./helpers/close-first-question";

const noOverflow = async (page: Page) => expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
const tab = (page: Page, name: string) => page.locator(".mobile-nav").getByRole("tab", { name, exact: true }).click();
async function seed(page: Page, extra: Record<string, unknown> = {}) {
  await page.goto("/");
  await seedTrainingState(page, { ...makeSeedState([makeSeedWorkout("Earlier session", 3)]), ...extra });
  await page.reload();
}
async function blankWith(page: Page, exercise: string) {
  await page.getByRole("button", { name: /^Log something/ }).click();
  await page.locator(".log-choices").getByRole("button", { name: "Blank workout" }).click();
  await closeFirstQuestion(page);
  await page.getByRole("button", { name: "Add exercise" }).first().click();
  await page.getByLabel("Search exercises and activities").fill(exercise);
  await page.locator(".picker-row-main").first().click();
}

test("v195: goals show how close they are, and unclear ones stay plain", async ({ page }) => {
  await seed(page, { goals: ["Train 7 days a week", "Feel strong"] });
  await tab(page, "Settings");
  await page.getByRole("button", { name: /^Goals and dates/ }).click();
  await expect(page.locator(".goal-list li").nth(0)).toContainText(/This week: \d of 7/);
  await expect(page.locator(".goal-list li").nth(1).locator(".goal-progress")).toHaveCount(0);
  await noOverflow(page);
});

test("v195: a saved gym fills in equipment for the summary and stays after a reload", async ({ page }) => {
  await seed(page);
  await tab(page, "Coach");
  await page.getByRole("button", { name: "Add a gym" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Name").fill("Hotel");
  await dialog.getByRole("button", { name: "Dumbbells" }).click();
  await dialog.getByLabel("Anything else?").fill("Mats, up to 50 lb");
  await dialog.getByRole("button", { name: "Save gym" }).click();
  await expect(page.getByRole("button", { name: "Hotel", exact: true })).toHaveAttribute("aria-pressed", "true");
  await page.waitForTimeout(700);
  await page.reload();
  await tab(page, "Coach");
  await page.locator(".coach-change > summary").click();
  await page.getByRole("button", { name: "All options" }).click();
  await expect(page.getByRole("dialog").getByLabel("Equipment")).toHaveValue("Hotel: Dumbbells, Mats, up to 50 lb");
  await noOverflow(page);
});

test("v195: bodyweight moves have no weight box until weight is added, and a ladder can be undone", async ({ page }) => {
  await seed(page);
  await blankWith(page, "pull-up");
  await expect(page.locator(".set-row").first().locator("input")).toHaveCount(1);
  await page.locator(".exercise-header-actions button[aria-haspopup=menu]").click();
  await page.getByRole("menuitem", { name: "Rep ladder" }).click();
  await page.getByLabel("Stop at").fill("4");
  await expect(page.locator(".ladder-preview")).toContainText("4 sets, 10 reps in all");
  await page.getByRole("button", { name: "Add ladder" }).click();
  await expect(page.locator(".set-row")).toHaveCount(4);
  await page.locator("button.set-check").first().click();
  await page.getByRole("button", { name: "Undo", exact: true }).click();
  await expect(page.locator(".set-row")).toHaveCount(4); // the finished rung and the three old sets
  await expect(page.locator("button.set-check.complete")).toHaveCount(1);
  await page.locator(".set-number").nth(1).click();
  await page.getByRole("menuitem", { name: "Add weight" }).click();
  const weight = page.locator(".set-row").nth(1).locator("input").first();
  // The menu holds the focus until it has closed; then the cursor is in the new box.
  await expect(page.getByRole("menu")).toHaveCount(0);
  await expect(weight).toBeFocused();
  await weight.fill("25");
  await weight.blur();
  await expect(page.locator(".set-table-heading")).toContainText("Weight");
  await weight.fill("");
  await weight.blur();
  await expect(weight).toHaveAttribute("placeholder", "BW");
  await noOverflow(page);
});

test("v195: something can be just ticked off, and finished exercises close to one short row", async ({ page }) => {
  await seed(page);
  await blankWith(page, "push-up");
  await page.getByRole("button", { name: "Add activity" }).first().click();
  await page.getByRole("button", { name: /Search or create/ }).click();
  await page.getByRole("tab", { name: "Create" }).click();
  await page.getByLabel("Custom exercise name").fill("Cold plunge");
  await page.getByRole("button", { name: "Nothing, just tick it off" }).click();
  await page.getByRole("button", { name: /Save & add/ }).click();
  await page.getByRole("button", { name: "Complete Cold plunge" }).click();
  await expect(page.getByRole("button", { name: "Mark Cold plunge not done" })).toHaveAttribute("aria-pressed", "true");
  for (const reps of await page.locator(".set-row input").all()) await reps.fill("10");
  for (let count = await page.locator("button.set-check").count(); count > 0; count--) await page.locator("button.set-check:not(.complete)").first().click();
  const closed = page.locator(".completed-block");
  await expect(closed).toContainText("3/3");
  expect((await closed.boundingBox())!.height).toBeLessThan(66);
  await closed.click();
  await expect(page.locator(".set-row")).toHaveCount(3);
  await noOverflow(page);
});
