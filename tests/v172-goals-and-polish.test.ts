import assert from "node:assert/strict";
import test from "node:test";

import { trainingWeekStreak, withStreakGoal } from "../app/domain/training-streak";
import { defaultState, makeExercise, makeSet, makeWorkout, type TrainingState } from "../app/domain/training-types";
import { buildCoachPrompt } from "../app/interchange/coach-export";
import { parseFitlog, workoutToFitlogV3 } from "../app/interchange/fitlog";
import { parseBackup, serializeBackup } from "../app/persistence/backup-tools";

const trained = (date: string) => {
  const exercise = { ...makeExercise("lb", 90), name: "Squat", sets: [makeSet("lb", { completed: true, loadType: "weighted", actualReps: "5", actualWeight: 200 })] };
  return { ...makeWorkout("lb", 90), id: date, date, status: "completed" as const, completedAt: `${date}T12:00:00.000Z`, exercises: [exercise], blockOrder: [{ type: "exercise" as const, id: exercise.id }] };
};
// Mondays: Nov 30, Dec 7, Dec 14. Five days, then three, then three.
const days = ["2026-11-30", "2026-12-01", "2026-12-02", "2026-12-03", "2026-12-04", "2026-12-07", "2026-12-08", "2026-12-09", "2026-12-14", "2026-12-15", "2026-12-16"];
const log = (): TrainingState => ({ ...defaultState(), workouts: days.map(trained) });

test("v172: a new streak goal counts from the week it is chosen and never rewrites earlier weeks", () => {
  const state = log();
  assert.deepEqual(trainingWeekStreak(state, "2026-12-16"), { weeks: 0, daysThisWeek: 3, targetDays: 5 });
  const lowered = { ...state, settings: withStreakGoal(state.settings, 3, "2026-12-16") };
  assert.deepEqual(trainingWeekStreak(lowered, "2026-12-16"), { weeks: 1, daysThisWeek: 3, targetDays: 3 }, "last week still needed five days");
  const earlier = { ...state, settings: withStreakGoal(state.settings, 3, "2026-12-09") };
  assert.equal(trainingWeekStreak(earlier, "2026-12-16").weeks, 3);
  const raised = { ...earlier, settings: withStreakGoal(earlier.settings, 7, "2026-12-16") };
  assert.deepEqual(trainingWeekStreak(raised, "2026-12-16"), { weeks: 2, daysThisWeek: 3, targetDays: 7 }, "raising the goal keeps earned weeks");
});

test("v172: going from 2 to 3 days keeps the streak, and 1 day only counts from that week", () => {
  const state = log();
  const two = { ...state, settings: withStreakGoal(state.settings, 2, "2026-12-07") };
  assert.equal(trainingWeekStreak({ ...two, settings: withStreakGoal(two.settings, 3, "2026-12-16") }, "2026-12-16").weeks, 3);
  assert.equal(trainingWeekStreak({ ...state, settings: withStreakGoal(state.settings, 1, "2026-12-16") }, "2026-12-16").weeks, 1);
});

test("v172: changing the goal twice in one week keeps one entry, and it survives a backup", () => {
  const settings = withStreakGoal(withStreakGoal(defaultState().settings, 3, "2026-12-15"), 6, "2026-12-17");
  assert.deepEqual(settings.streakGoals, [{ from: "2026-12-14", days: 6 }]);
  assert.deepEqual(withStreakGoal(settings, 5, "2026-12-18").streakGoals, [{ from: "2026-12-14", days: 5 }], "going back is written down");
  assert.deepEqual(withStreakGoal(defaultState().settings, 5, "2026-12-18").streakGoals, [], "the default needs no entry");
  assert.deepEqual(parseBackup(serializeBackup({ ...log(), settings })).settings.streakGoals, settings.streakGoals);
  assert.throws(() => parseBackup(JSON.stringify({ ...log(), settings: { ...settings, streakGoals: [{ from: "2026-12-14", days: 9 }] } })), /Backup contains invalid data/);
});

test("v172: a chosen weekly goal reaches the coach brief", () => {
  const options = { mode: "new", days: 7, energy: "", sleep: "", soreness: "", timeAvailable: "", equipment: "", restrictions: "", schedule: "", request: "" } as Parameters<typeof buildCoachPrompt>[1];
  const state = log();
  assert.doesNotMatch(buildCoachPrompt(state, options, "2026-12-16"), /Weekly training goal/);
  assert.match(buildCoachPrompt({ ...state, settings: withStreakGoal(state.settings, 3, "2026-12-16") }, options, "2026-12-16"), /Weekly training goal: 3 days/);
});

test("v172: Copy as FITLOG keeps drop sets and failure and they import again", () => {
  const workout = trained("2026-12-16");
  workout.exercises[0].coachNotes = "Brace hard.";
  workout.exercises[0].sets = [
    makeSet("lb", { completed: true, warmup: true, loadType: "weighted", actualReps: "5", actualWeight: 95 }),
    makeSet("lb", { completed: true, loadType: "weighted", actualReps: "8", actualWeight: 200, failure: true }),
    makeSet("lb", { completed: true, loadType: "weighted", actualReps: "10", actualWeight: 150, failure: true, dropSet: true }),
  ];
  const text = workoutToFitlogV3(workout);
  assert.match(text, /SET\|8\|200 lb total\|\|FAILURE\nSET\|10\|150 lb total\|\|DROP FAILURE\n[\s\S]*NOTES\|Brace hard\.\n/);
  assert.equal(parseFitlog(text).exercises[0].sets.length, 3);
});

test("v172: a damaged backup names the record in plain words", () => {
  const state = JSON.parse(serializeBackup(log()));
  state.workouts[2].exercises[0].sets[0].actualWeight = "heavy";
  assert.throws(() => parseBackup(JSON.stringify(state)), (error: Error) => /workouts > #3 > exercises > #1/.test(error.message) && /has not changed/.test(error.message) && !/[{}]/.test(error.message));
});
