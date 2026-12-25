import assert from "node:assert/strict";
import test from "node:test";
import { bestLifts } from "../app/domain/best-lifts";
import { buildWorkoutItemFromCatalog, type CatalogExercise } from "../app/domain/exercise-catalog";
import { exerciseMemory } from "../app/domain/exercise-memory";
import { goalProgress } from "../app/domain/goal-progress";
import { CHANGE_SIDES, GET_READY, holdResult, holdTarget, holdTargetText, holdView, startHold, stopHold } from "../app/domain/hold-timer";
import { allWorkoutPersonalRecords } from "../app/domain/personal-records";
import { exercisePlanLine } from "../app/domain/plan-lines";
import { strengthProfile } from "../app/domain/strength-profile";
import { formatPerformedSet, workoutLiftingVolume } from "../app/domain/training-metrics";
import { defaultState, makeBlankWorkout, makeExercise, makeSet, type TrainingSet, type WorkoutSession } from "../app/domain/training-types";
import { substituteExercise } from "../app/domain/training-workflow";
import { templateWorkoutDraft } from "../app/domain/workout-copy";
import { FITLOG_V3_INSTRUCTIONS, parseFitlog, workoutToFitlogV3 } from "../app/interchange/fitlog";
import { mergeTrainingStates } from "../app/persistence/cloud-sync";
import { prepareLoadedState } from "../app/persistence/migrations";

const helped = (help: number | null, reps: string, more: Partial<TrainingSet> = {}) =>
  makeSet("lb", { plannedReps: "", actualReps: reps, actualWeight: help, loadType: "bodyweight", weightMode: "assisted", completed: true, ...more });
const session = (date: string, sets: TrainingSet[], name = "Pull-Up"): WorkoutSession => {
  const workout = { ...makeBlankWorkout("lb", 90), name: "Pull", date, status: "completed" as const, completedAt: `${date}T10:00:00.000Z`, cardio: [], exercises: [{ ...makeExercise("lb", 120, name), sets }] };
  return { ...workout, blockOrder: [{ type: "exercise", id: workout.exercises[0]!.id }] };
};
const stateWith = (...workouts: WorkoutSession[]) => ({ ...defaultState(), workouts });
const plan = (body: string) => parseFitlog(`[FITLOG:3]\nWORKOUT|Pull|2026-12-20\n${body}\n[/FITLOG]`, "lb", {});

test("v201: help from a machine is never lifted weight", () => {
  const workout = session("2026-12-01", [helped(40, "8"), makeSet("lb", { actualReps: "5", actualWeight: 25, loadType: "bodyweight", weightMode: "added", completed: true })]);
  assert.equal(workoutLiftingVolume(workout, "lb").volume, 125);
  const mislabelled = session("2026-12-01", [helped(40, "8", { loadType: "weighted" })]);
  assert.equal(workoutLiftingVolume(mislabelled, "lb").volume, 0);
  assert.match(formatPerformedSet(workout.exercises[0]!.sets[0]!), /^40 lb assisted × 8/);
});

test("v201: less help is a record, more help is not, and unknown help is left out", () => {
  const less = session("2026-12-08", [helped(30, "6")]), more = session("2026-12-10", [helped(60, "6")]), reps = session("2026-12-12", [helped(30, "8")]), unknown = session("2026-12-14", [helped(null, "30")]);
  const found = allWorkoutPersonalRecords(stateWith(session("2026-12-01", [helped(40, "8")]), less, more, reps, unknown));
  assert.deepEqual([...found].map(([id, records]) => [id, records[0]!.kind]), [[less.id, "Less help PR"], [reps.id, "Rep PR"]]);
  assert.equal(found.get(less.id)![0]!.summary, "Pull-Up: 30 lb assisted × 6 (Less help PR)");
});

test("v201: charts and last results call less help better", () => {
  const first = session("2026-12-01", [helped(40, "8")]), second = session("2026-12-08", [helped(50, "8"), helped(30, "8")]);
  const lift = bestLifts(stateWith(first, second), "2026-12-10", null)[0]!;
  assert.deepEqual([lift.metric, lift.best.value, lift.share], ["help", 30, 1]);
  const memory = exerciseMemory([second, first].map((workout) => ({ date: workout.date, sets: workout.exercises[0]!.sets, notes: "" })) as unknown as Parameters<typeof exerciseMemory>[0], "lb");
  assert.deepEqual(memory.trend, { delta: 10, unit: "lb", since: "2026-12-01", help: true });
});

test("v201: helped pull-ups do not reach a pull-up goal or the bodyweight profile", () => {
  const state = stateWith(session("2026-12-01", [helped(40, "12"), helped(null, "15")]));
  assert.equal(goalProgress("10 pull-ups", state, "2026-12-10"), null);
  assert.equal(JSON.stringify(strengthProfile(state, "lb")).includes("15"), false);
});

