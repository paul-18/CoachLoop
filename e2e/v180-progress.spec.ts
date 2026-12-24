import { expect, test } from "@playwright/test";
import { makeSeedState, makeSeedWorkout, seedTrainingState } from "./helpers/seed-training-state";

const open = async (page: import("@playwright/test").Page, sections?: string[]) => {
  await page.goto("/");
  // Local dates, as the app writes them: one workout ten days ago and one today.
  const day = (ago: number) => { const d = new Date(); d.setDate(d.getDate() - ago); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
  const base = makeSeedState([{ ...makeSeedWorkout("First", 9), date: day(10) }, { ...makeSeedWorkout("Second", 0), date: day(0) }]);
  await seedTrainingState(page, sections ? { ...base, settings: { ...base.settings, progressSections: sections } } : base);
  await page.reload();
  await page.locator(".mobile-nav").getByRole("tab", { name: "Progress", exact: true }).click();
};

test("v180: Progress opens on a short overview and each row leads to its page", async ({ page }) => {
  await open(page, ["weekly", "coverage", "balance", "bodyweight", "trends", "monthly"]);
  const panel = page.locator("#progress-tabpanel");
  await expect(panel.getByRole("heading", { name: "1 workout" })).toBeVisible();
  await panel.getByRole("button", { name: /Barbell Bench Press/ }).click();
  await expect(page.getByRole("tab", { name: "Lifts", exact: true })).toHaveAttribute("aria-selected", "true");
  await expect(panel.getByLabel("Choose exercise")).toBeAttached();
  await expect(panel.getByRole("heading", { name: "Muscles, last 7 days" })).toBeVisible();
  await page.getByRole("tab", { name: "Overview", exact: true }).click();
  await panel.getByRole("button", { name: /Bodyweight/ }).click();
  await expect(panel.getByRole("button", { name: "Log bodyweight" })).toBeVisible();
  await page.getByRole("button", { name: "Training calendar", exact: true }).click();
  await expect(panel.locator(".activity-calendar")).toBeVisible();
  // The calendar is a detour: Progress opens on the overview next time.
  await page.reload();
  await page.locator(".mobile-nav").getByRole("tab", { name: "Progress", exact: true }).click();
  await expect(page.getByRole("tab", { name: "Overview", exact: true })).toHaveAttribute("aria-selected", "true");
});

test("v180: hidden sections stay hidden on every page, and can be turned on again", async ({ page }) => {
  await open(page, ["trends"]);
  const panel = page.locator("#progress-tabpanel");
  await expect(panel.getByText("This week")).toHaveCount(0);
  await expect(panel.getByRole("button", { name: /Muscles|Bodyweight|summary/ })).toHaveCount(0);
  await page.getByRole("tab", { name: "Body", exact: true }).click();
  await expect(panel.getByText("Everything on this page is hidden.")).toBeVisible();
  await page.getByRole("button", { name: "Modify Progress" }).click();
  await page.getByRole("dialog").getByRole("checkbox", { name: "Bodyweight", exact: true }).click();
  await page.keyboard.press("Escape");
  await expect(panel.getByRole("button", { name: "Log bodyweight" })).toBeVisible();
});

test("v180: the month fits on one page, looks back, and is ready to share", async ({ page }) => {
  await open(page, ["monthly"]);
  await page.locator("#progress-tabpanel").getByRole("button", { name: /summary/ }).click();
  const month = page.locator(".month-summary");
  await expect(month.locator(".is-day.is-on").first()).toBeVisible();
  await expect(month.getByRole("button", { name: /Share/ })).toBeEnabled();
  await expect(month.getByRole("button", { name: "Later month" })).toBeDisabled();
  for (const size of [{ width: 390, height: 844 }, { width: 402, height: 874 }, { width: 874, height: 402 }]) {
    await page.setViewportSize(size);
    expect(await month.evaluate((element) => element.scrollWidth - element.clientWidth)).toBeLessThanOrEqual(0);
    // The dialog slides in, so wait until it has settled inside the screen.
    await expect.poll(async () => { const box = (await month.boundingBox())!; return box.x >= 0 && box.x + box.width <= size.width && box.y >= 0 && box.y + box.height <= size.height; }).toBe(true);
  }
  await month.getByText("All numbers, and text to copy").click();
  await expect(month.getByRole("button", { name: "Copy" })).toBeVisible();
});
