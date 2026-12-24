import assert from "node:assert/strict";
import test from "node:test";

import { defaultState, localDate, makeCardio } from "../app/domain/training-types";
import { APP_RELEASE } from "../app/app-release";
import { hyroxPreset, makeHyroxWorkout } from "../app/domain/hyrox";
import { sanitizeActivityForTypeChange } from "../app/domain/activity-logging";
import { weeklyCards } from "../app/domain/weekly-cards";
import { recoverDeleted } from "../app/persistence/backup-tools";
import { mergeTrainingStates } from "../app/persistence/cloud-sync";
import { mergeConcurrentState } from "../app/persistence/field-conflicts";
import { localScopeSuffix } from "../app/persistence/local-scope";
import { validateSyncedState } from "../app/persistence/training-validation";

test("v149: APP_RELEASE is v144", () => {
  assert.equal(APP_RELEASE, "v171");
});

test("v149: mergeConcurrentState preserves merged nested benchmark attempts instead of overwriting with remote", () => {
  const base = defaultState();
  base.benchmarks = [{
    id: "bm-1",
    name: "5K Run",
    protocol: "Road",
    result: "22:00",
    testedOn: "2026-12-01",
    retestDays: 30,
    updatedAt: "2026-12-01T12:00:00.000Z",
    attempts: [{ id: "att-1", date: "2026-12-01", result: "22:00", protocol: "Road", updatedAt: "2026-12-01T12:00:00.000Z" }],
  }];

  const local = structuredClone(base);
  local.benchmarks![0].attempts!.push({ id: "att-local", date: "2026-12-03", result: "21:30", protocol: "Road", updatedAt: "2026-12-03T12:00:00.000Z" });
  local.benchmarks![0].updatedAt = "2026-12-03T12:00:00.000Z";

  const remote = structuredClone(base);
  remote.benchmarks![0].attempts!.push({ id: "att-remote", date: "2026-12-04", result: "21:15", protocol: "Road", updatedAt: "2026-12-04T12:00:00.000Z" });
  remote.benchmarks![0].updatedAt = "2026-12-04T12:00:00.000Z";

  const { state } = mergeConcurrentState(base, local, remote, "dev-1");
  const ids = (state.benchmarks?.[0]?.attempts ?? []).map(a => a.id);
  assert.equal(ids.includes("att-local"), true);
  assert.equal(ids.includes("att-remote"), true);
});

test("v149: mergeTrainingStates keeps exerciseAliases from both sides (v170) and clears benchmark result when all attempts deleted", () => {
  const local = defaultState();
  local.exerciseAliases = { "Bench": "Barbell Bench Press" };
  local.exerciseAliasesUpdatedAt = "2026-12-05T10:00:00.000Z";

  const remote = defaultState();
  remote.exerciseAliases = { "Bench": "Barbell Bench Press", "Old Alias": "Squat" };
  remote.exerciseAliasesUpdatedAt = "2026-12-01T10:00:00.000Z";

  local.benchmarks = [{
    id: "bm-del",
    name: "Pull-ups",
    protocol: "Strict",
    result: "",
    testedOn: null,
    retestDays: null,
    updatedAt: "2026-12-05T10:00:00.000Z",
    attempts: [],
    deletedAttemptIds: ["att-1"],
  }];
  remote.benchmarks = [{
    id: "bm-del",
    name: "Pull-ups",
    protocol: "Strict",
    result: "10",
    testedOn: "2026-12-01",
    retestDays: null,
    updatedAt: "2026-12-01T10:00:00.000Z",
    attempts: [{ id: "att-1", date: "2026-12-01", result: "10", protocol: "Strict", updatedAt: "2026-12-01T10:00:00.000Z" }],
  }];

  const merged = mergeTrainingStates(local, remote);
  assert.equal("Old Alias" in merged.exerciseAliases, true);
  assert.equal(merged.benchmarks?.[0]?.attempts?.length, 0);
  assert.equal(merged.benchmarks?.[0]?.result, "");
  assert.equal(merged.benchmarks?.[0]?.testedOn, null);
});

