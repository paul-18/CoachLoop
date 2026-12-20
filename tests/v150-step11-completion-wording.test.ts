import assert from "node:assert/strict";
import test from "node:test";

import { emptyFinishMessage, hasCompletedWarmup } from "../app/domain/completion";
import { makeWorkout } from "../app/domain/training-types";

test("Step 11: warm-up-only workout returns specific warm-up finish message while truly empty keeps Nothing is marked complete yet", () => {
  const emptyWorkout = makeWorkout("lb", 90, "Empty");
  assert.equal(hasCompletedWarmup(emptyWorkout), false);
  assert.equal(emptyFinishMessage(emptyWorkout), "Nothing is marked complete yet.");

  const warmupOnly = makeWorkout("lb", 90, "Warmup Only");
  warmupOnly.exercises[0]!.sets[0] = {
    ...warmupOnly.exercises[0]!.sets[0]!,
    warmup: true,
    completed: true,
    actualReps: "8",
  };
  assert.equal(hasCompletedWarmup(warmupOnly), true);
  assert.equal(
    emptyFinishMessage(warmupOnly),
    "Warm-up logged. Complete a working set or activity to finish.",
  );
  assert.equal(
    emptyFinishMessage(warmupOnly, { isEditingHistory: true }),
    "Warm-up logged. Complete a working set or activity to finish.",
  );
});
