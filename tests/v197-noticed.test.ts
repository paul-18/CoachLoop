import assert from "node:assert/strict";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";

import { APP_RELEASE, APP_VERSION } from "../app/app-release";
import { bestLifts } from "../app/domain/best-lifts";
import { isFreshExercise, setsLine, setsToCopy, withCopiedSets } from "../app/domain/copy-sets";
import { makeCrossfit } from "../app/domain/crossfit";
import { makeHyroxWorkout } from "../app/domain/hyrox";
import { planDifferences } from "../app/domain/plan-review";
import { targetForCoverage } from "../app/domain/training-coverage";
import { defaultState, makeBlankExercise, makeCardio, makeExercise, makeSet, makeWorkout, type TrainingSet, type TrainingState, type WorkoutSession } from "../app/domain/training-types";
import { HyroxResults } from "../app/views/hyrox-ui";
import { historyLine } from "../app/views/shared";
import { wholeWorkout } from "../app/views/share-lines";

const done = (reps: string, weight: number | null, more: Partial<TrainingSet> = {}) => makeSet("lb", { completed: true, loadType: "weighted", weightMode: "total", plannedReps: "", actualReps: reps, actualWeight: weight, ...more });
const session = (id: string, date: string, lifts: Array<[string, TrainingSet[]]>, more: Partial<WorkoutSession> = {}): WorkoutSession => {
  const exercises = lifts.map(([name, sets]) => ({ ...makeExercise("lb", 90), name, sets }));
  return { ...makeWorkout("lb", 90), id, name: "Upper", status: "completed", date, completedAt: `${date}T12:00:00.000Z`, cardio: [], exercises, blockOrder: exercises.map((item) => ({ type: "exercise" as const, id: item.id })), ...more };
};
const withWorkouts = (...workouts: WorkoutSession[]): TrainingState => ({ ...defaultState(), workouts });

test("v197: sets with the same weight share one line", () => {
  assert.equal(setsLine([done("5", 225), done("5", 225), done("4", 225)]), "225 lb × 5, 5, 4");
  assert.equal(setsLine([done("8", 50, { weightMode: "per_hand" }), done("8", 50, { weightMode: "per_hand" })]), "50 lb each · 2 × 8");
  assert.equal(setsLine([done("12", null, { loadType: "bodyweight" }), done("5", 25, { loadType: "bodyweight", weightMode: "added" })]), "12 · +25 lb × 5");
});

test("v197: a new exercise can start from last time or from the exercise above it, as a plan only", () => {
  const old = session("old", "2026-12-01", [["Barbell Bench Press", [done("10", 45, { warmup: true }), done("8", 185), done("6", 185)]]]);
  const newer = session("new", "2026-12-08", [["Barbell Bench Press", [done("5", 200), makeSet("lb", { skipped: true })]]]);
  const above = { ...makeExercise("lb", 90), name: "Barbell Row", sets: [makeSet("lb", { plannedReps: "8", plannedWeight: 135 }), makeSet("lb", { plannedReps: "8", plannedWeight: 135 }), makeSet("lb", { warmup: true, plannedReps: "15" })] };
  const fresh = makeBlankExercise("lb", 90, "Barbell Bench Press");
  const workout: WorkoutSession = { ...makeWorkout("lb", 90), id: "now", date: "2026-12-10", status: "active", exercises: [above, fresh], blockOrder: [{ type: "exercise", id: above.id }, { type: "exercise", id: fresh.id }] };
  const state = withWorkouts(old, newer, workout);
  const choices = setsToCopy(state, workout, fresh);
  assert.deepEqual(choices.map((item) => [item.from, item.label]), [["Last time", "200 lb × 5"], ["Same as Barbell Row", "2 × 8"]]);

  const last = withCopiedSets(fresh, choices[0]!, "lb");
  assert.deepEqual(last.sets.map((set) => [set.plannedReps, set.plannedWeight, set.actualReps, set.actualWeight, set.completed]), [["5", 200, "", null, false]]);
  assert.deepEqual(new Set(last.deletedSetIds), new Set(fresh.sets.map((set) => set.id)), "replaced sets stay deleted after a merge");
  // Another exercise's weight never comes along.
  assert.deepEqual(withCopiedSets(fresh, choices[1]!, "lb").sets.map((set) => [set.plannedReps, set.plannedWeight]), [["8", null], ["8", null]]);
  // Anything planned or typed means the choice is no longer offered.
  assert.equal(isFreshExercise(last), false);
  assert.deepEqual(setsToCopy(state, workout, above), []);
  assert.deepEqual(setsToCopy(state, workout, { ...fresh, sets: [{ ...fresh.sets[0]!, actualReps: "3" }] }), []);
});

