import assert from "node:assert/strict";
import test from "node:test";

import { leftRunningCopy, repEvidence } from "../app/domain/completion";
import { asHoldResult, holdNumber, isRecordedRepResult, isTimedHold } from "../app/domain/rep-target";

const set = (plannedReps = "", actualReps = "") => ({ plannedReps, actualReps });

test("v187: a hold is counted in seconds, and anything planned in reps never is", () => {
  assert.equal(isTimedHold([set("30 sec")], false), true);
  assert.equal(isTimedHold([set("", "45 sec")], false), true);
  assert.equal(isTimedHold([set("", "4")], true), true, "typing the first digit must not turn a plank back into reps");
  assert.equal(isTimedHold([set("10")], true), false);
  assert.equal(isTimedHold([set("", "10")], false), false);
});

test("v187: a plain number typed for a hold is saved as time, with the target's unit and side", () => {
  assert.equal(asHoldResult(" 45 ", ""), "45 sec");
  assert.equal(asHoldResult("25", "30 sec/side"), "25 sec/side");
  assert.equal(asHoldResult("2", "3 min"), "2 min");
  assert.equal(asHoldResult("8", "10"), "8", "a set planned in reps stays in reps");
  assert.equal(asHoldResult("45 sec", ""), "45 sec");
  assert.equal(asHoldResult("", "30 sec"), "");
  assert.ok(isRecordedRepResult(asHoldResult("45", "")));
  assert.equal(repEvidence({ actualReps: asHoldResult("45", ""), plannedReps: "" }), null, "seconds never count as reps");
});

test("v187: Still going appears only after five quiet hours", () => {
  const now = new Date(2026, 11, 24, 20, 0).getTime(), at = (day: number, hour: number) => new Date(2026, 11, day, hour, 0).toISOString();
  assert.equal(leftRunningCopy({ startedAt: at(24, 16), updatedAt: at(24, 16) }, "2026-12-24", now), null);
  assert.equal(leftRunningCopy({ startedAt: at(24, 10), updatedAt: at(24, 19) }, "2026-12-24", now), null, "a long workout still being logged is left alone");
  assert.equal(leftRunningCopy({ startedAt: at(24, 10), updatedAt: at(24, 11) }, "2026-12-24", now), "Started 10 hours ago");
  assert.equal(leftRunningCopy({ startedAt: at(23, 9), updatedAt: at(23, 10) }, "2026-12-24", now), "Started yesterday");
  assert.equal(leftRunningCopy({ startedAt: at(20, 9), updatedAt: at(20, 10) }, "2026-12-24", now), "Started 4 days ago");
  assert.equal(leftRunningCopy({ startedAt: null, updatedAt: at(20, 10) }, "2026-12-24", now), null);
});

test("v188: a saved hold is edited as a plain number, unless the unit would change", () => {
  assert.equal(holdNumber("50 sec", ""), "50");
  assert.equal(holdNumber("25 sec/side", "30 sec/side"), "25");
  assert.equal(holdNumber("2 min", "3 min"), "2");
  assert.equal(holdNumber("2 min", ""), null, "minutes typed by hand must not turn into seconds");
  assert.equal(holdNumber("25 sec/side", ""), null);
  assert.equal(holdNumber("5", ""), null);
});
