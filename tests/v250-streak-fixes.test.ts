import assert from "node:assert/strict";
import test from "node:test";
import { addDays, streakDetails } from "../app/domain/training-streak";
import { defaultState, makeCardio, makeWorkout, type StreakBreak, type TrainingState } from "../app/domain/training-types";

const MONDAY = "2026-10-05", T = "2026-10-01T00:00:00.000Z", week = (index: number) => addDays(MONDAY, index * 7);
const freeze = (start: string): StreakBreak => ({ id: `f-${start}`, kind: "freeze", start, end: addDays(start, 6), updatedAt: T });
const log = (weeks: number[], streakBreaks: StreakBreak[]): TrainingState => {
  const base = defaultState();
  return { ...base, settings: { ...base.settings, streakGoals: [{ from: "2026-01-05", days: 3 }] }, streakBreaks, workouts: weeks.flatMap((days, index) => Array.from({ length: days }, (_, day) => ({
    ...makeWorkout("lb", 90), id: `w${index}-${day}`, date: addDays(week(index), day), status: "completed" as const, cardio: [{ ...makeCardio("run"), completed: true, actualDurationMin: 20 }],
  }))) };
};

test("v250: a planned freeze only counts as set aside while there is a freeze for it", () => {
  const plan = [freeze(week(5))];
  const before = streakDetails(log([3, 3, 3, 3], plan), week(4));
  assert.deepEqual([[...before.setAside], before.ready, before.freezes], [[week(5)], 0, 1]);
  const used = streakDetails(log([3, 3, 3, 3, 0], plan), week(5));
  assert.deepEqual([[...used.setAside], used.ready, used.freezes, used.weeks], [[], 0, 0, 4], "the week before used it");
});

test("v250: with two planned and one freeze, the first week gets it", () => {
  const plan = [freeze(week(6)), freeze(week(5))];
  assert.deepEqual([...streakDetails(log([3, 3, 3, 3], plan), week(4)).setAside], [week(5)]);
  assert.deepEqual([...streakDetails(log([3, 3, 3, 3], [{ ...freeze(week(5)), deletedAt: T }]), week(4)).setAside], []);
});