test("v201: FITLOG reads and writes help, and never both help and added weight", () => {
  assert.doesNotMatch(FITLOG_V3_INSTRUCTIONS, /not supported; never write assistance/);
  for (const load of ["40 lb assisted", "40 lb assist", "Bodyweight - 40 lb", "BW−40 lb", "Bodyweight - 40 lb assisted"]) {
    const set = plan(`EXERCISE|Pull-Up\nSET|8|${load}|RPE 8`).exercises[0]!.sets[0]!;
    assert.deepEqual([set.weightMode, set.loadType, set.plannedWeight], ["assisted", "bodyweight", 40], load);
  }
  assert.equal(plan("EXERCISE|Assisted Dip\nSET|8|40 lb|").exercises[0]!.sets[0]!.weightMode, "assisted");
  assert.equal(plan("EXERCISE|Assisted Dip\nSET|8|Bodyweight|").exercises[0]!.sets[0]!.weightMode, "total");
  assert.equal(plan("EXERCISE|Assisted Dip\nSET|8|40 lb total|").exercises[0]!.sets[0]!.weightMode, "total");
  for (const load of ["Bodyweight + 40 lb assisted", "Bodyweight - 40 lb added"]) assert.throws(() => plan(`EXERCISE|Pull-Up\nSET|8|${load}|`), /either added or assisted/);
  const text = workoutToFitlogV3(session("2026-12-01", [helped(42.5, "8")]));
  assert.match(text, /SET\|8\|42\.5 lb assisted\|/);
  assert.match(workoutToFitlogV3(session("2026-12-01", [helped(null, "8")])), /SET\|8\|\|/);
  assert.equal(exercisePlanLine(plan("EXERCISE|Pull-Up\nSET|8|40 lb assisted|\nSET|8|40 lb assisted|").exercises[0]!), "2 × 8 · 40 lb assisted");
});

test("v201: help survives a backup, a merge and a saved routine", () => {
  const workout = session("2026-12-01", [helped(40, "8")]);
  const loaded = prepareLoadedState(JSON.parse(JSON.stringify(stateWith(workout))));
  assert.deepEqual([loaded.workouts[0]!.exercises[0]!.sets[0]!.weightMode, loaded.workouts[0]!.exercises[0]!.sets[0]!.actualWeight], ["assisted", 40]);
  const merged = mergeTrainingStates(loaded, defaultState());
  assert.equal(merged.workouts[0]!.exercises[0]!.sets[0]!.weightMode, "assisted");
  const saved = templateWorkoutDraft(workout).exercises[0]!.sets[0]!;
  assert.deepEqual([saved.weightMode, saved.plannedWeight], ["assisted", 40]);
});

test("v201: an assisted name starts with help, and a swap never turns weight into help", () => {
  const item = { id: "x", slug: "", name: "Assisted Pull-Up", category: "Back", svg: "", trackingType: "weight_reps", aliases: [] } as unknown as CatalogExercise;
  const built = buildWorkoutItemFromCatalog(item, "lb", 90);
  assert.equal(built.kind === "exercise" && built.exercise.sets.every((set) => set.weightMode === "assisted" && set.loadType === "bodyweight"), true);
  const workout = { ...makeBlankWorkout("lb", 90), exercises: [{ ...makeExercise("lb", 120, "Lat Pulldown Machine"), sets: [makeSet("lb", { plannedReps: "8", plannedWeight: 140, loadType: "weighted" })] }] };
  const set = substituteExercise(workout, workout.exercises[0]!.id, "Assisted Pull-Up", "lb").exercises.at(-1)!.sets[0]!;
  assert.deepEqual([set.weightMode, set.loadType, set.plannedWeight], ["assisted", "bodyweight", null]);
});

test("v201: a hold counts down from the clock, one side or two", () => {
  const at = (seconds: number) => seconds * 1000;
  const plank = startHold(holdTarget("45 sec"), 0);
  assert.equal(holdView(plank, at(2)).phase, "ready");
  const middle = holdView(plank, at(GET_READY + 15));
  assert.equal(middle.phase === "hold" && middle.left, 30);
  assert.deepEqual(holdView(plank, at(GET_READY + 60)), { phase: "done", seconds: 45, lateBy: 15 });
  assert.deepEqual(stopHold(plank, at(GET_READY + 31.9)), { seconds: 31 });
  assert.deepEqual(stopHold(plank, at(3)), { seconds: null });

  const side = startHold(holdTarget("30 sec/side"), 0);
  assert.equal(holdView(side, at(GET_READY + 10)).phase, "first");
  assert.equal(holdView(side, at(GET_READY + 31)).phase, "change");
  assert.equal(holdView(side, at(GET_READY + 30 + CHANGE_SIDES + 1)).phase, "hold");
  const stopped = stopHold(side, at(GET_READY + 20));
  assert.ok("run" in stopped);
  assert.equal(holdView(stopped.run, at(GET_READY + 21)).phase, "change");
  assert.deepEqual(holdView(stopped.run, at(GET_READY + 20 + CHANGE_SIDES + 30)), { phase: "done", seconds: 20, lateBy: 0 });
});

test("v201: a hold is saved as time in the plan's own words", () => {
  assert.equal(holdResult(45, "45 sec", false), "45 sec");
  assert.equal(holdResult(20, "30 sec/side", true), "20 sec/side");
  assert.equal(holdResult(120, "2 min", false), "2 min");
  assert.equal(holdResult(95, "2 min", false), "95 sec");
  assert.deepEqual(holdTarget("10"), { low: null, high: null, perSide: false });
  assert.equal(holdTargetText(holdTarget("30-45 sec")), "30 to 45 sec");
  assert.equal(holdTargetText(holdTarget("90 sec")), "1 min 30 sec");
});
