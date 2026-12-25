import { expect, test, type Page } from "@playwright/test";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { closeFirstQuestion } from "./helpers/close-first-question";

const noOverflow = async (page: Page) => expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
const putState = (page: Page, edit: string) => page.evaluate(async (source) => {
  const names = (await indexedDB.databases()).map((item) => item.name!);
  for (const name of names) {
    const db = await new Promise<IDBDatabase>((resolve, reject) => { const r = indexedDB.open(name); r.onsuccess = () => resolve(r.result); r.onerror = () => reject(r.error); });
    for (const store of [...db.objectStoreNames]) {
      const tx = db.transaction(store, "readwrite"), os = tx.objectStore(store);
      const keys = await new Promise<IDBValidKey[]>((resolve) => { const r = os.getAllKeys(); r.onsuccess = () => resolve(r.result); });
      for (const key of keys) {
        const value = await new Promise<{ workouts?: { exercises: { sets: { actualWeight: number }[] }[] }[] }>((resolve) => { const r = os.get(key); r.onsuccess = () => resolve(r.result); });
        if (source === "damage" && value?.workouts?.length && os.keyPath === null) { value.workouts[0].exercises[0].sets[0].actualWeight = -5; os.put(value, key); }
      }
      await new Promise((resolve) => { tx.oncomplete = resolve; });
    }
    db.close();
  }
}, edit);

test("v167: number boxes, Coach typing and custom exercises", async ({ page }) => {
  await page.setViewportSize({ width: 402, height: 874 });
  await page.goto("/");
  await page.getByRole("button", { name: "Skip for now", exact: true }).click();

  // Coach note keeps its spaces.
  await page.locator(".mobile-nav").getByRole("tab", { name: "Coach", exact: true }).click();
  const quickNote = page.getByLabel("Anything to add for your AI");
  await quickNote.pressSequentially("emphasize on this today");
  await expect(quickNote).toHaveValue("emphasize on this today");

  await page.locator(".mobile-nav").getByRole("tab", { name: "Today", exact: true }).click();
  await page.getByRole("button", { name: /^(?:Blank workout|Start my first workout)$/ }).click();
  await closeFirstQuestion(page);
  await expect(page.locator(".workout-header")).toBeVisible();

  // The dead button now opens the form with the name filled in.
  await page.getByRole("button", { name: "Add exercise", exact: true }).click();
  const picker = page.getByRole("dialog", { name: "Add exercise" });
  await picker.getByLabel("Search exercises and activities").fill("constructor");
  await picker.getByRole("button", { name: /Create .*constructor.* as Custom/ }).click();
  await expect(picker.getByLabel("Custom exercise name")).toHaveValue("constructor");
  await picker.getByRole("button", { name: /Save & add to workout/ }).click();
  await expect(picker).toBeHidden();
  await expect(page.locator(".workout-header")).toBeVisible();

  // Commas and units.
  const weight = page.getByLabel(/actual weight in pounds/).first();
  await weight.click();
  await weight.pressSequentially("92,5");
  await weight.blur();
  await expect(weight).toHaveValue("92.5");
  await weight.fill("100 kg");
  await expect(page.getByText(/This box is in lb/)).toBeVisible();
  await weight.blur();
  await expect(weight).toHaveValue("92.5");
  await weight.click();
  await weight.selectText();
  await weight.pressSequentially("1,000");
  await expect(page.getByText(/two different numbers/)).toBeVisible();
  await weight.blur();
  await expect(weight).toHaveValue("92.5");
  await noOverflow(page);
  await page.goto("/?view=settings");
  await expect(page.getByRole("button", { name: "Save a backup" })).toBeVisible();
});

