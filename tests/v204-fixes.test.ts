import assert from "node:assert/strict";
import test from "node:test";
import { hadPlan } from "../app/domain/plan-review";
import { defaultState, makeBlankWorkout, makeSet, type WorkoutSession } from "../app/domain/training-types";
import { skipPlannedWorkoutState } from "../app/domain/workout-transitions";
import { workoutToText } from "../app/interchange/coach-export";

const workout = (changes: Partial<WorkoutSession>): WorkoutSession => {
  const blank = makeBlankWorkout("lb", 60);
  const pullUps = { ...blank.exercises[0]!, name: "Pull-Up", sets: [
    makeSet("lb", { plannedReps: "10", actualReps: "8", completed: true, loadType: "bodyweight" }),
    makeSet("lb", { plannedReps: "10", loadType: "bodyweight" }),
  ] };
  return { ...blank, status: "completed", date: "2026-12-25", completedAt: "2026-12-25T10:00:00.000Z", exercises: [pullUps], blockOrder: [{ type: "exercise", id: pullUps.id }], ...changes };
};

test("v204: numbers filled in from last time are not called a plan", () => {
  const text = workoutToText(workout({}));
  assert.doesNotMatch(text, /planned/i);
  assert.match(text, /actual Bodyweight × 8; target Bodyweight × 10/);
  assert.match(text, /NOT COMPLETED \(target Bodyweight × 10\)/);
});

test("v204: a workout that had a plan still says so", () => {
  for (const changes of [{ startedFromPlan: true }, { source: "fitlog" as const }, { templateId: "template-1" }]) {
    assert.equal(hadPlan(workout(changes)), true);
    assert.match(workoutToText(workout(changes)), /actual Bodyweight × 8; planned Bodyweight × 10/);
  }
  assert.equal(hadPlan(workout({})), false);
  assert.match(workoutToText(workout({ status: "planned", completedAt: null })), /planned Bodyweight × 10/);
});

test("v204: a planned workout you skipped is still called planned", () => {
  const open = makeSet("lb", { plannedReps: "10", loadType: "bodyweight" });
  const planned = workout({ id: "p1", status: "planned", completedAt: null });
  planned.exercises[0]!.sets = [open];
  const state = skipPlannedWorkoutState({ ...defaultState(), workouts: [planned] }, "p1", "sick");
  assert.equal(state.workouts[0]!.status, "skipped");
  assert.match(workoutToText(state.workouts[0]!), /NOT COMPLETED \(planned Bodyweight × 10\)/);
});
