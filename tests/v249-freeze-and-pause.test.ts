import assert from "node:assert/strict";
import test from "node:test";
import { addDays, endPauses, streakDetails, streakNote, trainingWeekStreak, weekPlan } from "../app/domain/training-streak";
import { defaultState, makeCardio, makeWorkout, type StreakBreak, type TrainingState } from "../app/domain/training-types";
import { buildCoachPrompt } from "../app/interchange/coach-export";
import { backupChanges, parseBackup, restoredState, serializeBackup } from "../app/persistence/backup-tools";
import { mergeTrainingStates } from "../app/persistence/cloud-sync";
import { prepareLoadedState } from "../app/persistence/migrations";

const MONDAY = "2026-10-05", T = "2026-10-01T00:00:00.000Z";
const pause = (start: string, end: string, more: Partial<StreakBreak> = {}): StreakBreak => ({ id: `p-${start}`, kind: "away", start, end, updatedAt: T, ...more });
const freeze = (start: string): StreakBreak => ({ id: `f-${start}`, kind: "freeze", start, end: addDays(start, 6), updatedAt: T });
/** Days trained in each week from MONDAY on. */
const log = (weeks: number[], goal = 3, streakBreaks: StreakBreak[] = []): TrainingState => {
  const base = defaultState();
  return { ...base, settings: { ...base.settings, streakGoals: [{ from: "2026-01-05", days: goal }] }, streakBreaks, workouts: weeks.flatMap((days, week) => Array.from({ length: days }, (_, day) => ({
    ...makeWorkout("lb", 90), id: `w${week}-${day}`, date: addDays(MONDAY, week * 7 + day), status: "completed" as const, cardio: [{ ...makeCardio("run"), completed: true, actualDurationMin: 20 }],
  }))) };
};
const week = (index: number) => addDays(MONDAY, index * 7);
const at = (state: TrainingState, index: number, day = 0) => streakDetails(state, addDays(week(index), day));

test("v249: the goal shrinks with the days away, never below half", () => {
  const needs = (goal: number) => [0, 1, 2, 3, 4, 5, 6, 7].map((days) => { const plan = weekPlan(log([], goal, days ? [pause(MONDAY, addDays(MONDAY, days - 1))] : []), MONDAY); assert.equal(plan.paused, days); assert.equal(plan.off, days >= 5); return plan.need; });
  assert.deepEqual(needs(4), [4, 3, 3, 2, 2, 2, 2, 2]);
  assert.deepEqual(needs(1), [1, 1, 1, 1, 1, 1, 1, 1]);
  for (let goal = 1; goal <= 7; goal += 1) { const all = needs(goal); assert.equal(all[0], goal); for (let days = 1; days < 8; days += 1) assert.ok(all[days]! <= all[days - 1]! && all[days]! >= goal / 2); }
  assert.equal(weekPlan(log([], 4, [pause(MONDAY, addDays(MONDAY, 2)), pause(addDays(MONDAY, 1), addDays(MONDAY, 3), { id: "x", kind: "sick" })]), MONDAY).paused, 4, "two pauses on one day count once");
  assert.equal(weekPlan(log([], 4, [pause(MONDAY, addDays(MONDAY, 6), { deletedAt: T })]), MONDAY).paused, 0);
});

test("v249: four full weeks earn a freeze, two at most, and one saves a whole week", () => {
  assert.deepEqual([at(log([3, 3, 3]), 3).freezes, at(log([3, 3, 3]), 3).weeksToFreeze], [0, 1]);
  const four = at(log([3, 3, 3, 3]), 4);
  assert.deepEqual([four.weeks, four.freezes, four.weeksToFreeze], [4, 1, 4]);
  for (const days of [0, 2]) {
    const saved = at(log([3, 3, 3, 3, days]), 5);
    assert.deepEqual([saved.weeks, saved.freezes, saved.marks.get(week(4))], [4, 0, "freeze"], `${days} days trained uses one freeze`);
  }
  assert.equal(at(log([3, 3, 3, 3, 0, 0]), 6).weeks, 0, "two bad weeks with one freeze");
  const many = at(log(Array(14).fill(3)), 14);
  assert.deepEqual([many.freezes, many.weeksToFreeze], [2, null]);
  assert.equal(at(log([...Array(8).fill(3), 0, 0]), 10).weeks, 8, "the second bad week uses the second freeze");
  assert.equal(at(log([3, 3, 3, 3, 3, 3, 0, 3, 3]), 9).weeksToFreeze, 2, "the count starts again after a bad week");
  assert.equal(at(log([3, 3, 3, 3, 0]), 4, 6).weeks, 4);
  assert.equal(at(log([3, 3, 3, 3, 0]), 4, 6).freezes, 1, "nothing is used before the week is over");
});

test("v249: a paused week waits, keeps progress, and grows if the smaller goal is reached", () => {
  const off = [pause(week(2), addDays(week(2), 6))];
  const waits = at(log([3, 3, 0], 3, off), 3);
  assert.deepEqual([waits.weeks, waits.weeksToFreeze, waits.marks.get(week(2))], [2, 2, "pause"]);
  assert.equal(at(log([3, 3, 1], 3, off), 3).weeks, 2, "one workout while away changes nothing");
  assert.equal(at(log([3, 3, 2], 3, off), 3).weeks, 3);
  const part = [pause(week(2), addDays(week(2), 3))];
  assert.equal(at(log([4, 4, 2], 4, part), 3).weeks, 3, "away four days, two workouts");
  assert.equal(at(log([4, 4, 1], 4, part), 3).weeks, 0);
});

