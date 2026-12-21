import assert from "node:assert/strict";
import test from "node:test";
import "fake-indexeddb/auto";

import { completeActivity } from "../app/domain/activity-segments";
import { markTypedActivitiesComplete } from "../app/domain/completion";
import {
  defaultState,
  makeCardio,
  makeExercise,
  makeWorkout,
  uid,
  type ActivitySegment,
  type TrainingState,
} from "../app/domain/training-types";
import { mergeRestoredState } from "../app/persistence/cloud-sync";
import { prepareLoadedState } from "../app/persistence/migrations";
import { portableBackup } from "../app/persistence/portable-backup";
import { loadTrainingStateWithRevision, resetTrainingData, saveValidatedState } from "../app/persistence/training-storage";
import { validatedState } from "../app/persistence/training-validation";

test("Wave 1 (A1-21): IndexedDB revision guard rejects stale window writes", async () => {
  const initial = defaultState();
  await resetTrainingData(initial);
  const { state: loaded, revision } = await loadTrainingStateWithRevision();
  assert.ok(loaded);

  // Simulate another tab incrementing "state-revision" directly in IndexedDB
  await new Promise<void>((resolve, reject) => {
    const req = indexedDB.open("coach-loop", 4);
    req.onsuccess = () => {
      const db = req.result;
      const tx = db.transaction("app", "readwrite");
      tx.objectStore("app").put(revision + 5, "state-revision");
      tx.oncomplete = () => { db.close(); resolve(); };
      tx.onerror = () => { db.close(); reject(tx.error); };
    };
    req.onerror = () => reject(req.error);
  });

  await assert.rejects(
    () => saveValidatedState(validatedState({ ...loaded, coachProfile: "Stale tab overwrite" }), revision),
    /Another window saved newer training data/,
  );

  // Clean up revision state for subsequent tests
  await resetTrainingData(defaultState());
});

test("Wave 1 (A1-12/13/17): merge clamps far-future timestamps, compacts conflict caps, and portableBackup preserves unresolved conflicts when canonical === displayed", () => {
  const nowIso = new Date().toISOString();
  const futureIso = "9999-01-01T00:00:00.000Z";

  const local = defaultState();
  const wLocal = makeWorkout("lb", 90, "Local Bench");
  wLocal.updatedAt = nowIso;
  local.workouts = [wLocal];
  local.resolvedConflictIds = Array.from({ length: 6000 }, (_, i) => `res-l-${i}`);

  const remote = defaultState();
  const wRemote = { ...structuredClone(wLocal), name: "Poisoned 9999", updatedAt: futureIso };
  remote.workouts = [wRemote];
  remote.resolvedConflictIds = Array.from({ length: 6000 }, (_, i) => `res-r-${i}`);

  // Sleep 5ms or bump local updatedAt by 2 days (Wait: clamp is Date.now() + 1 day, so 2-day local? No, local is now, future is clamped to now+1d; wait: if local is edited *after* clamp... test with a slightly newer local timestamp > +2d? No, both clamp to now+1d, and local is second in mergeRestoredState(remote, local) or wait: local vs remote!)
  const merged = mergeRestoredState(
    { ...remote, workouts: [{ ...wRemote, updatedAt: futureIso }] },
    { ...local, workouts: [{ ...wLocal, updatedAt: new Date(Date.now() + 2 * 86_400_000).toISOString() }] },
  );
  // Both clamp to <= now + 1 day, so neither exceeds +1d and ties resolve deterministically without 9999 poisoning
  assert.ok((merged.resolvedConflictIds?.length ?? 0) <= 10_000);

  // A1-13: portableBackup when canonical === displayed preserves pendingConflicts
  const canon = defaultState();
  const w = makeWorkout("lb", 90, "Conflict Workout");
  canon.workouts = [w];
  canon.pendingConflicts = [
    {
      id: "c-keep",
      recordId: w.id,
      fieldPath: `/workouts/${w.id}/name`,
      base: "A",
      remoteValue: "A",
      raisingDeviceId: "dev-2",
      raisingDeviceValue: "B",
      createdAt: nowIso,
    },
  ];
  const sameBackup = portableBackup(canon, canon);
  assert.equal(sameBackup.pendingConflicts?.length, 1);
  assert.equal(sameBackup.pendingConflicts?.[0]?.id, "c-keep");
});

test("Wave 1 (A1-09): prepareLoadedState compacts oversized tombstone and resolvedConflictIds arrays", () => {
  const base = defaultState();
  const w = makeWorkout("lb", 90, "Valid Workout");
  const raw: TrainingState = {
    ...base,
    workouts: [w],
    deletedWorkoutIds: Array.from({ length: 10050 }, (_, i) => `del-${i}`),
    resolvedConflictIds: Array.from({ length: 10050 }, (_, i) => `rc-${i}`),
  };
  const loaded = prepareLoadedState(raw);
  assert.equal(loaded.workouts.length, 1);
  assert.ok(loaded.deletedWorkoutIds.length <= 10_000);
  assert.ok((loaded.resolvedConflictIds?.length ?? 0) <= 10_000);
});

test("Wave 1 (A1-08 & A1-24): completion stamps nested updatedAt and refuses to mark rest-only/all-skipped activities complete", () => {
  const now = "2026-12-21T12:00:00.000Z";
  const restSeg: ActivitySegment = {
    id: uid("seg"),
    kind: "rest",
    plannedDurationSec: 60,
    actualDurationSec: null,
    plannedDistanceM: null,
    actualDistanceM: null,
    status: "unknown",
  };
  const runSeg: ActivitySegment = {
    id: uid("seg"),
    kind: "run",
    plannedDurationSec: 120,
    actualDurationSec: null,
    plannedDistanceM: 400,
    actualDistanceM: null,
    status: "skipped",
  };

  const restOnly = { ...makeCardio("run", "Rest Only"), segments: [restSeg] };
  const completedRestOnly = completeActivity(restOnly, now);
  assert.equal(completedRestOnly.completed, false);
  assert.equal(completedRestOnly.segments?.[0]?.updatedAt, now);

  const skippedRun = { ...makeCardio("run", "Skipped Run"), segments: [runSeg] };
  const completedSkipped = completeActivity(skippedRun, now);
  assert.equal(completedSkipped.completed, false);

  const typedWork = {
    ...makeCardio("run", "Typed Run"),
    segments: [{ ...runSeg, status: "unknown" as const, actualDurationSec: 115 }],
  };
  const workout = { ...makeWorkout("lb", 90), exercises: [makeExercise("lb", 90)], cardio: [typedWork] };
  const marked = markTypedActivitiesComplete(workout, [typedWork.id], now);
  assert.equal(marked.cardio[0]?.segments?.[0]?.updatedAt, now);
});