test("v197: Best lifts shows each exercise once, and how close it is to your best ever", () => {
  const state = withWorkouts(
    session("a", "2026-08-01", [["Barbell Bench Press", [done("5", 225)]], ["Barbell Curl", [done("10", 60)]]]),
    session("b", "2026-12-08", [["Barbell Bench Press", [done("5", 180), done("5", 135)]], ["Pull-Up", [done("12", null, { loadType: "bodyweight" })]], ["Dumbbell Press", [done("8", 60, { weightMode: "per_hand" })]]]),
    session("later", "2026-12-20", [["Barbell Bench Press", [done("5", 500)]]]),
  );
  const recent = bestLifts(state, "2026-12-10", 42);
  assert.deepEqual(recent.map((item) => item.metric), ["e1rm", "load", "reps"]);
  assert.match(recent[0]!.best.setLabel, /^180 lb/);
  assert.equal(recent[0]!.best.date, "2026-12-08");
  assert.equal(Math.round(recent[0]!.share * 100), 80);
  assert.equal(recent.find((item) => item.name === "Pull-Up")!.share, 1);
  const all = bestLifts(state, "2026-12-10", null);
  assert.equal(all.length, 4);
  assert.match(all[0]!.best.setLabel, /^225 lb/);
  assert.deepEqual(bestLifts(defaultState(), "2026-12-10", 42), []);
});

test("v197: the shared picture holds the whole workout, in order, without skipped work", () => {
  const run = { ...makeCardio("run", "Easy Run"), completed: true, actualDurationMin: 28, actualDistanceKm: 5 };
  const missed = { ...makeCardio("bike", "Bike"), skipped: true };
  const workout = session("w", "2026-12-08", [["Barbell Bench Press", [done("10", 45, { warmup: true }), done("5", 185)]], ["Barbell Curl", [makeSet("lb", { skipped: true })]]]);
  workout.cardio = [run, missed];
  workout.blockOrder = [{ type: "activity", id: run.id }, ...workout.blockOrder, { type: "activity", id: missed.id }];
  const state = withWorkouts(session("before", "2026-12-01", [["Barbell Bench Press", [done("5", 155)]]]), workout);
  const whole = wholeWorkout(state, workout)!;
  assert.deepEqual(whole.lines, [{ name: "Easy Run", detail: "5 km · 28 min", pr: false }, { name: "Barbell Bench Press", detail: "185 lb × 5", pr: true }]);
  assert.equal(wholeWorkout(state, { ...workout, status: "active" }), null);

  const wod = { ...makeCrossfit({ format: "amrap", minutes: 20, rounds: null, scheme: "", moves: ["5 pull-ups", "10 push-ups"] }), completed: true, roundsDone: 12, actualDurationMin: 20 };
  const crossfit = session("c", "2026-12-09", [], { cardio: [wod], blockOrder: [{ type: "activity", id: wod.id }] });
  assert.deepEqual(wholeWorkout(state, crossfit)!.lines.map((line) => [line.name, line.detail]), [["CrossFit", historyLine(crossfit)], ["20 min AMRAP", "5 pull-ups · 10 push-ups"]]);
  assert.match(historyLine(crossfit), /12 rounds/);
});

test("v197: reps inside the planned range are not a change to the plan", () => {
  const planned = (reps: string, actual: string) => planDifferences(session("p", "2026-12-08", [["Squat", [done(actual, 200, { plannedReps: reps, plannedWeight: 200 })]]])).length;
  assert.deepEqual([planned("6-8", "8"), planned("6–8", "6"), planned("8+", "11"), planned("6-8", "5"), planned("8", "7")], [0, 0, 0, 1, 1]);
});

test("v197: carries and other whole-body moves count toward a muscle, and the version people see is short", () => {
  for (const [name, muscle] of [["Farmer's Carry", "Upper back"], ["Suitcase Carry", "Abs"], ["Sled Push", "Quads"], ["Wall Ball", "Quads"], ["Burpee", "Quads"], ["Mountain Climber", "Abs"]] as const)
    assert.equal(targetForCoverage(name)?.primary[0], muscle, name);
  assert.match(APP_VERSION, /^\d+\.\d+(?:\.\d)?$/);
  assert.match(APP_RELEASE, /^v\d+$/, "updates and backups still compare a number that only goes up");
});

test("v197: a HYROX stopped early shows one total everywhere", () => {
  const workout = makeHyroxWorkout("men_open");
  workout.hyrox!.segments[0]!.splitMs = 60_000;
  Object.assign(workout.hyrox!, { endedEarly: true, segmentElapsedMs: 5_000 });
  const html = renderToStaticMarkup(createElement(HyroxResults, { workout }));
  assert.match(html, /<strong>1:00<\/strong>/);
  assert.match(html, /0:05 on the segment you didn’t finish/);
  assert.match(historyLine(workout), /1:00/);
});
