import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { parsePlanTextToSegments } from "../app/domain/activity-segments";
import { goalNamesTest, goalProgress } from "../app/domain/goal-progress";
import { comparableHyrox, correctHyroxSplit, hyroxTotal, makeHyroxWorkout, updateHyrox } from "../app/domain/hyrox";
import { defaultState, makeCardio, makeWorkout, type CardioEntry, type TrainingState, type WorkoutSession } from "../app/domain/training-types";
import { parseFitlog, parseFitlogBatchWithRecovery, parseFitlogWithRecovery, workoutToFitlogV3 } from "../app/interchange/fitlog";
import { parseBackupReview, restoredState, serializeBackup } from "../app/persistence/backup-tools";
import { admitValidatedState } from "../app/persistence/training-validation";

const plan = (body: string) => `[FITLOG:3]\nWORKOUT|Check|2026-12-31\n${body}\n[/FITLOG]`;
const steps = (text: string) => parsePlanTextToSegments(text)?.map((item) => `${item.kind} ${item.plannedDurationSec ?? "-"}s ${item.plannedDistanceM ?? "-"}m`) ?? null;

test("v247: a time or distance written in two parts keeps both", () => {
  const cases: Array<[string, string[]]> = [
    ["1 h 30 min run, 10 min walk", ["run 5400s -m", "walk 600s -m"]],
    ["1h30m run, 10 min walk", ["run 5400s -m", "walk 600s -m"]],
    ["1 h 30 m run, 10 min walk", ["run 5400s -m", "walk 600s -m"]],
    ["1:30:00 run, 10 min walk", ["run 5400s -m", "walk 600s -m"]],
    ["2 hours and 15 min bike, 10 min walk", ["other 8100s -m", "walk 600s -m"]],
    ["5 min 30 s run, 2 min walk", ["run 330s -m", "walk 120s -m"]],
    ["1 km 500 m run, 5 min walk", ["run -s 1500m", "walk 300s -m"]],
    ["2:30 run, 1:15 walk", ["run 150s -m", "walk 75s -m"]],
    ["5 km run in 25 min, 5 min walk", ["run 1500s 5000m", "walk 300s -m"]],
    ["10 min easy 5k pace, 2 min walk", ["other 600s -m", "walk 120s -m"]],
  ];
  for (const [text, expected] of cases) assert.deepEqual(steps(text), expected, text);
  const repeats = parsePlanTextToSegments("4 x (2 min 30 sec run / 1 min 30 sec walk)")!;
  assert.deepEqual(repeats.map((item) => item.plannedDurationSec), [150, 90, 150, 90, 150, 90, 150, 90]);
  // A number without its unit is a guess, so the plan stays as text.
  assert.equal(steps("2 min 30 hard, 1 min easy"), null);
  assert.equal(steps("30 hours run, 10 min walk"), null);
});

test("v247: Row 5k is about rowing, and a 5k on its own is still a run", () => {
  const done = (type: CardioEntry["activityType"], km: number, minutes: number): WorkoutSession => ({ ...makeWorkout("lb", 120, type), date: "2026-12-20", status: "completed", completedAt: "2026-12-20T10:00:00Z", exercises: [], cardio: [{ ...makeCardio(type, type), completed: true, actualDistanceKm: km, actualDurationMin: minutes }] });
  const state = (...workouts: WorkoutSession[]): TrainingState => ({ ...defaultState(), workouts });
  const ran = state(done("run", 5, 24), done("run", 10, 50));
  for (const goal of ["Row 5k under 25 min", "Row 5k", "Swim 5k", "Bike 10k under 60 min", "Ruck 10k", "Walk 10k", "Row a marathon"]) assert.equal(goalProgress(goal, ran, "2026-12-31"), null, goal);
  assert.equal(goalProgress("5k under 25 min", ran, "2026-12-31")?.done, true);
  assert.equal(goalProgress("Run 10k sub 55", ran, "2026-12-31")?.done, true);
  assert.equal(goalProgress("Row 5k under 25 min", state(done("run", 5, 24), done("row", 5, 26)), "2026-12-31")?.label, "Best: 26:00");
  assert.equal(goalNamesTest("Row 5k under 20 min", { name: "5 km run", protocol: "" }), false);
  assert.equal(goalNamesTest("Row 5k under 20 min", { name: "5 km row", protocol: "" }), true);
});

