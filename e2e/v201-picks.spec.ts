import { expect, test, type Page } from "@playwright/test";
import { openHyrox } from "./helpers/open-hyrox";
import { closeFirstQuestion } from "./helpers/close-first-question";
import { makeSeedState, makeSeedWorkout, seedTrainingState } from "./helpers/seed-training-state";

const noOverflow = async (page: Page) => expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
async function seed(page: Page, workouts: unknown[]) {
  await page.goto("/");
  await seedTrainingState(page, makeSeedState(workouts as Parameters<typeof makeSeedState>[0]));
  await page.reload();
}

async function openImport(page: Page) {
  await page.getByRole("button", { name: "Log something else" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Import workout" }).click();
}

test("v201: a blank workout asks what you do first and brings your last sets", async ({ page }) => {
  await seed(page, [makeSeedWorkout("Push Day", 3, "Barbell Bench Press")]);
  await page.getByRole("button", { name: "Blank workout", exact: true }).click();
  const first = page.getByRole("dialog", { name: "What are you doing first?" });
  await expect(first).toContainText("Your last weights come with it.");
  await expect(first.getByRole("textbox").first()).not.toBeFocused();
  await first.getByRole("button", { name: /^Barbell Bench Press/ }).first().click();
  await expect(first).toHaveCount(0);
  await expect(page.locator("[id^=weight-]").first()).toHaveAttribute("placeholder", /\d/);
  await noOverflow(page);
});

test("v201: a weight typed once fills the next sets in grey, and a tick keeps it", async ({ page }) => {
  await seed(page, [makeSeedWorkout("Push Day", 3, "Barbell Bench Press")]);
  await page.getByRole("button", { name: "Blank workout", exact: true }).click();
  const first = page.getByRole("dialog", { name: "What are you doing first?" });
  await first.getByRole("textbox").first().fill("Dumbbell Hammer Curl");
  await first.getByRole("button", { name: /Hammer Curl/ }).first().click();
  await expect(page.getByText("lb each", { exact: true })).toBeVisible();
  const weights = page.locator("[id^=weight-]"), reps = page.locator("[id^=reps-]");
  await weights.first().fill("20");
  await reps.first().fill("12");
  await expect(weights.nth(2)).toHaveAttribute("placeholder", "20");
  await expect(reps.nth(1)).toHaveAttribute("placeholder", "12");
  await expect(page.getByText(/Grey numbers come from the set above/)).toBeVisible();
  await page.locator(".set-check").nth(1).click();
  await expect(weights.nth(1)).toHaveValue("20");
  await expect(reps.nth(1)).toHaveValue("12");
  await expect(weights.nth(2)).toHaveValue("");
  await noOverflow(page);
});

test("v201: a CrossFit FITLOG from a photo opens filled in and is done in two taps", async ({ page }) => {
  await seed(page, [makeSeedWorkout("Push Day", 3, "Barbell Bench Press")]);
  await openImport(page);
  const dialog = page.getByRole("dialog", { name: "Paste your plan" });
  await expect(dialog.getByRole("button", { name: /Got a photo of a workout/ })).toBeVisible();
  await dialog.getByRole("textbox").fill("[FITLOG:3]\nWORKOUT|Cindy|2030-01-01\nCARDIO|Cindy\nTYPE|crossfit\nWOD|20 min AMRAP: 5 pull-ups, 10 push-ups, 15 air squats\n[/FITLOG]");
  await expect(dialog.getByText("Valid FITLOG")).toBeVisible();
  await dialog.getByRole("button", { name: "Start workout" }).click();
  await expect(page.getByRole("button", { name: "AMRAP", exact: true })).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByLabel(/^Moves/)).toHaveValue("5 pull-ups\n10 push-ups\n15 air squats");
  await noOverflow(page);
  await page.getByRole("button", { name: "I already did this" }).click();
  await page.getByRole("button", { name: "Save CrossFit" }).click();
  await expect(page.locator(".mobile-nav")).toBeVisible();
});

test("v201: a plan in normal words offers a request for the AI instead of an error", async ({ page }) => {
  await seed(page, [makeSeedWorkout("Push Day", 3, "Barbell Bench Press")]);
  await openImport(page);
  const dialog = page.getByRole("dialog", { name: "Paste your plan" });
  await dialog.getByRole("textbox").first().fill("Monday: squats 3 sets of 8 at 135, bench 3x8, then a 20 min run");
  await expect(dialog.getByText("This is written in normal words")).toBeVisible();
  await expect(dialog.getByRole("button", { name: "Copy it for my AI chat" })).toBeVisible();
  await expect(dialog.locator(".border-red-400\\/20")).toHaveCount(0);
  await dialog.getByRole("textbox").first().fill("[FITLOG:3]\nWORKOUT|A|2030-01-01\n");
  await expect(dialog.getByText("This is written in normal words")).toHaveCount(0);
  await noOverflow(page);
});

test("v201: an empty phone just restores; a phone with a log is asked", async ({ page }) => {
  await page.goto("/");
  const backup = { name: "backup.json", mimeType: "application/json", buffer: Buffer.from(JSON.stringify(makeSeedState([makeSeedWorkout("Push Day", 3, "Barbell Bench Press")]))) };
  await page.locator(".mobile-nav").getByRole("tab", { name: "Settings", exact: true }).click();
  await page.getByRole("button", { name: "Backup and restore", exact: true }).click();
  await expect(page.getByRole("button", { name: "Save a backup" })).toHaveCount(1);
  await page.getByLabel("Choose a backup to restore").setInputFiles(backup);
  const simple = page.getByRole("dialog", { name: "Restore this backup?" });
  await expect(simple).toContainText("1 workout");
  await expect(simple.getByRole("group", { name: "Restore method" })).toHaveCount(0);
  await simple.getByRole("button", { name: "Restore", exact: true }).click();
  await expect(simple).toHaveCount(0);
  await page.getByLabel("Choose a backup to restore").setInputFiles(backup);
  await expect(page.getByRole("dialog", { name: "Review backup restore" }).getByRole("group", { name: "Restore method" })).toBeVisible();
});

test("v201: closing the first question leaves a normal empty workout", async ({ page }) => {
  await seed(page, [makeSeedWorkout("Push Day", 3, "Barbell Bench Press")]);
  await page.getByRole("button", { name: "Blank workout", exact: true }).click();
  await closeFirstQuestion(page);
  await expect(page.locator(".set-check")).toHaveCount(3);
});

const editFirst = async (page: Page) => {
  const edit = page.getByRole("button", { name: "Edit", exact: true });
  const card = page.locator(".history-card").first();
  await expect(card).toBeVisible();
  if (!await edit.count()) await card.getByRole("button").first().click();
  await edit.first().click();
};
const openRun = async (page: Page) => {
  await page.getByRole("button", { name: "Log something else" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Run", exact: true }).click();
  // Nobody can press Back before the screen is there.
  await expect(page.getByLabel("Distance (km)")).toBeVisible();
};

test("v201: a run opened by mistake leaves nothing, a typed one asks, and History opens the same screen", async ({ page }) => {
  await seed(page, [makeSeedWorkout("Push Day", 3, "Barbell Bench Press")]);
  await openRun(page);
  await page.goBack();
  await expect(page.locator(".mobile-nav")).toBeVisible();
  await expect(page.locator(".active-workout-card")).toHaveCount(0);
  await openRun(page);
  await page.getByLabel("Distance (km)").fill("5.2");
  await page.getByLabel("Minutes").fill("27");
  await page.getByLabel("Seconds").fill("30");
  await expect(page.getByText("5:17 per km")).toBeVisible();
  await page.getByRole("button", { name: "Hard", exact: true }).click();
  await noOverflow(page);
  await page.getByRole("button", { name: "Back to today" }).click();
  await page.getByRole("button", { name: "Go back to it" }).click();
  await page.getByRole("button", { name: "Save run" }).click();
  await editFirst(page);
  await expect(page.getByLabel("Seconds")).toHaveValue("30");
  await page.getByLabel("Seconds").fill("45");
  await page.getByRole("button", { name: "Back to History" }).click();
  await page.getByRole("alertdialog", { name: "Leave without saving?" }).getByRole("button", { name: "Leave", exact: true }).click();
  await expect(page.locator(".mobile-nav")).toBeVisible();
  await editFirst(page);
  await expect(page.getByLabel("Seconds")).toHaveValue("30");
  await page.getByLabel("Seconds").fill("45");
  await page.getByRole("button", { name: "Save changes" }).click();
  await editFirst(page);
  await expect(page.getByLabel("Seconds")).toHaveValue("45");
});

test("v201: a planned run opens on the small screen and is done in one tap", async ({ page }) => {
  await seed(page, [makeSeedWorkout("Push Day", 3, "Barbell Bench Press")]);
  await openImport(page);
  await page.getByRole("dialog", { name: "Paste your plan" }).getByRole("textbox").fill("[FITLOG:3]\nWORKOUT|Easy run|2030-01-01\nCARDIO|Easy run\nTYPE|run\nMODE|summary\nDURATION|30\nDISTANCE|5\n[/FITLOG]");
  await page.getByRole("button", { name: "Start workout" }).click();
  await expect(page.getByText("Plan: 30 min · 5 km")).toBeVisible();
  await page.getByRole("button", { name: "Done as planned" }).click();
  await expect(page.getByRole("region", { name: "Session complete summary" })).toContainText("30 min");
});

test("v201: a set takes the same five words, and an exact number", async ({ page }) => {
  await seed(page, [makeSeedWorkout("Push Day", 3, "Barbell Bench Press")]);
  await page.getByRole("button", { name: "Blank workout", exact: true }).click();
  await closeFirstQuestion(page);
  await page.locator(".optional-effort summary").click();
  await page.getByRole("button", { name: /^How hard was Set 1/ }).click();
  const sheet = page.getByRole("dialog", { name: "How hard was it?" });
  await expect(sheet.getByRole("button")).toHaveCount(6);
  await sheet.getByRole("button", { name: /Very hard/ }).click();
  await expect(sheet).toHaveCount(0);
  await expect(page.getByRole("button", { name: "How hard was Set 1? Very hard" })).toContainText("RPE 9");
  await noOverflow(page);
});

test("v201: a HYROX race shows one big clock, what is next, and keeps the rest in a menu", async ({ page }) => {
  await page.setViewportSize({ width: 402, height: 874 });
  await seed(page, [makeSeedWorkout("Push Day", 3, "Barbell Bench Press")]);
  await openHyrox(page);
  await page.getByRole("dialog").getByRole("button", { name: "Open session" }).click();
  await expect(page.locator(".hyrox-count")).toHaveText("1 of 16");
  await page.getByRole("button", { name: "Start timer" }).click();
  await page.waitForTimeout(900);
  await page.getByRole("button", { name: "Done, next" }).click();
  await expect(page.locator(".hyrox-count")).toHaveText("2 of 16");
  await expect(page.locator(".hyrox-splits")).toContainText("Run 1");
  await expect(page.locator(".hyrox-splits")).toContainText("Next: Run 2");
  expect(await page.locator(".hyrox-clock").evaluate((element) => parseFloat(getComputedStyle(element).fontSize))).toBeGreaterThan(80);
  await expect(page.getByText("Discard session")).toHaveCount(0);
  await page.getByRole("button", { name: "Session options" }).click();
  const menu = page.getByRole("dialog", { name: "This session" });
  await menu.getByLabel("HYROX session notes").fill("Turf was slow");
  await expect(menu.getByRole("button", { name: "Discard session" })).toBeVisible();
  await menu.getByRole("button", { name: "Stop here and save" }).click();
  await page.getByRole("button", { name: "Save partial session" }).click();
  await expect(page.locator(".hyrox-controls")).toBeHidden();
  await noOverflow(page);
});

test("v201: Coach copies a plan request or only the results with the same button", async ({ page }) => {
  await seed(page, [makeSeedWorkout("Push Day", 3, "Barbell Bench Press")]);
  await page.locator(".mobile-nav").getByRole("tab", { name: "Coach", exact: true }).click();
  await expect(page.getByRole("button", { name: "Copy for AI" })).toHaveCount(1);
  await page.locator(".coach-change > summary").click();
  await page.getByText("Preview exact text", { exact: true }).click();
  await expect(page.locator(".coach-change pre")).toContainText("FITLOG");
  await page.getByRole("button", { name: "Talk about my results" }).click();
  await expect(page.getByRole("group", { name: "How much?" })).toBeVisible();
  await page.getByLabel("Anything to add for your AI").fill("Was this too heavy?");
  await expect(page.locator(".coach-change pre")).toContainText("Barbell Bench Press");
  await expect(page.locator(".coach-change pre")).toContainText("Was this too heavy?");
  await expect(page.locator(".coach-change pre")).not.toContainText("FITLOG|");
  await noOverflow(page);
});

test("v201: a date is added, changed and removed in one short list, and a hidden button can still be found", async ({ page }) => {
  await seed(page, [makeSeedWorkout("Push Day", 3, "Barbell Bench Press")]);
  await page.locator(".mobile-nav").getByRole("tab", { name: "Settings", exact: true }).click();
  await page.locator("#settings-goals").click();
  await page.getByRole("button", { name: "Add an event, trip or time off" }).click();
  await page.getByRole("dialog").getByLabel("Name").fill("Fun run");
  await expect(page.getByRole("dialog").getByLabel("Name")).toHaveCSS("font-size", "16px");
  await page.getByRole("dialog").getByRole("button", { name: "Save" }).click();
  const row = page.locator("#settings-dates .date-row");
  await expect(row).toContainText("today");
  await row.click();
  await page.getByRole("dialog").getByRole("button", { name: "Remove Fun run" }).click();
  await expect(row).toHaveCount(0);
  await page.getByRole("button", { name: "Undo", exact: true }).click();
  await expect(row).toHaveCount(1);
  await noOverflow(page);

  await page.locator(".settings-back").click();
  await page.locator("#settings-visible").click();
  await page.getByRole("button", { name: "Hide one" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Soccer" }).click();
  await page.locator(".mobile-nav").getByRole("tab", { name: "Today", exact: true }).click();
  await page.getByRole("button", { name: "Log something else" }).click();
  await expect(page.locator(".activity-tile", { hasText: "Soccer" })).toHaveCount(0);
  await page.getByRole("button", { name: "Show hidden (1)" }).click();
  await expect(page.locator(".activity-tile", { hasText: "Soccer" })).toHaveCount(1);
});

async function blankWith(page: Page, name: string, pick: RegExp) {
  await seed(page, [makeSeedWorkout("Push Day", 3, "Barbell Bench Press")]);
  await page.getByRole("button", { name: "Blank workout", exact: true }).click();
  const first = page.getByRole("dialog", { name: "What are you doing first?" });
  await first.getByRole("textbox").first().fill(name);
  await first.getByRole("button", { name: pick }).first().click();
}

test("v201: a plank counts down, saves the time and starts the rest", async ({ page }) => {
  await blankWith(page, "Plank", /^Plank/);
  const reps = page.locator("[id^=reps-]");
  await reps.first().fill("2");
  await reps.first().blur();
  await page.getByRole("button", { name: /^Start the timer for Plank.*2 sec/ }).click();
  const timer = page.getByRole("group", { name: /^Timer for Plank/ });
  await expect(timer).toContainText("Get ready");
  await noOverflow(page);
  await expect(timer.getByRole("status")).toHaveText("Hold", { timeout: 8000 });
  await expect(reps.first()).toHaveValue("2 sec");
  await expect(page.locator("button.set-check.complete")).toHaveCount(1, { timeout: 6000 });
  // The next set offers its own timer with the same time, and Stop keeps what was held.
  await page.getByRole("button", { name: /^Start the timer for Plank.*2 sec/ }).click();
  await expect(page.locator(".hold-timer")).toBeVisible();
  await page.locator(".hold-timer").getByRole("button", { name: "Cancel" }).click();
  await expect(page.locator("button.set-check.complete")).toHaveCount(1);
});

test("v201: pull-ups can be logged with help instead of weight", async ({ page }) => {
  await blankWith(page, "Pull-Up", /^Pull-?Up/i);
  await page.locator(".set-number").first().click();
  await page.getByRole("menuitem", { name: "Add help (machine or band)" }).click();
  await expect(page.locator(".set-table-heading")).toContainText("Help (lb)");
  const help = page.getByLabel(/actual help in pounds, taken off you/);
  await help.first().fill("40");
  await page.locator("[id^=reps-]").first().fill("8");
  await page.locator("button.set-check").first().click();
  await expect(page.locator("button.set-check.complete")).toHaveCount(1);
  await expect(help.nth(1)).toHaveAttribute("placeholder", "40");
  await noOverflow(page);
  await page.locator("button.set-check").nth(1).click();
  await expect(help.nth(1)).toHaveValue("40");
  const saved = await page.evaluate(() => new Promise<string>((resolve, reject) => {
    const open = indexedDB.open("coach-loop", 4);
    open.onerror = () => reject(open.error);
    open.onsuccess = () => { const get = open.result.transaction("app").objectStore("app").get("training-state"); get.onsuccess = () => { open.result.close(); resolve(JSON.stringify(get.result)); }; };
  }));
  expect(saved.match(/"weightMode":"assisted"/g)?.length).toBeGreaterThanOrEqual(2);
});

test("v201: a plank once logged as plain reps still gets a timer that counts up", async ({ page }) => {
  await seed(page, [makeSeedWorkout("Core", 3, "Plank")]);
  await page.getByRole("button", { name: "Blank workout", exact: true }).click();
  const first = page.getByRole("dialog", { name: "What are you doing first?" });
  await first.getByRole("button", { name: /^Plank/ }).first().click();
  await page.getByRole("button", { name: /^Start the timer for Plank/ }).click();
  const timer = page.locator(".hold-timer");
  await expect(timer.locator(".hold-clock")).toHaveText("2", { timeout: 9000 });
  await expect(timer.getByRole("status")).toHaveText("Hold", { timeout: 8000 });
  await expect(timer.locator(".hold-clock")).toHaveText("2", { timeout: 8000 });
  await timer.getByRole("button", { name: "Stop and save" }).click();
  // One set, so the exercise closes to a short row that says what was held.
  await expect(page.locator("main")).toContainText(/[23] sec/);
});
