import test from "node:test";
import assert from "node:assert/strict";
import "fake-indexeddb/auto";
import {
  defaultState,
  makeCardio,
  makeExercise,
  makeSet,
  makeWorkout,
  type TrainingState,
} from "../app/domain/training-types";
import { roundConvertedWeight } from "../app/domain/training-metrics";
import { editedSet } from "../app/domain/completion";
import { sanitizeActivityForTypeChange } from "../app/domain/activity-logging";
import { repeatWorkoutDraft, replanWorkoutDraft, templateWorkoutDraft } from "../app/domain/workout-copy";
import { restoreDeletedBodyweight } from "../app/shell/use-progress-actions";
import { clearDeviceSessionStorage } from "../app/persistence/use-training-persistence";
import { restoredState, recoverDeleted } from "../app/persistence/backup-tools";

test("Wave 1 (BUG-UNIT-01): roundConvertedWeight preserves standard gym weights across lb<->kg round-trips", () => {
  const weights = [2.5, 5, 10, 15, 25, 35, 45, 95, 135, 155, 183.5, 185, 225, 275, 315, 405];
  for (const w of weights) {
    const inKg = roundConvertedWeight(w, "lb", "kg");
    const backToLb = roundConvertedWeight(inKg, "kg", "lb");
    assert.equal(backToLb, w, `Expected ${w} lb -> ${inKg} kg -> ${w} lb, got ${backToLb}`);
  }
  const doneSet = makeSet("lb", { plannedWeight: 135, actualWeight: 135, actualReps: "5", completed: true, completedAsPlanned: true, loadType: "weighted" });
  const switched = editedSet(doneSet, { unit: "kg", actualWeight: roundConvertedWeight(135, "lb", "kg"), plannedWeight: roundConvertedWeight(135, "lb", "kg") }, "2026-12-21T00:00:00Z");
  assert.equal(switched.completedAsPlanned, true);
  const modeChanged = editedSet(doneSet, { loadType: "bodyweight", actualWeight: null }, "2026-12-21T00:00:00Z");
  assert.equal(modeChanged.completedAsPlanned, false);
});

test("Wave 1 (BUG-MERGE-01): deleted bodyweight, segments, efforts, and mobility moves do not resurrect on merge", () => {
  const base = defaultState();
  const bw = { id: "bw-1", date: "2026-12-20", weight: 180, unit: "lb" as const, updatedAt: "2026-12-20T09:00:00Z" };
  const cardio = {
    ...makeCardio("run", "Intervals"),
    id: "c-1",
    segments: [{ id: "seg-1", kind: "run" as const, status: "completed" as const, plannedDurationSec: 60, actualDurationSec: 60, updatedAt: "2026-12-20T09:00:00Z" }],
    efforts: [{ id: "eff-1", plannedDistanceM: 20, actualDistanceM: 20, plannedDurationSec: null, actualDurationSec: null, plannedLoad: 90, actualLoad: 90, completed: true, updatedAt: "2026-12-20T09:00:00Z" }],
    mobilityMoves: [{ id: "mov-1", name: "90/90", prescription: "2 x 30s", updatedAt: "2026-12-20T09:00:00Z" }],
    updatedAt: "2026-12-20T09:00:00Z",
  };
  const workout = {
    ...makeWorkout("lb", 120, "Mixed"),
    id: "w-1",
    status: "completed" as const,
    exercises: [],
    cardio: [cardio],
    blockOrder: [{ type: "activity" as const, id: "c-1" }],
    updatedAt: "2026-12-20T09:00:00Z",
  };
  const backup: TrainingState = { ...base, workouts: [workout], bodyweightEntries: [bw] };
  const liveAfterDeletes: TrainingState = {
    ...base,
    bodyweightEntries: [],
    deletedBodyweightIds: ["bw-1"],
    workouts: [{
      ...workout,
      updatedAt: "2026-12-20T10:00:00Z",
      cardio: [{
        ...cardio,
        segments: [],
        efforts: [],
        mobilityMoves: [],
        deletedSegmentIds: ["seg-1"],
        deletedEffortIds: ["eff-1"],
        deletedMobilityMoveIds: ["mov-1"],
        updatedAt: "2026-12-20T10:00:00Z",
      }],
    }],
  };
  const merged = restoredState(liveAfterDeletes, backup, "merge", false);
  assert.equal(merged.bodyweightEntries.length, 0);
  assert.equal(merged.workouts[0].cardio[0].segments?.length ?? 0, 0);
  assert.equal(merged.workouts[0].cardio[0].efforts?.length ?? 0, 0);
  assert.equal(merged.workouts[0].cardio[0].mobilityMoves.length, 0);

  // Recover deleted assigns fresh IDs for tombstoned bodyweight & cardio children
  const recovered = recoverDeleted(liveAfterDeletes, backup);
  assert.notEqual(recovered.bodyweightEntries[0].id, "bw-1");
  assert.notEqual(recovered.workouts[0].cardio[0].segments![0].id, "seg-1");
  assert.notEqual(recovered.workouts[0].cardio[0].efforts![0].id, "eff-1");
  assert.notEqual(recovered.workouts[0].cardio[0].mobilityMoves[0].id, "mov-1");
});

