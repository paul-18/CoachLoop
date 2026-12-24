import test from "node:test";
import assert from "node:assert/strict";

import { APP_RELEASE } from "../app/app-release";
import { defaultState, makeCardio, makeExercise, makeSet, makeWorkout, currentCoachCheckIn } from "../app/domain/training-types";
import { discardOrRestoreWorkoutState, startWorkoutState } from "../app/domain/workout-transitions";
import { sanitizeActivityForTypeChange } from "../app/domain/activity-logging";
import {
  addGroupIteration,
  duplicateSegmentOrGroup,
  formatMmSs,
  formatSegmentMeasure,
  moveSegmentOrGroup,
  parseMmSs,
  parsePlanTextToSegments,
  removeLastUncompletedGroupIteration,
  segmentPhase,
  summarizeSegmentsToPlanLine,
  updateGroupUncompletedPattern,
} from "../app/domain/activity-segments";
import { exerciseProgressCopy, workoutProgressCopy } from "../app/domain/completion";
import { DEFAULT_PROGRESS_SECTIONS } from "../app/domain/display-preferences";
import { workoutToText } from "../app/interchange/coach-export";
import { prepareLoadedState } from "../app/persistence/migrations";

test("v149: APP_RELEASE is v149 and Progress defaults match QoL #11", () => {
  assert.equal(APP_RELEASE, "v167");
  assert.deepEqual(DEFAULT_PROGRESS_SECTIONS, ["weekly", "coverage", "bodyweight", "trends"]);
});

test("F-1: discardOrRestoreWorkoutState restores started planned workout to planned queue without tombstone", () => {
  const base = defaultState();
  const plan = makeWorkout("lb", 60, "Upper A");
  plan.status = "planned";
  plan.date = "2026-11-28";
  const withPlan = { ...base, workouts: [plan] };

  const started = startWorkoutState(withPlan, plan);
  const active = started.workouts.find((w) => w.id === plan.id)!;
  assert.equal(active.status, "active");
  assert.equal(active.startedFromPlan, true);
  assert.equal(active.originPlannedDate, "2026-11-28");

  const { state: restoredState, restoredPlan } = discardOrRestoreWorkoutState(started, plan.id);
  assert.equal(restoredPlan, true);
  assert.equal(restoredState.activeWorkoutId, null);
  assert.equal(restoredState.deletedWorkoutIds.includes(plan.id), false, "no tombstone when restored to planned");
  const restored = restoredState.workouts.find((w) => w.id === plan.id)!;
  assert.equal(restored.status, "planned");
  assert.equal(restored.date, "2026-11-28");
  assert.equal(!restored.startedFromPlan, true);
  assert.equal(restored.originPlannedDate, undefined);

  // Blank non-plan workout is genuinely discarded with tombstone
  const blank = makeWorkout("lb", 60, "Ad-hoc");
  blank.status = "active";
  const blankState = { ...base, workouts: [blank], activeWorkoutId: blank.id };
  const discarded = discardOrRestoreWorkoutState(blankState, blank.id);
  assert.equal(discarded.restoredPlan, false);
  assert.equal(discarded.state.workouts.length, 0);
  assert.equal(discarded.state.deletedWorkoutIds.includes(blank.id), true);
});

test("F-2: sanitizeActivityForTypeChange clears incompatible fields cleanly", () => {
  const act = makeCardio("bike");
  act.speedKmh = 28.5;
  act.elevationM = 320;
  act.pace = "2:00/500 m";
  const changed = sanitizeActivityForTypeChange(act, "yoga");
  assert.equal(changed.activityType, "yoga");
  assert.equal(changed.speedKmh, null);
  assert.equal(changed.elevationM, null);
  assert.equal(changed.pace, "");

  const ruck = makeCardio("ruck");
  ruck.ruckLoad = 45;
  const toRun = sanitizeActivityForTypeChange(ruck, "run");
  assert.equal(toRun.activityType, "run");
  assert.equal(toRun.ruckLoad, null);
});

test("F-3: formatSegmentMeasure formats sub-1000m distances in metres", () => {
  assert.equal(formatSegmentMeasure({ value: 500, done: 1, total: 1, inferred: false, measured: true, fullyRecorded: true }, "distance"), "500 m");
  assert.equal(formatSegmentMeasure({ value: 1500, done: 1, total: 1, inferred: false, measured: true, fullyRecorded: true }, "distance"), "1.5 km");
});

test("F-6: progress copy distinguishes warm-up and working sets clearly", () => {
  const ex = makeExercise("lb", 90, "Squat");
  ex.sets = [
    { ...makeSet("lb"), warmup: true },
    makeSet("lb"),
    makeSet("lb"),
  ];
  assert.equal(exerciseProgressCopy(ex.sets), "0/2 working · 0/1 warm-up done");
  ex.sets[1]!.completed = true;
  assert.equal(exerciseProgressCopy(ex.sets), "1/2 working · 0/1 warm-up done");

  const wo = makeWorkout("lb", 90, "Leg Day");
  wo.exercises = [ex];
  assert.equal(workoutProgressCopy(wo), "1/2 working · 0/1 warm-up done");

  // Without warm-ups preserves concise wording
  const exNoWarm = makeExercise("lb", 90, "Row");
  exNoWarm.sets = [makeSet("lb"), makeSet("lb")];
  assert.equal(exerciseProgressCopy(exNoWarm.sets), "0/2 sets");
});

