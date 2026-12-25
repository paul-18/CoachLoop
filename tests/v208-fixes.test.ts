import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync, readdirSync } from "node:fs";
import test from "node:test";
import { parsePlanTextToSegments } from "../app/domain/activity-segments";
import { parseWod, wodHeading, wodOf, wodText } from "../app/domain/crossfit";
import { mergeGyms } from "../app/domain/gyms";
import { defaultState, makeBlankWorkout, makeCardio, makeExercise, makeSet, type AppSettings, type CardioEntry, type TrainingState, type WorkoutSession } from "../app/domain/training-types";
import { fitlogKeepsMeasured, fitlogOmissions, parseFitlog, workoutToFitlogV3 } from "../app/interchange/fitlog";
import { parseBackup, restoredState, serializeBackup } from "../app/persistence/backup-tools";
import { mergeTrainingStates } from "../app/persistence/cloud-sync";
import { validatedState, validateStateEdit } from "../app/persistence/training-validation";
import { clockMinutes, readTimeEntry } from "../app/views/activity-numbers";

const edit = (state: TrainingState, changes: Partial<AppSettings>, at: string) => validateStateEdit(validatedState(state), { ...state, settings: { ...state.settings, ...changes }, settingsUpdatedAt: at });
const day = (hour: number) => `2026-12-20T${String(hour).padStart(2, "0")}:00:00.000Z`;

test("v208: merging keeps the later choice for each setting, whichever copy it is in", () => {
  const start = edit(defaultState(), { defaultRestSec: 100 }, day(1));
  const a = edit(edit(start, { quickLogActivities: ["run", "row"], hiddenActivities: ["yoga"] }, day(5)), { colorTheme: "lime" }, day(6));
  const b = edit(edit(start, { defaultRestSec: 150 }, day(7)), { colorTheme: "sky" as AppSettings["colorTheme"] }, day(8));
  for (const merged of [mergeTrainingStates(a, b), mergeTrainingStates(b, a), mergeTrainingStates(mergeTrainingStates(a, b), a)]) {
    assert.deepEqual(merged.settings.quickLogActivities, ["run", "row"]);
    assert.deepEqual(merged.settings.hiddenActivities, ["yoga"]);
    assert.equal(merged.settings.defaultRestSec, 150);
    assert.equal(merged.settings.colorTheme, "sky");
    validatedState(merged);
  }
  // The times survive a backup file, so the next merge still knows them.
  const again = parseBackup(serializeBackup(a));
  assert.deepEqual(again.settingsChangedAt, a.settingsChangedAt);
  assert.equal(restoredState(b, again).settings.defaultRestSec, 150);
  // A setting that was cleared later stays cleared.
  const cleared = edit(a, { quickLogActivities: undefined, hiddenActivities: undefined }, day(9));
  assert.equal(mergeTrainingStates(a, cleared).settings.quickLogActivities, undefined);
});

test("v208: older copies without separate times merge as before", () => {
  const old = (changes: Partial<AppSettings>, at: string): TrainingState => ({ ...defaultState(), settings: { ...defaultState().settings, ...changes }, settingsUpdatedAt: at });
  const merged = mergeTrainingStates(old({ defaultRestSec: 60 }, day(2)), old({ defaultRestSec: 200 }, day(3)));
  assert.equal(merged.settings.defaultRestSec, 200);
  assert.equal(merged.settingsChangedAt, undefined);
  // One old copy, one new: what was changed last still wins.
  const fresh = edit(old({ defaultRestSec: 60 }, day(2)), { colorTheme: "lime" }, day(5));
  const mixed = mergeTrainingStates(fresh, old({ defaultRestSec: 200 }, day(3)));
  assert.equal(mixed.settings.defaultRestSec, 200);
  assert.equal(mixed.settings.colorTheme, "lime");
});

