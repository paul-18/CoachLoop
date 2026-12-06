import test from "node:test";
import assert from "node:assert/strict";

import { APP_RELEASE } from "../app/app-release";
import { activityLoggingStyle, makeActivityEffort } from "../app/domain/activity-logging";
import {
  completeSegmentGroup,
  completeSegmentGroupIteration,
  preserveUneditedDualMetrics,
  resolveUnknownSegments,
  segmentMeasure,
} from "../app/domain/activity-segments";
import { nonSubstitutedWorkoutSets, supersetLabels, swappedOriginalExerciseMap } from "../app/domain/completion";
import { strengthProfile } from "../app/domain/strength-profile";
import { strengthRecords } from "../app/domain/training-metrics";
import { defaultState, makeCardio, makeExercise, makeSet, makeWorkout } from "../app/domain/training-types";
import { substituteExercise } from "../app/domain/training-workflow";
import { repeatWorkoutDraft, templateWorkoutDraft } from "../app/domain/workout-copy";

test("v144: APP_RELEASE is v144", () => {
  assert.equal(APP_RELEASE, "v144");
});

test("v139 Pass 2 #1: activityLoggingStyle allows switching back from blank Efforts to Single, while preserving Efforts when effort data exists", () => {
  const blankCustom = makeCardio("other", "Custom activity");
  const blankEffort = makeActivityEffort();
  blankCustom.loggingStyle = "single";
  blankCustom.efforts = [blankEffort];
  assert.equal(activityLoggingStyle(blankCustom), "single");

  const loggedCustom = {
    ...blankCustom,
    efforts: [{ ...blankEffort, actualDistanceM: 40, completed: true }],
  };
  assert.equal(activityLoggingStyle(loggedCustom), "efforts");
});

test("v139 Pass 2 #2: preserveUneditedDualMetrics keeps planned duration/distance across bulk segment resolution", () => {
  const run = makeCardio("run", "Track intervals");
  run.segments = [
    {
      id: "seg-1",
      kind: "run",
      plannedDurationSec: 120,
      actualDurationSec: null,
      plannedDistanceM: 400,
      actualDistanceM: 450,
      status: "unknown",
      groupId: "g1",
      iteration: 1,
    },
    {
      id: "seg-2",
      kind: "run",
      plannedDurationSec: 120,
      actualDurationSec: null,
      plannedDistanceM: 400,
      actualDistanceM: 420,
      status: "unknown",
      groupId: "g1",
      iteration: 2,
    },
  ];

  const afterIter = preserveUneditedDualMetrics(completeSegmentGroupIteration(run.segments, "g1", 1));
  assert.equal(afterIter[0]!.status, "modified");
  assert.equal(afterIter[0]!.actualDurationSec, 120);

  const afterGroup = preserveUneditedDualMetrics(completeSegmentGroup(run.segments, "g1"));
  assert.equal(afterGroup[0]!.actualDurationSec, 120);
  assert.equal(afterGroup[1]!.actualDurationSec, 120);

  const afterAll = preserveUneditedDualMetrics(resolveUnknownSegments(run.segments));
  const dur = segmentMeasure({ ...run, segments: afterAll }, "duration");
  assert.ok(dur?.fullyRecorded);
  assert.equal(dur?.value, 240);
});

test("v139 Pass 2 #5: A -> B -> A swap reversion deduplicates Repeat/Template drafts and excludes intermediate skipped sets", () => {
  let workout = makeWorkout("lb", 120, "Push");
  const bench = makeExercise("lb", 120, "Barbell bench press");
  bench.supersetId = "ss1";
  bench.sets = [
    makeSet("lb", { plannedReps: "5", plannedWeight: 185, actualReps: "5", actualWeight: 185, completed: true }),
    makeSet("lb", { plannedReps: "5", plannedWeight: 185 }),
  ];
  const row = makeExercise("lb", 120, "Chest-supported row");
  row.supersetId = "ss1";
  row.sets = [makeSet("lb", { plannedReps: "8", plannedWeight: 90, actualReps: "8", actualWeight: 90, completed: true })];
  workout.exercises = [bench, row];
  workout.blockOrder = [{ type: "exercise", id: bench.id }, { type: "exercise", id: row.id }];

  workout = substituteExercise(workout, bench.id, "Dumbbell bench press", "lb", { reason: "gym_busy" });
  const dbId = workout.exercises.find((e) => e.name === "Dumbbell bench press")!.id;
  workout = substituteExercise(workout, dbId, "Barbell bench press", "lb", { reason: "gym_busy" });
  const revertedId = workout.exercises.filter((e) => e.name === "Barbell bench press").at(-1)!.id;

  const swappedMap = swappedOriginalExerciseMap(workout);
  assert.equal(swappedMap.get(bench.id), "Barbell bench press");
  assert.equal(swappedMap.get(dbId), "Barbell bench press");

  const nonSub = nonSubstitutedWorkoutSets(workout);
  assert.equal(nonSub.filter((s) => s.skipped && !s.completed).length, 0, "neither A nor B skipped-for-swap sets should count as skipped");

  const labels = supersetLabels(workout);
  assert.equal(labels.get(bench.id), undefined);
  assert.equal(labels.get(dbId), undefined);
  assert.equal(labels.get(revertedId), "A1");
  assert.equal(labels.get(row.id), "A2");

  workout.status = "completed";
  workout.completedAt = "2026-12-02T10:00:00.000Z";

  const repeated = repeatWorkoutDraft(workout);
  assert.deepEqual(
    repeated.exercises.map((e) => e.name),
    ["Barbell bench press", "Chest-supported row"],
    "Repeat should collapse A -> B -> A into a single Barbell bench press",
  );
  assert.equal(repeated.exercises[0]!.sets.length, 2, "Preserves root set count across all original sets");

  const templated = templateWorkoutDraft(workout);
  assert.deepEqual(
    templated.exercises.map((e) => e.name),
    ["Barbell bench press", "Chest-supported row"],
    "Template should collapse A -> B -> A into a single Barbell bench press",
  );
});

test("v139 Pass 2 #8: strengthProfile and strengthRecords round converted weights cleanly for display", () => {
  const state = defaultState();
  state.settings.defaultUnit = "lb";
  const workout = makeWorkout("lb", 90, "Upper");
  workout.date = "2026-12-01";
  workout.status = "completed";
  workout.completedAt = "2026-12-01T12:00:00.000Z";
  const bench = makeExercise("lb", 90, "Barbell Bench Press");
  bench.sets = [
    makeSet("lb", {
      plannedReps: "8",
      plannedWeight: 140.4999,
      actualReps: "8",
      actualWeight: 140.4999,
      completed: true,
      loadType: "weighted",
      weightMode: "total",
    }),
  ];
  workout.exercises = [bench];
  state.workouts = [workout];

  const profile = strengthProfile(state, "lb", 42, "2026-12-02");
  assert.equal(profile.get("Bench press")?.display, "140.5 lb × 8");

  const records = strengthRecords(state, "lb", undefined, "2026-12-02");
  assert.equal(records.get("Barbell Bench Press")?.display, "140.5 lb total × 8");
});
