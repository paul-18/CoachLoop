import { expect, test, type Page } from "@playwright/test";

import { makeSeedState, makeSeedWorkout, seedTrainingState } from "./helpers/seed-training-state";

const day = (offset: number) => {
  const date = new Date();
  date.setDate(date.getDate() + offset);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
};
const strength = (offset: number, weight: number) => {
  const names = ["Weighted Pull-Up", "Barbell Bench Press", "Lat Pulldown", "Dumbbell Lateral Raise"];
  const base = makeSeedWorkout("Upper Strength and V-Taper", Math.abs(offset));
  const exercises = names.map((name, index) => ({ ...base.exercises[0], id: `e${offset}-${index}`, name, sets: [1, 2, 3].map((n) => ({ ...base.exercises[0].sets[0], id: `s${offset}-${index}-${n}`, actualWeight: weight + index * 10 })) }));
  return { ...base, date: day(offset), sessionRpe: "8", exercises, blockOrder: exercises.map((item) => ({ type: "exercise", id: item.id })) };
};
const seed = async (page: Page, body: "male" | "female" = "male") => {
  await page.setViewportSize({ width: 402, height: 874 });
  await page.goto("/");
  const state = makeSeedState([]);
  await seedTrainingState(page, { ...state, workouts: [strength(-8, 90), strength(-1, 100)], settings: { ...state.settings, bodyDiagram: body } });
  await page.reload();
};
const noOverflow = async (page: Page) => {
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
  const dialog = page.getByRole("dialog");
  if (await dialog.count()) expect(await dialog.first().evaluate((node) => node.scrollWidth - node.clientWidth)).toBeLessThanOrEqual(0);
};

for (const body of ["male", "female"] as const) test(`v171: share card draws every format and shares a PNG (${body})`, async ({ page }) => {
  await page.addInitScript(() => {
    const shared: File[] = [];
    Object.assign(window, { sharedFiles: shared });
    Object.defineProperty(navigator, "canShare", { configurable: true, value: () => true });
    Object.defineProperty(navigator, "share", { configurable: true, value: async (data: { files: File[] }) => { shared.push(...data.files); } });
  });
  await seed(page, body);
  await page.locator("#mobile-tab-history").click();
  await page.locator(".history-card > button").first().click();
  await page.getByRole("button", { name: "Share card" }).first().click();
  const dialog = page.getByRole("dialog", { name: "Share card" });
  const canvas = dialog.locator("canvas");
  const pixel = (x: number, y: number) => canvas.evaluate((node, point) => [...(node as HTMLCanvasElement).getContext("2d")!.getImageData(point.x, point.y, 1, 1).data], { x, y });
  // The first preview must appear on its own, before any option is touched.
  await expect.poll(async () => (await pixel(540, 700))[3]).toBeGreaterThan(250);
  await expect(dialog.getByRole("button", { name: "Share", exact: true })).toBeEnabled();
  // Since v219 the switches are under More options.
  await expect(dialog.locator("summary")).toContainText("1 hidden");
  await dialog.locator("summary").click();
  await expect(dialog.getByRole("checkbox", { name: "Session RPE" })).not.toBeChecked();
  for (const [name, width, height] of [["Story", 1080, 1920], ["Square", 1080, 1080], ["Overlay", 1080, 1920]] as const) {
    await dialog.getByRole("button", { name, exact: true }).click();
    await expect(dialog.getByRole("button", { name: "Share", exact: true })).toBeEnabled();
    expect(await canvas.evaluate((node) => [(node as HTMLCanvasElement).width, (node as HTMLCanvasElement).height])).toEqual([width, height]);
    // WebKit rounds a gradient's alpha to 254 of 255, so check "opaque to the eye".
    const alpha = (await pixel(4, 4))[3];
    if (name === "Overlay") expect(alpha).toBe(0); else expect(alpha).toBeGreaterThan(250);
    await noOverflow(page);
  }
  await dialog.getByRole("button", { name: "Square", exact: true }).click();
  await dialog.getByRole("checkbox", { name: "Session RPE" }).click();
  await expect(dialog.getByRole("button", { name: "Share", exact: true })).toBeEnabled();
  await dialog.getByRole("button", { name: "Share", exact: true }).click();
  await expect.poll(() => page.evaluate(() => (window as unknown as { sharedFiles: File[] }).sharedFiles.map((file) => [file.type, file.size > 10_000]))).toEqual([["image/png", true]]);
  await page.setViewportSize({ width: 874, height: 402 });
  // Wait out the dialog's move, then it must sit fully inside the screen.
  await expect.poll(() => dialog.evaluate((node) => { const box = node.getBoundingClientRect(); return box.left >= 0 && box.right <= window.innerWidth && box.top >= 0 && box.bottom <= window.innerHeight; })).toBe(true);
  await noOverflow(page);
});

test("v171: training context is saved, edited, removed with Undo, and stays out of workouts", async ({ page }) => {
  await seed(page);
  const chip = page.locator(".context-entry");
  await expect(chip).toHaveCount(0);
  const openContext = async () => {
    await page.getByRole("button", { name: /^Log something/ }).click();
    await page.getByRole("button", { name: /^Travel, sleep or hard work/ }).click();
  };
  await openContext();
  const dialog = page.getByRole("dialog", { name: "Travel, sleep or hard work" });
  await dialog.getByRole("button", { name: "Save context" }).click();
  await expect(page.getByText("Choose at least one type or add a note")).toBeVisible();
  await dialog.getByRole("button", { name: "Field exercise" }).click();
  await dialog.getByRole("button", { name: "Limited sleep" }).click();
  await dialog.getByLabel("From").fill(day(-2));
  await dialog.getByLabel("Hours · optional").fill("48");
  await dialog.getByLabel("Note · optional").fill("Lots of walking with kit");
  await noOverflow(page);
  await dialog.getByRole("button", { name: "Save context" }).click();
  await expect(chip).toContainText("Field exercise, Limited sleep");
  await page.waitForTimeout(500);
  await page.reload();
  await expect(chip).toContainText("Field exercise, Limited sleep");
  await chip.scrollIntoViewIfNeeded();
  await noOverflow(page);

  await chip.click();
  await dialog.getByRole("button", { name: /^Edit context/ }).click();
  const edit = page.getByRole("dialog", { name: "Edit context" });
  await edit.getByRole("button", { name: "Travel" }).click();
  await edit.getByRole("button", { name: "Save changes" }).click();
  await expect(chip).toContainText("Travel");

  await chip.click();
  await dialog.getByRole("button", { name: /^Remove context/ }).click();
  await expect(dialog.getByRole("button", { name: /^Remove context/ })).toHaveCount(0);
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "Undo", exact: true }).click();
  await expect(chip).toContainText("Travel");
  await page.locator("#mobile-tab-history").click();
  await expect(page.locator(".history-card")).toHaveCount(2);
});
