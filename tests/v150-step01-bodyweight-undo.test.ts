import assert from "node:assert/strict";
import test from "node:test";

import { restoreDeletedBodyweight } from "../app/shell/use-progress-actions";
import type { BodyweightEntry } from "../app/domain/training-types";

test("FIX-01: stale bodyweight Undo does not delete or overwrite a newer same-day reading", () => {
  const readingA: BodyweightEntry = {
    id: "bw-a",
    date: "2026-12-19",
    weight: 180,
    unit: "lb",
    updatedAt: "2026-12-19T08:00:00.000Z",
  };
  const readingB: BodyweightEntry = {
    id: "bw-b",
    date: "2026-12-19",
    weight: 182.5,
    unit: "lb",
    updatedAt: "2026-12-19T10:00:00.000Z",
  };

  // After deleting A and logging newer reading B on the same date:
  const currentEntries = [readingB];
  const result = restoreDeletedBodyweight(currentEntries, readingA, "2026-12-19T10:05:00.000Z");

  assert.equal(result.restored, false);
  assert.equal(result.entries.length, 1);
  assert.equal(result.entries[0]?.id, "bw-b");
  assert.equal(result.entries[0]?.weight, 182.5);
});

test("FIX-01: bodyweight Undo restores the deleted entry when no newer reading exists for that date", () => {
  const readingA: BodyweightEntry = {
    id: "bw-a",
    date: "2026-12-19",
    weight: 180,
    unit: "lb",
    updatedAt: "2026-12-19T08:00:00.000Z",
  };
  const otherDay: BodyweightEntry = {
    id: "bw-prev",
    date: "2026-12-18",
    weight: 179,
    unit: "lb",
    updatedAt: "2026-12-18T08:00:00.000Z",
  };

  const result = restoreDeletedBodyweight([otherDay], readingA, "2026-12-19T08:05:00.000Z");

  assert.equal(result.restored, true);
  assert.equal(result.entries.length, 2);
  const restored = result.entries.find((e) => e.id === "bw-a");
  assert.ok(restored);
  assert.equal(restored.weight, 180);
  assert.equal(restored.updatedAt, "2026-12-19T08:05:00.000Z");
});
