import assert from "node:assert/strict";
import test from "node:test";

import { completeActivity } from "../app/domain/activity-segments";
import { markTypedActivitiesComplete } from "../app/domain/completion";
import { defaultState, makeCardio, makeWorkout } from "../app/domain/training-types";
import { mergeRestoredState } from "../app/persistence/cloud-sync";

test("HIGH A-CAR-1: local cardio completion via completeActivity survives restore-merge against newer backup workout", async () => {
  const t0 = "2026-12-19T08:00:00.000Z";
  const t1 = "2026-12-19T09:00:00.000Z";
  const t2 = "2026-12-19T10:00:00.000Z";

  const baseActivity = {
    ...makeCardio("run", "Tempo Run"),
    id: "cardio-1",
    plannedDurationMin: 30,
    plannedDistanceKm: 5,
    updatedAt: t0,
  };

  // Backup has a newer workout.updatedAt (t2) and cardio.updatedAt (t1), still uncompleted
  const backupWorkout = {
    ...makeWorkout("lb", 90, "Morning Run"),
    id: "w-1",
    exercises: [],
    cardio: [{ ...baseActivity, updatedAt: t1 }],
    blockOrder: [{ type: "activity" as const, id: "cardio-1" }],
    updatedAt: t2,
  };

  // Local completed the cardio activity later via completeActivity (after t1)
  await new Promise((r) => setTimeout(r, 5));
  const completedCardio = completeActivity({ ...baseActivity, actualDurationMin: 28, actualDistanceKm: 5.2, updatedAt: t0 });
  const localWorkout = {
    ...backupWorkout,
    cardio: [completedCardio],
    updatedAt: t1, // even if workout.updatedAt is older than backup's t2
  };

  const current = { ...defaultState(), workouts: [localWorkout] };
  const backup = { ...defaultState(), workouts: [backupWorkout] };

  const merged = mergeRestoredState(current, backup);
  const mergedCardio = merged.workouts[0]?.cardio[0];
  assert.ok(mergedCardio);
  assert.equal(mergedCardio.completed, true);
  assert.equal(mergedCardio.actualDurationMin, 28);
  assert.equal(mergedCardio.actualDistanceKm, 5.2);
});

test("HIGH A-CAR-1: local cardio nested segment/effort edits via markTypedActivitiesComplete survive restore-merge", () => {
  const t0 = "2026-12-19T08:00:00.000Z";
  const t1 = "2026-12-19T09:00:00.000Z";
  const t2 = "2026-12-19T10:00:00.000Z";

  const baseActivity = {
    ...makeCardio("run", "Intervals"),
    id: "cardio-2",
    segments: [
      {
        id: "seg-1",
        kind: "run" as const,
        plannedDurationSec: 60,
        actualDurationSec: null,
        plannedDistanceM: null,
        actualDistanceM: null,
        status: "unknown" as const,
      },
    ],
    updatedAt: t0,
  };

  const backupWorkout = {
    ...makeWorkout("lb", 90, "Track"),
    id: "w-2",
    exercises: [],
    cardio: [{ ...baseActivity, updatedAt: t1 }],
    blockOrder: [{ type: "activity" as const, id: "cardio-2" }],
    updatedAt: t2,
  };

  const localDraft = {
    ...backupWorkout,
    cardio: [
      {
        ...baseActivity,
        segments: [
          {
            ...baseActivity.segments[0]!,
            actualDurationSec: 58,
          },
        ],
        updatedAt: t0,
      },
    ],
    updatedAt: t1,
  };
  const localCompleted = markTypedActivitiesComplete(localDraft, ["cardio-2"]);

  const current = { ...defaultState(), workouts: [localCompleted] };
  const backup = { ...defaultState(), workouts: [backupWorkout] };

  const merged = mergeRestoredState(current, backup);
  const mergedCardio = merged.workouts[0]?.cardio[0];
  assert.ok(mergedCardio);
  assert.equal(mergedCardio.completed, true);
  assert.equal(mergedCardio.segments?.[0]?.status, "modified");
  assert.equal(mergedCardio.segments?.[0]?.actualDurationSec, 58);
});
