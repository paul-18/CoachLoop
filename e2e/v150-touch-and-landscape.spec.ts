import { expect, test } from "@playwright/test";
import { closeFirstQuestion } from "./helpers/close-first-question";

test("Step 19: workout editor icon buttons and calendar day cells are >= 44x44 at 390x844 with zero overflow", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await page.getByRole("button", { name: "Skip for now", exact: true }).click();
  await page.locator(".mobile-nav").getByRole("tab", { name: "Settings", exact: true }).click();
  await page.getByRole("button", { name: /^About and updates/ }).click();
  await page.getByText("Look around with sample data", { exact: true }).click();
  await page.getByRole("button", { name: "Explore a sample log" }).click();
  await expect(page.locator(".demo-bar")).toBeVisible();

  // 1. Progress -> Calendar day cells >= 44x44 at 390px without overflow
  await page.locator(".mobile-nav").getByRole("tab", { name: "Progress" }).click();
  await page.getByRole("button", { name: "Training calendar", exact: true }).click();
  const calMetrics = await page.evaluate(() => {
    const days = Array.from(document.querySelectorAll<HTMLElement>(".calendar-day"));
    const rects = days.map((el) => el.getBoundingClientRect());
    const minW = Math.min(...rects.map((r) => r.width));
    const minH = Math.min(...rects.map((r) => r.height));
    return {
      count: days.length,
      minW,
      minH,
      overflow: document.documentElement.scrollWidth - window.innerWidth,
    };
  });
  expect(calMetrics.count).toBeGreaterThan(0);
  expect(calMetrics.overflow).toBeLessThanOrEqual(0);
  expect(calMetrics.minW).toBeGreaterThanOrEqual(43.5);
  expect(calMetrics.minH).toBeGreaterThanOrEqual(43.5);

  // 2. Workout editor icon buttons >= 44x44
  await page.locator(".mobile-nav").getByRole("tab", { name: "Today" }).click();
  await page.getByRole("button", { name: "Log something else" }).click();
  await page.getByRole("button", { name: /^(?:Blank workout|Start my first workout)$/ }).click();
  await closeFirstQuestion(page);
  await expect(page.locator(".workout-header")).toBeVisible();

  const editorButtons = await page.evaluate(() => {
    const buttons = Array.from(document.querySelectorAll<HTMLElement>(".workout-shell button"))
      .filter((el) => {
        const r = el.getBoundingClientRect();
        return r.width > 0 && r.height > 0 && getComputedStyle(el).display !== "none";
      });
    return buttons.map((el) => {
      const r = el.getBoundingClientRect();
      return {
        label: el.getAttribute("aria-label") || el.textContent?.trim() || el.className,
        width: r.width,
        height: r.height,
      };
    });
  });
  for (const btn of editorButtons) {
    expect(btn.width, `${btn.label} width`).toBeGreaterThanOrEqual(43.5);
    expect(btn.height, `${btn.label} height`).toBeGreaterThanOrEqual(43.5);
  }
});

test("Step 19: desktop rail-tab >= 44px at 1280x800 and 874x402 landscape Today clears mobile-nav", async ({ page }) => {
  // Desktop 1280x800 rail-tab height
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto("/");
  await expect(page.locator(".rail-tab").first()).toBeVisible();
  const railHeights = await page.evaluate(() =>
    Array.from(document.querySelectorAll<HTMLElement>(".rail-tab")).map((el) => el.getBoundingClientRect().height),
  );
  expect(railHeights.length).toBe(5);
  for (const h of railHeights) {
    expect(h).toBeGreaterThanOrEqual(44);
  }

  // Landscape 874x402 Today clearance
  await page.setViewportSize({ width: 874, height: 402 });
  await page.locator(".mobile-nav").getByRole("tab", { name: "Settings", exact: true }).click();
  await page.getByRole("button", { name: /^About and updates/ }).click();
  await page.getByText("Look around with sample data", { exact: true }).click();
  await page.getByRole("button", { name: "Explore a sample log" }).click();
  await expect(page.locator(".demo-bar")).toBeVisible();
  const splitCard = page.locator(".split-next-card");
  await expect(splitCard).toBeVisible();
  const startBtn = splitCard.getByRole("button", { name: "Start" });
  await startBtn.scrollIntoViewIfNeeded();
  const landscapeMetrics = await page.evaluate(() => {
    const nav = document.querySelector<HTMLElement>(".mobile-nav")!.getBoundingClientRect();
    const start = document.querySelector<HTMLElement>(".split-next-actions button")!.getBoundingClientRect();
    const exitDemo = document.querySelector<HTMLElement>(".demo-bar button")!.getBoundingClientRect();
    return {
      overflow: document.documentElement.scrollWidth - window.innerWidth,
      startBottom: start.bottom,
      navTop: nav.top,
      navHeight: nav.height,
      exitDemoHeight: exitDemo.height,
    };
  });
  expect(landscapeMetrics.overflow).toBeLessThanOrEqual(0);
  expect(landscapeMetrics.startBottom).toBeLessThanOrEqual(landscapeMetrics.navTop);
  expect(landscapeMetrics.navHeight).toBeLessThanOrEqual(52);
  expect(landscapeMetrics.exitDemoHeight).toBeGreaterThanOrEqual(44);
});

test("v151: Coach Preview exact text has zero horizontal scroll at 390x844", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await page.locator(".mobile-nav").getByRole("tab", { name: "Coach", exact: true }).click();
  await page.getByLabel("Anything to add for your AI").fill("VeryLongUnbrokenTokenWithoutSpaces_1234567890_ABCDEFGHIJKLMNOPQRSTUVWXYZ_1234567890");
  await page.locator(".coach-change > summary").click();
  await page.getByText("Preview exact text", { exact: true }).click();
  const metrics = await page.evaluate(() => {
    const pre = Array.from(document.querySelectorAll<HTMLElement>("pre")).find((el) => el.offsetParent !== null);
    return pre ? { scrollWidth: pre.scrollWidth, clientWidth: pre.clientWidth, docOverflow: document.documentElement.scrollWidth - window.innerWidth } : null;
  });
  expect(metrics).not.toBeNull();
  expect(metrics!.scrollWidth).toBeLessThanOrEqual(metrics!.clientWidth + 1);
  expect(metrics!.docOverflow).toBeLessThanOrEqual(0);
});
