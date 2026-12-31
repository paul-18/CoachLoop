import assert from "node:assert/strict";
import test from "node:test";
import { shouldAutoStartRestForSet } from "../app/domain/completion";
import { restShown, supersetCue } from "../app/domain/superset-guide";
import { makeExercise, makeSet, makeWorkout, type ExerciseBlock, type TrainingSet, type WorkoutSession } from "../app/domain/training-types";

type Extra = Partial<TrainingSet>;
const ex = (id: string, rest: number, sets: Extra[], supersetId: string | undefined = "p"): ExerciseBlock => ({ ...makeExercise("lb", rest, id), id, supersetId, sets: sets.map((extra, i) => ({ ...makeSet("lb", { plannedReps: "8", ...extra }), id: `${id}${i + 1}` })) });
const plan = (...exercises: ExerciseBlock[]): WorkoutSession => ({ ...makeWorkout("lb", 90, "T"), exercises, cardio: [], blockOrder: exercises.map(({ id }) => ({ type: "exercise" as const, id })) });
const done = { completed: true };
const cue = (group: ExerciseBlock[], id: string, set: string) => supersetCue(plan(...group), group, id, set);

test("v240: the line says where you came from and what is next", () => {
  assert.equal(cue([ex("a", 60, [{}, {}]), ex("b", 60, [{}, {}])], "a", "a1"), "Then straight to A2, no rest.");
  assert.equal(cue([ex("a", 60, [done, {}]), ex("b", 60, [{}, {}])], "b", "b1"), "Straight from A1, no rest. Then rest 60s.");
  assert.equal(cue([ex("a", 60, [done, done]), ex("b", 60, [done, {}])], "b", "b2"), "Straight from A1, no rest.");
  const three = [ex("a", 60, [done, {}]), ex("b", 60, [{}, {}]), ex("c", 60, [{}, {}])];
  assert.equal(cue(three, "b", "b1"), "Straight from A1, no rest. Then A3.");
});

test("v240: drop sets, warm-ups and uneven sets read right", () => {
  assert.equal(cue([ex("a", 60, [{}, { dropSet: true }, {}]), ex("b", 60, [{}, {}])], "a", "a1"), "Then the drop set.");
  assert.equal(cue([ex("a", 60, [done, { dropSet: true }, {}]), ex("b", 60, [{}, {}])], "a", "a2"), "Drop set, no rest. Then A2.");
  assert.equal(cue([ex("a", 60, [{ warmup: true }, {}]), ex("b", 60, [{}])], "a", "a1"), "");
  // The partner is finished: just its own rest.
  assert.equal(cue([ex("a", 60, [done, {}, {}]), ex("b", 60, [done])], "a", "a2"), "Then rest 60s.");
  // Only a skipped warm-up is left on the partner: nothing to send you to.
  assert.equal(cue([ex("a", 60, [{ warmup: true }, done]), ex("b", 60, [{}])], "b", "b1"), "Straight from A1, no rest.");
});

test("v240: a pair rests for its longest rest, and not at all when both are 0", () => {
  const pair = (a: number, b: number) => [ex("a", a, [done, {}]), ex("b", b, [{}, {}])];
  const rests = (group: ExerciseBlock[]) => shouldAutoStartRestForSet(group[1]!, "b1", group);
  assert.equal(rests(pair(90, 0)), true);
  assert.equal(rests(pair(0, 0)), false);
  assert.equal(cue(pair(90, 0), "b", "b1"), "Straight from A1, no rest. Then rest 90s.");
  assert.equal(cue(pair(0, 0), "b", "b1"), "Straight from A1, no rest. Then A1.");
  // On its own, 0 still means no rest.
  const alone = ex("s", 0, [{}, {}], undefined);
  assert.equal(shouldAutoStartRestForSet(alone, "s1"), false);
});

test("v240: the rest shows once, on the last exercise still open", () => {
  const [a, b] = [ex("a", 90, [{}, {}]), ex("b", 60, [{}, {}])];
  assert.equal(restShown(a, [a, b]), null);
  assert.deepEqual(restShown(b, [a, b]), { seconds: 90, words: "after both" });
  const finished = ex("b", 60, [done]);
  assert.deepEqual(restShown(a, [a, finished]), { seconds: 90, words: "rest" });
  assert.deepEqual(restShown(b, [a, a, b]), { seconds: 90, words: "after all 3" });
  assert.deepEqual(restShown(a), { seconds: 90, words: "rest" });
});