test("v208: a backup made elsewhere does not say this phone is backed up", () => {
  const mine = edit(defaultState(), { defaultRestSec: 100 }, day(1));
  const theirs = { ...edit(defaultState(), { defaultRestSec: 90 }, day(2)), settings: { ...defaultState().settings, lastBackupAt: day(3) } };
  assert.equal(mergeTrainingStates(mine, theirs).settings.lastBackupAt, null);
});

test("v208: at the same moment a deletion wins, and a wrong clock never outranks a real change", () => {
  const live = { ...defaultState(), waistEntries: [{ id: "w", date: "2026-12-01", cm: 80, updatedAt: day(1) }] } as TrainingState;
  const gone = { ...live, waistEntries: [{ ...live.waistEntries![0]!, deletedAt: day(1) }] } as TrainingState;
  for (const merged of [mergeTrainingStates(live, gone), mergeTrainingStates(gone, live)]) assert.ok(merged.waistEntries![0]!.deletedAt);
  const gym = { id: "g", name: "Home", equipment: "Rack", updatedAt: day(4) };
  assert.equal(mergeGyms({ gyms: [gym] }, { deletedGyms: [{ id: "g", at: "2036-01-01T00:00:00.000Z" }] }).gyms?.length, 1);
  assert.equal(mergeGyms({ gyms: [gym] }, { deletedGyms: [{ id: "g", at: day(5) }] }).gyms?.length, 0);
});

test("v208: a backup with a damaged part is refused, one without the part is not", () => {
  const raw = JSON.parse(serializeBackup(defaultState())) as Record<string, unknown>;
  for (const key of ["benchmarks", "deletedWorkoutIds", "settings", "scheduleContext", "exerciseMuscleOverrides", "exerciseAliases", "loadIncrements"]) {
    assert.throws(() => parseBackup(JSON.stringify({ ...raw, [key]: "oops" })), /cannot be read\. Your current log has not changed/, key);
    const without = { ...raw };
    delete without[key];
    assert.doesNotThrow(() => parseBackup(JSON.stringify(without)), key);
  }
});

const done = (cardio: CardioEntry[], changes: Partial<WorkoutSession> = {}): WorkoutSession => ({ ...makeBlankWorkout("lb", 90), date: "2026-12-20", status: "completed", completedAt: day(1), cardio, exercises: [], blockOrder: cardio.map((item) => ({ type: "activity" as const, id: item.id })), ...changes });

test("v208: a FITLOG copy names what it leaves out and never turns a result into a target", () => {
  const run = { ...makeCardio("run", "Run"), actualDurationMin: 30, actualDistanceKm: 5, averageHr: 150, elevationM: 40, completed: true };
  const workout = done([run]);
  assert.deepEqual(fitlogKeepsMeasured(workout), ["heart rate", "climb"]);
  assert.doesNotMatch(workoutToFitlogV3(workout), /^(?:HR|ELEVATION|PACE)\|/m);
  const plan = done([{ ...makeCardio("run", "Easy run"), plannedDurationMin: 30 }, { ...makeCardio("bike", "Bike"), plannedDurationMin: 20, skipped: true }], { status: "planned", completedAt: null });
  assert.deepEqual(fitlogOmissions(plan), ["Bike (skipped)"]);
  assert.deepEqual(parseFitlog(workoutToFitlogV3(plan)).cardio.map((item) => item.name), ["Easy run"]);
  const set = { ...makeSet("lb"), plannedReps: "8", actualReps: "8", actualWeight: null, loadType: "bodyweight" as const, weightMode: "assisted" as const, completed: true };
  const pull = { ...makeExercise("lb", 90), name: "Pull-Up", sets: [set] };
  assert.match(fitlogOmissions(done([], { exercises: [pull], blockOrder: [{ type: "exercise", id: pull.id }] })).join(), /set 1 \(help used, but not how much\)/);
});

