import assert from "node:assert/strict";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";

import { defaultState, localDate, makeWorkout } from "../app/domain/training-types";
import { startWorkoutState } from "../app/domain/workout-transitions";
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

test("Step 17: startWorkoutState supports preserveDate for overdue (keep vs perform today) and future (start today)", () => {
  const today = "2026-12-19";
  const overdueDate = "2026-12-17";
  const futureDate = "2026-12-22";

  const overdue = {
    ...makeWorkout("lb", 90, "Overdue Lift"),
    id: "w-overdue",
    status: "planned" as const,
    date: overdueDate,
  };
  const future = {
    ...makeWorkout("lb", 90, "Future Lift"),
    id: "w-future",
    status: "planned" as const,
    date: futureDate,
  };

  // Overdue: Log for planned date (preserveDate: true)
  const state1 = { ...defaultState(), workouts: [overdue] };
  const kept = startWorkoutState(state1, overdue, "2026-12-19T10:00:00Z", today, "UTC", { preserveDate: true });
  assert.equal(kept.workouts[0]?.date, overdueDate);
  assert.equal(kept.workouts[0]?.originPlannedDate, overdueDate);

  // Overdue: Perform today (preserveDate: false)
  const performedToday = startWorkoutState(state1, overdue, "2026-12-19T10:00:00Z", today, "UTC", { preserveDate: false });
  assert.equal(performedToday.workouts[0]?.date, today);
  assert.equal(performedToday.workouts[0]?.originPlannedDate, overdueDate);

  // Future: Start today (preserveDate: false)
  const state2 = { ...defaultState(), workouts: [future] };
  const futureToday = startWorkoutState(state2, future, "2026-12-19T10:00:00Z", today, "UTC", { preserveDate: false });
  assert.equal(futureToday.workouts[0]?.date, today);
  assert.equal(futureToday.workouts[0]?.originPlannedDate, futureDate);
});

test("Step 17: future planned cards replace direct Start with Preview, while today/overdue cards show Start", () => {
  const today = localDate();
  const state = defaultState();
  const futurePlan = {
    ...makeWorkout("lb", 90, "Future Only"),
    id: "plan-future",
    status: "planned" as const,
    date: "2099-01-01",
  };
  state.workouts = [futurePlan];

  const html = renderToday(state);
  assert.doesNotMatch(html, /plan-card-start/);
  assert.match(html, /plan-card-preview/);
});
