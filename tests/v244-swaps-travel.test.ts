import assert from "node:assert/strict";
import test from "node:test";
import { supersetLabels, swappedOriginalExerciseMap } from "../app/domain/completion";
import { linkSuperset, moveBlock, moveBlockLater, substituteExercise } from "../app/domain/training-workflow";
import { makeExercise, makeSet, makeWorkout, type WorkoutSession } from "../app/domain/training-types";
import { repeatWorkoutDraft, templateWorkoutDraft } from "../app/domain/workout-copy";

const build = (names: string[], paired: string[] = []): WorkoutSession => ({ ...makeWorkout("lb", 60, "Test"), status: "active", cardio: [],
  exercises: names.map((name) => ({ ...makeExercise("lb", 60, name), id: name, supersetId: paired.includes(name) ? "pair" : undefined, sets: [makeSet("lb", { plannedReps: "5", plannedWeight: 50, loadType: "weighted" })] })),
  blockOrder: names.map((id) => ({ type: "exercise", id })) });
const read = (workout: WorkoutSession) => {
  const labels = supersetLabels(workout), hidden = swappedOriginalExerciseMap(workout), names = new Map(workout.exercises.map((exercise) => [exercise.id, exercise.name]));
  return workout.blockOrder.filter((block) => !hidden.has(block.id)).map((block) => `${names.get(block.id)}${labels.has(block.id) ? `=${labels.get(block.id)}` : ""}`).join(", ");
};
/** The rack was busy: Barbell Row became Lat Pulldown for today. */
const swapped = (workout: WorkoutSession) => { const next = substituteExercise(workout, "Barbell Row", "Lat Pulldown", "lb", { reason: "gym_busy" }); return { next, pulldown: next.exercises.find((exercise) => exercise.name === "Lat Pulldown")!.id }; };

test("v244: a superset picked with a swapped exercise is still together when the workout is repeated", () => {
  for (const names of [["Bench Press", "Barbell Curl", "Barbell Row"], ["Barbell Row", "Barbell Curl", "Bench Press"]]) {
    const { next, pulldown } = swapped(build(names)), linked = linkSuperset(next, "Bench Press", pulldown);
    assert.match(read(linked), /Bench Press=A1, Lat Pulldown=A2/);
    for (const again of [repeatWorkoutDraft(linked), templateWorkoutDraft(linked)]) assert.match(read(again), /Bench Press=A1, Barbell Row=A2/);
  }
});

test("v244: Do later and Move up or down take the swapped-out exercise along", () => {
  const { next, pulldown } = swapped(build(["Barbell Row", "Barbell Curl", "Bench Press", "Back Squat"], ["Barbell Row", "Barbell Curl"]));
  assert.equal(read(repeatWorkoutDraft(moveBlockLater(next, pulldown))), "Bench Press, Back Squat, Barbell Row=A1, Barbell Curl=A2");
  assert.equal(read(repeatWorkoutDraft(moveBlock(next, pulldown, "down"))), "Barbell Curl=A1, Barbell Row=A2, Bench Press, Back Squat");
});

test("v244: every step past a swapped exercise is one you can see", () => {
  const { next, pulldown } = swapped(build(["Bench Press", "Barbell Row", "Back Squat"]));
  assert.equal(read(moveBlock(next, "Bench Press", "down")), "Lat Pulldown, Bench Press, Back Squat");
  assert.equal(read(moveBlock(next, "Back Squat", "up")), "Bench Press, Back Squat, Lat Pulldown");
  assert.equal(read(moveBlock(next, pulldown, "up")), "Lat Pulldown, Bench Press, Back Squat");
  const first = moveBlock(next, pulldown, "up");
  assert.equal(moveBlock(first, pulldown, "up"), first);
  assert.equal(read(repeatWorkoutDraft(first)), "Barbell Row, Bench Press, Back Squat");
});

test("v244: swapped twice, both stay with the last one", () => {
  const { next, pulldown } = swapped(build(["Barbell Row", "Bench Press"]));
  const twice = substituteExercise(next, pulldown, "Seated Cable Row", "lb", { reason: "gym_busy" }), last = twice.exercises.find((exercise) => exercise.name === "Seated Cable Row")!.id;
  const later = moveBlockLater(twice, last);
  assert.equal(read(later), "Bench Press, Seated Cable Row");
  assert.equal(read(repeatWorkoutDraft(later)), "Bench Press, Barbell Row");
  assert.equal(later.blockOrder.length, twice.blockOrder.length);
});
