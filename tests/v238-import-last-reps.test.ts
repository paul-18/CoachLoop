import assert from "node:assert/strict";
import test from "node:test";
import { computeExerciseImportDiff } from "../app/domain/import-diff";
import { defaultState, makeExercise, makeSet, makeWorkout, type ExerciseBlock, type TrainingState } from "../app/domain/training-types";

const curl = (reps: string[], done: boolean): ExerciseBlock => ({ ...makeExercise("lb", 60, "Barbell Curl"), sets: reps.map((value) => makeSet("lb", { plannedReps: value, plannedWeight: 65, loadType: "weighted", weightMode: "total", ...(done ? { actualReps: value, actualWeight: 65, completed: true } : {}) })) });
const after = (...reps: string[]): TrainingState => ({ ...defaultState(), workouts: [{ ...makeWorkout("lb", 60, "Pull"), date: "2026-12-24", status: "completed", exercises: [curl(reps, true)], cardio: [] }] });

test("v238: the import preview shows every rep count of last time, not only the first set", () => {
  const diff = computeExerciseImportDiff(after("10", "8", "8"), curl(["10"], false));
  assert.equal(diff.lastSummary, "3 × 8-10 @ 65 lb");
  assert.ok(diff.badges.some((badge) => badge.label === "+2 reps"));
  assert.equal(computeExerciseImportDiff(after("10", "10"), curl(["10"], false)).lastSummary, "2 × 10 @ 65 lb");
  assert.equal(computeExerciseImportDiff(after("8/side", "10/side"), curl(["10/side"], false)).lastSummary, "2 × 8/side, 10/side @ 65 lb");
});
