import test from "node:test";
import assert from "node:assert/strict";

import { APP_RELEASE } from "../app/app-release";
import { sanitizeActivityForTypeChange } from "../app/domain/activity-logging";
import { parsePlanTextToSegments } from "../app/domain/activity-segments";
import { swappedOriginalExerciseMap, workoutCompletionSummary, workoutProgressCopy } from "../app/domain/completion";
import { makeCardio, makeExercise, makeSet, makeWorkout } from "../app/domain/training-types";
import { substituteExercise } from "../app/domain/training-workflow";
import { templateWorkoutDraft } from "../app/domain/workout-copy";

test("v137 Loop 2 P-3: chained A -> B -> C swaps exclude all intermediate skipped sets and duplicate names stay isolated", () => {
  const workout = makeWorkout("lb", 90, "Swap Chain + Duplicate");
  const bench1 = makeExercise("lb", 90, "Barbell Bench Press");
  bench1.sets = [makeSet("lb", { plannedReps: "8", plannedWeight: 135 })];

  const bench2 = makeExercise("lb", 90, "Barbell Bench Press");
  bench2.sets = [makeSet("lb", { plannedReps: "10", plannedWeight: 115, skipped: true })];

  workout.exercises = [bench1, bench2];
  workout.blockOrder = [
    { type: "exercise", id: bench1.id },
    { type: "exercise", id: bench2.id },
  ];

  // A -> B
  const firstSwap = substituteExercise(workout, bench1.id, "Dumbbell Bench Press", "lb", { reason: "gym_busy" });
  const dbBench = firstSwap.exercises.find((e) => e.name === "Dumbbell Bench Press")!;
  // B -> C
  const secondSwap = substituteExercise(firstSwap, dbBench.id, "Machine Chest Press", "lb", { reason: "gym_busy" });
  const machine = secondSwap.exercises.find((e) => e.name === "Machine Chest Press")!;
  machine.sets[0]!.completed = true;
  machine.sets[0]!.actualReps = "8";
  machine.sets[0]!.actualWeight = 120;

  const swappedMap = swappedOriginalExerciseMap(secondSwap);
  assert.equal(swappedMap.get(bench1.id), "Machine Chest Press");
  assert.equal(swappedMap.get(dbBench.id), "Machine Chest Press");
  assert.equal(swappedMap.get(bench2.id), undefined, "duplicate second exercise manually skipped must not be marked swapped");

  const progress = workoutProgressCopy(secondSwap);
  assert.match(progress, /^1\/1 set · 1 skipped$/);
  const summary = workoutCompletionSummary(secondSwap);
  assert.match(summary, /^1\/1 set · 1 skipped complete\.$/);
});

test("v137 Loop 2 C-4 (M27): manual blank workout with entered weight preserves logged reps in saved template", () => {
  const workout = makeWorkout("lb", 90, "Blank Row");
  workout.status = "completed";
  workout.source = "manual";

  const row = makeExercise("lb", 90, "Row");
  // Simulate SetRow typing 80 lb (which flips loadType to "weighted" while plannedWeight stays null and plannedReps stays default "8").
  row.sets = [
    makeSet("lb", {
      plannedReps: "8",
      plannedWeight: null,
      loadType: "weighted",
      actualReps: "15",
      actualWeight: 80,
      completed: true,
    }),
  ];
  workout.exercises = [row];
  workout.blockOrder = [{ type: "exercise", id: row.id }];

  const tmpl = templateWorkoutDraft(workout);
  assert.equal(tmpl.exercises[0]!.sets[0]!.plannedWeight, 80);
  assert.equal(tmpl.exercises[0]!.sets[0]!.plannedReps, "15");
});

test("v137 Loop 2 N-1: sanitizeActivityForTypeChange preserves completed work from roundsDone and clears stale completedAsPlanned", () => {
  const circuit = makeCardio("circuit", "Morning Circuit");
  circuit.roundsDone = 4;
  circuit.completed = false;
  const circuitAsYoga = sanitizeActivityForTypeChange(circuit, "yoga");
  assert.equal(circuitAsYoga.roundsDone, undefined);
  assert.equal(circuitAsYoga.completed, true);

  const run = makeCardio("run", "Tempo");
  run.completed = true;
  run.completedAsPlanned = true;
  run.segments = parsePlanTextToSegments("2 x (2 min run / 1 min rest)") ?? [];
  const runAsYoga = sanitizeActivityForTypeChange(run, "yoga");
  assert.equal(runAsYoga.completedAsPlanned, false);
  assert.deepEqual(runAsYoga.segments, []);
  assert.equal(APP_RELEASE, "v139");
});
