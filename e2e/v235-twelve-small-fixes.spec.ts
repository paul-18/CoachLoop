import { expect, test, type Page } from "@playwright/test";

const start = async (page: Page) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Skip for now", exact: true }).click();
};
const fits = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth);

test("v235: a replaced weigh-in can be undone", async ({ page }) => {
  await start(page);
  await page.locator("#mobile-tab-progress").click();
  await page.getByRole("tab", { name: "Body", exact: true }).click();
  const log = async (weight: string) => {
    await page.getByRole("button", { name: /^Log( bodyweight)?$/ }).first().click();
    const sheet = page.getByRole("dialog");
    await sheet.locator("input[inputmode=decimal]").first().fill(weight);
    await sheet.getByRole("button", { name: /^(Save|Log)/ }).last().click();
    await expect(sheet).toHaveCount(0);
  };
  await log("181.4");
  await log("180");
  await expect(page.getByText(/^Replaced 181\.4 (lb|kg) on /)).toBeVisible();
  await page.getByRole("button", { name: "Undo", exact: true }).click();
  await expect(page.locator("main")).toContainText("181.4");
  expect(await fits(page)).toBe(true);
});

test("v235: a run that was started asks before its intervals change", async ({ page }) => {
  await start(page);
  await page.getByRole("button", { name: /^Log something/ }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Run", exact: true }).click();
  await page.getByRole("button", { name: "Intervals", exact: true }).click();
  await page.getByRole("button", { name: "Start run", exact: true }).click();
  await page.getByRole("button", { name: "Run options" }).click();
  await page.getByRole("menuitem", { name: "Edit intervals" }).click();
  const ask = page.getByRole("alertdialog");
  await expect(ask).toContainText("Change the intervals?");
  await ask.getByRole("button", { name: "Keep running" }).click();
  await expect(ask).toHaveCount(0);
  await expect(page.locator(".interval-run")).toBeVisible();
  await page.getByRole("button", { name: "Run options" }).click();
  await page.getByRole("menuitem", { name: "Edit intervals" }).click();
  await ask.getByRole("button", { name: "Change intervals" }).click();
  await expect(page.getByRole("button", { name: "Start run", exact: true })).toBeVisible();
  // Nothing runs now, so switching does not ask.
  await page.getByRole("button", { name: "Treadmill", exact: true }).click();
  await expect(ask).toHaveCount(0);
});

test("v235: wide Add buttons keep very large text inside", async ({ page }) => {
  await start(page);
  await page.addStyleTag({ content: "html{font-size:24px!important}" });
  await page.locator("#mobile-tab-settings").click();
  await page.getByRole("button", { name: /Goals/ }).first().click();
  const button = page.getByRole("button", { name: /trip or time off/ });
  await button.scrollIntoViewIfNeeded();
  const inside = await button.evaluate((element) => {
    const range = document.createRange();
    range.selectNodeContents(element);
    const text = range.getBoundingClientRect(), box = element.getBoundingClientRect();
    return text.left >= box.left + 8 && text.right <= box.right - 8 && text.top >= box.top && text.bottom <= box.bottom;
  });
  expect(inside).toBe(true);
  expect(await fits(page)).toBe(true);
});
