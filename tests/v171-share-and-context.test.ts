import assert from "node:assert/strict";
import test from "node:test";

import { shareCardData } from "../app/domain/share-card";
import { contextInWindow } from "../app/domain/training-context";
import { trainingWeekStreak } from "../app/domain/training-streak";
import { workoutLiftingVolume } from "../app/domain/training-metrics";
import { defaultState, makeCardio, makeExercise, makeSet, makeWorkout, type CoachOptions, type TrainingContextEntry, type TrainingSet, type TrainingState, type WorkoutSession } from "../app/domain/training-types";
import { buildCoachPrompt } from "../app/interchange/coach-export";
import { parseBackupReview, restoredState } from "../app/persistence/backup-tools";
import { mergeTrainingStates } from "../app/persistence/cloud-sync";
import { prepareLoadedState } from "../app/persistence/migrations";

const done = (reps: string, weight: number | null, more: Partial<TrainingSet> = {}) => makeSet("lb", { completed: true, loadType: "weighted", weightMode: "total", actualReps: reps, actualWeight: weight, ...more });
const session = (id: string, date: string, lifts: Array<[string, TrainingSet[]]>, more: Partial<WorkoutSession> = {}): WorkoutSession => ({
  ...makeWorkout("lb", 90), id, name: "Upper", status: "completed", date, completedAt: `${date}T12:00:00.000Z`,
  exercises: lifts.map(([name, sets]) => ({ ...makeExercise("lb", 90), name, sets })), ...more,
});
const entry = (id: string, start: string, end: string, more: Partial<TrainingContextEntry> = {}): TrainingContextEntry => ({ id, start, end, categories: ["field_exercise"], note: "", updatedAt: `${end}T12:00:00.000Z`, ...more });
const options = (more: Partial<CoachOptions> = {}) => ({ mode: "update", days: 7, energy: "", sleep: "", soreness: "", timeAvailable: "", equipment: "", restrictions: "", schedule: "", request: "", ...more }) as CoachOptions;

test("v171: the share card uses only recorded working sets and agrees with History", () => {
  const prior = session("w1", "2026-12-01", [["Pull-Up", [done("5", 25, { loadType: "bodyweight", weightMode: "added" })]]]);
  const workout = session("w2", "2026-12-08", [
    ["Barbell Bench Press", [done("10", 45, { warmup: true }), done("5", 185), makeSet("lb", { plannedReps: "5", plannedWeight: 400 }), makeSet("lb", { skipped: true })]],
    ["Pull-Up", [done("6", 45, { loadType: "bodyweight", weightMode: "added" })]],
    ["Bulgarian Split Squat", [done("8/side", 50)]],
  ], { sessionRpe: "8" });
  const state = { ...defaultState(), workouts: [prior, workout] };
  const card = shareCardData(state, workout)!;
  assert.equal(card.volume, workoutLiftingVolume(workout, "lb").volume);
  assert.equal(card.volume, 185 * 5 + 45 * 6 + 50 * 16);
  assert.deepEqual([card.sets, card.exercises, card.rpe], [3, 3, "8"]);
  assert.deepEqual(card.topLift, { name: "Pull-Up", result: "+45 lb × 6", isPr: true });
  assert.ok(card.primary.includes("Chest"));
  assert.ok(card.secondary.every((muscle) => !card.primary.includes(muscle)));
});

test("v171: no strength work means no card, and a bodyweight session claims no volume", () => {
  const state = defaultState();
  const cardio = session("c", "2026-12-08", []);
  cardio.cardio = [{ ...makeCardio("run"), completed: true, actualDurationMin: 30 }];
  assert.equal(shareCardData(state, cardio), null);
  assert.equal(shareCardData(state, { ...session("p", "2026-12-08", [["Squat", [done("5", 200)]]]), status: "active" }), null);
  const push = shareCardData(state, session("b", "2026-12-08", [["Push-Up", [done("20", null, { loadType: "bodyweight" })]]]))!;
  assert.deepEqual([push.volume, push.topLift], [0, null]);
});

test("v171: context reaches the brief for its window only, and earns no training credit", () => {
  const workout = session("w", "2026-12-18", [["Barbell Bench Press", [done("5", 185)]]]);
  const base: TrainingState = { ...defaultState(), workouts: [workout] };
  const state: TrainingState = { ...base, trainingContext: [
    entry("in", "2026-12-18", "2026-12-20", { categories: ["field_exercise", "limited_sleep"], hours: 48, note: "Lots of walking\nwith kit" }),
    entry("old", "2026-11-01", "2026-11-02", { note: "OLD NOTE" }),
    entry("gone", "2026-12-19", "2026-12-19", { note: "GONE NOTE", deletedAt: "2026-12-20T00:00:00.000Z" }),
  ] };
  const brief = buildCoachPrompt(state, options(), "2026-12-21");
  assert.match(brief, /ADDITIONAL PHYSICAL WORKLOAD — NOT WORKOUTS\n- 2026-12-18 to 2026-12-20 \(48 h\): Field exercise, Limited sleep\n {2}Note: Lots of walking with kit/);
  assert.doesNotMatch(brief, /OLD NOTE|GONE NOTE/);
  assert.doesNotMatch(buildCoachPrompt(base, options(), "2026-12-21"), /ADDITIONAL PHYSICAL WORKLOAD/);
  assert.doesNotMatch(buildCoachPrompt(state, options({ planKind: "templates", planCount: 2 }), "2026-12-21"), /ADDITIONAL PHYSICAL WORKLOAD/);
  assert.equal(trainingWeekStreak(state, "2026-12-20").daysThisWeek, 1);
  assert.deepEqual(trainingWeekStreak(state, "2026-12-20"), trainingWeekStreak(base, "2026-12-20"));
  assert.deepEqual(contextInWindow([entry("later", "2026-12-25", "2026-12-26")], "2026-12-15", "2026-12-21"), []);
});

test("v171: context survives save, export and merge, and a removed entry stays removed", () => {
  const phone: TrainingState = { ...defaultState(), trainingContext: [entry("a", "2026-12-18", "2026-12-20", { deletedAt: "2026-12-21T00:00:00.000Z", updatedAt: "2026-12-21T00:00:00.000Z" }), entry("b", "2026-12-10", "2026-12-10")] };
  const backup: TrainingState = { ...defaultState(), trainingContext: [entry("a", "2026-12-18", "2026-12-20"), entry("c", "2026-12-01", "2026-12-02", { hours: 5.5 })] };
  const loaded = prepareLoadedState(JSON.parse(JSON.stringify(phone)));
  assert.deepEqual(loaded.trainingContext, phone.trainingContext);
  assert.deepEqual(parseBackupReview(JSON.stringify(backup)).state.trainingContext, backup.trainingContext);
  for (const merged of [mergeTrainingStates(phone, backup), mergeTrainingStates(backup, phone), restoredState(phone, backup)]) {
    assert.deepEqual(merged.trainingContext!.map((item) => item.id).sort(), ["a", "b", "c"]);
    assert.ok(merged.trainingContext!.find((item) => item.id === "a")!.deletedAt);
  }
  assert.equal(restoredState(phone, backup, "merge", true).trainingContext!.filter((item) => !item.deletedAt).length, 3, "recovery brings the removed entry back as a new one");
  assert.equal(mergeTrainingStates(defaultState(), defaultState()).trainingContext, undefined);
});
