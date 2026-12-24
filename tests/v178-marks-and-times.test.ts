import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import test from "node:test";
import { defaultState, makeExercise, makeSet, makeWorkout, type WorkoutSession } from "../app/domain/training-types";
import { repeatWorkoutDraft, templateWorkoutDraft } from "../app/domain/workout-copy";
import { discardOrRestoreWorkoutState, startWorkoutState } from "../app/domain/workout-transitions";
import { nextSplitTemplate, removeTemplateFromRotation } from "../app/domain/split-rotation";
import { hyroxTime, makeHyroxWorkout, parseHyroxTime, updateHyrox, hyroxCurrentIndex } from "../app/domain/hyrox";
import { parseBackup, serializeBackup } from "../app/persistence/backup-tools";
import { exerciseSvgUrl, findCatalogMatch, loadExerciseCatalog, recentCatalogItems } from "../app/domain/exercise-catalog";
import { targetForCoverage } from "../app/domain/training-coverage";
import { weeklyCards } from "../app/domain/weekly-cards";
import { localDate, makeCardio } from "../app/domain/training-types";

const marks = (workout: WorkoutSession) => workout.exercises[0]!.sets.map((set) => `${set.dropSet ? "D" : ""}${set.failure ? "F" : ""}/${set.plannedDropSet ? "D" : ""}${set.plannedFailure ? "F" : ""}`);
function plan(): WorkoutSession {
  const workout = makeWorkout("lb", 90, "Push");
  const exercise = { ...makeExercise("lb", 90, "Bench Press"), sets: [makeSet("lb", { plannedReps: "8", failure: true }), makeSet("lb", { plannedReps: "8", dropSet: true }), makeSet("lb", { plannedReps: "8" })] };
  return { ...workout, status: "planned", exercises: [exercise], blockOrder: [{ type: "exercise", id: exercise.id }] };
}

test("v178: marks on sets not done yet are part of the plan and survive templates and repeats", () => {
  assert.deepEqual(marks(templateWorkoutDraft(plan())), ["F/F", "D/D", "/"]);
  assert.deepEqual(marks(repeatWorkoutDraft({ ...plan(), isTemplate: true })), ["F/F", "D/D", "/"]);
  const done = plan();
  done.status = "completed";
  done.exercises[0]!.sets = done.exercises[0]!.sets.map((set) => ({ ...set, completed: true, actualReps: "8" }));
  assert.deepEqual(marks(repeatWorkoutDraft(done)), ["/", "D/D", "/"], "reaching failure is a result, not a plan");
});

test("v178: sending a started workout back removes marks added on the day and keeps planned ones", () => {
  const saved = plan();
  let state = startWorkoutState({ ...defaultState(), workouts: [saved] }, saved);
  const active = structuredClone(state.workouts[0]!);
  Object.assign(active.exercises[0]!.sets[0]!, { failure: false });
  Object.assign(active.exercises[0]!.sets[2]!, { failure: true, dropSet: true });
  state = { ...state, workouts: [active] };
  const restored = discardOrRestoreWorkoutState(state, active.id);
  assert.equal(restored.restoredPlan, true);
  assert.deepEqual(marks(restored.state.workouts[0]!), ["F/F", "D/D", "/"]);
});

test("v178: deleting the template just done moves on to the next one", () => {
  const make = (id: string) => ({ ...plan(), id, name: id, isTemplate: true });
  const base = { ...defaultState(), workouts: ["a", "b", "c"].map(make) };
  for (const [gone, next] of [["a", "b"], ["b", "c"], ["c", "a"]] as const) {
    const settings = removeTemplateFromRotation({ ...base.settings, splitRotation: { templateIds: ["a", "b", "c"], lastCompletedTemplateId: gone, updatedAt: "" } }, gone, "2026-12-24T00:00:00.000Z");
    assert.equal(nextSplitTemplate({ ...base, settings })?.template.id, next, `after deleting ${gone}`);
  }
});

test("v178: HYROX times past an hour read as hours and can be typed that way", () => {
  assert.deepEqual([0, 59_999, 275_000, 3_599_000, 3_600_000, 4_530_000].map(hyroxTime), ["0:00", "0:59", "4:35", "59:59", "1:00:00", "1:15:30"]);
  for (const ms of [275_000, 3_599_000, 4_530_000, 25_200_000]) assert.equal(parseHyroxTime(hyroxTime(ms)), ms);
  assert.equal(parseHyroxTime("75:30"), 4_530_000);
  for (const bad of ["", "4", "4:60", "1:75:30", "a:10", "1:2:3:4", "-4:30"]) assert.equal(parseHyroxTime(bad), 0, bad);
});

test("v178: HYROX Undo reopens the last station until the session is saved", () => {
  let workout = makeHyroxWorkout("men_open");
  workout = updateHyrox({ ...workout, status: "active" }, "start", 1_000);
  for (let i = 1; i <= 16; i += 1) workout = updateHyrox(workout, "complete", 1_000 + i * 60_000);
  assert.equal(hyroxCurrentIndex(workout.hyrox!), -1);
  assert.equal(hyroxCurrentIndex(updateHyrox(workout, "undo", 2_000_000).hyrox!), 15);
});

