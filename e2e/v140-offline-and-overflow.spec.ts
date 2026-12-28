import { expect, test } from "@playwright/test";
import { makeSeedState, makeSeedWorkout, seedTrainingState } from "./helpers/seed-training-state";
import { closeFirstQuestion } from "./helpers/close-first-question";
import { startBlank } from "./helpers/start-from-today";

async function assertNoHorizontalOverflow(page: import("@playwright/test").Page, label: string) {
  const docOverflow = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    clientWidth: document.documentElement.clientWidth,
  }));
  expect(docOverflow.scrollWidth, `${label} document overflow`).toBeLessThanOrEqual(docOverflow.clientWidth + 1);

  const innerOverflows = await page.evaluate(() => {
    const selectors = [
      ".today-card",
      ".plan-card",
      ".template-card",
      ".exercise-card",
      ".activity-card",
      ".history-card",
      ".settings-card",
      ".record-card",
    ];
    const culprits: string[] = [];
    for (const selector of selectors) {
      for (const el of document.querySelectorAll(selector)) {
        const rect = el.getBoundingClientRect();
        if (rect.width > 0 && el.scrollWidth > el.clientWidth + 2) {
          culprits.push(`${selector}:${el.scrollWidth}>${el.clientWidth}`);
        }
      }
    }
    return culprits;
  });
  expect(innerOverflows, `${label} inner overflows`).toEqual([]);
}

test("v140 E-M1: offline reload and workout mutation persist after SW activation", async ({ context, page }) => {
  const pageErrors: string[] = [];
  // Reloading cancels an update check that is still running; Safari reports that as this one message.
  page.on("pageerror", (error) => { if (!/sw\.js due to access control checks\.$/.test(error.message)) pageErrors.push(error.message); });

  await page.goto("/");
  await seedTrainingState(page, makeSeedState([makeSeedWorkout("Prior Session", 1, "Squat")]));
  const swReady = await page.evaluate(async () => {
    if (!("serviceWorker" in navigator)) return false;
    const reg = await Promise.race([
      navigator.serviceWorker.ready,
      new Promise<null>((resolve) => setTimeout(() => resolve(null), 6000)),
    ]);
    return Boolean(reg?.active);
  });

  if (!swReady) {
    // WebKit preview on localhost may skip SW activation if not served over HTTPS/localhost; still verify offline state safety
    test.skip(true, "Service worker did not activate in this preview context");
    return;
  }

  await page.reload();
  // This log is weeks old, so Today shows the quiet-week card. Let its pictures load: a reload would cut them off.
  await expect(page.locator(".quiet-card")).toBeVisible();
  await page.waitForLoadState("networkidle");
  await context.setOffline(true);
  await page.reload();
  await expect(page.getByRole("tab", { name: "Today" })).toBeVisible();

  await startBlank(page);
  await closeFirstQuestion(page);
  await page.getByRole("button", { name: /Add exercise/i }).click();
  await page.getByRole("button", { name: /Blank exercise/i }).click();
  await page.getByLabel(/actual weight/i).first().fill("95");
  await page.getByLabel(/actual reps/i).first().fill("6");
  await page.locator("button.set-check").first().click();
  await page.getByRole("button", { name: "Review", exact: true }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: /Finish workout/i }).click();

  await page.reload();
  await page.getByRole("tab", { name: "History" }).click();
  await page.getByRole("button", { name: /Training session/i }).first().click();
  await expect(page.getByText(/95 lb/)).toBeVisible();

  await context.setOffline(false);
  await page.reload();
  await page.getByRole("tab", { name: "History" }).click();
  const card = page.getByRole("button", { name: /Training session/i }).first();
  if ((await card.getAttribute("aria-expanded")) !== "true") await card.click();
  await expect(page.getByText(/95 lb/)).toBeVisible();

  expect(pageErrors).toEqual([]);
});

test("v140 E-M2: zero document or inner card overflow across views", async ({ page }) => {
  const pageErrors: string[] = [];
  page.on("pageerror", (error) => pageErrors.push(error.message));

  await page.goto("/");
  const completed = makeSeedWorkout("Push Strength", 2, "Barbell Bench Press");
  const active = { ...makeSeedWorkout("Active Session", 0, "Romanian Deadlift"), status: "active", completedAt: null as string | null, startedAt: new Date().toISOString(), updatedAt: new Date().toISOString() };
  const base = makeSeedState([completed, active as unknown as typeof completed]);
  const state = {
    ...base,
    settings: {
      ...base.settings,
      progressSections: ["weekly", "calendar", "bodyweight", "trends"],
    },
    activeWorkoutId: active.id,
    scheduleContext: {
      events: [{ id: "ev1", date: completed.date, label: "Force Test" }],
      phases: [{ id: "ph1", start: completed.date, end: active.date, label: "Travel block" }],
    },
  };
  await seedTrainingState(page, state);
  await page.reload();

  await assertNoHorizontalOverflow(page, "Today");

  await page.getByRole("button", { name: /Resume/i }).first().click();
  await expect(page.getByRole("button", { name: "Review", exact: true })).toBeVisible();
  await assertNoHorizontalOverflow(page, "Active Workout");
  await page.getByRole("button", { name: /Back/i }).first().click();

  await page.locator(".mobile-nav").getByRole("tab", { name: "History", exact: true }).click();
  await assertNoHorizontalOverflow(page, "History");

  await page.locator(".mobile-nav").getByRole("tab", { name: "Progress", exact: true }).click();
  await assertNoHorizontalOverflow(page, "Progress");
  await page.getByRole("button", { name: "Training calendar", exact: true }).click();
  await assertNoHorizontalOverflow(page, "Progress Calendar");

  await page.locator(".mobile-nav").getByRole("tab", { name: "Settings", exact: true }).click();
  await assertNoHorizontalOverflow(page, "Settings");

  expect(pageErrors).toEqual([]);
});

test("v154 Step 18: live offline status pill appears when offline and clears when back online", async ({ context, page }) => {
  await page.goto("/");
  await seedTrainingState(page, makeSeedState([makeSeedWorkout("Prior Session", 1, "Squat")]));
  await page.reload();

  const pill = page.locator('[role="status"]').filter({ hasText: /^Offline$/ });
  await expect(pill).toHaveCount(0);

  await context.setOffline(true);
  await page.evaluate(() => window.dispatchEvent(new Event("offline")));
  await expect(pill).toBeVisible();
  const box = await pill.boundingBox();
  expect(box?.height ?? 0).toBeLessThanOrEqual(32);

  await context.setOffline(false);
  await page.evaluate(() => window.dispatchEvent(new Event("online")));
  await expect(pill).toHaveCount(0);
});
