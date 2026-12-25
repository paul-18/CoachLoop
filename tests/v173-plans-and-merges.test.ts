import assert from "node:assert/strict";
import test from "node:test";

import { performedReps, setTypeText, shouldAutoStartRestForSet, workoutProgressCopy } from "../app/domain/completion";
import { recentCatalogItems, type CatalogExercise } from "../app/domain/exercise-catalog";
import { exerciseIdentity, nameStartsWithQuery } from "../app/domain/exercise-identity";
import { parsePlanTextToSegments } from "../app/domain/activity-segments";
import { defaultState, makeExercise, makeSet, makeWorkout, type TrainingSet, type WorkoutSession } from "../app/domain/training-types";
import { weeklyProgressSummary } from "../app/domain/weekly-summary";
import { buildCoachPrompt } from "../app/interchange/coach-export";
import { fitlogKeepsPrivate, fitlogOmissions, fitlogV3Instructions, parseFitlog, workoutToFitlogV3 } from "../app/interchange/fitlog";
import { mergeTrainingStates } from "../app/persistence/cloud-sync";
import { parseBackup, restoredState, serializeBackup } from "../app/persistence/backup-tools";

const OLD = "2026-12-01T00:00:00.000Z", NEW = "2026-12-20T00:00:00.000Z";
const session = (sets: Partial<TrainingSet>[], name = "Back Squat", date = "2026-12-16"): WorkoutSession => {
  const exercise = { ...makeExercise("lb", 90), name, sets: sets.map((set) => makeSet("lb", { loadType: "weighted", completed: true, plannedReps: "5", plannedWeight: 50, actualReps: "5", actualWeight: 50, ...set })) };
  return { ...makeWorkout("lb", 90), date, status: "completed", completedAt: `${date}T12:00:00.000Z`, cardio: [], exercises: [exercise], blockOrder: [{ type: "exercise", id: exercise.id }] };
};
const setLines = (workout: WorkoutSession) => workoutToFitlogV3(workout).split("\n").filter((line) => line.startsWith("SET|"));
const plan = (last: string) => parseFitlog(`[FITLOG:3]\nWORKOUT|Push|2026-12-26\nEXERCISE|Bench Press\nSET|8|100 lb total|RPE 8|${last}\nREST|90\n[/FITLOG]`).exercises[0].sets[0];

test("v173: a coach can plan drop sets and sets to failure", () => {
  for (const [text, drop, failure] of [["DROP", true, false], ["drop set", true, false], ["FAILURE", false, true], ["To failure", false, true], ["DROP FAILURE", true, true], ["FAILURE + DROP", true, true]] as const) {
    const set = plan(text);
    assert.deepEqual([Boolean(set.dropSet), Boolean(set.failure), Boolean(set.plannedDropSet), Boolean(set.plannedFailure), set.warmup, set.completed], [drop, failure, drop, failure, false, false], text);
  }
  assert.equal(plan("WARMUP").warmup, true);
  for (const bad of ["BURNOUT", "DROP BURNOUT", "WARMUP DROP", "DROP DROP"]) assert.throws(() => plan(bad), /optional WARMUP, DROP or FAILURE/, bad);
  assert.match(fitlogV3Instructions(), /DROP FAILURE/);
  assert.equal(setTypeText(plan("DROP FAILURE")), "Drop set · To failure");
});

test("v173: a planned set to failure is not reported as reached when the mark was taken off", () => {
  const options = { mode: "new", days: 7, energy: "7,5", sleep: "", soreness: "", timeAvailable: "", equipment: "", restrictions: "", schedule: "", request: "" } as Parameters<typeof buildCoachPrompt>[1];
  const workout = { ...session([{ plannedFailure: true, failure: false }]), sessionRpe: "8,5", startedFromPlan: true };
  const brief = buildCoachPrompt({ ...defaultState(), workouts: [workout] }, options, "2026-12-16");
  assert.match(brief, /planned [^\n]*to failure/);
  assert.match(brief, /Energy: 7\.5\/10/);
  assert.match(brief, /Session effort: 8\.5\/10/);
  assert.deepEqual(setLines(workout), ["SET|5|50 lb total|"]);
});

