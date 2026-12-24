import assert from "node:assert/strict";
import test from "node:test";

import { hasTrainingEvidence } from "../app/domain/completion";
import { exerciseComparisons } from "../app/domain/exercise-comparison";
import { allWorkoutPersonalRecordIds, workoutPersonalRecords } from "../app/domain/personal-records";
import { strengthProfile } from "../app/domain/strength-profile";
import { coverageForLastDays } from "../app/domain/training-coverage";
import { buildExerciseTrends } from "../app/domain/training-insights";
import { strengthRecords, workoutLiftingVolume } from "../app/domain/training-metrics";
import { defaultState, makeCardio, makeExercise, makeSet, makeWorkout, type TrainingSet, type TrainingState, type WorkoutSession } from "../app/domain/training-types";
import { buildCoachPrompt, workoutToText } from "../app/interchange/coach-export";
import { exportCompletedHistory } from "../app/interchange/history-export";
import { trainingCsvRows } from "../app/interchange/training-csv";
import { mergeRestoredState } from "../app/persistence/cloud-sync";
import { addSamplePlan, blankStartState, dismissCoachingPrompt, exampleSetupState } from "../app/views/starter-plan";

const done = (actualReps: string, actualWeight: number | null, extra: Partial<TrainingSet> = {}) =>
  makeSet("lb", { actualReps, plannedReps: actualReps, actualWeight, loadType: "weighted", completed: true, ...extra });
const session = (date: string, sets: TrainingSet[], name = "Reverse Lunge", time = "12:00"): WorkoutSession => {
  const exercise = { ...makeExercise("lb", 90, name), sets };
  const stamp = `${date}T${time}:00.000Z`;
  return { ...makeWorkout("lb", 90, name), date, status: "completed", createdAt: stamp, completedAt: stamp, updatedAt: stamp, exercises: [exercise], cardio: [], blockOrder: [{ type: "exercise", id: exercise.id }] };
};
const log = (...workouts: WorkoutSession[]): TrainingState => ({ ...defaultState(), workouts });
const volume = (...sets: TrainingSet[]) => workoutLiftingVolume(session("2026-12-01", sets), "lb");

test("v168: volume counts both sides once, and never doubles a per-hand load twice", () => {
  assert.equal(volume(done("12/side", 50)).volume, 1200);
  assert.equal(volume(done("8 each leg", 50)).volume, 800);
  assert.equal(volume(done("12/side", 50, { weightMode: "per_hand" })).volume, 1200);
  assert.equal(volume(done("12", 50, { weightMode: "per_hand" })).volume, 1200);
  assert.equal(volume(done("12", 50)).volume, 600);
  assert.equal(volume(done("120 total", 10)).volume, 1200);
  assert.equal(volume(done("10", 50, { plannedReps: "12/side" })).volume, 1000, "a plain number against a per-side target is per side");
  for (const reps of ["30 sec", "30 seconds each side", "8-10", "Completed", "AMRAP"]) {
    assert.deepEqual(volume(done(reps, 50)), { volume: 0, countedSets: 0, excludedSets: 1 }, reps);
  }
});

test("v168: typed and imported bodyweight + added sets give the same volume, PRs and trends", () => {
  const typed = { loadType: "bodyweight", weightMode: "added" } as const, imported = { loadType: "weighted", weightMode: "added" } as const;
  assert.equal(volume(done("5", 25, typed)).volume, volume(done("5", 25, imported)).volume);
  assert.equal(volume(done("5", null, typed)).volume, 0);
  const next = session("2026-12-08", [done("5", 45, typed)], "Pull-Up");
  const state = log(session("2026-12-01", [done("5", 25, imported)], "Pull-Up"), next);
  assert.deepEqual([...workoutPersonalRecords(state, next).values()].map((pr) => [pr.kind, pr.summary]), [["Load PR", "Pull-Up: Bodyweight + 45 lb × 5 (Load PR)"]]);
  assert.deepEqual(buildExerciseTrends(state, "2026-12-10").map((series) => series.points.length), [2]);
  assert.equal(exerciseComparisons(state, "lb", "2026-12-10").length, 1);
});

test("v168: per-side and timed sets count toward coverage and training days", () => {
  for (const reps of ["12/side", "30 sec"]) {
    const workout = session("2026-12-01", [done(reps, 50), done(reps, 50)], "Bench Press");
    assert.equal(hasTrainingEvidence(workout), true, reps);
    assert.equal(coverageForLastDays(log(workout), 7, "2026-12-01").find((item) => item.muscle === "Chest")?.effectiveSets, 2, reps);
  }
  assert.equal(hasTrainingEvidence(session("2026-12-01", [done("8-10", 50)])), false);
});

test("v168: a Rep PR needs the same load before and more reps than any set at that load or heavier", () => {
  const prior = session("2026-12-01", [done("1", 200), done("30", 50), done("5", 100), done("8", 110)], "Leg Press");
  const kind = (reps: string, weight: number) => {
    const next = session("2026-12-08", [done(reps, weight)], "Leg Press");
    return [...workoutPersonalRecords(log(prior, next), next).values()][0]?.kind ?? null;
  };
  assert.equal(kind("2", 60), null);
  assert.equal(kind("6", 100), null, "8 reps were already done at a heavier load");
  assert.equal(kind("9", 100), "Rep PR");
  assert.equal(kind("31", 50), "Rep PR");
  assert.equal(kind("1", 205), "Load PR");
});

