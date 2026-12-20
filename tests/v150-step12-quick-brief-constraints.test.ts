import assert from "node:assert/strict";
import test from "node:test";

import { buildQuickCoachBrief } from "../app/views/coach-view";
import { defaultState } from "../app/domain/training-types";

test("FIX-02: quick brief pulls saved CoachCheckIn constraints, equipment, and time instead of blank strings", () => {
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

  const brief = buildQuickCoachBrief(state, { days: 7, energy: "", note: "Focus on pull" }, today);
  assert.match(brief, /- Sleep: 6\.5 hrs/);
  assert.match(brief, /- Soreness: Quads 4\/10/);
  assert.match(brief, /- Time available: 45 min/);
  assert.match(brief, /- Equipment: Barbell, dumbbells, pull-up bar/);
  assert.match(brief, /- Restrictions: No overhead press/);
  assert.match(brief, /- Other PT \/ schedule in the next 48 hours: 5k run tomorrow/);
  assert.match(brief, /Focus on pull/);
});

test("FIX-02: stale-date CoachCheckIn still preserves remembered equipment and timeAvailable in quick brief", () => {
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

  const brief = buildQuickCoachBrief(state, { days: 7, energy: "", note: "" }, today);
  assert.match(brief, /- Equipment: Garage gym/);
  assert.match(brief, /- Time available: 60 min/);
  assert.match(brief, /- Restrictions: None provided/);
  assert.match(brief, /- Sleep: Not provided/);
});
