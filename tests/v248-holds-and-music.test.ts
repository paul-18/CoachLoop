import test from "node:test";
import assert from "node:assert/strict";
import { LOG_AS, activityLogAs, isHoldName, rememberLogAs, withLogAs, withRememberedLogAs } from "../app/domain/log-as";
import { activityLoggingStyle } from "../app/domain/activity-logging";
import { isTimedHold } from "../app/domain/rep-target";
import { fitlogV3Instructions, fitlogV3Reminder, isReadingNote, parseFitlog, workoutToFitlogV3 } from "../app/interchange/fitlog";
import { validateSyncedState } from "../app/persistence/training-validation";
import { mergeTrainingStates } from "../app/persistence/cloud-sync";
import { defaultState, makeExercise, makeSet, makeWorkout, type WorkoutSession } from "../app/domain/training-types";

const plan = (body: string) => parseFitlog(`[FITLOG:3]\nWORKOUT|Pull|2027-01-02\n${body}\n[/FITLOG]`);
const HANG = "CARDIO|Dead Hang\nTYPE|force\nMODE|summary\nEFFORT|||30 sec\nEFFORT||10 lb|45 sec\nREST|60";
const valid = (workout: WorkoutSession) => assert.doesNotThrow(() => validateSyncedState({ ...defaultState(), workouts: [workout] }));

test("v248: a dead hang written like a sled comes in as a timed hold", () => {
  const sled = plan(HANG);
  assert.equal(activityLoggingStyle(sled.cardio[0]!), "efforts", "this is what it looked like before");
  const fixed = withRememberedLogAs(sled, undefined), hang = fixed.exercises[0]!;
  assert.equal(fixed.cardio.length, 0);
  assert.deepEqual(hang.sets.map((set) => [set.plannedReps, set.plannedWeight, set.loadType, set.weightMode]), [["30 sec", null, "bodyweight", "added"], ["45 sec", 10, "bodyweight", "added"]]);
  assert.equal(hang.restSec, 60);
  assert.equal(isTimedHold(hang.sets, false), true);
  assert.ok(fixed.importWarnings?.some(isReadingNote));
  assert.deepEqual(fixed.blockOrder, [{ type: "exercise", id: hang.id }]);
  valid(fixed);
  assert.match(workoutToFitlogV3(fixed), /EXERCISE\|Dead Hang\nSET\|30 sec/);
});

test("v248: real sleds, and holds with a planned distance, stay as written", () => {
  for (const body of ["CARDIO|Sled Push\nTYPE|force\nMODE|summary\nEFFORT|20 m|90 lb|10 sec", "CARDIO|Dead Hang\nTYPE|force\nMODE|summary\nEFFORT|20 m||30 sec", "EXERCISE|Plank Row\nSET|10|25 lb each", "EXERCISE|Plank\nSET|30 sec|Bodyweight"]) {
    const read = plan(body);
    assert.equal(withRememberedLogAs(read, undefined), read, body);
  }
});

test("v248: a bare number under a hold is seconds, a tiny one is left alone", () => {
  assert.deepEqual(withRememberedLogAs(plan("EXERCISE|Dead Hang\nSET|30|Bodyweight\nSET|20-30|Bodyweight\nSET|1|Bodyweight"), undefined).exercises[0]!.sets.map((set) => set.plannedReps), ["30 sec", "20-30 sec", "1"]);
});

test("v248: names of holds", () => {
  for (const name of ["Dead Hang", "dead hangs", "Active Hang", "Weighted Dead Hang", "Dead Hang (bar)", "Side Plank", "Wall Sit", "L-Sit", "Hollow Body Hold"]) assert.equal(isHoldName(name), true, name);
  for (const name of ["Hanging Leg Raise", "Plank Row", "Plank Jack", "Hang Clean", "Farmer's Carry", "Sled Push", ""]) assert.equal(isHoldName(name), false, name);
});

test("v248: changing the boxes keeps what was logged, or is refused", () => {
  const sled = plan(HANG), id = sled.cardio[0]!.id;
  const held = { ...sled, cardio: sled.cardio.map((item) => ({ ...item, efforts: item.efforts!.map((effort, index) => index ? effort : { ...effort, actualDurationSec: 33, completed: true }) })) };
  const fixed = withLogAs(held, id, "bodyweight_optional_load_time")!;
  assert.deepEqual(fixed.exercises[0]!.sets.map((set) => [set.actualReps, set.completed]), [["33 sec", true], ["", false]]);
  assert.ok(fixed.deletedActivityIds?.includes(id));
  valid(fixed);
  assert.equal(withLogAs(held, id, "weight_reps"), null, "logged seconds are not reps");
  const moved = { ...sled, cardio: sled.cardio.map((item) => ({ ...item, efforts: item.efforts!.map((effort) => ({ ...effort, actualDistanceM: 20, completed: true })) })) };
  assert.equal(withLogAs(moved, id, "bodyweight_optional_load_time"), null, "a logged distance is never dropped");

  const row = { ...makeExercise("lb", 90, "Row"), sets: [makeSet("lb", { actualReps: "8", actualWeight: 100, completed: true, loadType: "weighted" }), makeSet("lb")] };
  const lifts: WorkoutSession = { ...makeWorkout("lb", 90), exercises: [row], blockOrder: [{ type: "exercise", id: row.id }] };
  assert.equal(withLogAs(lifts, row.id, "bodyweight_optional_load_time"), null);
  assert.equal(withLogAs(lifts, row.id, "weight_distance_time"), null);
  assert.deepEqual(withLogAs(lifts, row.id, "bodyweight_optional_load")!.exercises[0]!.sets[0], row.sets[0], "a finished set is not touched");
});

