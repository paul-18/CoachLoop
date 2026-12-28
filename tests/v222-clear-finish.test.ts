import assert from "node:assert/strict";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { activityPlanLine } from "../app/domain/plan-lines";
import { workoutDisplayTitle } from "../app/domain/progress-trends";
import { makeCardio, makeExercise, makeSet, makeWorkout, type CardioEntry, type WorkoutSession } from "../app/domain/training-types";
import { heaviestSoFar, oddWeights, withFixedWeight } from "../app/domain/weight-check";
import { SessionReceiptCard } from "../app/views/session-receipt";
import { historyLine } from "../app/views/shared";

const lift = (name: string, weight: number, done = true, unit: "lb" | "kg" = "lb") => ({ ...makeExercise(unit, 90, name), sets: [makeSet(unit, { plannedReps: "5", plannedWeight: null, actualReps: "5", actualWeight: weight, loadType: "weighted", weightMode: "total", completed: done })] });
const activity = (type: CardioEntry["activityType"], name: string, minutes: number, km: number | null = null): CardioEntry => ({ ...makeCardio(type), name, completed: true, actualDurationMin: minutes, actualDistanceKm: km });
const finished = (exercises: WorkoutSession["exercises"], cardio: CardioEntry[] = [], name = "Training session"): WorkoutSession => ({ ...makeWorkout("lb", 90, name), status: "completed", completedAt: "2026-12-28T12:00:00.000Z", exercises, cardio });
const mixed = () => finished([lift("Bench Press", 175), lift("Lat Pulldown", 100, false)], [activity("run", "Run", 14, 2.5), activity("yoga", "Yoga", 20)]);

test("v222: a finished workout is named after what was done", () => {
  assert.equal(workoutDisplayTitle(mixed()), "Bench Press, Run & Yoga");
  assert.equal(workoutDisplayTitle(finished([lift("Squat", 200), lift("Row", 100), lift("Curl", 50)])), "Squat & Row");
  assert.equal(workoutDisplayTitle({ ...mixed(), name: "My day" }), "My day");
  assert.equal(workoutDisplayTitle({ ...finished([lift("Squat", 200, false), lift("Row", 100, false)]), status: "active" }), "Squat & Row", "not finished: the plan names it");
});

test("v222: yoga's minutes never sit behind a run's distance", () => {
  assert.equal(historyLine(mixed()), "1 exercise · 1 set · 34 min");
  assert.equal(historyLine(finished([], [activity("run", "Run", 14, 2.5)])), "2.5 km · 14 min");
  const html = renderToStaticMarkup(createElement(SessionReceiptCard, { receipt: { workout: mixed(), unit: "lb", prCount: 0, streakWeeks: 0 }, onDismiss: () => {} }));
  assert.match(html, /<span>Run<\/span><b>2\.5 km · 14 min<\/b>/);
  assert.match(html, /<span>Yoga<\/span><b>20 min<\/b>/);
  assert.doesNotMatch(html, /Streak|Cardio/, "no streak of 0 weeks");
});

test("v222: sleds, rows and swims are shown in metres", () => {
  assert.equal(activityPlanLine({ ...makeCardio("force"), plannedDistanceKm: 0.05 }), "50 m");
  assert.equal(activityPlanLine({ ...makeCardio("row"), plannedDistanceKm: 2 }), "2,000 m");
  assert.equal(activityPlanLine({ ...makeCardio("run"), plannedDistanceKm: 5 }), "5 km");
  assert.equal(historyLine(finished([], [activity("swim", "Swim", 20, 0.8)])), "800 m · 20 min");
});

test("v222: a slipped digit is asked about, real progress is not", () => {
  const best = heaviestSoFar([finished([lift("Bench Press", 175)]), finished([lift("Lateral Raise", 10)])], {});
  const [odd] = oddWeights([lift("Bench Press", 1750)], best, {});
  assert.equal(odd?.best, 175);
  assert.equal(odd?.fix, 175);
  assert.equal(withFixedWeight(lift("Bench Press", 1750), odd!).sets[0]!.actualWeight, 175);
  assert.deepEqual(oddWeights([lift("Bench Press", 1750)].map((item) => ({ ...item, id: odd!.exerciseId })), best, {}, new Set([odd!.key])), [], "asked once");
  assert.deepEqual(oddWeights([lift("Bench Press", 225), lift("Lateral Raise", 35), lift("New Lift", 900)], best, {}), []);
  assert.equal(oddWeights([lift("Bench Press", 80, true, "kg")], best, {}).length, 0, "kg is compared as kg");
  const planned = lift("Bench Press", 600);
  planned.sets[0]!.plannedWeight = 600;
  assert.deepEqual(oddWeights([planned], best, {}), [], "a planned weight is not a slip");
});
