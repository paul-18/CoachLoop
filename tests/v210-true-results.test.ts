import assert from "node:assert/strict";
import test from "node:test";
import { completeActivity, parsePlanTextToSegments, totalsWhenDone } from "../app/domain/activity-segments";
import { completeActivityEffort } from "../app/domain/activity-logging";
import { markTypedActivitiesComplete } from "../app/domain/completion";
import { goalProgress } from "../app/domain/goal-progress";
import { defaultState, makeBlankWorkout, makeCardio, makeSet, type CardioEntry, type WorkoutSession } from "../app/domain/training-types";
import { buildQuickTrainingExtract, workoutToText } from "../app/interchange/coach-export";
import { parseFitlog, workoutToFitlogV3 } from "../app/interchange/fitlog";

const run = (changes: Partial<CardioEntry> = {}): CardioEntry => ({ ...makeCardio("run", "Easy run"), plannedDurationMin: 30, plannedDistanceKm: 5, ...changes });
const session = (activity: CardioEntry, changes: Partial<WorkoutSession> = {}): WorkoutSession => ({
  ...makeBlankWorkout("lb", 60), name: "Run day", date: "2026-12-26", status: "completed", source: "fitlog", completedAt: "2026-12-26T10:00:00.000Z",
  exercises: [], cardio: [activity], blockOrder: [{ type: "activity", id: activity.id }], ...changes,
});
const totals = (activity: CardioEntry) => [activity.actualDurationMin, activity.actualDistanceKm];

test("v210: the complete button never saves a distance or time that was not typed", () => {
  assert.deepEqual(totals(completeActivity(run({ actualDurationMin: 20 }))), [20, null]);
  assert.deepEqual(totals(completeActivity(run({ actualDistanceKm: 4 }))), [null, 4]);
  assert.deepEqual(totals(completeActivity(run({ actualDurationMin: 20, actualDistanceKm: 4 }))), [20, 4]);
  const asPlanned = completeActivity(run());
  assert.deepEqual([...totals(asPlanned), asPlanned.completedAsPlanned], [30, 5, true], "nothing typed still means done as planned");
  assert.equal(completeActivity(run({ actualDurationMin: 20 })).completedAsPlanned, false);
});

test("v210: finishing the workout follows the same rule", () => {
  const finish = (activity: CardioEntry) => totals(markTypedActivitiesComplete(session(activity, { status: "active", completedAt: null }), [activity.id]).cardio[0]!);
  assert.deepEqual(finish(run({ actualDurationMin: 20 })), [20, null]);
  assert.deepEqual(finish(run({ actualDistanceKm: 4 })), [null, 4]);
  assert.deepEqual(finish(run()), [30, 5]);
});

test("v210: a session total typed over intervals leaves the other total blank", () => {
  const segments = parsePlanTextToSegments("3 x (3 min run / 1 min walk)")!;
  assert.ok(segments.length);
  assert.deepEqual(totals(completeActivity(run({ segments, actualDurationMin: 14 }))), [14, null]);
});

test("v210: timed or skipped intervals never save the planned total distance", () => {
  const plan = parsePlanTextToSegments("3 x (3 min run / 1 min walk)")!;
  const timed = plan.map((segment) => ({ ...segment, status: "modified" as const, actualDurationSec: 100 }));
  const skipped = plan.map((segment, index) => index < 2 ? segment : { ...segment, status: "skipped" as const });
  for (const segments of [timed, skipped]) assert.deepEqual(totals(completeActivity(run({ segments }))), [null, null]);
  const typed = plan.map((segment) => ({ ...segment, actualDurationSec: 100 }));
  const open = run({ segments: typed });
  assert.deepEqual(totals(markTypedActivitiesComplete(session(open, { status: "active", completedAt: null }), [open.id]).cardio[0]!), [null, null]);
  assert.deepEqual(totals(completeActivity(run({ segments: plan }))), [30, 5], "every interval done as planned keeps the planned totals");
});

test("v210: a copy of a finished workout does not add the planned number back", () => {
  const text = workoutToFitlogV3(session(run({ actualDurationMin: 20, completed: true })));
  assert.match(text, /DURATION\|20/);
  assert.doesNotMatch(text, /DISTANCE\|/);
  const back = parseFitlog(text, "lb", {}).cardio[0]!;
  assert.deepEqual([back.plannedDurationMin, back.plannedDistanceKm], [20, null]);
  assert.match(workoutToFitlogV3(session(run({ completed: true, completedAsPlanned: true, actualDurationMin: 30, actualDistanceKm: 5 }))), /DISTANCE\|5/);
});

