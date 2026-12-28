import assert from "node:assert/strict";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import test from "node:test";
import { defaultState, makeExercise, makeSet, makeWorkout, type WorkoutSession } from "../app/domain/training-types";
import { addSamplePlan, exampleSetupState, starterRemovable } from "../app/views/starter-plan";
import { YearMap } from "../app/views/year-map";

const done = (date: string): WorkoutSession => {
  const set = makeSet("lb", { plannedReps: "5", plannedWeight: 100, actualReps: "5", actualWeight: 100, completed: true });
  return { ...makeWorkout("lb", 90, "Gym"), date, status: "completed", completedAt: `${date}T10:00:00.000Z`, exercises: [{ ...makeExercise("lb", 90, "Back Squat"), sets: [set] }], cardio: [] };
};

test("v224: the starter card leaves Today once the starter workout is gone and real training is logged", () => {
  const setup = exampleSetupState(defaultState());
  setup.workouts = [];
  assert.equal(starterRemovable(setup), true, "nothing logged yet: the setup can still be undone");
  assert.equal(starterRemovable({ ...setup, workouts: [done("2026-12-20")] }), false, "nothing left to remove");
  const withPlan = addSamplePlan(setup);
  assert.equal(starterRemovable({ ...withPlan, workouts: [...withPlan.workouts, done("2026-12-20")] }), true, "an unused starter workout can still go");
});

test("v224: the year map opens on the last year with training", () => {
  const year = (dates: string[], today: string) => /<h2 id="year-title">(\d+)</.exec(renderToStaticMarkup(createElement(YearMap, { state: { ...defaultState(), workouts: dates.map(done) }, today, onPickMonth: () => {} })))?.[1];
  assert.equal(year(["2026-12-20"], "2027-01-01"), "2026", "not an empty new year");
  assert.equal(year(["2026-12-20", "2027-01-02"], "2027-01-03"), "2027");
  assert.equal(year(["2026-12-20"], "2026-12-28"), "2026");
  assert.equal(year([], "2027-01-01"), undefined);
});
