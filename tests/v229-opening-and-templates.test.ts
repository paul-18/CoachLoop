import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { mergeTrainingStates } from "../app/persistence/cloud-sync";
import { keepInTemplate, templateChanges, undoKeep } from "../app/domain/template-update";
import { defaultState, makeExercise, makeSet, makeWorkout, type ExerciseBlock, type TrainingSet, type TrainingState, type WorkoutSession } from "../app/domain/training-types";
import { repeatWorkoutDraft, templateWorkoutDraft } from "../app/domain/workout-copy";

const T0 = "2026-12-01T10:00:00.000Z", T1 = "2026-12-28T10:00:00.000Z", T2 = "2026-12-28T10:00:03.000Z";
const planned = (weight: number | null, reps = "5", extra: Partial<TrainingSet> = {}) => makeSet("lb", { plannedReps: reps, plannedWeight: weight, loadType: "weighted", weightMode: "total", updatedAt: T0, ...extra });
const exercise = (name: string, ...sets: TrainingSet[]): ExerciseBlock => ({ ...makeExercise("lb", 90, name), sets, updatedAt: T0 });
const session = (exercises: ExerciseBlock[]): WorkoutSession => ({ ...makeWorkout("lb", 90, "Push"), exercises, cardio: [], blockOrder: exercises.map(({ id }) => ({ type: "exercise" as const, id })), updatedAt: T0 });
const did = (set: TrainingSet, weight: number, reps = "5", extra: Partial<TrainingSet> = {}): TrainingSet => ({ ...set, actualWeight: weight, actualReps: reps, completed: true, ...extra });

/** A template, and the workout started from it with every set changed by `log`. */
function trained(blocks: ExerciseBlock[], log: (exercise: ExerciseBlock, index: number) => ExerciseBlock) {
  const template = { ...templateWorkoutDraft(session(blocks)), updatedAt: T0 };
  const workout: WorkoutSession = { ...repeatWorkoutDraft(template), status: "completed", completedAt: T1 };
  workout.exercises = workout.exercises.map(log);
  const state: TrainingState = { ...defaultState(), workouts: [workout, template] };
  return { state, workout, template };
}
const texts = (state: TrainingState, workout: WorkoutSession) => templateChanges(state, workout).map(({ name, text }) => `${name}: ${text}`);

test("v229: heavier and extra sets are offered, less is never mentioned", () => {
  const { state, workout } = trained([exercise("Bench Press", planned(180), planned(180)), exercise("Row", planned(100), planned(100)), exercise("Curl", planned(30)), exercise("Dip", planned(20))], (item, index) => ({ ...item, sets: [
    item.sets.map((set) => did(set, 185)),
    [...item.sets.map((set) => did(set, 100)), did(makeSet("lb", { loadType: "weighted", weightMode: "total" }), 100)],
    item.sets.map((set) => did(set, 25)),
    item.sets.map((set) => did(set, 30, "3")),
  ][index]! }));
  assert.deepEqual(texts(state, workout), ["Bench Press: 180 → 185 lb", "Row: 2 → 3 sets"]);
});

test("v229: only a workout from a template that is still there is asked about", () => {
  const { state, workout } = trained([exercise("Bench Press", planned(180))], (item) => ({ ...item, sets: item.sets.map((set) => did(set, 185)) }));
  assert.equal(templateChanges(state, workout).length, 1);
  assert.equal(templateChanges(state, { ...workout, templateId: undefined, source: "fitlog", startedFromPlan: true }).length, 0, "a plan from an AI chat");
  assert.equal(templateChanges({ ...state, workouts: [workout] }, workout).length, 0, "a deleted template");
});

test("v229: part of the sets, two units, less help and warm-ups", () => {
  const { state, workout } = trained([
    exercise("Bench Press", planned(95, "5", { warmup: true }), planned(180), planned(180)),
    exercise("Squat", planned(220)), exercise("Assisted Pull-up", planned(50, "5", { weightMode: "assisted" })), exercise("Row", planned(220.46)),
  ], (item, index) => ({ ...item, sets: item.sets.map((set, at) => [did(set, at === 1 ? 185 : at ? 180 : 135), did(set, 105, "5", { unit: "kg" }), did(set, 40), did(set, 100, "5", { unit: "kg" })][index]!) }));
  assert.deepEqual(texts(state, workout), ["Bench Press: 180 → 185 lb (1 of 2 sets)", "Squat: 220 lb → 105 kg", "Assisted Pull-up: 50 → 40 lb help"]);
});

test("v229: Keep writes only what was ticked, and the finished workout stays as it was", () => {
  const { state, workout, template } = trained([exercise("Bench Press", planned(180)), exercise("Row", planned(100))], (item) => ({ ...item, sets: item.sets.map((set) => did(set, set.plannedWeight! + 5)) }));
  const next = keepInTemplate(state, workout.id, [template.exercises[0]!.id], T1), kept = next.workouts.find(({ id }) => id === template.id)!;
  assert.deepEqual(kept.exercises.map((item) => item.sets[0]!.plannedWeight), [185, 100]);
  assert.ok(kept.exercises.every((item) => item.sets.every((set) => !set.completed && set.actualWeight === null && set.actualReps === "")));
  assert.equal(next.workouts.find(({ id }) => id === workout.id), workout);
  assert.deepEqual(texts(next, workout), ["Row: 100 → 105 lb"]);
  assert.equal(keepInTemplate(state, workout.id, [], T1), state);
});

test("v229: Undo puts the template back, also after a merge, but never over a newer change", () => {
  const { state, workout, template } = trained([exercise("Bench Press", planned(180))], (item) => ({ ...item, sets: [...item.sets.map((set) => did(set, 185)), did(makeSet("lb", { loadType: "weighted", weightMode: "total" }), 185)] }));
  const next = keepInTemplate(state, workout.id, [template.exercises[0]!.id], T1);
  assert.equal(next.workouts.find(({ id }) => id === template.id)!.exercises[0]!.sets.length, 2);
  const undone = undoKeep(next, template, T1, T2), weights = (from: TrainingState) => from.workouts.find(({ id }) => id === template.id)!.exercises[0]!.sets.map((set) => set.plannedWeight);
  assert.deepEqual(weights(undone), [180]);
  assert.deepEqual(weights(mergeTrainingStates(undone, next)), [180], "a backup made in between does not bring it back");
  const newer = { ...next, workouts: next.workouts.map((item) => item.id === template.id ? { ...item, name: "Push A", updatedAt: T2 } : item) };
  assert.equal(undoKeep(newer, template, T1, T2), newer);
});

test("v229: the opening screen needs no script to show, moves only when allowed, and starts where the still picture ends", () => {
  const html = readFileSync(new URL("../index.html", import.meta.url), "utf8");
  assert.match(html, /<div id="opening" aria-hidden="true">/);
  assert.ok(html.indexOf('id="opening"') < html.indexOf('<script type="module"'));
  assert.equal((html.match(/<script/g) ?? []).length, 1, "nothing inline: the security rule would block it");
  const moving = html.slice(html.indexOf("prefers-reduced-motion:no-preference"), html.indexOf("prefers-reduced-motion:reduce"));
  for (const part of ["small", "bar", "plate", "hold"]) assert.match(moving, new RegExp(`#opening \\.${part}\\{animation`));
  assert.match(html, /scale\(\.42\)/);
  assert.match(readFileSync(new URL("../scripts/generate-splash.mjs", import.meta.url), "utf8"), /0\.3 \* 0\.42\) \/ 38/);
});
