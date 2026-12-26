import "fake-indexeddb/auto";
import { IDBFactory } from "fake-indexeddb";
import assert from "node:assert/strict";
import test from "node:test";
import { defaultState, makeExercise, makeSet, makeWorkout, type TrainingState, type WorkoutSession } from "../app/domain/training-types";
import { makeHyroxWorkout, updateHyrox } from "../app/domain/hyrox";
import { advanceSplitRotation } from "../app/domain/split-rotation";
import { canUndoFinish, finishSkippedWorkoutState, finishWorkoutState, rememberFinish, undoFinishState } from "../app/domain/workout-transitions";
import { extractFitlogBlocks, parseFitlog, suggestFitlogFix } from "../app/interchange/fitlog";
import { validatedState } from "../app/persistence/training-validation";
import { listSnapshots, loadSnapshot, resetTrainingData, saveSnapshot } from "../app/persistence/training-storage";

const START = "2026-12-26T10:00:00.000Z", END = "2026-12-26T11:00:00.000Z", LATER = "2026-12-26T11:05:00.000Z";
const active = (name = "Push"): WorkoutSession => {
  const exercise = { ...makeExercise("lb", 90, "Bench Press"), sets: [true, false].map((completed) => makeSet("lb", { plannedReps: "5", actualReps: completed ? "5" : "", actualWeight: completed ? 100 : null, plannedWeight: 100, loadType: "weighted", weightMode: "total", completed })) };
  return { ...makeWorkout("lb", 90, name), status: "active", startedAt: START, completedAt: null, updatedAt: START, exercises: [exercise], cardio: [], blockOrder: [{ type: "exercise", id: exercise.id }] };
};
const finished = (): WorkoutSession => ({ ...active(), status: "completed", completedAt: END });
const logOf = (...workouts: WorkoutSession[]): TrainingState => ({ ...defaultState(), workouts });
const weighIns = (count: number): TrainingState => ({ ...defaultState(), bodyweightEntries: Array.from({ length: count }, (_, index) => ({ id: `kg-${index}`, date: "2026-12-02", weight: 180, unit: "lb" as const, updatedAt: START })) });
const copies = async () => (await Promise.all((await listSnapshots()).filter((copy) => copy.reason === "before-reset").map(async (copy) => {
  const { state } = (await loadSnapshot(copy.id))!;
  return `${state.workouts.length} workouts, ${state.bodyweightEntries.length} weigh-ins`;
}))).sort();
/** A phone with nothing on it. */
const clean = async () => { globalThis.indexedDB = new IDBFactory(); assert.deepEqual(await copies(), []); };

test("v213: erasing a log with one test workout keeps the copy with 300 weigh-ins", async () => {
  await clean();
  await resetTrainingData(defaultState(), undefined, weighIns(300));
  await resetTrainingData(defaultState(), undefined, logOf(finished()));
  assert.deepEqual(await copies(), ["0 workouts, 300 weigh-ins", "1 workouts, 0 weigh-ins"]);
  // A third, tiny log costs neither.
  await resetTrainingData(defaultState(), undefined, { ...defaultState(), goals: ["Row more"] });
  assert.deepEqual(await copies(), ["0 workouts, 0 weigh-ins", "0 workouts, 300 weigh-ins", "1 workouts, 0 weigh-ins"]);
});

test("v213: many weigh-ins do not push out the copy with workouts", async () => {
  await clean();
  await resetTrainingData(defaultState(), undefined, logOf(finished(), finished()));
  await resetTrainingData(defaultState(), undefined, weighIns(50));
  assert.deepEqual(await copies(), ["0 workouts, 50 weigh-ins", "2 workouts, 0 weigh-ins"]);
});

test("v213: the copies kept by erasing survive the copies made while training", async () => {
  await clean();
  await resetTrainingData(defaultState(), undefined, logOf(finished(), finished(), finished()));
  await resetTrainingData(defaultState(), undefined, logOf(finished()));
  for (const reason of ["before-start", "workout-complete", "before-restore"]) await saveSnapshot(logOf(finished()), reason);
  assert.deepEqual(await copies(), ["1 workouts, 0 weigh-ins", "3 workouts, 0 weigh-ins"]);
});

test("v213: a paste with one workout cut off says which one", () => {
  const block = (name: string, end = "\n[/FITLOG]") => `[FITLOG:3]\nWORKOUT|${name}|2026-12-26\nEXERCISE|Row\nSET|5|100 lb total|${end}`;
  const says = (text: string) => { try { extractFitlogBlocks(text); return ""; } catch (error) { return (error as Error).message; } };
  assert.match(says(`${block("Push", "")}\n\n${block("Pull")}`), /^Workout 1 \(Push\) is cut off: missing closing \[\/FITLOG\]/);
  assert.match(says(`${block("Push")}\n${block("Pull")}\n${block("Legs", "")}`), /^Workout 3 \(Legs\) is cut off/);
  assert.match(suggestFitlogFix(says(`${block("Push", "")}\n${block("Pull")}`))!, /where that workout ends/);
  assert.equal(extractFitlogBlocks(`${block("Push")}\n${block("Pull")}`).length, 2);
});

