import assert from "node:assert/strict";
import test from "node:test";
import { goalProgress } from "../app/domain/goal-progress";
import { gymText, toggleEquipment } from "../app/domain/gyms";
import { ladderReps, withLadder } from "../app/domain/rep-ladder";
import { buildWorkoutItemFromCatalog, customEntryToCatalog } from "../app/domain/exercise-catalog";
import { defaultCoachDraft, resolveCoachOptionsFromDraft } from "../app/domain/coach-draft";
import { defaultState, makeCardio, makeExercise, makeSet, makeWorkout, type CardioEntry, type TrainingSet, type TrainingState } from "../app/domain/training-types";
import { validateSyncedState } from "../app/persistence/training-validation";
import { mergeTrainingStates } from "../app/persistence/cloud-sync";

const TODAY = "2026-12-24"; // a Thursday
const done = (weight: number | null, reps: string, more: Partial<TrainingSet> = {}): TrainingSet =>
  ({ ...makeSet("lb"), actualWeight: weight, actualReps: reps, completed: true, loadType: "weighted", weightMode: "total", ...more });
const body = (reps: string, added: number | null = null) => done(added, reps, { loadType: "bodyweight", weightMode: "added" });
const session = (date: string, exercises: [string, TrainingSet[]][], cardio: Partial<CardioEntry>[] = [], more: object = {}) => ({
  ...makeWorkout("lb", 90), id: `w-${date}-${exercises[0]?.[0] ?? "c"}-${cardio[0]?.activityType ?? ""}`, date, status: "completed" as const, completedAt: `${date}T12:00:00.000Z`,
  exercises: exercises.map(([name, sets]) => ({ ...makeExercise("lb", 90), name, sets })),
  cardio: cardio.map((item) => ({ ...makeCardio(item.activityType ?? "run"), completed: true, ...item })), ...more,
});
const log = (workouts: ReturnType<typeof session>[], more: Partial<TrainingState> = {}): TrainingState => ({
  ...defaultState(), ...more, workouts: workouts.map((item) => ({ ...item, blockOrder: [...item.exercises.map((x) => ({ type: "exercise" as const, id: x.id })), ...item.cardio.map((x) => ({ type: "activity" as const, id: x.id }))] })),
});
const say = (goal: string, state: TrainingState) => goalProgress(goal, state, TODAY);

test("v195: a lift goal shows the best set and how close it is", () => {
  const state = log([session("2026-12-20", [["Barbell Bench Press", [done(135, "8", { warmup: true }), done(195, "6"), done(205, "2")]], ["Incline Dumbbell Bench Press", [done(300, "5")]]])]);
  assert.deepEqual(say("Bench press 225 lb for 5", state), { label: "Best: 195 lb × 6", percent: 89, done: false });
  assert.equal(say("Bench 225 lb", state)?.label, "Best: 195 lb × 6", "an incline bench is another lift");
  assert.equal(say("Bench 225 for 5", state)?.label, "Best: 195 lb × 6", "a bare number uses the unit you lift in");
  assert.equal(say("Bench press 90 kg", state)?.done, true, "205 lb is more than 90 kg");
  assert.equal(say("Bench press 205 lb × 2 by June 2027", state)?.done, true);
  assert.equal(say("Squat 315 lb", state), null, "nothing logged means no number");
  assert.equal(say("Get my bench up to 225 lb", { ...state, bodyweightEntries: [{ id: "b", date: TODAY, weight: 180, unit: "lb", updatedAt: "2026-12-24T10:00:00.000Z" }] })?.label, "Best: 195 lb × 6");
});

test("v195: run, count, hold, week and body weight goals", () => {
  const state = log([
    session("2026-12-21", [["Pull-ups", [body("8"), body("7"), body("5", 25)]], ["Plank", [body("75 sec")]]], [{ activityType: "run", actualDistanceKm: 5, actualDurationMin: 24.5 }]),
    session("2026-12-22", [["Pull-Ups", [body("9")]]], [{ activityType: "run", actualDistanceKm: 8, actualDurationMin: 44 }]),
    session("2026-12-14", [["Pull-Ups", [body("9")]]]),
  ], { bodyweightEntries: [{ id: "b", date: "2026-12-23", weight: 182, unit: "lb", updatedAt: "2026-12-23T10:00:00.000Z" }] });
  assert.deepEqual(say("Run 5 km under 22 minutes", state), { label: "Best: 24:30", percent: 90, done: false });
  assert.equal(say("Run a 5k sub-25", state)?.done, true);
  assert.equal(say("Run 10 km", state)?.label, "Longest: 8 km");
  assert.equal(say("Row 2000 m in 7:30", state), null);
  assert.deepEqual(say("10 pull-ups", state), { label: "Best: 9 reps", percent: 90, done: false });
  assert.equal(say("Do 9 strict pull-ups in a row", state)?.done, true);
  assert.equal(say("Weighted pull-up 45 lb", state)?.label, "Best: +25 lb × 5");
  assert.deepEqual(say("Hold a plank for 2 minutes", state), { label: "Best: 1:15", percent: 63, done: false });
  assert.deepEqual(say("Train 4 days a week", state), { label: "This week: 2 of 4", percent: 50, done: false });
  assert.equal(say("Run 2 times a week", state)?.done, true);
  assert.deepEqual(say("Get down to 180 lb", state), { label: "Now: 182 lb, 2 to go", percent: null, done: false });
});

