import assert from "node:assert/strict";
import test from "node:test";
import { bestLifts } from "../app/domain/best-lifts";
import { goalProgress } from "../app/domain/goal-progress";
import { liftSummary } from "../app/domain/progress-overview";
import { buildExerciseTrends, daysCoveredText } from "../app/domain/training-insights";
import { defaultState, makeCardio, makeExercise, makeSet, makeWorkout, type TrainingState, type WorkoutSession } from "../app/domain/training-types";

const TODAY = "2026-12-25";
const lift = (date: string, sets: Array<[string, number]>, name = "Barbell Bench Press"): WorkoutSession => {
  const exercise = { ...makeExercise("lb", 120, name), name, sets: sets.map(([actualReps, actualWeight]) => makeSet("lb", { actualReps, actualWeight, completed: true, loadType: "weighted", weightMode: "total" })) };
  return { ...makeWorkout("lb", 120, "Bench"), date, status: "completed", completedAt: `${date}T12:00:00.000Z`, exercises: [exercise], cardio: [], blockOrder: [{ type: "exercise", id: exercise.id }] };
};
const run = (km: number): WorkoutSession => ({ ...lift("2026-12-20", []), exercises: [], cardio: [{ ...makeCardio("run"), actualDistanceKm: km, actualDurationMin: 60, completed: true }] });
const log = (...workouts: WorkoutSession[]): TrainingState => ({ ...defaultState(), workouts });

test("a barbell lift done only for 11 or more reps still has a chart and a best", () => {
  const state = log(lift("2026-12-10", [["12", 135]]), lift("2026-12-20", [["12", 155]]));
  const [series, ...others] = buildExerciseTrends(state, TODAY);
  assert.equal(others.length, 0);
  assert.equal(series!.metric, "load");
  assert.equal(series!.name, "Barbell Bench Press · 11+ reps");
  assert.deepEqual(series!.points.map((point) => point.value), [135, 155]);
  assert.deepEqual(bestLifts(state, TODAY, 42).map((item) => item.best.setLabel), ["155 lb total × 12"]);
});

test("high-rep sets never change the estimated one rep max", () => {
  const state = log(lift("2026-12-10", [["5", 200], ["10", 150], ["11", 145]]));
  const series = buildExerciseTrends(state, TODAY);
  assert.deepEqual(series.map((item) => [item.metric, item.points.length]).sort(), [["e1rm", 1], ["load", 1]]);
  assert.equal(Math.round(series.find((item) => item.metric === "e1rm")!.points[0]!.value), 233);
  assert.equal(series.find((item) => item.metric === "load")!.points[0]!.value, 145);
});

test("a distance goal is reached only when covering the distance is the whole goal", () => {
  const state = log(run(10.4));
  for (const goal of ["Clean 10k prep block", "Stay injury free for my 10k", "Finish a 10k race in May", "Get in shape for a 10k"]) assert.equal(goalProgress(goal, state, TODAY), null, goal);
  for (const goal of ["Run 10k", "Run 10 km without stopping", "Finish my first 10k", "Be able to run 10 km by June 2027", "Run a 10k in 8 weeks"]) assert.equal(goalProgress(goal, state, TODAY)?.done, true, goal);
  assert.equal(goalProgress("Run a half marathon", state, TODAY)?.label, "Longest: 10.4 km");
  assert.equal(goalProgress("10k race under 65 minutes", state, TODAY), null, "10.4 km is not the same distance");
  assert.equal(goalProgress("10k race under 65 minutes", log(run(10)), TODAY)?.done, true);
});

test("a change names the days between its first and last result", () => {
  const state = log(lift("2026-12-13", [["5", 125]]), lift("2026-12-22", [["5", 185]]));
  assert.deepEqual(liftSummary(buildExerciseTrends(state, TODAY)[0]!, TODAY, "lb"), { change: "+70 lb", covers: "in 9 days", best: "185 lb × 5" });
  assert.equal(daysCoveredText([{ date: "2026-12-21" }, { date: "2026-12-22" }]), "in 1 day");
  assert.equal(daysCoveredText([{ date: "2026-12-21" }]), "");
});
