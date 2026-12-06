import assert from "node:assert/strict";
import test from "node:test";
import { APP_RELEASE } from "../app/app-release";
import { benchmarkAttempts, benchmarkDueDate } from "../app/domain/benchmarks";
import { isWorkoutFullySkipped, supersetLabels } from "../app/domain/completion";
import { validRepTarget } from "../app/domain/rep-target";
import { coverageForLastDays } from "../app/domain/training-coverage";
import { workoutLiftingVolume } from "../app/domain/training-metrics";
import { defaultState, makeCardio, makeExercise, makeSet, makeWorkout } from "../app/domain/training-types";
import { substituteExercise } from "../app/domain/training-workflow";
import { replanWorkoutDraft, repeatWorkoutDraft, templateWorkoutDraft } from "../app/domain/workout-copy";
import { discardOrRestoreWorkoutState, startWorkoutState } from "../app/domain/workout-transitions";
import { parseFitlog } from "../app/interchange/fitlog";
import { recoverDeleted } from "../app/persistence/backup-tools";
import { mergeTrainingStates } from "../app/persistence/cloud-sync";
import { resolveFieldConflict, writeConflictValue } from "../app/persistence/field-conflicts";
import { validatedState, validateStateEdit } from "../app/persistence/training-validation";

test("v149: APP_RELEASE matches release format", () => {
  assert.match(APP_RELEASE, /^v\d+$/);
});

test("v149 Domain: validRepTarget rejects reversed or equal ranges like 8-8", () => {
  assert.equal(validRepTarget("8-8"), false);
  assert.equal(validRepTarget("8-10"), true);
  assert.equal(validRepTarget("8"), true);
});

test("v149 Domain: substituteExercise blocks self-swap and repeat/replan clear originBlockIds", () => {
  const workout = makeWorkout("lb", 90, "Upper");
  const ex = makeExercise("lb", 90, "Bench Press");
  workout.exercises = [ex];
  workout.blockOrder = [{ type: "exercise", id: ex.id }];
  workout.originBlockIds = [ex.id];

  const selfSwapped = substituteExercise(workout, ex.id, "bench press", "lb");
  assert.equal(selfSwapped.exercises.length, 1);

  const repeated = repeatWorkoutDraft(workout);
  assert.equal(repeated.originBlockIds, undefined);

  const replanned = replanWorkoutDraft(workout);
  assert.equal(replanned.originBlockIds, undefined);
});

test("v149 Domain: templateWorkoutDraft collapses multi-hop swap chains and transfers live supersetId", () => {
  const exA = makeExercise("lb", 90, "Barbell Row");
  exA.sets = [makeSet("lb", { skipped: true })];
  const exB = makeExercise("lb", 90, "Cable Row");
  exB.substitutedFor = "Barbell Row";
  exB.substitutedForId = exA.id;
  exB.substitutionReason = "plan_change";
  exB.sets = [makeSet("lb", { skipped: true })];
  const exC = makeExercise("lb", 90, "Chest-Supported Row");
  exC.substitutedFor = "Barbell Row";
  exC.substitutedForId = exA.id;
  exC.substitutionReason = "plan_change";
  exC.supersetId = "ss-1";
  exC.sets = [makeSet("lb", { completed: true, actualReps: "10", actualWeight: 90 })];

  const src = makeWorkout("lb", 90, "Pull");
  src.status = "completed";
  src.exercises = [exA, exB, exC];
  src.blockOrder = [
    { type: "exercise", id: exA.id },
    { type: "exercise", id: exB.id },
    { type: "exercise", id: exC.id },
  ];
  const tpl = templateWorkoutDraft(src);
  assert.equal(tpl.exercises.length, 1);
  assert.equal(tpl.exercises[0]!.name, "Chest-Supported Row");
  assert.ok(tpl.exercises[0]!.supersetId);
});

