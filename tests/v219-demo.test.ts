import assert from "node:assert/strict";
import test from "node:test";
import { performedDistance, performedDuration } from "../app/domain/completion";
import { buildDemoState } from "../app/domain/demo-session";
import { goalProgress } from "../app/domain/goal-progress";
import { skipReasonText } from "../app/domain/skip-reasons";
import { buildExerciseTrends } from "../app/domain/training-insights";
import { trainingWeekStreak } from "../app/domain/training-streak";
import { validatedState } from "../app/persistence/training-validation";

const day = (offset: number) => new Date(Date.UTC(2026, 11, 21 + offset)).toISOString().slice(0, 10);

test("v219: the demo's goals are at different stages, on any day it is opened", () => {
  for (let offset = 0; offset < 7; offset += 1) {
    const today = day(offset), state = validatedState(buildDemoState(today));
    const goals = state.goals.map((goal) => goalProgress(goal, state, today));
    assert.ok(goals.every(Boolean), "every goal can be measured");
    assert.equal(goals.filter((goal) => goal!.done).length, 1);
    assert.ok(new Set(goals.map((goal) => goal!.percent)).size === goals.length);
    assert.ok(trainingWeekStreak(state, today).weeks >= 4, `${today}: ${trainingWeekStreak(state, today).weeks} weeks`);
  }
});

test("v219: the demo gets stronger slowly", () => {
  const today = day(0), trends = buildExerciseTrends(validatedState(buildDemoState(today)), today);
  for (const name of ["Barbell Bench Press", "Back Squat", "Barbell Deadlift", "Pull-Up"]) {
    const points = trends.find((series) => series.name === name)!.points.map((point) => point.value);
    assert.ok(points.length >= 5, name);
    points.slice(1).forEach((value, index) => assert.ok(value >= points[index]! && value <= points[index]! * 1.25, `${name}: ${points.join(", ")}`));
  }
});

test("v219: the demo's numbers add up", () => {
  const today = day(0), state = buildDemoState(today);
  const tempo = state.workouts.find((workout) => workout.name === "Tempo interval run")!.cardio[0]!;
  assert.equal(tempo.segments!.reduce((sum, item) => sum + (item.plannedDurationSec ?? 0), 0) / 60, tempo.actualDurationMin);
  // The tests and the runs of the same day tell the same story.
  const trials = state.workouts.filter((workout) => workout.name === "5K time trial").map((workout) => ({ date: workout.date, minutes: performedDuration(workout.cardio[0]!)!, km: performedDistance(workout.cardio[0]!) }));
  const attempts = state.benchmarks!.find((item) => item.name === "5K Run")!.attempts!;
  for (const trial of trials) {
    const [minutes, seconds] = attempts.find((attempt) => attempt.date === trial.date)!.result.split(":").map(Number);
    assert.equal(trial.km, 5);
    assert.equal(trial.minutes.toFixed(2), (minutes! + seconds! / 60).toFixed(2));
  }
  for (const workout of state.workouts.filter((item) => item.status === "completed")) {
    const minutes = (Date.parse(workout.completedAt!) - Date.parse(workout.startedAt!)) / 60_000;
    assert.ok(minutes >= 20 && minutes <= 120, `${workout.name}: ${minutes} min`);
  }
  assert.equal(skipReasonText(state.workouts.find((workout) => workout.status === "skipped")!.skipReason), "Plans changed: travel day");
  assert.doesNotMatch(JSON.stringify(state), /\b(?:spring|summer|autumn|winter)\b/i);
});
