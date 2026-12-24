import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import test from "node:test";
import { OWN_ICONS, ownIconFor } from "../app/domain/activity-icons";
import { completeActivity } from "../app/domain/activity-segments";
import { sanitizeActivityForTypeChange } from "../app/domain/activity-logging";
import { roundsText } from "../app/domain/completion";
import { isCrossfit, lastSameWod, makeCrossfit, parseWod, wodClock, wodOf, wodText, workoutFromWod } from "../app/domain/crossfit";
import { activityTypeSvg, buildWorkoutItemFromCatalog, customEntryToCatalog } from "../app/domain/exercise-catalog";
import { buildRecipe, recipeFor } from "../app/domain/interval-run";
import { defaultState, makeCardio, type CustomExerciseEntry, type WorkoutSession } from "../app/domain/training-types";
import { repeatWorkoutDraft } from "../app/domain/workout-copy";
import { workoutToText } from "../app/interchange/coach-export";
import { parseFitlog, workoutToFitlogV3 } from "../app/interchange/fitlog";
import { parseBackup, serializeBackup } from "../app/persistence/backup-tools";
import { isSimpleQuickActivityWorkout } from "../app/views/quick-activity-review";

const line = (text: string) => { const wod = parseWod(text); return wod && `${wod.name}|${wodText(wod)}`; };

test("v196: a pasted CrossFit workout becomes a format and its moves", () => {
  for (const [text, expected] of [
    ["20 min AMRAP: 5 pull-ups, 10 push-ups, 15 air squats", "|20 min AMRAP: 5 pull-ups, 10 push-ups, 15 air squats"],
    ["Cindy\nAMRAP 20\n5 pull-ups\n10 push-ups\n15 squats", "Cindy|20 min AMRAP: 5 pull-ups, 10 push-ups, 15 squats"],
    ["As many rounds as possible in 12 minutes of:\n- 10 burpees\n- 15 KB swings (24 kg, Russian)", "|12 min AMRAP: 10 burpees, 15 KB swings (24 kg, Russian)"],
    ["Fran\n21-15-9 reps for time of:\nThrusters (95/65 lb)\nPull-ups", "Fran|21-15-9 for time: Thrusters (95/65 lb), Pull-ups"],
    ["Helen: 3 rounds for time: 400 m run, 21 kettlebell swings", "Helen|3 rounds for time: 400 m run, 21 kettlebell swings"],
    ["3 RFT\n400m run\n21 swings\nTime cap: 15 min", "|3 rounds for time, 15 min cap: 400m run, 21 swings"],
    ["For time:\n50-40-30-20-10\nDouble-unders\nSit-ups", "|50-40-30-20-10 for time: Double-unders, Sit-ups"],
    ["12 min EMOM\n1) 12 cal row\n2) 15 burpees", "|12 min EMOM: 12 cal row, 15 burpees"],
    ["Five rounds of 5 deadlifts, 10 burpees", "|5 rounds: 5 deadlifts, 10 burpees"],
    ["7 min amrap - 7 burpees", "|7 min AMRAP: 7 burpees"],
  ] as const) {
    assert.equal(line(text), expected, text);
    const { name: _name, ...wod } = parseWod(text)!;
    assert.deepEqual(wodOf({ intervals: wodText(wod) }), wod, `reads its own line back: ${text}`);
  }
  for (const other of ["Bench press 3x8 at 100 lb", "Easy 5 km run", "3 rounds of the park with the dog", "", "[FITLOG:3]\nCARDIO|20 min AMRAP: 5 pull-ups\n[/FITLOG]"]) assert.equal(parseWod(other), null, other);
});

test("v196: the CrossFit clock counts down, up, or minute by minute", () => {
  const amrap = parseWod("20 min AMRAP: 5 pull-ups")!, emom = parseWod("EMOM 10: 3 cleans")!, time = parseWod("For time, 10 min cap: 50 burpees")!;
  assert.deepEqual([wodClock(amrap, 60).shown, wodClock(amrap, 1200).over], [1140, true]);
  assert.deepEqual([wodClock(emom, 65).minute, wodClock(emom, 65).shown, wodClock(emom, 599).over, wodClock(emom, 700).minute], [2, 55, false, 10]);
  assert.deepEqual([wodClock(time, 30).shown, wodClock(time, 30).over, wodClock(time, 600).over], [30, false, true]);
});

