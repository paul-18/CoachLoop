import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { duplicateNameGroups, linkNames, listedExercise, loggedExerciseNames, nameToKeep, separateNames } from "../app/domain/exercise-aliases";
import { findCatalogMatch, loadExerciseCatalog, recentCatalogItems } from "../app/domain/exercise-catalog";
import { exerciseIdentity } from "../app/domain/exercise-identity";
import { musclesTrained } from "../app/domain/today-recap";
import { defaultState, makeExercise, makeSet, makeWorkout, type WorkoutSession } from "../app/domain/training-types";

globalThis.fetch = (async () => new Response(readFileSync(new URL("../public/assets/exercises/exercises.json", import.meta.url)))) as typeof fetch;
const done = (name: string, date: string): WorkoutSession => ({ ...makeWorkout("lb", 90, "Gym"), date, status: "completed", completedAt: `${date}T10:00:00.000Z`, cardio: [], exercises: [{ ...makeExercise("lb", 90, name), sets: [makeSet("lb", { plannedReps: "5", plannedWeight: 100, actualReps: "5", actualWeight: 100, completed: true })] }] });
const log = (...names: string[]) => ({ ...defaultState(), workouts: names.map((name, index) => done(name, `2026-12-${10 + index}`)) });

test("v228: two names of one exercise are asked about once, and never joined by themselves", async () => {
  const catalog = await loadExerciseCatalog();
  const state = log("Back Squat", "Barbell Back Squat", "Back Squat", "Goblet Squat", "Face Pull", "Face Pulls", "Squat");
  const names = loggedExerciseNames(state), listed = listedExercise(catalog);
  const groups = duplicateNameGroups(names, {}, listed);
  assert.deepEqual(groups.map((group) => group.map((item) => item.name)), [["Back Squat", "Barbell Back Squat"], ["Face Pull", "Face Pulls"]]);
  assert.equal(nameToKeep(groups[0]!, () => false), "Back Squat", "the name used most");
  assert.equal(nameToKeep(groups[1]!, (name) => name === "Face Pulls"), "Face Pulls", "a draw goes to the exercise list");
  assert.notEqual(exerciseIdentity("Back Squat"), exerciseIdentity("Barbell Back Squat"));

  const pair = groups[0]!.map((item) => item.name);
  const joined = linkNames({}, pair, "Back Squat");
  assert.equal(exerciseIdentity("Barbell Back Squat", joined), exerciseIdentity("Back Squat", joined));
  assert.equal(duplicateNameGroups(names, joined, listed).length, 1);
  assert.equal(duplicateNameGroups(names, separateNames({}, pair), listed).length, 1, "kept apart is not asked again");
});

test("v228: an exercise you made yourself is not taken for one in the list", async () => {
  const catalog = await loadExerciseCatalog();
  const own = [{ id: "own", name: "Back Squat", category: "Legs", trackingType: "weight_reps" as const, createdAt: "2026-12-01T00:00:00.000Z", updatedAt: "2026-12-01T00:00:00.000Z" }];
  assert.equal(duplicateNameGroups(loggedExerciseNames(log("Back Squat", "Barbell Back Squat")), {}, listedExercise(catalog, own)).length, 0);
});

test("v228: short names borrow a drawing and nothing else", async () => {
  const catalog = await loadExerciseCatalog();
  for (const [name, slug] of [["Squat", "back-squat"], ["Leg Curls", "lying-leg-curl"], ["Lunges", "walking-lunge"], ["Shoulder Press", "dumbbell-shoulder-press"], ["Incline Bench", "incline-bench-press"], ["Crunches", "crunch"], ["Tricep Extension", "low-cable-triceps-extension"], ["OHP", "overhead-press"]] as const) {
    const match = findCatalogMatch(name, catalog);
    assert.equal(match?.svg, `svgs/${slug}.svg`, name);
    assert.equal(match?.name, name);
    assert.equal(match?.borrowedPicture, true);
    assert.equal(listedExercise(catalog)(name), "");
  }
  assert.equal(findCatalogMatch("Back Squat", catalog)?.borrowedPicture, undefined);
  assert.equal(findCatalogMatch("Good Morning", catalog), null, "no fitting drawing");

  const [recent] = recentCatalogItems(log("Squat"), catalog);
  assert.deepEqual([recent?.name, recent?.svg, recent?.slug], ["Squat", "svgs/back-squat.svg", ""]);
});

test("v228: every borrowed drawing is in the exercise list", async () => {
  const slugs = new Set((await loadExerciseCatalog()).map((item) => item.slug));
  const source = readFileSync(new URL("../app/domain/exercise-catalog.ts", import.meta.url), "utf8");
  const block = source.slice(source.indexOf("const BORROWED_PICTURES"), source.indexOf("const compactName ="));
  const used = [...block.matchAll(/^ {2}"([a-z0-9-]+)": \[/gm)].map((match) => match[1]!);
  assert.ok(used.length > 20);
  assert.deepEqual(used.filter((slug) => !slugs.has(slug)), []);
});

test("v228: the muscles for the day come from every workout", () => {
  const state = log("Lat Pulldown", "Barbell Back Squat");
  assert.deepEqual(musclesTrained(state, state.workouts[0]!), ["Lats"]);
  assert.deepEqual([...musclesTrained(state, state.workouts)].sort(), ["Lats", "Quads"]);
});
