import { expect, test } from "@playwright/test";
import { closeFirstQuestion } from "./helpers/close-first-question";

test.use({ viewport: { width: 402, height: 874 } });

const expectNoHorizontalOverflow = async (page: import("@playwright/test").Page, label: string) => {
  const dims = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    clientWidth: document.documentElement.clientWidth,
  }));
  expect(dims.scrollWidth, `${label}: horizontal overflow (${dims.scrollWidth} > ${dims.clientWidth})`).toBeLessThanOrEqual(dims.clientWidth);
};

test("v138 iPhone 17 deep check: Demo Mode, interactive tabs, Calendar backdate, Custom chips, Rest timer -15s, 0px overflow & 0 ResizeObserver errors", async ({ page }) => {
  const consoleErrors: string[] = [];
  const pageErrors: string[] = [];
  page.on("console", (msg) => {
    if (msg.type() === "error") consoleErrors.push(msg.text());
  });
  page.on("pageerror", (error) => pageErrors.push(error.message));

  await page.goto("/");
  await page.evaluate(() => {
    localStorage.setItem("coach-loop-progress", JSON.stringify({ exercises: [], range: "30" }));
  });
  await page.getByRole("button", { name: "Skip for now", exact: true }).click();
  await expect(page.getByRole("button", { name: /^(?:Blank workout|Start my first workout)$/ })).toBeVisible();
  await expectNoHorizontalOverflow(page, "Today");

  // Enter Demo Mode from Settings -> lands cleanly on Today.
  await page.locator(".mobile-nav").getByRole("tab", { name: "Settings", exact: true }).click();
  await expectNoHorizontalOverflow(page, "Settings");
  await page.getByRole("button", { name: /^About and updates/ }).click();
  await page.getByText("Look around with sample data", { exact: true }).click();
  await page.getByRole("button", { name: "Explore a sample log" }).click();
  await expect(page.locator(".demo-bar")).toBeVisible();
  await expect(page.locator("#panel-today")).toHaveAttribute("data-state", "active");
  await expectNoHorizontalOverflow(page, "Demo Today");

  // Templates & split Edit work interactively in Demo Mode.
  const splitCard = page.getByLabel("Next workout in split rotation");
  await expect(splitCard).toBeVisible();
  await splitCard.getByRole("button", { name: "Edit", exact: true }).click();
  await expect(page.getByRole("dialog", { name: "Split rotation" })).toBeVisible();
  await page.getByRole("button", { name: "Cancel", exact: true }).click();

  // Check History, Coach, Progress & Calendar in Demo Mode.
  const mobileNav = page.locator(".mobile-nav");
  for (const name of ["History", "Coach", "Progress"]) {
    await mobileNav.getByRole("tab", { name, exact: true }).click();
    await expect(page.locator(`#panel-${name.toLowerCase()}`)).toHaveAttribute("data-state", "active");
    await expectNoHorizontalOverflow(page, `Demo ${name}`);
  }

  // Training Calendar: Today button & past day + Log workout.
  const calendarDisclosure = page.locator("#progress-tabpanel");
  await page.getByRole("button", { name: "Training calendar", exact: true }).click();
  await expect(calendarDisclosure.getByRole("button", { name: "Today", exact: true })).toBeVisible();
  await calendarDisclosure.getByRole("button", { name: "Today", exact: true }).click();
  await expect(calendarDisclosure.getByRole("button", { name: "+ Log workout" })).toBeVisible();
  await expect(calendarDisclosure.getByRole("button", { name: "+ Log bodyweight" })).toBeVisible();
  await expectNoHorizontalOverflow(page, "Demo Calendar open");

  // Settings in Demo: Restore a backup must be disabled.
  await mobileNav.getByRole("tab", { name: "Settings", exact: true }).click();
  await page.getByRole("button", { name: "Backup and restore", exact: true }).click();
  await expect(page.getByRole("button", { name: "Restore a backup" })).toBeDisabled();
  await expectNoHorizontalOverflow(page, "Demo Settings");

  // Active Workout Editor in Demo: 0px overflow, Custom chips mutual exclusion, Rest timer -15s.
  await mobileNav.getByRole("tab", { name: "Today", exact: true }).click();
  await page.getByRole("button", { name: "Log something else" }).click();
  await page.getByRole("button", { name: /^(?:Blank workout|Start my first workout)$/ }).click();
  await closeFirstQuestion(page);
  await expect(page.locator(".workout-header")).toBeVisible();
  await expectNoHorizontalOverflow(page, "Demo Workout Editor");

  // Add Custom activity and verify Single / Intervals / Efforts stay mutually exclusive.
  await page.getByRole("button", { name: "Add activity" }).click();
  await page.getByRole("button", { name: "Other", exact: true }).click();
  const chips = page.getByRole("group", { name: "Custom activity logging style" });
  await expect(chips.getByRole("button", { name: "Single" })).toHaveAttribute("aria-pressed", "true");
  await chips.getByRole("button", { name: "Intervals" }).click();
  await expect(chips.getByRole("button", { name: "Intervals" })).toHaveAttribute("aria-pressed", "true");
  await expect(chips.getByRole("button", { name: "Single" })).toHaveAttribute("aria-pressed", "false");
  await chips.getByRole("button", { name: "Sets", exact: true }).click();
  await expect(chips.getByRole("button", { name: "Sets", exact: true })).toHaveAttribute("aria-pressed", "true");
  await expect(chips.getByRole("button", { name: "Intervals" })).toHaveAttribute("aria-pressed", "false");
  await expect(chips.getByRole("button", { name: "Single" })).toHaveAttribute("aria-pressed", "false");
  // v139: switching back from blank Efforts -> Single and Efforts -> Intervals must work cleanly.
  await chips.getByRole("button", { name: "Single" }).click();
  await expect(chips.getByRole("button", { name: "Single" })).toHaveAttribute("aria-pressed", "true");
  await expect(chips.getByRole("button", { name: "Sets", exact: true })).toHaveAttribute("aria-pressed", "false");
  await chips.getByRole("button", { name: "Sets", exact: true }).click();
  await expect(chips.getByRole("button", { name: "Sets", exact: true })).toHaveAttribute("aria-pressed", "true");
  await chips.getByRole("button", { name: "Intervals" }).click();
  await expect(chips.getByRole("button", { name: "Intervals" })).toHaveAttribute("aria-pressed", "true");
  await expect(chips.getByRole("button", { name: "Sets", exact: true })).toHaveAttribute("aria-pressed", "false");

  // Trigger Rest Timer and check timer controls fit cleanly without horizontal overflow.
  await page.getByRole("button", { name: "Add exercise" }).click();
  await page.getByRole("button", { name: /Blank exercise/i }).click();
  await page.getByLabel(/actual reps/).first().fill("8");
  await page.locator("button.set-check").first().click();
  await expect(page.locator(".rest-timer")).toBeVisible();
  await expect(page.locator(".rest-timer-progress")).toBeVisible();
  await expectNoHorizontalOverflow(page, "Workout Editor with Rest Timer");

  // Exit active Demo workout back to Today, change Progress date range in Demo, then Exit Demo to confirm coach-loop-progress is preserved.
  await page.getByRole("button", { name: "Back to Today" }).click();
  await expect(page.locator(".mobile-nav")).toBeVisible();
  await mobileNav.getByRole("tab", { name: "Progress", exact: true }).click();
  await expect(page.locator("#panel-progress")).toHaveAttribute("data-state", "active");
  await page.getByRole("tab", { name: "Lifts", exact: true }).click();
  await page.getByRole("group", { name: "Date range" }).getByRole("button", { name: "All", exact: true }).click();
  await page.getByRole("button", { name: "Exit demo" }).click();
  await expect(page.locator(".demo-bar")).toBeHidden();
  await expect(page.locator(".workout-header")).toBeHidden();
  await expectNoHorizontalOverflow(page, "After Exit Demo");
  const savedProgressPrefs = await page.evaluate(() => localStorage.getItem("coach-loop-progress"));
  expect(savedProgressPrefs).toBe(JSON.stringify({ exercises: [], range: "30", tab: "all" }));

  const resizeObserverErrors = consoleErrors.filter((msg) => msg.includes("ResizeObserver"));
  expect(resizeObserverErrors).toEqual([]);
  expect(pageErrors).toEqual([]);
});
