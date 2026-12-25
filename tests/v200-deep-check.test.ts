import assert from "node:assert/strict";
import test from "node:test";

import { completeActivityEffort } from "../app/domain/activity-logging";
import { parseWod } from "../app/domain/crossfit";
import { readDecimalEntry } from "../app/domain/decimal-entry";
import { nameMatchesQuery, nameNearlyMatchesQuery, nameStartsWithQuery } from "../app/domain/exercise-identity";
import { substituteExercise, undoSubstitution } from "../app/domain/training-workflow";
import { defaultState, makeCardio, makeExercise, makeSet, makeWorkout, type TrainingState, type WorkoutSession } from "../app/domain/training-types";
import { quickActivityId } from "../app/domain/workout-transitions";
import { fitlogOmissions, parseFitlog, parseFitlogWithRecovery, suggestFitlogFix, workoutToFitlogV3 } from "../app/interchange/fitlog";
import { parseBackup, restoredState, serializeBackup } from "../app/persistence/backup-tools";
import { mergeTrainingStates } from "../app/persistence/cloud-sync";
import { withWaistEntry } from "../app/shell/use-progress-actions";

const at = (day: number) => new Date(Date.UTC(2026, 8, day, 10)).toISOString();
const withWorkout = (workout: WorkoutSession): TrainingState => ({ ...defaultState(), workouts: [workout] });
const bothWays = (a: WorkoutSession, b: WorkoutSession) => [mergeTrainingStates(withWorkout(a), withWorkout(b)), mergeTrainingStates(withWorkout(b), withWorkout(a))].map((state) => state.workouts[0]!);

function lifting(): WorkoutSession {
  const exercise = { ...makeExercise("lb", 90), id: "squat", name: "Squat", updatedAt: at(1), sets: ["s1", "s2", "s3"].map((id) => ({ ...makeSet("lb", { plannedReps: "5", plannedWeight: 100 }), id, updatedAt: at(1) })) };
  return { ...makeWorkout("lb", 90), id: "w", name: "Legs", date: "2026-09-01", status: "planned", updatedAt: at(1), exercises: [exercise], cardio: [], blockOrder: [{ type: "exercise", id: "squat" }] };
}

test("v200: a set inserted first stays first after combining with an older backup", () => {
  const old = lifting(), now = structuredClone(old);
  now.exercises[0]!.sets.unshift({ ...makeSet("lb", { plannedReps: "8", plannedWeight: 45, warmup: true }), id: "warm", updatedAt: at(3) });
  now.exercises[0]!.updatedAt = now.updatedAt = at(3);
  for (const merged of bothWays(old, now)) assert.deepEqual(merged.exercises[0]!.sets.map((set) => set.id), ["warm", "s1", "s2", "s3"]);
});

test("v200: a set only the older copy has keeps its place, and a deleted one stays gone", () => {
  const old = lifting(), now = structuredClone(old);
  old.exercises[0]!.sets.splice(1, 0, { ...makeSet("lb"), id: "extra", updatedAt: at(2) });
  now.exercises[0]!.sets.splice(2, 1);
  now.exercises[0]!.deletedSetIds = ["s3"];
  now.exercises[0]!.updatedAt = now.updatedAt = at(3);
  for (const merged of bothWays(old, now)) assert.deepEqual(merged.exercises[0]!.sets.map((set) => set.id), ["s1", "extra", "s2"]);
});

