import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { howTo } from "../app/domain/how-to";
import { recordTitle, topRecords, workoutPersonalRecords } from "../app/domain/personal-records";
import { gotEveryRep } from "../app/domain/ready-for-more";
import { lastWeekRecap, musclesTrained, restedAreas, restedLine } from "../app/domain/today-recap";
import { defaultState, makeCardio, makeExercise, makeSet, makeWorkout, type TrainingSet, type TrainingState, type WorkoutSession } from "../app/domain/training-types";
import { mergeSettings } from "../app/persistence/settings-merge";
import { validateSyncedState } from "../app/persistence/training-validation";

const did = (weight: number, reps = "5", planned = "5", extra: Partial<TrainingSet> = {}) => makeSet("lb", { plannedReps: planned, plannedWeight: weight, actualReps: reps, actualWeight: weight, loadType: "weighted", weightMode: "total", completed: true, ...extra });
const todo = (weight: number | null) => makeSet("lb", { plannedReps: "5", plannedWeight: weight, loadType: "weighted", weightMode: "total" });
const day = (date: string, lifts: Array<[string, TrainingSet[]]>, name = "Gym"): WorkoutSession => ({ ...makeWorkout("lb", 90, name), date, createdAt: `${date}T09:00:00.000Z`, status: "completed", completedAt: `${date}T10:00:00.000Z`, exercises: lifts.map(([lift, sets]) => ({ ...makeExercise("lb", 90, lift), sets })), cardio: [] });
const log = (...workouts: WorkoutSession[]): TrainingState => ({ ...defaultState(), workouts });

// 2026-12-28 is a Monday.
test("v223: last week stays until this week's first workout, and an empty week says nothing", () => {
  const before = day("2026-12-15", [["Bench Press", [did(150)]]]);
  const last = [day("2026-12-22", [["Bench Press", [did(155), did(160)]]]), day("2026-12-24", [["Back Squat", [did(200)]]])];
  const week = lastWeekRecap(log(before, ...last), "2026-12-28")!;
  assert.deepEqual([week.workouts, week.sets, week.bests], [2, 3, 1]);
  assert.deepEqual(week.best, { title: "Heaviest Bench Press", result: "160 lb × 5" });
  assert.equal(lastWeekRecap(log(before, ...last, day("2026-12-28", [["Back Squat", [did(200)]]])), "2026-12-28"), null);
  assert.equal(lastWeekRecap(log(before), "2026-12-28"), null, "nothing last week");
  assert.equal(lastWeekRecap(log({ ...last[0]!, isTemplate: true }), "2026-12-28"), null);
  const ride = { ...day("2026-12-23", []), cardio: [{ ...makeCardio("bike"), completed: true, actualDurationMin: 40 }] };
  assert.deepEqual(lastWeekRecap(log(ride), "2026-12-28"), { workouts: 1, sets: 0, minutes: 40, bests: 0, best: null });
});

test("v223: after training, Today names the muscles and what is rested", () => {
  const today = day("2026-12-28", [["Lat Pulldown", [did(100), did(100)]], ["Barbell Biceps Curl", [did(50)]]]);
  const state = log(day("2026-12-25", [["Bench Press", [did(150)]]]), day("2026-12-23", [["Back Squat", [did(200)]]]), today);
  assert.equal(musclesTrained(state, today)[0], "Lats");
  assert.deepEqual(restedAreas(state, "2026-12-28"), [{ area: "Legs", days: 4 }, { area: "Chest", days: 2 }]);
  assert.equal(restedLine(restedAreas(state, "2026-12-28")), "Legs have had 4 days off, chest 2.");
  assert.equal(restedLine([{ area: "Chest", days: 2 }]), "Chest has had 2 days off.");
  assert.equal(restedLine([{ area: "Legs", days: 3 }, { area: "Back", days: 3 }]), "Legs and back have had 3 days off.");
  assert.deepEqual(restedAreas(log(day("2026-12-01", [["Back Squat", [did(200)]]]), today), "2026-12-28"), [], "a long break is never pointed at");
});

