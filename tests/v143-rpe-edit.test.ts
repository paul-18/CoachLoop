import assert from "node:assert/strict";
import test from "node:test";
import { APP_RELEASE } from "../app/app-release";
import { editedSet } from "../app/domain/completion";
import { makeSet } from "../app/domain/training-types";

test("v149: APP_RELEASE is v144", () => {
  assert.equal(APP_RELEASE, "v149");
});

test("v149: editedSet keeps completed set complete across valid RPE and RIR edits", () => {
  const stamp = "2026-12-03T20:00:00.000Z";
  const initial = makeSet("lb", {
    completed: true,
    actualReps: "8",
    actualWeight: 185,
    loadType: "weighted",
    rpe: "8",
  });

  const toHalf = editedSet(initial, { rpe: "8.5", rir: "" }, stamp);
  assert.equal(toHalf.completed, true);
  assert.equal(toHalf.rpe, "8.5");

  const toNine = editedSet(toHalf, { rpe: "9", rir: "" }, stamp);
  assert.equal(toNine.completed, true);
  assert.equal(toNine.rpe, "9");

  const cleared = editedSet(toNine, { rpe: "", rir: "" }, stamp);
  assert.equal(cleared.completed, true);
  assert.equal(cleared.rpe, "");

  const rirZero = editedSet(cleared, { rir: "0", rpe: "" }, stamp);
  assert.equal(rirZero.completed, true);
  assert.equal(rirZero.rir, "0");

  const rpeTen = editedSet(rirZero, { rpe: "10", rir: "" }, stamp);
  assert.equal(rpeTen.completed, true);
  assert.equal(rpeTen.rpe, "10");
});
