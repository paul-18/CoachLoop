import assert from "node:assert/strict";
import test from "node:test";
import { buildCoachPrompt } from "../app/interchange/coach-export";
import { bodyweightTrendSeries } from "../app/domain/progress-trends";
import { changesSince, placeLabels, startLineBrief, startWeight, weightScale, weightSince } from "../app/domain/start-line";
import { mergeTrainingStates } from "../app/persistence/cloud-sync";
import { parseBackup, restoredState, serializeBackup } from "../app/persistence/backup-tools";
import { prepareLoadedState } from "../app/persistence/migrations";
import { stampSettings } from "../app/persistence/settings-merge";
import { DEFAULT_COACH_BRIEF_SECTIONS, defaultState, makeExercise, makeSet, makeWorkout, type CoachOptions, type PinnedBenchmark, type StartLine, type TrainingSet, type TrainingState, type WorkoutSession } from "../app/domain/training-types";

const TODAY = "2026-12-30", START = "2026-12-03", at = "2026-12-30T08:00:00.000Z";
const both = { bodyweight: true, waist: true };
const weigh = (...entries: Array<[string, number, ("lb" | "kg")?]>) => entries.map(([date, weight, unit = "lb"]) => ({ id: `w${date}`, date, weight, unit, updatedAt: at }));
const did = (weight: number, reps: string, more: Partial<TrainingSet> = {}) => makeSet("lb", { plannedReps: reps, actualReps: reps, plannedWeight: weight, actualWeight: weight, loadType: "weighted", weightMode: "total", completed: true, ...more });
const day = (date: string, name: string, ...sets: TrainingSet[]): WorkoutSession => ({ ...makeWorkout("lb", 90, name), date, status: "completed", completedAt: `${date}T18:00:00.000Z`, exercises: [{ ...makeExercise("lb", 90, name), sets }], cardio: [] });
const state = (line: StartLine | undefined, more: Partial<TrainingState> = {}): TrainingState => {
  const base = defaultState();
  return { ...base, ...more, settings: { ...base.settings, ...more.settings, ...(line ? { startLine: line } : {}) } };
};
const points = (...entries: Array<[string, number]>) => bodyweightTrendSeries(weigh(...entries), "lb").points;
const run = (attempts: Array<[string, string, string?]>, name = "2 mile run"): PinnedBenchmark => ({ id: name, name, protocol: "Track", result: attempts.at(-1)![1], testedOn: attempts.at(-1)![0], attempts: attempts.map(([date, result, protocol = "Track"], index) => ({ id: `${name}${index}`, date, result, protocol, updatedAt: at })), retestDays: null, updatedAt: at });
const names = (value: TrainingState) => changesSince(value, TODAY).map((item) => item.name);
const options = { mode: "new", days: 7, energy: "", sleep: "", soreness: "", timeAvailable: "", equipment: "", restrictions: "", schedule: "", request: "" } as unknown as CoachOptions;

test("v237: the starting weight comes from the trend on, before or after the date", () => {
  const line = { date: START };
  assert.equal(startWeight(line, points([START, 183.4]), "lb")?.value, 183.4);
  assert.equal(startWeight(line, points(["2026-11-26", 184], ["2026-12-04", 180]), "lb")?.value, 184, "a week before wins over the day after");
  assert.equal(startWeight(line, points(["2026-11-25", 184], ["2026-12-10", 181]), "lb")?.value !== 184, true, "eight days before is too old");
  assert.equal(startWeight(line, points(["2026-12-10", 181]), "lb")?.value, 181);
  assert.equal(startWeight(line, points(["2026-11-25", 184], ["2026-12-11", 181]), "lb"), null);
  assert.deepEqual(startWeight({ ...line, weight: { value: 190, unit: "lb" } }, points([START, 183.4]), "lb"), { value: 190, typed: true });
});

test("v237: the change is the trend, and needs a weigh-in after the start line", () => {
  const trend = points([START, 184], ["2026-12-05", 180]);
  assert.equal(weightSince({ date: START }, trend, "lb")!.to, Number(trend.at(-1)!.ema.toFixed(1)));
  assert.notEqual(weightSince({ date: START }, trend, "lb")!.to, 180);
  assert.equal(weightSince({ date: START }, points([START, 184]), "lb"), null);
  assert.equal(weightSince({ date: TODAY }, trend, "lb"), null);
  assert.equal(weightSince({ date: START }, points(["2026-12-06", 184]), "lb"), null, "the first weigh-in after the date is the start itself");
  assert.equal(weightSince({ date: START, weight: { value: 186, unit: "lb" } }, points(["2026-12-06", 184]), "lb")!.delta, -2);
});

