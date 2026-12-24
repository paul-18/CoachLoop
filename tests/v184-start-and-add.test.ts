import assert from "node:assert/strict";
import test from "node:test";
import { activityCatalogItem, buildWorkoutItemFromCatalog, catalogItemKey, type CatalogExercise } from "../app/domain/exercise-catalog";
import { lastDoneByKey, usualActivityTypes, usuallyNextKeys } from "../app/domain/exercise-suggestions";
import { FIRST_WORKOUTS, makeFirstWorkout } from "../app/domain/first-workouts";
import { QUICK_LOG_OPTIONS, defaultState, makeCardio, makeExercise, makeSet, makeWorkout } from "../app/domain/training-types";
import { paceLine } from "../app/views/quick-activity-review";
import exercises from "../public/assets/exercises/exercises.json" with { type: "json" };

const catalog = exercises as CatalogExercise[];
const done = (date: string, sets: Record<string, [number, string][]>) => {
  const workout = { ...makeWorkout("lb", 90, date), date, status: "completed" as const, completedAt: `${date}T12:00:00.000Z` };
  workout.exercises = Object.entries(sets).map(([name, rows]) => ({ ...makeExercise("lb", 90, name), sets: rows.map(([weight, reps]) => makeSet("lb", { completed: true, loadType: "weighted", weightMode: "total", actualWeight: weight, actualReps: reps })) }));
  return workout;
};
const keyOf = (name: string) => catalogItemKey(catalog.find((item) => item.name === name)!);

test("v184: the three first workouts use real library exercises and never guess a weight", () => {
  for (const plan of FIRST_WORKOUTS) {
    const workout = makeFirstWorkout(plan, "kg", 90);
    assert.equal(workout.exercises.length, 3);
    assert.equal(workout.blockOrder.length, 3);
    for (const [index, exercise] of workout.exercises.entries()) {
      const item = catalog.find((entry) => entry.name === exercise.name);
      assert.equal(item?.slug, plan.exercises[index]!.slug, exercise.name);
      assert.equal(item?.trackingType, plan.exercises[index]!.tracking);
      for (const set of exercise.sets) {
        assert.ok(set.plannedReps); assert.equal(set.plannedWeight, null); assert.equal(set.actualWeight, null); assert.equal(set.actualReps, ""); assert.equal(set.completed, false);
      }
    }
  }
  assert.equal(makeFirstWorkout(FIRST_WORKOUTS[2]!, "lb", 90).exercises[2]!.sets[0]!.weightMode, "total");
});

test("v184: what usually comes next is learned from finished workouts, needs two sightings, and skips what is already here", () => {
  const state = defaultState();
  state.workouts = [
    done("2026-12-01", { "Bench Press": [[185, "5"]], "Lat Pulldown": [[120, "10"]], "Push-Up": [[0, "20"]] }),
    done("2026-12-08", { "Barbell Bench Press": [[190, "5"], [195, "3"]], "Lat Pulldown": [[130, "10"]] }),
    { ...done("2026-12-09", { "Barbell Bench Press": [[190, "5"]], "Barbell Back Squat": [[250, "5"]] }), status: "planned" as const },
  ];
  const current = { exercises: [makeExercise("lb", 90, "Barbell Bench Press")] };
  assert.deepEqual(usuallyNextKeys(state, catalog, current), [keyOf("Lat Pulldown")]);
  assert.deepEqual(usuallyNextKeys(state, catalog, { exercises: [makeExercise("lb", 90, "New exercise")] }), []);
  assert.deepEqual(usuallyNextKeys(state, catalog, null), []);
  const last = lastDoneByKey(state, catalog);
  assert.equal(last.get(keyOf("Barbell Bench Press")), "195 lb × 3");
  assert.equal(last.get(keyOf("Lat Pulldown")), "130 lb × 10");
  assert.equal(last.has(keyOf("Barbell Back Squat")), false, "a plan is not something you did");
});

test("v184: last-done text is plain for bodyweight, added weight, per hand and timed sets", () => {
  const state = defaultState();
  const workout = done("2026-12-01", {});
  const add = (name: string, changes: Parameters<typeof makeSet>[1]) => workout.exercises.push({ ...makeExercise("lb", 90, name), sets: [makeSet("lb", { completed: true, ...changes })] });
  add("Push-Up", { loadType: "bodyweight", actualReps: "24" });
  add("Pull-Up", { loadType: "bodyweight", weightMode: "added", actualWeight: 25, actualReps: "8" });
  add("Flat Dumbbell Bench Press", { loadType: "weighted", weightMode: "per_hand", actualWeight: 60, actualReps: "8" });
  add("Plank", { loadType: "bodyweight", actualReps: "45 sec" });
  state.workouts = [workout];
  const last = lastDoneByKey(state, catalog);
  assert.deepEqual(["Push-Up", "Pull-Up", "Flat Dumbbell Bench Press", "Plank"].map((name) => last.get(keyOf(name))), ["24 reps", "+25 lb × 8", "60 lb each × 8", "45 sec"]);
});

test("v184: activities are ordered by use, and a picture adds the same activity as Today does", () => {
  const session = (type: Parameters<typeof makeCardio>[0], completed = true) => ({ ...makeWorkout("lb", 90, "x"), status: "completed" as const, cardio: [{ ...makeCardio(type), completed }] });
  assert.deepEqual(usualActivityTypes([session("ruck"), session("run"), session("run"), session("yoga", false)]), ["run", "ruck"]);
  for (const { type } of QUICK_LOG_OPTIONS) {
    const item = activityCatalogItem(type);
    assert.ok(item.svg, type);
    const built = buildWorkoutItemFromCatalog(item, "lb", 90);
    assert.equal(built.kind, "activity");
    if (built.kind === "activity") { assert.equal(built.activity.activityType, type); assert.equal(built.activity.name, makeCardio(type).name); }
  }
});

test("v184: pace is worked out only when both numbers are there", () => {
  const line = (activityType: NonNullable<Parameters<typeof makeCardio>[0]>, actualDistanceKm: number | null, actualDurationMin: number | null) => paceLine({ activityType, actualDistanceKm, actualDurationMin });
  assert.equal(line("run", 5, 28.5), "Pace 5:42 per km");
  assert.equal(line("run", 5, null), "");
  assert.equal(line("run", 0, 20), "");
  assert.equal(line("row", 2, 8), "Pace 2:00 per 500 m");
  assert.equal(line("swim", 1, 20), "Pace 2:00 per 100 m");
  assert.equal(line("bike", 20, 60), "Speed 20.0 km per hour");
  assert.equal(line("yoga", null, 30), "");
});