test("v223: more weight is only explained when every rep was done", () => {
  const good = [did(100), did(100)];
  assert.equal(gotEveryRep([todo(100), todo(100)], good), true);
  assert.equal(gotEveryRep([todo(null)], good), true, "nothing planned yet");
  assert.equal(gotEveryRep([todo(105)], good), false, "already heavier");
  assert.equal(gotEveryRep([todo(100)], [did(100), did(100, "4")]), false);
  assert.equal(gotEveryRep([todo(100)], [did(100, "10", "8-12")]), false, "a range counts from its top");
  assert.equal(gotEveryRep([todo(100)], [did(100, "12", "8-12")]), true);
  assert.equal(gotEveryRep([todo(100)], [did(100), did(100, "", "5", { completed: false, skipped: true })]), false);
  assert.equal(gotEveryRep([todo(100)], [did(100, "5", "")]), false, "without a target there is nothing to reach");
  assert.equal(gotEveryRep([todo(100)], [did(90, "5", "5", { plannedWeight: 100 })]), false, "lighter than planned");
  assert.equal(gotEveryRep([todo(100)], undefined), false);
});

test("v223: a record says what it is for, once per exercise", () => {
  const today = day("2026-12-28", [["Bench Press", [did(155), did(160), did(165)]], ["Back Squat", [did(200, "8", "8")]]]);
  const state = log(day("2026-12-20", [["Bench Press", [did(150)]], ["Back Squat", [did(200)]]]), today);
  assert.equal(workoutPersonalRecords(state, today).size, 4);
  const top = topRecords(workoutPersonalRecords(state, today).values());
  assert.equal(top.length, 2);
  assert.deepEqual([recordTitle(top[0]!), top[0]!.result], ["Heaviest Bench Press", "165 lb × 5"]);
  assert.equal(recordTitle({ kind: "Rep PR", exerciseName: "Push-Up", result: "Bodyweight × 20" }), "Most Push-Up reps");
  assert.equal(recordTitle({ kind: "Rep PR", exerciseName: "Back Squat", result: "200 lb × 8" }), "Most Back Squat reps at this weight");
});

test("v223: the muscle target survives a backup and a merge, and a wrong one is refused", () => {
  const state = { ...defaultState(), settings: { ...defaultState().settings, muscleTarget: "more" as const } };
  assert.equal(validateSyncedState(JSON.parse(JSON.stringify(state))).settings.muscleTarget, "more");
  assert.equal(validateSyncedState(JSON.parse(JSON.stringify(defaultState()))).settings.muscleTarget, undefined, "old data loads");
  assert.throws(() => validateSyncedState(JSON.parse(JSON.stringify({ ...state, settings: { ...state.settings, muscleTarget: "99" } }))));
  const at = (time: string, muscleTarget: "more" | "fewer") => ({ settings: { ...state.settings, muscleTarget }, settingsUpdatedAt: time, settingsChangedAt: { muscleTarget: time } });
  assert.equal(mergeSettings(at("2026-12-28T10:00:00.000Z", "fewer"), at("2026-12-27T10:00:00.000Z", "more"), (value) => Date.parse(value ?? "") || 0).settings.muscleTarget, "fewer");
});

test("v223: every exercise in the list has two or three short lines, and activities have none", () => {
  const catalog = JSON.parse(readFileSync(new URL("../public/assets/exercises/exercises.json", import.meta.url), "utf8")) as Array<{ slug: string; category: string }>;
  const missing = catalog.filter((item) => !howTo(item.slug).length);
  assert.deepEqual(missing.filter((item) => item.category !== "Activity").map((item) => item.slug), []);
  for (const { slug } of catalog) for (const line of howTo(slug)) assert.ok(line.length <= 75, `${slug}: ${line}`);
  for (const { slug } of catalog) assert.ok(howTo(slug).length <= 3);
});
