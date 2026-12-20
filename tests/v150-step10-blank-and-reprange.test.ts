import assert from "node:assert/strict";
import test from "node:test";

import { completedSetValues } from "../app/domain/completion";
import { makeBlankWorkout, makeSet } from "../app/domain/training-types";

test("UX-05: 1) one-tap completion works for programmed exact-target sets (185 lb x 5)", () => {
  const set = makeSet("lb", {
    plannedReps: "5",
    plannedWeight: 185,
    loadType: "weighted",
  });
  const result = completedSetValues(set);
  assert.equal(result.completedAsPlanned, true);
  assert.equal(result.actualReps, "5");
  assert.equal(result.actualWeight, 185);
});

test("UX-05: 2) blank workout sets start with empty plannedReps and cannot auto-complete without actual reps", () => {
  const blank = makeBlankWorkout("lb", 90);
  assert.equal(blank.exercises[0]!.sets.length, 3);
  for (const s of blank.exercises[0]!.sets) {
    assert.equal(s.plannedReps, "");
    assert.throws(() => completedSetValues(s), /Enter the reps you performed/);
  }
});

test("UX-05: 3) blank set completes once actual reps are entered", () => {
  const blank = makeBlankWorkout("lb", 90);
  const set = { ...blank.exercises[0]!.sets[0]!, actualReps: "6", actualWeight: 135, loadType: "weighted" as const };
  const result = completedSetValues(set);
  assert.equal(result.actualReps, "6");
  assert.equal(result.actualWeight, 135);
});

test("UX-05: 4) bodyweight sets remain valid with actual reps and no external weight", () => {
  const bwSet = makeSet("lb", {
    loadType: "bodyweight",
    plannedReps: "",
    actualReps: "10",
    actualWeight: null,
  });
  const result = completedSetValues(bwSet);
  assert.equal(result.actualReps, "10");
  assert.equal(result.actualWeight, null);
});

test("UX-05: 5) rep-range sets (8-12 and 8–12) require explicit actual reps", () => {
  const hyphenRange = makeSet("lb", { plannedReps: "8-12", plannedWeight: 135, loadType: "weighted" });
  assert.throws(() => completedSetValues(hyphenRange), /Enter the reps you performed/);

  const enDashRange = makeSet("lb", { plannedReps: "8–12", plannedWeight: 135, loadType: "weighted" });
  assert.throws(() => completedSetValues(enDashRange), /Enter the reps you performed/);

  const withReps = { ...enDashRange, actualReps: "10" };
  const result = completedSetValues(withReps);
  assert.equal(result.actualReps, "10");
  assert.equal(result.actualWeight, 135);
});