test("v173: a finished workout copies only what was logged", () => {
  assert.deepEqual(setLines(session([{ plannedReps: "12/side", actualReps: "10" }])), ["SET|10/side|50 lb total|"]);
  assert.deepEqual(setLines(session([{ plannedRpe: "8" }])), ["SET|5|50 lb total|"]);
  assert.equal(performedReps({ plannedReps: "12", actualReps: "10" }), "10");
  const huge = session([{}, { actualWeight: 6000 }]);
  assert.equal(setLines(huge).length, 1);
  assert.match(fitlogOmissions(huge).join(), /set 2 \(load out of range\)/);
  const tiny = session([{}, { actualWeight: 1e-7 }]);
  assert.equal(parseFitlog(workoutToFitlogV3(tiny), "lb").exercises[0]!.sets.length, 1);
  assert.match(fitlogOmissions(tiny).join(), /set 2 \(load out of range\)/);
  const planned = { ...session([{ completed: false }, { completed: false, skipped: true }]), status: "planned" as const };
  assert.equal(setLines(planned).length, 1);
  assert.match(fitlogOmissions(planned).join(), /set 2 \(skipped\)/);
  assert.equal(fitlogKeepsPrivate(session([{ notes: "knee" }])), true);
  assert.equal(fitlogKeepsPrivate(session([{}])), false);
});

test("v173: a deleted workout stays deleted after two merges with an old backup", () => {
  const ids = (prefix: string) => Array.from({ length: 400 }, (_, index) => `${prefix}${index}`);
  const phone = { ...defaultState(), deletedWorkoutIds: ids("a") };
  const backup = { ...defaultState(), deletedWorkoutIds: ids("b"), workouts: [{ ...session([{}]), id: "a0" }] };
  const once = mergeTrainingStates(phone, backup);
  assert.equal(once.workouts.length, 0);
  assert.equal(mergeTrainingStates(once, backup).workouts.length, 0);
});

test("v173: merges keep streak goals, finished workouts, waist logs and one name per exercise", () => {
  const base = defaultState();
  const goals = mergeTrainingStates(
    { ...base, settings: { ...base.settings, streakGoals: [{ from: "2026-12-14", days: 3 }] }, settingsUpdatedAt: OLD },
    { ...base, settings: { ...base.settings, defaultUnit: "kg" }, settingsUpdatedAt: NEW },
  );
  assert.equal(goals.settings.defaultUnit, "kg");
  assert.deepEqual(goals.settings.streakGoals, [{ from: "2026-12-14", days: 3 }]);

  const done = { ...session([{}]), updatedAt: OLD };
  const reopened = { ...done, status: "active" as const, completedAt: null, updatedAt: NEW };
  for (const [left, right] of [[done, reopened], [reopened, done]]) {
    const merged = mergeTrainingStates({ ...base, workouts: [left] }, { ...base, workouts: [right] });
    assert.equal(merged.workouts[0].status, "completed");
    assert.equal(merged.workouts[0].completedAt, done.completedAt);
    assert.equal(merged.activeWorkoutId, null);
  }

  const waist = mergeTrainingStates(
    { ...base, waistEntries: [{ id: "kept", date: "2026-12-01", cm: 80, updatedAt: OLD }] },
    { ...base, waistEntries: [{ id: "gone", date: "2026-12-01", cm: 90, updatedAt: NEW, deletedAt: NEW }] },
  );
  assert.deepEqual(waist.waistEntries?.filter((entry) => !entry.deletedAt).map((entry) => entry.id), ["kept"]);

  const names = mergeTrainingStates(
    { ...base, exerciseAliases: { "b press": "A Press" }, exerciseAliasesUpdatedAt: NEW },
    { ...base, exerciseAliases: { "a press": "B Press" }, exerciseAliasesUpdatedAt: OLD },
  );
  assert.equal(exerciseIdentity("A Press", names.exerciseAliases), exerciseIdentity("B Press", names.exerciseAliases));
  assert.deepEqual(mergeTrainingStates(base, { ...base, goals: ["Run"], goalsUpdatedAt: "2099-01-01T00:00:00.000Z" }).goals, ["Run"]);
});

