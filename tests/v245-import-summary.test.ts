import assert from "node:assert/strict";
import test from "node:test";
import { summarizeWorkoutImportDiff } from "../app/domain/import-diff";
import { makeSet, type TrainingState, type WorkoutSession } from "../app/domain/training-types";
import { makeSeedState, makeSeedWorkout } from "../e2e/helpers/seed-training-state";

const NAMES = ["Barbell Row", "Back Squat", "Barbell Curl", "Lat Pulldown"];
const build = (targets: Array<[number, string]>, done: boolean): WorkoutSession => {
  const workout = makeSeedWorkout(done ? "Before" : "Plan", 1) as WorkoutSession, first = workout.exercises[0]!;
  const exercises = targets.map(([weight, reps], index) => ({ ...first, id: `${done}-${index}`, name: NAMES[index]!, sets: [makeSet("lb", { plannedReps: reps, plannedWeight: weight, actualReps: done ? reps : "", actualWeight: done ? weight : null, completed: done, loadType: "weighted", weightMode: "total" })] }));
  return { ...workout, id: String(done), exercises, blockOrder: exercises.map((item) => ({ type: "exercise" as const, id: item.id })) };
};

test("v245: fewer reps or less weight is not counted as progress in a pasted week", () => {
  const state = makeSeedState([build([[100, "8"], [100, "8"], [100, "8"], [100, "8"]], true) as ReturnType<typeof makeSeedWorkout>]) as unknown as TrainingState;
  // More reps, fewer reps, heavier for fewer reps, the same.
  const found = summarizeWorkoutImportDiff(state, build([[100, "9"], [100, "6"], [105, "6"], [100, "8"]], false));
  assert.deepEqual(found, { newCount: 0, warningCount: 0, changedCount: 3, upCount: 1, downCount: 1 });
});
