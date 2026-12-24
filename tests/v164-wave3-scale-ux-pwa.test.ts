import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";

import { APP_RELEASE } from "../app/app-release";
import { defaultState } from "../app/domain/training-types";
import { TodayView } from "../app/views/today-view";

test("Wave 3: APP_RELEASE is v164 and TodayView update badge uses Installed wording", () => {
  assert.equal(APP_RELEASE, "v171");

  const html = renderToStaticMarkup(
    createElement(TodayView, {
      state: defaultState(),
      updateReady: true,
      onOpenUpdate: () => {},
      onHyrox: () => {},
      onStartBlank: () => {},
      onQuickCardio: () => {},
      onImport: () => {},
      onCoach: () => {},
      onResume: () => {},
      onStartPlan: () => {},
      onReschedulePlan: () => {},
      onSkipPlan: () => {},
      onHistory: () => {},
      onBodyweightLog: () => {},
      onTrainingCalendar: () => {},
      syncStatus: "synced",
    }),
  );

  assert.match(html, /aria-label="Installed app version v171 — update available"/);
  assert.doesNotMatch(html, /Published app version/);
});

test("Wave 3 (Option B, BUG-03, UX3-03): ProgressView persists tab, WorkoutApp sets --kb-inset, and Input uses min-h-11 on mobile", () => {
  const progressSrc = fs.readFileSync(path.join(process.cwd(), "app/views/progress-view.tsx"), "utf8");
  assert.match(progressSrc, /JSON\.stringify\(\{\s*exercises:\s*selectedExercises,\s*range,\s*tab:\s*progressTab\s*\}\)/);
  assert.match(progressSrc, /saved\?\.tab\s*&&\s*\["all",\s*"weekly",\s*"strength",\s*"body",\s*"calendar"\]\.includes\(saved\.tab\)/);

  const appSrc = fs.readFileSync(path.join(process.cwd(), "app/workout-app.tsx"), "utf8");
  assert.match(appSrc, /window\.visualViewport/);
  assert.match(appSrc, /--kb-inset/);

  const css = fs.readFileSync(path.join(process.cwd(), "app/globals.css"), "utf8");
  assert.match(css, /var\(--kb-inset,\s*0px\)/);

  const inputSrc = fs.readFileSync(path.join(process.cwd(), "components/ui/input.tsx"), "utf8");
  assert.match(inputSrc, /min-h-11 md:min-h-9/);
});
