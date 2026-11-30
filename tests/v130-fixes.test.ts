import test from "node:test";
import assert from "node:assert/strict";
import {
  defaultState,
  makeExercise,
  makeSet,
  makeWorkout,
} from "../app/domain/training-types";
import { substituteExercise, suggestedSubstitutions, swapPreservesLoad } from "../app/domain/training-workflow";
import { repeatWorkoutDraft, replanWorkoutDraft, templateWorkoutDraft } from "../app/domain/workout-copy";
import { computeExerciseImportDiff } from "../app/domain/import-diff";
import { parseFitlog, parseFitlogBatchWithRecovery } from "../app/interchange/fitlog";
import { coverageTarget, unmappedExerciseNamesLastDays } from "../app/domain/training-coverage";
import { buildCoachPrompt } from "../app/interchange/coach-export";
import { validatedState } from "../app/persistence/training-validation";
import { parseBackupReview, serializeBackup } from "../app/persistence/backup-tools";

test("v130 B1/B2/M6/M7: substituteExercise handles load carryover, weightMode, supersets, actuals, and double swaps", () => {
  const workout = makeWorkout("lb", 120, "Upper A");
  const bench = {
    ...makeExercise("lb", 120, "Barbell Bench Press"),
    supersetId: "ss-1",
    sets: [
      makeSet("lb", { id: "s1", plannedReps: "8", plannedWeight: 185, loadType: "weighted", weightMode: "total", actualReps: "8", actualWeight: 185 }),
      makeSet("lb", { id: "s2", plannedReps: "8", plannedWeight: 185, loadType: "weighted", weightMode: "total" }),
    ],
  };
  const row = {
    ...makeExercise("lb", 120, "Barbell Row"),
    supersetId: "ss-1",
    sets: [makeSet("lb", { id: "r1", plannedReps: "8", plannedWeight: 155, loadType: "weighted" })],
  };
  workout.exercises = [bench, row];
  workout.blockOrder = [{ type: "exercise", id: bench.id }, { type: "exercise", id: row.id }];

  // Same-equipment swap carries planned load, weightMode, typed actuals, and supersetId (and clears superset from 0-completed original).
  assert.equal(swapPreservesLoad("Barbell Bench Press", "Incline Barbell Bench Press"), true);
  const sameEquip = substituteExercise(workout, bench.id, "Incline Barbell Bench Press", "lb", { reason: "gym_busy" });
  const sameReplacement = sameEquip.exercises[2]!;
  assert.equal(sameEquip.exercises[0]!.supersetId, undefined);
  assert.equal(sameReplacement.supersetId, "ss-1");
  assert.equal(sameReplacement.sets[0]!.plannedWeight, 185);
  assert.equal(sameReplacement.sets[0]!.loadType, "weighted");
  assert.equal(sameReplacement.sets[0]!.actualReps, "8");
  assert.equal(sameReplacement.sets[0]!.actualWeight, 185);

  // Different-equipment swap (Barbell -> Dumbbell) clears load, uses per_hand weighted mode, keeps actualReps, keeps supersetId.
  const diffEquip = substituteExercise(workout, bench.id, "Dumbbell Bench Press", "lb", { reason: "gym_busy" });
  const dbReplacement = diffEquip.exercises[2]!;
  assert.equal(dbReplacement.supersetId, "ss-1");
  assert.equal(dbReplacement.sets[0]!.plannedWeight, null);
  assert.equal(dbReplacement.sets[0]!.loadType, "weighted");
  assert.equal(dbReplacement.sets[0]!.weightMode, "per_hand");
  assert.equal(dbReplacement.sets[0]!.actualReps, "8");

  // Swapping twice preserves original exercise name (M6).
  const doubleSwap = substituteExercise(diffEquip, dbReplacement.id, "Machine Chest Press", "lb", { reason: "gym_busy" });
  assert.equal(doubleSwap.exercises[3]!.substitutedFor, "Barbell Bench Press");

  // Unmatched exercise still returns empty or muscle-matched array safely without crashing.
  assert.deepEqual(suggestedSubstitutions(defaultState(), "Obscure Unmapped Drill"), []);
});

