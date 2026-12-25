import assert from "node:assert/strict";
import test from "node:test";
import { LIFTS_SECTIONS, liftsOrder } from "../app/domain/display-preferences";
import { defaultState } from "../app/domain/training-types";
import { parseBackup, serializeBackup } from "../app/persistence/backup-tools";
import { mergeTrainingStates } from "../app/persistence/cloud-sync";
import { prepareLoadedState } from "../app/persistence/migrations";

test("v205: the Lifts page keeps its usual order until it is changed", () => {
  assert.deepEqual(liftsOrder(), [...LIFTS_SECTIONS]);
  assert.deepEqual(liftsOrder(["coverage"]), ["coverage", "trends", "balance", "benchmarks"]);
  assert.deepEqual(liftsOrder(["benchmarks", "coverage", "balance", "trends"]), ["benchmarks", "coverage", "balance", "trends"]);
});

test("v205: the Lifts order survives a backup and a merge, and old logs load without it", () => {
  const plain = defaultState();
  const mine = { ...plain, settings: { ...plain.settings, liftsOrder: ["coverage" as const, "balance" as const, "trends" as const, "benchmarks" as const] }, settingsUpdatedAt: "2026-12-25T10:00:00.000Z" };
  assert.deepEqual(parseBackup(serializeBackup(mine)).settings.liftsOrder, mine.settings.liftsOrder);
  assert.deepEqual(mergeTrainingStates(plain, mine).settings.liftsOrder, mine.settings.liftsOrder);
  assert.deepEqual(mergeTrainingStates(mine, plain).settings.liftsOrder, mine.settings.liftsOrder);
  assert.equal(prepareLoadedState(plain).settings.liftsOrder, undefined);
  assert.throws(() => prepareLoadedState({ ...plain, settings: { ...plain.settings, liftsOrder: ["trends", "trends"] } } as never));
});
