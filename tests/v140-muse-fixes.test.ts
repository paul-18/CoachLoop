import test from "node:test";
import assert from "node:assert/strict";

import { localScopeSuffix } from "../app/persistence/local-scope";
import { prepareLoadedState } from "../app/persistence/migrations";
import { storedStateBoundary } from "../app/persistence/training-validation";
import { defaultState, makeCardio, makeExercise, makeSet, makeWorkout } from "../app/domain/training-types";
import { makeHyroxWorkout } from "../app/domain/hyrox";
import { substituteExercise, validMeasurementDate } from "../app/domain/training-workflow";
import { repeatWorkoutDraft } from "../app/domain/workout-copy";
import { activityStillOpen, hasSessionWork, swappedOriginalExerciseMap } from "../app/domain/completion";
import { discardOrRestoreWorkoutState, finishSkippedWorkoutState } from "../app/domain/workout-transitions";
import { weeklyCards } from "../app/domain/weekly-cards";
import { sanitizeActivityForTypeChange } from "../app/domain/activity-logging";
import { moveSegmentBlock, parsePlanTextToSegments } from "../app/domain/activity-segments";
import { parseFitlogWithRecovery } from "../app/interchange/fitlog";
import { buildCoachPrompt } from "../app/interchange/coach-export";
import { goalsAreStarter } from "../app/views/goal-examples";

test("v140 G-BUG-01: subpath /CoachLoop/history maps to root scope", () => {
  const prevWindow = (globalThis as { window?: unknown }).window;
  try {
    (globalThis as { window?: unknown }).window = { location: { pathname: "/CoachLoop/history" } };
    assert.equal(localScopeSuffix(), "");
    (globalThis as { window?: unknown }).window = { location: { pathname: "/CoachLoop/" } };
    assert.equal(localScopeSuffix(), "");
    (globalThis as { window?: unknown }).window = { location: { pathname: "/custom-scope/" } };
    assert.equal(localScopeSuffix(), ":/custom-scope");
  } finally {
    (globalThis as { window?: unknown }).window = prevWindow;
  }
});

test("v140 BUG-03: parsePlanTextToSegments rejects AMRAP/EMOM/for time unconditionally", () => {
  assert.equal(parsePlanTextToSegments("12 min AMRAP: 3 x (10 burpees / 200 m run)"), null);
  assert.equal(parsePlanTextToSegments("20 min EMOM: 5 x (1 min run / 1 min rest)"), null);
  assert.equal(parsePlanTextToSegments("For time: 4 x (400 m run / 1 min rest)"), null);
  assert.ok(parsePlanTextToSegments("4 x (400 m run / 1 min rest)") !== null);
});

test("v140 BUG-02 & H-M-1: coach export gates run/walk labels on recorded evidence and efforts on activityStillOpen", () => {
  const state = defaultState();
  const workout = makeWorkout("lb", 45, "Mixed");
  workout.completedAt = "2026-12-01T12:00:00.000Z";
  workout.exercises = [];
  const run = makeCardio("run");
  run.name = "Walk-Run";
  run.completed = true;
  run.segments = [
    { id: "s1", kind: "run", plannedDurationSec: 180, actualDurationSec: 180, plannedDistanceM: null, actualDistanceM: null, status: "skipped" },
    { id: "s2", kind: "walk", plannedDurationSec: 60, actualDurationSec: 60, plannedDistanceM: null, actualDistanceM: null, status: "completed" },
  ];
  const openEffortActivity = makeCardio("force");
  openEffortActivity.name = "Force Sled";
  openEffortActivity.completed = true;
  openEffortActivity.efforts = [
    { id: "e1", plannedDistanceM: 20, plannedLoad: 100, plannedDurationSec: null, actualDistanceM: null, actualLoad: null, actualDurationSec: null, completed: false },
  ];
  workout.cardio = [run, openEffortActivity];
  state.workouts = [workout];

  assert.equal(activityStillOpen(openEffortActivity), true);
  const prompt = buildCoachPrompt(state, {
    mode: "new",
    days: 7,
    energy: "",
    sleep: "",
    soreness: "",
    timeAvailable: "",
    equipment: "",
    restrictions: "",
    schedule: "",
    request: "",
  });
  assert.match(prompt, /Walking only/);
  assert.doesNotMatch(prompt, /Efforts:/);
});