test("v210: a goal is not reached by a distance that was only planned", () => {
  const reached = (activity: CardioEntry) => Boolean(goalProgress("Run 5 km under 25 minutes", { ...defaultState(), workouts: [session(activity)] }, "2026-12-26")?.done);
  assert.equal(reached(completeActivity(run({ actualDurationMin: 20 }))), false);
  assert.equal(reached(completeActivity(run({ actualDurationMin: 20, actualDistanceKm: 5 }))), true);
});

test("v210: a sled set still fills in what was planned, like a lift", () => {
  const effort = { id: "e", plannedDistanceM: 20, actualDistanceM: null, plannedDurationSec: null, actualDurationSec: null, plannedLoad: 90, actualLoad: 110, completed: false };
  assert.deepEqual([completeActivityEffort(effort).actualDistanceM, completeActivityEffort(effort).actualLoad], [20, 110]);
});

test("v210: the button can show what will be saved", () => {
  assert.deepEqual(totalsWhenDone(run({ actualDurationMin: 20 })), { actualDurationMin: 20, actualDistanceKm: null });
  assert.deepEqual(totalsWhenDone(run()), { actualDurationMin: 30, actualDistanceKm: 5 });
});

test("v210: the AI is told what was typed in an activity that was not ticked off", () => {
  const text = workoutToText(session(run({ actualDurationMin: 20 })));
  assert.match(text, /- PARTLY DONE, not marked complete: 20 min; planned 30 min · 5 km/);
  assert.doesNotMatch(text, /NOT COMPLETED/);
  assert.match(workoutToText(session(run())), /- NOT COMPLETED: 30 min · 5 km/);
  assert.match(workoutToText(session(run(), { status: "planned", completedAt: null })), /- PLANNED: 30 min · 5 km/);
  assert.match(workoutToText(session(run({ skipped: true, actualDurationMin: 20 }))), /- SKIPPED/);
});

test("v210: the AI is told what was typed in one set or interval that was not ticked off", () => {
  const segments = parsePlanTextToSegments("2 x (3 min run / 1 min walk)")!.map((segment, index) => index ? segment : { ...segment, actualDurationSec: 150 });
  assert.match(workoutToText(session(run({ segments }))), /RUN · UNKNOWN · typed but not ticked: 2\.5 min/);
  const effort = (id: string, changes = {}) => ({ id, plannedDistanceM: 20, actualDistanceM: null, plannedDurationSec: null, actualDurationSec: null, plannedLoad: 90, actualLoad: null, completed: false, ...changes });
  const sled = { ...makeCardio("force", "Sled push"), loggingStyle: "efforts" as const, efforts: [effort("a", { completed: true, actualDistanceM: 20, actualLoad: 90 }), effort("b", { actualLoad: 110 })] };
  const text = workoutToText(session(sled));
  assert.match(text, /Effort 1: 20 m · 90 lb/);
  assert.match(text, /Effort 2: NOT COMPLETED; typed but not ticked: 110 lb/);
  const blank = makeBlankWorkout("lb", 60);
  const bench = { ...blank.exercises[0]!, name: "Bench Press", sets: [
    makeSet("lb", { plannedReps: "8", plannedWeight: 135, actualReps: "6", actualWeight: 145, loadType: "weighted" }),
    makeSet("lb", { plannedReps: "8", plannedWeight: 135, loadType: "weighted" }),
  ] };
  const lifted = workoutToText({ ...blank, status: "completed", source: "fitlog", date: "2026-12-26", exercises: [bench], cardio: [], blockOrder: [{ type: "exercise", id: bench.id }] });
  assert.match(lifted, /Set 1: NOT COMPLETED \(planned 135 lb total × 8\); typed but not ticked: 145 lb total × 6/);
  assert.match(lifted, /Set 2: NOT COMPLETED \(planned 135 lb total × 8\)$/m);
});

test("v210: a finished activity that differed from the plan shows the plan too", () => {
  const changed = session(run({ actualDurationMin: 20, completed: true }));
  assert.match(workoutToText(changed), /- Duration: 20 min\n(?:.*\n)*- Planned: 30 min · 5 km/);
  assert.doesNotMatch(workoutToText(changed, false), /Planned:/);
  assert.doesNotMatch(workoutToText(session(completeActivity(run()))), /Planned:/);
  assert.match(workoutToText({ ...changed, source: "repeat" }), /- Target: 30 min · 5 km/, "numbers from last time are not called a plan");
  assert.doesNotMatch(workoutToText(session(run({ plannedDistanceKm: null, actualDurationMin: 30, actualDistanceKm: 6, completed: true }))), /Planned:/, "a distance nobody planned is not a change");
  const state = { ...defaultState(), workouts: [changed] };
  assert.doesNotMatch(buildQuickTrainingExtract(state, "last"), /Planned:/);
});
