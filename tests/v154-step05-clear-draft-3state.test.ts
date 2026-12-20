import assert from "node:assert/strict";
import test from "node:test";

import { clearCoachDraft, defaultCoachDraft, loadCoachDraft, resolveCoachOptionsFromDraft } from "../app/domain/coach-draft";
import { defaultState, localDate } from "../app/domain/training-types";

test("Step 5: clearCoachDraft clears sleep/soreness/restrictions/schedule to null without resurrecting saved check-in, while preserving equipment/timeAvailable and legacy '' inherit", () => {
  const today = localDate();
  const state = defaultState();
  state.settings.coachCheckIn = {
    date: today,
    energy: "7",
    sleep: "7.5h",
    soreness: "hamstrings",
    restrictions: "no overhead press",
    schedule: "5k race tomorrow",
    equipment: "Barbell + rack",
    timeAvailable: "45 min",
  };

  // Legacy "" must still inherit saved values
  const legacy = defaultCoachDraft(today);
  const resolvedLegacy = resolveCoachOptionsFromDraft(legacy, state, today);
  assert.equal(resolvedLegacy.sleep, "7.5h");
  assert.equal(resolvedLegacy.soreness, "hamstrings");
  assert.equal(resolvedLegacy.restrictions, "no overhead press");
  assert.equal(resolvedLegacy.schedule, "5k race tomorrow");

  // clearCoachDraft must set daily fields to null (explicitly cleared) and keep equipment/timeAvailable
  const store = new Map<string, string>();
  const storage = {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => void store.set(k, v),
    removeItem: (k: string) => void store.delete(k),
  };
  const cleared = clearCoachDraft(today, storage);
  const resolvedCleared = resolveCoachOptionsFromDraft(cleared, state, today);
  assert.equal(resolvedCleared.energy, "");
  assert.equal(resolvedCleared.sleep, "");
  assert.equal(resolvedCleared.soreness, "");
  assert.equal(resolvedCleared.restrictions, "");
  assert.equal(resolvedCleared.schedule, "");
  assert.equal(resolvedCleared.equipment, "Barbell + rack");
  assert.equal(resolvedCleared.timeAvailable, "45 min");

  // Multi-day & Templates must also stay cleared
  assert.equal(resolveCoachOptionsFromDraft(cleared, state, today, { planKind: "multi_day" }).restrictions, "");
  assert.equal(resolveCoachOptionsFromDraft(cleared, state, today, { planKind: "templates" }).restrictions, "");

  // Reloading from storage preserves cleared nulls
  const reloaded = loadCoachDraft(today, storage);
  assert.equal(resolveCoachOptionsFromDraft(reloaded, state, today).sleep, "");
});
