import assert from "node:assert/strict";
import test from "node:test";

import { activeAliases, duplicateNameGroups, linkNames, loggedExerciseNames, separateNames } from "../app/domain/exercise-aliases";
import { findCatalogMatch, type CatalogExercise } from "../app/domain/exercise-catalog";
import { canonicalExerciseName, exerciseIdentity, nameMatchesQuery } from "../app/domain/exercise-identity";
import { exerciseMemory } from "../app/domain/exercise-memory";
import { defaultState, makeExercise, makeSet, makeWorkout, type TrainingSet } from "../app/domain/training-types";
import { parseFitlog } from "../app/interchange/fitlog";
import { mergeTrainingStates } from "../app/persistence/cloud-sync";
import { validateSyncedState } from "../app/persistence/training-validation";
import { clearRedownloadableFiles } from "../app/pwa/free-space";

const done = (reps: string, weight: number | null, more: Partial<TrainingSet> = {}) => makeSet("lb", { completed: true, loadType: "weighted", weightMode: "total", actualReps: reps, actualWeight: weight, ...more });
const session = (name: string, date: string, sets = [done("5", 100)]) => {
  const workout = makeWorkout("lb", 90);
  return { ...workout, status: "completed" as const, date, completedAt: `${date}T12:00:00.000Z`, exercises: [{ ...makeExercise("lb", 90), name, sets }] };
};

test("v170: search ignores punctuation, spacing, plurals, accents and word order", () => {
  for (const [text, query] of [["Pull-Up", "pullup"], ["Pull-Up", "pull ups"], ["Farmer's Carry", "farmers carry"], ["Farmer's Carry", "carry farmer"], ["Barbell Deadlift", "dead lift"], ["Développé Couché", "developpe"], ["Lat Pulldown", "lat pull down"], ["🏋️", "🏋️"]])
    assert.ok(nameMatchesQuery(text, query), `${query} → ${text}`);
  assert.ok(!nameMatchesQuery("Bench Press", "squat"));
  assert.ok(!nameMatchesQuery("Day 10", "day 1"));
  assert.ok(!nameMatchesQuery("Bench Press", "!!"));
});

test("v170: spelling variants find artwork, and a user link still wins", () => {
  const item = (name: string): CatalogExercise => ({ id: name, slug: name, name, category: "Arms", svg: "svgs/x.svg", trackingType: "weight_reps", aliases: [] });
  const catalog = [item("Hammer Curl"), item("Leg Curl")];
  assert.equal(findCatalogMatch("hammer-curls", catalog)?.name, "Hammer Curl");
  assert.equal(findCatalogMatch("Hammer Curls", catalog, [], { "hammer curls": "Leg Curl" })?.name, "Leg Curl");
  assert.equal(findCatalogMatch("constructor", catalog), null);
});

test("v170: only spelling variants are suggested, never different exercises", () => {
  const state = { ...defaultState(), workouts: [
    session("Farmer's Carry", "2026-12-01"), session("Farmer Carry", "2026-12-02"), session("Farmer Carry", "2026-12-03"),
    session("Romanian Deadlift", "2026-12-01"), session("Dumbbell Romanian Deadlift", "2026-12-02"),
    { ...session("Farmers Carries", "2026-12-05"), status: "planned" as const },
  ] };
  const names = loggedExerciseNames(state);
  assert.deepEqual(names.find((item) => item.name === "Farmer Carry"), { key: "farmer carry", name: "Farmer Carry", workouts: 2, sets: 2 });
  const groups = duplicateNameGroups(names, {});
  assert.deepEqual(groups.map((group) => group.map((item) => item.name)), [["Farmer Carry", "Farmer's Carry"]]);
  const linked = linkNames({}, groups[0].map((item) => item.name), "Farmer's Carry");
  assert.equal(duplicateNameGroups(names, linked).length, 0);
  assert.equal(exerciseIdentity("farmer  carry", linked), exerciseIdentity("Farmer's Carry", linked));
  assert.equal(duplicateNameGroups(names, separateNames({}, ["Farmer Carry", "Farmer's Carry"])).length, 0, "Keep separate is remembered");
});

test("v170: reversing a link leaves no loop, and chains resolve", () => {
  let aliases = linkNames({}, ["A press"], "B press");
  aliases = linkNames(aliases, ["B press"], "A press");
  assert.equal(canonicalExerciseName("B press", aliases), "A press");
  assert.equal(canonicalExerciseName("A press", aliases), "A press");
  aliases = linkNames(aliases, ["A press"], "C press");
  assert.equal(canonicalExerciseName("B press", aliases), "C press");
  assert.deepEqual(activeAliases(separateNames(aliases, ["A press", "B press"])), []);
});

