import "fake-indexeddb/auto";
import assert from "node:assert/strict";
import test from "node:test";

import { defaultCoachDraft, resolveCoachOptionsFromDraft } from "../app/domain/coach-draft";
import { completedSetValues, editedSet } from "../app/domain/completion";
import { readDecimalEntry } from "../app/domain/decimal-entry";
import { findCatalogMatch, type CatalogExercise } from "../app/domain/exercise-catalog";
import { coverageForLastDays, exerciseMappingEntries } from "../app/domain/training-coverage";
import { parseRepTarget } from "../app/domain/rep-target";
import { defaultState, makeCardio, makeExercise, makeSet, makeWorkout, type TrainingState, type WorkoutSession } from "../app/domain/training-types";
import { canSerializeFitlogV3, fitlogOmissions, parseFitlog, workoutToFitlogV3 } from "../app/interchange/fitlog";
import { mergeRestoredState } from "../app/persistence/cloud-sync";
import { listSnapshots, loadSnapshot, resetTrainingData } from "../app/persistence/training-storage";

const value = (text: string, unit?: Parameters<typeof readDecimalEntry>[1]) => {
  const entry = readDecimalEntry(text, unit);
  return entry.ok ? entry.value : "refused";
};

test("v167: number boxes keep the meaning of commas and units, or refuse the text", () => {
  assert.equal(value("92,5"), 92.5);
  assert.equal(value("92.5"), 92.5);
  assert.equal(value("0,125"), 0.125);
  assert.equal(value("100 kg", "kg"), 100);
  assert.equal(value("100lbs", "lb"), 100);
  assert.equal(value(""), null);
  for (const [text, unit] of [["100 kg", "lb"], ["5 mi", "km"], ["2 km", "m"], ["30 min", "s"], ["100 kg", undefined], ["1,000", "lb"], ["1,234.5", "lb"], ["1e2", "lb"], ["+180", "lb"], ["1 000", "lb"], ["١٨٠", "lb"]] as const) {
    assert.equal(value(text, unit), "refused", text);
  }
});

const completed = (reps: string[], name = "Reverse Lunge"): WorkoutSession => {
  const exercise = { ...makeExercise("lb", 90, name), sets: reps.map((actualReps) => makeSet("lb", { plannedReps: "8", actualReps, actualWeight: 50, loadType: "weighted", completed: true })) };
  return { ...makeWorkout("lb", 90, "Copy test"), status: "completed", completedAt: "2026-12-01T12:00:00.000Z", date: "2026-12-01", exercises: [exercise], cardio: [], blockOrder: [{ type: "exercise", id: exercise.id }] };
};

test("v167: per-side, timed, total and AMRAP reps survive a FITLOG copy and re-import", () => {
  const reps = ["12/side", "8 each leg", "8 each side", "30 seconds each side", "120 total", "AMRAP", "8-10", "8"];
  const workout = completed(reps);
  assert.deepEqual(fitlogOmissions(workout), []);
  assert.deepEqual(parseFitlog(workoutToFitlogV3(workout), "lb", {}).exercises[0].sets.map((set) => set.plannedReps), reps);
  for (const text of ["0/side", "10-8/side", "10 slow", "Completed", "12 / 8", "8-10 total"]) assert.equal(parseRepTarget(text), null, text);
});

test("v167: anything FITLOG cannot hold is named, and the plan never stands in for it", () => {
  const workout = completed(["Completed", "8"]);
  const text = workoutToFitlogV3(workout);
  assert.equal(text.match(/^SET\|/gm)?.length, 1);
  assert.deepEqual(fitlogOmissions(workout), ["Reverse Lunge, set 1 (reps “Completed”)"]);
});

test("v167: a completed workout copies only finished sets, intervals and efforts", () => {
  const workout = completed(["8", "8"]);
  workout.exercises[0].sets[1].completed = false;
  const run = { ...makeCardio("run", "Intervals"), plannedDurationMin: 30, plannedDistanceKm: 6, segments: [
    { id: "s1", kind: "run" as const, plannedDurationSec: 600, actualDurationSec: 600, plannedDistanceM: 2000, actualDistanceM: 2000, status: "completed" as const },
    { id: "s2", kind: "run" as const, plannedDurationSec: 600, actualDurationSec: null, plannedDistanceM: 2000, actualDistanceM: null, status: "skipped" as const },
    { id: "s3", kind: "run" as const, plannedDurationSec: 600, actualDurationSec: null, plannedDistanceM: 2000, actualDistanceM: null, status: "unknown" as const },
  ] };
  const walk = { ...makeCardio("walk", "Never started"), plannedDurationMin: 20 };
  workout.cardio = [run, walk];
  workout.blockOrder.push({ type: "activity", id: run.id }, { type: "activity", id: walk.id });
  const text = workoutToFitlogV3(workout);
  assert.equal(text.match(/^SET\|/gm)?.length, 1);
  assert.equal(text.match(/^SEGMENT\|/gm)?.length, 1);
  assert.doesNotMatch(text, /DURATION\|30|DISTANCE\|6|Never started/);
  assert.deepEqual(fitlogOmissions(workout), ["Reverse Lunge, set 2 (not done)", "Intervals, 2 unfinished parts", "Never started (not done)"]);
  assert.doesNotThrow(() => parseFitlog(text, "lb", {}));
  // A plan still copies in full.
  assert.equal(workoutToFitlogV3({ ...workout, status: "planned", completedAt: null }).match(/^SEGMENT\|/gm)?.length, 3);
  workout.exercises[0].sets[0].completed = false; workout.cardio = [walk];
  assert.equal(canSerializeFitlogV3(workout), false);
});

