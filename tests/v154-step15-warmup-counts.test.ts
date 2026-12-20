import assert from "node:assert/strict";
import test from "node:test";
import {
  exerciseProgressCopy,
  emptyFinishMessage,
  workoutCompletionSummary,
  workoutProgressCopy,
} from "../app/domain/completion";
import { makeExercise, makeSet, makeWorkout } from "../app/domain/training-types";

test("Step 15: header and finish review report completed/total warm-ups accurately without changing warm-up finish guard", () => {
  const w0 = makeWorkout("lb", 90, "Upper Power");
  w0.exercises = [
    {
      ...makeExercise("lb", 90, "Bench Press"),
      sets: [
        makeSet("lb", { warmup: true, completed: false, skipped: false, plannedReps: "5" }),
        makeSet("lb", { warmup: false, completed: true, skipped: false, plannedReps: "5", actualReps: "5", loadType: "weighted", plannedWeight: 185, actualWeight: 185 }),
        makeSet("lb", { warmup: false, completed: false, skipped: false, plannedReps: "5" }),
      ],
    },
  ];
  assert.equal(exerciseProgressCopy(w0.exercises[0].sets), "1/2 working · 0/1 warm-up done");
  assert.equal(workoutProgressCopy(w0), "1/2 working · 0/1 warm-up done");
  assert.equal(workoutCompletionSummary(w0), "1/2 working · 0/1 warm-up done complete.");

  // 1 of 2 warm-ups completed
  w0.exercises[0].sets.unshift(
    makeSet("lb", { warmup: true, completed: true, skipped: false, plannedReps: "8", actualReps: "8" }),
  );
  assert.equal(exerciseProgressCopy(w0.exercises[0].sets), "1/2 working · 1/2 warm-up done");
  assert.equal(workoutProgressCopy(w0), "1/2 working · 1/2 warm-up done");

  // All warm-ups completed (2 of 2)
  w0.exercises[0].sets[1] = { ...w0.exercises[0].sets[1], completed: true, actualReps: "5" };
  assert.equal(exerciseProgressCopy(w0.exercises[0].sets), "1/2 working · 2/2 warm-up done");
  assert.equal(workoutProgressCopy(w0), "1/2 working · 2/2 warm-up done");

  // Warm-up-only finish blocking copy unchanged
  const wWarmupOnly = makeWorkout("lb", 90, "Warmup Only");
  wWarmupOnly.exercises = [
    {
      ...makeExercise("lb", 90, "Squat"),
      sets: [
        makeSet("lb", { warmup: true, completed: true, skipped: false, plannedReps: "5", actualReps: "5" }),
        makeSet("lb", { warmup: false, completed: false, skipped: false, plannedReps: "5" }),
      ],
    },
  ];
  assert.equal(
    emptyFinishMessage(wWarmupOnly),
    "Warm-up logged. Complete a working set or activity to finish.",
  );
});
