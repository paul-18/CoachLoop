import { expect, test } from "@playwright/test";
import { makeSeedState, makeSeedWorkout, seedTrainingState } from "./helpers/seed-training-state";

test("v182: the bodyweight chart shows its range, reads a tapped day, and fits every screen", async ({ page }) => {
  const day = (ago: number) => { const d = new Date(); d.setDate(d.getDate() - ago); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
  await page.goto("/");
  const base = makeSeedState([makeSeedWorkout("First", 1)]);
  const weights = [[120, 190], [80, 186], [50, 184], [10, 180]] as const;
  await seedTrainingState(page, { ...base, bodyweightEntries: weights.map(([ago, weight]) => ({ id: `w${ago}`, date: day(ago), weight, unit: "lb" as const, updatedAt: `${day(ago)}T08:00:00.000Z` })), settings: { ...base.settings, progressSections: ["bodyweight"] } });
  await page.reload();
  await page.locator(".mobile-nav").getByRole("tab", { name: "Progress", exact: true }).click();
  await page.getByRole("tab", { name: "Body", exact: true }).click();
  const chart = page.getByRole("slider", { name: "Bodyweight trend" });
  await expect(chart).toHaveAttribute("aria-valuemax", "3");
  await expect(page.getByText(/^Trend down [\d.]+ lb in 70 days$/)).toBeVisible();
  await page.getByRole("button", { name: "All", exact: true }).click();
  await expect(chart).toHaveAttribute("aria-valuemax", "4");
  const box = (await chart.boundingBox())!;
  await page.touchscreen.tap(box.x + 45, box.y + box.height / 2);
  await expect(page.locator(".bodyweight-chart-read")).toContainText("190 lb");
  await chart.press("ArrowRight");
  await expect(page.locator(".bodyweight-chart-read")).toContainText("186 lb");
  await page.getByRole("button", { name: "30 days", exact: true }).click();
  await expect(page.getByText("Only one weigh-in in the last 30 days. Try a longer range.")).toBeVisible();
  await page.getByRole("button", { name: "90 days", exact: true }).click();
  for (const size of [{ width: 390, height: 844 }, { width: 402, height: 874 }, { width: 874, height: 402 }, { width: 1280, height: 800 }]) {
    await page.setViewportSize(size);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
  }
});