test("v237: the scale fits both lines, and a goal far away is left out", () => {
  const near = weightScale([183, 181], 183.4, 180);
  assert.equal(near.goalFits, true);
  assert.ok(near.ticks[0]! <= 180 && near.ticks.at(-1)! >= 183.4);
  assert.equal(weightScale([183, 181], 183.4, 160).goalFits, false);
  assert.ok(weightScale([183, 181], 183.4, 160).ticks[0]! > 160);
  assert.equal(weightScale([183, 181], 183.4, 186).goalFits, true, "a goal above works too");
  assert.equal(weightScale([200, 170], 200, 160).goalFits, true);
});

test("v237: weight is neutral without a goal weight and colored only when moving toward it", () => {
  const bodyweightEntries = weigh([START, 184], ["2026-12-20", 180]);
  const better = (goal?: number) => changesSince(state({ date: START, ...(goal ? { goalWeight: { value: goal, unit: "lb" } } : {}) }, { bodyweightEntries }), TODAY)[0]!.better;
  assert.equal(better(), false);
  assert.equal(better(178), true);
  assert.equal(better(190), false);
});

test("v237: a lift compares the four weeks before with the last four weeks, in the same measure", () => {
  const goals = ["Bench 225 lb"];
  const workouts = [day("2026-11-01", "Barbell Bench Press", did(250, "1")), day("2026-11-20", "Barbell Bench Press", did(205, "1")), day("2026-12-20", "Barbell Bench Press", did(215, "1"))];
  const [bench] = changesSince(state({ date: START }, { goals, workouts }), TODAY);
  assert.deepEqual([bench!.from, bench!.to, bench!.change, bench!.better], ["205", "215 lb", "+10 lb", true]);
  assert.deepEqual(names(state({ date: START }, { goals, workouts: workouts.slice(0, 2) })), []);
  assert.deepEqual(names(state({ date: START }, { goals, workouts: workouts.slice(2) })), []);
  assert.deepEqual(names(state({ date: START }, { goals: [], workouts })), [], "only lifts a goal names");
  const perHand = day("2026-12-20", "Barbell Bench Press", did(100, "5", { weightMode: "per_hand" }));
  assert.deepEqual(names(state({ date: START }, { goals, workouts: [workouts[1]!, perHand] })), [], "never two kinds of result");
  const drop = changesSince(state({ date: START }, { goals, workouts: [workouts[2]!, day("2026-11-20", "Barbell Bench Press", did(225, "1"))] }), TODAY)[0]!;
  assert.deepEqual([drop.change, drop.better], ["−10 lb", false]);
});

test("v237: a result on the start date counts as before, and one older than 28 days does not", () => {
  const goals = ["Bench 225"], after = day("2026-12-20", "Barbell Bench Press", did(215, "1"));
  const with_ = (date: string) => names(state({ date: START }, { goals, workouts: [day(date, "Barbell Bench Press", did(205, "1")), after] }));
  assert.equal(with_(START).length, 1);
  assert.equal(with_("2026-11-06").length, 1);
  assert.equal(with_("2026-11-05").length, 0);
});

test("v237: a test needs the same protocol, and faster is better", () => {
  const goals = ["2 mile run under 14:00"];
  const [mile] = changesSince(state({ date: START }, { goals, benchmarks: [run([["2026-12-02", "15:10"], ["2026-12-28", "14:32"]])] }), TODAY);
  assert.deepEqual([mile!.from, mile!.to, mile!.change, mile!.better], ["15:10", "14:32", "38 s faster", true]);
  assert.deepEqual(names(state({ date: START }, { goals, benchmarks: [run([["2026-12-02", "15:10"], ["2026-12-28", "14:32", "Treadmill"]])] })), []);
  assert.deepEqual(names(state({ date: START }, { goals: ["Bench 225"], benchmarks: [run([["2026-12-02", "15:10"], ["2026-12-28", "14:32"]])] })), []);
});

test("v237: goals decide the order and four is the most", () => {
  const lift = (name: string) => [day("2026-11-20", name, did(200, "1")), day("2026-12-20", name, did(210, "1"))];
  const value = state({ date: START }, {
    goals: ["Deadlift 405", "Bench 225", "Squat 315"], bodyweightEntries: weigh([START, 184], ["2026-12-20", 180]),
    waistEntries: [{ id: "a", date: "2026-12-01", cm: 90, updatedAt: at }, { id: "b", date: "2026-12-20", cm: 88, updatedAt: at }],
    workouts: [...lift("Barbell Bench Press"), ...lift("Barbell Back Squat"), ...lift("Barbell Deadlift")],
  });
  assert.deepEqual(names(value), ["Bodyweight", "Waist", "Barbell Deadlift", "Barbell Bench Press"]);
});

