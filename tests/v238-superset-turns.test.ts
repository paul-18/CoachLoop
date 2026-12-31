import assert from "node:assert/strict";
import test from "node:test";
import { nextOpenBlock, nextOpenSet, nextRestTarget, shouldAutoStartRestForSet, supersetGroupExercises } from "../app/domain/completion";
import { makeExercise, makeSet, makeWorkout, type ExerciseBlock, type TrainingSet, type WorkoutSession } from "../app/domain/training-types";

type Kind = "w" | "s" | "d";
const block = (name: string, kinds: string, supersetId?: string): ExerciseBlock => ({
  ...makeExercise("lb", 60, name), ...(supersetId ? { supersetId } : {}),
  sets: ([...kinds] as Kind[]).map((kind) => makeSet("lb", { plannedReps: "8", plannedWeight: 50, loadType: "weighted", weightMode: "total", ...(kind === "w" ? { warmup: true } : {}), ...(kind === "d" ? { dropSet: true } : {}) })),
});
const session = (...exercises: ExerciseBlock[]): WorkoutSession => ({ ...makeWorkout("lb", 60, "Pairs"), status: "active", exercises, cardio: [], blockOrder: exercises.map((item) => ({ type: "exercise" as const, id: item.id })) });

/** Follows the app (or the given names first) and writes what was done, with "|" where a rest starts. */
function play(start: WorkoutSession, picks: Array<[string, number]> = []): string {
  let workout = start;
  const out: string[] = [];
  for (let step = 0; step < 40; step += 1) {
    const open = nextOpenBlock(workout);
    if (open?.type !== "exercise") break;
    const pick = picks[step];
    const exercise = pick ? workout.exercises.find((item) => item.name === pick[0])! : open.exercise;
    const set: TrainingSet = pick ? exercise.sets[pick[1] - 1] : nextOpenSet(exercise.sets)!;
    out.push(`${exercise.name}${exercise.sets.indexOf(set) + 1}`);
    workout = { ...workout, exercises: workout.exercises.map((item) => item.id !== exercise.id ? item : { ...item, sets: item.sets.map((row) => row.id === set.id ? { ...row, completed: true } : row) }) };
    const live = workout.exercises.find((item) => item.id === exercise.id)!;
    const group = supersetGroupExercises(workout, live.supersetId);
    if (!shouldAutoStartRestForSet(live, set.id, group.length ? group : undefined)) continue;
    out.push("|");
    const said = nextRestTarget(workout, exercise.id, set.id), shown = nextOpenBlock(workout);
    assert.ok(said?.type === "exercise" && shown?.type === "exercise");
    assert.equal(`${said.exercise.name} ${said.set.id}`, `${shown.exercise.name} ${nextOpenSet(shown.exercise.sets)?.id}`, "the rest bar and the page name the same set");
  }
  return out.join(" ");
}

test("v238: a drop set in a superset follows straight on, with no rest and no partner in between", () => {
  assert.equal(play(session(block("A", "ssd", "x"), block("B", "ss", "x"))), "A1 B1 | A2 A3 B2");
  assert.equal(play(session(block("A", "ss", "x"), block("B", "ssd", "x"))), "A1 B1 | A2 B2 B3");
  assert.equal(play(session(block("A", "sdsd", "x"), block("B", "ss", "x"))), "A1 A2 B1 | A3 A4 B2");
  assert.equal(play(session(block("A", "ss", "x"), block("B", "sdsd", "x"))), "A1 B1 B2 | A2 B3 B4");
});

test("v238: doing the second exercise first keeps the rest bar and the page together", () => {
  assert.equal(play(session(block("A", "ss", "x"), block("B", "ss", "x")), [["B", 1], ["A", 1]]), "B1 A1 | A2 B2");
});

test("v238: a warm-up left behind does not take over the superset", () => {
  assert.equal(play(session(block("A", "wsss", "x"), block("B", "sss", "x")), [["A", 2]]), "A2 B1 | A3 B2 | A4 B3 A1");
});

test("v238: an exercise between the two halves waits until the superset is done", () => {
  assert.equal(play(session(block("A", "ss", "x"), block("Mid", "s"), block("B", "ss", "x"))), "A1 B1 | A2 B2 Mid1");
});

test("v238: ordinary supersets go as before", () => {
  assert.equal(play(session(block("A", "sss", "x"), block("B", "sss", "x"))), "A1 B1 | A2 B2 | A3 B3");
  assert.equal(play(session(block("A", "wwss", "x"), block("B", "ss", "x"))), "A1 A2 A3 B1 | A4 B2");
  assert.equal(play(session(block("A", "ss", "x"), block("B", "ss", "x"), block("C", "ss", "x"))), "A1 B1 C1 | A2 B2 C2");
  assert.equal(play(session(block("A", "sss", "x"), block("B", "s", "x"))), "A1 B1 | A2 | A3");
});
