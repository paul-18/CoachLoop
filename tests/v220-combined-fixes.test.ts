import assert from "node:assert/strict";
import test from "node:test";
import { parseWod, workoutFromWod } from "../app/domain/crossfit";
import { testValue } from "../app/domain/test-trend";
import { parsePlanTextToSegments, previewSegmentLines } from "../app/domain/activity-segments";
import { targetForCoverage } from "../app/domain/training-coverage";
import { goalProgress } from "../app/domain/goal-progress";
import { gymWeight } from "../app/domain/training-metrics";
import { weightTicks } from "../app/domain/progress-trends";
import { substituteExercise } from "../app/domain/training-workflow";
import { discardOrRestoreWorkoutState, startWorkoutState } from "../app/domain/workout-transitions";
import { parseFitlog } from "../app/interchange/fitlog";
import { backupChanges, restoredState } from "../app/persistence/backup-tools";
import { validateSyncedState } from "../app/persistence/training-validation";
import { defaultState, makeCardio, makeExercise, makeSet, makeWorkout, type CardioEntry, type WorkoutSession } from "../app/domain/training-types";

const t = "2026-12-01T10:00:00.000Z", later = "2026-12-10T10:00:00.000Z";
const wrap = (body: string) => `[FITLOG:3]\nWORKOUT|A|2026-12-27\n${body}\n[/FITLOG]`;
const session = (name: string, date: string, cardio: CardioEntry[], done = true): WorkoutSession =>
  ({ ...makeWorkout("lb", 90, name), date, status: "completed", completedAt: `${date}T10:00:00.000Z`, exercises: [], cardio: cardio.map((item) => ({ ...item, completed: done, actualDurationMin: 30 })), blockOrder: cardio.map((item) => ({ type: "activity" as const, id: item.id })) });
const lift = () => {
  const workout = makeWorkout("lb", 90, "Push"), bench = makeExercise("lb", 90, "Barbell Bench Press"), row = makeExercise("lb", 90, "Barbell Row");
  bench.sets = [1, 2, 3].map(() => makeSet("lb", { plannedReps: "5", plannedWeight: 185 }));
  row.sets = [makeSet("lb", { plannedReps: "8", plannedWeight: 115 })];
  return { ...workout, exercises: [bench, row], cardio: [], blockOrder: [bench, row].map((item) => ({ type: "exercise" as const, id: item.id })) };
};

test("v220: a pasted plan never loses its lifts, and odd lengths are read", () => {
  assert.equal(workoutFromWod("Monday\nBack squat 5 x 5\nAMRAP 12: 10 burpees, 15 swings", "lb", 90), null);
  for (const [text, minutes] of [["AMRAP 90 sec: 10 burpees", 1.5], ["90 sec AMRAP: 10 burpees", 1.5], ["EMOM x 16: 10 burpees", 16], ["AMRAP 1 hour: 10 burpees", 60], ["AMRAP 7:30: 10 burpees", 7.5], ["20:00 AMRAP: 10 burpees", 20], ["AMRAP 20: 10 burpees", 20]] as const) {
    assert.deepEqual([parseWod(text)?.minutes, parseWod(text)?.moves], [minutes, ["10 burpees"]], text);
  }
});

test("v220: times in words are read whole", () => {
  assert.equal(testValue("22 min 30 sec")?.value, 1350);
  assert.deepEqual(testValue("1h 45m"), { value: 6300, time: true, unit: "s" });
  assert.equal(testValue("5 m")?.time, false, "five metres");
});

test("v220: interval text", () => {
  assert.deepEqual(previewSegmentLines(parsePlanTextToSegments("3 x 8 min at 4:45-5:00/km, 2 min jog")!), ["Repeat 3x: Interval 8 min + Run 2 min"]);
  assert.equal(parsePlanTextToSegments("400 m, 800 m, 400 m with 90 s rest")!.map((part) => part.kind === "rest" ? "rest" : part.plannedDistanceM).join(), "400,rest,800,rest,400");
});

