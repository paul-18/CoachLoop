import { expect, test, type Page } from "@playwright/test";
import { makeSeedState, makeSeedWorkout, seedTrainingState } from "./helpers/seed-training-state";
import { closeFirstQuestion } from "./helpers/close-first-question";

const SHOTS = process.env.SHOTS;
const shot = async (page: Page, name: string) => { if (SHOTS) await page.screenshot({ path: `${SHOTS}/${name}-${page.viewportSize()!.width}.png` }); };
/** No sideways scrolling on the small phone, sideways, on a laptop, and back at the iPhone 17 size. */
const noOverflow = async (page: Page) => {
  const own = page.viewportSize()!;
  for (const size of [{ width: 390, height: 844 }, { width: 874, height: 402 }, { width: 1280, height: 800 }, own]) {
    await page.setViewportSize(size);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), `${size.width}px`).toBeLessThanOrEqual(0);
  }
};

/** One finished workout and one open one, with one of its two sets done. */
async function withOpenWorkout(page: Page) {
  // The day on this phone: in the evening the UTC date is already tomorrow.
  const clock = new Date(), today = new Date(clock.getTime() - clock.getTimezoneOffset() * 60_000).toISOString().slice(0, 10);
  const now = clock.toISOString(), seeded = makeSeedWorkout("Leg day", 2, "Barbell Back Squat"), set = seeded.exercises[0]!.sets[0]!;
  const open = {
    ...seeded, status: "active", completedAt: null, startedAt: now, updatedAt: now, date: today,
    exercises: [{ ...seeded.exercises[0]!, sets: [set, { ...set, id: "second", completed: false, actualReps: "", actualWeight: null }] }],
  };
  await page.goto("/");
  await seedTrainingState(page, { ...makeSeedState([makeSeedWorkout("Push day", 1)]), workouts: [open, makeSeedWorkout("Push day", 1)] as never, activeWorkoutId: open.id } as never);
  await page.reload();
  await expect(page.locator(".active-workout-card")).toBeVisible();
}
const finish = async (page: Page) => {
  await page.locator(".active-workout-card").click();
  await page.getByRole("button", { name: /^Finish workout/ }).first().click();
  await page.getByRole("alertdialog").getByRole("button", { name: /^(Finish workout|Save unusual entry)/ }).click();
  await expect(page.getByText("Session saved")).toBeVisible();
};
const undo = (page: Page) => page.getByRole("button", { name: "Undo and keep training" });
const tab = (page: Page, name: string) => page.locator(".mobile-nav").getByRole("tab", { name, exact: true }).click();

test("v213: Undo after finishing opens the same workout with the same ticks", async ({ page }) => {
  await withOpenWorkout(page);
  await finish(page);
  await expect(undo(page)).toBeInViewport();
  expect((await undo(page).boundingBox())!.height).toBeGreaterThanOrEqual(44);
  await noOverflow(page);
  await shot(page, "undo");
  await undo(page).click();
  await expect(page.locator(".workout-header")).toContainText("Leg day");
  await expect(page.locator(".workout-header")).toContainText("1/2 sets");
  // It is really open again, also after a reload, and can be finished once more.
  await page.reload();
  await expect(page.locator(".active-workout-card")).toContainText("Leg day");
  await finish(page);
  await expect(page.locator(".history-card")).toHaveCount(2);
});

test("v213: Undo goes away once another workout is open", async ({ page }) => {
  await withOpenWorkout(page);
  await finish(page);
  await tab(page, "Today");
  await page.getByRole("button", { name: "Log something else" }).click();
  await page.getByRole("button", { name: /^Blank workout/ }).click();
  await closeFirstQuestion(page);
  await page.getByRole("button", { name: "Back to today" }).click();
  await tab(page, "History");
  await expect(undo(page)).toHaveCount(0);
});

test("v213: Use only the backup names the open workout it would remove", async ({ page }) => {
  await withOpenWorkout(page);
  await tab(page, "Settings");
  await page.getByRole("button", { name: "Backup and restore", exact: true }).click();
  await page.getByLabel("Choose a backup to restore").setInputFiles({ name: "backup.json", mimeType: "application/json", buffer: Buffer.from(JSON.stringify(makeSeedState([makeSeedWorkout("Push day", 1)]))) });
  const dialog = page.getByRole("dialog", { name: "Review backup restore" });
  await expect(dialog.getByText(/is still open/)).toHaveCount(0);
  await dialog.getByRole("button", { name: "Use only the backup" }).click();
  await expect(dialog.getByRole("alert")).toContainText("“Leg day” is still open and is not in this backup, so it will be removed.");
  await noOverflow(page);
  await shot(page, "restore");
  await dialog.getByRole("button", { name: "Combine both" }).click();
  await expect(dialog.getByText(/is still open/)).toHaveCount(0);
});

const paste = async (page: Page, text: string) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Skip for now", exact: true }).click();
  await page.getByRole("button", { name: /Import workout/ }).click();
  await page.getByLabel("FITLOG workout text").fill(text);
  return page.getByRole("dialog", { name: "Paste your plan" });
};
const block = (name: string, day: number, body: string, end = "[/FITLOG]") => `[FITLOG:3]\nWORKOUT|${name}|2030-01-0${day}\n${body}\n${end}`;
const lift = "EXERCISE|Barbell Row\nSET|5|100 lb total|";

test("v213: a pasted week shows how long and how far each run is, and warns about odd numbers", async ({ page }) => {
  const dialog = await paste(page, [
    block("Long run", 1, "CARDIO|Long run\nTYPE|run\nMODE|summary\nDURATION|300\nDISTANCE|50"),
    block("Row", 2, "EXERCISE|Leg Press\nSET|5|1.000 lb total|\nREST|2"),
  ].join("\n\n"));
  await expect(dialog.getByText("Long run · 50 km · 300 min")).toBeVisible();
  await expect(dialog.getByText(/1\.000 lb total is read as 1 lb/)).toBeVisible();
  await expect(dialog.getByText(/rest is read as 2 seconds/)).toBeVisible();
  await noOverflow(page);
  await dialog.getByText("Long run · 50 km · 300 min").scrollIntoViewIfNeeded();
  await shot(page, "paste-week");
});

test("v213: a cut-off paste says which workout", async ({ page }) => {
  const dialog = await paste(page, `${block("Push", 1, lift, "")}\n${block("Pull", 2, lift)}`);
  await expect(dialog.getByText(/Workout 1 \(Push\) is cut off/)).toBeVisible();
  await expect(dialog.getByText(/exactly one/)).toHaveCount(0);
  await noOverflow(page);
  await shot(page, "paste-cut");
});
