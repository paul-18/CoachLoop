import "fake-indexeddb/auto";
import assert from "node:assert/strict";
import test from "node:test";
import { performedReps, repEvidence } from "../app/domain/completion";
import { catalogItemKey, recentCatalogItems, type CatalogExercise } from "../app/domain/exercise-catalog";
import { separateNames } from "../app/domain/exercise-aliases";
import { hyroxCurrentIndex, makeHyroxWorkout, updateHyrox } from "../app/domain/hyrox";
import { allWorkoutPersonalRecords, workoutPersonalRecords } from "../app/domain/personal-records";
import { targetForCoverage, unmappedExerciseNamesLastDays } from "../app/domain/training-coverage";
import { workoutLiftingVolume } from "../app/domain/training-metrics";
import { trainingWeekStreak, withStreakGoal } from "../app/domain/training-streak";
import { defaultState, makeCardio, makeExercise, makeSet, makeWorkout, type TrainingSet, type TrainingState, type WorkoutSession } from "../app/domain/training-types";
import { fitlogOmissions, parseFitlog, workoutToFitlogV3 } from "../app/interchange/fitlog";
import { restoreDetails } from "../app/persistence/backup-review";
import { mergeRestoredState } from "../app/persistence/cloud-sync";
import { listSnapshots, loadSnapshot, resetTrainingData } from "../app/persistence/training-storage";

const done = (sets: Partial<TrainingSet>[], name = "Barbell Bench Press", date = "2026-12-01"): WorkoutSession => {
  const exercise = { ...makeExercise("lb", 90, name), sets: sets.map((set) => makeSet("lb", { plannedReps: "8", actualReps: "8", actualWeight: 50, loadType: "weighted", weightMode: "total", completed: true, ...set })) };
  return { ...makeWorkout("lb", 90, "Audit"), status: "completed", completedAt: `${date}T12:00:00.000Z`, date, exercises: [exercise], cardio: [], blockOrder: [{ type: "exercise", id: exercise.id }] };
};
const item = (slug: string, name: string, extra: Partial<CatalogExercise> = {}): CatalogExercise => ({ id: slug, slug, name, category: "Core", svg: "", trackingType: "weight_reps", aliases: [], ...extra });

test("v181: Recent shows one row per exercise, however it was spelled or logged", () => {
  const catalog = [item("farmers-carry", "Farmer's Carry"), item("back-extension", "Back Extension"), item("running", "Running")];
  const carry = { ...done([{}], "Farmer's Carry"), cardio: [{ ...makeCardio("force"), name: "Farmer Carry", completed: true }] };
  const other = done([{}], "45 Degree Back Extension"), plain = done([{}], "Back Extension"), own = done([{}], "My Own Lift");
  const recent = recentCatalogItems({ ...defaultState(), workouts: [carry, other, plain, own] }, catalog);
  const keys = recent.map(catalogItemKey);
  assert.equal(new Set(keys).size, keys.length, "every row has its own key");
  assert.equal(recent.filter((row) => row.slug === "farmers-carry").length, 1);
  assert.deepEqual(recent.map((row) => row.name).sort(), ["45 Degree Back Extension", "Back Extension", "Farmer's Carry", "My Own Lift"]);
});

test("v181: seconds logged against a timed target stay seconds, and keep their side", () => {
  const timed = { plannedReps: "30 sec each side", actualReps: "25" };
  assert.equal(repEvidence(timed), null);
  assert.equal(performedReps(timed), "25 sec/side");
  assert.equal(performedReps({ plannedReps: "2 min", actualReps: "1" }), "1 min");
  assert.equal(performedReps({ plannedReps: "45 sec", actualReps: "40 sec" }), "40 sec");
  assert.equal(performedReps({ plannedReps: "12/side", actualReps: "10" }), "10/side");
  assert.equal(performedReps({ plannedReps: "10", actualReps: "10" }), "10");
  const workout = done([timed]);
  assert.equal(workoutLiftingVolume(workout, "lb").volume, 0, "seconds are not reps");
  assert.equal(parseFitlog(workoutToFitlogV3(workout), "lb", {}).exercises[0]!.sets[0]!.plannedReps, "25 sec/side");
});

test("v181: a copied workout names every effort and tiny load it could not carry", () => {
  const workout = done([{ rpe: "8", rir: "2" }, { rpe: "hard" }, { rpe: "hard", rir: "1" }, { actualWeight: 0.0004 }, { rpe: "8" }, { actualWeight: 0 }]);
  assert.deepEqual(fitlogOmissions(workout), ["Barbell Bench Press, set 1 (RIR 2)", "Barbell Bench Press, set 2 (RPE hard)", "Barbell Bench Press, set 3 (RPE hard)", "Barbell Bench Press, set 4 (load out of range)"]);
  assert.equal(workoutToFitlogV3(workout).match(/^SET\|/gm)?.length, 5);
  assert.match(workoutToFitlogV3(workout), /SET\|8\|50 lb total\|RIR 1/);
});

test("v181: the muscle map knows cleans, rear-delt machines and hip abduction, and stays quiet about forearms", () => {
  const primary = (name: string) => targetForCoverage(name)?.primary ?? null;
  assert.deepEqual(primary("Reverse Pec Deck"), ["Rear delts"]);
  assert.deepEqual(primary("Pec Deck / Chest Fly Machine"), ["Chest"]);
  for (const name of ["Power Clean", "Clean and Jerk", "Dumbbell Snatch"]) assert.deepEqual(primary(name), ["Hamstrings", "Glutes"], name);
  for (const name of ["Hip Abductor Machine", "Side-Lying Hip Abduction"]) assert.deepEqual(primary(name), ["Glutes"], name);
  assert.deepEqual(primary("Reverse Curl"), ["Biceps"]);
  for (const name of ["Seated Dumbbell Wrist Curl", "Dead Hang", "Hip Adductor Machine"]) assert.equal(primary(name), null, name);
  const state = { ...defaultState(), workouts: [done([{}], "Wrist Curl"), done([{ actualReps: "30 sec" }], "Dead Hang"), done([{}], "Zottman Thing")] };
  assert.deepEqual(unmappedExerciseNamesLastDays(state, 7, "2026-12-01"), ["Zottman Thing"]);
});

