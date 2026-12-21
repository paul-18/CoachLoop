import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";

import { APP_RELEASE } from "../app/app-release";
import { defaultCoachDraft, resolveCoachOptionsFromDraft } from "../app/domain/coach-draft";
import { completedSetValues } from "../app/domain/completion";
import {
  buildWorkoutItemFromCatalog,
  exerciseSvgUrl,
  findCatalogMatch,
  type CatalogExercise,
} from "../app/domain/exercise-catalog";
import {
  defaultState,
  localDate,
  makeSet,
  makeWorkout,
  type CustomExerciseEntry,
  type TrainingState,
} from "../app/domain/training-types";
import { buildCoachPrompt } from "../app/interchange/coach-export";
import { parseFitlog, workoutToFitlogV3 } from "../app/interchange/fitlog";
import { mergeRestoredState } from "../app/persistence/cloud-sync";
import { prepareLoadedState } from "../app/persistence/migrations";

test("v165: all 115 exercises.json entries resolve to valid .svg files on disk and APP_RELEASE is v166", () => {
  assert.equal(APP_RELEASE, "v166");
  const jsonPath = path.join(process.cwd(), "public/assets/exercises/exercises.json");
  const catalog = JSON.parse(fs.readFileSync(jsonPath, "utf8")) as CatalogExercise[];
  assert.equal(catalog.length, 115);

  const slugs = new Set<string>();
  for (const item of catalog) {
    assert.ok(item.slug && !slugs.has(item.slug), `Unique slug required for ${item.name}`);
    slugs.add(item.slug);
    const url = exerciseSvgUrl(item.svg);
    assert.ok(url && url.startsWith("./assets/exercises/"), `Relative SVG URL for ${item.name}`);
    const fileOnDisk = path.join(process.cwd(), "public", url.slice(2));
    assert.ok(fs.existsSync(fileOnDisk), `Missing SVG on disk: ${fileOnDisk}`);
    const svgText = fs.readFileSync(fileOnDisk, "utf8");
    assert.match(svgText, /<svg\b/);
  }
});

test("v165: all 7 trackingTypes map safely to Coach Loop items, match aliases, and round-trip FITLOG v3 + customExercises backups", () => {
  const catalog = JSON.parse(
    fs.readFileSync(path.join(process.cwd(), "public/assets/exercises/exercises.json"), "utf8"),
  ) as CatalogExercise[];

  // Alias match (#3 Smith Barbell Press -> Smith Machine Bench Press)
  const smith = findCatalogMatch("Smith Barbell Press", catalog);
  assert.equal(smith?.name, "Smith Machine Bench Press");
  assert.equal(smith?.slug, "smith-machine-bench-press");

  // One representative per trackingType
  const sampleSlugs = [
    "bench-press",          // weight_reps
    "pull-up",              // bodyweight_optional_load
    "push-up",              // bodyweight_optional_load / bodyweight_reps
    "box-jumps",            // bodyweight_reps
    "plank",                // bodyweight_optional_load_time
    "ruck-march",           // weight_distance_time -> ruck
    "sled-push-tank",       // weight_distance_time -> force efforts
    "running",              // distance_time -> run
    "water-polo",           // time -> water_polo
  ];

  const workout = makeWorkout("lb", 90, "Catalog Mapping Test");
  workout.exercises = [];
  workout.cardio = [];
  workout.blockOrder = [];

  for (const slug of sampleSlugs) {
    const item = catalog.find((c) => c.slug === slug);
    assert.ok(item, `Missing catalog item ${slug}`);
    const built = buildWorkoutItemFromCatalog(item, "lb", 90);
    if (built.kind === "exercise") {
      // Blank-reps invariant preserved
      assert.equal(built.exercise.sets[0]?.plannedReps, "");
      built.exercise.sets = built.exercise.sets.map((s) => ({ ...s, plannedReps: "8" }));
      workout.exercises.push(built.exercise);
      workout.blockOrder.push({ type: "exercise", id: built.exercise.id });
    } else {
      workout.cardio.push(built.activity);
      workout.blockOrder.push({ type: "activity", id: built.activity.id });
    }
  }

  const exported = workoutToFitlogV3(workout);
  const reparsed = parseFitlog(exported);
  assert.equal(reparsed.exercises.length, 5);
  assert.equal(reparsed.cardio.length, 4);

  // customExercises survive validation + merge-restore
  const custom: CustomExerciseEntry = {
    id: "cex-1",
    name: "Zercher Squat",
    category: "Legs",
    trackingType: "weight_reps",
    svgSlug: "barbell-squat",
    updatedAt: "2026-12-21T10:00:00.000Z",
  };
  const local: TrainingState = { ...defaultState(), customExercises: [custom] };
  const loaded = prepareLoadedState(local);
  assert.equal(loaded.customExercises?.[0]?.name, "Zercher Squat");
  const merged = mergeRestoredState(defaultState(), loaded);
  assert.equal(merged.customExercises?.[0]?.name, "Zercher Squat");
});

test("v165: Failure set and Drop set clear completedAsPlanned and export cleanly to Coach brief", () => {
  const set = makeSet("lb", {
    loadType: "weighted",
    plannedWeight: 185,
    plannedReps: "8",
    plannedRir: "2",
    failure: true,
    dropSet: true,
  });
  const values = completedSetValues(set);
  assert.equal(values.completedAsPlanned, false);

  const today = localDate();
  const workout = makeWorkout("lb", 90, "Intensity Modifiers");
  workout.date = today;
  workout.status = "completed";
  workout.completedAt = `${today}T12:00:00.000Z`;
  workout.exercises[0]!.sets = [
    {
      ...set,
      actualWeight: 185,
      actualReps: "8",
      completed: true,
      completedAsPlanned: false,
    },
  ];
  const state: TrainingState = { ...defaultState(), workouts: [workout] };
  const opts = resolveCoachOptionsFromDraft(defaultCoachDraft(), state);
  const brief = buildCoachPrompt(state, { ...opts, days: 7 });
  assert.match(brief, /185 lb total × 8 \(drop set, to failure\); planned 185 lb total × 8 @ target RIR 2/);
});
