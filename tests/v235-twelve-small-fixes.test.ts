import assert from "node:assert/strict";
import test from "node:test";
import { minutesText } from "../app/domain/completion";
import { correctHyroxSplit, hyroxChanged, hyroxExport, hyroxPreset, hyroxShownSplits, hyroxSummary, hyroxTime, hyroxTotal, makeHyroxWorkout } from "../app/domain/hyrox";
import { changeWorkoutDate, plainPlanName, reschedulePlannedWorkout } from "../app/domain/plan-review";
import { describePerformedSet, loadTimesReps } from "../app/domain/training-metrics";
import { exerciseIdentity } from "../app/domain/exercise-identity";
import { suggestedSubstitutions } from "../app/domain/training-workflow";
import { defaultState, makeWorkout, type BodyweightEntry, type TrainingSet } from "../app/domain/training-types";
import { undoReplacedBodyweight } from "../app/shell/use-progress-actions";

test("v235: one style for times", () => {
  assert.equal(minutesText(24), "24 min");
  assert.equal(minutesText(26.5), "26:30");
  assert.equal(minutesText(0.42), "25 sec");
  assert.equal(minutesText(0.5), "30 sec");
  assert.equal(minutesText(248.9333), "4:08:56");
  assert.equal(minutesText(90), "90 min");
  assert.equal(minutesText(0), "0 min");
});

const parts = (names: string[]) => hyroxPreset("men_open").filter((segment) => names.includes(segment.name));

test("v235: fewer HYROX parts are not a modified setup, but a changed weight, name or order is", () => {
  const some = makeHyroxWorkout("men_open", parts(["Run 1", "SkiErg", "Run 2", "Sled Push"])).hyrox!;
  assert.equal(hyroxChanged(some), false);
  assert.doesNotMatch(hyroxSummary(some), /Modified/);
  assert.equal(hyroxChanged(makeHyroxWorkout("men_open").hyrox!), false);
  const heavier = parts(["Run 1", "Sled Push"]).map((segment) => segment.name === "Sled Push" ? { ...segment, loadKg: 160 } : segment);
  assert.equal(hyroxChanged(makeHyroxWorkout("men_open", heavier).hyrox!), true);
  assert.equal(hyroxChanged(makeHyroxWorkout("men_open", [...parts(["Run 1", "Sled Push"])].reverse()).hyrox!), true);
  assert.equal(hyroxChanged({ ...some, season: "2025/26" }), true, "an older season keeps what was saved");
  assert.equal(hyroxChanged({ ...makeHyroxWorkout("men_open").hyrox!, modified: true }), true);
});

test("v235: the HYROX parts shown add up to the total, and saved times stay exact", () => {
  const workout = makeHyroxWorkout("men_open", parts(["Run 1", "SkiErg", "Run 2", "Sled Push"]));
  const exact = [281_900, 214_800, 276_700, 158_900];
  workout.hyrox!.segments.forEach((segment, index) => { segment.splitMs = exact[index]!; });
  const session = workout.hyrox!, shown = hyroxShownSplits(session);
  assert.equal(hyroxTime(shown.reduce<number>((sum, ms) => sum + ms!, 0)), hyroxTime(hyroxTotal(session)));
  assert.deepEqual(session.segments.map((segment) => segment.splitMs), exact);
  const typed = correctHyroxSplit(workout, session.segments[1]!.id, 200_000).hyrox!;
  assert.equal(hyroxTime(hyroxShownSplits(typed)[1]!), "3:20", "a time you type is shown as typed");
  session.segments[3]!.splitMs = null;
  assert.equal(hyroxShownSplits(session)[3], null);
  assert.ok(hyroxExport(workout).every((line) => !line.startsWith("Sled Push")));
});

test("v235: a hold without a weight is only its time; everything else keeps its load", () => {
  const hold = { loadType: "unrecorded", unit: "lb", weightMode: "total" } as const;
  assert.equal(loadTimesReps(hold, null, "40 sec"), "40 sec");
  assert.equal(loadTimesReps(hold, null, "8"), "Load not recorded × 8");
  assert.equal(loadTimesReps({ ...hold, loadType: "weighted" }, 25, "40 sec"), "25 lb total × 40 sec");
  assert.equal(loadTimesReps({ ...hold, loadType: "bodyweight" }, null, "40 sec"), "Bodyweight × 40 sec");
  const set = { ...makeWorkout("lb", 90, "x").exercises[0]!.sets[0]!, loadType: "unrecorded", completed: true, actualReps: "35 sec", actualWeight: null, plannedWeight: null } as TrainingSet;
  assert.equal(describePerformedSet(set), "35 sec");
});

test("v235: only a name made from the date moves with the date", () => {
  const plan = { ...makeWorkout("lb", 90, plainPlanName("2026-12-31")), status: "planned" as const, date: "2026-12-31" };
  assert.equal(reschedulePlannedWorkout(plan, "2027-01-01", "now").name, plainPlanName("2027-01-01"));
  assert.equal(changeWorkoutDate(plan, "2027-01-02").name, plainPlanName("2027-01-02"));
  assert.equal(reschedulePlannedWorkout({ ...plan, name: "Leg day" }, "2027-01-01", "now").name, "Leg day");
});

test("v235: suggested swaps have capitals and still match your own names", () => {
  const names = suggestedSubstitutions(defaultState(), "Barbell Bench Press");
  assert.ok(names.includes("Dumbbell Bench Press"));
  for (const name of names) assert.match(name, /^[A-Z][a-z]+(?:[ -][A-Z][a-z]+)*$/);
  assert.equal(exerciseIdentity("Dumbbell Bench Press"), exerciseIdentity("Dumbbell bench press"));
});

test("v235: Undo puts back a replaced weigh-in and never overwrites a newer change", () => {
  const entry = (id: string, date: string, weight: number): BodyweightEntry => ({ id, date, weight, unit: "lb", updatedAt: `${date}T08:00:00.000Z` });
  const kept = entry("b", "2026-12-23", 181.4), moved = entry("a", "2026-12-28", 181);
  const saved = { ...moved, date: "2026-12-23", updatedAt: "2026-12-29T09:00:00.000Z" };
  const after = { ...defaultState(), bodyweightEntries: [saved], deletedBodyweightIds: ["b", "old"] };
  const undone = undoReplacedBodyweight(after, saved, [kept, moved], "2026-12-29T09:00:03.000Z")!;
  assert.deepEqual(undone.bodyweightEntries.map(({ id, date, weight }) => [id, date, weight]), [["b", "2026-12-23", 181.4], ["a", "2026-12-28", 181]]);
  assert.ok(undone.bodyweightEntries.every((item) => item.updatedAt === "2026-12-29T09:00:03.000Z"), "wins over the replaced copy in a merge");
  assert.deepEqual(undone.deletedBodyweightIds, ["old"]);
  assert.equal(undoReplacedBodyweight({ ...after, bodyweightEntries: [{ ...saved, weight: 180, updatedAt: "2026-12-29T09:00:02.000Z" }] }, saved, [kept, moved]), null);
  assert.equal(undoReplacedBodyweight({ ...after, bodyweightEntries: [saved, entry("c", "2026-12-28", 179)] }, saved, [kept, moved]), null);
  assert.equal(undoReplacedBodyweight({ ...after, bodyweightEntries: [] }, saved, [kept, moved]), null);
});