test("v200: a finished workout stays finished when an older copy was moved or skipped later", () => {
  const finished: WorkoutSession = { ...lifting(), status: "completed", startedAt: at(3), completedAt: at(3), updatedAt: at(3), notes: "Felt good", sessionRpe: "8" };
  finished.exercises[0]!.sets = finished.exercises[0]!.sets.map((set) => ({ ...set, completed: true, actualReps: "5", actualWeight: 100, updatedAt: at(3) }));
  const moved: WorkoutSession = { ...lifting(), date: "2026-09-08", updatedAt: at(5) };
  const skipped: WorkoutSession = { ...lifting(), status: "skipped", skippedAt: at(5), skipReason: "Busy", updatedAt: at(5) };
  // Discarding on the other copy empties its sets later than they were finished here.
  const returned: WorkoutSession = { ...moved, date: "2026-09-01", exercises: moved.exercises.map((exercise) => ({ ...exercise, updatedAt: at(5), sets: exercise.sets.map((set) => ({ ...set, updatedAt: at(5) })) })) };
  for (const other of [moved, skipped, returned]) for (const merged of bothWays(finished, other)) {
    assert.equal(merged.status, "completed");
    assert.equal(merged.completedAt, at(3));
    assert.equal(merged.date, "2026-09-01");
    assert.equal(merged.skipReason, "");
    assert.deepEqual([merged.notes, merged.sessionRpe, merged.startedAt], ["Felt good", "8", at(3)]);
    assert.equal(merged.exercises[0]!.sets.filter((set) => set.completed).length, 3);
  }
});

test("v200: a note on a sled activity never undoes a set finished on the other copy", () => {
  const base = parseFitlog("[FITLOG:3]\nWORKOUT|Sleds|2026-09-01\nCARDIO|Sled\nTYPE|force\nEFFORT|20 m|90 lb|10 sec\nEFFORT|20 m|90 lb|10 sec\n[/FITLOG]");
  base.updatedAt = base.cardio[0]!.updatedAt = at(1);
  const done = structuredClone(base), noted = structuredClone(base);
  done.cardio[0]!.efforts![0] = { ...completeActivityEffort(done.cardio[0]!.efforts![0]!), updatedAt: at(3) };
  done.updatedAt = done.cardio[0]!.updatedAt = at(3);
  noted.cardio[0]!.notes = "Grass was wet";
  noted.updatedAt = noted.cardio[0]!.updatedAt = at(5);
  for (const merged of bothWays(done, noted)) {
    assert.equal(merged.cardio[0]!.efforts![0]!.completed, true);
    assert.equal(merged.cardio[0]!.efforts![0]!.actualLoad, 90);
    assert.equal(merged.cardio[0]!.notes, "Grass was wet");
  }
});

test("v200: goals and settings come back from a backup without dates, but never replace yours", () => {
  const backup = parseBackup(serializeBackup({ ...defaultState(), goals: ["Squat 300"], coachProfile: "Bad knee", settings: { ...defaultState().settings, defaultUnit: "kg" }, goalsUpdatedAt: new Date(0).toISOString(), coachProfileUpdatedAt: new Date(0).toISOString(), settingsUpdatedAt: new Date(0).toISOString() }));
  const fresh = restoredState(defaultState(), backup, "merge");
  assert.deepEqual(fresh.goals, ["Squat 300"]);
  assert.equal(fresh.coachProfile, "Bad knee");
  assert.equal(fresh.settings.defaultUnit, "kg");
  const mine = restoredState({ ...defaultState(), goals: ["Row 5 km"], goalsUpdatedAt: at(2), coachProfile: "Fine", coachProfileUpdatedAt: at(2), settingsUpdatedAt: at(2) }, backup, "merge");
  assert.deepEqual(mine.goals, ["Row 5 km"]);
  assert.equal(mine.coachProfile, "Fine");
  assert.equal(mine.settings.defaultUnit, "lb");
});

test("v200: a copied sled set never states a planned number as a result", () => {
  const workout = parseFitlog("[FITLOG:3]\nWORKOUT|Sleds|2026-09-01\nCARDIO|Sled\nTYPE|force\nEFFORT|20 m|90 lb|10 sec\n[/FITLOG]");
  const activity = workout.cardio[0]!;
  activity.efforts![0] = { ...activity.efforts![0]!, completed: true, actualDistanceM: 20, actualLoad: 90, actualDurationSec: null };
  activity.completed = true;
  const finished: WorkoutSession = { ...workout, status: "completed", completedAt: at(1) };
  assert.match(workoutToFitlogV3(finished), /EFFORT\|20 m\|90 lb\|\n/);
  assert.match(fitlogOmissions(finished).join(), /time not recorded/);
  assert.match(workoutToFitlogV3(workout), /EFFORT\|20 m\|90 lb\|10 sec/);
});