test("v167: a FITLOG tag inside a coach note cannot cut the block short", () => {
  const workout = completed(["8"]);
  workout.exercises[0].coachNotes = "Ends with [/FITLOG] here";
  const extra = completed(["5"], "Bench Press").exercises[0];
  workout.exercises.push(extra); workout.blockOrder.push({ type: "exercise", id: extra.id });
  assert.equal(parseFitlog(workoutToFitlogV3(workout), "lb", {}).exercises.length, 2);
});

test("v167: an imported per-side set completes in one tap; a range or AMRAP still asks for the result", () => {
  const set = makeSet("lb", { plannedReps: "12/side", plannedWeight: 40, loadType: "weighted" });
  assert.equal(completedSetValues(set).actualReps, "12/side");
  const done = editedSet({ ...set, ...completedSetValues(set), completed: true }, { rpe: "8" }, "2026-12-01T00:00:00.000Z");
  assert.equal(done.completed, true);
  for (const plannedReps of ["8-10/side", "AMRAP"]) assert.throws(() => completedSetValues({ ...set, plannedReps }), /Enter the reps/);
  assert.throws(() => completedSetValues({ ...set, actualReps: "abc" }), /positive whole number/);
});

test("v167: Coach keeps trailing spaces while typing, and null clears a saved cutoff", () => {
  const draft = { ...defaultCoachDraft("2026-12-01"), emphasis: "emphasize ", since: "2026-11-30", sinceAt: "2026-11-30T08:00:00.000Z" };
  const options = resolveCoachOptionsFromDraft(draft, defaultState(), "2026-12-01", { since: null, sinceAt: null });
  assert.equal(options.emphasis, "emphasize ");
  assert.equal(options.since, null);
  assert.equal(options.sinceAt, null);
});

test("v167: exercise names matching object internals are safe, and aliases ignore case", () => {
  const catalog = [{ id: 1, slug: "farmers-carry", name: "Farmer's Carry", category: "Core", svg: "svgs/farmers-carry.svg", trackingType: "weight_distance_time", aliases: [] }] satisfies CatalogExercise[];
  for (const name of ["constructor", "toString", "__proto__", "hasOwnProperty"]) assert.equal(findCatalogMatch(name, catalog, [], {}), null);
  const workout = completed(["8"], "constructor");
  const state = { ...defaultState(), workouts: [workout] };
  assert.doesNotThrow(() => { exerciseMappingEntries(state); coverageForLastDays(state, 7, "2026-12-01"); });
  assert.equal(findCatalogMatch("Farmer Carry", catalog, [], { "farmer carry": "Farmer's Carry" })?.slug, "farmers-carry");
});

test("v167: a deleted weigh-in cannot displace a valid one from the same date", () => {
  const entry = (id: string, updatedAt: string) => ({ id, date: "2026-12-01", weight: 180, unit: "lb" as const, updatedAt });
  const local: TrainingState = { ...defaultState(), bodyweightEntries: [entry("keep", "2026-12-01T01:00:00.000Z")], deletedBodyweightIds: ["gone"] };
  const backup: TrainingState = { ...defaultState(), bodyweightEntries: [entry("gone", "2026-12-01T09:00:00.000Z")] };
  assert.deepEqual(mergeRestoredState(local, backup).bodyweightEntries.map((item) => item.id), ["keep"]);
  assert.deepEqual(mergeRestoredState(backup, local).bodyweightEntries.map((item) => item.id), ["keep"]);
});

test("v167: a record stamped in the far future loses to a real edit, in either direction", () => {
  const real = { ...makeWorkout("lb", 90, "Real edit"), updatedAt: new Date().toISOString() };
  const broken = { ...structuredClone(real), name: "Broken clock", updatedAt: "2099-01-01T00:00:00.000Z" };
  const a: TrainingState = { ...defaultState(), workouts: [real] }, b: TrainingState = { ...defaultState(), workouts: [broken] };
  assert.equal(mergeRestoredState(a, b).workouts[0].name, "Real edit");
  assert.equal(mergeRestoredState(b, a).workouts[0].name, "Real edit");
  assert.equal(mergeRestoredState(defaultState(), b).workouts.length, 1, "it is still kept when it is the only copy");
});

test("v167: erasing an empty log keeps the recovery copy that holds the history", async () => {
  const full: TrainingState = { ...defaultState(), workouts: [{ ...makeWorkout("lb", 90, "History"), status: "completed", completedAt: "2026-12-01T12:00:00.000Z" }] };
  await resetTrainingData(defaultState(), undefined, full);
  await resetTrainingData(defaultState(), undefined, defaultState());
  const copies = await listSnapshots();
  assert.deepEqual(copies.map((copy) => copy.reason), ["before-reset"]);
  assert.equal((await loadSnapshot(copies[0].id))?.state.workouts[0].name, "History");
});
