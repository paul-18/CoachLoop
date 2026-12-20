import assert from "node:assert/strict";
import test from "node:test";
import { execFileSync } from "node:child_process";
import { backupReminderState } from "../app/domain/backup-reminder";
import { defaultState, makeWorkout } from "../app/domain/training-types";

test("Step 13: backupReminderState converts ISO lastBackupAt to local calendar day while preserving bare YYYY-MM-DD", () => {
  const runInTz = (tz: string, lastBackupAt: string, today: string) => {
    const script = `
      import { backupReminderState } from "./app/domain/backup-reminder";
      import { defaultState, makeWorkout } from "./app/domain/training-types";
      const s = defaultState();
      s.settings.lastBackupAt = ${JSON.stringify(lastBackupAt)};
      const w = { ...makeWorkout("lb", 90), date: "2026-12-10", status: "completed" as const, completedAt: "2026-12-10T18:00:00.000Z", updatedAt: "2026-12-10T18:00:00.000Z" };
      s.workouts = [w];
      const res = backupReminderState(s, ${JSON.stringify(today)});
      console.log(JSON.stringify(res));
    `;
    const out = execFileSync("npx", ["tsx", "-e", script], {
      cwd: process.cwd(),
      env: { ...process.env, TZ: tz },
      encoding: "utf8",
    });
    return JSON.parse(out.trim());
  };

  // In UTC-6 (America/Chicago), 2026-12-02T02:30:00.000Z is 2026-12-01 20:30 local time.
  // On 2026-12-15, that is 14 local days ago -> reminder fires with daysSinceBackup: 14.
  // Buggy slice(0, 10) treats it as 2026-12-02 -> 13 days ago -> returns null.
  const neg = runInTz("America/Chicago", "2026-12-02T02:30:00.000Z", "2026-12-15");
  assert.ok(neg, "Expected backup reminder in UTC-6 when local backup day is 14 days ago");
  assert.equal(neg.daysSinceBackup, 14);

  // In UTC+9 (Asia/Tokyo), 2026-12-01T20:00:00.000Z is 2026-12-02 05:00 local time.
  // On 2026-12-15, that is 13 local days ago -> reminder must NOT fire yet (null).
  const pos = runInTz("Asia/Tokyo", "2026-12-01T20:00:00.000Z", "2026-12-15");
  assert.equal(pos, null);

  // Legacy bare YYYY-MM-DD preserved as-is
  const state = defaultState();
  state.settings.lastBackupAt = "2026-12-01";
  state.workouts = [
    {
      ...makeWorkout("lb", 90),
      date: "2026-12-10",
      status: "completed" as const,
      completedAt: "2026-12-10T18:00:00.000Z",
      updatedAt: "2026-12-10T18:00:00.000Z",
    },
  ];
  const bare = backupReminderState(state, "2026-12-15");
  assert.ok(bare);
  assert.equal(bare.daysSinceBackup, 14);
});
