import assert from "node:assert/strict";
import test from "node:test";

import { makeCrossfit, parseWod } from "../app/domain/crossfit";
import { hasDoneWork, roundsScore } from "../app/domain/completion";
import { goalHint, goalProgress } from "../app/domain/goal-progress";
import { removeGym, saveGym } from "../app/domain/gyms";
import { buildRecipe, clockElapsed, DEFAULT_RECIPE, pauseClock, startClock, stepBack, tapDone } from "../app/domain/interval-run";
import { defaultState, makeCardio, makeExercise, makeSet, makeWorkout, type CardioEntry, type TrainingSet, type TrainingState, type WorkoutSession } from "../app/domain/training-types";
import { workoutToFitlogV3 } from "../app/interchange/fitlog";
import { mergeTrainingStates } from "../app/persistence/cloud-sync";
import { storedStateBoundary } from "../app/persistence/training-validation";
import { wholeWorkout } from "../app/views/share-lines";

const TODAY = "2026-12-24";
const done = (reps: string, weight: number | null, more: Partial<TrainingSet> = {}) => makeSet("lb", { completed: true, loadType: "weighted", weightMode: "total", plannedReps: "", actualReps: reps, actualWeight: weight, ...more });
const workout = (lifts: Array<[string, TrainingSet[]]>, cardio: CardioEntry[] = []): WorkoutSession => {
  const exercises = lifts.map(([name, sets]) => ({ ...makeExercise("lb", 90), name, sets }));
  return { ...makeWorkout("lb", 90), id: "w", name: "Session", date: "2026-12-20", status: "completed", exercises, cardio, blockOrder: [...exercises.map((item) => ({ type: "exercise" as const, id: item.id })), ...cardio.map((item) => ({ type: "activity" as const, id: item.id }))] };
};
const log = (...workouts: WorkoutSession[]): TrainingState => ({ ...defaultState(), workouts });
const wod = (): CardioEntry => ({ ...makeCrossfit({ format: "amrap", minutes: 20, rounds: null, scheme: "", moves: ["5 pull-ups", "10 push-ups"] }), completed: true, actualDurationMin: 20, roundsDone: 14, extraReps: 7 });

test("v199: a shared workout includes sets logged as a range of reps", () => {
  const session = workout([["Bench Press", [done("8-10", 135), done("8", 145)]]]);
  const whole = wholeWorkout(log(session), session)!;
  assert.match(whole.lines[0]!.detail, /135 lb × 8-10/);
  assert.match(whole.lines[0]!.detail, /145 lb × 8/);
  assert.equal(whole.stats.length, 0);
  assert.equal(hasDoneWork(workout([["Bench Press", [done("8", 45, { warmup: true })]]])), false);
  assert.equal(hasDoneWork(workout([["Bench Press", [done("8", 45, { skipped: true })]]])), false);
});

test("v199: a CrossFit score is in the shared picture and in FITLOG", () => {
  const session = workout([], [wod()]);
  assert.equal(roundsScore(session.cardio[0]!), "14 rounds + 7 reps");
  const whole = wholeWorkout(log(session), session)!;
  assert.deepEqual(whole.stats, [{ label: "Score", value: "14 rounds + 7 reps" }, { label: "Time", value: "20 min" }]);
  assert.equal(whole.lines[1]!.part, true);
  const fitlog = workoutToFitlogV3(session);
  assert.match(fitlog, /Score: 14 rounds \+ 7 reps/);
  assert.equal(fitlog.match(/Score:/g)!.length, 1);
});

test("v199: something that was only ticked off is shared as done", () => {
  const session = workout([], [{ ...makeCardio("other", "Cold plunge"), completed: true, tickOnly: true }]);
  assert.equal(wholeWorkout(log(session), session)!.lines[0]!.detail, "Done");
});

