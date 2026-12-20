import assert from "node:assert/strict";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";

import { loadCoachDraft, resolveCoachOptionsFromDraft, saveCoachDraft } from "../app/domain/coach-draft";
import { currentCoachCheckIn, defaultState } from "../app/domain/training-types";
import { buildCoachPrompt } from "../app/interchange/coach-export";
import { parseBackupReview, serializeBackup } from "../app/persistence/backup-tools";
import { CoachView } from "../app/views/coach-view";

function memoryStorage() {
  const map = new Map<string, string>();
  return {
    getItem: (key: string) => map.get(key) ?? null,
    setItem: (key: string, value: string) => { map.set(key, value); },
    removeItem: (key: string) => { map.delete(key); },
  };
}

test("UX-01: untouched brief emits Energy: Not provided (never assumed 8/10) and CoachView renders 1-10 + Unspecified", () => {
  const state = defaultState();
  const draft = loadCoachDraft("2026-12-19", memoryStorage());
  assert.equal(draft.energy, "");

  const brief = buildCoachPrompt(state, resolveCoachOptionsFromDraft(draft, state, "2026-12-19"), "2026-12-19");
  assert.match(brief, /- Energy: Not provided/);
  assert.doesNotMatch(brief, /- Energy: 8\/10/);

  const html = renderToStaticMarkup(
    createElement(CoachView, {
      state,
      onBuild: () => {},
      onImport: () => {},
    }),
  );
  for (let i = 1; i <= 10; i += 1) {
    assert.match(html, new RegExp(`>${i}<`));
  }
  assert.match(html, /Unspecified/);
  assert.match(html, /grid-cols-5/);
  assert.match(html, /min-h-11/);
});

test("UX-01: same-day energy persists, expires on next local calendar day without clearing equipment/time, and keeps backup schema safe", () => {
  const storage = memoryStorage();
  const initial = loadCoachDraft("2026-12-19", storage);
  saveCoachDraft({ ...initial, energy: "6" }, "2026-12-19", storage);

  // Same local day -> preserved
  const sameDay = loadCoachDraft("2026-12-19", storage);
  assert.equal(sameDay.energy, "6");

  // Next local day -> expired to ""
  const nextDay = loadCoachDraft("2026-12-20", storage);
  assert.equal(nextDay.energy, "");

  // Persistent equipment/time in TrainingState are unaffected and backup round-trip remains clean
  const state = defaultState();
  state.settings.coachCheckIn = {
    date: "2026-12-19",
    energy: "",
    sleep: "",
    soreness: "",
    restrictions: "",
    schedule: "",
    equipment: "Dumbbells",
    timeAvailable: "40 min",
  };
  const checkInNextDay = currentCoachCheckIn(state.settings.coachCheckIn, "2026-12-20");
  assert.equal(checkInNextDay.equipment, "Dumbbells");
  assert.equal(checkInNextDay.timeAvailable, "40 min");

  const roundTripped = parseBackupReview(serializeBackup(state)).state;
  assert.equal(roundTripped.settings.coachCheckIn.equipment, "Dumbbells");
});