test("v220: muscles, goals and weights", () => {
  for (const name of ["Reverse Cable Fly", "Bent-Over Dumbbell Fly"]) assert.deepEqual(targetForCoverage(name)?.primary, ["Rear delts"]);
  assert.deepEqual(targetForCoverage("Forearm Curl")?.primary, ["Forearms"]);
  assert.deepEqual(targetForCoverage("Dumbbell Fly")?.primary, ["Chest"]);
  const run = session("Run", "2026-12-20", [makeCardio("run")]);
  run.cardio[0] = { ...run.cardio[0]!, actualDistanceKm: 5, actualDurationMin: 23 };
  const state = { ...defaultState(), workouts: [run] };
  assert.equal(goalProgress("Run 5 km from 24:00 to 22:00", state, "2026-12-27")?.done, false);
  assert.equal(goalProgress("Run 100 km in January", state, "2026-12-27"), null);
  for (let half = 1; half <= 600; half += 1) assert.equal(gymWeight(gymWeight(half / 2, "kg", "lb"), "lb", "kg"), half / 2);
  for (let step = 1; step <= 400; step += 1) assert.equal(gymWeight(gymWeight(step * 2.5, "lb", "kg"), "kg", "lb"), step * 2.5);
  assert.deepEqual(weightTicks([Number.NaN]), []);
});

test("v220: FITLOG reads comma decimals and A1/A2 pairs", () => {
  assert.equal(parseFitlog(wrap("CARDIO|Run\nTYPE|run\nMODE|summary\nDURATION|12,5")).cardio[0]!.plannedDurationMin, 12.5);
  const plan = parseFitlog(wrap("EXERCISE|Bench\nREST|1,5 min\nSUPERSET|A1\nSET|5|82,5 kg total\nEXERCISE|Row\nSUPERSET|A2\nSET|5|60 kg total"));
  assert.equal(plan.exercises[0]!.restSec, 90);
  assert.ok(plan.exercises[0]!.supersetId && plan.exercises[0]!.supersetId === plan.exercises[1]!.supersetId);
});

test("v220: swapping back keeps the planned weight, and Return to planned gives the whole plan back", () => {
  const workout = lift();
  let swapped = substituteExercise(workout, workout.exercises[0]!.id, "Push-Up", "lb", { reason: "gym_busy" });
  swapped = substituteExercise(swapped, swapped.exercises.at(-1)!.id, "Barbell Bench Press", "lb");
  assert.deepEqual(swapped.exercises.at(-1)!.sets.map((set) => set.plannedWeight), [185, 185, 185]);
  const plan = { ...lift(), status: "planned" as const };
  const started = validateSyncedState(startWorkoutState({ ...defaultState(), workouts: [plan] }, plan));
  const active = started.workouts[0]!, [bench, row] = active.exercises;
  const cut = { ...active, exercises: [{ ...bench!, sets: bench!.sets.slice(1), deletedSetIds: [bench!.sets[0]!.id] }], deletedExerciseIds: [row!.id], blockOrder: active.blockOrder.slice(0, 1) };
  const back = validateSyncedState(discardOrRestoreWorkoutState({ ...started, workouts: [cut] }, active.id).state).workouts[0]!;
  assert.deepEqual(back.exercises.map((item) => [item.name, item.sets.map((set) => set.id)]), plan.exercises.map((item) => [item.name, item.sets.map((set) => set.id)]));
  assert.deepEqual(back.blockOrder, plan.blockOrder);
  assert.equal(back.originPlan, undefined);
});

test("v220: bringing back deleted things twice gives one copy and leaves corrections alone", () => {
  const done = { ...lift(), status: "completed" as const, completedAt: t, createdAt: t, updatedAt: t };
  const old = validateSyncedState({ ...defaultState(), workouts: [done], bodyweightEntries: [{ id: "b1", date: "2026-12-01", weight: 810, unit: "lb", updatedAt: t }], settings: { ...defaultState().settings, gyms: [{ id: "g1", name: "Home", equipment: "Rack", updatedAt: t }] }, settingsUpdatedAt: t });
  const now = validateSyncedState({ ...old, workouts: [], deletedWorkoutIds: [done.id], bodyweightEntries: [{ id: "b2", date: "2026-12-01", weight: 181, unit: "lb", updatedAt: later }], deletedBodyweightIds: ["b1"], settings: { ...old.settings, gyms: [], deletedGyms: [{ id: "g1", at: later }] }, settingsUpdatedAt: later });
  const once = restoredState(now, old, "merge", true), twice = restoredState(once, old, "merge", true);
  assert.deepEqual([once.workouts.length, twice.workouts.length], [1, 1]);
  assert.deepEqual(twice.bodyweightEntries.map((entry) => entry.weight), [181]);
  assert.equal(once.settings.gyms?.length, 1);
  assert.deepEqual(backupChanges(once, restoredState(once, once)), { changed: 0, sections: [] });
  const deletedAgain = validateSyncedState({ ...twice, workouts: [], deletedWorkoutIds: [...twice.deletedWorkoutIds, twice.workouts[0]!.id] });
  assert.equal(restoredState(deletedAgain, old, "merge", true).workouts.length, 1, "deleted again, it can come back again");
});
