import assert from "node:assert/strict";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";

import { defaultState, localDate, makeWorkout } from "../app/domain/training-types";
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

test("Step 16: when a workout is scheduled for today alongside a split rotation, only today's scheduled workout gets primary lime Start", () => {
  const today = localDate();
  const state = defaultState();

  const tpl = {
    ...makeWorkout("lb", 90, "Push Template"),
    id: "tpl-1",
    status: "planned" as const,
    isTemplate: true,
    date: today,
  };
  const todayPlan = {
    ...makeWorkout("lb", 90, "Today Scheduled Lift"),
    id: "plan-today",
    status: "planned" as const,
    date: today,
  };
  state.workouts = [tpl, todayPlan];
  state.settings.splitRotation = {
    templateIds: ["tpl-1"],
    lastCompletedTemplateId: null,
    updatedAt: new Date().toISOString(),
  };

  const html = renderToday(state);
  const limeStartMatches = html.match(/<button[^>]*data-primary-start="true"[^>]*>.*?Start<\/button>/g) ?? [];
  assert.equal(limeStartMatches.length, 1, `Expected 1 primary lime Start CTA, got ${limeStartMatches.length}`);
  assert.equal((html.match(/data-primary-start="true"/g) ?? []).length, 1);
  assert.match(limeStartMatches[0]!, /aria-label="Start [^"]*"[^>]*today-main-button|today-main-button[^>]*aria-label="Start [^"]*"/);
});

test("Step 16: when no workout is scheduled for today, split rotation keeps the sole primary lime Start CTA", () => {
  const today = localDate();
  const futureDate = "2099-01-01";
  const state = defaultState();

  const tpl = {
    ...makeWorkout("lb", 90, "Push Template"),
    id: "tpl-1",
    status: "planned" as const,
    isTemplate: true,
    date: today,
  };
  const futurePlan = {
    ...makeWorkout("lb", 90, "Future Plan"),
    id: "plan-future",
    status: "planned" as const,
    date: futureDate,
  };
  state.workouts = [tpl, futurePlan];
  state.settings.splitRotation = {
    templateIds: ["tpl-1"],
    lastCompletedTemplateId: null,
    updatedAt: new Date().toISOString(),
  };

  const html = renderToday(state);
  const limeStartMatches = html.match(/<button[^>]*data-primary-start="true"[^>]*>.*?Start<\/button>/g) ?? [];
  assert.equal(limeStartMatches.length, 1, `Expected 1 primary lime Start CTA, got ${limeStartMatches.length}`);
  assert.doesNotMatch(limeStartMatches[0]!, /plan-card-start/);
});
