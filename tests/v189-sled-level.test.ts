import assert from "node:assert/strict";
import test from "node:test";

import { completeActivityEffort, effortLines, effortText, makeActivityEffort, usesLevel } from "../app/domain/activity-logging";
import { effortHasTypedActual } from "../app/domain/completion";
import { defaultState, makeCardio, makeWorkout, type ActivityEffort, type TrainingState } from "../app/domain/training-types";
import { repeatWorkoutDraft } from "../app/domain/workout-copy";
import { buildCoachPrompt, workoutToText } from "../app/interchange/coach-export";
import { parseFitlog, workoutToFitlogV3 } from "../app/interchange/fitlog";
import { mergeTrainingStates } from "../app/persistence/cloud-sync";
import { validateLocalState } from "../app/persistence/training-validation";

const defaultCoachOptions = () => ({ mode: "new" as const, days: 7 as const, energy: "", sleep: "", soreness: "", timeAvailable: "", equipment: "", restrictions: "", schedule: "", request: "" });
const effort = (changes: Partial<ActivityEffort>) => ({ ...makeActivityEffort(), ...changes });
const session = (efforts: ActivityEffort[]): TrainingState => {
  const workout = makeWorkout("lb", 60, "Sled day"), sled = makeCardio("force", "Tank Push");
  sled.loggingStyle = "efforts"; sled.efforts = efforts; sled.completed = efforts.every((item) => item.completed);
  workout.exercises = []; workout.cardio = [sled]; workout.blockOrder = [{ type: "activity", id: sled.id }];
  workout.status = "completed"; workout.completedAt = new Date().toISOString();
  return { ...defaultState(), workouts: [workout] };
};
const tank = () => effort({ plannedDistanceM: 16, plannedLoad: 38, plannedLevel: 3 });
const sled = () => effort({ plannedDistanceM: 20, plannedLoad: 150 });

test("v189: the same sets read as one line, and results never borrow the plan silently", () => {
  const done = completeActivityEffort(sled());
  assert.deepEqual(effortLines([done, done, done], "lb"), ["3 × 20 m · 150 lb"]);
  assert.deepEqual(effortLines([done, { ...done, actualLoad: 160 }], "lb"), ["1 × 20 m · 150 lb", "1 × 20 m · 160 lb"]);
  assert.equal(effortText({ ...sled(), completed: true, actualDistanceM: 20 }, "lb"), "20 m · 150 lb (planned)");
});

test("v189: an ordinary sled never gains a level", () => {
  const done = completeActivityEffort(sled());
  assert.equal(usesLevel([done]), false);
  assert.equal("actualLevel" in done, false);
  const state = session([done]);
  assert.doesNotMatch(workoutToFitlogV3(state.workouts[0]), /level/i);
  assert.match(workoutToFitlogV3(state.workouts[0]), /^EFFORT\|20 m\|150 lb\|$/m, "old plans read exactly as before");
  assert.doesNotMatch(buildCoachPrompt(state, defaultCoachOptions()), /level 3|resistance levels/i);
});

test("v189: a level is kept by saving, merging, repeating, FITLOG and the AI summary", () => {
  const done = completeActivityEffort(tank());
  assert.equal(done.actualLevel, 3);
  assert.equal(effortText(done, "lb"), "16 m · 38 lb · level 3");
  assert.equal(effortHasTypedActual(effort({ actualLevel: 2 })), true);
  const state = session([done]);
  const saved = validateLocalState(JSON.parse(JSON.stringify(state)));
  assert.equal(saved.workouts[0].cardio[0].efforts?.[0].actualLevel, 3);
  assert.equal(mergeTrainingStates(saved, saved).workouts[0].cardio[0].efforts?.[0].actualLevel, 3);
  const again = repeatWorkoutDraft(state.workouts[0]).cardio[0].efforts![0];
  assert.deepEqual([again.plannedLevel, again.actualLevel ?? null], [3, null], "a repeat plans the level and starts unlogged");
  const text = workoutToFitlogV3(state.workouts[0]);
  assert.match(text, /^EFFORT\|16 m\|38 lb\|\|level 3$/m);
  assert.equal(parseFitlog(text).cardio[0].efforts?.[0].plannedLevel, 3);
  assert.match(workoutToText(state.workouts[0]), /16 m · 38 lb · level 3/);
  assert.match(buildCoachPrompt(state, defaultCoachOptions()), /EFFORT\|16 m\|38 lb\|\|level 3/);
});

test("v189: a wrong level is explained, not guessed", () => {
  const plan = (line: string) => `[FITLOG:3]\nWORKOUT|Sled|2026-12-24\nCARDIO|Tank Push\nTYPE|force\n${line}\n[/FITLOG]`;
  assert.throws(() => parseFitlog(plan("EFFORT|16 m|38 lb||hard")), /EFFORT/);
  assert.throws(() => parseFitlog(plan("EFFORT|16 m|38 lb||level 900")), /maximum supported level/);
});
