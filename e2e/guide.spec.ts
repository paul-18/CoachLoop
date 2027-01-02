import { expect, test, type Page } from "@playwright/test";
import { GUIDE_GROUPS, guideTopic } from "../app/domain/guide";
import { makeSeedState, makeSeedWorkout, seedTrainingState } from "./helpers/seed-training-state";

const openGuide = async (page: Page) => {
  await page.goto("/");
  await seedTrainingState(page, makeSeedState([makeSeedWorkout("First", 1)]));
  await page.reload();
  await page.locator(".mobile-nav").getByRole("tab", { name: "Settings", exact: true }).click();
  await page.locator("#settings-guide").click();
  await expect(page.getByRole("heading", { level: 1, name: "How to use the app" })).toBeFocused();
};
/** Waits until the ring and the note have stopped moving. Slow computers draw a few frames a second, and a window may still be opening. */
const settled = (page: Page) => page.evaluate(() => new Promise<void>((resolve) => {
  let last = "", since = performance.now(), frames = 0;
  const look = () => {
    const now = [".guide-ring", ".guide-bubble", '[role="dialog"]', '[role="menu"]'].map((css) => { const box = document.querySelector(css)?.getBoundingClientRect(); return box ? [box.x, box.y, box.width, box.height].map(Math.round).join() : ""; }).join("|");
    const opening = document.getAnimations().some((motion) => motion.playState === "running" && motion.effect?.getComputedTiming().endTime !== Infinity);
    if (now !== last || opening || !document.querySelector(".guide-ring")) { last = now; since = performance.now(); frames = 0; } else frames++;
    if (frames >= 4 && performance.now() - since > 300) resolve(); else requestAnimationFrame(look);
  };
  look();
}));
const sideways = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth - innerWidth);

for (const id of GUIDE_GROUPS.flatMap((group) => group.topics)) {
  test(`guide: ${id} points at real buttons, one after the other`, async ({ page }) => {
    await openGuide(page);
    const topic = guideTopic(id), stops = topic.tour!.stops;
    await page.locator(`#guide-${id}`).click();
    await expect(page.getByRole("heading", { level: 1, name: topic.title })).toBeFocused();
    expect(await sideways(page)).toBeLessThanOrEqual(0);
    await page.locator(".guide-try button").click();
    const bubble = page.locator(".guide-bubble"), ring = page.locator(".guide-ring");
    for (const [index, stop] of stops.entries()) {
      await expect(bubble).toContainText(stop.say);
      await expect(ring).toBeVisible();
      await settled(page);
      if (process.env.GUIDE_SHOTS) await page.screenshot({ path: `${process.env.GUIDE_SHOTS}/${id}-${index + 1}.png` });
      const at = (await ring.boundingBox())!, note = (await bubble.boundingBox())!, screen = page.viewportSize()!;
      expect(note.y).toBeGreaterThanOrEqual(0);
      expect(note.y + note.height).toBeLessThanOrEqual(screen.height);
      // Small targets are never covered by the note.
      if (at.height < 300) expect(note.y >= at.y + at.height || note.y + note.height <= at.y, `${id} ${index + 1}: note covers the button`).toBe(true);
      if (stop.look) await bubble.locator(".is-main").click();
      else await page.mouse.click(at.x + at.width / 2, at.y + at.height / 2);
    }
    await expect(bubble).toHaveCount(0);
    await expect(page.getByRole("heading", { level: 1, name: topic.title })).toBeVisible();
    await expect(page.locator(".demo-bar")).toHaveCount(0);
    // Practice leaves the real log alone.
    await page.locator(".mobile-nav").getByRole("tab", { name: "History", exact: true }).click();
    await expect(page.locator("#panel-history")).toContainText("First");
    await expect(page.locator("#panel-history")).not.toContainText("Upper");
  });
}