test("v196: CrossFit keeps its result through backup, text and FITLOG, and a repeat starts clean", () => {
  const workout = workoutFromWod("Cindy\nAMRAP 20\n5 pull-ups\n10 push-ups", "lb", 90)!;
  assert.equal(workout.name, "Cindy");
  assert.ok(isCrossfit(workout.cardio[0]!));
  assert.ok(isSimpleQuickActivityWorkout(workout, null), "opens on its own screen");
  const done: WorkoutSession = { ...workout, status: "completed", completedAt: `${workout.date}T12:00:00.000Z`, cardio: [{ ...workout.cardio[0]!, roundsDone: 14, extraReps: 7, actualDurationMin: 20, completed: true }] };
  assert.equal(roundsText(done.cardio[0]!), "14 rounds + 7 reps");
  assert.match(workoutToText(done), /Rounds completed: 14 \+ 7 reps/);
  const restored = parseBackup(serializeBackup({ ...defaultState(), workouts: [done] })).workouts[0]!.cardio[0]!;
  assert.deepEqual([restored.roundsDone, restored.extraReps, restored.intervals], [14, 7, "20 min AMRAP: 5 pull-ups, 10 push-ups"]);
  const again = repeatWorkoutDraft(done).cardio[0]!;
  assert.deepEqual([again.roundsDone, again.extraReps, again.actualDurationMin, again.intervals], [undefined, undefined, null, done.cardio[0]!.intervals]);
  assert.equal(lastSameWod(again, [done])?.activity.roundsDone, 14);
  assert.equal(parseFitlog(workoutToFitlogV3(workout)).cardio[0]!.intervals, "20 min AMRAP: 5 pull-ups, 10 push-ups");
});

test("v196: every picture for your own activities exists, and names find the right one", () => {
  for (const icon of OWN_ICONS) assert.ok(existsSync(`public/assets/exercises/${icon.slug}.svg`), icon.slug);
  assert.equal(activityTypeSvg("circuit"), "svgs/circuit.svg");
  assert.equal(new Set(OWN_ICONS.map((icon) => icon.slug)).size, OWN_ICONS.length);
  for (const [name, slug] of [["Tennis with Sam", "own-tennis"], ["Table tennis", "own-table-tennis"], ["Pickleball", "own-table-tennis"], ["Skiing", "own-skiing"], ["Skipping", "skipping"], ["Stretching", "stretching"], ["Stair climber", "own-stairs"], ["Bouldering", "own-climbing"], ["Football", "own-american-football"], ["Soccer 5-a-side", "football-soccer"], ["Cold plunge", "own-cold-plunge"], ["Kayaking", "own-paddling"], ["Chess", "own-star"], ["", "own-star"]] as const) assert.equal(ownIconFor(name), slug, name);
});

test("v196: your own activity starts with its name, its picture and what you write down", () => {
  const entry: CustomExerciseEntry = { id: "cex-1", name: "Kayaking", category: "Activity", trackingType: "distance_time", svgSlug: "own-paddling", updatedAt: "2026-12-24T10:00:00.000Z" };
  assert.equal(customEntryToCatalog(entry).svg, "svgs/own-paddling.svg");
  assert.equal(customEntryToCatalog({ ...entry, svgSlug: null }).svg, "svgs/own-paddling.svg", "older ones get a picture from the name");
  assert.equal(customEntryToCatalog({ ...entry, name: "Cable thing", category: "Back", svgSlug: null }).svg, "", "exercises keep their initials");
  const item = buildWorkoutItemFromCatalog(customEntryToCatalog(entry), "lb", 90);
  assert.ok(item.kind === "activity" && item.activity.name === "Kayaking" && item.activity.activityType === "other");
});

test("v196: rounds have a length, and intervals fit each sport", () => {
  assert.equal(roundsText({ roundsDone: 5, roundMinutes: 5 }), "5 rounds of 5 min");
  assert.equal(roundsText({ roundsDone: 1 }), "1 round done");
  assert.equal(roundsText({}), "");
  const rolling = { ...makeCardio("grappling"), roundsDone: 5, roundMinutes: 5 };
  assert.equal(sanitizeActivityForTypeChange(rolling, "yoga").roundMinutes, undefined);
  assert.equal(parseBackup(serializeBackup({ ...defaultState(), workouts: [{ ...workoutFromWod("5 rounds: 5 burpees", "lb", 90)!, cardio: [rolling], blockOrder: [{ type: "activity", id: rolling.id }] }] })).workouts[0]!.cardio[0]!.roundMinutes, 5);
  const row = buildRecipe(recipeFor("row"), "other");
  assert.deepEqual([row.filter((part) => part.plannedDistanceM === 500).length, row[0]!.label], [5, "Warm-up"]);
  assert.equal(buildRecipe(recipeFor("swim"), "other").filter((part) => part.plannedDistanceM === 100).length, 8);
  const swum = completeActivity({ ...makeCardio("swim"), segments: buildRecipe(recipeFor("swim"), "other") });
  assert.equal(swum.completed, true);
  assert.equal(makeCrossfit({ format: "amrap", minutes: 12, rounds: null, scheme: "", moves: ["5 burpees"] }).plannedDurationMin, 12);
});
