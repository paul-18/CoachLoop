import assert from "node:assert/strict";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";

import { buildCoachPrompt } from "../app/interchange/coach-export";
import { DEFAULT_COACH_BRIEF_SECTIONS, defaultState, makeWorkout, type CoachOptions } from "../app/domain/training-types";
import { CoachView } from "../app/views/coach-view";

function seededState() {
  const today = "2026-12-19";
  const state = defaultState();
  state.goals = ["Bench press 245 lb"];
  state.coachProfile = "CUSTOM_PROFILE_TOKEN";
  state.bodyweightEntries = [{ id: "bw1", date: today, weight: 181, unit: "lb", updatedAt: `${today}T08:00:00Z` }];
  state.waistEntries = [{ id: "w1", date: today, cm: 84.5, updatedAt: `${today}T08:00:00Z` }];
  state.scheduleContext = {
    events: [{ id: "ev1", date: "2026-12-25", label: "Holiday 10k" }],
    phases: [],
  };
  const completed = {
    ...makeWorkout("lb", 90, "Heavy Push"),
    id: "w-done",
    date: today,
    status: "completed" as const,
    completedAt: `${today}T10:00:00Z`,
    notes: "MY_WORKOUT_NOTE_TOKEN",
  };
  completed.exercises[0]!.sets[0] = {
    ...completed.exercises[0]!.sets[0]!,
    loadType: "weighted",
    actualWeight: 205,
    actualReps: "5",
    completed: true,
  };
  state.workouts = [completed];
  return state;
}

const baseOptions: CoachOptions = {
  mode: "new",
  days: 7,
  energy: "",
  sleep: "",
  soreness: "",
  restrictions: "No behind-neck press",
  schedule: "Morning PT tomorrow",
  equipment: "Full gym",
  timeAvailable: "60 min",
  request: "",
};

test("UX-03: waist is omitted by default, included when waist=true, and every section strips cleanly when toggled OFF", () => {
  const state = seededState();
  const today = "2026-12-19";

  assert.equal(DEFAULT_COACH_BRIEF_SECTIONS.waist, false);
  const defaultBrief = buildCoachPrompt(state, baseOptions, today);
  assert.doesNotMatch(defaultBrief, /LATEST WAIST/);
  assert.doesNotMatch(defaultBrief, /84\.5 cm/);
  assert.match(defaultBrief, /- Restrictions: No behind-neck press/);
  assert.match(defaultBrief, /GOALS — RANKED IN PRIORITY ORDER/);
  assert.match(defaultBrief, /LATEST BODYWEIGHT/);
  assert.match(defaultBrief, /MY_WORKOUT_NOTE_TOKEN/);
  assert.match(defaultBrief, /CUSTOM_PROFILE_TOKEN/);
  assert.match(defaultBrief, /Holiday 10k/);

  const withWaist = buildCoachPrompt(state, { ...baseOptions, includeSections: { waist: true } }, today);
  assert.match(withWaist, /LATEST WAIST/);
  assert.match(withWaist, /84\.5 cm/);

  const stripped = buildCoachPrompt(
    state,
    {
      ...baseOptions,
      includeSections: {
        goals: false,
        recentTraining: false,
        restrictions: false,
        bodyweight: false,
        waist: false,
        workoutNotes: false,
        profileAndPrs: false,
        futureSchedule: false,
      },
    },
    today,
  );
  assert.doesNotMatch(stripped, /GOALS — RANKED IN PRIORITY ORDER/);
  assert.doesNotMatch(stripped, /Bench press 245 lb/);
  assert.doesNotMatch(stripped, /Heavy Push/);
  assert.doesNotMatch(stripped, /No behind-neck press/);
  assert.doesNotMatch(stripped, /LATEST BODYWEIGHT/);
  assert.doesNotMatch(stripped, /181 lb/);
  assert.doesNotMatch(stripped, /MY_WORKOUT_NOTE_TOKEN/);
  assert.doesNotMatch(stripped, /CUSTOM_PROFILE_TOKEN/);
  assert.doesNotMatch(stripped, /RECORDED STRENGTH BENCHMARKS/);
  assert.doesNotMatch(stripped, /SAVED UPCOMING SCHEDULE/);
  assert.doesNotMatch(stripped, /Holiday 10k/);
});

test("UX-03: CoachView renders section toggles and Preview exact text with character count", () => {
  const state = seededState();
  const html = renderToStaticMarkup(
    createElement(CoachView, {
      state,
      onBuild: () => {},
      onImport: () => {},
    }),
  );
  assert.match(html, /Preview exact text/);
  assert.match(html, /letters/);
  assert.match(html, /Waist \/ measurements/);
});
