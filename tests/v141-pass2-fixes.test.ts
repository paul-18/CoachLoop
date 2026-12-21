import test from "node:test";
import assert from "node:assert/strict";

import { APP_RELEASE } from "../app/app-release";
import { defaultState } from "../app/domain/training-types";
import { moveSegmentBlock } from "../app/domain/activity-segments";
import { buildCoachPrompt } from "../app/interchange/coach-export";

test("v149: APP_RELEASE is v144", () => {
  assert.equal(APP_RELEASE, "v165");
});

test("v149 Pass 2: buildCoachPrompt template mode avoids contradicting single-workout rule below", () => {
  const state = defaultState();
  const prompt = buildCoachPrompt(state, {
    mode: "new",
    days: 14,
    planKind: "templates",
    planCount: 3,
    energy: "",
    sleep: "",
    soreness: "",
    timeAvailable: "",
    equipment: "",
    restrictions: "",
    schedule: "",
    request: "",
  });
  assert.doesNotMatch(prompt, /override the single-workout rule below/);
  assert.doesNotMatch(prompt, /ignore any single-workout rule in the profile/);
  assert.match(prompt, /Return exactly 3 complete FITLOG workouts/);
});

test("v149 Pass 2: moveSegmentBlock reorders repeat group past standalone loose segment", () => {
  const segs = [
    { id: "g1-1", kind: "run" as const, plannedDurationSec: 120, actualDurationSec: null, plannedDistanceM: null, actualDistanceM: null, status: "unknown" as const, groupId: "g1", iteration: 1 },
    { id: "loose-1", kind: "walk" as const, plannedDurationSec: 60, actualDurationSec: null, plannedDistanceM: null, actualDistanceM: null, status: "unknown" as const },
  ];
  const movedDown = moveSegmentBlock(segs, "g1", 1);
  assert.deepEqual(movedDown.map((s) => s.id), ["loose-1", "g1-1"]);
  const movedBack = moveSegmentBlock(movedDown, "g1", -1);
  assert.deepEqual(movedBack.map((s) => s.id), ["g1-1", "loose-1"]);
});
