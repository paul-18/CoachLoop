import assert from "node:assert/strict";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";

import { clearCoachDraft, defaultCoachDraft, resolveCoachOptionsFromDraft } from "../app/domain/coach-draft";
import { defaultState } from "../app/domain/training-types";
import { CoachView } from "../app/views/coach-view";

function memoryStorage() {
  const map = new Map<string, string>();
  return {
    getItem: (key: string) => map.get(key) ?? null,
    setItem: (key: string, value: string) => { map.set(key, value); },
    removeItem: (key: string) => { map.delete(key); },
  };
}

test("UX-02: resolveCoachOptionsFromDraft shares note, energy, days, and overrides across single, multi_day, and templates", () => {
  const today = "2026-12-19";
  const state = defaultState();
  state.settings.coachCheckIn = {
    date: today,
    energy: "",
    sleep: "7h",
    soreness: "None",
    restrictions: "No dips",
    schedule: "5k Sunday",
    equipment: "Barbell & rack",
    timeAvailable: "50 min",
  };

  const draft = {
    ...defaultCoachDraft(today),
    energy: "7",
    days: 14 as const,
    emphasis: "Heavy deadlift focus",
    sleep: "8h",
    planKind: "multi_day" as const,
    planCount: 4,
  };

  const quick = resolveCoachOptionsFromDraft(draft, state, today, { planKind: "single" });
  assert.equal(quick.energy, "7");
  assert.equal(quick.days, 14);
  assert.equal(quick.emphasis, "Heavy deadlift focus");
  assert.equal(quick.sleep, "8h");
  assert.equal(quick.equipment, "Barbell & rack");
  assert.equal(quick.restrictions, "No dips");

  const multi = resolveCoachOptionsFromDraft(draft, state, today);
  assert.equal(multi.planKind, "multi_day");
  assert.equal(multi.planCount, 4);
  assert.equal(multi.emphasis, "Heavy deadlift focus");
  assert.equal(multi.energy, "7");

  const templates = resolveCoachOptionsFromDraft(draft, state, today, { planKind: "templates" });
  assert.equal(templates.planKind, "templates");
  assert.equal(templates.emphasis, "Heavy deadlift focus");
});

test("UX-02: clearCoachDraft resets unsent draft fields without wiping saved goals, profile, or equipment/time defaults", () => {
  const today = "2026-12-19";
  const storage = memoryStorage();
  const state = defaultState();
  state.goals = ["Squat 315 lb"];
  state.coachProfile = "Custom profile";
  state.settings.coachCheckIn = {
    date: today,
    energy: "",
    sleep: "",
    soreness: "",
    restrictions: "",
    schedule: "",
    equipment: "Kettlebells",
    timeAvailable: "30 min",
  };

  const cleared = clearCoachDraft(today, storage);
  assert.equal(cleared.energy, null);
  assert.equal(cleared.emphasis, "");
  assert.equal(cleared.days, 7);

  const afterClear = resolveCoachOptionsFromDraft(cleared, state, today);
  assert.equal(afterClear.equipment, "Kettlebells");
  assert.equal(afterClear.timeAvailable, "30 min");
  assert.equal(state.goals[0], "Squat 315 lb");
  assert.equal(state.coachProfile, "Custom profile");

  const html = renderToStaticMarkup(
    createElement(CoachView, {
      state,
      draft: { ...defaultCoachDraft(today), emphasis: "Shared note across tabs" },
      onDraftChange: () => {},
      onClearDraft: () => {},
      onBuild: () => {},
      onImport: () => {},
    }),
  );
  assert.match(html, /Shared note across tabs/);
  assert.match(html, /Clear draft/);
});
