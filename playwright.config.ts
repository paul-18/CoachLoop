import { defineConfig, devices } from "@playwright/test";

export default defineConfig({
  testDir: "./e2e",
  fullyParallel: true,
  retries: process.env.CI ? 1 : 0,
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
      testMatch: ["**/mobile-navigation.spec.ts", "**/dialog-escape.spec.ts", "**/date-picker.spec.ts", "**/modal-close.spec.ts", "**/finish-empty.spec.ts", "**/toast-offset.spec.ts", "**/large-backup.spec.ts", "**/v127-regressions.spec.ts", "**/v128-regressions.spec.ts", "**/v129-features.spec.ts", "**/v130-fixes.spec.ts", "**/v131-ux-and-bodyweight.spec.ts", "**/v132-qol-and-intervals.spec.ts", "**/v140-offline-and-overflow.spec.ts", "**/v142-audit-fixes.spec.ts", "**/v150-input-scroll.spec.ts", "**/v150-touch-and-landscape.spec.ts", "**/v158-live-fixes.spec.ts", "**/v165-exercise-picker.spec.ts", "**/v167-data-safety.spec.ts", "**/v168-consistent-numbers.spec.ts", "**/v169-workout-flow.spec.ts", "**/v170-names-and-history.spec.ts", "**/v171-share-and-context.spec.ts", "**/v172-goals-and-themes.spec.ts", "**/v173-names-and-plans.spec.ts", "**/v174-iphone-fixes.spec.ts", "**/v175-simpler-start.spec.ts", "**/v176-iphone-backup.spec.ts", "**/v179-interval-run.spec.ts", "**/v180-progress.spec.ts", "**/v182-bodyweight-chart.spec.ts", "**/v183-settings.spec.ts", "**/v184-start-and-add.spec.ts", "**/v185-calmer-tabs.spec.ts", "**/v186-one-look.spec.ts", "**/v187-words-holds.spec.ts", "**/v188-final-round.spec.ts", "**/v189-sleds.spec.ts", "**/v190-previews.spec.ts"],
      use: { ...devices["iPhone 13"], browserName: "webkit" },
    },
    {
      name: "webkit-iphone17",
      // iPhone 17 standalone PWA: the installed app has no Safari chrome, so
      // the viewport approaches the 402x874 screen size (the preset's own
      // viewport is 402x681 for in-browser Safari).
      testMatch: ["**/iphone17-viewport.spec.ts", "**/v138-iphone17-deep.spec.ts", "**/v140-offline-and-overflow.spec.ts", "**/v142-audit-fixes.spec.ts", "**/v150-input-scroll.spec.ts", "**/v150-touch-and-landscape.spec.ts", "**/v158-live-fixes.spec.ts", "**/v165-exercise-picker.spec.ts", "**/v167-data-safety.spec.ts", "**/v168-consistent-numbers.spec.ts", "**/v169-workout-flow.spec.ts", "**/v170-names-and-history.spec.ts", "**/v171-share-and-context.spec.ts", "**/v172-goals-and-themes.spec.ts", "**/v173-names-and-plans.spec.ts", "**/v174-iphone-fixes.spec.ts", "**/v175-simpler-start.spec.ts", "**/v176-iphone-backup.spec.ts", "**/v179-interval-run.spec.ts", "**/v180-progress.spec.ts", "**/v182-bodyweight-chart.spec.ts", "**/v183-settings.spec.ts", "**/v184-start-and-add.spec.ts", "**/v185-calmer-tabs.spec.ts", "**/v186-one-look.spec.ts", "**/v187-words-holds.spec.ts", "**/v188-final-round.spec.ts", "**/v189-sleds.spec.ts", "**/v190-previews.spec.ts"],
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
