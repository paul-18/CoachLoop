import assert from "node:assert/strict";
import test from "node:test";
import { parseMmSs, parsePlanTextToSegments } from "../app/domain/activity-segments";
import { withFormat, wodOf, wodText, type Wod } from "../app/domain/crossfit";
import { exactEffort, outOfTen } from "../app/domain/effort-scale";
import { goalProgress } from "../app/domain/goal-progress";
import { planDifferences } from "../app/domain/plan-review";
import { testValue } from "../app/domain/test-trend";
import { targetForCoverage } from "../app/domain/training-coverage";
import { defaultState, makeCardio, makeWorkout, type CardioEntry, type WorkoutSession } from "../app/domain/training-types";
import { parseFitlog, parseFitlogWithRecovery } from "../app/interchange/fitlog";

const activity = (km: number, minutes: number, type: CardioEntry["activityType"] = "run"): WorkoutSession => ({
  ...makeWorkout("lb", 90, "Session"), date: "2026-12-10", status: "completed", completedAt: "2026-12-10T10:00:00.000Z", exercises: [],
  cardio: [{ ...makeCardio(type), actualDistanceKm: km, actualDurationMin: minutes, completed: true }],
});
const log = () => ({ ...defaultState(), workouts: [activity(42.2, 250), activity(21.1, 118), activity(10, 56), activity(5, 26), activity(100, 240, "bike"), activity(2, 7.6, "row")] });
const best = (goal: string) => goalProgress(goal, log(), "2026-12-25");

test("v206: a race goal in hours is not read as minutes", () => {
  for (const [goal, label, percent] of [
    ["Sub 4 marathon", "Best: 4:10:00", 96], ["Marathon under 4:00", "Best: 4:10:00", 96], ["Half marathon in 1:45", "Best: 1:58:00", 89],
    ["bike 100k in 3:30", "Best: 4:00:00", 88], ["Run 10k in 1:05", "Best: 56:00", 100],
  ] as const) assert.deepEqual([best(goal)?.label, best(goal)?.percent], [label, percent], goal);
  assert.equal(best("Run 5k under 24:59")?.done, false);
});

test("v206: a bare time after the distance is a time, a date is not", () => {
  assert.equal(best("Run 10k in 50")?.label, "Best: 56:00");
  assert.equal(best("5k in 25")?.done, false);
  assert.equal(best("Row 2k in 7")?.label, "Best: 7:36");
  for (const goal of ["Run 5k in 8 weeks", "Run 10k by June 2027", "Run 10k in 2027"]) assert.match(best(goal)?.label ?? "", /^Longest/, goal);
});

const changes = (plannedReps: string, actualReps: string) => {
  const workout = makeWorkout("lb", 90, "Day"), exercise = workout.exercises[0]!;
  return planDifferences({ ...workout, exercises: [{ ...exercise, sets: [{ ...exercise.sets[0]!, plannedReps, actualReps, completed: true }] }] }).length;
};

test("v206: doing what the plan asked for is not a change from the plan", () => {
  for (const [plan, done] of [["8-10/side", "9"], ["8-10/side", "9/side"], ["30-45 sec", "40 sec"], ["1 min", "60 sec"], ["1-2 min", "90 sec"], ["AMRAP", "12"], ["6-8", "7"], ["8+", "10"]]) assert.equal(changes(plan!, done!), 0, `${plan} → ${done}`);
  for (const [plan, done] of [["8-10/side", "7/side"], ["30 sec", "35 sec"], ["6-8", "9"], ["8+", "7"]]) assert.equal(changes(plan!, done!), 1, `${plan} → ${done}`);
});

test("v206: a calf raise on the leg press trains calves", () => {
  for (const name of ["Leg Press Calf Raise", "Calf Press on Leg Press"]) assert.deepEqual(targetForCoverage(name)?.primary, ["Calves"], name);
  assert.deepEqual(targetForCoverage("Leg Press")?.primary, ["Quads"]);
  assert.deepEqual(targetForCoverage("Rear Delt Row")?.primary, ["Rear delts"]);
});

test("v206: a test result can use a comma", () => {
  assert.equal(testValue("82,5 kg")?.value, 82.5);
  assert.equal(testValue("1,000 m")?.value, 1000);
  assert.equal(testValue("225 lb")?.value, 225);
});

const paste = (lines: string, date = "2026-12-25") => `[FITLOG:3]\nWORKOUT|Day|${date}\n${lines}\n[/FITLOG]`;
const set = (line: string) => parseFitlog(paste(`EXERCISE|Bench Press\n${line}`), "lb", {}).exercises[0]!.sets[0]!;