test("v167: a log that cannot be opened can be restored from the locked screen", async ({ page }) => {
  await page.setViewportSize({ width: 402, height: 874 });
  await page.goto("/");
  await page.getByRole("button", { name: "Skip for now", exact: true }).click();
  await page.getByRole("button", { name: /^(?:Blank workout|Start my first workout)$/ }).click();
  await closeFirstQuestion(page);
  await expect(page.locator(".workout-header")).toBeVisible();

  // Export a good backup, then break the saved log and recover from the locked screen.
  await page.goto("/?view=settings");
  const downloadPromise = page.waitForEvent("download");
  await page.getByRole("button", { name: "Save a backup" }).click();
  const backup = readFileSync((await (await downloadPromise).path())!, "utf8");
  const file = join(mkdtempSync(join(tmpdir(), "coach-loop-v167-")), "backup.json");
  writeFileSync(file, backup);
  await page.waitForTimeout(300);
  await putState(page, "damage");
  await page.reload();
  await expect(page.getByRole("heading", { name: "Your local log could not be opened" })).toBeVisible();
  await noOverflow(page);
  await page.getByLabel("Backup file").setInputFiles(file);
  const confirm = page.getByRole("alertdialog");
  await expect(confirm).toContainText("1 workout");
  await confirm.getByRole("button", { name: "Restore backup" }).click();
  await expect(page.locator(".mobile-nav")).toBeVisible();
});

test("v167: the save warning leaves Back reachable and offers a backup", async ({ page }) => {
  await page.setViewportSize({ width: 402, height: 874 });
  await page.goto("/");
  await page.getByRole("button", { name: "Skip for now", exact: true }).click();
  await page.getByRole("button", { name: /^(?:Blank workout|Start my first workout)$/ }).click();
  await closeFirstQuestion(page);
  await expect(page.locator(".workout-header")).toBeVisible();
  await page.evaluate(() => { IDBObjectStore.prototype.put = () => { throw new DOMException("full", "QuotaExceededError"); }; });
  await page.getByLabel(/actual weight in pounds/).first().fill("100");
  const banner = page.locator(".save-error-banner");
  await expect(banner).toBeVisible();
  // "Not saved" can add a line to the header, and the warning moves below it a frame later.
  await expect.poll(async () => {
    const box = (await banner.boundingBox())!, header = (await page.locator(".workout-header").boundingBox())!;
    return box.y - (header.y + header.height);
  }).toBeGreaterThanOrEqual(0);
  for (const name of ["Retry save", "Export backup"]) expect((await banner.getByRole("button", { name }).boundingBox())!.height).toBeGreaterThanOrEqual(44);
  await noOverflow(page);
  await page.setViewportSize({ width: 874, height: 402 });
  await noOverflow(page);
  await page.getByRole("button", { name: "Back to today" }).click();
  await expect(page.locator(".workout-header")).toBeHidden();
});

test("v167: a Finish that could not be saved completes on Retry and returns to the tabs", async ({ page }) => {
  await page.setViewportSize({ width: 402, height: 874 });
  await page.goto("/");
  await page.getByRole("button", { name: "Skip for now", exact: true }).click();
  await page.getByRole("button", { name: /^(?:Blank workout|Start my first workout)$/ }).click();
  await closeFirstQuestion(page);
  await page.getByLabel(/actual weight in pounds/).first().fill("100");
  await page.getByLabel(/actual reps/).first().fill("5");
  await page.getByRole("button", { name: /^Complete .*Set 1/i }).first().click();
  await page.waitForTimeout(300);
  await page.evaluate(() => {
    const store = IDBObjectStore.prototype as IDBObjectStore & { realPut?: IDBObjectStore["put"] };
    store.realPut = store.put;
    store.put = () => { throw new DOMException("full", "QuotaExceededError"); };
  });
  await page.getByRole("button", { name: /^Finish/ }).first().click();
  const confirm = page.getByRole("alertdialog");
  await confirm.getByRole("button", { name: /^(Save|Finish)(?! as template)/ }).last().click();
  await expect(confirm.getByRole("alert")).toContainText("Could not save");
  await confirm.getByRole("button", { name: "Keep training" }).click();
  const retry = page.getByRole("button", { name: "Retry action" });
  await expect(retry).toBeVisible();
  await page.evaluate(() => {
    const store = IDBObjectStore.prototype as IDBObjectStore & { realPut?: IDBObjectStore["put"] };
    store.put = store.realPut!;
  });
  await retry.click();
  await expect(page.locator(".workout-header")).toBeHidden();
  await expect(page.locator(".mobile-nav")).toBeVisible();
  await page.reload();
  await page.locator(".mobile-nav").getByRole("tab", { name: "History", exact: true }).click();
  await expect(page.getByText(/1 exercise · 1 set/).first()).toBeVisible();
});
