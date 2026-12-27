import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import test from "node:test";
import { distanceText, nextOpenSet, totalTimeText } from "../app/domain/completion";
import { workoutComplianceSummary } from "../app/domain/compliance-summary";
import { setTargetText } from "../app/domain/plan-lines";
import { cardioWeeks } from "../app/domain/progress-overview";
import { skipReasonText, SKIP_REASONS } from "../app/domain/skip-reasons";
import { formatLoad, gymWeight } from "../app/domain/training-metrics";
import { defaultState, makeCardio, makeExercise, makeSet, makeWorkout, type TrainingSet, type WorkoutSession } from "../app/domain/training-types";
import { substituteExercise } from "../app/domain/training-workflow";
import { UNDO_MS } from "../app/domain/undo-time";
import { keyboardHeight } from "../app/pwa/keyboard-height";

const NOW = "2026-12-26T12:00:00.000Z";
const set = (changes: Partial<TrainingSet> = {}) => makeSet("lb", { plannedReps: "5", plannedWeight: 100, loadType: "weighted", weightMode: "total", ...changes });

test("v217: every message with Undo stays five seconds, never longer", () => {
  assert.equal(UNDO_MS, 5000);
  const files = (readdirSync(new URL("../app", import.meta.url), { recursive: true }) as string[]).filter((file) => /\.tsx?$/.test(file));
  let found = 0;
  for (const file of files) {
    const source = readFileSync(new URL(`../app/${file}`, import.meta.url), "utf8");
    for (const match of source.matchAll(/action: \{\s*label: "Undo"/g)) {
      found += 1;
      assert.match(source.slice(Math.max(0, match.index - 60), match.index), /duration: UNDO_MS,\s*$/, `${file} at ${match.index}`);
    }
  }
  assert.ok(found >= 40, `${found} messages`);
});

test("v217: a sideways iPhone never reports less than the whole keyboard", () => {
  const upright = { innerWidth: 402, innerHeight: 874 }, sideways = { innerWidth: 874, innerHeight: 402 };
  assert.equal(keyboardHeight(upright, { height: 874, scale: 1 }), 0);
  assert.equal(keyboardHeight(upright, { height: 504, scale: 1 }), 370);
  assert.equal(keyboardHeight(sideways, { height: 402, scale: 1 }), 0);
  assert.equal(keyboardHeight(sideways, { height: 334, scale: 1 }), 240, "iOS reports only the bar above the keys");
  assert.equal(keyboardHeight(sideways, { height: 140, scale: 1 }), 262, "a true number is kept");
  assert.equal(keyboardHeight(upright, { height: 400, scale: 2 }), 0, "zooming in is not a keyboard");
});

test("v217: the next set is the one after the last finished set, and shows what was typed", () => {
  const warmup = set({ id: "w", warmup: true }), one = set({ id: "1", completed: true }), two = set({ id: "2" });
  assert.equal(nextOpenSet([warmup, one, two])?.id, "2");
  assert.equal(nextOpenSet([warmup, one])?.id, "w");
  assert.equal(nextOpenSet([one]), undefined);
  assert.equal(setTargetText(set({ actualWeight: 110, actualReps: "6" })), "100 lb × 5");
  assert.equal(setTargetText(set({ actualWeight: 110, actualReps: "6" }), true), "110 lb × 6");
  assert.equal(setTargetText(set({ actualWeight: 110 }), true), "110 lb × 5");
});

test("v217: sets done before a swap still count in History", () => {
  const exercise = { ...makeExercise("lb", 90, "Bench Press"), sets: [set({ completed: true, actualReps: "5", actualWeight: 100 }), set(), set()] };
  const start: WorkoutSession = { ...makeWorkout("lb", 90, "Push"), startedFromPlan: true, status: "active", startedAt: NOW, exercises: [exercise], cardio: [], blockOrder: [{ type: "exercise", id: exercise.id }] };
  const swapped = substituteExercise(start, exercise.id, "Dumbbell Bench Press", "lb");
  const done: WorkoutSession = { ...swapped, status: "completed", completedAt: NOW, exercises: swapped.exercises.map((item) => item.substitutedFor ? { ...item, sets: item.sets.map((one) => ({ ...one, completed: true, skipped: false, actualReps: "8", actualWeight: 40 })) } : item) };
  const total = done.exercises.filter((item) => item.substitutedFor).flatMap((item) => item.sets).length + 1;
  assert.match(workoutComplianceSummary(done, [done]).badge ?? "", new RegExp(`^${total}/${total} sets`));
});

test("v217: a skip shows the words you tapped", () => {
  for (const [saved, shown] of SKIP_REASONS) assert.equal(skipReasonText(saved), shown);
  assert.equal(skipReasonText("Recovery / fatigue: slept badly"), "Tired: slept badly");
  assert.equal(skipReasonText("Flat tyre"), "Flat tyre");
  assert.equal(skipReasonText(""), "");
});

test("v217: short sleds are seconds and metres", () => {
  assert.equal(totalTimeText(25 / 60), "25 sec");
  assert.equal(totalTimeText(0), "0 min");
  assert.equal(totalTimeText(42.4), "42 min");
  assert.equal(distanceText(0.04), "40 m");
  assert.equal(distanceText(1.2, true), "1,200 m");
  assert.equal(distanceText(0.4), "0.4 km");
  const sled = { ...makeCardio("force"), name: "Sled Push", completed: true, actualDistanceKm: 0.04, actualDurationMin: 25 / 60 };
  const workout: WorkoutSession = { ...makeWorkout("lb", 90, "Sled"), date: "2026-12-26", status: "completed", completedAt: NOW, exercises: [], cardio: [sled], blockOrder: [{ type: "activity", id: sled.id }] };
  const [week] = cardioWeeks({ ...defaultState(), workouts: [workout] }, "2026-12-26");
  assert.equal(week?.measure, "m");
  assert.equal(week?.values.at(-1), 40);
});

test("v217: switching units gives weights a gym can load, and back again", () => {
  assert.equal(gymWeight(220, "lb", "kg"), 99.8);
  for (let weight = 5; weight <= 600; weight += 2.5) assert.equal(gymWeight(gymWeight(weight, "lb", "kg"), "kg", "lb"), weight, `${weight} lb`);
  assert.equal(gymWeight(100, "kg", "lb"), 220.5);
  assert.equal(formatLoad("weighted", 99.7903, "kg", "total"), "99.79 kg total");
});
