import assert from "node:assert/strict";
import test from "node:test";

import { activityPlanLine, exercisePlanLine, planNames } from "../app/domain/plan-lines";
import { makeActivityEffort } from "../app/domain/activity-logging";
import { makeCardio, makeSet, type TrainingSet } from "../app/domain/training-types";

const sets = (...items: Partial<TrainingSet>[]) => ({ sets: items.map((item) => makeSet("lb", { loadType: item.plannedWeight == null ? "unrecorded" : "weighted", ...item })) });
const bench = { plannedReps: "8", plannedWeight: 135 };

test("v190: matching sets read as one line, with the effort range", () => {
  const plan = sets({ ...bench, plannedRpe: "7" }, { ...bench, plannedRpe: "8" }, { ...bench, plannedRpe: "8" });
  assert.equal(exercisePlanLine(plan), "3 × 8 · 135 lb · RPE 7–8");
  assert.equal(exercisePlanLine(plan, { short: true }), "3 × 8 · 135 lb");
  assert.equal(exercisePlanLine(sets({ ...bench, plannedRpe: "7" }, bench)), "2 × 8 · 135 lb", "a target on only some sets is never spread over all of them");
});

test("v190: different sets are never flattened into one that was not planned", () => {
  const two = sets({ plannedReps: "10", plannedWeight: 115 }, { plannedReps: "10", plannedWeight: 115 }, { plannedReps: "8", plannedWeight: 125 });
  assert.equal(exercisePlanLine(two), "2 × 10 · 115 lb, 1 × 8 · 125 lb");
  assert.equal(exercisePlanLine(two, { short: true }), "3 sets · 115–125 lb");
  const mixed = sets({ plannedReps: "5", plannedWeight: 100 }, { plannedReps: "4", loadType: "bodyweight" }, { plannedReps: "3", plannedWeight: 120 });
  assert.equal(exercisePlanLine(mixed), "3 sets", "no weight range when one set has no weight");
  assert.equal(exercisePlanLine(sets({ plannedReps: "5", plannedWeight: 100 }, { plannedReps: "4", plannedWeight: 50, weightMode: "per_hand" }, { plannedReps: "3", plannedWeight: 120 })), "3 sets", "per hand and total are not one range");
});

test("v190: warm-ups, holds, dumbbells, added weight and blanks say what they are", () => {
  assert.equal(exercisePlanLine(sets({ warmup: true, plannedReps: "10", plannedWeight: 45 }, bench, bench)), "2 × 8 · 135 lb · 1 warm-up");
  assert.equal(exercisePlanLine(sets({ plannedReps: "45 sec", loadType: "bodyweight" }, { plannedReps: "45 sec", loadType: "bodyweight" })), "2 × 45 sec");
  assert.equal(exercisePlanLine(sets({ plannedReps: "10", plannedWeight: 50, weightMode: "per_hand" })), "1 × 10 · 50 lb each");
  assert.equal(exercisePlanLine(sets({ plannedReps: "6", plannedWeight: 25, loadType: "bodyweight", weightMode: "added" })), "1 × 6 · +25 lb");
  assert.equal(exercisePlanLine(sets({ plannedReps: "", plannedWeight: null }, { plannedReps: "", plannedWeight: null })), "2 sets");
  assert.equal(exercisePlanLine({ sets: [] }), "No sets yet");
  assert.match(exercisePlanLine(sets(bench, { ...bench, plannedDropSet: true })), /drop set/);
});

test("v190: activities and days are named, not counted", () => {
  const sled = makeCardio("force", "Sled Push");
  sled.efforts = [1, 2, 3].map(() => ({ ...makeActivityEffort(), plannedDistanceM: 20, plannedLoad: 90 }));
  assert.equal(activityPlanLine(sled), "3 × 20 m · 90 lb");
  assert.equal(activityPlanLine({ ...sled, plannedDistanceKm: 0.06, plannedDurationMin: 12 }), "3 × 20 m · 90 lb · 12 min", "the total distance is not repeated");
  const run = { ...makeCardio("run", "Easy Run"), plannedDurationMin: 20, intensity: "easy" };
  assert.equal(activityPlanLine(run), "20 min · easy");
  assert.equal(activityPlanLine(run, { short: true }), "20 min");
  assert.equal(planNames(["Squat", "Romanian Deadlift", "Lunge", "Calf Raise"]), "Squat, Romanian Deadlift, Lunge +1");
  assert.equal(planNames(["Squat", " "]), "Squat");
  assert.equal(planNames([]), "");
});
