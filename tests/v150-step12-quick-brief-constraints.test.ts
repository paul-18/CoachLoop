import assert from "node:assert/strict";
import test from "node:test";

import { defaultCoachDraft, resolveCoachOptionsFromDraft } from "../app/domain/coach-draft";
import { defaultState } from "../app/domain/training-types";
import { buildCoachPrompt } from "../app/interchange/coach-export";

test("FIX-02: shipped quick brief resolves saved CoachCheckIn constraints, equipment, and time instead of blank strings", () => {
  const today = "2026-12-19";
  const state = defaultState();
  state.settings.coachCheckIn = {
    date: today,
    energy: "7",
    sleep: "6.5 hrs",
    soreness: "Quads 4/10",
    restrictions: "No overhead press",
    schedule: "5k run tomorrow",
    equipment: "Barbell, dumbbells, pull-up bar",
    timeAvailable: "45 min",
  };

  const draft = { ...defaultCoachDraft(today), days: 7 as const, emphasis: "Focus on pull" };
  const brief = buildCoachPrompt(state, resolveCoachOptionsFromDraft(draft, state, today), today);
  assert.match(brief, /- Sleep: 6\.5 hrs/);
  assert.match(brief, /- Soreness: Quads 4\/10/);
  assert.match(brief, /- Time available: 45 min/);
  assert.match(brief, /- Equipment: Barbell, dumbbells, pull-up bar/);
  assert.match(brief, /- Restrictions: No overhead press/);
  assert.match(brief, /- Other PT \/ schedule in the next 48 hours: 5k run tomorrow/);
  assert.match(brief, /Focus on pull/);
});

test("FIX-02: stale-date CoachCheckIn still preserves remembered equipment and timeAvailable in shipped quick brief", () => {
  const today = "2026-12-19";
  const state = defaultState();
  state.settings.coachCheckIn = {
    date: "2026-12-18",
    energy: "9",
    sleep: "8 hrs",
    soreness: "Low",
    restrictions: "Yesterday shoulder",
    schedule: "Yesterday PT",
    equipment: "Garage gym",
    timeAvailable: "60 min",
  };

  const draft = { ...defaultCoachDraft(today), days: 7 as const, emphasis: "" };
  const brief = buildCoachPrompt(state, resolveCoachOptionsFromDraft(draft, state, today), today);
  assert.match(brief, /- Equipment: Garage gym/);
  assert.match(brief, /- Time available: 60 min/);
  assert.match(brief, /- Restrictions: None provided/);
  assert.match(brief, /- Sleep: Not provided/);
});
