import assert from "node:assert/strict";
import test from "node:test";
import { makeCardio, makeExercise, makeWorkout, type WorkoutSession } from "../app/domain/training-types";
import { moveBlock, moveBlockLater, substituteExercise } from "../app/domain/training-workflow";
import { swappedOriginalExerciseMap } from "../app/domain/completion";

/** "A1 A2 X" makes three exercises; the same letter with a number is one superset. */
function workoutOf(spec: string): WorkoutSession {
  const workout = makeWorkout("lb", 90, "Test");
  workout.exercises = spec.split(" ").filter((id) => id !== "run").map((id) => ({ ...makeExercise("lb", 0, id), id, ...(/\d/.test(id) ? { supersetId: id[0]! } : {}) }));
  workout.cardio = spec.includes("run") ? [{ ...makeCardio(), id: "run" }] : [];
  workout.blockOrder = spec.split(" ").map((id) => ({ type: id === "run" ? "activity" as const : "exercise" as const, id }));
  return workout;
}
const order = (workout: WorkoutSession) => workout.blockOrder.map((block) => block.id).join(" ");

test("v233: Do later takes the whole superset, in its own order", () => {
  assert.equal(order(moveBlockLater(workoutOf("A1 A2 X"), "A1")), "X A1 A2");
  assert.equal(order(moveBlockLater(workoutOf("A1 A2 X"), "A2")), "X A1 A2");
  assert.equal(order(moveBlockLater(workoutOf("A1 A2 A3 run X"), "A2")), "run X A1 A2 A3");
  assert.equal(order(moveBlockLater(workoutOf("A1 A2 X"), "X")), "A1 A2 X");
});

test("v233: inside a superset a step swaps; at its edge the pair moves", () => {
  assert.equal(order(moveBlock(workoutOf("A1 A2 X"), "A1", "down")), "A2 A1 X");
  assert.equal(order(moveBlock(workoutOf("A1 A2 X"), "A2", "down")), "X A1 A2");
  assert.equal(order(moveBlock(workoutOf("X A1 A2"), "A1", "up")), "A1 A2 X");
  assert.equal(order(moveBlock(workoutOf("A1 A2 B1 B2"), "A2", "down")), "B1 B2 A1 A2");
  const top = workoutOf("A1 A2 X");
  assert.equal(moveBlock(top, "A1", "up"), top);
});

test("v233: other exercises and activities step over a pair, never into it", () => {
  assert.equal(order(moveBlock(workoutOf("X A1 A2 Y"), "X", "down")), "A1 A2 X Y");
  assert.equal(order(moveBlock(workoutOf("X A1 A2 run"), "run", "up")), "X run A1 A2");
  assert.equal(order(moveBlock(workoutOf("X Y Z"), "X", "down")), "Y X Z");
});

test("v233: a pair that was split earlier comes back together when it is moved", () => {
  assert.equal(order(moveBlock(workoutOf("A1 X A2"), "A1", "down")), "X A1 A2");
  assert.equal(order(moveBlock(workoutOf("A1 X A2"), "A2", "up")), "A1 A2 X");
  assert.equal(order(moveBlockLater(workoutOf("A1 X A2 Y"), "A1")), "X Y A1 A2");
});

test("v233: any run of moves keeps every block once and every pair together", () => {
  let seed = 7;
  const next = (max: number) => (seed = (seed * 48271) % 2147483647) % max;
  let workout = workoutOf("A1 A2 X B1 B2 B3 run Y");
  const all = order(workout).split(" ").sort().join(" ");
  for (let i = 0; i < 2000; i += 1) {
    const id = workout.blockOrder[next(8)]!.id;
    workout = next(5) === 0 ? moveBlockLater(workout, id) : moveBlock(workout, id, next(2) ? "up" : "down");
    const now = order(workout);
    assert.equal(now.split(" ").sort().join(" "), all);
    assert.match(now.replace(/\d/g, ""), /^(?!.*A (?!A).*A)(?!.*B (?!B).*B)/, now);
  }
});

test("v233: a swapped exercise in a pair moves with it", () => {
  const start = workoutOf("A1 A2 X");
  const swapped = substituteExercise(start, "A2", "Dumbbell Row", "lb", { reason: "gym_busy" });
  const hidden = swappedOriginalExerciseMap(swapped);
  const shown = (workout: WorkoutSession) => workout.blockOrder.filter((block) => !hidden.has(block.id)).map((block) => workout.exercises.find((exercise) => exercise.id === block.id)!.name).join(" ");
  assert.equal(shown(swapped), "A1 Dumbbell Row X");
  assert.equal(shown(moveBlockLater(swapped, "A1")), "X A1 Dumbbell Row");
  assert.equal(shown(moveBlock(swapped, "A1", "down")), "Dumbbell Row A1 X");
});