test("v208: times with units are read, and unclear ones change nothing", () => {
  const minutes = (text: string) => { const read = readTimeEntry(text); return read && read !== "unclear" ? clockMinutes(read) : read; };
  assert.equal(minutes("30 sec"), 0.5);
  assert.equal(minutes("45 min"), 45);
  assert.equal(minutes("1h 20m"), 80);
  assert.equal(minutes("75:30"), 75.5);
  assert.equal(minutes("1:15:30"), 75.5);
  assert.equal(minutes("45"), null);
  for (const text of ["1:75:00", "24:75", "5 km", "soon"]) assert.equal(minutes(text), "unclear", text);
});

const steps = (text: string) => parsePlanTextToSegments(text)?.map((step) => step.kind === "rest" ? `r${step.plannedDurationSec}` : String(step.plannedDistanceM ?? step.plannedDurationSec)).join(" ") ?? null;
test("v208: plans read .5 km, 1,5 km and rests inside sets", () => {
  assert.equal(steps("2 x .5 km with 60 s rest"), "500 r60 500 r60");
  assert.equal(steps("2 x 1,5 km with 60 s rest"), "1500 r60 1500 r60");
  assert.equal(steps("1,000 m easy, 400 m fast"), "1000 400");
  assert.equal(steps("2 x (3 x 100 m with 30 s rest)"), "100 r30 100 r30 100 r30 100 r30 100 r30 100 r30");
  assert.equal(steps("2 x (3 x 100 m with 30 s rest) with 3 min rest"), "100 r30 100 r30 100 r180 100 r30 100 r30 100 r180");
  assert.equal(steps("2 x (3 x 200 m / 60 s rest) then 10 min cool-down"), "200 r60 200 r60 200 r60 200 r60 200 r60 200 r60 600");
  // As before.
  assert.equal(steps("2 x (2 x 100 m, 60 s rest)"), "100 100 r60 100 100 r60");
  assert.equal(steps("2 x (3 x (4 x 100 m))"), null);
  assert.equal(steps("6 x 400 m, 90 s rest")!.split(" ").length, 12);
});

test("v208: a board without the words for time is read, lifting is not", () => {
  const wod = parseWod("21-15-9 Thrusters 95 lb, Pull-ups, 15 min cap")!;
  assert.equal(wodHeading(wod), "21-15-9 for time, 15 min cap");
  assert.deepEqual(wod.moves, ["Thrusters 95 lb", "Pull-ups"]);
  assert.deepEqual(wodOf({ intervals: wodText(wod) }).moves, wod.moves);
  assert.deepEqual(parseWod("21-15-9\nThrusters\nPull-ups")!.moves, ["Thrusters", "Pull-ups"]);
  for (const text of ["10-8-6 Back squat, Rows", "5-5-5 Back squat", "12-10-8\nBench press\nRows", "555-123-4567 call, text"]) assert.equal(parseWod(text), null, text);
  assert.deepEqual(parseWod("3 rounds for time: 400 m run then 21 swings then 12 pull-ups")!.moves, ["400 m run", "21 swings", "12 pull-ups"]);
  assert.deepEqual(parseWod("5 rounds: 10 push-ups / 10 squats")!.moves, ["10 push-ups", "10 squats"]);
  assert.deepEqual(parseWod("5 rounds: 10 thrusters 95 / 65 lb, 10 box jumps 24 / 20 in")!.moves, ["10 thrusters 95 / 65 lb", "10 box jumps 24 / 20 in"]);
});

test("v208: a changed exercise drawing needs a new name for its saved copies", () => {
  const folder = "public/assets/exercises";
  const digest = createHash("sha256");
  for (const file of readdirSync(folder).filter((name) => name.endsWith(".svg")).sort()) digest.update(file).update(readFileSync(`${folder}/${file}`));
  const cache = /exercise-art-v\d+/.exec(readFileSync("scripts/build-pwa.mjs", "utf8"))?.[0];
  // Drawings changed? Raise ART_CACHE in scripts/build-pwa.mjs, or phones keep the old ones, and put the new pair here.
  assert.deepEqual([cache, digest.digest("hex").slice(0, 16)], ["exercise-art-v3", "fe0184a4143e8fbf"]);
});
