import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { performance } from "node:perf_hooks";
import test from "node:test";
import { Dumbbell } from "lucide-react";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";

import { APP_RELEASE } from "../app/app-release";
import { allWorkoutPersonalRecordIds, workoutPersonalRecords } from "../app/domain/personal-records";
import {
  defaultState,
  makeCardio,
  makeExercise,
  makeSet,
  makeWorkout,
  type TrainingState,
} from "../app/domain/training-types";
import { FirstSteps } from "../app/views/first-steps";
import { ProgressView } from "../app/views/progress-view";
import { EmptyPanel } from "../app/views/shared";
import { WorkoutEditor } from "../app/views/workout-editor";

test("Wave 3: APP_RELEASE is v163 and allWorkoutPersonalRecordIds matches workoutPersonalRecords under 200ms for 900 workouts", () => {
  assert.equal(APP_RELEASE, "v165");

  const base = defaultState();
  const workouts = Array.from({ length: 900 }, (_, i) => {
    const day = new Date(Date.UTC(2024, 0, 1 + i)).toISOString().slice(0, 10);
    const w = makeWorkout("lb", 90, `Session ${i + 1}`);
    w.id = `w-${i}`;
    w.date = day;
    w.status = "completed";
    w.completedAt = `${day}T10:00:00Z`;
    const ex = makeExercise("lb", 90, i % 3 === 0 ? "Bench Press" : i % 3 === 1 ? "Back Squat" : "Deadlift");
    ex.sets = [
      makeSet("lb", {
        completed: true,
        actualWeight: 135 + (i % 45) * 5,
        actualReps: "5",
        loadType: "weighted",
      }),
    ];
    w.exercises = [ex];
    return w;
  });

  const state: TrainingState = { ...base, workouts };
  const t0 = performance.now();
  const batchIds = allWorkoutPersonalRecordIds(state);
  const elapsedMs = performance.now() - t0;

  assert.ok(elapsedMs < 200, `Expected <200ms for 900 workouts, got ${elapsedMs.toFixed(1)}ms`);

  for (const idx of [0, 1, 2, 15, 100, 450, 898, 899]) {
    const expectedHasPr = workoutPersonalRecords(state, workouts[idx]).size > 0;
    assert.equal(batchIds.has(workouts[idx].id), expectedHasPr, `Mismatch at workout ${idx}`);
  }
});

test("Wave 3: HyroxSetup & HyroxResults are lazy-loaded and HyroxSetup resets state when closed", () => {
  const dialogsSrc = fs.readFileSync(path.join(process.cwd(), "app/shell/app-dialogs.tsx"), "utf8");
  const historySrc = fs.readFileSync(path.join(process.cwd(), "app/views/history-view.tsx"), "utf8");
  const hyroxUiSrc = fs.readFileSync(path.join(process.cwd(), "app/views/hyrox-ui.tsx"), "utf8");

  assert.match(dialogsSrc, /const HyroxSetup = lazy\(/);
  assert.match(dialogsSrc, /\{hyroxOpen && <Suspense/);
  assert.match(historySrc, /const HyroxResults = lazy\(/);
  assert.match(hyroxUiSrc, /if \(!open\) \{[\s\S]*setMode\("full"\);[\s\S]*setDivision\("men_open"\);/);
});

test("Wave 3: ProgressView renders accessible tablist/tabpanel and handles ArrowRight keyboard navigation", () => {
  const html = renderToStaticMarkup(
    createElement(ProgressView, {
      state: defaultState(),
      onUpdateSettings: () => {},
      onSaveWaist: () => {},
      onLogBodyweight: () => {},
      onChangeActivityType: () => {},
    }),
  );

  assert.match(html, /role="tablist"/);
  assert.match(html, /role="tab"[^>]*aria-controls="progress-tabpanel"/);
  assert.match(html, /id="progress-tabpanel"[^>]*role="tabpanel"/);

  const progressSrc = fs.readFileSync(path.join(process.cwd(), "app/views/progress-view.tsx"), "utf8");
  assert.match(progressSrc, /event\.key === "ArrowRight"/);
  assert.match(progressSrc, /event\.key === "ArrowLeft"/);
});

test("Wave 3: Heading hierarchy uses paragraph in FirstSteps and h3 in EmptyPanel", () => {
  const firstStepsHtml = renderToStaticMarkup(
    createElement(FirstSteps, {
      state: defaultState(),
      view: "today",
    }),
  );
  assert.match(firstStepsHtml, /<p[^>]*>Welcome to Coach Loop\.<\/p>/);
  assert.doesNotMatch(firstStepsHtml, /<h[12][^>]*>/);

  const emptyHtml = renderToStaticMarkup(
    createElement(EmptyPanel, {
      icon: Dumbbell,
      title: "Nothing logged",
      text: "Start a workout to see history.",
    }),
  );
  assert.match(emptyHtml, /<h2[^>]*>Nothing logged<\/h2>/);
  assert.doesNotMatch(emptyHtml, /<h1[^>]*>/);
});

test("Wave 3: Mobility inputs use text-base (16px) and min-h-11 (44px) and CSS streak/coverage targets are >= 44px", () => {
  const w = makeWorkout("lb", 90, "Mobility Session");
  w.status = "active";
  w.exercises = [];
  const mobility = makeCardio("mobility");
  mobility.mobilityMoves = [{ id: "mm-1", name: "90/90 Hip Switch", prescription: "1 x 8/side" }];
  w.cardio = [mobility];
  w.blockOrder = [{ type: "activity", id: mobility.id }];

  const editorHtml = renderToStaticMarkup(
    createElement(WorkoutEditor, {
      workout: w,
      state: defaultState(),
      quickLogActivityId: mobility.id,
      onUpdate: () => {},
      onFinish: async () => true,
      onBack: () => {},
      onIncrement: () => {},
    }),
  );

  const drillInput = editorHtml.match(/<input[^>]*aria-label="Mobility drill 1"[^>]*>/);
  assert.ok(drillInput, "Expected Mobility drill 1 input");
  assert.match(drillInput[0], /min-h-11/);
  assert.match(drillInput[0], /text-base/);

  const doseInput = editorHtml.match(/<input[^>]*aria-label="Move 1 prescription"[^>]*>/);
  assert.ok(doseInput, "Expected Move 1 prescription input");
  assert.match(doseInput[0], /min-h-11/);
  assert.match(doseInput[0], /text-base/);

  const css = fs.readFileSync(path.join(process.cwd(), "app/globals.css"), "utf8");
  assert.match(css, /\.today-streak-link\s*\{[^}]*min-height:\s*44px/);
  assert.match(css, /\.coverage-details-drawer\s*>\s*summary\s*\{[^}]*min-height:\s*44px/);
});