test("v170: links from both devices survive a merge, and an unlinked name stays unlinked", () => {
  const phone = { ...defaultState(), exerciseAliases: separateNames(linkNames({}, ["Rope Pushdown"], "Cable Pushdown"), ["Farmer Carry"]), exerciseAliasesUpdatedAt: "2026-12-20T10:00:00.000Z" };
  const backup = { ...defaultState(), exerciseAliases: { "farmer carry": "Farmer's Carry", "db row": "Dumbbell Row" }, exerciseAliasesUpdatedAt: "2026-12-01T10:00:00.000Z" };
  for (const merged of [mergeTrainingStates(phone, backup), mergeTrainingStates(backup, phone)]) {
    const { exerciseAliases } = validateSyncedState(JSON.parse(JSON.stringify(merged)));
    assert.equal(canonicalExerciseName("Farmer Carry", exerciseAliases), "Farmer Carry");
    assert.equal(canonicalExerciseName("DB row", exerciseAliases), "Dumbbell Row");
    assert.equal(canonicalExerciseName("Rope Pushdown", exerciseAliases), "Cable Pushdown");
  }
});

test("v170: Last 3 shows only recorded work, keeps missing effort blank, and compares like with like", () => {
  const entries = [
    { date: "2026-12-20", notes: "Felt strong", sets: [done("8", 95, { warmup: true }), done("6", 195, { rpe: "8" }), done("6", 195, { rpe: "8" }), makeSet("lb", { plannedReps: "6", plannedWeight: 300 })] },
    { date: "2026-12-13", sets: [makeSet("lb", { skipped: true })] },
    { date: "2026-12-10", sets: [done("10", 175)] },
    { date: "2026-12-06", sets: [done("6", 185, { rir: "0" })] },
    { date: "2026-12-01", sets: [done("6", 100)] },
  ];
  const memory = exerciseMemory(entries, "lb");
  assert.deepEqual(memory.rows.map((row) => row.date), ["2026-12-20", "2026-12-10", "2026-12-06"]);
  assert.equal(memory.rows[0].lines.length, 1);
  assert.match(memory.rows[0].lines[0].text, /195 lb.*× 6 \(2 sets\)/);
  assert.deepEqual([memory.rows[0].lines[0].rir, memory.rows[2].lines[0].rir], ["", "0"]);
  assert.deepEqual(memory.trend, { delta: 10, unit: "lb", since: "2026-12-06" });
  assert.equal(exerciseMemory([entries[0], entries[2]], "lb").trend, null, "different reps are not compared");
  assert.equal(exerciseMemory([{ date: "2026-12-20", sets: [done("6/side", 50)] }, { date: "2026-12-10", sets: [done("6", 40)] }], "lb").trend, null);
  assert.match(exerciseMemory([{ date: "2026-12-20", sets: [done("8", 95, { warmup: true })] }], "lb").rows[0].lines[0].text, /^Warm-up/);
});

test("v170: activity names are read as whole words", () => {
  const typeOf = (name: string) => parseFitlog(`[FITLOG:3]\nWORKOUT|Test|2026-12-01\nCARDIO|${name}\nMODE|summary\nDURATION|10\n[/FITLOG]`, "lb").cardio[0].activityType;
  for (const [name, type] of [["Med Ball Throw", "other"], ["Truck Pull", "other"], ["Crunch Finisher", "other"], ["Easy Row", "row"], ["Rowing", "row"], ["Assault Bike", "bike"], ["Cycling", "bike"], ["Morning jog", "run"], ["Running", "run"], ["Hiking", "hike"], ["Ruck March", "ruck"]])
    assert.equal(typeOf(name), type, name);
});

test("v170: Free up space keeps the running version, a waiting update and other apps", async () => {
  const digest = "a".repeat(20), prefix = "coach-loop-pages:%2FCoachLoop%2F:";
  const names = new Set([`${prefix}00169:${digest}`, `${prefix}00170:${digest}`, `${prefix}00171:${digest}`, `${prefix}exercise-art-v2`, "another-app"]);
  (globalThis as { caches?: unknown }).caches = { keys: async () => [...names], delete: async (name: string) => names.delete(name) };
  try {
    assert.equal(await clearRedownloadableFiles(null), 0);
    assert.equal(await clearRedownloadableFiles(`${prefix}00170:${digest}`), 2);
    assert.deepEqual([...names], [`${prefix}00170:${digest}`, `${prefix}00171:${digest}`, "another-app"]);
  } finally { delete (globalThis as { caches?: unknown }).caches; }
});