test("v149 Domain: startWorkoutState rejects templates; discardOrRestore restores gym_busy supersetId", () => {
  const tpl = makeWorkout("lb", 90, "Template");
  tpl.isTemplate = true;
  assert.throws(() => startWorkoutState(defaultState(), tpl), /Templates cannot be started/);

  const orig = makeExercise("lb", 90, "Squat");
  orig.sets = [makeSet("lb", { skipped: true })];
  const rep = makeExercise("lb", 90, "Leg Press");
  rep.substitutedFor = "Squat";
  rep.substitutedForId = orig.id;
  rep.substitutionReason = "gym_busy";
  rep.supersetId = "ss-live";
  rep.sets = [makeSet("lb", { completed: true, actualReps: "10" })];

  const active = makeWorkout("lb", 90, "Lower");
  active.status = "active";
  active.startedFromPlan = true;
  active.originPlannedDate = "2026-12-01";
  active.originBlockIds = [orig.id];
  active.exercises = [orig, rep];
  active.blockOrder = [{ type: "exercise", id: orig.id }, { type: "exercise", id: rep.id }];

  const state = { ...defaultState(), workouts: [active], activeWorkoutId: active.id };
  const restored = discardOrRestoreWorkoutState(state, active.id).state.workouts[0]!;
  assert.equal(restored.exercises.length, 1);
  assert.equal(restored.exercises[0]!.name, "Squat");
  assert.equal(restored.exercises[0]!.supersetId, "ss-live");
});

test("v149 Domain: isWorkoutFullySkipped, supersetLabels >26, and skipped sets excluded from coverage/volume", () => {
  const partial = makeWorkout("lb", 90, "Partial");
  const ex = makeExercise("lb", 90, "Bench Press");
  ex.sets = [
    makeSet("lb", { skipped: true }),
    makeSet("lb", { completed: false, skipped: false }),
  ];
  partial.exercises = [ex];
  assert.equal(isWorkoutFullySkipped(partial), false);

  const many = makeWorkout("lb", 90, "Many Supersets");
  many.exercises = [];
  many.blockOrder = [];
  for (let i = 0; i < 27; i++) {
    const ss = `ss-${i}`;
    const a = makeExercise("lb", 60, `Ex ${i}A`);
    a.supersetId = ss;
    const b = makeExercise("lb", 60, `Ex ${i}B`);
    b.supersetId = ss;
    many.exercises.push(a, b);
    many.blockOrder.push({ type: "exercise", id: a.id }, { type: "exercise", id: b.id });
  }
  const labels = supersetLabels(many);
  assert.equal(labels.get(many.exercises[52]!.id), "AA1");

  const skippedCompleted = makeWorkout("lb", 90, "Skipped Flagged");
  skippedCompleted.status = "completed";
  const bench = makeExercise("lb", 90, "Bench Press");
  bench.sets = [makeSet("lb", { completed: true, skipped: true, actualReps: "10", actualWeight: 135 })];
  skippedCompleted.exercises = [bench];
  const state = { ...defaultState(), workouts: [skippedCompleted] };
  assert.equal(workoutLiftingVolume(skippedCompleted, "lb").volume, 0);
  const chest = coverageForLastDays(state, 7, skippedCompleted.date).find((c) => c.muscle === "Chest");
  assert.equal(chest?.effectiveSets, 0);
});

test("v149 Interchange: FITLOG v3 supports bw +, line-start tags, TYPE after EFFORT, and rejects rest distance / blank other / v3 force segments", () => {
  const bwPlus = parseFitlog(`[FITLOG:3]
WORKOUT|Pull|2026-12-01
EXERCISE|Pull-ups
REST|90
SET|8|bw + 25 lb|RPE 8
[/FITLOG]`);
  assert.equal(bwPlus.exercises[0]!.sets[0]!.weightMode, "added");
  assert.equal(bwPlus.exercises[0]!.sets[0]!.plannedWeight, 25);

  const prose = parseFitlog(`Here is your workout (note: uses [FITLOG:3] format):
[FITLOG:3]
WORKOUT|Force|2026-12-01
CARDIO|Sled
EFFORT|20 m|90 lb|15 sec
TYPE|force
[/FITLOG]`);
  assert.equal(prose.cardio[0]!.activityType, "force");
  assert.equal(prose.cardio[0]!.loggingStyle, "efforts");

  assert.throws(() => parseFitlog(`[FITLOG:3]
WORKOUT|Bad Rest|2026-12-01
CARDIO|Run
MODE|segments
SEGMENT|rest|60s|200m
[/FITLOG]`), /rest segments cannot have a distance/i);

  assert.throws(() => parseFitlog(`[FITLOG:3]
WORKOUT|Blank Other|2026-12-01
CARDIO|Custom
MODE|segments
SEGMENT|other|||
[/FITLOG]`), /blank SEGMENT\|other/i);

  assert.throws(() => parseFitlog(`[FITLOG:3]
WORKOUT|Force Seg|2026-12-01
CARDIO|Sled
TYPE|force
MODE|segments
SEGMENT|other|30s||Push
[/FITLOG]`), /Force is recorded after the session/i);
});

