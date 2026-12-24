import assert from "node:assert/strict";
import test from "node:test";

import { dropSetFollows, shouldAutoStartRestForSet } from "../app/domain/completion";
import { makeExercise, makeSet, makeWorkout } from "../app/domain/training-types";
import { summarizeWorkout } from "../app/views/shared";

test("v174: finishing the set before a drop set ends any rest still counting down", () => {
  const sets = [makeSet("lb", { completed: true }), makeSet("lb", { dropSet: true }), makeSet("lb")];
  const exercise = { ...makeExercise("lb", 90), sets };
  assert.equal(dropSetFollows(exercise, sets[0].id), true);
  assert.equal(shouldAutoStartRestForSet(exercise, sets[0].id), false);
  assert.equal(dropSetFollows(exercise, sets[1].id), false);
  assert.equal(dropSetFollows(exercise, "missing"), false);
  assert.equal(dropSetFollows({ sets: [sets[0], { ...sets[1], completed: true }] }, sets[0].id), false);
  assert.equal(dropSetFollows({ sets: [sets[0], { ...sets[1], skipped: true }] }, sets[0].id), false);
});

test("v174: History counts working sets and names warm-ups separately", () => {
  const workout = { ...makeWorkout("lb", 60), cardio: [] };
  const done = (warmup: boolean) => makeSet("lb", { completed: true, actualReps: "5", actualWeight: 100, warmup });
  workout.exercises[0].sets = [done(true), done(false), done(false)];
  assert.equal(summarizeWorkout(workout), "1 exercise · 2 completed sets + 1 warm-up");
  workout.exercises[0].sets = [done(true)];
  assert.equal(summarizeWorkout(workout), "1 exercise · 1 warm-up set");
});
