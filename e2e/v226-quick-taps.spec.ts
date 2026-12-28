import { expect, test } from "@playwright/test";
import { defaultState, makeWorkout } from "../app/domain/training-types";
import { seedTrainingState } from "./helpers/seed-training-state";

test.beforeEach(async ({ page }) => {
  await page.goto("/");
  await expect(async () => {
    await seedTrainingState(page, { ...defaultState(), workouts: [{ ...makeWorkout("lb", 90, "Push"), status: "completed" as const, completedAt: new Date().toISOString() }] });
    await page.reload();
    await expect(page.locator(".topline")).toContainText("Today", { timeout: 3000 });
  }).toPass();
  await page.getByRole("button", { name: /^Log something/ }).first().click();
  await page.getByRole("button", { name: "Pick muscles" }).click();
});

test("v226: a tap on the body picture counts once, and the next one right after it too", async ({ page, hasTouch }) => {
  test.skip(!hasTouch, "touch only");
  const chips = page.locator(".muscle-chips button");
  const tap = async (name: string) => {
    const box = (await page.getByRole("button", { name: `${name} on the picture` }).first().boundingBox())!;
    await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2);
  };
  await tap("Chest"); await tap("Quads"); await tap("Abs");
  await expect(chips).toHaveText(["Chest", "Abs", "Quads", "More"]);
  await tap("Quads");
  await expect(chips).toHaveText(["Chest", "Abs", "More"]);
});

test("v226: every muscle name shows at first and none moves while you pick", async ({ page }) => {
  const names = page.getByRole("group", { name: "Muscles" });
  await expect(names.getByRole("button")).toHaveCount(14);
  const biceps = names.getByRole("button", { name: "Biceps", exact: true }), before = await biceps.boundingBox();
  await names.getByRole("button", { name: "Chest", exact: true }).click();
  await names.getByRole("button", { name: "Side delts", exact: true }).click();
  expect(await biceps.boundingBox()).toEqual(before);
  await names.getByRole("button", { name: "Show less" }).click();
  await expect(names.getByRole("button")).toHaveText(["Chest", "Side delts", "More"]);
  await names.getByRole("button", { name: "Chest", exact: true }).click();
  await names.getByRole("button", { name: "Side delts", exact: true }).click();
  await expect(names.getByRole("button")).toHaveCount(14);
});
