import { closeFirstQuestion } from "./helpers/close-first-question";
import { expect, test, type Page } from "@playwright/test";

const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
async function startTrack(page: Page) {
  await page.clock.install({ time: new Date() });
  await page.goto("/");
  await page.getByRole("button", { name: "Skip for now", exact: true }).click();
  await page.getByRole("tab", { name: "Coach" }).first().click();
  await page.getByRole("button", { name: /Paste/ }).first().click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("textbox").first().fill(`[FITLOG:3]\nWORKOUT|Track|${today()}\nCARDIO|Track intervals\nTYPE|run\nMODE|segments\nSEGMENT|run|10 min||Warm-up\nREPEAT|2\nSEGMENT|run||400 m|Hard\nSEGMENT|walk|90 sec||Easy\nENDREPEAT\nSEGMENT|run|5 min||Cool-down\n[/FITLOG]`);
  await dialog.getByRole("button", { name: "Start workout" }).click();
  await page.clock.runFor(500);
  await page.getByRole("button", { name: "Log Track intervals" }).click();
  await page.clock.runFor(500);
}

test("v179: a run is followed on one screen, times itself, and is saved only when asked", async ({ page }) => {
  await startTrack(page);
  await page.getByRole("button", { name: "Start run" }).click();
  const run = page.getByRole("dialog", { name: "Track intervals" });
  // Only the test moves time from here, so a slow machine reads the same times as a fast one.
  await page.clock.pauseAt(await page.evaluate(() => Date.now() + 1000));
  await expect(run.getByText("Next: Hard")).toBeVisible();
  // The warm-up ends by itself; a distance waits.
  await page.clock.fastForward(600_000);
  await expect(run.getByText("Hard, round 1 of 2")).toBeVisible();
  await page.clock.fastForward(97_000);
  await run.getByRole("button", { name: "Done", exact: true }).click();
  await expect(run.getByText("Easy, round 1 of 2")).toBeVisible();
  // Tapped too early: back, and the lap goes on.
  await run.getByRole("button", { name: "Back one interval" }).click();
  await expect(run.getByText("Hard, round 1 of 2")).toBeVisible();
  await expect(run.getByText(/Running for 1:3/)).toBeVisible();
  await run.getByRole("button", { name: "Done", exact: true }).click();
  // Paused time does not count.
  await run.getByRole("button", { name: "Pause run" }).click();
  await page.clock.fastForward(300_000);
  await expect(run.getByText("Easy, round 1 of 2")).toBeVisible();
  await run.getByRole("button", { name: "Resume run" }).click();
  await page.clock.fastForward(91_000);
  await expect(run.getByText("Hard, round 2 of 2")).toBeVisible();
  // Closing the screen keeps the clock going.
  await run.getByRole("button", { name: "Close run screen" }).click();
  await expect(run).toHaveCount(0);
  await page.clock.fastForward(60_000);
  await page.getByRole("button", { name: "Continue run" }).click();
  await page.clock.runFor(400);
  await expect(run.getByText(/Running for 1:0/)).toBeVisible();
  await page.clock.fastForward(20_000);
  await run.getByRole("button", { name: "Done", exact: true }).click();
  await page.clock.fastForward(91_000);
  await expect(run.getByText("This is the last one")).toBeVisible();
  // The last one never ends by itself.
  await page.clock.fastForward(400_000);
  await run.getByRole("button", { name: "Finish run" }).click();
  await expect(run.getByRole("heading", { name: "Your last round was the fastest" })).toBeVisible();
  await expect(run.getByRole("listitem")).toHaveCount(2);
  await page.clock.resume();
  await run.getByRole("button", { name: "Save run" }).click();
  await expect(run).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Edit completed Track intervals" })).toBeVisible();
  expect(await page.evaluate(() => Object.keys(localStorage).filter((key) => key.includes("interval-clock")))).toEqual([]);
});

test("v179: a run survives a restart of the app", async ({ page }) => {
  await startTrack(page);
  await page.getByRole("button", { name: "Start run" }).click();
  await page.clock.fastForward(30_000);
  await page.reload();
  await page.clock.runFor(1000);
  await page.getByRole("button", { name: /Workout in progress/ }).click();
  await page.clock.runFor(500);
  await page.getByRole("button", { name: /(Log|Edit) Track intervals/ }).click();
  const resume = page.getByRole("button", { name: "Continue run" });
  await resume.click();
  await page.clock.runFor(400);
  await expect(page.getByRole("dialog", { name: "Track intervals" }).getByText(/9:[12]\d/)).toBeVisible();
});

test("v179: the run screen fills every screen size and its buttons are big enough", async ({ page }) => {
  await startTrack(page);
  await page.getByRole("button", { name: "Start run" }).click();
  const run = page.locator(".interval-run");
  for (const [width, height] of [[402, 874], [390, 844], [320, 568], [874, 402], [1280, 800]] as const) {
    await page.setViewportSize({ width, height });
    await page.clock.runFor(400);
    expect(await run.evaluate((node) => { const box = node.getBoundingClientRect(); return [box.left, box.top, box.width, box.height].map(Math.round); })).toEqual([0, 0, width, height]);
    expect(await page.locator(".interval-run-body").evaluate((node) => node.scrollWidth - node.clientWidth)).toBeLessThanOrEqual(0);
    for (const button of await run.getByRole("button").all()) {
      const box = (await button.boundingBox())!;
      expect(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(44);
      expect(box.y + box.height).toBeLessThanOrEqual(height);
    }
  }
});

test("v179: four rows build an interval run", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Skip for now", exact: true }).click();
  await page.getByRole("button", { name: "Start my first workout" }).click();
  await closeFirstQuestion(page);
  await page.getByRole("button", { name: "Add activity", exact: true }).click();
  await page.getByRole("dialog", { name: "Add activity" }).getByRole("button", { name: /Outdoor Run|^Run/i }).first().click();
  await page.getByRole("button", { name: /Add intervals/ }).click();
  const setup = page.getByRole("group", { name: "Set up intervals" });
  await setup.getByRole("button", { name: "Less rounds" }).click();
  await setup.getByRole("button", { name: "More hard" }).click();
  await expect(setup.getByLabel("Hard", { exact: true })).toHaveText("500 m");
  await setup.getByRole("button", { name: "Use this plan" }).click();
  await expect(page.getByText("Interval 1 of 10")).toBeVisible();
  await expect(page.getByRole("button", { name: "Start run" })).toBeVisible();
});
