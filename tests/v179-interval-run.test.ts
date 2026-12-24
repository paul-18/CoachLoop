import assert from "node:assert/strict";
import test from "node:test";
import { AWAY_LIMIT_MS, DEFAULT_RECIPE, advanceRun, buildRecipe, clockElapsed, clockTotal, comparableLaps, currentInterval, lapHeadline, parseClock, pauseClock, resumeClock, roundOf, runPhase, secondsLeft, startClock, stepBack, tapDone } from "../app/domain/interval-run";
import { completeActivity } from "../app/domain/activity-segments";
import type { ActivitySegment, CardioEntry } from "../app/domain/training-types";

const T = 1_800_000_000_000;
const seg = (id: string, plannedDurationSec: number | null, plannedDistanceM: number | null = null, extra: Partial<ActivitySegment> = {}): ActivitySegment =>
  ({ id, kind: "run", plannedDurationSec, plannedDistanceM, actualDurationSec: null, actualDistanceM: null, status: "unknown", ...extra });

test("v179: a timed interval moves on by itself and its extra time counts for the next one", () => {
  const list = [seg("a", 60), seg("b", null, 400), seg("c", 60)];
  const step = advanceRun(list, startClock("a", T), T + 75_000);
  assert.equal(step.advanced, 1);
  assert.equal(step.segments[0]!.status, "completed");
  assert.equal(step.clock.segmentId, "b");
  assert.equal(clockElapsed(step.clock, T + 75_000), 15_000);
  assert.equal(clockTotal(step.clock, T + 75_000), 75_000);
  assert.equal(list[0]!.status, "unknown", "the input is not changed");
});

test("v179: a distance waits for a tap, and the last interval never finishes by itself", () => {
  const distance = [seg("a", null, 400), seg("b", 60)];
  assert.equal(advanceRun(distance, startClock("a", T), T + 900_000).advanced, 0);
  const last = [seg("a", 60)];
  const step = advanceRun(last, startClock("a", T), T + 600_000);
  assert.equal(step.advanced, 0);
  assert.equal(step.segments[0]!.status, "unknown");
  assert.equal(tapDone(last, step.clock, T + 600_000).segments[0]!.status, "completed");
});

test("v179: a locked phone catches up through several timed intervals", () => {
  const list = [seg("a", 60), seg("b", 30), seg("c", 60), seg("d", 60)];
  const step = advanceRun(list, startClock("a", T), T + 100_000);
  assert.equal(step.advanced, 2);
  assert.equal(step.clock.segmentId, "c");
  assert.equal(clockElapsed(step.clock, T + 100_000), 10_000);
});

test("v179: a run left alone for hours is paused, not counted", () => {
  const list = [seg("a", 60), seg("b", 60), seg("c", 60)];
  const seen = { ...startClock("a", T), seenAt: T + 20_000 };
  const step = advanceRun(list, seen, T + 7 * 3_600_000);
  assert.equal(step.wentAway, true);
  assert.equal(step.advanced, 0);
  assert.equal(step.clock.runningSince, null);
  assert.equal(clockElapsed(step.clock, T + 9e9), 20_000);
  // A long interval may run its whole length with the phone in a pocket.
  const long = [seg("a", 3600), seg("b", 60)];
  assert.equal(advanceRun(long, startClock("a", T), T + 3600_000 + AWAY_LIMIT_MS - 1).wentAway, false);
});

test("v179: Done records the measured time and never calls it planned", () => {
  const list = [seg("a", null, 400), seg("b", 90, null, { kind: "rest" }), seg("c", 60)];
  const first = tapDone(list, startClock("a", T), T + 98_400);
  assert.deepEqual([first.segments[0]!.status, first.segments[0]!.actualDurationSec, first.segments[0]!.actualDistanceM], ["modified", 98, 400]);
  assert.equal(first.clock!.segmentId, "b");
  const early = tapDone(first.segments, first.clock!, T + 98_400 + 40_000);
  assert.deepEqual([early.segments[1]!.status, early.segments[1]!.actualDurationSec], ["modified", 40]);
  const skipped = tapDone(first.segments, first.clock!, T + 98_400 + 1_000);
  assert.equal(skipped.segments[1]!.status, "skipped", "a rest skipped at once was not rested");
  const quick = tapDone(list, startClock("a", T), T + 800);
  assert.deepEqual([quick.segments[0]!.status, quick.segments[0]!.actualDurationSec], ["completed", null], "a quick tap is logging, not a one-second lap");
});

test("v179: a result typed by hand is kept", () => {
  const list = [seg("a", null, 400, { actualDistanceM: 380 }), seg("b", 60)];
  const next = tapDone(list, startClock("a", T), T + 98_000);
  assert.deepEqual([next.segments[0]!.actualDistanceM, next.segments[0]!.actualDurationSec], [380, null]);
});