test("QoL #13 & #20: equipment/timeAvailable persist across days and bike speed exports in coach text", () => {
  const checkIn = currentCoachCheckIn({
    date: "2026-11-28",
    energy: "8",
    sleep: "7h",
    soreness: "Low",
    restrictions: "None",
    schedule: "5k Friday",
    equipment: "Home dumbbells + pull-up bar",
    timeAvailable: "45 min",
  }, "2026-11-30");
  assert.equal(checkIn.energy, "", "daily fatigue clears on new day");
  assert.equal(checkIn.equipment, "Home dumbbells + pull-up bar", "equipment kept across days");
  assert.equal(checkIn.timeAvailable, "45 min", "timeAvailable kept across days");

  const wo = makeWorkout("kg", 60, "Ride");
  wo.status = "completed";
  wo.completedAt = "2026-11-30T10:00:00Z";
  const bike = makeCardio("bike");
  bike.completed = true;
  bike.actualDurationMin = 40;
  bike.actualDistanceKm = 18;
  bike.speedKmh = 27;
  wo.exercises = [];
  wo.cardio = [bike];
  wo.blockOrder = [{ type: "activity", id: bike.id }];
  const exported = workoutToText(wo);
  assert.match(exported, /Speed: 27 km\/h/);

  const validated = prepareLoadedState({ ...defaultState(), workouts: [wo] });
  assert.equal(validated.workouts[0]!.cardio[0]!.speedKmh, 27);
});

test("Interval Redesign §§3.1-3.8 & §6: parse plan, phase rails, +/- floor, frozen completed edit, duplicate/move, legacy flat compatibility", () => {
  assert.equal(formatMmSs(90), "1:30");
  assert.equal(parseMmSs("3:00"), 180);
  assert.equal(parseMmSs("4.5"), 270);

  const parsed = parsePlanTextToSegments("4 x (3 min run / 1 min walk)");
  assert.ok(parsed);
  assert.equal(parsed.length, 8);
  assert.equal(summarizeSegmentsToPlanLine(parsed), "Repeat 4x: Run 3 min + Walk 1 min");
  assert.equal(segmentPhase(parsed[0]!), "work");
  assert.equal(parsed[1]!.kind, "walk");
  assert.equal(segmentPhase({ id: "rst", kind: "rest", plannedDurationSec: 60, plannedDistanceM: null, actualDurationSec: null, actualDistanceM: null, status: "unknown" }), "rest");
  assert.equal(segmentPhase({ id: "wu", kind: "other", label: "Warm-up", plannedDurationSec: 300, plannedDistanceM: null, actualDurationSec: null, actualDistanceM: null, status: "unknown" }), "warmup");
  assert.equal(segmentPhase({ id: "cd", kind: "other", label: "Cool-down", plannedDurationSec: 300, plannedDistanceM: null, actualDurationSec: null, actualDistanceM: null, status: "unknown" }), "cooldown");

  // Complete round 1
  const gid = parsed[0]!.groupId!;
  const afterRound1 = parsed.map((s) => (s.iteration === 1 ? { ...s, status: "completed" as const } : s));

  // Uncompleted-only pattern editing leaves round 1 locked
  const updated = updateGroupUncompletedPattern(afterRound1, gid, 0, { plannedDurationSec: 240 });
  assert.equal(updated.find((s) => s.iteration === 1 && s.kind === "run")!.plannedDurationSec, 180, "completed round stays 180s");
  assert.equal(updated.find((s) => s.iteration === 2 && s.kind === "run")!.plannedDurationSec, 240, "uncompleted round updates to 240s");

  // Increase & decrease floor: cannot remove logged round 1
  const plusOne = addGroupIteration(afterRound1, gid);
  assert.equal(plusOne.length, 10);
  let shrunk = afterRound1;
  for (let i = 0; i < 4; i++) {
    const res = removeLastUncompletedGroupIteration(shrunk, gid);
    shrunk = res.segments;
  }
  const round1Remains = shrunk.filter((s) => s.iteration === 1);
  assert.equal(round1Remains.length, 2, "completed round 1 is never removed by -");
  assert.equal(removeLastUncompletedGroupIteration(shrunk, gid).removed, false);

  // Move and duplicate ungrouped segment cleanly
  const flat = parsePlanTextToSegments("10 min warm-up, 20 min tempo, 5 min cool-down");
  assert.ok(flat);
  assert.equal(flat.length, 3);
  assert.equal(flat.every((s) => !s.groupId), true, "§6 flat plan has no groupId");
  const moved = moveSegmentOrGroup(flat, flat[2]!.id, -1);
  assert.deepEqual(moved.map((s) => s.id), [flat[0]!.id, flat[2]!.id, flat[1]!.id]);
  const duped = duplicateSegmentOrGroup(flat, flat[0]!.id);
  assert.equal(duped.length, 4);
});
