import { defineConfig, devices } from "@playwright/test";

/** Older specs written for the 390px phone. Everything else, and every new spec, runs once at the iPhone 17 size.
 * Tests that care about other widths set them themselves; only the overflow sweep needs both phones. */
const smallerPhoneOnly = [
  "**/mobile-navigation.spec.ts",
  "**/dialog-escape.spec.ts",
  "**/date-picker.spec.ts",
  "**/modal-close.spec.ts",
  "**/finish-empty.spec.ts",
  "**/toast-offset.spec.ts",
  "**/large-backup.spec.ts",
  "**/v127-regressions.spec.ts",
  "**/v128-regressions.spec.ts",
  "**/v129-features.spec.ts",
  "**/v130-fixes.spec.ts",
  "**/v131-ux-and-bodyweight.spec.ts",
  "**/v132-qol-and-intervals.spec.ts",
];

export default defineConfig({
  testDir: "./e2e",
  fullyParallel: true,
  retries: process.env.CI ? 1 : 0,
  // More than two browsers on a GitHub machine makes slow tests time out; add a machine in tests.yml instead.
  workers: process.env.CI ? 2 : undefined,
  reporter: "list",
  timeout: 30_000,
  use: {
    ...devices["iPhone 13"],
    baseURL: "http://127.0.0.1:4173",
    browserName: "webkit",
    trace: "retain-on-failure",
  },
  projects: [
    {
      name: "webkit",
      testMatch: [...smallerPhoneOnly, "**/v140-offline-and-overflow.spec.ts"],
      use: { ...devices["iPhone 13"], browserName: "webkit" },
    },
    {
      name: "webkit-iphone17",
      // iPhone 17 standalone PWA: the installed app has no Safari chrome, so
      // the viewport approaches the 402x874 screen size (the preset's own
      // viewport is 402x681 for in-browser Safari).
      testIgnore: smallerPhoneOnly,
      use: { ...devices["iPhone 17"], viewport: { width: 402, height: 874 }, browserName: "webkit" },
    },
  ],
  webServer: {
    command: "node_modules/.bin/vite preview --host 127.0.0.1 --port 4173 --strictPort",
    url: "http://127.0.0.1:4173/",
    reuseExistingServer: !process.env.CI,
    timeout: 30_000,
  },
});