test("v195: a goal that cannot be measured stays plain text", () => {
  const state = log([session("2026-12-21", [["Bench Press", [done(195, "6")]], ["Pull-ups", [body("8")]]], [{ activityType: "run", actualDistanceKm: 5, actualDurationMin: 24 }])]);
  for (const goal of ["", "Feel better", "Stretch 3 times a week", "Lose 10 lb", "Run 20 km a week", "Run 5 km 3 times a week", "Bench 225 lb at 180 lb bodyweight", "100 pull-ups in 10 minutes", "Bench 1.5x bodyweight", "Sleep 8 hours", "Pass the FORCE test in 2027", "50 push-ups a day", "Pull-ups 3x10"]) assert.equal(say(goal, state), null, goal);
});

test("v195: ladders go up or down, and never wipe finished sets", () => {
  assert.deepEqual(ladderReps(1, 1, 5), [1, 2, 3, 4, 5]);
  assert.deepEqual(ladderReps(21, 6, 9), [21, 15, 9]);
  assert.deepEqual(ladderReps(2, 2, 7), [2, 4, 6]);
  for (const bad of [[5, 1, 5], [1, 0, 5], [null, 1, 5], [1, 1, 500], [1, 10, 5], [1.5, 1, 5]] as const) assert.deepEqual(ladderReps(bad[0], bad[1], bad[2]), []);
  const warm = done(45, "10", { warmup: true }), finished = body("1"), open = { ...makeSet("lb"), loadType: "bodyweight" as const, weightMode: "added" as const, plannedReps: "8" };
  const next = withLadder({ ...makeExercise("lb", 90), sets: [warm, finished, open] }, [2, 3, 4], "lb");
  assert.deepEqual(next.sets.map((set) => set.actualReps || set.plannedReps), ["10", "1", "2", "3", "4"]);
  assert.ok(next.sets.slice(2).every((set) => set.loadType === "bodyweight" && !set.completed));
  assert.deepEqual(next.deletedSetIds, [open.id]);
});

test("v195: the gym in use fills in equipment, and a typed change still wins", () => {
  const gym = { id: "g2", name: "Hotel", equipment: "Dumbbells, Treadmill" };
  const base = defaultState();
  const state = { ...base, settings: { ...base.settings, gyms: [{ id: "g1", name: "Home", equipment: "" }, gym], activeGymId: "g2", coachCheckIn: { ...base.settings.coachCheckIn, equipment: gymText(gym) } } };
  assert.equal(resolveCoachOptionsFromDraft(defaultCoachDraft(TODAY), state, TODAY).equipment, "Hotel: Dumbbells, Treadmill");
  assert.equal(resolveCoachOptionsFromDraft({ ...defaultCoachDraft(TODAY), equipment: "Only bands" }, state, TODAY).equipment, "Only bands");
  assert.equal(toggleEquipment("Dumbbells, Treadmill", "dumbbells"), "Treadmill");
  assert.equal(toggleEquipment("", "Bench"), "Bench");
  const kept = validateSyncedState(JSON.parse(JSON.stringify(state)));
  assert.deepEqual(kept.settings.gyms, state.settings.gyms);
  assert.equal(mergeTrainingStates(kept, kept).settings.activeGymId, "g2");
});

test("v195: a tick-only item is an activity with nothing to fill in, and survives a backup", () => {
  const entry = { id: "c1", name: "Cold plunge", category: "Activity", trackingType: "time" as const, tickOnly: true, updatedAt: "2026-12-24T10:00:00.000Z" };
  const built = buildWorkoutItemFromCatalog(customEntryToCatalog(entry), "lb", 90);
  assert.equal(built.kind, "activity");
  if (built.kind !== "activity") return;
  assert.equal(built.activity.tickOnly, true);
  const workout = { ...session("2026-12-22", []), cardio: [{ ...built.activity, completed: true }], blockOrder: [{ type: "activity" as const, id: built.activity.id }] };
  const kept = validateSyncedState(JSON.parse(JSON.stringify({ ...defaultState(), workouts: [workout], customExercises: [entry] })));
  assert.equal(kept.workouts[0]!.cardio[0]!.tickOnly, true);
  assert.equal(kept.customExercises![0]!.tickOnly, true);
});
