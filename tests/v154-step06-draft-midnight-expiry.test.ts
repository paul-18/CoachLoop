import assert from "node:assert/strict";
import test from "node:test";

import { defaultCoachDraft, resolveCoachOptionsFromDraft } from "../app/domain/coach-draft";
import { defaultState } from "../app/domain/training-types";

test("Step 6: resolveCoachOptionsFromDraft expires stale Day 1 daily readiness fields on Day 2 while preserving equipment/time", () => {
  const day1 = "2026-12-19";
  const day2 = "2026-12-20";
  const state = defaultState();
  const day1Draft = {
    ...defaultCoachDraft(day1),
    energy: "4",
    sleep: "6h",
    soreness: "legs",
    restrictions: "no sprints",
    schedule: "travel",
    equipment: "Dumbbells",
    timeAvailable: "30m",
  };

  const resolvedOnDay2 = resolveCoachOptionsFromDraft(day1Draft, state, day2);
  assert.equal(resolvedOnDay2.energy, "");
  assert.equal(resolvedOnDay2.sleep, "");
  assert.equal(resolvedOnDay2.soreness, "");
  assert.equal(resolvedOnDay2.restrictions, "");
  assert.equal(resolvedOnDay2.schedule, "");
  assert.equal(resolvedOnDay2.equipment, "Dumbbells");
  assert.equal(resolvedOnDay2.timeAvailable, "30m");
});