test("v173: a merge that would not fit explains itself in plain words", () => {
  const context = (prefix: string) => ({ ...defaultState(), trainingContext: Array.from({ length: 1500 }, (_, index) => ({ id: prefix + index, start: "2026-12-01", end: "2026-12-01", categories: ["travel"], note: "", updatedAt: OLD })) });
  assert.throws(() => restoredState(context("a"), parseBackup(serializeBackup(context("b"))), "merge", false), (error: Error) => {
    assert.match(error.message, /training context than one log can store \(2,000\)\. Nothing was changed/);
    return true;
  });
});

test("v173: interval text keeps every repeat and every rest", () => {
  const count = (text: string) => { const steps = parsePlanTextToSegments(text) ?? []; return [steps.length, steps.filter((step) => step.kind === "rest").length, steps.reduce((sum, step) => sum + (step.plannedDistanceM ?? 0), 0)]; };
  for (const text of ["6 x 400 m, 90 s rest", "6 x 400 m / 90 s rest", "6 x 400 m with 90 s rest", "6 x 400 m w/ 90 s rest", "6 x (400 m / 90 s rest)"]) assert.deepEqual(count(text), [12, 6, 2400], text);
  assert.deepEqual(count("10 min warm-up then 6 x 400 m with 90 s rest"), [13, 6, 2400]);
  assert.deepEqual(count("3 x (4 x 100 m)"), [12, 0, 1200]);
  assert.equal(new Set(parsePlanTextToSegments("3 x (4 x 100 m)")!.map((step) => step.id)).size, 12);
  assert.equal(parsePlanTextToSegments("2 x (3 x (4 x 100 m))"), null);
});

test("v173: this week is compared with the same days last week", () => {
  const workouts = ["2026-12-07", "2026-12-12", "2026-12-14"].map((date) => session([{}], "Back Squat", date));
  const summary = weeklyProgressSummary({ ...defaultState(), workouts }, "2026-12-15");
  assert.deepEqual([summary.current.sessions, summary.previous.sessions, summary.previous.end], [1, 1, "2026-12-08"]);
});

test("v173: search puts real matches first and Recent shows each exercise once", () => {
  assert.equal(nameStartsWithQuery("Med Ball Throw", "row"), false);
  assert.equal(nameStartsWithQuery("Barbell Row", "row"), true);
  assert.equal(nameStartsWithQuery("Pull-Up", "pullup"), true);
  const catalog: CatalogExercise[] = [{ id: "bench", slug: "bench", name: "Barbell Bench Press", category: "Chest", svg: "", trackingType: "weight_reps", aliases: ["BB Bench"] }];
  const state = { ...defaultState(), workouts: [session([{}], "BB Bench"), session([{}], "Barbell Bench Press", "2026-12-15")] };
  assert.equal(recentCatalogItems(state, catalog).filter((item) => item.name === "Barbell Bench Press").length, 1);
});

test("v173: the rest timer does not start before a drop set", () => {
  const [exercise] = session([{}, { completed: false, dropSet: true }, { completed: false }]).exercises;
  assert.equal(shouldAutoStartRestForSet(exercise, exercise.sets[0].id), false);
  const after = { ...exercise, sets: exercise.sets.map((set, index) => ({ ...set, completed: index < 2 })) };
  assert.equal(shouldAutoStartRestForSet(after, after.sets[1].id), true);
});

test("v173: the finish summary reads as a sentence", () => {
  assert.match(workoutProgressCopy(session([{}, { warmup: true }])), /warm-up done$/);
});