test("v140 H-M-4 & S-3/S-4 & A-S-2: prepareLoadedState dedupes, repairs flags, and strips dead settings", () => {
  const base = defaultState();
  const w1 = makeWorkout("lb", 45, "Day A");
  w1.completedAt = "2026-12-01T10:00:00.000Z";
  w1.skippedAt = "2026-12-01T09:00:00.000Z";
  const raw = {
    ...base,
    workouts: [w1, { ...w1, name: "Day A Dup" }],
    bodyweightEntries: [
      { id: "bw1", date: "2026-12-01", weight: 180, unit: "lb", updatedAt: "2026-12-01T08:00:00.000Z" },
      { id: "bw2", date: "2026-12-01", weight: 181, unit: "lb", updatedAt: "2026-12-01T09:00:00.000Z" },
    ],
    settings: {
      ...base.settings,
      portraitLock: true,
      installedHintDismissed: false,
      progressSections: ["weekly", "records", "trends"],
    },
  };
  const cleaned = prepareLoadedState(raw as never);
  assert.equal(cleaned.workouts.length, 1);
  assert.equal(cleaned.workouts[0]!.skippedAt, null);
  assert.equal(cleaned.bodyweightEntries.length, 1);
  assert.equal(cleaned.bodyweightEntries[0]!.weight, 181);
  assert.equal("portraitLock" in (cleaned.settings as unknown as Record<string, unknown>), false);
  assert.equal("installedHintDismissed" in (cleaned.settings as unknown as Record<string, unknown>), false);
  assert.equal(cleaned.settings.progressSections?.includes("records" as never), false);
  assert.ok(storedStateBoundary.safeParse(cleaned).success);
});

test("v140 B-F-1 & F-2: substituteExercise sets substitutedForId, repeatWorkoutDraft collapses gym swaps by id, and A->B->C resolves", () => {
  const workout = makeWorkout("lb", 45, "Swap Test");
  const bench = makeExercise("lb", 120, "Barbell Bench Press");
  bench.sets = [makeSet("lb", { plannedWeight: 185, plannedReps: "8" })];
  workout.exercises = [bench];
  workout.blockOrder = [{ type: "exercise", id: bench.id }];

  const swapped1 = substituteExercise(workout, bench.id, "Dumbbell Bench Press", "lb", { reason: "gym_busy" });
  const db = swapped1.exercises[1]!;
  assert.equal(db.substitutedForId, bench.id);

  const swapped2 = substituteExercise(swapped1, db.id, "Incline Press", "lb", { reason: "gym_busy" });
  const map = swappedOriginalExerciseMap(swapped2);
  assert.equal(map.get(bench.id), "Incline Press");
  assert.equal(map.get(db.id), "Incline Press");
  assert.equal(map.has(swapped2.exercises[2]!.id), false);

  const collapsed = repeatWorkoutDraft(swapped1);
  assert.equal(collapsed.exercises.length, 1);
  assert.equal(collapsed.exercises[0]!.name, "Barbell Bench Press");
  assert.equal(collapsed.exercises[0]!.substitutedForId, undefined);
});

