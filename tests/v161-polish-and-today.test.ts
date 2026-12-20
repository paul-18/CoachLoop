import assert from "node:assert/strict";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";

import { APP_RELEASE } from "../app/app-release";
import { defaultState, localDate, makeCardio, makeSet, makeWorkout, uid } from "../app/domain/training-types";
import { TodayView } from "../app/views/today-view";
import { QuickActivityReview } from "../app/views/quick-activity-review";
import { WorkoutEditor } from "../app/views/workout-editor";
import { Toaster } from "../components/ui/sonner";

test("v161: release is v161 and Toaster is configured as top-center single-pill without expand", () => {
  assert.equal(APP_RELEASE, "v161");
  const element = Toaster({ position: "top-center" });
  assert.equal(element.props.visibleToasts, 1);
  assert.equal(element.props.duration, 3500);
  assert.equal("expand" in element.props, false);
});

test("v161 Option C + P3: Today renders snapshot tiles, Recent session, unified goal copy, and collapses empty Templates", () => {
  const today = localDate();
  const yesterday = (() => {
    const d = new Date(`${today}T12:00:00`);
    d.setDate(d.getDate() - 1);
    return localDate(d);
  })();
  const futureDate = (() => {
    const d = new Date(`${today}T12:00:00`);
    d.setDate(d.getDate() + 14);
    return localDate(d);
  })();

  const state = defaultState();
  const done = makeWorkout("lb", 90);
  done.name = "Upper Strength";
  done.date = yesterday;
  done.status = "completed";
  done.completedAt = `${yesterday}T12:00:00.000Z`;
  done.exercises[0]!.sets[0] = makeSet("lb", { completed: true, actualWeight: 185, actualReps: "5" });
  state.workouts = [done];
  state.bodyweightEntries = [
    { id: uid("bw"), date: yesterday, weight: 176.4, unit: "lb", updatedAt: `${yesterday}T08:00:00.000Z` },
  ];
  state.scheduleContext.events = [
    { id: uid("ev"), date: futureDate, label: "Force Test", updatedAt: `${today}T08:00:00.000Z` },
  ];

  const html = renderToStaticMarkup(
    createElement(TodayView, {
      state,
      onHyrox: () => {},
      onStartBlank: () => {},
      onQuickCardio: () => {},
      onImport: () => {},
      onImportTemplates: () => {},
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

  assert.match(html, /data-v161="today-snapshot-grid"/);
  assert.match(html, /176\.4 lb/);
  assert.match(html, /Force Test/);
  assert.match(html, /14 days/);
  assert.match(html, /data-v161="today-recent-session"/);
  assert.match(html, /Upper Strength/);
  assert.match(html, /Yesterday/);
  assert.match(html, /\/5 goal/);
  assert.match(html, /Import template/);
  assert.doesNotMatch(html, /Save reusable workouts from History/);
});

test("v161 D1/D2/P4: QuickActivityReview removes duplicate heading, uses 2-col grid, and shows Offline status", () => {
  const workout = makeWorkout("lb", 90);
  workout.exercises = [];
  workout.cardio = [makeCardio("run")];

  const html = renderToStaticMarkup(
    createElement(QuickActivityReview, {
      workout,
      unit: "lb",
      isOffline: true,
      onUpdate: () => {},
      onFinish: async () => true,
      onBack: () => {},
      onOpenFullEditor: () => {},
    }),
  );

  assert.doesNotMatch(html, /<h2[^>]*>Log Run<\/h2>/);
  assert.match(html, /grid-cols-2/);
  assert.match(html, /Offline · saved locally/);
});

test("v161 D1/D3/P1/P2: WorkoutEditor shows Offline status, abbreviated progress, inline Last pill, and Circuit Back to simple", () => {
  const state = defaultState();
  const prior = makeWorkout("lb", 90);
  prior.status = "completed";
  prior.date = "2026-12-01";
  prior.completedAt = "2026-12-01T12:00:00.000Z";
  prior.exercises[0]!.name = "Barbell Bench Press";
  prior.exercises[0]!.sets[0] = makeSet("lb", { loadType: "weighted", completed: true, actualWeight: 175, actualReps: "3" });
  state.workouts = [prior];

  const current = makeWorkout("lb", 90);
  current.exercises[0]!.name = "Barbell Bench Press";
  current.exercises[0]!.sets = [
    makeSet("lb", { warmup: true }),
    makeSet("lb", { completed: true, actualWeight: 175, actualReps: "3" }),
  ];
  const circuit = makeCardio("circuit");
  circuit.segments = [
    { id: uid("seg"), kind: "other", plannedDurationSec: 45, actualDurationSec: null, plannedDistanceM: null, actualDistanceM: null, status: "unknown" },
  ];
  current.cardio = [circuit];
  current.blockOrder = [
    { type: "exercise", id: current.exercises[0]!.id },
    { type: "activity", id: circuit.id },
  ];

  const html = renderToStaticMarkup(
    createElement(WorkoutEditor, {
      workout: current,
      state,
      isOffline: true,
      onUpdate: () => {},
      onFinish: async () => true,
      onBack: () => {},
      onIncrement: () => {},
    }),
  );

  assert.match(html, /Offline · saved locally/);
  assert.match(html, /1\/1 sets · 0\/1 WU/);
  assert.match(html, /Last: 175 lb × 3/);

  const circuitOnly = makeWorkout("lb", 90);
  circuitOnly.exercises = [];
  circuitOnly.cardio = [circuit];
  circuitOnly.blockOrder = [{ type: "activity", id: circuit.id }];
  const circuitHtml = renderToStaticMarkup(
    createElement(WorkoutEditor, {
      workout: circuitOnly,
      state,
      quickLogActivityId: circuit.id,
      onUpdate: () => {},
      onFinish: async () => true,
      onBack: () => {},
      onIncrement: () => {},
    }),
  );
  assert.match(circuitHtml, /Back to simple/);
});