test("v237: the AI gets one line, without the parts that are switched off", () => {
  const value = state({ date: START }, { goals: ["Bench 225"], bodyweightEntries: weigh([START, 184], ["2026-12-20", 180]), workouts: [day("2026-11-20", "Barbell Bench Press", did(205, "1")), day("2026-12-20", "Barbell Bench Press", did(215, "1"))] });
  assert.match(startLineBrief(value, TODAY, both), /^Since start line 2026-12-03: bodyweight 184 → [\d.]+ lb; Barbell Bench Press e1RM 205 → 215 lb$/);
  assert.equal(startLineBrief(value, TODAY, { bodyweight: false, waist: true }), "Since start line 2026-12-03: Barbell Bench Press e1RM 205 → 215 lb");
  assert.equal(startLineBrief(state({ date: START }), TODAY, both), "");
});

test("v237: the summary without a start line, or with nothing to compare, stays as it was", () => {
  const plain = state(undefined, { goals: ["Bench 225"] }), withLine = { ...plain, settings: { ...plain.settings, startLine: { date: START } } };
  const text = buildCoachPrompt(plain, options);
  assert.doesNotMatch(text, /start line/i);
  assert.equal(buildCoachPrompt(withLine, options), text);
  assert.ok(DEFAULT_COACH_BRIEF_SECTIONS.goals);
});

test("v237: the line survives a backup, a restore and a unit change, and old backups still open", () => {
  const line: StartLine = { date: START, weight: { value: 183.4, unit: "lb" }, goalWeight: { value: 180, unit: "lb" } };
  const back = restoredState(defaultState(), parseBackup(serializeBackup(state(line))), "replace");
  assert.deepEqual(back.settings.startLine, line);
  assert.deepEqual(prepareLoadedState(back).settings.startLine, line);
  assert.equal(restoredState(defaultState(), parseBackup(serializeBackup(state(undefined))), "replace").settings.startLine, undefined);
  assert.throws(() => parseBackup(serializeBackup(state({ date: "soon" }))));
  assert.deepEqual(startWeight(line, [], "kg"), { value: 83.2, typed: true });
  assert.deepEqual(startWeight(line, [], "lb"), { value: 183.4, typed: true });
});

test("v237: with Combine both, the later change wins as a whole, and so does removing it", () => {
  const copy = (line: StartLine | undefined, when: string): TrainingState => {
    const before = { ...state({ date: "2026-11-01", goalWeight: { value: 170, unit: "lb" } }), settingsUpdatedAt: "2026-12-01T00:00:00.000Z" };
    const { startLine: _old, ...rest } = before.settings;
    void _old;
    const after = { ...before, settings: line ? { ...rest, startLine: line } : rest, settingsUpdatedAt: when };
    return { ...after, settingsChangedAt: stampSettings(before, after) };
  };
  const early = copy({ date: START, goalWeight: { value: 180, unit: "lb" } }, "2026-12-10T00:00:00.000Z"), late = copy({ date: "2026-12-05" }, "2026-12-11T00:00:00.000Z"), gone = copy(undefined, "2026-12-12T00:00:00.000Z");
  for (const [a, b] of [[early, late], [late, early]] as const) assert.deepEqual(mergeTrainingStates(a, b).settings.startLine, { date: "2026-12-05" });
  for (const [a, b] of [[early, gone], [gone, early]] as const) assert.equal(mergeTrainingStates(a, b).settings.startLine, undefined);
});

test("v237: labels keep off each other, the latest dot and the dates, even for the same weight", () => {
  const area = { left: 44, right: 346, top: 4, bottom: 200 };
  for (let a = 22; a <= 176; a += 7) for (let b = a; b <= 176; b += 7) for (let dot = 22; dot <= 176; dot += 7) {
    const spots = placeLabels([{ y: a, width: 77 }, { y: b, width: 56 }], area, [[38, a], [346, dot]], [346, dot]);
    const boxes = spots.map((spot, index) => ({ left: spot.x, right: spot.x + (index ? 56 : 77), top: spot.y - 11, bottom: spot.y + 3 }));
    const [one, two] = boxes as [(typeof boxes)[0], (typeof boxes)[0]];
    assert.ok(one.right <= two.left || two.right <= one.left || one.bottom <= two.top || two.bottom <= one.top, `labels at ${a} and ${b}, dot ${dot}`);
    for (const box of boxes) {
      assert.ok(box.top >= 4 && box.bottom <= 200);
      assert.ok(346 >= box.right + 5 || dot <= box.top - 5 || dot >= box.bottom + 5, `dot ${dot} at ${a} and ${b}`);
    }
  }
});