test("v140 F-F-1, F-F-2, F-3, F-7: discard preserves plan_change swaps, prunes ad-hoc, resets hyrox.modified, and finishSkippedWorkoutState works", () => {
  const state = defaultState();
  const plan = makeWorkout("lb", 45, "Planned");
  plan.startedFromPlan = true;
  plan.completedAt = null;
  const ex1 = makeExercise("lb", 120, "Squat");
  ex1.sets = [makeSet("lb", { plannedWeight: 225, plannedReps: "5" })];
  plan.exercises = [ex1];
  plan.blockOrder = [{ type: "exercise", id: ex1.id }];
  plan.originBlockIds = [ex1.id];
  plan.hyrox = { ...makeHyroxWorkout("men_open").hyrox!, modified: true };

  const active = substituteExercise(plan, ex1.id, "Goblet Squat", "lb", { reason: "plan_change" });
  const adhoc = makeExercise("lb", 90, "Curls");
  adhoc.sets = [makeSet("lb", { plannedReps: "12" })];
  active.exercises.push(adhoc);
  active.blockOrder.push({ type: "exercise", id: adhoc.id });

  state.workouts = [active];
  state.activeWorkoutId = active.id;

  const discarded = discardOrRestoreWorkoutState(state, active.id).state;
  const restored = discarded.workouts.find((w) => w.id === active.id)!;
  assert.equal(restored.exercises.some((e) => e.name === "Goblet Squat"), true);
  assert.equal(restored.exercises.some((e) => e.name === "Curls"), false);
  assert.equal(restored.hyrox?.modified, false);

  const allSkipped = makeWorkout("lb", 30, "Skipped Day");
  const skippedEx = makeExercise("lb", 120, "Deadlift");
  skippedEx.sets = [makeSet("lb", { skipped: true })];
  allSkipped.exercises = [skippedEx];
  assert.equal(hasSessionWork(allSkipped, { allowFullySkipped: true }), true);
  const state2 = { ...defaultState(), workouts: [allSkipped], activeWorkoutId: allSkipped.id };
  const finished = finishSkippedWorkoutState(state2, allSkipped);
  assert.ok(finished.workouts[0]!.skippedAt);
  assert.equal(finished.activeWorkoutId, null);
});

test("v140 A-S-1, F-10, C-m-4, N-5, S-9: weeklyCards, date bounds, activity logging style, moveSegmentBlock, goalsAreStarter", () => {
  const s = defaultState();
  s.settings.weeklyCards = [];
  assert.equal(weeklyCards(s).length, 0);

  assert.equal(validMeasurementDate("1999-12-31"), false);
  assert.equal(validMeasurementDate("2026-12-02"), true);
  assert.equal(validMeasurementDate("2101-01-01"), false);

  const swim = makeCardio("swim");
  swim.loggingStyle = "efforts";
  const custom = sanitizeActivityForTypeChange(swim, "other");
  assert.equal(custom.loggingStyle, "single");

  const segs = [
    { id: "a1", kind: "run" as const, plannedDurationSec: 60, actualDurationSec: null, plannedDistanceM: null, actualDistanceM: null, status: "unknown" as const, groupId: "g1", iteration: 1 },
    { id: "b1", kind: "walk" as const, plannedDurationSec: 30, actualDurationSec: null, plannedDistanceM: null, actualDistanceM: null, status: "unknown" as const, groupId: "g2", iteration: 1 },
  ];
  const moved = moveSegmentBlock(segs, "g1", 1);
  assert.equal(moved[0]!.groupId, "g2");
  assert.equal(moved[1]!.groupId, "g1");

  assert.equal(goalsAreStarter(["Bench press 225 lb", "Run a 5k under 30 minutes"], "lb"), true);
  assert.equal(goalsAreStarter(["Bench press 100 kg", "Run a 5k under 30 minutes"], "kg"), true);
});

test("v140 D m-2/3/5/7: FITLOG control char strip, whitespace version tag, MOVE clear & warning", () => {
  // Since v241 a space in the tag is read as the tag it clearly is; an unknown version is still refused.
  assert.equal(parseFitlogWithRecovery("[FITLOG: 3]\nWORKOUT|Test|2026-12-02\nEXERCISE|Row\nSET|5|95 lb total\n[/FITLOG]", "lb").exercises.length, 1);
  assert.throws(() => parseFitlogWithRecovery("[FITLOG: 4]\nWORKOUT|Test\n[/FITLOG]", "lb"), /FITLOG version/);
  const block = `[FITLOG:3]\nWORKOUT|Clean\u0007|2026-12-02\nCARDIO|Mobility\nTYPE|mobility\nMODE|summary\nDURATION|15\nINTERVALS|2 x (30s stretch / 15s rest)\nMOVE|Hip Flexor|2x30s\n[/FITLOG]`;
  const parsed = parseFitlogWithRecovery(block, "lb");
  assert.equal(parsed.name, "Clean");
  assert.equal(parsed.cardio[0]!.mobilityMoves.length, 1);
  assert.equal(parsed.cardio[0]!.mobilityMoves[0]!.name, "Hip Flexor");
});