test("v247: Bodyweight + 25 lb total is weight added to the body", () => {
  const read = (load: string) => { const set = parseFitlog(plan(`EXERCISE|Dip\nSET|5|${load}|RPE 8`)).exercises[0]!.sets[0]!; return `${set.plannedWeight} ${set.weightMode}`; };
  assert.equal(read("Bodyweight + 25 lb total"), "25 added");
  assert.equal(read("BW + 25 lb combined"), "25 added");
  assert.equal(read("Bodyweight + 25 lb"), "25 added");
  // One in each hand is twice that, so it stays per hand.
  assert.equal(read("Bodyweight + 25 lb each"), "25 per_hand");
  assert.equal(read("25 lb total"), "25 total");
});

test("v247: a bare number that is probably metres or seconds is pointed out, and still read as written", () => {
  const read = (type: string, line: string) => { const workout = parseFitlog(plan(`CARDIO|Swim\nTYPE|${type}\nMODE|summary\n${line}`)); return { activity: workout.cardio[0]!, notes: workout.importWarnings ?? [] }; };
  const swim = read("swim", "DISTANCE|800");
  assert.equal(swim.activity.plannedDistanceKm, 800);
  assert.deepEqual(swim.notes, ["Line 6 · Swim: the distance is read as 800 km. For metres, write 800 m."]);
  assert.deepEqual(read("run", "DURATION|1800").notes, ["Line 6 · Swim: the time is read as 1800 minutes. For seconds, write 30 min."]);
  for (const [type, line] of [["swim", "DISTANCE|1.5"], ["swim", "DISTANCE|800 m"], ["run", "DISTANCE|42.2"], ["bike", "DISTANCE|180"], ["bike", "DISTANCE|400 km"], ["hike", "DURATION|600"]] as const) assert.deepEqual(read(type, line).notes, [], line);
});

test("v247: a note may mention [/FITLOG] without ending the workout", () => {
  const block = plan("EXERCISE|Row\nSET|5|100 lb total|\nNOTES|end with [/FITLOG] please\nEXERCISE|Deadlift\nSET|5|200 lb total|");
  const names = (workout: WorkoutSession) => workout.exercises.map((item) => item.name);
  assert.equal(names(parseFitlogWithRecovery(block)).length, 2);
  const week = parseFitlogBatchWithRecovery(`${block}\n${block}`);
  assert.deepEqual([week.workouts.length, week.skippedBlocks.length, names(week.workouts[0]!).length, names(week.workouts[1]!).length], [2, 0, 2, 2]);
  // A closing tag that shares the last line still closes the workout.
  const inline = "[FITLOG:3]\nWORKOUT|A|2026-12-31\nEXERCISE|Row\nSET|5|100 lb total|\nNOTES|steady [/FITLOG]";
  assert.equal(parseFitlogWithRecovery(inline).exercises[0]!.coachNotes, "steady");
  assert.equal(parseFitlogBatchWithRecovery(`${inline}\n${inline}`).workouts.length, 2);
  assert.equal(names(parseFitlog(workoutToFitlogV3(parseFitlogWithRecovery(block)))).length, 2);
});

test("v247: thousands of blank lines are read in steady time", () => {
  const time = (lines: number) => { const text = "\n".repeat(lines) + "x"; const started = performance.now(); assert.throws(() => parseFitlogWithRecovery(text)); return performance.now() - started; };
  time(1000);
  // It took about 60 seconds before at this length, so the limit has plenty of room on a slow machine.
  assert.ok(time(120_000) < 8000);
});