test("v206: small slips by an AI chat no longer lose a set or the whole workout", () => {
  assert.equal(parseFitlog(paste("EXERCISE|Bench Press|\nSET|5|135 lb total||\nREST|90|", "2026-1-5|"), "lb", {}).date, "2026-01-05");
  assert.equal(parseFitlog(paste("1. EXERCISE|Bench Press\nSET｜5｜135 lb total"), "lb", {}).exercises[0]!.sets.length, 1);
  for (const [line, field, value] of [
    ["SET|5 reps|135 pounds total", "plannedReps", "5"], ["SET|5|135 pounds total", "plannedWeight", 135], ["SET|5|60 kilos", "unit", "kg"],
    ["SET|5|40 lb per dumbbell", "weightMode", "per_hand"], ["SET|max|Bodyweight", "plannedReps", "AMRAP"], ["SET|0:45|Bodyweight", "plannedReps", "45 sec"],
    ["SET|5|135 lb total|@8", "plannedRpe", "8"], ["SET|5|135 lb total|RPE 8/10", "plannedRpe", "8"], ["SET|5|135 lb total|2 RIR", "plannedRir", "2"],
    ["SET|5|95 lb total|WARMUP", "warmup", true], ["SET|5|-", "loadType", "unrecorded"],
  ] as const) assert.equal(set(line)[field], value, line);
  assert.equal(parseFitlog(paste("EXERCISE|Bench Press\nREST|1 min 30 sec\nSET|5|135 lb total"), "lb", {}).exercises[0]!.restSec, 90);
  const ride = parseFitlog(paste("CARDIO|Ride\nTYPE|cycling\nMODE|summary\nDURATION|1 h 15 min"), "lb", {}).cardio[0]!;
  assert.deepEqual([ride.activityType, ride.plannedDurationMin], ["bike", 75]);
});

test("v206: a line that could mean two things is still refused, not guessed", () => {
  for (const line of ["SET|5|135", "SET|5|75%", "SET|5|135-145 lb total", "SET|5|45 lb per side", "SET|5|135 lb total|7", "SET|10 slow|135 lb total"]) {
    const result = parseFitlogWithRecovery(paste(`EXERCISE|Bench Press\nSET|5|100 lb total\n${line}`), "lb", {});
    assert.equal(result.exercises[0]!.sets.length, 1, line);
    assert.ok(result.importWarnings?.length, line);
  }
  assert.throws(() => parseFitlog(paste("EXERCISE|Bench\nSET|5|100 lb total", "12/25/2026"), "lb", {}), /YYYY-MM-DD/);
});

const seconds = (plan: string) => parsePlanTextToSegments(plan)?.map((segment) => segment.plannedDurationSec ?? segment.plannedDistanceM);

test("v206: the easy part of a repeat is repeated too", () => {
  assert.deepEqual(seconds("3 x 1 min hard / 1 min easy"), [60, 60, 60, 60, 60, 60]);
  assert.deepEqual(seconds("20 sec on / 10 sec off x 3"), [20, 10, 20, 10, 20, 10]);
  assert.deepEqual(parsePlanTextToSegments("20 sec on / 10 sec off x 2")?.map((segment) => segment.kind), ["other", "rest", "other", "rest"]);
  assert.deepEqual(seconds("2 x 3 min hard, 2 min easy"), [180, 120, 180, 120]);
  assert.deepEqual(seconds("2 x 400 m @ 4:00/km / 90s rest"), [400, 90, 400, 90]);
  // A cool-down is done once.
  assert.deepEqual(seconds("2 x 3 min hard, 10 min easy"), [180, 180, 600]);
  assert.deepEqual(seconds("2 x 5 min / cool down 5 min"), [300, 300, 300]);
});

test("v206: an exact effort is a number from 1 to 10, and old words never get /10", () => {
  assert.deepEqual(["7,5", " 8 ", "", "7."].map(exactEffort), ["7.5", "8", "", "7"]);
  for (const typed of ["99", "0", "abc", "-3", "8/10"]) assert.equal(exactEffort(typed), null, typed);
  assert.deepEqual([outOfTen("7.5"), outOfTen("Easy")], ["7.5/10", "Easy"]);
});

test("v206: a CrossFit workout opens again exactly as it was saved", () => {
  const start: Wod = { format: "for_time", minutes: null, rounds: 1, scheme: "", moves: ["5 pull-ups", "10 push-ups"] };
  assert.equal(withFormat(start, "rounds").rounds, 5);
  const reopened = (wod: Wod) => wodOf({ intervals: wodText(wod) });
  // Saved by 2.5 and before.
  assert.deepEqual(wodOf({ intervals: "1 rounds: 5 pull-ups, 10 push-ups" }).moves, start.moves);
  for (const moves of [["Row for time"], ["Score: total reps", "1 mile run"], ["Notes from coach", "5 min AMRAP burpees"], ["1000 m row", "50 ft lunge (45 lb, each side)"]]) {
    for (const wod of [{ ...start, rounds: null, minutes: 20, moves }, withFormat({ ...start, moves }, "amrap"), withFormat({ ...start, moves }, "emom"), withFormat({ ...start, moves }, "rounds"), { ...start, rounds: null, scheme: "21-15-9", moves }]) assert.deepEqual(reopened(wod), wod, wodText(wod));
  }
});

test("v206: typed interval minutes may use a comma", () => {
  assert.deepEqual(["1,5", "1.5", "1:30"].map(parseMmSs), [90, 90, 90]);
  assert.equal(parseMmSs("1,5,2"), null);
});
