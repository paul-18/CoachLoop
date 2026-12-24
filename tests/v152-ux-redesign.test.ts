import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";

import { defaultState, localDate, makeWorkout } from "../app/domain/training-types";
import { SessionReceiptCard } from "../app/views/session-receipt";
import { TodayView } from "../app/views/today-view";

function noop() {}

function renderToday(state: ReturnType<typeof defaultState>) {
  return renderToStaticMarkup(
    createElement(TodayView, {
      state,
      onHyrox: noop,
      onStartBlank: noop,
      onQuickCardio: noop,
      onImport: noop,
      onCoach: noop,
      onResume: noop,
      onStartPlan: noop,
      onReschedulePlan: noop,
      onSkipPlan: noop,
      onHistory: noop,
      onBodyweightLog: noop,
      onTrainingCalendar: noop,
      syncStatus: "synced",
    }),
  );
}

test("V152-1: Today state machine renders Scheduled Today hero above split, Active progress bar, and Post-workout strip", () => {
  const today = localDate();
  const state = defaultState();

  // State 2: Scheduled Today hero above Split Rotation
  const tpl = { ...makeWorkout("lb", 90, "Split Push"), id: "tpl-1", status: "planned" as const, isTemplate: true, date: today };
  const todayPlan = { ...makeWorkout("lb", 90, "Scheduled Upper"), id: "plan-today", status: "planned" as const, date: today };
  state.workouts = [tpl, todayPlan];
  state.settings.splitRotation = { templateIds: ["tpl-1"], lastCompletedTemplateId: null, updatedAt: new Date().toISOString() };

  const scheduledHtml = renderToday(state);
  const heroIdx = scheduledHtml.indexOf('data-v152="today-hero"');
  const splitIdx = scheduledHtml.indexOf("split-next-card today-split-secondary");
  assert.ok(heroIdx > 0 && splitIdx > heroIdx, "Scheduled Today hero should render above secondary Split card");

  // State 3: Post-workout strip when a session was completed today and nothing is scheduled
  const doneToday = { ...makeWorkout("lb", 90, "Morning Bench"), id: "done-1", status: "completed" as const, date: today, completedAt: new Date().toISOString() };
  doneToday.exercises[0].sets[0].completed = true;
  doneToday.exercises[0].sets[0].actualReps = "5";
  state.workouts = [tpl, doneToday];
  const postHtml = renderToday(state);
  assert.match(postHtml, /data-v152="today-done-strip"/);
  assert.match(postHtml, /Logged today/);

  // State 1: Active workout shows live progress bar
  const active = { ...makeWorkout("lb", 90, "Live Session"), id: "act-1", status: "active" as const, date: today };
  active.exercises[0].sets[0].completed = true;
  state.workouts = [active];
  const activeHtml = renderToday(state);
  assert.match(activeHtml, /active-progress-track/);
  assert.match(activeHtml, /1\/3 done/);
});

test("V152-2: Workout Editor uses set-card grid markers and unit-aware heading", () => {
  const editor = ["workout-editor", "activity-editor", "exercise-editor"].map((name) => fs.readFileSync(path.join(process.cwd(), `app/views/${name}.tsx`), "utf8")).join("\n");
  const css = fs.readFileSync(path.join(process.cwd(), "app/globals.css"), "utf8");
  assert.match(editor, /data-v152="set-card"/);
  assert.match(editor, /Weight\{hasMixedUnits \? "" : ` \(\$\{refSet\?\.unit \?\? defaultUnit\}\)`\}/);
  assert.match(css, /\[V152-2: SET-CARD-GRID\]/);
  assert.match(css, /\.set-row\.compact-set-row\[data-v152="set-card"\]/);
});

test("V152-3: SessionReceiptCard renders hero stat and PR spotlight chips", () => {
  const workout = makeWorkout("lb", 90, "Upper Power");
  workout.status = "completed";
  workout.exercises[0].sets[0].completed = true;
  workout.exercises[0].sets[0].actualReps = "5";
  workout.exercises[0].sets[0].actualWeight = 185;

  const html = renderToStaticMarkup(
    createElement(SessionReceiptCard, {
      receipt: {
        workout,
        unit: "lb",
        prCount: 2,
        prLabels: ["Barbell Bench Press · Estimated best PR", "Barbell Row · Load PR"],
        streakWeeks: 3,
      },
      onDismiss: () => {},
    }),
  );
  assert.match(html, /data-v152="session-receipt"/);
  assert.match(html, /Barbell Bench Press · Estimated best PR/);
  assert.match(html, /Barbell Row · Load PR/);
});
