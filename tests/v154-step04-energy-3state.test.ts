import assert from "node:assert/strict";
import test from "node:test";

import { defaultCoachDraft, loadCoachDraft, resolveCoachOptionsFromDraft } from "../app/domain/coach-draft";
import { defaultState, localDate } from "../app/domain/training-types";
import { buildCoachPrompt } from "../app/interchange/coach-export";

test("Step 4: 3-state energy resolution (inherit '', explicit null Unspecified, explicit 1-10)", () => {
  const today = localDate();
  const state = defaultState();
  state.settings.coachCheckIn = {
    date: today,
    energy: "7",
    sleep: "",
    soreness: "",
    restrictions: "",
    schedule: "",
  };

  // Legacy "" must still inherit saved energy
  const legacyDraft = { ...defaultCoachDraft(today), energy: "" };
  assert.equal(resolveCoachOptionsFromDraft(legacyDraft, state, today).energy, "7");

  // Explicit null must stay Unspecified and export "Energy: Not provided"
  const unspecifiedDraft = { ...defaultCoachDraft(today), energy: null as unknown as string };
  const resolvedNull = resolveCoachOptionsFromDraft(unspecifiedDraft, state, today);
  assert.equal(resolvedNull.energy, "");
  assert.match(buildCoachPrompt(state, resolvedNull, today), /- Energy: Not provided/);

  // Explicit "4" overrides saved "7"
  const explicitDraft = { ...defaultCoachDraft(today), energy: "4" };
  assert.equal(resolveCoachOptionsFromDraft(explicitDraft, state, today).energy, "4");

  // loadCoachDraft preserves null from storage
  const storage = new Map<string, string>([
    ["coach-loop-coach-draft", JSON.stringify({ date: today, energy: null })],
  ]);
  const loaded = loadCoachDraft(today, {
    getItem: (k) => storage.get(k) ?? null,
    setItem: (k, v) => storage.set(k, v),
    removeItem: (k) => storage.delete(k),
  });
  assert.equal(loaded.energy, null);
});