test("v213: numbers that are probably a slip get a warning, and are still read the same", () => {
  const read = (body: string) => parseFitlog(`[FITLOG:3]\nWORKOUT|A|2026-12-26\n${body}\n[/FITLOG]`);
  const warned = (body: string) => read(body).importWarnings ?? [];
  const thousand = read("EXERCISE|Leg Press\nSET|5|1.000 lb total|");
  assert.equal(thousand.exercises[0]!.sets[0]!.plannedWeight, 1);
  assert.match(thousand.importWarnings!.join(), /1\.000 lb total is read as 1 lb/);
  const rest = read("EXERCISE|Squat\nSET|5|100 lb total|\nREST|2");
  assert.equal(rest.exercises[0]!.restSec, 2);
  assert.match(rest.importWarnings!.join(), /rest is read as 2 seconds\. For minutes, write 2 min/);
  assert.match(warned("EXERCISE|Assisted Pull-up\nSET|8|40 lb total|").join(), /weight you lift.*write 40 lb assisted/);
  for (const fine of ["EXERCISE|Squat\nSET|5|1,000 lb total|\nREST|90", "EXERCISE|Squat\nSET|5|42.5 kg total|\nREST|2 min", "EXERCISE|Squat\nSET|5|0.125 kg total|\nREST|0", "EXERCISE|Assisted Pull-up\nSET|8|40 lb assisted|\nREST|0:05", "EXERCISE|Pull-up\nSET|8|Bodyweight|\nREST|10"]) assert.deepEqual(warned(fine), [], fine);
});

test("v213: undo after finishing opens the same workout with the same ticks", () => {
  const workout = active(), before = { ...logOf(workout), activeWorkoutId: workout.id };
  const after = finishWorkoutState(before, { ...workout, sessionRpe: "8" }, END);
  const undo = rememberFinish(before, after, workout.id)!;
  assert.equal(after.settings.firstWorkoutNote, "show");
  const back = undoFinishState(after, undo, LATER);
  assert.equal(back.activeWorkoutId, workout.id);
  assert.deepEqual(back.workouts, [{ ...workout, updatedAt: LATER }]);
  assert.equal(back.settings.firstWorkoutNote, before.settings.firstWorkoutNote);
  assert.doesNotThrow(() => validatedState(back));
  assert.equal(finishWorkoutState(back, back.workouts[0]!, LATER).workouts[0]!.status, "completed");
});

test("v213: undo never overwrites something newer, and never opens a second workout", () => {
  const workout = active(), before = { ...logOf(workout), activeWorkoutId: workout.id };
  const after = finishWorkoutState(before, workout, END), undo = rememberFinish(before, after, workout.id)!;
  const edited = { ...after, workouts: after.workouts.map((item) => ({ ...item, notes: "Felt good", updatedAt: LATER })) };
  const deleted = { ...after, workouts: [] };
  const other = active("Pull"), busy = { ...after, workouts: [other, ...after.workouts], activeWorkoutId: other.id };
  for (const state of [edited, deleted, busy]) {
    assert.equal(canUndoFinish(state, undo), false);
    assert.equal(undoFinishState(state, undo, LATER), state);
  }
  const newer = { ...after, goals: ["Bench 200"], settings: { ...after.settings, defaultRestSec: 45, firstWorkoutNote: "dismissed" as const } };
  const back = undoFinishState(newer, undo, LATER);
  assert.deepEqual([back.goals, back.settings.defaultRestSec, back.settings.firstWorkoutNote], [["Bench 200"], 45, "dismissed"]);
});

test("v213: undo gives the split its day back, unless the split moved on", () => {
  const workout = { ...active(), templateId: "b" }, base = logOf(workout);
  const before: TrainingState = { ...base, activeWorkoutId: workout.id, settings: { ...base.settings, splitRotation: { templateIds: ["a", "b"], lastCompletedTemplateId: "a", updatedAt: START } } };
  const done = finishWorkoutState(before, workout, END), after = { ...done, settings: advanceSplitRotation(done.settings, "b", END) };
  const undo = rememberFinish(before, after, workout.id)!;
  assert.equal(after.settings.splitRotation!.lastCompletedTemplateId, "b");
  assert.equal(undoFinishState(after, undo, LATER).settings.splitRotation!.lastCompletedTemplateId, "a");
  const moved = { ...after, settings: { ...after.settings, splitRotation: { templateIds: ["b"], lastCompletedTemplateId: "b", updatedAt: LATER } } };
  assert.deepEqual(undoFinishState(moved, undo, LATER).settings.splitRotation, moved.settings.splitRotation);
});

test("v213: undo works for a skipped workout, and a HYROX clock comes back paused", () => {
  const workout = active(), before = { ...logOf(workout), activeWorkoutId: workout.id };
  const skipped = finishSkippedWorkoutState(before, workout, END);
  assert.equal(undoFinishState(skipped, rememberFinish(before, skipped, workout.id)!, LATER).workouts[0]!.status, "active");
  const race = { ...updateHyrox({ ...makeHyroxWorkout("men_open"), status: "active" }, "start", Date.parse(START)), status: "active" as const };
  const racing = { ...logOf(race), activeWorkoutId: race.id }, over = finishWorkoutState(racing, race, END);
  const clock = undoFinishState(over, rememberFinish(racing, over, race.id)!, LATER).workouts[0]!.hyrox!;
  assert.equal(clock.runningSince, null);
  assert.equal(clock.segmentElapsedMs, 60 * 60 * 1000);
});
