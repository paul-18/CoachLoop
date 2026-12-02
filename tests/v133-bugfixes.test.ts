import test from "node:test";
import assert from "node:assert/strict";

import { APP_RELEASE } from "../app/app-release";
import { sanitizeActivityForTypeChange } from "../app/domain/activity-logging";
import { parsePlanTextToSegments, segmentPhase } from "../app/domain/activity-segments";
import { defaultState, makeCardio, makeExercise, makeWorkout } from "../app/domain/training-types";
import { repeatWorkoutDraft, replanWorkoutDraft, templateWorkoutDraft } from "../app/domain/workout-copy";
import { exportCompletedHistory } from "../app/interchange/history-export";
import { trainingCsvRows } from "../app/interchange/training-csv";

test("v133 C1 & C-4 M27: repeat/replan clear plan-origin flags; templateWorkoutDraft keeps planned prescriptions and fills freestyle sets", () => {
  const original = makeWorkout("lb", 90, "Push");
  original.status = "active";
  original.startedFromPlan = true;
  original.originPlannedDate = "2026-11-28";
  const plannedBench = makeExercise("lb", 90, "Bench Press");
  plannedBench.sets[0].plannedWeight = 185;
  plannedBench.sets[0].plannedReps = "8";
  plannedBench.sets[0].loadType = "weighted";
  plannedBench.sets[0].actualWeight = 205;
  plannedBench.sets[0].actualReps = "6";
  plannedBench.sets[0].completed = true;
  const freestyleFly = makeExercise("lb", 90, "Cable Fly");
  freestyleFly.sets[0].plannedReps = "";
  freestyleFly.sets[0].loadType = "weighted";
  freestyleFly.sets[0].actualWeight = 35;
  freestyleFly.sets[0].actualReps = "12";
  freestyleFly.sets[0].completed = true;
  original.exercises = [plannedBench, freestyleFly];
  original.blockOrder = [{ type: "exercise", id: plannedBench.id }, { type: "exercise", id: freestyleFly.id }];

  const repeated = repeatWorkoutDraft(original);
  const replanned = replanWorkoutDraft(original);
  const template = templateWorkoutDraft(original);

  assert.equal(repeated.startedFromPlan, undefined);
  assert.equal(repeated.originPlannedDate, undefined);
  assert.equal(replanned.startedFromPlan, undefined);
  assert.equal(replanned.originPlannedDate, undefined);
  assert.equal(template.startedFromPlan, undefined);
  assert.equal(template.isTemplate, true);
  assert.equal(template.exercises[0]?.sets[0]?.plannedWeight, 185);
  assert.equal(template.exercises[0]?.sets[0]?.plannedReps, "8");
  assert.equal(template.exercises[1]?.sets[0]?.plannedWeight, 35);
  assert.equal(template.exercises[1]?.sets[0]?.plannedReps, "12");
});

test("v133 C2: sanitizeActivityForTypeChange preserves circuit routine style and clears segments on force", () => {
  const activity = makeCardio("run", "Intervals");
  activity.segments = parsePlanTextToSegments("2 x (2 min run / 1 min rest)") ?? [];
  assert.equal(activity.segments.length, 4);

  const asCircuit = sanitizeActivityForTypeChange(activity, "circuit");
  assert.equal(asCircuit.loggingStyle, "routine");
  assert.equal(asCircuit.segments?.length, 4);

  const asForce = sanitizeActivityForTypeChange(activity, "force");
  assert.equal(asForce.loggingStyle, "routine");
  assert.deepEqual(asForce.segments, []);
});

test("v133 C8 & B2: FITLOG/text interval parser handles commas, pace, AMRAP, single-summary slash, and walk recovery rail", () => {
  assert.equal(parsePlanTextToSegments("5 km / 30 min"), null);
  assert.equal(parsePlanTextToSegments("12 min AMRAP: 400m run + 200m walk"), null);

  const commaRepeat = parsePlanTextToSegments("4 x (3 min run, 1 min walk)");
  assert.ok(commaRepeat);
  assert.equal(commaRepeat.length, 8);
  assert.equal(commaRepeat[0]?.kind, "run");
  assert.equal(commaRepeat[0]?.plannedDurationSec, 180);
  assert.equal(commaRepeat[1]?.kind, "walk");
  assert.equal(commaRepeat[1]?.plannedDurationSec, 60);
  assert.equal(segmentPhase(commaRepeat[1]!, commaRepeat), "rest");

  const paceRepeat = parsePlanTextToSegments("4 x (400m run @ 4:30/km, 1 min rest)");
  assert.ok(paceRepeat);
  assert.equal(paceRepeat.length, 8);
  assert.equal(paceRepeat[0]?.plannedDistanceM, 400);
  assert.equal(paceRepeat[0]?.plannedDurationSec, null);
  assert.equal(paceRepeat[1]?.kind, "rest");
  assert.equal(paceRepeat[1]?.plannedDurationSec, 60);

  const soloWalk = makeCardio("walk", "Evening Walk");
  const walkSeg = { id: "s1", kind: "walk" as const, plannedDurationSec: 600, actualDurationSec: null, plannedDistanceM: null, actualDistanceM: null, status: "unknown" as const };
  assert.equal(segmentPhase(walkSeg, [walkSeg]), "work");
  void soloWalk;
});

test("v133 C11: bike speedKmh appears in history export and CSV speed_kmh column", () => {
  const state = defaultState();
  const workout = makeWorkout("lb", 90, "Threshold Ride");
  workout.status = "completed";
  workout.date = "2026-11-30";
  workout.completedAt = "2026-11-30T10:00:00Z";
  const bike = makeCardio("bike", "Outdoor Ride");
  bike.completed = true;
  bike.actualDurationMin = 45;
  bike.actualDistanceKm = 21;
  bike.speedKmh = 28.4;
  workout.exercises = [];
  workout.cardio = [bike];
  workout.blockOrder = [{ type: "activity", id: bike.id }];
  state.workouts = [workout];

  const txt = exportCompletedHistory(state);
  assert.match(txt, /28\.4 km\/h/);

  const rows = trainingCsvRows(state);
  const speedIdx = rows[0]!.indexOf("speed_kmh");
  assert.ok(speedIdx >= 0);
  assert.equal(rows[1]![speedIdx], "28.4");
  assert.equal(APP_RELEASE, "v141");
});
