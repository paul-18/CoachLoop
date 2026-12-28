import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import test from "node:test";
import { muscleWorkout, muscleWorkoutName, USUAL_CHOICES } from "../app/domain/muscle-workout";
import { sinceLastTime } from "../app/domain/since-last-time";
import { targetForCoverage, MUSCLE_GROUPS } from "../app/domain/training-coverage";
import { defaultState, makeCardio, makeExercise, makeSet, makeWorkout, type CardioEntry, type TrainingSet, type TrainingState, type WorkoutSession } from "../app/domain/training-types";
import { yearCard } from "../app/domain/year-card";

const did = (weight: number | null, reps: string, extra: Partial<TrainingSet> = {}) => makeSet("lb", { plannedReps: "5", plannedWeight: weight, actualReps: reps, actualWeight: weight, loadType: "weighted", weightMode: "total", completed: true, ...extra });
const body = (reps: string, weight: number | null = null, mode: TrainingSet["weightMode"] = "added") => did(weight, reps, { loadType: "bodyweight", weightMode: mode });
const day = (date: string, lifts: Array<[string, TrainingSet[]]>, cardio: CardioEntry[] = []): WorkoutSession => {
  const exercises = lifts.map(([name, sets]) => ({ ...makeExercise("lb", 90, name), sets }));
  return { ...makeWorkout("lb", 90, "Gym"), date, createdAt: `${date}T09:00:00.000Z`, status: "completed", completedAt: `${date}T10:00:00.000Z`, exercises, cardio, blockOrder: exercises.map((item) => ({ type: "exercise" as const, id: item.id })) };
};
const log = (...workouts: WorkoutSession[]): TrainingState => ({ ...defaultState(), workouts });
const against = (before: TrainingSet[], now: TrainingSet[]) => { const today = day("2026-12-28", [["Lift", now]]); return sinceLastTime(log(day("2026-12-21", [["Lift", before]]), today), today)[0]?.change ?? null; };

test("v225: one line per exercise says what went up, and nothing says what went down", () => {
  assert.equal(against([did(100, "5")], [did(105, "5")]), "+5 lb");
  assert.equal(against([did(100, "5")], [did(100, "7")]), "+2 reps");
  assert.equal(against([did(100, "5")], [did(100, "6")]), "+1 rep");
  assert.equal(against([did(100, "5")], [did(100, "5")]), "Same");
  assert.equal(against([did(100, "5")], [did(100, "5"), did(100, "5")]), "+1 set");
  assert.equal(against([did(100, "5"), did(100, "4")], [did(100, "5"), did(100, "5")]), "+1 rep in all");
  assert.equal(against([did(100, "5")], [did(95, "8")]), null, "lighter");
  assert.equal(against([did(100, "5")], [did(100, "4")]), null, "fewer reps");
  assert.equal(against([did(100, "5"), did(100, "5")], [did(100, "5")]), null, "a set less is not the same");
});

test("v225: help, added weight, holds, sides and units are compared fairly", () => {
  assert.equal(against([body("8")], [body("10")]), "+2 reps");
  assert.equal(against([body("8")], [body("5", 10)]), "+10 lb");
  assert.equal(against([body("8", 40, "assisted")], [body("8", 30, "assisted")]), "10 lb less help");
  assert.equal(against([body("8", 40, "assisted")], [body("8")]), "No help");
  assert.equal(against([body("8", 40, "assisted")], [body("8", null, "assisted")]), null, "help of an unknown amount");
  assert.equal(against([body("30 sec")], [body("45 sec")]), "+15 sec");
  assert.equal(against([body("45 sec")], [body("1 min")]), "+15 sec");
  assert.equal(against([body("30 sec")], [body("20")]), null, "time is not reps");
  assert.equal(against([did(40, "8", { weightMode: "per_hand" })], [did(45, "8", { weightMode: "per_hand" })]), "+5 lb each");
  assert.equal(against([did(40, "8", { weightMode: "per_hand" })], [did(90, "8")]), null, "one dumbbell is not both");
  assert.equal(against([did(100, "5", { unit: "kg" })], [did(220.5, "5")]), "Same", "100 kg is 220.5 lb");
  assert.equal(against([did(100, "5")], [did(100, "5"), did(200, "5", { warmup: true }), did(200, "5", { completed: false })]), "Same", "warm-ups and open sets do not count");
});

test("v225: the last time is the last one before this workout, by the name you use", () => {
  const today = day("2026-12-28", [["Bench", [did(110, "5")]], ["New Lift", [did(50, "5")]]]);
  const state = log(day("2026-12-10", [["Barbell Bench Press", [did(120, "5")]]]), day("2026-12-20", [["bench press", [did(100, "5")]]]), today, day("2026-12-29", [["Bench", [did(200, "5")]]]), { ...day("2026-12-26", [["Bench", [did(300, "5")]]]), status: "planned" });
  assert.deepEqual(sinceLastTime(state, today), [{ name: "Bench", change: "+10 lb", up: true, date: "2026-12-20" }]);
});

