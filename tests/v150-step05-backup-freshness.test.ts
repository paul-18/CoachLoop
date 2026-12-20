import assert from "node:assert/strict";
import test from "node:test";

import { backupReminderState, sessionsChangedSinceBackup } from "../app/domain/backup-reminder";
import { defaultState, makeWorkout } from "../app/domain/training-types";

test("UX-06: backup freshness detects edits to previously completed workouts and counts multiple edits as 1", () => {
  const t0 = "2026-12-01T10:00:00.000Z";
  const t1 = "2026-12-01T11:00:00.000Z";
  const t2 = "2026-12-02T09:00:00.000Z";
  const t3 = "2026-12-03T09:00:00.000Z";
  const t4 = "2026-12-03T10:00:00.000Z";

  const state = defaultState();
  const workout = {
    ...makeWorkout("lb", 90, "Bench Day"),
    id: "w-1",
    date: "2026-12-01",
    status: "completed" as const,
    completedAt: t0,
    updatedAt: t0,
    createdAt: t0,
  };
  state.workouts = [workout];

  // Export at t1 -> 0 changed
  state.settings.lastBackupAt = t1;
  assert.equal(sessionsChangedSinceBackup(state), 0);

  // Edit the completed session at t2 -> 1 changed
  state.workouts = [{ ...workout, updatedAt: t2 }];
  assert.equal(sessionsChangedSinceBackup(state), 1);

  // Edit the same session again at t3 -> still 1 changed
  state.workouts = [{ ...workout, updatedAt: t3 }];
  assert.equal(sessionsChangedSinceBackup(state), 1);

  // Reminder after 14+ days also sees the changed session
  const reminder = backupReminderState(state, "2026-12-19");
  assert.ok(reminder);
  assert.equal(reminder.sessionsSinceBackup, 1);

  // Fresh export at t4 -> resets to 0
  state.settings.lastBackupAt = t4;
  assert.equal(sessionsChangedSinceBackup(state), 0);
  assert.equal(backupReminderState(state, "2026-12-19"), null);
});