test("guide: back goes topic, guide, Settings, and search keeps its words", async ({ page }) => {
  await openGuide(page);
  await page.getByRole("textbox", { name: "Search the guide" }).fill("kg");
  await page.getByRole("button", { name: "Pounds or kilos, and rest time" }).click();
  await page.goBack();
  await expect(page.getByRole("textbox", { name: "Search the guide" })).toHaveValue("kg");
  await page.getByRole("button", { name: "Settings", exact: true }).click();
  await expect(page.locator("#settings-guide")).toBeFocused();
});

test("guide: a menu closed too early shows how to open it again, and the X stays there", async ({ page }) => {
  await openGuide(page);
  await page.locator("#guide-superset").click();
  await page.locator(".guide-try button").click();
  await page.getByRole("button", { name: /^Start Upper Power/ }).click();
  const bubble = page.locator(".guide-bubble");
  await expect(bubble).toContainText("Tap the three dots");
  await page.getByRole("button", { name: "Options for Barbell Bench Press", exact: true }).click();
  await expect(bubble).toContainText("Tap Superset with");
  await page.keyboard.press("Escape");
  await expect(bubble).toContainText("Tap the three dots");
  await bubble.getByRole("button", { name: "Close the guide and stay here" }).click();
  await expect(bubble).toHaveCount(0);
  await expect(page.locator(".demo-bar")).toBeVisible();
});

test("guide: fits small, wide and sideways screens", async ({ page }) => {
  await openGuide(page);
  for (const size of [{ width: 320, height: 640 }, { width: 874, height: 402 }, { width: 1280, height: 800 }]) {
    await page.setViewportSize(size);
    expect(await sideways(page), `guide at ${size.width}`).toBeLessThanOrEqual(0);
  }
});

const startTour = async (page: Page, id: string) => { await page.locator(`#guide-${id}`).click(); await page.locator(".guide-try button").click(); };
/** Does every stop as asked, and checks that the note never hides a small button. */
const walk = async (page: Page, id: Parameters<typeof guideTopic>[0]) => {
  const bubble = page.locator(".guide-bubble"), ring = page.locator(".guide-ring");
  for (const [index, stop] of guideTopic(id).tour!.stops.entries()) {
    await expect(bubble).toContainText(stop.say);
    await expect(ring).toBeVisible();
    await settled(page);
    const at = (await ring.boundingBox())!, note = (await bubble.boundingBox())!, screen = page.viewportSize()!;
    expect(note.y, `${id} ${index + 1}`).toBeGreaterThanOrEqual(0);
    expect(note.y + note.height, `${id} ${index + 1}`).toBeLessThanOrEqual(screen.height);
    if (at.height < 120) expect(note.y >= at.y + at.height || note.y + note.height <= at.y, `${id} ${index + 1}: note covers the button`).toBe(true);
    if (stop.look) await bubble.locator(".is-main").click();
    else await page.mouse.click(at.x + at.width / 2, at.y + at.height / 2);
  }
  await expect(bubble).toHaveCount(0);
};

for (const size of [{ width: 874, height: 402 }, { width: 320, height: 568 }, { width: 1280, height: 800 }]) {
  for (const id of ["workout", "superset", "ai", "units", "ai-gym", "ai-include", "ai-options", "ai-templates"] as const) {
    test(`guide: ${id} works at ${size.width} by ${size.height}`, async ({ page }) => {
      await openGuide(page);
      await page.setViewportSize(size);
      await startTour(page, id);
      await walk(page, id);
    });
  }
}

for (const id of ["tabs", "coach", "ai", "ai-results", "ai-photo", "ai-fix", "about-you", "backup", "activity"] as const) {
  test(`guide: ${id} works before the first workout`, async ({ page }) => {
    await page.goto("/?view=settings");
    await page.locator("#settings-guide").click();
    await startTour(page, id);
    await walk(page, id);
    await page.locator(".mobile-nav").getByRole("tab", { name: "Today", exact: true }).click();
    await expect(page.getByRole("heading", { name: "What are you doing today?" })).toBeVisible();
  });
}