test("v130 P1/M9: repeatWorkoutDraft collapses temporary gym_busy swaps cleanly and preserves templateId", () => {
  const template = templateWorkoutDraft({ ...makeWorkout("lb", 120, "Push Template"), id: "tpl-orig" });
  const started = repeatWorkoutDraft(template);
  assert.equal(started.templateId, template.id);

  const bench = {
    ...makeExercise("lb", 120, "Barbell Bench Press"),
    supersetId: "ss-1",
    sets: [makeSet("lb", { id: "b1", plannedReps: "8", plannedWeight: 185, loadType: "weighted" })],
  };
  const row = {
    ...makeExercise("lb", 120, "Barbell Row"),
    supersetId: "ss-1",
    sets: [makeSet("lb", { id: "r1", plannedReps: "8", plannedWeight: 155, loadType: "weighted" })],
  };
  started.exercises = [bench, row];
  started.blockOrder = [{ type: "exercise", id: bench.id }, { type: "exercise", id: row.id }];

  const swapped = substituteExercise(started, bench.id, "Dumbbell Bench Press", "lb", { reason: "gym_busy" });
  swapped.exercises[2]!.sets[0] = { ...swapped.exercises[2]!.sets[0]!, completed: true, actualReps: "8", actualWeight: 65 };
  swapped.status = "completed";

  const repeated = repeatWorkoutDraft(swapped);
  assert.equal(repeated.templateId, template.id);
  assert.equal(repeated.exercises.length, 2);
  assert.equal(repeated.exercises[0]!.name, "Barbell Bench Press");
  assert.ok(repeated.exercises[0]!.supersetId);
  assert.equal(repeated.exercises[0]!.supersetId, repeated.exercises[1]!.supersetId);
  assert.equal(repeated.exercises[0]!.sets[0]!.skipped, false);
  assert.equal(repeated.exercises.some((ex) => ex.name === "Dumbbell Bench Press"), false);

  const replanned = replanWorkoutDraft(swapped);
  assert.equal(replanned.exercises.length, 2);
  assert.equal(replanned.exercises[0]!.name, "Barbell Bench Press");
});

test("v130 M2/M3/M4/M5/M18/M20 & dual warnings: computeExerciseImportDiff handles edge cases cleanly", () => {
  const state = defaultState();

  const olderWorking = makeWorkout("lb", 120, "Working Push");
  olderWorking.id = "w-old";
  olderWorking.status = "completed";
  olderWorking.date = "2026-11-20";
  const oldEx = makeExercise("lb", 120, "Barbell Bench Press");
  oldEx.sets = [
    makeSet("lb", { loadType: "weighted", completed: true, actualReps: "8", actualWeight: 100 }),
    makeSet("lb", { loadType: "weighted", completed: true, actualReps: "8", actualWeight: 100 }),
  ];
  olderWorking.exercises = [oldEx];

  // M18: newer warmup-only session must not shadow older working session.
  const newerWarmupOnly = makeWorkout("lb", 120, "Warmup Only Day");
  newerWarmupOnly.id = "w-warm";
  newerWarmupOnly.status = "completed";
  newerWarmupOnly.date = "2026-11-26";
  const warmEx = makeExercise("lb", 120, "Barbell Bench Press");
  warmEx.sets = [makeSet("lb", { warmup: true, loadType: "weighted", completed: true, actualReps: "10", actualWeight: 45 })];
  newerWarmupOnly.exercises = [warmEx];

  state.workouts = [olderWorking, newerWarmupOnly];

  // Dual warning: +35% load AND +7 reps must report BOTH warnings.
  const dualJump = makeExercise("lb", 120, "Barbell Bench Press");
  dualJump.sets = [
    makeSet("lb", { loadType: "weighted", plannedReps: "15", plannedWeight: 135 }),
    makeSet("lb", { loadType: "weighted", plannedReps: "15", plannedWeight: 135 }),
  ];
  const dualDiff = computeExerciseImportDiff(state, dualJump);
  assert.equal(dualDiff.hallucinationWarnings.length, 2);
  assert.match(dualDiff.hallucinationWarning ?? "", /Large load jump/);
  assert.match(dualDiff.hallucinationWarning ?? "", /Large rep jump/);

  // M4: -25% load drop triggers symmetric warning.
  const drop25 = makeExercise("lb", 120, "Barbell Bench Press");
  drop25.sets = [makeSet("lb", { loadType: "weighted", plannedReps: "8", plannedWeight: 75 })];
  const dropDiff = computeExerciseImportDiff(state, drop25);
  assert.equal(dropDiff.status, "warning");
  assert.match(dropDiff.hallucinationWarning ?? "", /Large load drop/);

  // M2: +3 sets uses "up" tone, NOT "warn".
  const fiveSets = makeExercise("lb", 120, "Barbell Bench Press");
  fiveSets.sets = Array.from({ length: 5 }, () => makeSet("lb", { loadType: "weighted", plannedReps: "8", plannedWeight: 100 }));
  const setsDiff = computeExerciseImportDiff(state, fiveSets);
  assert.equal(setsDiff.status, "changed");
  assert.equal(setsDiff.badges.some((b) => b.label === "+3 sets" && b.tone === "up"), true);

  // M3: warmup-only import never triggers a false load-drop warning.
  const warmupImport = makeExercise("lb", 120, "Barbell Bench Press");
  warmupImport.sets = [makeSet("lb", { warmup: true, loadType: "weighted", plannedReps: "10", plannedWeight: 45 })];
  const warmDiff = computeExerciseImportDiff(state, warmupImport);
  assert.equal(warmDiff.status, "same");
  assert.equal(warmDiff.hallucinationWarnings.length, 0);

  // M5: weightMode mismatch shows neutral badge instead of hiding comparison silently.
  const perHandImport = makeExercise("lb", 120, "Barbell Bench Press");
  perHandImport.sets = [makeSet("lb", { loadType: "weighted", weightMode: "per_hand", plannedReps: "8", plannedWeight: 50 })];
  const modeDiff = computeExerciseImportDiff(state, perHandImport);
  assert.equal(modeDiff.badges.some((b) => b.label === "Load mode changed"), true);

  // M20: mixed kg import shows baseline converted to kg alongside lb baseline.
  const kgImport = parseFitlog(`[FITLOG:3]\nWORKOUT|Metric Push|2026-12-01\nEXERCISE|Barbell Bench Press\nSET|8|50 kg total|RIR 2\nSET|8|50 kg total|RIR 2\n[/FITLOG]`, "kg", {});
  const kgDiff = computeExerciseImportDiff(state, kgImport.exercises[0]!);
  assert.match(kgDiff.lastSummary ?? "", /kg \(100 lb\)/);
});

