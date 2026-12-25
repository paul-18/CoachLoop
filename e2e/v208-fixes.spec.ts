import { expect, test, type Page } from "@playwright/test";
import { makeSeedState, makeSeedWorkout, seedTrainingState } from "./helpers/seed-training-state";

async function seed(page: Page, state = makeSeedState([makeSeedWorkout("Push Day", 3, "Barbell Bench Press")])) {
  await page.goto("/");
  await seedTrainingState(page, state);
  await page.reload();
}
const paste = (page: Page, name: string, text: string) => page.getByRole("textbox", { name, exact: true }).first().evaluate((box, value) => {
  const data = new DataTransfer();
  data.setData("text", value);
  const event = new Event("paste", { bubbles: true, cancelable: true });
  Object.defineProperty(event, "clipboardData", { value: data });
  box.dispatchEvent(event);
}, text);

test("v208: a pasted time keeps its unit, and an unclear one changes nothing", async ({ page }) => {
  await seed(page);
  await page.getByRole("button", { name: /^Log something/ }).first().click();
  await page.getByRole("button", { name: /^Run/ }).first().click();
  const minutes = page.getByRole("textbox", { name: "Minutes", exact: true }).first(), seconds = page.getByRole("textbox", { name: "Seconds", exact: true }).first();
  await paste(page, "Minutes", "30 sec");
  await expect(minutes).toHaveValue("0");
  await expect(seconds).toHaveValue("30");
  await paste(page, "Minutes", "1:75:00");
  await expect(page.getByText(/is not a time this box can read/)).toBeVisible();
  await expect(seconds).toHaveValue("30");
  await minutes.fill("");
  await minutes.pressSequentially("45");
  await expect(minutes).toHaveValue("45");
});

test("v208: erasing an empty log does not claim a copy was kept", async ({ page }) => {
  await seed(page, makeSeedState([]));
  await page.locator(".mobile-nav").getByRole("tab", { name: "Settings", exact: true }).click();
  await page.getByRole("button", { name: /^Backup/ }).first().click();
  await page.getByRole("button", { name: /Erase/ }).first().click();
  const dialog = page.getByRole("alertdialog");
  const typed = dialog.getByRole("textbox");
  if (await typed.count()) await typed.fill("ERASE");
  await dialog.getByRole("button", { name: /Erase/ }).click();
  await expect(page.getByText(/It was empty/)).toBeVisible();
});

test("v208: a very long workout still makes a picture", async ({ page }) => {
  const base = makeSeedWorkout("Everything", 0, "Barbell Bench Press");
  const exercises = Array.from({ length: 190 }, (_, index) => ({ ...base.exercises[0]!, id: `x${index}`, name: `Exercise number ${index + 1}`, sets: base.exercises[0]!.sets.map((set) => ({ ...set, id: `s${index}-${set.id}` })) }));
  await seed(page, makeSeedState([{ ...base, exercises, blockOrder: exercises.map((item) => ({ type: "exercise" as const, id: item.id })) }] as Parameters<typeof makeSeedState>[0]));
  await page.locator(".mobile-nav").getByRole("tab", { name: "History", exact: true }).click();
  await page.locator(".history-card").first().getByRole("button").first().click();
  await page.getByRole("button", { name: /^Share/ }).first().click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("button", { name: "Workout", exact: true }).click();
  await expect(dialog.getByRole("button", { name: /Save image|Share/ }).first()).toBeEnabled({ timeout: 10_000 });
  const size = await dialog.locator("canvas").evaluate((canvas: HTMLCanvasElement) => ({ area: canvas.width * canvas.height, height: canvas.height }));
  expect(size.area).toBeLessThan(16_777_216);
  expect(size.height).toBeGreaterThan(9000);
});