test("v149 Persistence: field-conflicts deletes undefined, deletedAttemptIds filters benchmarks/cloud-sync, recoverDeleted restores soft-deleted items", () => {
  const base = defaultState();
  const w = makeWorkout("lb", 90, "W");
  w.templateId = "tpl-1";
  const cloned = structuredClone({ ...base, workouts: [w] });
  const wrote = writeConflictValue(cloned, `/workouts/${w.id}/templateId`, undefined);
  assert.equal(wrote, true);
  assert.equal("templateId" in cloned.workouts[0]!, false);

  const withConflict = {
    ...base,
    workouts: [w],
    pendingConflicts: [
      { id: "c1", recordId: w.id, fieldPath: `/workouts/${w.id}/templateId`, base: undefined, remoteValue: undefined, raisingDeviceValue: "tpl-1", raisingDeviceId: "dev-2", createdAt: "2026-12-01T00:00:00Z" },
    ],
  };
  const resolved = resolveFieldConflict(withConflict, "c1", undefined);
  assert.equal("templateId" in resolved.workouts[0]!, false);

  const bm = {
    id: "bm-1",
    name: "5K",
    protocol: "Road",
    result: "",
    testedOn: null,
    retestDays: null,
    updatedAt: "2026-12-02T00:00:00Z",
    attempts: [{ id: "att-1", date: "2026-12-01", result: "20:00", protocol: "Road", updatedAt: "2026-12-01T00:00:00Z" }],
    deletedAttemptIds: ["att-1"],
  };
  assert.equal(benchmarkAttempts(bm).length, 0);
  assert.equal(benchmarkDueDate({ ...bm, testedOn: "not-a-date", retestDays: 30 }), null);

  const synced = mergeTrainingStates(
    { ...base, benchmarks: [{ ...bm, attempts: [] }] },
    { ...base, benchmarks: [{ ...bm, result: "20:00", testedOn: "2026-12-01", deletedAttemptIds: [] }] },
  );
  assert.equal(synced.benchmarks![0]!.attempts?.length, 0);

  const softDeletedCurrent = {
    ...base,
    benchmarks: [{ ...bm, deletedAt: "2026-12-02T00:00:00Z" }],
    waistEntries: [{ id: "w-1", date: "2026-12-01", cm: 82, updatedAt: "2026-12-01T00:00:00Z", deletedAt: "2026-12-02T00:00:00Z" }],
  };
  const liveBackup = {
    ...base,
    benchmarks: [bm],
    waistEntries: [{ id: "w-1", date: "2026-12-01", cm: 82, updatedAt: "2026-12-01T00:00:00Z" }],
  };
  const recovered = recoverDeleted(softDeletedCurrent, liveBackup);
  assert.equal(recovered.benchmarks![0]!.deletedAt, undefined);
  assert.notEqual(recovered.benchmarks![0]!.id, bm.id);
  assert.equal(recovered.waistEntries![0]!.deletedAt, undefined);
  assert.notEqual(recovered.waistEntries![0]!.id, "w-1");

  const admitted = validatedState(base);
  assert.throws(() => validateStateEdit(admitted, { ...base, workouts: Array.from({ length: 5001 }, () => makeWorkout("lb", 60, "W")) }));
  const c = makeCardio("run");
  assert.ok(c.id);
});
