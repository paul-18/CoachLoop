import assert from "node:assert/strict";
import test from "node:test";
import { nextOpenBlock } from "../app/domain/completion";
import { goalProgress } from "../app/domain/goal-progress";
import { advanceRun, startClock } from "../app/domain/interval-run";
import { discardOrRestoreWorkoutState, reopenReturnedPlanState, startWorkoutState } from "../app/domain/workout-transitions";
import { defaultState, localDate, makeBlankWorkout, makeExercise, makeSet, type ActivitySegment, type WorkoutSession } from "../app/domain/training-types";
import { parseFitlog } from "../app/interchange/fitlog";
import { validatedState } from "../app/persistence/training-validation";

const lift = (id: string, name: string, warmups: number, sets: number, supersetId?: string) => ({
  ...makeExercise("lb", 90), id, name, supersetId,
  sets: Array.from({ length: warmups + sets }, (_, index) => ({ ...makeSet("lb"), id: `${id}-${index}`, warmup: index < warmups, plannedReps: "5", plannedWeight: 100, loadType: "weighted" as const })),
});
const session = (id: string, exercises: ReturnType<typeof lift>[], changes: Partial<WorkoutSession> = {}): WorkoutSession => ({
  ...makeBlankWorkout("lb", 90), id, name: id, date: localDate(), status: "planned", startedAt: null, completedAt: null, exercises, cardio: [],
  blockOrder: exercises.map((item) => ({ type: "exercise" as const, id: item.id })), ...changes,
});

test("v207: Undo never leaves two open workouts, and keeps the ticked sets", () => {
  const plan = session("A", [lift("a", "Back Squat", 0, 2)]);
  let state = startWorkoutState({ ...defaultState(), workouts: [plan] }, plan);
  const open = state.workouts.find((item) => item.id === "A")!;
  const ticked = { ...open, exercises: open.exercises.map((item) => ({ ...item, sets: item.sets.map((set, index) => index ? set : { ...set, completed: true, actualReps: "5", actualWeight: 100 }) })) };
  state = discardOrRestoreWorkoutState({ ...state, workouts: [ticked] }, "A").state;
  // Nothing else open: it is the workout in progress again.
  const alone = reopenReturnedPlanState(state, ticked);
  assert.equal(alone.activeWorkoutId, "A");
  assert.equal(alone.workouts[0]!.status, "active");
  // Another one was started in between.
  const other = session("B", [lift("b", "Bench Press", 0, 1)]);
  const after = reopenReturnedPlanState(startWorkoutState(state, other), ticked);
  assert.deepEqual(after.workouts.filter((item) => item.status === "active").map((item) => item.id), ["B"]);
  assert.equal(after.activeWorkoutId, "B");
  const kept = after.workouts.find((item) => item.id === "A")!;
  assert.equal(kept.status, "planned");
  assert.equal(kept.exercises[0]!.sets[0]!.completed, true);
  validatedState(after);
  // Started, skipped or deleted since: left alone.
  const gone = { ...state, workouts: [] };
  assert.equal(reopenReturnedPlanState(gone, ticked), gone);
});

test("v207: a goal counts finished workouts only", () => {
  const exercise = lift("a", "Bench Press", 0, 1);
  const done = { ...exercise, sets: exercise.sets.map((set) => ({ ...set, completed: true, actualReps: "5", actualWeight: 225 })) };
  const progress = (status: "active" | "completed") => goalProgress("Bench press 225 lb", { ...defaultState(), workouts: [session("w", [done], { status })] }, localDate());
  assert.equal(progress("active"), null);
  assert.equal(progress("completed")?.done, true);
});

test("v207: warm-ups come first in a superset and are not rounds", () => {
  let workout = session("w", [lift("a", "Dumbbell Row", 2, 2, "ss"), lift("b", "Rear Delt Fly", 0, 2, "ss")]);
  const order: string[] = [];
  for (;;) {
    const next = nextOpenBlock(workout);
    if (next?.type !== "exercise") break;
    const set = next.exercise.sets.find((item) => !item.completed)!;
    order.push(set.id);
    workout = { ...workout, exercises: workout.exercises.map((item) => ({ ...item, sets: item.sets.map((one) => one.id === set.id ? { ...one, completed: true } : one) })) };
  }
  assert.deepEqual(order, ["a-0", "a-1", "a-2", "b-0", "a-3", "b-1"]);
});

test("v207: a short hold is read, and kilogram logs get kilogram efforts", () => {
  const plank = parseFitlog("[FITLOG:3]\nWORKOUT|Core|2026-12-25\nEXERCISE|Plank\nSET|00:05|Bodyweight\nSET|0:45|Bodyweight\n[/FITLOG]");
  assert.deepEqual(plank.exercises[0]!.sets.map((set) => set.plannedReps), ["5 sec", "45 sec"]);
  const sled = (effort: string) => parseFitlog(`[FITLOG:3]\nWORKOUT|Sled|2026-12-25\nCARDIO|Sled push\nTYPE|force\nEFFORT|${effort}\n[/FITLOG]`, "kg").cardio[0]!.effortLoadUnit;
  assert.equal(sled("20 m"), "kg");
  assert.equal(sled("20 m|90 lb"), "lb");
});

test("v207: watching a long interval is not leaving it", () => {
  const segments: ActivitySegment[] = [{ id: "a", kind: "run", plannedDurationSec: null, actualDurationSec: null, plannedDistanceM: 20_000, actualDistanceM: null, status: "unknown" }];
  let clock = startClock("a", 0);
  for (let now = 0; now <= 45 * 60_000; now += 60_000) {
    const step = advanceRun(segments, clock, now);
    assert.equal(step.wentAway, false);
    clock = step.clock;
  }
});
