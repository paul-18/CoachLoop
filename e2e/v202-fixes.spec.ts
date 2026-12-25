import { expect, test, type Page } from "@playwright/test";
import { makeSeedState, makeSeedWorkout, seedTrainingState } from "./helpers/seed-training-state";

const stamp = "2026-11-25T12:00:00.000Z";
const activity = (changes: Record<string, unknown>) => ({
  id: "act-1", name: "Tennis", activityType: "other", plannedDurationMin: null, actualDurationMin: 60, plannedDistanceKm: null, actualDistanceKm: null,
  ruckLoad: null, ruckLoadUnit: "lb", averageHr: null, elevationM: null, pace: "", intensity: "", intervals: "", mobilityMoves: [], effort: "", notes: "", coachNotes: "",
  completed: true, completedAsPlanned: false, skipped: false, updatedAt: stamp, ...changes,
});
async function openFromHistory(page: Page, cardio: ReturnType<typeof activity>) {
  const workout = { ...makeSeedWorkout(`${cardio.name} session`, 1), exercises: [], cardio: [cardio], blockOrder: [{ type: "activity", id: cardio.id }] };
  await page.goto("/");
  await seedTrainingState(page, makeSeedState([workout] as unknown as Parameters<typeof makeSeedState>[0]));
  await page.reload();
  await page.locator(".mobile-nav").getByRole("tab", { name: "History", exact: true }).click();
  const edit = page.getByRole("button", { name: "Edit", exact: true });
  await expect(page.locator(".history-card").first()).toBeVisible();
  if (!await edit.count()) await page.locator(".history-card").first().getByRole("button").first().click();
  await edit.first().click();
}

test("v202: changing an old activity does not add a button for it", async ({ page }) => {
  await openFromHistory(page, activity({}));
  await expect(page.getByRole("checkbox", { name: /its own button/ })).not.toBeChecked();
  await page.getByLabel("Minutes").fill("30");
  await page.getByRole("button", { name: "Save changes" }).click();
  await page.locator(".mobile-nav").getByRole("tab", { name: "Today", exact: true }).click();
  await page.getByRole("button", { name: "Log something else" }).click();
  await expect(page.locator(".activity-tile", { hasText: "Run" })).toHaveCount(1);
  await expect(page.locator(".activity-tile", { hasText: "Tennis" })).toHaveCount(0);
});

test("v202: a CrossFit result saved without a time opens on the result, with Save", async ({ page }) => {
  await openFromHistory(page, activity({ name: "CrossFit", activityType: "circuit", loggingStyle: "routine", intervals: "20 min AMRAP: 5 pull-ups, 10 push-ups", roundsDone: 7, actualDurationMin: null }));
  await expect(page.getByLabel("Rounds done")).toHaveText("7");
  await expect(page.getByRole("button", { name: "Start clock" })).toHaveCount(0);
  await page.getByRole("button", { name: "One round more" }).click();
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(page.locator(".mobile-nav")).toBeVisible();
  await expect(page.locator(".history-card").first()).toContainText("8 rounds");
});

test("v202: a side plank has sets and the hold timer", async ({ page }) => {
  await page.goto("/");
  await seedTrainingState(page, makeSeedState([makeSeedWorkout("Push Day", 3)]));
  await page.reload();
  await page.getByRole("button", { name: "Blank workout", exact: true }).click();
  const first = page.getByRole("dialog", { name: "What are you doing first?" });
  await first.getByRole("textbox").first().fill("Side Plank");
  await first.getByRole("button", { name: /^Side Plank/ }).first().click();
  await expect(page.locator(".set-table-heading")).toContainText("Seconds");
  await expect(page.getByRole("button", { name: /^Start the timer for Side Plank/ })).toBeVisible();
});

test("v202: a pasted week counts activities as activities", async ({ page }) => {
  await page.goto("/");
  await seedTrainingState(page, makeSeedState([makeSeedWorkout("Push Day", 3)]));
  await page.reload();
  await page.getByRole("button", { name: "Log something else" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Import workout" }).click();
  const dialog = page.getByRole("dialog", { name: "Paste your plan" });
  await dialog.getByRole("textbox").fill("[FITLOG:3]\nWORKOUT|Lift|2030-01-01\nEXERCISE|Back Squat\nSET|5|185 lb total\nREST|120\n[/FITLOG]\n\n[FITLOG:3]\nWORKOUT|Board|2030-01-02\nCARDIO|Cindy\nTYPE|crossfit\nWOD|20 min AMRAP: 5 pull-ups\n[/FITLOG]");
  await expect(dialog.getByText("1 exercise · 1 set", { exact: true })).toBeVisible();
  await expect(dialog.getByText("1 activity", { exact: true })).toBeVisible();
  await expect(dialog.getByText("0 sets")).toHaveCount(0);
});