test("v249: a pause added later gives the freeze or the streak back", () => {
  const bad = log([3, 3, 3, 3, 1, 3]), sick = [pause(addDays(week(4), 1), addDays(week(4), 5), { kind: "sick" })];
  assert.equal(at(bad, 6).freezes, 0);
  assert.equal(at({ ...bad, streakBreaks: sick }, 6).freezes, 1);
  const broken = log([3, 3, 0, 3]);
  assert.equal(at(broken, 4).weeks, 1);
  assert.equal(at({ ...broken, streakBreaks: [pause(week(2), addDays(week(2), 6))] }, 4).weeks, 3);
});

test("v249: a planned freeze is set aside, kept if not needed, and used first by an earlier bad week", () => {
  const state = log([3, 3, 3, 3], 3, [freeze(week(5))]);
  assert.deepEqual([at(state, 4).freezes, at(state, 4).ready], [1, 0]);
  assert.equal(at(log([3, 3, 3, 3, 3], 3, [freeze(week(5))]), 5).thisWeek, "freeze");
  const trained = log([3, 3, 3, 3, 3, 3], 3, [freeze(week(5))]);
  assert.deepEqual([at(trained, 6).freezes, at(trained, 6).ready, at(trained, 6).weeks], [1, 1, 6]);
  const early = log([3, 3, 3, 3, 0], 3, [freeze(week(5))]);
  assert.deepEqual([at(early, 5).weeks, at(early, 5).thisWeek, at(early, 5).ready], [4, null, 0]);
});

test("v249: with no pause or freeze the numbers are never lower than before", () => {
  let seed = 7; const random = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  for (let round = 0; round < 300; round += 1) {
    const weeks = Array.from({ length: 1 + Math.floor(random() * 20) }, () => Math.floor(random() * 5)), state = log(weeks), last = weeks.length - 1;
    let old = 0; for (let index = weeks[last]! >= 3 ? last : last - 1; index >= 0 && weeks[index]! >= 3; index -= 1) old += 1;
    const now = trainingWeekStreak(state, addDays(week(last), 6));
    assert.ok(now.weeks >= old, weeks.join());
    assert.deepEqual([now.daysThisWeek, now.targetDays], [Math.min(3, weeks[last]!), 3]);
  }
});

test("v249: Today speaks once, and I'm back ends the pause", () => {
  const bad = log([3, 3, 3, 3, 1]), today = week(5), note = streakNote(at(bad, 5), bad, today)!;
  assert.deepEqual([note.kind, note.week], ["saved", week(4)]);
  assert.equal(streakNote(at(bad, 5), { ...bad, settings: { ...bad.settings, streakNoteSeen: note.id } }, today), null);
  const good = log([3, 3, 3, 3]);
  assert.equal(streakNote(at(good, 3, 6), good, addDays(week(3), 6))?.kind, "earned");
  assert.equal(streakNote(at(good, 6), good, week(6)), null, "old news is not news");
  const running = pause(week(0), week(2)), [ended] = endPauses([running], week(1), T);
  assert.deepEqual([ended!.end, ended!.deletedAt], [addDays(week(1), -1), undefined]);
  assert.ok(endPauses([pause(week(1), week(2))], week(1), T)[0]!.deletedAt);
  assert.deepEqual(endPauses([running], week(4), T), []);
});

test("v249: pauses survive save, backup and merge, a removed one stays removed, and bad ones are refused", () => {
  const gone = { deletedAt: "2026-12-02T00:00:00.000Z", updatedAt: "2026-12-02T00:00:00.000Z" };
  const phone = log([3], 3, [pause("2026-11-02", "2026-11-05", gone), pause("2026-12-07", "2026-12-09")]), backup = log([3], 3, [pause("2026-11-02", "2026-11-05"), freeze("2026-12-14")]);
  assert.deepEqual(prepareLoadedState(JSON.parse(JSON.stringify(phone))).streakBreaks, phone.streakBreaks);
  assert.deepEqual(parseBackup(serializeBackup(backup)).streakBreaks, backup.streakBreaks);
  for (const merged of [mergeTrainingStates(phone, backup), mergeTrainingStates(backup, phone), restoredState(phone, backup)]) {
    assert.equal(merged.streakBreaks!.length, 3);
    assert.ok(merged.streakBreaks!.find((item) => item.id === "p-2026-11-02")!.deletedAt);
  }
  assert.equal(restoredState(phone, backup, "merge", true).streakBreaks!.filter((item) => !item.deletedAt).length, 3);
  assert.deepEqual(backupChanges(phone, mergeTrainingStates(phone, backup)).sections, ["streakBreaks"]);
  assert.equal(prepareLoadedState(JSON.parse(JSON.stringify(defaultState()))).streakBreaks, undefined);
  for (const wrong of [{ start: "2026-12-09", end: "2026-12-07" }, { kind: "holiday" }, { start: "soon" }]) assert.throws(() => parseBackup(JSON.stringify({ ...backup, streakBreaks: [{ ...pause("2026-12-07", "2026-12-09"), ...wrong }] })), /Backup contains invalid data/);
});

test("v249: your AI still sees your usual goal in a week away", () => {
  const state = log([3], 4, [pause(week(1), addDays(week(1), 3))]);
  const brief = buildCoachPrompt(state, { mode: "update", days: 7, energy: "", sleep: "", soreness: "", timeAvailable: "", equipment: "", restrictions: "", schedule: "", request: "" } as never, week(1));
  assert.match(brief, /Weekly training goal: 4 days/);
});