test("v225: the year card counts only what was done that year", () => {
  const run = (km: number, type: CardioEntry["activityType"] = "run") => ({ ...makeCardio(type), completed: true, actualDistanceKm: km, actualDurationMin: km * 6 });
  const state = log(
    day("2025-12-30", [["Barbell Back Squat", [did(500, "5")]]]),
    day("2026-03-02", [["Barbell Back Squat", [did(200, "5"), did(225, "3")]], ["Leg Press Machine", [did(600, "10")]]]),
    day("2026-03-02", [], [run(5)]), day("2026-03-04", [], [run(12.4)]), day("2026-10-01", [], [run(5)]),
    { ...day("2026-10-02", [["Barbell Back Squat", [did(400, "5")]]]), status: "skipped" }, { ...day("2026-10-03", [["Barbell Back Squat", [did(400, "5")]]]), isTemplate: true });
  assert.deepEqual(yearCard(state, 2026, "2026-12-28"), { year: 2026, soFar: false,
    tiles: [{ value: "3", label: "training days" }, { value: "3", label: "sets" }, { value: "22.4 km", label: "run" }],
    rows: [{ label: "Best month", value: "March, 2 days" }, { label: "Heaviest Barbell Back Squat", value: "225 lb" }, { label: "Longest run", value: "12.4 km" }, { label: "Most done", value: "Run, 3 times" }] });
  assert.equal(yearCard(state, 2026, "2026-06-01")!.soFar, true);
  assert.equal(yearCard(state, 2024, "2026-12-28"), null);
  const yoga = yearCard(log(day("2026-05-01", [], [{ ...makeCardio("yoga"), completed: true, actualDurationMin: 90 }])), 2026, "2026-12-28")!;
  assert.deepEqual(yoga.tiles.map((tile) => tile.label), ["training day", "hours of activity"]);
  assert.deepEqual(yoga.rows, []);
});

test("v225: picked muscles give your own exercises with last time's numbers as the plan", () => {
  const state = log(
    day("2026-12-01", [["Barbell Bench Press", [did(150, "5")]], ["Cable Fly", [did(30, "12")]]]),
    day("2026-12-20", [["Barbell Bench Press", [did(95, "5", { warmup: true }), did(160, "5"), did(160, "4")]]]));
  const built = muscleWorkout(state, ["Triceps", "Chest"], "2026-12-28")!;
  assert.equal(built.name, "Chest and triceps");
  assert.equal(built.status, "active");
  assert.deepEqual(built.exercises.map((item) => item.name), ["Barbell Bench Press", "Cable Triceps Pushdown", "Cable Fly", "Overhead Cable Triceps Extension"]);
  assert.deepEqual(built.exercises[0]!.sets.map((set) => [set.plannedWeight, set.plannedReps, set.actualReps, set.actualWeight, set.completed, set.warmup]), [[160, "5", "", null, false, false], [160, "4", "", null, false, false]]);
  assert.deepEqual(built.exercises[1]!.sets.map((set) => [set.plannedReps, set.plannedWeight]), [["12", null], ["12", null], ["12", null]]);
  assert.deepEqual(built.blockOrder.map((block) => block.id), built.exercises.map((item) => item.id));
  assert.equal(muscleWorkout(state, [], "2026-12-28"), null);
  assert.equal(state.workouts[1]!.exercises[0]!.sets[1]!.completed, true, "the log is untouched");
});

test("v225: every muscle has a usual exercise that trains it and has a picture", () => {
  for (const muscle of MUSCLE_GROUPS) {
    for (const item of USUAL_CHOICES[muscle]) {
      assert.ok(targetForCoverage(item.name)?.primary.includes(muscle), `${item.name} trains ${muscle}`);
      assert.ok(existsSync(`public/assets/exercises/${item.slug}.svg`), item.slug);
    }
    assert.ok(muscleWorkout(defaultState(), [muscle], "2026-12-28")!.exercises.length > 0);
  }
  const all = muscleWorkout(defaultState(), MUSCLE_GROUPS, "2026-12-28")!;
  assert.equal(new Set(all.exercises.map((item) => item.name)).size, all.exercises.length);
  assert.equal(all.name, "Full body");
  assert.equal(muscleWorkoutName(["Quads", "Glutes", "Hamstrings"]), "Legs");
  assert.equal(muscleWorkoutName(["Abs", "Chest", "Lats"]), "Chest, lats and abs");
});