test("guide: practice leaves a workout in progress as it was", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: /^Lifting/ }).click();
  await page.locator(".start-main").click();
  await page.locator(".set-row.is-next .set-check").first().waitFor();
  const name = await page.locator(".workout-header h1").innerText();
  await page.getByRole("button", { name: "Back to today" }).click();
  await page.locator(".mobile-nav").getByRole("tab", { name: "Settings", exact: true }).click();
  await page.locator("#settings-guide").click();
  await startTour(page, "workout");
  await walk(page, "workout");
  await page.reload();
  await expect(page.getByRole("heading", { level: 1, name: "Log a workout" })).toBeVisible();
  await page.locator(".mobile-nav").getByRole("tab", { name: "Today", exact: true }).click();
  await expect(page.locator(".active-workout-card")).toContainText(name);
});

test("guide: going somewhere else offers the way back", async ({ page }) => {
  await openGuide(page);
  await startTour(page, "units");
  await page.locator(".mobile-nav").getByRole("tab", { name: "Progress", exact: true }).click();
  const bubble = page.locator(".guide-bubble");
  await expect(bubble).toContainText("not on the screen");
  await bubble.getByRole("button", { name: "Back to the guide" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Pounds or kilos, and rest time" })).toBeVisible();
});

test("guide: leaving the demo in the middle ends cleanly", async ({ page }) => {
  await openGuide(page);
  await startTour(page, "swap");
  await page.getByRole("button", { name: /^Start Upper Power/ }).click();
  await page.getByRole("button", { name: "Exit demo" }).click();
  await expect(page.locator(".guide-bubble")).toHaveCount(0);
  await expect(page.locator(".demo-bar")).toHaveCount(0);
});

test("guide: a Settings tour leaves no extra steps behind for back", async ({ page }) => {
  await openGuide(page);
  const title = page.getByRole("heading", { level: 1, name: "Pounds or kilos, and rest time" });
  await page.locator("#guide-units").click();
  for (let round = 0; round < 2; round++) {
    await page.locator(".guide-try button").click();
    await page.locator("#settings-defaults").click();
    await page.locator(".guide-bubble .is-main").click();
    await page.locator(".guide-bubble .is-main").click();
    await expect(page.locator(".guide-bubble")).toHaveCount(0);
    await expect(title).toBeVisible();
  }
  await page.goBack();
  await expect(page.getByRole("heading", { level: 1, name: "How to use the app" })).toBeVisible();
  await page.goBack();
  await expect(page.locator("#settings-guide")).toBeVisible();
});

test("guide: going back to the guide during a tour ends it", async ({ page }) => {
  await openGuide(page);
  await startTour(page, "units");
  await page.locator("#settings-defaults").click();
  await expect(page.locator(".guide-bubble")).toContainText("2 of 3");
  await page.goBack();
  await expect(page.locator(".guide-bubble")).toContainText("1 of 3");
  await page.goBack();
  await expect(page.getByRole("heading", { level: 1, name: "Pounds or kilos, and rest time" })).toBeVisible();
  await expect(page.locator(".guide-bubble")).toHaveCount(0);

  await page.locator(".guide-try button").click();
  await page.locator("#settings-guide").dispatchEvent("click");
  await expect(page.getByRole("heading", { level: 1, name: "How to use the app" })).toBeVisible();
  await expect(page.locator(".guide-bubble")).toHaveCount(0);

  await startTour(page, "superset");
  await expect(page.locator(".demo-bar")).toBeVisible();
  await page.goBack();
  await expect(page.getByRole("heading", { level: 1, name: "Pair two exercises (superset)" })).toBeVisible();
  await expect(page.locator(".guide-bubble")).toHaveCount(0);
  await expect(page.locator(".demo-bar")).toHaveCount(0);
});