test("v199: a goal follows its own lift, and a change is not read as a target", () => {
  const state = log(workout([["Barbell Row", [done("5", 225)]], ["Leg Press", [done("5", 400)]], ["Overhead Press", [done("5", 115)]]]));
  const press = goalProgress("Press 135 lb", state, TODAY);
  assert.ok(press && press.percent !== 100, "Leg Press does not finish a Press goal");
  const body = { ...state, bodyweightEntries: [{ id: "b", date: "2026-12-20", weight: 180, unit: "lb" as const }] } as TrainingState;
  assert.equal(goalProgress("Cut 10 lb", body, TODAY), null);
  assert.match(goalHint("Cut 10 lb", body, TODAY)!.label, /Cut to 170 lb/);
});

test("v199: a comma works as a decimal point in goals and pasted CrossFit", () => {
  const state = log(workout([], [{ ...makeCardio("run", "Run"), completed: true, actualDistanceKm: 5, actualDurationMin: 25 }]));
  assert.ok((goalProgress("Run 5,5 km", state, TODAY)?.percent ?? 0) >= 90);
  assert.deepEqual(parseWod("For time:\nRun 1,5 km, 50 burpees")?.moves, ["Run 1.5 km", "50 burpees"]);
});

test("v199: CrossFit written on one line is recognised", () => {
  const amrap = parseWod("AMRAP 20 5 pull-ups, 10 push-ups")!;
  assert.deepEqual([amrap.format, amrap.minutes, amrap.moves], ["amrap", 20, ["5 pull-ups", "10 push-ups"]]);
  assert.equal(parseWod("3 rounds for time 10 burpees, 400m run")?.rounds, 3);
  const capped = parseWod("For time 50 burpees, 30 squats, 20 min cap")!;
  assert.deepEqual([capped.minutes, capped.moves], [20, ["50 burpees", "30 squats"]]);
  assert.equal(parseWod("21-15-9 for time thrusters, pull-ups")?.scheme, "21-15-9");
  assert.equal(parseWod("I did an amrap 20 today"), null);
});

test("v199: Back keeps a paused interval paused", () => {
  const plan = buildRecipe(DEFAULT_RECIPE);
  const next = tapDone(plan, startClock(plan[0]!.id, 0), 60_000);
  const back = stepBack(next.segments, pauseClock(next.clock!, 65_000), 70_000)!;
  assert.equal(back.clock.runningSince, null);
  assert.equal(clockElapsed(back.clock, 900_000), clockElapsed(back.clock, 70_000), "no time is added while paused");
  assert.notEqual(stepBack(next.segments, next.clock!, 70_000)!.clock.runningSince, null, "a running one keeps running");
});

test("v199: merging keeps gyms from both copies, and a removed gym stays removed", () => {
  const base = defaultState(), gym = (id: string) => ({ id, name: id, equipment: "Rack" });
  const with_ = (at: string, ...ids: string[]): TrainingState => ({ ...base, settingsUpdatedAt: `2026-12-${at}T10:00:00.000Z`, settings: ids.reduce((settings, id) => saveGym(settings, gym(id), `2026-12-${at}T10:00:00.000Z`), base.settings) });
  const phone = with_("20", "home", "work"), tablet = with_("21", "home", "hotel");
  const names = (state: TrainingState) => (state.settings.gyms ?? []).map((item) => item.id).sort();
  assert.deepEqual(names(mergeTrainingStates(phone, tablet)), ["home", "hotel", "work"]);
  assert.deepEqual(names(mergeTrainingStates(tablet, phone)), ["home", "hotel", "work"]);
  const removed = { ...phone, settings: removeGym(phone.settings, "work", "2026-12-22T10:00:00.000Z"), settingsUpdatedAt: "2026-12-22T10:00:00.000Z" };
  assert.deepEqual(names(mergeTrainingStates(removed, phone)), ["home"]);
  assert.deepEqual(names(mergeTrainingStates(phone, removed)), ["home"]);
});

test("v199: removed gyms survive saving", () => {
  const base = defaultState();
  const saved = storedStateBoundary.parse(JSON.parse(JSON.stringify({ ...base, settings: removeGym(base.settings, "x", "2026-12-22T10:00:00.000Z") }))) as TrainingState;
  assert.deepEqual(saved.settings.deletedGyms, [{ id: "x", at: "2026-12-22T10:00:00.000Z" }]);
});