test("v200: moves on a circuit or yoga are copied too", () => {
  for (const type of ["circuit", "yoga"]) {
    const workout = parseFitlog(`[FITLOG:3]\nWORKOUT|Mix|2026-09-01\nCARDIO|Mix\nTYPE|${type}\nMODE|summary\nMOVE|Burpee|3 x 10\n[/FITLOG]`);
    const copy = workoutToFitlogV3(workout);
    assert.match(copy, /MOVE\|Burpee\|3 x 10/);
    assert.equal(parseFitlog(copy).cardio[0]!.mobilityMoves.length, 1);
  }
});

test("v200: a decorated FITLOG block still reads, and a normal one is untouched", () => {
  const messy = "\uFEFF**[FITLOG:3]**\n**WORKOUT | Push | 2026-12-26**\n- **EXERCISE** | Bench Press\n* SET | 5 | 100 lb total |\nNOTES|2 - 3 * easy*\n[/FITLOG]";
  const read = parseFitlog(messy);
  assert.equal(read.name, "Push");
  assert.equal(read.date, "2026-12-26");
  assert.equal(read.exercises[0]!.sets[0]!.plannedWeight, 100);
  assert.equal(read.exercises[0]!.coachNotes, "2 - 3 * easy*");
});

test("v200: times and distances with their unit are kept, and a missing date is explained", () => {
  const run = (distance: string, time: string) => parseFitlogWithRecovery(`[FITLOG:3]\nWORKOUT|Run|2026-12-26\nCARDIO|Easy\nTYPE|run\nMODE|summary\nDURATION|${time}\nDISTANCE|${distance}\n[/FITLOG]`).cardio[0]!;
  assert.deepEqual([run("5 km", "30 min").plannedDistanceKm, run("5 km", "30 min").plannedDurationMin], [5, 30]);
  assert.equal(run("800 m", "4").plannedDistanceKm, 0.8);
  assert.equal(run("5", "30").plannedDistanceKm, 5);
  assert.equal(run("3 miles", "30").plannedDistanceKm, null);
  assert.throws(() => parseFitlog("[FITLOG:3]\nWORKOUT|Push\nEXERCISE|Bench\nSET|5|100 lb total|\n[/FITLOG]"), (error: Error) => /name and a date/.test(suggestFitlogFix(error.message) ?? ""));
});

test("v200: 21-15-9 on its own part is the rep scheme, not a lost line", () => {
  const wod = parseWod("For time, 21-15-9, Thrusters 95 lb, Pull-ups");
  assert.equal(wod?.scheme, "21-15-9");
  assert.deepEqual(wod?.moves, ["Thrusters 95 lb", "Pull-ups"]);
});

test("v200: a time box reads 27:30 as a watch shows it", () => {
  const value = (text: string, unit?: "min" | "lb") => { const read = readDecimalEntry(text, unit); return read.ok ? read.value : read.message; };
  assert.equal(value("27:30", "min"), 27.5);
  assert.equal(value("1:04:10", "min"), 64.1667);
  assert.equal(value("27:", "min"), 27);
  assert.equal(value("27.5", "min"), 27.5);
  assert.match(String(value("27:75", "min")), /Nothing was changed/);
  assert.match(String(value("27:30", "lb")), /Nothing was changed/);
});

test("v200: search knows gym shorthand and forgives one slip", () => {
  assert.ok(nameMatchesQuery("Dumbbell Bench Press", "db press"));
  assert.ok(nameMatchesQuery("Barbell Row", "bb row"));
  assert.ok(nameMatchesQuery("Romanian Deadlift", "rdl"));
  assert.ok(!nameMatchesQuery("Barbell Bench Press", "db press"));
  assert.ok(nameNearlyMatchesQuery("Deadlift", "deadlfit"));
  assert.ok(nameNearlyMatchesQuery("Barbell Bench Press", "benhc"));
  assert.ok(!nameNearlyMatchesQuery("Leg Press", "squat"));
  assert.ok(!nameNearlyMatchesQuery("Barbell Row", "bow"));
  assert.ok(nameStartsWithQuery("DB Press", "db press"));
});

