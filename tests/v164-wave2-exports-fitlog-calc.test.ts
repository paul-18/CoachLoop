import assert from "node:assert/strict";
import test from "node:test";

import { defaultCoachDraft, resolveCoachOptionsFromDraft } from "../app/domain/coach-draft";
import {
  defaultState,
  localDate,
  makeCardio,
  makeSet,
  makeWorkout,
  uid,
  type TrainingState,
} from "../app/domain/training-types";
import { weeklyCards, weeklyLoggedLabels } from "../app/domain/weekly-cards";
import { buildCoachPrompt } from "../app/interchange/coach-export";
import {
  canSerializeFitlogV3,
  parseFitlog,
  parseFitlogWithRecovery,
  workoutToFitlogV3,
} from "../app/interchange/fitlog";

test("Wave 2 (N2/N5/N8): Coach brief all-off leaks nothing, edited profile adapts to multi-day, and invalid energy becomes Not provided", () => {
  const today = localDate();
  const state = defaultState();
  state.coachProfile = "Recommend one next session. Return one importable FITLOG block.";
  const planned = makeWorkout("lb", 90, "Secret Today Plan");
  planned.date = today;
  planned.status = "planned";
  const tmpl = makeWorkout("lb", 90, "Secret Template");
  tmpl.status = "planned";
  tmpl.isTemplate = true;
  state.workouts = [planned, tmpl];

  const allOff = {
    goals: false,
    profileAndPrs: false,
    bodyweight: false,
    waist: false,
    coachCues: false,
    recentTraining: false,
    workoutNotes: false,
    restrictions: false,
    futureSchedule: false,
  };

  const baseOpts = resolveCoachOptionsFromDraft(defaultCoachDraft(), state);
  const singleAllOff = buildCoachPrompt(state, {
    ...baseOpts,
    mode: "new",
    days: 7,
    planKind: "single",
    energy: "banana",
    sleep: "7h",
    includeSections: allOff,
  });
  assert.doesNotMatch(singleAllOff, /Secret Today Plan/);
  assert.doesNotMatch(singleAllOff, /SAVED PLANS — NOT YET COMPLETED/);
  assert.doesNotMatch(singleAllOff, /\nTODAY\n/);

  const templatesAllOff = buildCoachPrompt(state, {
    ...baseOpts,
    mode: "new",
    days: 7,
    planKind: "templates",
    planCount: 3,
    includeSections: allOff,
  });
  assert.doesNotMatch(templatesAllOff, /Secret Template/);
  assert.doesNotMatch(templatesAllOff, /EXISTING SAVED TEMPLATES/);

  const multiBrief = buildCoachPrompt(state, {
    ...baseOpts,
    mode: "new",
    days: 7,
    planKind: "multi_day",
    planCount: 3,
    energy: "banana",
  });
  assert.match(multiBrief, /Energy: Not provided/);
  assert.doesNotMatch(multiBrief, /banana\/10/);
  assert.match(multiBrief, /recommend the next 3 sessions/i);
  assert.match(multiBrief, /return all 3 requested importable FITLOG blocks/i);
});

test("Wave 2 (F2/F3/F5): FITLOG v3 preserves intervals on segmented/efforts, enforces caps in canSerializeFitlogV3, and keeps root-cause error in recovery", () => {
  const w = makeWorkout("lb", 90, "Intervals + Efforts");
  w.exercises = [];
  const segRun = makeCardio("run", "Track");
  segRun.intervals = "4 x (400m / 90s rest)";
  segRun.segments = [
    { id: uid("s"), kind: "run", plannedDurationSec: 90, actualDurationSec: null, plannedDistanceM: 400, actualDistanceM: null, status: "unknown" },
  ];
  const sled = makeCardio("force", "Sled");
  sled.intervals = "6 x 20m";
  sled.efforts = [
    { id: uid("e"), plannedDistanceM: 20, actualDistanceM: null, plannedDurationSec: null, actualDurationSec: null, plannedLoad: 90, actualLoad: null, completed: false },
  ];
  w.cardio = [segRun, sled];
  w.blockOrder = [{ type: "activity", id: segRun.id }, { type: "activity", id: sled.id }];

  assert.equal(canSerializeFitlogV3(w), true);
  const exported = workoutToFitlogV3(w);
  assert.match(exported, /INTERVALS\|4 x \(400m \/ 90s rest\)/);
  assert.match(exported, /INTERVALS\|6 x 20m/);
  const reparsed = parseFitlog(exported);
  assert.equal(reparsed.cardio[0]?.intervals, "4 x (400m / 90s rest)");
  assert.equal(reparsed.cardio[1]?.intervals, "6 x 20m");

  // F3: blank-reps-only workout is not serializable
  const blankRepsWorkout = makeWorkout("lb", 90, "Blank");
  blankRepsWorkout.exercises[0]!.sets = [makeSet("lb", { plannedReps: "", actualReps: "" })];
  assert.equal(canSerializeFitlogV3(blankRepsWorkout), false);

  // F5: recovery keeps the root-cause error when removing the only SET line leaves EXERCISE empty
  const badFitlog = `[FITLOG:3]\nWORKOUT|Bad|2026-12-21\nEXERCISE|Bench Press\nSET|abc|135 lb total\n[/FITLOG]`;
  assert.throws(
    () => parseFitlogWithRecovery(badFitlog),
    (err: Error) => !/has no SET lines/.test(err.message) && /Line 4/.test(err.message),
  );
});

test("Wave 2 (C-2 & A1-03): Weekly cards show dash instead of 0 min and label bodyweight-only strength accurately", () => {
  const today = localDate();
  const state: TrainingState = {
    ...defaultState(),
    settings: { ...defaultState().settings, weeklyCards: ["strength", "yoga"] },
  };
  const yoga = makeCardio("yoga", "Morning Flow");
  yoga.completed = true;
  yoga.plannedDurationMin = null;
  yoga.actualDurationMin = null;

  const w = makeWorkout("lb", 90, "Bodyweight + Yoga");
  w.date = today;
  w.status = "completed";
  w.completedAt = `${today}T10:00:00.000Z`;
  w.exercises[0]!.sets = [makeSet("lb", { loadType: "bodyweight", completed: true, actualReps: "10" })];
  w.cardio = [yoga];

  state.workouts = [w];
  const cards = weeklyCards(state);
  const yogaCard = cards.find((c) => c.id === "yoga");
  assert.equal(yogaCard?.value, "—");

  const labels = weeklyLoggedLabels(state, today);
  assert.ok(labels.includes("Bodyweight strength"));
  assert.ok(!labels.includes("Strength"));
});
