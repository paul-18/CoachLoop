import test from "node:test";
import assert from "node:assert/strict";

import { APP_RELEASE } from "../app/app-release";
import { sanitizeActivityForTypeChange } from "../app/domain/activity-logging";
import {
  addGroupIteration,
  duplicateSegmentOrGroup,
  parsePlanTextToSegments,
  repeatedSegments,
  segmentUnits,
} from "../app/domain/activity-segments";
import { workoutCompletionSummary, workoutProgressCopy } from "../app/domain/completion";
import { makeCardio, makeExercise, makeSet, makeWorkout, uid } from "../app/domain/training-types";
import { substituteExercise } from "../app/domain/training-workflow";
import { templateWorkoutDraft } from "../app/domain/workout-copy";

test("v136 Loop 1 P-3: swapped-out original skipped sets do not count toward skipped workout progress", () => {
  const workout = makeWorkout("lb", 90, "Pull Day");
  const pullup = makeExercise("lb", 90, "Pull-up");
  pullup.sets = [makeSet("lb", { plannedReps: "8", loadType: "bodyweight" })];
  const bench = makeExercise("lb", 90, "Barbell Bench Press");
  bench.sets = [makeSet("lb", { plannedReps: "5", plannedWeight: 135, completed: true, actualReps: "5", actualWeight: 135 })];
  workout.exercises = [pullup, bench];
  workout.blockOrder = [
    { type: "exercise", id: pullup.id },
    { type: "exercise", id: bench.id },
  ];

  const swapped = substituteExercise(workout, pullup.id, "Lat pulldown", "lb", { reason: "gym_busy" });
  const latPulldown = swapped.exercises.find((e) => e.name === "Lat pulldown")!;
  latPulldown.sets[0]!.completed = true;
  latPulldown.sets[0]!.actualReps = "8";
  latPulldown.sets[0]!.actualWeight = 120;
  latPulldown.sets[0]!.loadType = "weighted";

  const progress = workoutProgressCopy(swapped);
  const summary = workoutCompletionSummary(swapped);
  assert.equal(progress.includes("skipped"), false, `Unexpected skipped count in progress: ${progress}`);
  assert.equal(summary.includes("skipped"), false, `Unexpected skipped count in summary: ${summary}`);
  assert.match(progress, /^2\/2 sets/);
});

test("v136 Loop 1 N-5: addGroupIteration keeps trailing cooldown after group and duplicateSegmentOrGroup inserts after whole group", () => {
  const groupId = uid("segment-group");
  const pattern = [
    { id: uid("segment"), kind: "run" as const, plannedDurationSec: 120, actualDurationSec: null, plannedDistanceM: null, actualDistanceM: null, status: "unknown" as const },
    { id: uid("segment"), kind: "rest" as const, plannedDurationSec: 60, actualDurationSec: null, plannedDistanceM: null, actualDistanceM: null, status: "unknown" as const },
  ];
  const repeated = repeatedSegments(pattern, 2, groupId);
  const cooldown = { id: uid("segment"), kind: "other" as const, label: "Cool-down", plannedDurationSec: 300, actualDurationSec: null, plannedDistanceM: null, actualDistanceM: null, status: "unknown" as const };
  const initial = [...repeated, cooldown];

  const afterAppend = addGroupIteration(initial, groupId);
  assert.equal(afterAppend.length, 7);
  assert.equal(afterAppend.at(-1)?.id, cooldown.id, "cooldown must stay at end after append");
  assert.equal(afterAppend[4]?.groupId, groupId);

  const firstKey = segmentUnits(initial).find((u) => u.groupId === groupId)!.key;
  const afterDup = duplicateSegmentOrGroup(initial, firstKey);
  assert.equal(afterDup.length, 7);
  // Cloned iteration must follow iteration 2 of the group, not split iteration 1 and iteration 2.
  assert.equal(afterDup[0]?.groupId, groupId);
  assert.equal(afterDup[2]?.groupId, groupId);
  assert.equal(afterDup[4]?.groupId, undefined);
  assert.equal(afterDup[4]?.plannedDurationSec, 120);
  assert.equal(afterDup[6]?.id, cooldown.id);
});

test("v136 Loop 1 N-1: sanitizeActivityForTypeChange clears leaked intervals and preserves completed segmented duration", () => {
  const run = makeCardio("run", "Intervals");
  run.intervals = "4 x (2 min run / 1 min rest)";
  run.segments = (parsePlanTextToSegments("2 x (2 min run / 1 min rest)") ?? []).map((s, idx) =>
    idx < 2 ? { ...s, status: "completed" as const } : s,
  );
  const asYoga = sanitizeActivityForTypeChange(run, "yoga");
  assert.equal(asYoga.activityType, "yoga");
  assert.equal(asYoga.intervals, "");
  assert.deepEqual(asYoga.segments, []);
  assert.equal(asYoga.completed, true, "partial completed segmented work stays completed on category conversion");
  assert.equal(asYoga.actualDurationMin, 3, "performed duration from completed segments is preserved");

  const sled = makeCardio("force", "Heavy Sled");
  sled.intervals = "Sled push 4x20m";
  const sledToYoga = sanitizeActivityForTypeChange(sled, "yoga");
  assert.equal(sledToYoga.intervals, "");
});

test("v136 Loop 1 C-4 (M27): templateWorkoutDraft aligns duplicate exercise names and preserves blank manual reps", () => {
  const workout = makeWorkout("lb", 90, "Duplicate + Freestyle");
  workout.status = "completed";
  workout.source = "manual";

  const first = makeExercise("lb", 90, "Row");
  first.sets = [makeSet("lb", { plannedReps: "12", plannedWeight: 100, completed: true, actualReps: "10", actualWeight: 95 })];

  const second = makeExercise("lb", 90, "Row");
  second.sets = [makeSet("lb", { plannedReps: "8", loadType: "unrecorded", plannedWeight: null, completed: true, actualReps: "15", actualWeight: 80 })];

  workout.exercises = [first, second];
  workout.blockOrder = [
    { type: "exercise", id: first.id },
    { type: "exercise", id: second.id },
  ];

  const tmpl = templateWorkoutDraft(workout);
  assert.equal(tmpl.exercises.length, 2);
  assert.equal(tmpl.exercises[0]!.sets[0]!.plannedReps, "12", "first duplicate keeps its planned prescription");
  assert.equal(tmpl.exercises[0]!.sets[0]!.plannedWeight, 100);
  assert.equal(tmpl.exercises[1]!.sets[0]!.plannedReps, "15", "blank manual set falls back to performed actual reps");
  assert.equal(tmpl.exercises[1]!.sets[0]!.plannedWeight, 80);
  assert.equal(APP_RELEASE, "v136");
});