test("v247: Undo right after the last HYROX part keeps the clock going, and later it comes back paused", () => {
  const start = 1_700_000_000_000;
  let race = updateHyrox(makeHyroxWorkout("men_open"), "start", start);
  for (let part = 1; part <= 16; part += 1) race = updateHyrox(race, "complete", start + part * 60_000);
  const finish = start + 16 * 60_000;
  const slip = updateHyrox(race, "undo", finish + 5000);
  assert.deepEqual([slip.hyrox!.paused, slip.hyrox!.runningSince], [false, finish + 5000]);
  // The five seconds are part of the race.
  assert.equal(hyroxTotal(slip.hyrox!, finish + 5000), 16 * 60_000 + 5000);
  const again = updateHyrox(slip, "complete", finish + 20_000);
  assert.equal(hyroxTotal(again.hyrox!, finish + 90_000), 16 * 60_000 + 20_000);
  const saved = (workout: WorkoutSession, id: string): WorkoutSession => ({ ...workout, id, status: "completed", completedAt: new Date(finish + 60_000).toISOString() });
  assert.equal(comparableHyrox(saved(again, "b"), [saved(race, "a")]).length, 1);
  const late = updateHyrox(race, "undo", finish + 60_000);
  assert.deepEqual([late.hyrox!.paused, late.hyrox!.runningSince], [true, null]);
  assert.equal(hyroxTotal(late.hyrox!, finish + 60_000), 16 * 60_000);
  // A corrected time is final, so nothing is added to it.
  const corrected = correctHyroxSplit(race, race.hyrox!.segments[15]!.id, 50_000);
  assert.equal(hyroxTotal(updateHyrox(corrected, "undo", finish + 5000).hyrox!, finish + 5000), 15 * 60_000 + 50_000);
});

test("v247: a damaged backup with a setting called constructor merges, and one nested too deeply is refused in the preview", () => {
  const state: TrainingState = { ...defaultState(), workouts: [makeWorkout("lb", 120, "x")], settingsChangedAt: { "*": "2026-12-01T00:00:00.000Z" } };
  const odd = serializeBackup(state).replace(/"settings":\s*\{/, (start) => `${start}"constructor":"odd",`);
  assert.ok(odd.includes('"constructor"'));
  // A new phone takes the backup's settings whole. Merging that log again must still work.
  const fresh = restoredState(state, parseBackupReview(odd).state, "merge");
  const used: TrainingState = { ...state, settingsUpdatedAt: "2026-12-01T00:00:00.000Z" };
  const merged = restoredState(used, fresh, "merge");
  assert.equal(Object.hasOwn(merged.settings, "constructor"), false);
  assert.equal(merged.workouts.length, 1);
  const nested = (depth: number) => {
    let value: unknown = 1;
    for (let at = 0; at < depth; at += 1) value = { a: value };
    return JSON.stringify({ ...JSON.parse(serializeBackup(state)), pendingConflicts: [{ id: "c", recordId: "x", fieldPath: "/settings/defaultUnit", base: value, remoteValue: 1, raisingDeviceId: "d", raisingDeviceValue: 2, createdAt: "2026-12-01T00:00:00.000Z" }] });
  };
  for (let depth = 55; depth <= 70; depth += 1) {
    let accepted: TrainingState | null = null;
    try { accepted = parseBackupReview(nested(depth)).state; } catch (error) { assert.match((error as Error).message, /nested too deeply/); }
    assert.equal(accepted !== null, depth <= 62, String(depth));
    if (accepted) admitValidatedState(restoredState(state, accepted, "replace"));
  }
});

test("v247: the development server stays on this computer unless asked", () => {
  const { scripts } = JSON.parse(readFileSync("package.json", "utf8")) as { scripts: Record<string, string> };
  for (const name of ["dev", "preview"]) assert.doesNotMatch(scripts[name]!, /--host/);
});
