import assert from "node:assert/strict";
import test from "node:test";

import { defaultState, type CoachOptions } from "../app/domain/training-types";
import { buildCoachPrompt } from "../app/interchange/coach-export";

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

test("Step 10: multi-day and template prompts with default profile contain zero single-session contradiction while preserving 1-day and custom profiles", () => {
  const state = defaultState();

  const oneDay = buildCoachPrompt(state, { ...baseOptions, planKind: "single" }, "2026-12-20");
  assert.match(oneDay, /recommend one next session/);

  for (const planCount of [2, 3, 4, 5]) {
    const multi = buildCoachPrompt(state, { ...baseOptions, planKind: "multi_day", planCount }, "2026-12-20");
    assert.doesNotMatch(multi, /recommend one next session/i);
    assert.doesNotMatch(multi, /recommend the next useful session/i);
  }

  const templates = buildCoachPrompt(state, { ...baseOptions, planKind: "templates", planCount: 3 }, "2026-12-20");
  assert.doesNotMatch(templates, /recommend one next session/i);
  assert.doesNotMatch(templates, /recommend the next useful session/i);

  const customState = defaultState();
  customState.coachProfile = "My custom coaching note: keep volume moderate.";
  const customMulti = buildCoachPrompt(customState, { ...baseOptions, planKind: "multi_day", planCount: 3 }, "2026-12-20");
  assert.match(customMulti, /My custom coaching note: keep volume moderate\./);
});
