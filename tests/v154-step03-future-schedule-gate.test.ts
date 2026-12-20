import assert from "node:assert/strict";
import test from "node:test";

import { DEFAULT_COACH_BRIEF_SECTIONS, defaultState, makeWorkout, type CoachOptions } from "../app/domain/training-types";
import { buildCoachPrompt } from "../app/interchange/coach-export";

const baseOptions: CoachOptions = {
  mode: "new",
  days: 7,
  energy: "",
  sleep: "",
  soreness: "",
  restrictions: "",
  schedule: "",
  equipment: "",
  timeAvailable: "",
  request: "",
};

test("Step 3: futureSchedule: false excludes future-dated saved plans from SAVED PLANS — NOT YET COMPLETED", () => {
  const state = defaultState();
  const futurePlan = {
    ...makeWorkout("lb", 90, "Future Heavy Squat"),
    id: "future-1",
    date: "2026-12-25",
    status: "planned" as const,
  };
  const todayPlan = {
    ...makeWorkout("lb", 90, "Today Press"),
    id: "today-1",
    date: "2026-12-20",
    status: "planned" as const,
  };
  state.workouts = [futurePlan, todayPlan];

  const prompt = buildCoachPrompt(
    state,
    {
      ...baseOptions,
      includeSections: { ...DEFAULT_COACH_BRIEF_SECTIONS, futureSchedule: false },
    },
    "2026-12-20",
  );
  assert.doesNotMatch(prompt, /Future Heavy Squat/);
  assert.match(prompt, /Today Press/);

  const allOff = Object.fromEntries(
    Object.keys(DEFAULT_COACH_BRIEF_SECTIONS).map((k) => [k, false]),
  ) as unknown as typeof DEFAULT_COACH_BRIEF_SECTIONS;
  const allOffPrompt = buildCoachPrompt(state, { ...baseOptions, includeSections: allOff }, "2026-12-20");
  assert.doesNotMatch(allOffPrompt, /Future Heavy Squat/);
});
