import { closeFirstQuestion } from "./helpers/close-first-question";
import { expect, test } from "@playwright/test";

test.use({ viewport: { width: 402, height: 874 } });
const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };

test("v175: a new person gets from the welcome to logging a set without reading about AI", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByLabel("Welcome", { exact: true })).not.toContainText("FITLOG");
  await page.getByRole("button", { name: "Skip for now", exact: true }).click();
  const guide = page.getByRole("region", { name: "Your first workout" });
  await expect(guide.getByRole("listitem")).toHaveCount(3);
  await expect(page.getByRole("button", { name: "Set coaching preferences" })).toHaveCount(0);
  // Going back and forward again is harmless.
  await guide.getByRole("button", { name: "Back" }).click();
  await page.getByRole("button", { name: "Skip for now", exact: true }).click();
  await guide.getByRole("button", { name: "Start my first workout" }).click();
  await closeFirstQuestion(page);
  await expect(page.getByRole("button", { name: /Add exercise/ }).first()).toBeVisible();
  await expect(guide).toHaveCount(0);
});

test("v175: following a run is one line per interval, and every editing tool is still there", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Skip for now", exact: true }).click();
  await page.getByRole("tab", { name: "Coach" }).first().click();
  await page.getByRole("button", { name: /Paste/ }).first().click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("textbox").first().fill(`[FITLOG:3]\nWORKOUT|Track|${today()}\nCARDIO|Track intervals\nTYPE|run\nMODE|segments\nSEGMENT|run|10 min||Easy warm-up\nREPEAT|3\nSEGMENT|run||400 m|Hard\nSEGMENT|walk|90 sec||Easy\nENDREPEAT\nSEGMENT|run|10 min||Cool-down\n[/FITLOG]`);
  await dialog.getByRole("button", { name: "Start workout" }).click();
  const card = page.getByRole("button", { name: "Log Track intervals" });
  await expect(card).toContainText("Hard");
  await card.click();
  const stepper = page.getByRole("region", { name: "Intervals for Track intervals" });
  await expect(stepper.getByRole("button", { name: "Start run" })).toBeVisible();
  await expect(stepper.getByText("Round 1 of 3")).toBeVisible();
  await expect(stepper.getByText("Easy · 1:30", { exact: true })).toBeVisible();
  await expect(stepper.getByText("Not confirmed")).toHaveCount(0);
  await expect(stepper.getByLabel("Quick-add metres")).toHaveCount(0);
  await expect(stepper.locator(".stepper-done")).toHaveCount(1);
  for (let i = 0; i < 3; i += 1) await stepper.locator(".stepper-done-current").click();
  await expect(stepper.getByText("Interval 4 of 8")).toBeVisible();
  await expect(stepper.getByText("Round 2 of 3")).toBeVisible();
  // Any row still opens to log something different.
  await stepper.getByRole("button", { name: /^Interval 4:/ }).click();
  await stepper.getByLabel("Interval 4 actual metres").fill("380");
  await stepper.getByRole("button", { name: "Mark actual" }).click();
  await expect(stepper.getByText("Interval 5 of 8")).toBeVisible();
  await stepper.getByRole("button", { name: "Show all 3 rounds" }).click();
  await expect(stepper.locator(".activity-stepper-part")).toHaveCount(8);
  await stepper.getByRole("button", { name: "Edit intervals" }).click();
  await stepper.getByRole("button", { name: /^Increase rounds/ }).click();
  await expect(stepper.getByText("Interval 5 of 10")).toBeVisible();
  await stepper.getByLabel("Quick-add metres").fill("200");
  await stepper.getByRole("button", { name: "+ Add" }).click();
  await stepper.getByRole("button", { name: "Done editing" }).click();
  await expect(stepper.getByText("Interval 5 of 11")).toBeVisible();
  await expect(stepper.getByLabel("Quick-add metres")).toHaveCount(0);
  for (const width of [402, 390, 320]) {
    await page.setViewportSize({ width, height: 844 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
  }
});

test("v175: a finished workout can be shared from its summary and from its row in History", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Skip for now", exact: true }).click();
  await page.getByRole("tab", { name: "Coach" }).first().click();
  await page.getByRole("button", { name: /Paste/ }).first().click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("textbox").first().fill(`[FITLOG:3]\nWORKOUT|Push Day|${today()}\nEXERCISE|Barbell Bench Press\nSET|5|100 lb total|\n[/FITLOG]`);
  await dialog.getByRole("button", { name: "Start workout" }).click();
  await page.locator(".compact-set-row button[aria-label*='complete' i]").first().click();
  await page.getByRole("button", { name: "Finish workout" }).last().click();
  await page.getByRole("alertdialog").getByRole("button", { name: /Finish workout|Save unusual entry/ }).click();
  const summary = page.getByRole("region", { name: "Session complete summary" });
  await summary.getByRole("button", { name: "Share this workout" }).click();
  await expect(page.getByRole("dialog", { name: "Share card" }).locator("canvas")).toBeVisible();
  await page.keyboard.press("Escape");
  await summary.getByRole("button", { name: "Dismiss session summary" }).click();
  await expect(summary).toHaveCount(0);
  const row = page.locator(".history-card").first();
  const share = row.getByRole("button", { name: "Share card for Push Day" });
  const [icon, arrow] = [(await share.boundingBox())!, (await row.locator("button:first-child > svg").boundingBox())!];
  expect(icon.width).toBeGreaterThanOrEqual(44);
  expect(icon.y + icon.height).toBeLessThanOrEqual(arrow.y + 2);
  await share.click();
  await expect(page.getByRole("dialog", { name: "Share card" })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(row.getByRole("button").first()).toHaveAttribute("aria-expanded", "false");
});
