import assert from "node:assert/strict";
import test from "node:test";
import { testChange, testPoints, testValue } from "../app/domain/test-trend";
import { setTargetText, unbroken } from "../app/domain/plan-lines";
import { makeWorkout, type PinnedBenchmark } from "../app/domain/training-types";
import { movedGoal } from "../app/views/goal-list";
import { friendlyTime } from "../app/views/shared";

const item = (name: string, results: [string, string, string?][]): PinnedBenchmark => ({
  id: name, name, protocol: "Same way", result: results.at(-1)?.[1] ?? "", testedOn: results.at(-1)?.[0] ?? "", retestDays: null, updatedAt: "2026-12-01T12:00:00.000Z",
  attempts: results.map(([date, result, protocol], index) => ({ id: `${name}-${index}`, date, result, protocol: protocol ?? "Same way", updatedAt: `${date}T12:00:00.000Z` })),
}) as PinnedBenchmark;

test("v194: typed test results become numbers only when they clearly hold one", () => {
  assert.equal(testValue("24:30")?.value, 1470);
  assert.equal(testValue("1:02:03")?.value, 3723);
  assert.equal(testValue("2:11.2")?.value, 131.2);
  assert.deepEqual(testValue("14 strict reps"), { value: 14, time: false, unit: "strict" });
  assert.equal(testValue("90 sec")?.time, true);
  for (const unclear of ["", "felt great", "3 x 5", "10/12", "24:75", "8-10"]) assert.equal(testValue(unclear), null, unclear);
});

test("v194: a test says what moved in plain words, and never guesses", () => {
  assert.equal(testChange(item("5 km run", [["2026-10-01", "25:22"], ["2026-12-01", "24:30"]])), "52 s faster");
  assert.equal(testChange(item("5 km run", [["2026-10-01", "24:00"], ["2026-12-01", "25:30"]])), "1:30 slower");
  assert.equal(testChange(item("Plank", [["2026-10-01", "1:00"], ["2026-12-01", "1:20"]])), "20 s longer");
  assert.equal(testChange(item("Pull-ups", [["2026-10-01", "12 reps"], ["2026-12-01", "14 reps"]])), "2 more");
  assert.equal(testChange(item("Bench", [["2026-10-01", "100 kg"], ["2026-12-01", "225 lb"]])), "", "different units are not compared");
  assert.equal(testChange(item("Run", [["2026-10-01", "25:00", "Hilly"], ["2026-12-01", "24:00"]])), "", "a different course is not compared");
  assert.equal(testChange(item("New", [["2026-12-01", "24:00"]])), "");
  assert.deepEqual(testPoints(item("Run", [["2026-12-01", "24:00"], ["2026-10-01", "25:00"]])).map((point) => point.value), [1500, 1440], "oldest first");
});

test("v194: the next set reads as one short target", () => {
  const set = makeWorkout("lb", 90).exercises[0]!.sets[0]!;
  assert.match(setTargetText({ ...set, plannedReps: "5", plannedWeight: 185, loadType: "weighted", weightMode: "total", unit: "lb" }), /^185 lb.* × 5$/);
  assert.equal(setTargetText({ ...set, plannedReps: "", plannedWeight: null }), "");
});

test("v194: a weight range has no place to break after its dash", () => {
  assert.equal(unbroken("45–50 lb each"), "45–\u206050\u00a0lb\u00a0each");
});

test("v194: moving a goal keeps every goal", () => {
  assert.deepEqual(movedGoal(["a", "b", "c"], 2, 0), ["c", "a", "b"]);
  assert.deepEqual(movedGoal(["a", "b", "c"], 0, 2), ["b", "c", "a"]);
  assert.deepEqual(movedGoal(["a"], 4, 0), ["a"]);
});

test("v194: backup times read like a person would say them", () => {
  const at = (day: number) => new Date(2026, 11, day, 12, 36).toISOString();
  assert.match(friendlyTime(at(24), "2026-12-24"), /^today, 12:36/);
  assert.match(friendlyTime(at(23), "2026-12-24"), /^yesterday, 12:36/);
  assert.match(friendlyTime(at(3), "2026-12-24"), /3.*, 12:36/);
  assert.equal(friendlyTime("nonsense", "2026-12-24"), "unknown");
});
