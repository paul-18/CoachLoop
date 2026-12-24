import { expect, test, type Page } from "@playwright/test";
import { makeSeedState, makeSeedWorkout, seedTrainingState } from "./helpers/seed-training-state";

const readActivity = (page: Page) => page.evaluate(() => new Promise<{ status: string; activity: Record<string, unknown> & { segments?: { status: string }[] } }>((resolve, reject) => {
  const open = indexedDB.open("coach-loop", 4);
  open.onerror = () => reject(open.error);
  open.onsuccess = () => {
    const get = open.result.transaction("app").objectStore("app").get("training-state");
    get.onsuccess = () => { const workout = get.result.workouts.find((item: { cardio: unknown[] }) => item.cardio.length > 0); open.result.close(); resolve({ status: workout.status, activity: workout.cardio[0] }); };
  };
}));
async function openQuick(page: Page, name: string, unit: "lb" | "kg" = "lb") {
  const state = makeSeedState([makeSeedWorkout("Earlier session", 3)]);
  await page.goto("/");
  await seedTrainingState(page, { ...state, settings: { ...state.settings, defaultUnit: unit } });
  await page.reload();
  await page.getByRole("button", { name: "Log something else" }).first().click();
  await page.getByRole("dialog").getByRole("button", { name, exact: true }).click();
}

test("v192: Intervals stays on the Run screen, from the plan to the save", async ({ page }) => {
  await openQuick(page, "Run");
  await page.getByRole("button", { name: "Intervals", exact: true }).click();
  const card = page.getByRole("region", { name: /^Log (Interval run|Run)$/ });
  const setup = card.getByRole("group", { name: "Set up intervals" });
  await setup.getByRole("button", { name: "Less rounds" }).click();
  await setup.getByRole("button", { name: "Less rounds" }).click();
  await expect(card.getByText("How hard was it?")).toBeHidden();

  await page.clock.install({ time: new Date() });
  await setup.getByRole("button", { name: "Start run" }).click();
  const run = page.getByRole("dialog", { name: "Run" });
  await run.getByRole("button", { name: "Skip ahead" }).click();
  await run.getByRole("button", { name: "Close run screen" }).click();
  await expect(card.getByText("Stopped at interval 2 of 8")).toBeVisible();
  // A warm-up that was skipped is not a run.
  await card.getByRole("button", { name: "Save what I did" }).click();
  await expect(card.getByRole("alert")).toHaveText("Finish at least one interval before saving.");
  // A result exists, so nothing on this screen can throw the plan away.
  await expect(card.getByRole("group", { name: "Kind of run" })).toBeHidden();
  await expect(card.getByRole("button", { name: "Change intervals" })).toBeHidden();

  await card.getByRole("button", { name: "Continue run" }).click();
  for (let step = 0; step < 6; step += 1) {
    await page.clock.runFor(20_000);
    await run.getByRole("button", { name: /^(Done|Skip ahead)$/ }).click();
  }
  await run.getByRole("button", { name: "Finish run" }).click();
  await run.getByRole("button", { name: "Save run" }).click();
  await card.getByRole("button", { name: "Hard", exact: true }).click();
  await card.getByRole("button", { name: "Save run" }).click();
  await expect(card).toBeHidden();
  await page.clock.runFor(1000);
  const saved = await readActivity(page);
  expect(saved.status).toBe("completed");
  expect(saved.activity).toMatchObject({ activityType: "run", completed: true, effort: "8" });
  expect(saved.activity.segments).toHaveLength(8);
});

test("v192: a run that already happened, a change of plan, and stopping early are saved as they were", async ({ page }) => {
  await openQuick(page, "Run");
  const card = page.getByRole("region", { name: /^Log (Interval run|Run)$/ });
  await page.getByRole("button", { name: "Intervals", exact: true }).click();
  await card.getByRole("button", { name: "More rounds" }).click();
  await card.getByRole("button", { name: "I already ran this" }).click();
  await expect(card.getByText("All 14 intervals done")).toBeVisible();
  await expect(card.getByLabel("Total distance (km)")).toBeVisible();
  await card.getByRole("button", { name: "Change intervals" }).click();
  await expect(card.getByLabel("Rounds", { exact: true })).toHaveText("6");
  await card.getByRole("button", { name: "Outside" }).click();
  await expect(card.getByLabel("Distance (km)")).toBeVisible();

  await page.getByRole("button", { name: "Intervals", exact: true }).click();
  await card.getByRole("button", { name: "Start run" }).click();
  const run = page.getByRole("dialog", { name: "Run" });
  await run.getByRole("button", { name: "Skip ahead" }).click();
  await run.getByRole("button", { name: "Done", exact: true }).click();
  await run.getByRole("button", { name: "Close run screen" }).click();
  await card.getByRole("button", { name: "Save what I did" }).click();
  await expect(card).toBeHidden();
  await expect.poll(async () => (await readActivity(page)).status).toBe("completed");
  const { activity } = await readActivity(page);
  expect(activity.completedAsPlanned).toBe(false);
  expect(activity.segments!.filter((segment) => segment.status === "skipped")).toHaveLength(13);
});

test("v192: the Intervals screen fits every size with buttons big enough to tap", async ({ page }) => {
  await openQuick(page, "Run");
  await page.getByRole("button", { name: "Intervals", exact: true }).click();
  const card = page.getByRole("region", { name: /^Log (Interval run|Run)$/ });
  for (const [width, height] of [[402, 874], [390, 844], [320, 568], [874, 402], [1280, 800]] as const) {
    await page.setViewportSize({ width, height });
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
    for (const button of await card.getByRole("button").all()) {
      const box = (await button.boundingBox())!;
      expect(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(44);
      expect(box.x + box.width).toBeLessThanOrEqual(width);
    }
  }
});

test("v192: a pack weight uses the unit chosen in Settings", async ({ page }) => {
  await openQuick(page, "Ruck", "kg");
  await page.getByLabel("Pack weight (kg)").fill("15");
  await page.getByLabel("Time (min)").fill("40");
  await page.getByRole("button", { name: "Save ruck march" }).click();
  await expect.poll(async () => (await readActivity(page)).activity).toMatchObject({ ruckLoad: 15, ruckLoadUnit: "kg" });
});

test("v192: a false offline report clears itself", async ({ page }) => {
  await page.goto("/");
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => undefined));
  await page.reload();
  await page.getByRole("button", { name: "Skip for now", exact: true }).click();
  await page.waitForTimeout(500);
  await page.evaluate(() => window.dispatchEvent(new Event("offline")));
  await expect(page.getByText("Offline", { exact: true })).toBeVisible();
  await expect(page.getByText("Offline", { exact: true })).toBeHidden({ timeout: 8000 });
});