test("v200: undoing a swap brings the sets back and keeps what else was done", () => {
  const before = lifting();
  before.exercises[0]!.sets[0]!.completed = true;
  const swapped = substituteExercise(before, "squat", "Leg Press", "lb", { reason: "gym_busy" });
  const latest = { ...swapped, notes: "Added since" };
  const undone = undoSubstitution(latest, before, swapped)!;
  assert.deepEqual(undone.exercises.map((item) => item.name), ["Squat"]);
  assert.deepEqual(undone.exercises[0]!.sets.map((set) => [set.completed, Boolean(set.skipped)]), [[true, false], [false, false], [false, false]]);
  assert.equal(undone.notes, "Added since");
  assert.deepEqual(undone.blockOrder.map((block) => block.id), ["squat"]);
  const logged = structuredClone(swapped);
  logged.exercises.find((item) => item.name === "Leg Press")!.sets[0]!.completed = true;
  assert.equal(undoSubstitution(logged, before, swapped), null);
  const second = swapped.exercises.find((item) => item.name === "Leg Press")!.id;
  assert.equal(undoSubstitution(substituteExercise(swapped, second, "Goblet Squat", "lb"), before, swapped), null);
});

test("v200: choosing an exercise for an empty card names it and leaves no skipped sets behind", () => {
  const blank = lifting();
  blank.exercises[0]!.name = "New exercise";
  const named = substituteExercise(blank, "squat", "Dumbbell Bench Press", "lb", { reason: "gym_busy" });
  assert.deepEqual(named.exercises.map((item) => item.name), ["Dumbbell Bench Press"]);
  assert.ok(named.exercises[0]!.sets.every((set) => !set.skipped && set.weightMode === "per_hand"));
  assert.equal(named.exercises[0]!.substitutedFor, undefined);
  assert.equal(named.exercises[0]!.substitutionReason, undefined);
});

test("v200: a waist entry that was deleted stays deleted after the next one is saved", () => {
  const entries = withWaistEntry([{ id: "old", date: "2026-09-01", cm: 80, updatedAt: at(1), deletedAt: at(2) }], { id: "new", date: "2026-09-01", cm: 81, updatedAt: at(3) });
  assert.deepEqual(entries.map((entry) => [entry.id, Boolean(entry.deletedAt)]), [["old", true], ["new", false]]);
});

test("v200: a run started with one tap is still a quick run when reopened", () => {
  const run = { ...makeCardio("run"), id: "r" };
  const quick: WorkoutSession = { ...makeWorkout("lb", 90, "Run session"), exercises: [], cardio: [run], blockOrder: [{ type: "activity", id: "r" }] };
  assert.equal(quickActivityId(quick), "r");
  assert.equal(quickActivityId({ ...quick, startedFromPlan: true }), null);
  assert.equal(quickActivityId({ ...quick, name: "Tuesday" }), null);
  assert.equal(quickActivityId({ ...quick, name: "Training session" }), null);
  assert.equal(quickActivityId({ ...quick, name: "Dec 24 session" }), null);
  assert.equal(quickActivityId({ ...quick, exercises: [makeExercise("lb", 90)] }), null);
  assert.equal(quickActivityId({ ...quick, cardio: [{ ...run, intervals: "4 x 3 min" }] }), null);
  assert.equal(quickActivityId(null), null);
});

test("v200: a sled time in a copied FITLOG is a short number", () => {
  const sled = parseFitlog("[FITLOG:3]\nWORKOUT|Sleds|2026-09-01\nCARDIO|Sled\nTYPE|force\nEFFORT|20 m|90 lb|20 sec\n[/FITLOG]");
  sled.status = "completed";
  sled.cardio[0]!.efforts = sled.cardio[0]!.efforts!.map((effort) => completeActivityEffort(effort));
  assert.doesNotMatch(workoutToFitlogV3(sled), /DURATION\|\d+\.\d{3}/);
});