test("v149: recoverDeleted restores deleted benchmark attempts with fresh IDs", () => {
  const current = defaultState();
  current.benchmarks = [{
    id: "bm-1",
    name: "5K",
    protocol: "Road",
    result: "",
    testedOn: null,
    retestDays: null,
    updatedAt: "2026-12-05T10:00:00.000Z",
    attempts: [],
    deletedAttemptIds: ["att-1"],
  }];

  const backup = defaultState();
  backup.benchmarks = [{
    id: "bm-1",
    name: "5K",
    protocol: "Road",
    result: "20:00",
    testedOn: "2026-12-01",
    retestDays: null,
    updatedAt: "2026-12-01T10:00:00.000Z",
    attempts: [{ id: "att-1", date: "2026-12-01", result: "20:00", protocol: "Road", updatedAt: "2026-12-01T10:00:00.000Z" }],
  }];

  const recovered = recoverDeleted(current, backup);
  const recAttempt = recovered.benchmarks?.[0]?.attempts?.[0];
  assert.ok(recAttempt);
  assert.notEqual(recAttempt.id, "att-1");
  assert.ok(recAttempt.id.startsWith("recovered-"));
});

test("v149: validateSyncedState rejects overlapping benchmark attempts and deletedAttemptIds and oversized coachProfile", () => {
  const overlapState = defaultState();
  overlapState.benchmarks = [{
    id: "bm-1",
    name: "5K",
    protocol: "Road",
    result: "20:00",
    testedOn: "2026-12-01",
    retestDays: null,
    updatedAt: "2026-12-01T10:00:00.000Z",
    attempts: [{ id: "att-1", date: "2026-12-01", result: "20:00", protocol: "Road", updatedAt: "2026-12-01T10:00:00.000Z" }],
    deletedAttemptIds: ["att-1"],
  }];
  assert.throws(() => validateSyncedState(overlapState), /Benchmark attempt att-1/);

  const hugeProfileState = defaultState();
  hugeProfileState.coachProfile = "x".repeat(52 * 1024 * 1024 + 1);
  assert.throws(() => validateSyncedState(hugeProfileState));
});

test("v149: weeklyCards respects explicit user selection without force-appending hyrox", () => {
  const state = defaultState();
  const hyrox = makeHyroxWorkout("men_open", hyroxPreset("men_open").slice(0, 2));
  hyrox.status = "completed";
  hyrox.date = localDate();
  hyrox.completedAt = new Date().toISOString();
  state.workouts = [hyrox];
  state.settings.weeklyCards = ["strength", "run"];

  const cards = weeklyCards(state);
  assert.deepEqual(cards.map(c => c.id), ["strength", "run"]);
});

test("v149: localScopeSuffix avoids splitting IndexedDB on /CoachLoop/* and root / subpaths", () => {
  assert.equal(localScopeSuffix("/CoachLoop/"), "");
  assert.equal(localScopeSuffix("/CoachLoop/test-subpath"), "");
  assert.equal(localScopeSuffix("/test-subpath", "/"), "");
  assert.equal(localScopeSuffix("/fork/test-subpath", "/fork/"), "");
  assert.equal(localScopeSuffix("/other-fork", "/CoachLoop/"), ":/other-fork");
});

test("v149: sanitizeActivityForTypeChange preserves loggingStyle 'efforts' when switching to 'other' with retained efforts", () => {
  const force = makeCardio("force");
  force.loggingStyle = "efforts";
  force.efforts = [{ id: "e1", plannedDistanceM: 20, actualDistanceM: 20, plannedDurationSec: null, actualDurationSec: null, plannedLoad: 180, actualLoad: 180, completed: true }];
  const switched = sanitizeActivityForTypeChange(force, "other");
  assert.equal(switched.loggingStyle, "efforts");
  assert.equal(switched.efforts?.length, 1);
});
