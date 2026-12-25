import { expect, test, type Page } from "@playwright/test";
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