test("v130 M1: parseFitlogBatchWithRecovery skips one malformed block and preserves valid workouts", () => {
  const source = `[FITLOG:3]
WORKOUT|Valid Day 1|2026-12-01
EXERCISE|Back Squat
SET|5|185 lb total|RIR 2
[/FITLOG]

[FITLOG:3]
EXERCISE|Missing Workout Line
SET|8|135 lb total|RIR 2
[/FITLOG]

[FITLOG:3]
WORKOUT|Valid Day 2|2026-12-03
EXERCISE|Barbell Row
SET|8|155 lb total|RIR 2
[/FITLOG]`;

  const result = parseFitlogBatchWithRecovery(source, "lb", {});
  assert.equal(result.workouts.length, 2);
  assert.equal(result.workouts[0]!.name, "Valid Day 1");
  assert.equal(result.workouts[1]!.name, "Valid Day 2");
  assert.equal(result.skippedBlocks.length, 1);
  assert.equal(result.skippedBlocks[0]!.index, 2);
});

test("v130 M11/M15: custom muscle override wins over alias regex and unmapped chips dedupe by key", () => {
  const state = defaultState();
  state.exerciseAliases = { "cable fly": "Chest Fly" };
  state.exerciseMuscleOverrides = {
    "cable fly": { primary: ["Rear delts"], secondary: [], updatedAt: "2026-11-29T12:00:00.000Z" },
  };
  const resolved = coverageTarget(state, "Cable Fly");
  assert.deepEqual(resolved?.primary, ["Rear delts"]);

  const w = makeWorkout("lb", 90, "Custom Moves");
  w.status = "completed";
  w.date = "2026-11-29";
  w.exercises = [
    { ...makeExercise("lb", 90, "  Zercher Carries "), sets: [makeSet("lb", { completed: true, actualReps: "10" })] },
    { ...makeExercise("lb", 90, "zercher carries"), sets: [makeSet("lb", { completed: true, actualReps: "10" })] },
    { ...makeExercise("lb", 90, "   "), sets: [makeSet("lb", { completed: true, actualReps: "10" })] },
  ];
  state.workouts = [w];
  const unmapped = unmappedExerciseNamesLastDays(state, 7, "2026-11-29");
  assert.deepEqual(unmapped, ["Zercher Carries"]);
});

test("v130 Coach Brief & backupReminderSnoozedUntil: multi-day & templates prompts plus durable snooze", () => {
  const state = defaultState();
  state.settings.backupReminderSnoozedUntil = "2026-12-06";
  const valid = validatedState(state);
  const reviewed = parseBackupReview(serializeBackup(valid));
  assert.equal(reviewed.state.settings.backupReminderSnoozedUntil, "2026-12-06");

  const multi = buildCoachPrompt(valid, {
    mode: "continue",
    days: 7,
    energy: "8",
    sleep: "8h",
    soreness: "low",
    timeAvailable: "60",
    equipment: "Full gym",
    restrictions: "",
    schedule: "",
    request: "",
    planKind: "multi_day",
    planCount: 3,
    planSchedule: "Mon / Wed / Fri",
  }, "2026-11-29");
  assert.match(multi, /provide exactly 3 separate importable workouts/);
  assert.match(multi, /Target schedule \/ days: Mon \/ Wed \/ Fri/);

  const templates = buildCoachPrompt(valid, {
    mode: "new",
    days: 14,
    energy: "",
    sleep: "",
    soreness: "",
    timeAvailable: "",
    equipment: "",
    restrictions: "",
    schedule: "",
    request: "",
    planKind: "templates",
    planCount: 4,
    templateStyle: "Upper / Lower",
    templateDuration: "50 min",
  }, "2026-11-29");
  assert.match(templates, /provide exactly 4 reusable workout templates/);
  assert.match(templates, /Template split \/ style: Upper \/ Lower/);
  assert.match(templates, /Target length per template: 50 min/);
});