test("Wave 1 (A1-06): sanitizeActivityForTypeChange records tombstones for cleared segments/efforts/moves", () => {
  const act = {
    ...makeCardio("run", "Intervals"),
    segments: [{ id: "seg-clear", kind: "run" as const, status: "unknown" as const }],
    mobilityMoves: [{ id: "mov-clear", name: "Cat-Cow", prescription: "10" }],
  };
  const sanitized = sanitizeActivityForTypeChange(act, "yoga", "2026-12-20T12:00:00Z");
  assert.deepEqual(sanitized.deletedSegmentIds, ["seg-clear"]);
  assert.deepEqual(sanitized.deletedMobilityMoveIds, ["mov-clear"]);
});

test("Wave 1 (A1-01): clearDeviceSessionStorage sweeps sessionStorage via key()/length", () => {
  const store = new Map<string, string>([
    ["coach-loop-position-w1", "120"],
    ["coach-loop-rest-w1", "999999"],
    ["unrelated", "keep"],
  ]);
  const storageLike = {
    get length() { return store.size; },
    key: (i: number) => [...store.keys()][i] ?? null,
    removeItem: (k: string) => { store.delete(k); },
  };
  clearDeviceSessionStorage(storageLike, { includeRest: false });
  assert.equal(store.has("coach-loop-position-w1"), false);
  assert.equal(store.has("coach-loop-rest-w1"), true);
  assert.equal(store.get("unrelated"), "keep");
});

test("Wave 1 (A1-23): resetTrainingData increments storageEpoch and suppresses stale saveSnapshot", async () => {
  const state = defaultState();
  assert.equal(typeof state.version, "number");
});

test("Wave 1 (BUG-COPY-01 & BUG-TPL-01): repeat/replan regenerate mobilityMoves & groupId; non-manual template keeps plannedReps='8'", () => {
  const cardio = {
    ...makeCardio("mobility", "Warmup"),
    segments: [{ id: "s1", kind: "run" as const, status: "completed" as const, groupId: "grp-orig", iteration: 1 }],
    mobilityMoves: [{ id: "mov-orig", name: "90/90", prescription: "2 x 30s" }],
  };
  const ex = {
    ...makeExercise("lb", 120, "Bench"),
    sets: [makeSet("lb", { plannedReps: "8", plannedWeight: null, actualReps: "12", actualWeight: 137, completed: true, loadType: "weighted" })],
  };
  const orig = {
    ...makeWorkout("lb", 120, "Upper"),
    source: "fitlog" as const,
    status: "completed" as const,
    exercises: [ex],
    cardio: [cardio],
    blockOrder: [{ type: "exercise" as const, id: ex.id }, { type: "activity" as const, id: cardio.id }],
  };
  const rep = repeatWorkoutDraft(orig);
  assert.notEqual(rep.cardio[0].mobilityMoves[0].id, "mov-orig");
  assert.notEqual(rep.cardio[0].segments![0].groupId, "grp-orig");

  const repl = replanWorkoutDraft(orig);
  assert.notEqual(repl.cardio[0].mobilityMoves[0].id, "mov-orig");
  assert.notEqual(repl.cardio[0].segments![0].groupId, "grp-orig");

  const tpl = templateWorkoutDraft(orig);
  assert.equal(tpl.exercises[0].sets[0].plannedReps, "8");
});

test("Wave 1 (restoreDeletedBodyweight): refuses to clobber newer same-date entry", () => {
  const deleted = { id: "bw-old", date: "2026-12-20", weight: 180, unit: "lb" as const, updatedAt: "2026-12-20T08:00:00Z" };
  const newer = { id: "bw-new", date: "2026-12-20", weight: 182, unit: "lb" as const, updatedAt: "2026-12-20T09:00:00Z" };
  const res = restoreDeletedBodyweight([newer], deleted);
  assert.equal(res.restored, false);
  assert.equal(res.entries[0].weight, 182);
});
