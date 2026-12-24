import assert from "node:assert/strict";
import test from "node:test";
import { activityCatalogItem, buildWorkoutItemFromCatalog } from "../app/domain/exercise-catalog";
import { weekHeadline } from "../app/domain/progress-overview";
import { defaultState } from "../app/domain/training-types";
import { parseBackup } from "../app/persistence/backup-tools";

test("v192: a new ruck or sled effort starts in the unit from Settings", () => {
  for (const type of ["ruck", "force"] as const) {
    const built = buildWorkoutItemFromCatalog(activityCatalogItem(type), "kg", 90);
    assert.equal(built.kind, "activity");
    if (built.kind === "activity") assert.deepEqual([built.activity.ruckLoadUnit, built.activity.effortLoadUnit], ["kg", "kg"]);
  }
});

test("v192: the first week is not compared with an empty one", () => {
  const week = (sessions: number, change: number) => weekHeadline({ current: { sessions }, deltas: { sessions: change } } as Parameters<typeof weekHeadline>[0]);
  assert.equal(week(0, 0).note, "Finish one and your week shows up here");
  assert.equal(week(3, 0).note, "Same as this time last week");
  assert.equal(week(0, -2).note, "2 fewer than this time last week");
});

test("v192: a damaged bodyweight list is named in plain words", () => {
  const state = typeof defaultState === "function" ? (defaultState as () => object)() : defaultState;
  assert.throws(() => parseBackup(JSON.stringify({ ...state, bodyweightEntries: {} })), /bodyweight/i);
  assert.throws(() => parseBackup(JSON.stringify({ ...state, bodyweightEntries: {} })), (error: Error) => !error.message.includes("is not a function"));
});
