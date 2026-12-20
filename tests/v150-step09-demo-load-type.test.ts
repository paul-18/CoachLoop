import assert from "node:assert/strict";
import test from "node:test";

import { completedSetValues } from "../app/domain/completion";
import { buildDemoState } from "../app/domain/demo-session";
import { makeSet, makeWorkout } from "../app/domain/training-types";
import { workoutLiftingVolume } from "../app/domain/training-metrics";
import { parseFitlogWithRecovery } from "../app/interchange/fitlog";

test("UX-04: demo planned bench (185x5) and squat (205x6) record lifting volume identically to FITLOG (135x5), while bodyweight stays 0", () => {
  const demo = buildDemoState("2026-12-19");

  const todayPlan = demo.workouts.find((w) => w.name === "Upper Power · Today");
  assert.ok(todayPlan);
  const bench = todayPlan.exercises.find((e) => e.name === "Barbell Bench Press");
  assert.ok(bench);
  const benchSet = bench.sets[1]!; // 185 lb x 5 working set
  assert.equal(benchSet.loadType, "weighted");
  const completedBench = { ...benchSet, ...completedSetValues(benchSet), completed: true };
  const benchWorkout = { ...makeWorkout("lb", 90, "Bench Check"), cardio: [], exercises: [{ ...bench, sets: [completedBench] }] };
  assert.equal(workoutLiftingVolume(benchWorkout, "lb").volume, 925);

  const upcomingPlan = demo.workouts.find((w) => w.name === "Lower Hypertrophy & Carry");
  assert.ok(upcomingPlan);
  const squat = upcomingPlan.exercises.find((e) => e.name === "Back Squat");
  assert.ok(squat);
  const squatSet = squat.sets[0]!; // 205 lb x 6
  assert.equal(squatSet.loadType, "weighted");
  const completedSquat = { ...squatSet, ...completedSetValues(squatSet), completed: true };
  const squatWorkout = { ...makeWorkout("lb", 90, "Squat Check"), cardio: [], exercises: [{ ...squat, sets: [completedSquat] }] };
  assert.equal(workoutLiftingVolume(squatWorkout, "lb").volume, 1230);

  // Imported FITLOG baseline
  const fitlog = parseFitlogWithRecovery(`[FITLOG:3]\nWORKOUT|Fitlog|2026-12-19\nEXERCISE|Bench\nSET|5|135 lb total|\n[/FITLOG]`, "lb");
  const fitSet = fitlog.exercises[0]!.sets[0]!;
  const completedFit = { ...fitSet, ...completedSetValues(fitSet), completed: true };
  const fitWorkout = { ...fitlog, cardio: [], exercises: [{ ...fitlog.exercises[0]!, sets: [completedFit] }] };
  assert.equal(workoutLiftingVolume(fitWorkout, "lb").volume, 675);

  // Bodyweight set remains 0 volume
  const bwSet = makeSet("lb", { loadType: "bodyweight", plannedReps: "8", actualReps: "8", actualWeight: null });
  const bwWorkout = { ...makeWorkout("lb", 90, "BW Check"), cardio: [], exercises: [{ ...makeWorkout("lb", 90).exercises[0]!, sets: [{ ...bwSet, completed: true }] }] };
  assert.equal(workoutLiftingVolume(bwWorkout, "lb").volume, 0);
});