test("v179: back opens the interval again and its time carries on", () => {
  const list = [seg("a", null, 400), seg("b", 90)];
  const done = tapDone(list, startClock("a", T), T + 60_000);
  const back = stepBack(done.segments, done.clock!, T + 63_000)!;
  assert.deepEqual([back.segments[0]!.status, back.segments[0]!.actualDurationSec, back.segments[0]!.actualDistanceM], ["unknown", null, null]);
  assert.equal(clockElapsed(back.clock, T + 63_000), 63_000);
  assert.equal(clockTotal(back.clock, T + 63_000), 63_000);
  assert.equal(stepBack(list, startClock("a", T), T + 1), null);
  // A timed interval that ran out starts over instead of ending again at once.
  const timed = [seg("a", 60), seg("b", null, 400)];
  const moved = advanceRun(timed, startClock("a", T), T + 61_000);
  const again = stepBack(moved.segments, moved.clock, T + 65_000)!;
  assert.equal(clockElapsed(again.clock, T + 65_000), 0);
  assert.equal(clockTotal(again.clock, T + 65_000), 65_000);
  assert.equal(advanceRun(again.segments, again.clock, T + 65_200).advanced, 0);
});

test("v179: pause holds the clock and resume carries on", () => {
  const paused = pauseClock(startClock("a", T), T + 10_000);
  assert.equal(clockElapsed(paused, T + 999_000), 10_000);
  assert.equal(advanceRun([seg("a", 20), seg("b", 5)], paused, T + 9e8).advanced, 0);
  assert.equal(clockElapsed(resumeClock(paused, T + 100_000), T + 105_000), 15_000);
});

test("v179: an interval finished elsewhere moves the clock on without losing the total", () => {
  const list = [seg("a", null, 400, { status: "completed" }), seg("b", null, 400)];
  const step = advanceRun(list, startClock("a", T), T + 50_000);
  assert.equal(step.clock.segmentId, "b");
  assert.equal(clockElapsed(step.clock, T + 50_000), 0);
  assert.equal(clockTotal(step.clock, T + 50_000), 50_000);
});

test("v179: a damaged saved clock is ignored", () => {
  for (const text of [null, "", "{", "null", "[]", "{}", '{"segmentId":1}', '{"segmentId":"a","heldMs":-1,"earlierMs":0,"seenAt":1,"runningSince":null}', '{"segmentId":"a","heldMs":0,"earlierMs":0,"seenAt":1,"runningSince":"x"}']) assert.equal(parseClock(text), null);
  const clock = startClock("a", T);
  assert.deepEqual(parseClock(JSON.stringify(clock)), clock);
});

test("v179: time left is only shown when it can be known", () => {
  const list = [seg("a", null, 400, { status: "modified", actualDurationSec: 100, actualDistanceM: 400 }), seg("b", null, 400), seg("c", 90)];
  assert.equal(secondsLeft(list, 0), 190);
  assert.equal(secondsLeft([seg("a", null, 400), seg("c", 90)], 0), null);
});

test("v179: the four rows build the plan they show", () => {
  const list = buildRecipe(DEFAULT_RECIPE);
  assert.equal(list.length, 12);
  assert.deepEqual(list.slice(0, 3).map((item) => runPhase(item, list)), ["warmup", "hard", "easy"]);
  assert.equal(runPhase(list.at(-1)!, list), "cooldown");
  assert.deepEqual(roundOf(list[3]!, list), { round: 2, of: 5 });
  assert.equal(new Set(list.map((item) => item.id)).size, 12);
  assert.equal(buildRecipe({ ...DEFAULT_RECIPE, warmupSec: 0, cooldownSec: 0, easySec: 0, rounds: 40 }).length, 40);
  assert.equal(currentInterval(list)!.label, "Warm-up");
});

test("v179: rounds are compared only when they cover the same distance", () => {
  const lap = (id: string, seconds: number, metres = 400) => seg(id, null, metres, { status: "modified", actualDurationSec: seconds, actualDistanceM: metres });
  const laps = comparableLaps([lap("a", 98), lap("b", 96), lap("x", 200, 800), lap("c", 90)]);
  assert.deepEqual(laps.map((item) => item.seconds), [98, 96, 90]);
  assert.equal(lapHeadline(laps, 4, 4), "Your last round was the fastest");
  assert.equal(lapHeadline(comparableLaps([lap("a", 98), lap("b", 97), lap("c", 98)]), 3, 3), "Very even rounds");
  assert.equal(lapHeadline([], 3, 5), "3 of 5 intervals done");
});

test("v179: a measured run does not take its time from the plan", () => {
  const activity = { id: "r", name: "Run", activityType: "run", plannedDurationMin: 40, actualDurationMin: null, plannedDistanceKm: 5, actualDistanceKm: null, mobilityMoves: [], segments: [seg("a", null, 400, { status: "modified", actualDurationSec: 100, actualDistanceM: 400 })] } as unknown as CardioEntry;
  const done = completeActivity(activity);
  assert.equal(done.actualDurationMin, null);
  assert.equal(done.completedAsPlanned, false);
});
