import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { parseWod, wodText } from "../app/domain/crossfit";
import { buildDemoState } from "../app/domain/demo-session";
import { buildWorkoutItemFromCatalog, loadExerciseCatalog } from "../app/domain/exercise-catalog";
import { exerciseMappingEntries } from "../app/domain/training-coverage";
import { defaultState, makeBlankWorkout } from "../app/domain/training-types";
import { isPlainPlan, parseFitlog } from "../app/interchange/fitlog";
import { prepareLoadedState } from "../app/persistence/migrations";
import { backupChanges, restoredState } from "../app/persistence/backup-tools";

const plan = (...lines: string[]) => ["[FITLOG:3]", "WORKOUT|Board|2030-01-01", ...lines, "[/FITLOG]"].join("\n");

test("v202: a thousand written with a comma stays one number in a CrossFit workout", () => {
  assert.deepEqual(parseWod("3 rounds for time: 1,000 m row, 50 thrusters 45 lb")?.moves, ["1000 m row", "50 thrusters 45 lb"]);
  assert.deepEqual(parseWod("For time\n2,000 m row\n10,000 m bike")?.moves, ["2000 m row", "10000 m bike"]);
  // Typed on the CrossFit screen, one move on each line.
  assert.equal(wodText({ format: "amrap", minutes: 20, rounds: null, scheme: "", moves: ["1,000 m row", "run 1,5 km, easy"] }).includes("1000 m row"), true);
  // Commas that part moves still do.
  assert.deepEqual(parseWod("10 min AMRAP: 5 burpees, 100 m run,10 squats")?.moves, ["5 burpees", "100 m run", "10 squats"]);
});

test("v202: a WOD line is read whatever TYPE the AI wrote above it", () => {
  for (const type of ["circuit", "other", "crossfit"]) {
    const activity = parseFitlog(plan("CARDIO|Cindy", `TYPE|${type}`, "WOD|20 min AMRAP: 5 pull-ups, 10 push-ups"), "lb", {}).cardio[0]!;
    assert.equal(activity.activityType, "circuit", type);
    assert.equal(activity.intervals, "20 min AMRAP: 5 pull-ups, 10 push-ups", type);
  }
  assert.throws(() => parseFitlog(plan("CARDIO|Cindy", "TYPE|circuit", "TYPE|run", "WOD|20 min AMRAP: 5 pull-ups"), "lb", {}), /already supplied/);
});

test("v202: a side plank is a hold with sets, not an activity that asks for kilometres", async () => {
  const original = globalThis.fetch;
  globalThis.fetch = (async () => new Response(readFileSync("public/assets/exercises/exercises.json", "utf8"))) as typeof fetch;
  try {
    const item = (await loadExerciseCatalog()).find((entry) => entry.slug === "side-plank")!;
    assert.equal(item.trackingType, "bodyweight_optional_load_time");
    assert.equal(buildWorkoutItemFromCatalog(item, "lb", 60).kind, "exercise");
  } finally { globalThis.fetch = original; }
});

test("v202: the empty exercise of a blank workout is not in the muscles list", () => {
  const state = { ...defaultState(), workouts: [makeBlankWorkout("lb", 60)] };
  assert.deepEqual(exerciseMappingEntries(state), []);
});

test("v202: FITLOG lines with bullets or stars are not called normal words", () => {
  assert.equal(isPlainPlan("- **EXERCISE|Bench Press**\n- SET|5|100 lb total"), false);
  assert.equal(isPlainPlan("- Bench press 5x5 at 100 lb"), true);
});

test("v202: combining a log with its own backup says nothing changed", () => {
  const state = prepareLoadedState(buildDemoState());
  const merged = restoredState(state, structuredClone(state));
  assert.deepEqual(backupChanges(state, merged).sections, []);
  assert.deepEqual(backupChanges(state, { ...merged, bodyweightEntries: merged.bodyweightEntries.slice(1) }).sections, ["bodyweightEntries"]);
});
