import assert from "node:assert/strict";
import test from "node:test";
import { lastWorkouts, quietDays, quietLine, usualActivities } from "../app/domain/quiet-week";
import { makeCardio, makeWorkout, type CardioEntry, type WorkoutSession } from "../app/domain/training-types";
import { coverageLevels } from "../app/views/coverage-scale";
import { COLOR_THEMES } from "../app/domain/display-preferences";

const session = (name: string, date: string, cardio: CardioEntry[]): WorkoutSession =>
  ({ ...makeWorkout("lb", 90, name), date, status: "completed", completedAt: `${date}T10:00:00.000Z`, exercises: [], cardio: cardio.map((item) => ({ ...item, completed: true, actualDurationMin: 30 })), blockOrder: cardio.map((item) => ({ type: "activity" as const, id: item.id })) });
const brightness = (hex: string) => [1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16) / 255).map((value) => value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4).reduce((sum, value, index) => sum + value * [0.2126, 0.7152, 0.0722][index]!, 0);

test("v221: the quiet card waits a week and offers what is familiar", () => {
  const log = [session("Yoga", "2026-12-15", [makeCardio("yoga")]), session("Yoga", "2026-12-12", [makeCardio("yoga")]), session("Walk", "2026-12-10", [makeCardio("walk")])];
  assert.equal(quietDays(log, "2026-12-21"), null, "six days");
  assert.equal(quietDays(log, "2026-12-22"), 7);
  assert.equal(quietDays([], "2026-12-22"), null);
  assert.deepEqual(usualActivities(log, {}, []).map((usual) => usual.button), ["yoga", "walk"]);
  assert.deepEqual(usualActivities(log, { hiddenActivities: ["yoga"] }, []).map((usual) => usual.button), ["walk"], "hidden stays away");
  assert.deepEqual(lastWorkouts(log).map((workout) => workout.name), ["Yoga", "Walk"], "each name once");
  for (let days = 7; days < 80; days += 1) assert.doesNotMatch(quietLine(days), /miss|lazy|fail|behind|lost|streak/i);
});

test("v221: a few sets stand out from none, and more sets are always brighter", () => {
  for (const color of COLOR_THEMES) {
    const steps = coverageLevels({ muscleColor: color.id }).map((level) => brightness(level.color));
    assert.ok((steps[1]! + 0.05) / (steps[0]! + 0.05) >= 1.9, `${color.id} against no sets`);
    for (let step = 1; step < steps.length; step += 1) assert.ok(steps[step]! > steps[step - 1]!, color.id);
  }
});