test("v181: records of a long log are found in one pass and match the slow way", () => {
  let seed = 7;
  const random = (max: number) => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed % max; };
  const day = (index: number) => new Date(Date.UTC(2020, 0, 1 + index)).toISOString().slice(0, 10);
  const make = (count: number) => Array.from({ length: count }, (_, index) => done(Array.from({ length: 4 }, () => ({ actualWeight: 45 + random(60) * 5, actualReps: String(1 + random(12)) })), ["Barbell Bench Press", "Barbell Back Squat"][index % 2], day(index)));
  const small = { ...defaultState(), workouts: make(60) };
  const all = allWorkoutPersonalRecords(small);
  for (const workout of small.workouts) assert.deepEqual((all.get(workout.id) ?? []).map((record) => record.summary), [...workoutPersonalRecords(small, workout).values()].map((record) => record.summary));
  const time = (state: TrainingState) => { const start = performance.now(); allWorkoutPersonalRecords(state); return performance.now() - start; };
  const large = { ...defaultState(), workouts: make(4000) };
  time(large);
  assert.ok(Math.min(time(large), time(large), time(large)) < 400, "4,000 workouts stay quick");
});

test("v181: erasing a nearly empty log keeps the copy with the real history", async () => {
  const history: TrainingState = { ...defaultState(), workouts: [done([{}]), done([{}])] };
  const scrap: TrainingState = { ...defaultState(), bodyweightEntries: [{ id: "one", date: "2026-12-02", weight: 180, unit: "lb", updatedAt: "2026-12-02T01:00:00.000Z" }] };
  await resetTrainingData(defaultState(), undefined, history);
  await resetTrainingData(defaultState(), undefined, scrap);
  const states = await Promise.all((await listSnapshots()).map(async (copy) => (await loadSnapshot(copy.id))!.state));
  assert.deepEqual(states.map((state) => [state.workouts.length, state.bodyweightEntries.length]).sort(), [[0, 1], [2, 0]]);
  await resetTrainingData(defaultState(), undefined, { ...history, workouts: [...history.workouts, done([{}])] });
  const after = await Promise.all((await listSnapshots()).map(async (copy) => (await loadSnapshot(copy.id))!.state.workouts.length));
  assert.deepEqual(after, [3], "a fuller log needs only its own copy");
});

test("v181: going back to an earlier streak goal survives an older backup", () => {
  const now = "2026-12-24";
  const five = { ...defaultState(), settings: withStreakGoal(defaultState().settings, 3, now), settingsUpdatedAt: "2026-12-24T08:00:00.000Z" };
  const back = { ...five, settings: withStreakGoal(five.settings, 5, now), settingsUpdatedAt: "2026-12-24T09:00:00.000Z" };
  assert.equal(trainingWeekStreak(mergeRestoredState(back, five), now).targetDays, 5);
  assert.equal(trainingWeekStreak(mergeRestoredState(five, back), now).targetDays, 5);
  const many = (month: number) => Array.from({ length: 600 }, (_, index) => ({ from: new Date(Date.UTC(2000, month, 1 + index * 14)).toISOString().slice(0, 10), days: 4 }));
  const merged = mergeRestoredState({ ...five, settings: { ...five.settings, streakGoals: many(0) } }, { ...back, settings: { ...back.settings, streakGoals: many(3) } });
  assert.equal(merged.settings.streakGoals?.length, 1000);
});

test("v181: already right, and now proven: unlinked names stay unlinked, and the last HYROX station can be undone", () => {
  const linked: TrainingState = { ...defaultState(), exerciseAliases: { "flat bench": "Bench Press" }, exerciseAliasesUpdatedAt: "2026-12-20T00:00:00.000Z" };
  const unlinked: TrainingState = { ...linked, exerciseAliases: separateNames(linked.exerciseAliases, ["Flat Bench", "Bench Press"]), exerciseAliasesUpdatedAt: "2026-12-24T00:00:00.000Z" };
  for (const merged of [mergeRestoredState(unlinked, linked), mergeRestoredState(linked, unlinked)]) assert.notEqual(merged.exerciseAliases["flat bench"], "Bench Press");
  let race = { ...makeHyroxWorkout("men_open"), status: "active" as const };
  let now = 1_000_000;
  race = { ...updateHyrox(race, "start", now), status: "active" };
  while (hyroxCurrentIndex(race.hyrox!) >= 0) race = { ...updateHyrox(race, "complete", now += 60_000), status: "active" };
  const last = race.hyrox!.segments.length - 1;
  assert.equal(hyroxCurrentIndex(updateHyrox(race, "undo", now + 1000).hyrox!), last);
});

test("v181: the restore preview lists only workouts that change", () => {
  const same = done([{}]), old = done([{}], "Row"), changed = { ...old, name: "Renamed" };
  const details = restoreDetails({ ...defaultState(), workouts: [same, old] }, { ...defaultState(), workouts: [same, changed] });
  assert.deepEqual(details.map((entry) => entry.name), ["Renamed"]);
});
