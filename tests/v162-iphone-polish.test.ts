import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";

import { defaultState, localDate, makeCardio, makeSet, makeWorkout, uid } from "../app/domain/training-types";
import { ProgressView } from "../app/views/progress-view";
import { ReliabilityBar } from "../app/views/reliability-bar";
import { TodayView } from "../app/views/today-view";
import { WorkoutEditor } from "../app/views/workout-editor";

test("v162: top toast is centered, and coverage detail uses var(--lime)", () => {
  const css = fs.readFileSync(path.join(process.cwd(), "app/globals.css"), "utf8");
  assert.match(css, /\[data-sonner-toaster\]\[data-y-position="top"\][^}]*left:\s*50%[^}]*translateX\(-50%\)/);
  assert.match(css, /\.coverage-detail\s*>\s*strong\s*\{[^}]*color:\s*var\(--lime\)/);
  assert.doesNotMatch(css, /#b7d987/);
});

test("v162: StrengthCoverageCard merges totals & matching into one drawer", () => {
  const html = renderToStaticMarkup(
    createElement(ProgressView, {
      state: defaultState(),
      initialTab: "strength",
      onUpdateSettings: () => {},
      onSaveWaist: () => {},
      onLogBodyweight: () => {},
      onChangeActivityType: () => {},
    }),
  );
  assert.match(html, /data-v162="coverage-details-drawer"/);
  assert.match(html, /All muscles &amp; how sets count/);
  assert.doesNotMatch(html, /View all muscle totals/);
  assert.doesNotMatch(html, /How exercises are matched/);
  assert.doesNotMatch(html, /credit came from/);
});

test("v162: TodayView uses Start workout on scheduled hero, omits year on near-term event, and ReliabilityBar supports dismiss", () => {
  const today = localDate();
  const nearDate = (() => {
    const d = new Date(`${today}T12:00:00`);
    d.setDate(d.getDate() + 29);
    return localDate(d);
  })();

  const state = defaultState();
  const planned = makeWorkout("lb", 90);
  planned.name = "Post-Travel Lower Force Ramp-In";
  planned.date = today;
  planned.status = "planned";
  state.workouts = [planned];
  state.scheduleContext.events = [
    { id: uid("ev"), date: nearDate, label: "Force Test", updatedAt: `${today}T08:00:00.000Z` },
  ];

  const html = renderToStaticMarkup(
    createElement(TodayView, {
      state,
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

  assert.match(html, /Start workout<\/button>/);
  assert.doesNotMatch(html, /Start Post-Travel Lower Force Ramp-In<\/button>/);
  assert.doesNotMatch(html, /\d{4} target/);

  const barHtml = renderToStaticMarkup(
    createElement(ReliabilityBar, { onUndo: () => {}, onDismiss: () => {} }),
  );
  assert.match(barHtml, /Dismiss last imported plan bar/);
});

test("v162: WorkoutEditor abbreviates card/header badges, pairs Effort+Note, and widens Mobility without Contact AutoFill", () => {
  const state = defaultState();
  const workout = makeWorkout("lb", 90);
  workout.exercises[0]!.sets = [
    makeSet("lb", { warmup: true }),
    makeSet("lb", { loadType: "weighted", plannedWeight: 135, plannedReps: "5" }),
  ];
  const sled = makeCardio("force");
  sled.loggingStyle = "efforts";
  sled.efforts = [
    { id: uid("eff"), plannedDistanceM: 20, actualDistanceM: null, plannedDurationSec: null, actualDurationSec: null, plannedLoad: 135, actualLoad: null, completed: false },
  ];
  const mobility = makeCardio("mobility");
  mobility.mobilityMoves = [{ id: uid("mv"), name: "Gentle hamstring floss", prescription: "1 x 8/side" }];
  workout.cardio = [sled, mobility];
  workout.blockOrder = [
    { type: "exercise", id: workout.exercises[0]!.id },
    { type: "activity", id: sled.id },
    { type: "activity", id: mobility.id },
  ];

  const html = renderToStaticMarkup(
    createElement(WorkoutEditor, {
      workout,
      state,
      quickLogActivityId: mobility.id,
      onUpdate: () => {},
      onFinish: async () => true,
      onBack: () => {},
      onIncrement: () => {},
    }),
  );

  assert.match(html, /[A-Za-z] 0\/1 set\b/);
  assert.match(html, /0\/1 sets · 0\/1 warm-up/);
  assert.match(html, /exercise-footer-disclosures/);
  // v174: named moves read as a list; the fields open with Edit moves.
  assert.match(html, /<ul class="mobility-list"><li><span>Gentle hamstring floss<\/span><strong>1 × 8\/side<\/strong>/);
  assert.match(html, /Edit moves/);
  assert.match(html, /autoComplete="off"/);
  assert.doesNotMatch(html, /aria-label="Move 1 name"/);
});