test("v168: History flags and set PRs come from the same rules, whatever the storage order", () => {
  const first = session("2026-12-01", [done("5", 100), done("5", 120), done("5", 140)], "Leg Press");
  assert.equal(allWorkoutPersonalRecordIds(log(first)).size, 0, "a first session is a baseline");
  const morning = session("2026-12-08", [done("5", 150)], "Leg Press", "08:00");
  const evening = session("2026-12-08", [done("5", 145), done("8/side", 60)], "Leg Press", "18:00");
  const tie = session("2026-12-08", [done("5", 155)], "Leg Press", "18:00");
  for (const order of [[first, morning, evening, tie], [tie, evening, morning, first]]) {
    const state = log(...order), flagged = allWorkoutPersonalRecordIds(state);
    for (const workout of order) assert.equal(flagged.has(workout.id), workoutPersonalRecords(state, workout).size > 0);
    assert.equal(flagged.has(morning.id), true);
  }
});

test("v168: plain Squat gets the same estimated 1RM everywhere", () => {
  const state = log(session("2026-12-01", [done("5", 200)], "Squat"));
  const profile = strengthProfile(state, "lb", 42, "2026-12-02").get("Squat")!;
  assert.equal(strengthRecords(state, "lb", undefined, "2026-12-02").get("Squat")?.e1rm, profile.value);
  assert.equal(buildExerciseTrends(state, "2026-12-02")[0].metric, "e1rm");
});

test("v168: the Coach brief keeps added load, RIR, notes and honest headings", () => {
  const workout = session("2026-12-01", [done("5", 25, { loadType: "bodyweight", weightMode: "added", rpe: "8", rir: "2" })], "Pull-Up");
  workout.cardio = [{ ...makeCardio("run", "Easy run"), skipped: true, notes: "Knee was sore" }];
  workout.blockOrder.push({ type: "activity", id: workout.cardio[0].id });
  const text = workoutToText(workout);
  assert.match(text, /Bodyweight \+ 25 lb × 5 @ RPE 8 · RIR 2/);
  assert.match(text, /SKIPPED\n- Your notes: Knee was sore/);
  assert.doesNotMatch(workoutToText(workout, true, { includeNotes: false }), /Knee/);
  const skipped = { ...makeWorkout("lb", 90, "Missed"), date: "2026-12-01", status: "skipped" as const };
  const prompt = buildCoachPrompt(log(workout, skipped), { mode: "continue", days: 0, energy: "", sleep: "", soreness: "", timeAvailable: "", equipment: "", restrictions: "", schedule: "", request: "" }, "2026-12-02");
  assert.match(prompt, /SKIPPED OR CHANGED PLANS\n- Not included/);
  assert.doesNotMatch(prompt, /No recorded strength PRs yet/);
});

test("v168: CSV lists skipped sets, finished intervals and set tags; history text keeps unlike sets apart", () => {
  const skipped = { ...session("2026-12-02", [makeSet("lb", { plannedReps: "5", plannedWeight: 100 })]), status: "skipped" as const, skipReason: "Travel" };
  const workout = session("2026-12-01", [done("5", 100, { rpe: "7" }), done("5", 100, { rpe: "10", failure: true })]);
  const segment = (id: string) => ({ id, kind: "run" as const, plannedDurationSec: 60, actualDurationSec: 60, plannedDistanceM: null, actualDistanceM: null, status: "completed" as const });
  workout.cardio = [{ ...makeCardio("run", "Intervals"), completed: false, segments: [segment("a"), segment("b")] }];
  const [head, ...rows] = trainingCsvRows(log(workout, skipped));
  const cell = (row: string[], key: string) => row[head.indexOf(key)];
  assert.equal(head.at(-1), "set_tags");
  assert.deepEqual(rows.filter((row) => cell(row, "type") === "strength").map((row) => [cell(row, "record_status"), cell(row, "set_tags"), cell(row, "skip_reason")]), [["completed", "", ""], ["completed", "failure", ""], ["skipped", "", "Travel"]]);
  assert.equal(cell(rows.find((row) => cell(row, "type") === "run")!, "record_status"), "completed");
  assert.match(exportCompletedHistory(log(workout)), /× 5 \(RPE 7\); 100 lb × 5 \(RPE 10, to failure\)/);
});

test("v168: merging a backup onto a fresh phone restores its goals, profile and settings", () => {
  const stamp = "2026-11-01T10:00:00.000Z";
  const backup: TrainingState = { ...defaultState(), goals: ["Squat 405"], goalsUpdatedAt: stamp, coachProfile: "My profile", coachProfileUpdatedAt: stamp, settings: { ...defaultState().settings, colorTheme: "peach" }, settingsUpdatedAt: stamp };
  for (const fresh of [blankStartState(defaultState()), addSamplePlan(dismissCoachingPrompt(exampleSetupState(defaultState())))]) {
    const merged = mergeRestoredState(fresh, backup);
    assert.deepEqual([merged.goals, merged.coachProfile, merged.settings.colorTheme], [["Squat 405"], "My profile", "peach"]);
  }
  const edited = { ...blankStartState(defaultState()), goals: ["Newer goal"], goalsUpdatedAt: "2026-12-01T10:00:00.000Z" };
  assert.deepEqual(mergeRestoredState(edited, backup).goals, ["Newer goal"], "a real edit still wins");
});
