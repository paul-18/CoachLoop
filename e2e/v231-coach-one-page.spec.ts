import { expect, test, type Page } from "@playwright/test";
import { defaultState, type AppSettings } from "../app/domain/training-types";
import { GYM_EQUIPMENT } from "../app/domain/gyms";
import { makeSeedState, makeSeedWorkout, seedTrainingState } from "./helpers/seed-training-state";

const gym = { id: "g1", name: "Base gym", equipment: "Barbell, Rack, Bench, Dumbbells, Cables" };
const withGyms: Partial<AppSettings> = { gyms: [gym, { id: "g2", name: "Home", equipment: "Bands" }], activeGymId: "g1", coachCheckIn: { ...defaultState().settings.coachCheckIn, equipment: `Base gym: ${gym.equipment}` } };
async function coach(page: Page, settings: Partial<AppSettings> = {}) {
  const base = makeSeedState([makeSeedWorkout("Push", 1), makeSeedWorkout("Older Pull", 40)]);
  const workouts = base.workouts.map((workout, index) => { const date = new Date(); date.setDate(date.getDate() - [1, 40][index]); return { ...workout, date: `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}` }; });
  await page.goto("/");
  await expect(async () => {
    await seedTrainingState(page, { ...base, workouts, goals: ["Bench 225 lb"], coachProfile: "Lifts 4 days a week", settings: { ...base.settings, ...settings } });
    await page.reload();
    await page.locator("#mobile-tab-coach").click({ timeout: 3000 });
    await expect(page.locator(".coach-wants")).toBeVisible({ timeout: 3000 });
  }).toPass();
}
const noOverflow = async (page: Page) => expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);

test("v231: next workout and a week both fit above the tabs on an iPhone 17", async ({ page }) => {
  await page.setViewportSize({ width: 402, height: 874 });
  // Everything a gym can have, and a font much wider than the iPhone's.
  const full = { ...gym, equipment: GYM_EQUIPMENT.join(", ") };
  await coach(page, { ...withGyms, gyms: [full, withGyms.gyms![1]], coachCheckIn: { ...withGyms.coachCheckIn!, equipment: `Base gym: ${full.equipment}` } });
  // The room an installed app loses to the clock and the home line.
  await page.addStyleTag({ content: ":root, html[data-app-standalone] { --app-safe-top:62px !important; } .mobile-nav { bottom:44px !important; }" });
  await expect(page.locator(".gym-has")).toContainText("Barbell");
  for (const [want, font] of [["My next workout", ""], ["A week of workouts", ""], ["A week of workouts", "Verdana, DejaVu Sans"]]) {
    if (font) await page.addStyleTag({ content: `body * { font-family:${font} !important; }` });
    await page.getByRole("button", { name: want, exact: true }).click();
    const copy = (await page.getByRole("button", { name: "Copy for AI" }).boundingBox())!, tabs = (await page.locator(".mobile-nav").boundingBox())!;
    expect(copy.y + copy.height, want).toBeLessThanOrEqual(tabs.y);
    await noOverflow(page);
  }
  for (const box of await page.locator(".coach-wants button, .coach-line button, .gym-line button").evaluateAll((all) => all.map((one) => one.getBoundingClientRect().toJSON() as DOMRect))) { expect(box.height).toBeGreaterThanOrEqual(44); expect(box.width).toBeGreaterThanOrEqual(44); }
});

test("v231: the days picked are the training in the text, and are remembered", async ({ page }) => {
  await coach(page);
  const days = page.getByRole("group", { name: "How many days of training to include" });
  await expect(days.getByRole("button")).toHaveText(["7", "14", "30", "60"]);
  await expect(days.getByRole("button", { name: "7 days" })).toHaveAttribute("aria-pressed", "true");
  await page.locator(".coach-change > summary").click();
  await page.getByText("Preview exact text").click();
  const text = page.locator(".coach-change pre");
  await expect(text).not.toContainText("Older Pull");
  await days.getByRole("button", { name: "60 days" }).click();
  await expect(text).toContainText("Older Pull");
  await page.getByRole("button", { name: "A week of workouts" }).click();
  await expect(text).toContainText("Older Pull");
  await page.getByRole("button", { name: "Talk about my results" }).click();
  await expect(days).toHaveCount(0);
  await page.waitForTimeout(700);
  await page.reload();
  await page.locator("#mobile-tab-coach").click();
  await expect(days.getByRole("button", { name: "60 days" })).toHaveAttribute("aria-pressed", "true");
});

test("v231: new equipment, anything else and own notes are saved and sent", async ({ page }) => {
  await coach(page, withGyms);
  await page.getByRole("button", { name: "Change Base gym" }).click();
  const sheet = page.getByRole("dialog");
  await expect(sheet.locator("input:focus, textarea:focus")).toHaveCount(0);
  await sheet.getByRole("button", { name: "Trap bar" }).click();
  await sheet.getByLabel("Anything else?").fill("Sandbag");
  await sheet.getByLabel("Your own notes").fill("Busy after 5 pm, no dropping weights");
  await noOverflow(page);
  await sheet.getByRole("button", { name: "Save gym" }).click();
  await page.waitForTimeout(700);
  await page.reload();
  await page.locator("#mobile-tab-coach").click();
  await page.locator(".coach-change > summary").click();
  await page.getByText("Preview exact text").click();
  await expect(page.locator(".coach-change pre")).toContainText("Cables, Trap bar, Sandbag. Notes: Busy after 5 pm, no dropping weights");
  await page.getByRole("button", { name: "Change Base gym" }).click();
  await expect(sheet.getByLabel("Your own notes")).toHaveValue("Busy after 5 pm, no dropping weights");
  await expect(sheet.getByLabel("Anything else?")).toHaveValue("Sandbag");
  await sheet.getByLabel("Your own notes").fill("");
  await sheet.getByRole("button", { name: "Save gym" }).click();
  await expect(page.locator(".coach-change pre")).not.toContainText("Notes: Busy");
});
