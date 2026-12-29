import assert from "node:assert/strict";
import test from "node:test";
import { buildDemoState } from "../app/domain/demo-session";
import { makeHyroxWorkout } from "../app/domain/hyrox";
import { cardioWeeks, monthSummary, summaryMonths } from "../app/domain/progress-overview";
import { defaultState, localDate, makeCardio, makeWorkout, type TrainingState } from "../app/domain/training-types";
import { activityRows, activityTotals, joinHyroxRuns } from "../app/domain/training-workflow";
import { weeklyCards } from "../app/domain/weekly-cards";
import { weeklyProgressSummary } from "../app/domain/weekly-summary";
import { yearCard } from "../app/domain/year-card";

const today = localDate();
function withHyrox(): TrainingState {
  const hyrox = makeHyroxWorkout("men_open");
  const done = { ...hyrox, date: today, status: "completed" as const, completedAt: new Date().toISOString(), hyrox: { ...hyrox.hyrox!, segments: hyrox.hyrox!.segments.map((segment) => ({ ...segment, splitMs: 300_000 })) }, cardio: hyrox.cardio.map((item) => ({ ...item, completed: true, actualDurationMin: 5, actualDistanceKm: item.plannedDistanceKm })) };
  const easy = { ...makeWorkout("lb", 90, "Easy run"), date: today, status: "completed" as const, completedAt: new Date().toISOString(), exercises: [], cardio: [{ ...makeCardio("run", "Easy run"), completed: true, actualDurationMin: 30, actualDistanceKm: 5 }] };
  return { ...defaultState(), workouts: [done, easy] };
}

test("v234: running inside HYROX counts in every running total, and only the running", () => {
  const state = withHyrox();
  assert.equal(weeklyProgressSummary(state, today).current.runKm, 13);
  const weeks = cardioWeeks(state, today);
  assert.deepEqual(weeks.map((item) => item.type), ["run"], "SkiErg, sled and row stay with the HYROX result");
  assert.equal(weeks[0]!.values.at(-1), 13);
  assert.ok(monthSummary(state, today.slice(0, 7), today).stats.some((item) => item.value === "13 km" && item.label === "run"));
  assert.ok(yearCard(state, Number(today.slice(0, 4)), today)!.tiles.some((item) => item.value === "13 km"));
  const run = weeklyCards({ ...state, settings: { ...state.settings, weeklyCards: ["run", "row", "circuit"] } });
  assert.deepEqual(run.map((card) => [card.id, card.empty]), [["run", false], ["row", true], ["circuit", true]]);
  assert.equal(run[0]!.value, "13 km");
  assert.ok(run[0]!.detail.startsWith("2 sessions"));
});

test("v234: one HYROX is one line in a list, with the same total", () => {
  const rows = activityRows(withHyrox(), "run"), listed = joinHyroxRuns(rows);
  assert.equal(rows.length, 9);
  assert.equal(listed.length, 2);
  assert.deepEqual({ km: activityTotals(listed).distance, min: activityTotals(listed).minutes }, { km: activityTotals(rows).distance, min: activityTotals(rows).minutes });
  assert.ok(listed.some((row) => row.activity.name === "HYROX runs" && row.activity.actualDistanceKm === 8));
});

test("v234: a HYROX stopped early counts only the runs that were finished", () => {
  const state = withHyrox();
  const hyrox = state.workouts[0]!;
  let kept = 0;
  hyrox.cardio = hyrox.cardio.map((item) => item.activityType === "run" && ++kept > 3 ? { ...item, completed: false, actualDurationMin: null, actualDistanceKm: null } : item);
  assert.equal(weeklyProgressSummary(state, today).current.runKm, 8);
});

test("v234: in the demo the months add up to the year card", () => {
  const demo = buildDemoState("2026-12-29");
  const km = (stats: Array<{ value: string; label: string }>) => stats.filter((item) => item.label.startsWith("run")).reduce((sum, item) => sum + Number.parseFloat(item.value), 0);
  const months = summaryMonths(demo, "2026-12-29").filter((month) => month.startsWith("2026")).reduce((sum, month) => sum + km(monthSummary(demo, month, "2026-12-29").stats), 0);
  assert.equal(Number(months.toFixed(1)), km(yearCard(demo, 2026, "2026-12-29")!.tiles));
});
