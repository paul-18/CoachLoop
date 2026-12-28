import { expect, test } from "@playwright/test";

// Bottom toasts sit below the "Last imported plan" bar and clear mobile navigation.
test("bottom toasts stay below the Undo-import bar and clear mobile navigation", async ({ page }) => {
  const pageErrors: string[] = [];
  page.on("pageerror", (error) => pageErrors.push(error.message));

  await page.goto("/");
  await page.getByRole("button", { name: "Skip for now", exact: true }).click();
  await page.getByRole("button", { name: /Import workout/ }).click();
  await expect(page.getByText("Paste your plan")).toBeVisible();
  await page.getByLabel("FITLOG workout text").fill(
    "[FITLOG:3]\nWORKOUT|Test QA session|2026-11-27\nEXERCISE|Barbell Bench Press\nSET|8|100 kg total|RPE 8\nSET|8|100 kg total|RPE 8\nCARDIO|Easy run\nTYPE|run\nMODE|summary\nDURATION|20\n[/FITLOG]",
  );
  await expect(page.getByText("Ready to import")).toBeVisible();
  await page.getByRole("button", { name: "Save for later", exact: true }).click();
  await expect(page.getByRole("dialog")).toBeHidden();
  await expect(page.getByRole("heading", { name: "Test QA session" })).toBeVisible();
  await expect(page.getByText("Last imported plan")).toBeVisible();

  // Trigger a live toast while the Last imported plan bar stays mounted.
  await page.getByRole("button", { name: /^Log something/ }).click();
  await page.getByRole("button", { name: /Ask your AI chat/ }).click();
  const coach = page.getByRole("dialog", { name: "Summary for your AI" });
  await coach.locator("summary", { hasText: "More options" }).click();
  await coach.getByRole("button", { name: /Mark sent without copying/ }).click();
  await expect(page.locator("[data-sonner-toast]").first()).toBeVisible();
  await coach.getByRole("button", { name: "Close", exact: true }).first().click();
  await expect(coach).toBeHidden();

  await page.evaluate(() => window.scrollTo(0, 0));
  const readGeometry = () =>
    page.evaluate(() => {
      const toaster = document.querySelector("[data-sonner-toaster]");
      const toast = document.querySelector("[data-sonner-toast]") ?? toaster;
      const bar = document.querySelector(".reliability-bar");
      const nav = document.querySelector(".mobile-nav");
      const tRect = toast?.getBoundingClientRect() ?? null;
      const bRect = bar?.getBoundingClientRect() ?? null;
      const nRect = nav ? nav.getBoundingClientRect() : null;
      return {
        hasToaster: Boolean(toaster),
        hasToast: Boolean(toast),
        hasBar: Boolean(bar),
        toasterTop: tRect?.top ?? null,
        toasterBottom: tRect?.bottom ?? null,
        toasterCenter: tRect ? (tRect.left + tRect.right) / 2 : null,
        viewportCenter: window.innerWidth / 2,
        barBottom: bRect?.bottom ?? null,
        navTop: nRect?.top ?? null,
      };
    });

  await expect
    .poll(async () => {
      const g = await readGeometry();
      return g.hasToast && g.hasBar && g.toasterTop !== null && g.toasterTop >= 0;
    })
    .toBe(true);

  // The message slides in from below: measure where it comes to rest.
  let last: number | null = null;
  await expect.poll(async () => { const { toasterBottom } = await readGeometry(); const still = toasterBottom !== null && toasterBottom === last; last = toasterBottom; return still; }).toBe(true);

  const geometry = await readGeometry();
  expect(geometry.hasToast).toBe(true);
  expect(geometry.hasBar).toBe(true);
  expect(geometry.toasterTop!).toBeGreaterThanOrEqual(0);
  expect(geometry.toasterBottom! - geometry.toasterTop!).toBeLessThanOrEqual(96);
  expect(Math.abs(geometry.toasterCenter! - geometry.viewportCenter)).toBeLessThanOrEqual(4);
  if (geometry.navTop !== null) {
    expect(geometry.toasterBottom!).toBeLessThanOrEqual(geometry.navTop + 2);
  }

  expect(pageErrors).toEqual([]);
});
