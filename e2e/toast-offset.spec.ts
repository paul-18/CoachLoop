import { expect, test } from "@playwright/test";

// Bottom toasts sit below the "Last imported plan" bar and clear mobile navigation.
test("bottom toasts stay below the Undo-import bar and clear mobile navigation", async ({ page }) => {
  const pageErrors: string[] = [];
  page.on("pageerror", (error) => pageErrors.push(error.message));

  await page.goto("/");
  await page.getByRole("button", { name: "Start blank", exact: true }).click();
  await page.getByRole("button", { name: /Import workout/ }).click();
  await expect(page.getByText("Bring a workout in")).toBeVisible();
  await page.getByLabel("FITLOG workout text").fill(
    "[FITLOG:3]\nWORKOUT|Test QA session|2026-11-27\nEXERCISE|Barbell Bench Press\nSET|8|100 kg total|RPE 8\nSET|8|100 kg total|RPE 8\nCARDIO|Easy run\nTYPE|run\nMODE|summary\nDURATION|20\n[/FITLOG]",
  );
  await expect(page.getByText("Ready to import")).toBeVisible();
  await page.getByRole("button", { name: "Save for later", exact: true }).click();
  await expect(page.getByRole("dialog")).toBeHidden();
  await expect(page.getByRole("heading", { name: "Test QA session" })).toBeVisible();
  await expect(page.getByText("Last imported plan")).toBeVisible();

  // Trigger a live toast while the Last imported plan bar stays mounted.
  await page.getByRole("button", { name: /Ask your AI chat/ }).click();
  const coach = page.getByRole("dialog", { name: "Build your coach brief" });
  await coach.locator("summary", { hasText: "More options" }).click();
  await coach.getByRole("button", { name: /Mark sent without copying/ }).click();
  await expect(page.locator("[data-sonner-toast]").first()).toBeVisible();
  await coach.getByRole("button", { name: "Close", exact: true }).first().click();

  await page.evaluate(() => window.scrollTo(0, 0));
  const geometry = await page.evaluate(() => {
    const toaster = document.querySelector("[data-sonner-toaster]");
    const bar = document.querySelector(".reliability-bar");
    const nav = document.querySelector(".mobile-nav");
    if (!toaster || !bar) return null;
    const tRect = toaster.getBoundingClientRect();
    const bRect = bar.getBoundingClientRect();
    const nRect = nav ? nav.getBoundingClientRect() : null;
    return { toasterTop: tRect.top, toasterBottom: tRect.bottom, toasterCenter: (tRect.left + tRect.right) / 2, viewportCenter: window.innerWidth / 2, barBottom: bRect.bottom, navTop: nRect?.top ?? null };
  });
  expect(geometry).not.toBeNull();
  expect(geometry!.toasterTop).toBeGreaterThanOrEqual(0);
  expect(geometry!.toasterBottom - geometry!.toasterTop).toBeLessThanOrEqual(96);
  expect(Math.abs(geometry!.toasterCenter - geometry!.viewportCenter)).toBeLessThanOrEqual(4);
  if (geometry!.navTop !== null) {
    expect(geometry!.toasterBottom).toBeLessThanOrEqual(geometry!.navTop + 2);
  }

  expect(pageErrors).toEqual([]);
});
