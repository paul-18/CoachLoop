import assert from "node:assert/strict";
import test from "node:test";

import { buildCoachPrompt } from "../app/interchange/coach-export";
import { defaultState, type CoachOptions } from "../app/domain/training-types";

const baseOptions: CoachOptions = {
  mode: "new",
  days: 7,
  energy: "",
  sleep: "",
  soreness: "",
  restrictions: "",
  schedule: "",
  equipment: "",
  timeAvailable: "",
  request: "",
};

test("FIX-08: multi_day and multi-template briefs do not contain single-block 'exactly one' instructions and state requested block count", () => {
  const state = defaultState();

  const multiNew = buildCoachPrompt(state, { ...baseOptions, mode: "new", planKind: "multi_day", planCount: 3 }, "2026-12-19");
  assert.doesNotMatch(multiNew, /Return exactly one complete FITLOG workout/i);
  assert.doesNotMatch(multiNew, /return exactly one importable FITLOG block/i);
  assert.doesNotMatch(multiNew, /provide exactly one importable workout/i);
  assert.match(multiNew, /Return exactly 3 complete FITLOG workouts/);
  assert.match(multiNew, /return all 3 requested importable FITLOG blocks/);

  const multiContinue = buildCoachPrompt(state, { ...baseOptions, mode: "continue", planKind: "multi_day", planCount: 4 }, "2026-12-19");
  assert.doesNotMatch(multiContinue, /Return exactly one complete FITLOG workout/i);
  assert.doesNotMatch(multiContinue, /provide exactly one importable workout/i);
  assert.match(multiContinue, /Return exactly 4 complete FITLOG workouts/);

  const templatesNew = buildCoachPrompt(state, { ...baseOptions, mode: "new", planKind: "templates", planCount: 3 }, "2026-12-19");
  assert.doesNotMatch(templatesNew, /Return exactly one complete FITLOG workout/i);
  assert.doesNotMatch(templatesNew, /return exactly one importable FITLOG block/i);
  assert.doesNotMatch(templatesNew, /provide exactly one importable workout/i);
  assert.match(templatesNew, /Return exactly 3 complete FITLOG workouts/);
  assert.match(templatesNew, /return all 3 requested importable FITLOG blocks/);
});

test("FIX-08: single-workout briefs still include single-block 'exactly one' instructions", () => {
  const state = defaultState();

  const singleNew = buildCoachPrompt(state, { ...baseOptions, mode: "new", planKind: "single" }, "2026-12-19");
  assert.match(singleNew, /Return exactly one complete FITLOG workout/i);
  assert.match(singleNew, /return exactly one importable FITLOG block/i);

  const singleContinue = buildCoachPrompt(state, { ...baseOptions, mode: "continue", planKind: "single" }, "2026-12-19");
  assert.match(singleContinue, /Return exactly one complete FITLOG workout/i);
});