test("v178: a week with one run missing its distance still shows the distance it has", () => {
  const run = (actual: number | null) => {
    const workout = makeWorkout("lb", 90, "Run");
    const activity = { ...makeCardio("run"), completed: true, plannedDistanceKm: 5, actualDistanceKm: actual, actualDurationMin: 30 };
    return { ...workout, status: "completed" as const, date: localDate(), completedAt: new Date().toISOString(), exercises: [], cardio: [activity], blockOrder: [{ type: "activity" as const, id: activity.id }] };
  };
  const card = (workouts: WorkoutSession[]) => weeklyCards({ ...defaultState(), workouts }).find((item) => item.id === "run")!;
  assert.equal(card([run(5), run(null)]).value, "5 km");
  assert.match(card([run(5), run(null)]).detail, /some distance missing/);
  assert.equal(card([run(null)]).value, "Not fully recorded");
  assert.doesNotMatch(card([run(5)]).detail, /missing/);
});

test("v178: a backup with a damaged waist list is refused in plain words", () => {
  const raw = JSON.parse(serializeBackup(defaultState()));
  for (const damaged of ["", 5, true, {}]) {
    raw.waistEntries = damaged;
    assert.throws(() => parseBackup(JSON.stringify(raw)), (error: Error) => /waist/i.test(error.message) && !/is not a function|undefined/.test(error.message));
  }
});

test("v178: the six new exercises have a drawing, are found by name and stay credited to their source", async () => {
  const original = globalThis.fetch;
  globalThis.fetch = (async () => new Response(readFileSync("public/assets/exercises/exercises.json"))) as typeof fetch;
  try {
    const catalog = await loadExerciseCatalog();
    const license = readFileSync("public/assets/exercises/LICENSE-AND-ATTRIBUTION.txt", "utf8");
    for (const [name, slug] of [["Power Clean", "power-clean"], ["Sit Ups", "sit-up"], ["Dead Hang", "dead-hang"], ["Wall Sit", "wall-sit"], ["Bird Dog", "bird-dog"], ["Inverted Rows", "inverted-row"]] as const) {
      const match = findCatalogMatch(name, catalog);
      assert.equal(match?.slug, slug, name);
      const svg = readFileSync(`public/${exerciseSvgUrl(match.svg)!.slice(2)}`, "utf8");
      assert.doesNotMatch(svg, /<!DOCTYPE|<script|<foreignObject|<image|<style|href=|\son\w+=|url\(/i, name);
      assert.match(svg, /fill="currentColor"/);
      assert.match(svg, /CC-BY-SA-4\.0/);
      assert.ok(license.includes(`${slug}.svg`), name);
    }
    assert.equal(new Set(catalog.map((item) => item.slug)).size, catalog.length);
    assert.deepEqual(targetForCoverage("Sit-Up")?.primary, ["Abs"]);
    assert.deepEqual(targetForCoverage("Wall Sit")?.primary, ["Quads"]);
  } finally { globalThis.fetch = original; }
});

test("v178: common lifts count toward the right muscles, and your own mapping still wins", () => {
  for (const [name, muscle] of [["Incline Dumbbell Press", "Chest"], ["Incline Press", "Chest"], ["Cable Fly", "Chest"], ["Cable Flies", "Chest"], ["Reverse Fly", "Rear delts"], ["Rear Delt Cable Fly", "Rear delts"], ["Straight-Arm Cable Pulldown", "Lats"], ["Dumbbell Shrug", "Upper back"], ["Dumbbell Front Raise", "Front delts"], ["Arnold Press", "Front delts"], ["Kettlebell Swing", "Glutes"], ["Russian Twist", "Abs"], ["Captain's Chair Knee Raise", "Abs"], ["Leg Press", "Quads"], ["Lateral Raise", "Side delts"], ["Triceps Pushdown", "Triceps"]] as const)
    assert.equal(targetForCoverage(name)?.primary[0], muscle, name);
  assert.equal(targetForCoverage("Farmer's Carry"), null, "unclear ones are still left for the user to choose");
  assert.deepEqual(targetForCoverage("Cable Fly", { "cable fly": { primary: ["Triceps"] } })?.primary, ["Triceps"]);
});

test("v178: a HYROX does not fill the Recent list with its runs", () => {
  const hyrox = { ...makeHyroxWorkout("men_open"), status: "completed" as const, completedAt: "2026-12-24T10:00:00.000Z" };
  const lift = { ...plan(), status: "completed" as const, completedAt: "2026-12-23T10:00:00.000Z" };
  assert.deepEqual(recentCatalogItems({ ...defaultState(), workouts: [hyrox, lift] }, []).map((item) => item.name), ["Bench Press"]);
});
