import assert from "node:assert/strict";
import test from "node:test";
import { cardioWeeks, fewestMuscles, liftSummary, monthSummary, summaryMonths, weekHeadline } from "../app/domain/progress-overview";
import { weeklyProgressSummary, weeklySessions, weekWindows } from "../app/domain/weekly-summary";
import { defaultState, makeCardio, makeWorkout, type CardioEntry, type WorkoutSession } from "../app/domain/training-types";

const TODAY = "2026-12-24"; // a Thursday
const lift = (date: string, weight = 100, reps = "5"): WorkoutSession => {
  const workout = makeWorkout("lb", 60);
  Object.assign(workout, { date, status: "completed", completedAt: `${date}T18:00:00.000Z`, cardio: [] });
  workout.exercises = workout.exercises.slice(0, 1);
  workout.exercises[0]!.name = "Barbell Bench Press";
  workout.exercises[0]!.sets = [{ ...workout.exercises[0]!.sets[0]!, completed: true, warmup: false, actualReps: reps, actualWeight: weight, weightMode: "total", loadType: "weighted" }];
  return workout;
};
const activity = (date: string, type: CardioEntry["activityType"], values: Partial<CardioEntry>): WorkoutSession => {
  const workout = makeWorkout("lb", 60);
  return Object.assign(workout, { date, status: "completed", exercises: [], cardio: [{ ...makeCardio(type), completed: true, ...values }] });
};

test("v180: weeks run Monday to Sunday, across a year and a clock change", () => {
  assert.deepEqual(weekWindows("2027-01-02", 2), [{ start: "2026-12-21", end: "2026-12-27" }, { start: "2026-12-28", end: "2027-01-03" }]);
  for (const today of ["2026-03-10", "2026-11-03", TODAY]) for (const week of weekWindows(today, 12)) {
    assert.equal(new Date(`${week.start}T12:00:00`).getDay(), 1);
    assert.equal(new Date(`${week.end}T12:00:00`).getDay(), 0);
  }
  const state = defaultState();
  state.workouts = [lift("2026-12-21"), lift("2026-12-20"), lift("2026-12-26"), { ...lift("2026-12-22"), status: "planned" }];
  assert.deepEqual(weeklySessions(state, TODAY, 3), [0, 1, 1], "plans and future dates do not count");
});

test("v180: the headline compares the same days of last week and says so", () => {
  const state = defaultState();
  assert.deepEqual(weekHeadline(weeklyProgressSummary(state, TODAY)), { title: "No workouts yet", note: "Finish one and your week shows up here" });
  state.workouts = [lift("2026-12-21"), lift("2026-12-18")]; // last Friday is later in the week than today
  assert.deepEqual(weekHeadline(weeklyProgressSummary(state, TODAY)), { title: "1 workout", note: "1 more than this time last week" });
  state.workouts = [lift("2026-12-14"), lift("2026-12-15")];
  assert.equal(weekHeadline(weeklyProgressSummary(state, TODAY)).note, "2 fewer than this time last week");
});

test("v180: a lift row shows its change and best, and never a change from one point", () => {
  const point = (date: string, value: number) => ({ date, value, setLabel: `${value} lb × 1`, effort: "" });
  const series = { key: "bench", name: "Bench", metric: "e1rm" as const, points: [point("2026-01-01", 300), point("2026-11-01", 200), point("2026-12-20", 214)] };
  assert.deepEqual(liftSummary(series, TODAY, "lb"), { change: "+14 lb", covers: "in 49 days", best: "300 lb × 1" });
  assert.equal(liftSummary({ ...series, points: series.points.slice(2) }, TODAY, "lb").change, null);
  assert.equal(liftSummary({ ...series, metric: "reps", points: [point("2026-12-01", 12), point("2026-12-20", 9)] }, TODAY, "lb").change, "−3 reps");
  assert.equal(liftSummary({ ...series, points: [point("2026-12-01", 200), point("2026-12-20", 200.2)] }, TODAY, "lb").change, "Steady");
});

test("v180: fewest muscles stays quiet when there is nothing to compare", () => {
  const entry = (muscle: "Chest" | "Lats" | "Quads" | "Calves", effectiveSets: number) => ({ muscle, effectiveSets, days: 1 });
  assert.deepEqual(fewestMuscles([entry("Chest", 0), entry("Lats", 0)]), []);
  assert.deepEqual(fewestMuscles([entry("Chest", 4), entry("Lats", 4), entry("Quads", 4), entry("Calves", 4)]), []);
  assert.deepEqual(fewestMuscles([entry("Chest", 4), entry("Lats", 9), entry("Quads", 3), entry("Calves", 0)]), ["Calves", "Quads", "Chest"]);
});

test("v180: cardio weeks use distance, metres, time or sessions, and admit what is missing", () => {
  const state = defaultState();
  state.workouts = [
    activity("2026-12-22", "run", { actualDistanceKm: 5, actualDurationMin: 30 }), activity("2026-12-15", "run", { actualDistanceKm: null, actualDurationMin: 20 }),
    activity("2026-12-22", "row", { actualDistanceKm: 2, actualDurationMin: 8 }),
    activity("2026-12-21", "mobility", { actualDurationMin: 10 }), activity("2026-12-22", "mobility", { actualDurationMin: 10 }), activity("2026-12-23", "mobility", { actualDurationMin: 10 }),
    activity("2026-12-25", "run", { actualDistanceKm: 99 }),
  ];
  const weeks = cardioWeeks(state, TODAY, 2);
  assert.deepEqual(weeks.map(({ type, measure, values }) => ({ type, measure, values })), [
    { type: "run", measure: "km", values: [0, 5] }, { type: "row", measure: "m", values: [0, 2000] }, { type: "mobility", measure: "min", values: [0, 30] },
  ]);
  assert.equal(weeks[0]!.incomplete, true);
  assert.deepEqual(cardioWeeks(defaultState(), TODAY), []);
});

test("v180: the month page counts finished work only and starts the grid on the right day", () => {
  const state = defaultState();
  state.workouts = [lift("2026-11-30", 90), lift("2026-12-01", 100), lift("2026-12-01", 100, "4"), lift("2026-12-20", 110), activity("2026-12-02", "run", { actualDistanceKm: 5.25 }), lift("2026-12-28", 500), { ...lift("2026-12-05"), status: "skipped" }];
  const month = monthSummary(state, "2026-12", TODAY);
  assert.equal(month.workouts, 4);
  assert.deepEqual(month.days, [1, 2, 20]);
  assert.equal(month.offset, 1, "December 2026 starts on a Tuesday");
  assert.equal(month.daysInMonth, 31);
  assert.deepEqual(month.stats, [{ value: "1,450 lb", label: "lifted" }, { value: "5.3 km", label: "run" }, { value: "3", label: "working sets" }, { value: "1", label: "lift with a new best" }]);
  assert.deepEqual(month.moment, { label: "Latest best", text: "Barbell Bench Press 110 lb × 5" });
  assert.deepEqual(summaryMonths(state, TODAY), ["2026-12", "2026-11"]);
  assert.equal(monthSummary(state, "2028-02", "2028-02-10").daysInMonth, 29);
  const empty = monthSummary(defaultState(), "2026-12", TODAY);
  assert.deepEqual([empty.workouts, empty.days, empty.stats, empty.moment], [0, [], [], null]);
});