test("v248: a merge does not bring the old rows back", () => {
  const sled = { ...plan(HANG), updatedAt: "2027-01-02T10:00:00.000Z" }, id = sled.cardio[0]!.id;
  const fixed = withLogAs(sled, id, "bodyweight_optional_load_time", "2027-01-02T11:00:00.000Z")!;
  const merged = mergeTrainingStates({ ...defaultState(), workouts: [fixed] }, { ...defaultState(), workouts: [sled] }).workouts[0]!;
  assert.equal(merged.cardio.length, 0);
  assert.equal(merged.exercises.length, 1);
});

test("v248: the choice is kept, used on the next paste, and can be changed back", () => {
  const own = rememberLogAs("Towel Thing", "bodyweight_optional_load_time", [], null);
  assert.equal(withRememberedLogAs(plan("CARDIO|Towel Thing\nTYPE|other\nMODE|summary\nEFFORT|||30 sec"), [own]).exercises[0]?.name, "Towel Thing");
  const sled = rememberLogAs("towel thing", "weight_distance_time", [own], null);
  assert.equal(sled.id, own.id, "one entry per exercise");
  assert.equal(withRememberedLogAs(plan("EXERCISE|Towel Thing\nSET|8|20 lb total"), [sled]).cardio[0]?.efforts?.[0]?.plannedLoad, 20);
  assert.equal(withRememberedLogAs(plan(HANG), [rememberLogAs("Dead Hang", "weight_distance_time", [], null)]).cardio.length, 1, "your choice beats the name");
  assert.doesNotThrow(() => validateSyncedState({ ...defaultState(), customExercises: [own] }));
});

test("v248: the guide for your AI says how to write a hold, and its example is read", () => {
  for (const text of [fitlogV3Instructions(), fitlogV3Reminder()]) assert.match(text, /SET\|30 sec\|Bodyweight\|RPE 7/);
  assert.equal(plan("EXERCISE|Dead Hang\nSET|30 sec|Bodyweight|RPE 7\nSET|20-30 sec|Bodyweight\nSET|30 sec/side|Bodyweight").exercises[0]!.sets.length, 3);
});

test("v248: the beep asks to play along with music", async () => {
  const session = { type: "auto" };
  let typeWhenOpened = "";
  const before = Object.getOwnPropertyDescriptor(globalThis, "navigator");
  Object.defineProperty(globalThis, "navigator", { configurable: true, value: { audioSession: session } });
  class FakeAudio { state = "running"; constructor() { typeWhenOpened = session.type; } }
  (globalThis as unknown as { window: unknown }).window = { AudioContext: FakeAudio };
  try {
    const { unlockRestAudio } = await import("../app/pwa/rest-chime");
    unlockRestAudio();
    assert.equal(typeWhenOpened, "ambient", "chosen before the audio is opened");
  } finally {
    delete (globalThis as unknown as { window?: unknown }).window;
    if (before) Object.defineProperty(globalThis, "navigator", before);
  }
});

test("v248: every way to log works from every empty start, and comes back", () => {
  const ways = LOG_AS.map((choice) => choice.value);
  const starts = [plan(HANG), plan("EXERCISE|Towel Thing\nSET|8|20 lb total\nSET|30 sec|Bodyweight"), plan("CARDIO|Towel Thing\nTYPE|other\nMODE|summary\nDURATION|10\nDISTANCE|2")];
  for (const start of starts) for (const first of ways) for (const second of ways) {
    const id = (workout: WorkoutSession) => workout.blockOrder![0]!.id;
    const once = withLogAs(start, id(start), first)!;
    assert.ok(once, first); valid(once);
    const twice = withLogAs(once, id(once), second)!;
    assert.ok(twice, `${first} to ${second}`); valid(twice);
    assert.equal(twice.exercises.length + twice.cardio.length, 1);
    if (["weight_distance_time", "distance_time", "time", "tick"].includes(second)) assert.equal(activityLogAs(twice.cardio[0]!, second === "time" ? "time" : undefined), second === "time" && twice.cardio[0]!.plannedDistanceKm !== null ? "distance_time" : second, `${first} to ${second}`);
  }
});

test("v248: a plan is kept as words when its boxes go away, and logged numbers block the change", () => {
  const lift = plan("EXERCISE|Towel Thing\nSET|8|20 lb total"), ticked = withLogAs(lift, lift.exercises[0]!.id, "tick")!;
  assert.match(ticked.cardio[0]!.coachNotes, /Planned: 20 lb × 8/);
  const sled = plan("CARDIO|Towel Thing\nTYPE|force\nMODE|summary\nEFFORT|20 m|90 lb|10 sec");
  assert.match(withLogAs(sled, sled.cardio[0]!.id, "time")!.cardio[0]!.coachNotes, /20 m, 90 lb, 10 sec/);
  const run = plan("CARDIO|Towel Thing\nTYPE|other\nMODE|summary\nDURATION|10"), logged = { ...run, cardio: run.cardio.map((item) => ({ ...item, actualDurationMin: 9 })) };
  for (const choice of LOG_AS) assert.equal(withLogAs(logged, logged.cardio[0]!.id, choice.value), null, choice.value);
  const own = rememberLogAs("Towel Thing", "tick", [], null);
  assert.equal(own.tickOnly, true);
  assert.equal(withRememberedLogAs(lift, [own]).cardio[0]?.tickOnly, true);
  assert.equal(rememberLogAs("Towel Thing", "weight_reps", [own], null).tickOnly, undefined);
});
