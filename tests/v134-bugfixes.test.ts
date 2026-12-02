import test from "node:test";
import assert from "node:assert/strict";

import { APP_RELEASE } from "../app/app-release";
import { moveUngroupedSegmentAcrossBlocks, parsePlanTextToSegments, segmentMeasure } from "../app/domain/activity-segments";
import { makeCardio } from "../app/domain/training-types";

test("v134: moveUngroupedSegmentAcrossBlocks crosses entire repeat groups without splitting iterations", () => {
  const segments = parsePlanTextToSegments("5 min warm-up + 4 x (3 min run, 1 min walk) + 5 min cool-down");
  assert.ok(segments);
  assert.equal(segments.length, 10);
  const cooldown = segments[segments.length - 1]!;
  assert.equal(cooldown.label, "Cool-down");

  const movedUp = moveUngroupedSegmentAcrossBlocks(segments, cooldown.id, -1);
  assert.equal(movedUp.length, 10);
  assert.equal(movedUp[0]?.label, "Warm-up");
  assert.equal(movedUp[1]?.id, cooldown.id);
  for (let i = 2; i < 10; i++) {
    assert.ok(movedUp[i]?.groupId, `index ${i} remains inside the contiguous repeat group`);
  }

  const warmup = movedUp[0]!;
  const warmupDown = moveUngroupedSegmentAcrossBlocks(movedUp, warmup.id, 1);
  assert.equal(warmupDown[0]?.id, cooldown.id);
  assert.equal(warmupDown[1]?.id, warmup.id);
});

test("v134: segmentMeasure reports zero done and null value for missing walk kind or unlogged run segments", () => {
  const activity = makeCardio("run", "Intervals");
  activity.segments = parsePlanTextToSegments("4 x (400m run / 1 min rest)") ?? [];

  const walkDur = segmentMeasure(activity, "duration", "walk");
  assert.ok(walkDur);
  assert.equal(walkDur.value, null);
  assert.equal(walkDur.done, 0);

  const runDur = segmentMeasure(activity, "duration", "run");
  assert.ok(runDur);
  assert.equal(runDur.value, null);
  assert.equal(runDur.done, 0);
  assert.equal(APP_RELEASE, "v135");
});
