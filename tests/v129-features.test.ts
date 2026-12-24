import test from "node:test";
import assert from "node:assert/strict";
import {
  defaultState,
  makeExercise,
  makeSet,
  makeWorkout,
} from "../app/domain/training-types";
import { shouldAutoStartRestForSet } from "../app/domain/completion";
import {
  activeSplitTemplates,
  advanceSplitRotation,
  nextSplitTemplate,
  removeTemplateFromRotation,
} from "../app/domain/split-rotation";
import {
  backupReminderState,
  isBackupNudgeSnoozed,
  nextBackupSnoozeDate,
} from "../app/domain/backup-reminder";
import {
  computeExerciseImportDiff,
  summarizeWorkoutImportDiff,
} from "../app/domain/import-diff";
import { repeatWorkoutDraft, replanWorkoutDraft, templateWorkoutDraft } from "../app/domain/workout-copy";
import { substituteExercise, suggestedSubstitutions } from "../app/domain/training-workflow";
import {
  extractFitlogBlocks,
  FITLOG_V3_INSTRUCTIONS,
  FITLOG_V3_REMINDER,
  parseFitlog,
  parseFitlogBatch,
} from "../app/interchange/fitlog";
import { workoutToText } from "../app/interchange/coach-export";
import { validatedState } from "../app/persistence/training-validation";
import { mergeTrainingStates } from "../app/persistence/cloud-sync";
import { parseBackupReview, serializeBackup } from "../app/persistence/backup-tools";

test("v129: shouldAutoStartRestForSet suppresses rest on final set, warmup, or zero rest", () => {
  const ex = makeExercise("lb", 120, "Barbell Bench Press");
  const w1 = makeSet("lb", { id: "w1", warmup: true, completed: false });
  const s1 = makeSet("lb", { id: "s1", warmup: false, completed: false });
  const s2 = makeSet("lb", { id: "s2", warmup: false, completed: false });
  ex.sets = [w1, s1, s2];

  assert.equal(shouldAutoStartRestForSet(ex, "w1"), false);
  assert.equal(shouldAutoStartRestForSet(ex, "s1"), true);

  // Completing s2 when s1 is already completed or skipped is the final open set -> no rest auto-start.
  ex.sets[1] = { ...s1, completed: true };
  assert.equal(shouldAutoStartRestForSet(ex, "s2"), false);

  // When s1 is skipped and s2 finishes, no open sets remain -> no rest auto-start.
  ex.sets[1] = { ...s1, completed: false, skipped: true };
  assert.equal(shouldAutoStartRestForSet(ex, "s2"), false);

  // Rest 0 disables auto-start.
  ex.restSec = 0;
  ex.sets[1] = { ...s1, completed: false, skipped: false };
  assert.equal(shouldAutoStartRestForSet(ex, "s1"), false);
});

test("v129: workout-level NOTES import as session coachNotes separate from athlete notes", () => {
  const source = `[FITLOG:3]
WORKOUT|Upper A|2026-11-29
NOTES|Keep bracing crisp and leave 2 reps in reserve.
EXERCISE|Barbell Bench Press
SET|6|185 lb total|RIR 2
NOTES|Tuck elbows slightly.
[/FITLOG]`;

  const parsed = parseFitlog(source, "lb", {});
  assert.equal(parsed.coachNotes, "Keep bracing crisp and leave 2 reps in reserve.");
  assert.equal(parsed.notes, "");
  assert.equal(parsed.exercises[0].coachNotes, "Tuck elbows slightly.");
  assert.equal(parsed.exercises[0].notes, "");
  assert.doesNotMatch(FITLOG_V3_INSTRUCTIONS, /Workout-level NOTES are not supported/);
  assert.doesNotMatch(FITLOG_V3_REMINDER, /no workout-level NOTES/);

  parsed.notes = "Left shoulder felt great.";
  parsed.exercises[0].notes = "Paused on chest";
  const exported = workoutToText({
    ...parsed,
    status: "completed",
    exercises: [{
      ...parsed.exercises[0],
      sets: [{ ...parsed.exercises[0].sets[0], completed: true, completedAsPlanned: true, actualReps: "6", actualWeight: 185 }],
    }],
  });
  assert.match(exported, /Session notes: Left shoulder felt great\./);
  assert.match(exported, /Your notes: Paused on chest/);
  assert.doesNotMatch(exported, /Keep bracing crisp/);
  assert.doesNotMatch(exported, /Tuck elbows slightly/);

  const repeated = repeatWorkoutDraft(parsed);
  assert.equal(repeated.coachNotes, "Keep bracing crisp and leave 2 reps in reserve.");
  assert.equal(repeated.notes, "");

  const replanned = replanWorkoutDraft(parsed);
  assert.equal(replanned.coachNotes, "Keep bracing crisp and leave 2 reps in reserve.");
  assert.equal(replanned.notes, "");

  const templated = templateWorkoutDraft(parsed);
  assert.equal(templated.coachNotes, "Keep bracing crisp and leave 2 reps in reserve.");
  assert.equal(templated.notes, "");
});

test("v129: extractFitlogBlocks and parseFitlogBatch support multi-day imports with per-block fingerprints", () => {
  const batchSource = `Here is your 3-day block:
[FITLOG:3]
WORKOUT|Push|2026-12-01
EXERCISE|Barbell Bench Press
SET|8|185 lb total|RIR 2
[/FITLOG]

[FITLOG:3]
WORKOUT|Pull|2026-12-03
BADLINE|should be skipped
EXERCISE|Barbell Row
SET|8|155 lb total|RIR 2
[/FITLOG]

[FITLOG:3]
WORKOUT|Legs|2026-12-05
EXERCISE|Back Squat
SET|5|225 lb total|RIR 2
[/FITLOG]`;

  const blocks = extractFitlogBlocks(batchSource);
  assert.equal(blocks.length, 3);
  const parsed = parseFitlogBatch(batchSource, "lb", {});
  assert.equal(parsed.length, 3);
  assert.equal(parsed[0].name, "Push");
  assert.equal(parsed[1].name, "Pull");
  assert.equal(parsed[2].name, "Legs");
  assert.notEqual(parsed[0].importFingerprint, parsed[1].importFingerprint);
  assert.equal(parsed[1].importWarnings?.some((w) => w.includes("BADLINE")), true);

  assert.throws(() => extractFitlogBlocks("[FITLOG:3]\nWORKOUT|Cut off|2026-12-01"), /missing closing \[\/FITLOG\]/i);

  const tooMany = Array.from({ length: 15 }, (_, idx) => `[FITLOG:3]\nWORKOUT|Day ${idx + 1}|2026-12-01\nEXERCISE|Squat\nSET|5|135 lb total|RPE 7\n[/FITLOG]`).join("\n");
  assert.throws(() => parseFitlogBatch(tooMany, "lb", {}), /Import up to 14 workouts/);
});

test("v129: split rotation cycles through templates, handles deletion, and survives validation + sync + backup", () => {
  const push = templateWorkoutDraft({ ...makeWorkout("lb", 120, "Push"), id: "w-push" });
  const pull = templateWorkoutDraft({ ...makeWorkout("lb", 120, "Pull"), id: "w-pull" });
  const legs = templateWorkoutDraft({ ...makeWorkout("lb", 120, "Legs"), id: "w-legs" });

  let state = defaultState();
  state.workouts = [push, pull, legs];
  state.settings.splitRotation = {
    templateIds: [push.id, pull.id, legs.id],
    lastCompletedTemplateId: null,
    updatedAt: "2026-11-29T10:00:00.000Z",
  };
  state.settingsUpdatedAt = "2026-11-29T10:00:00.000Z";

  assert.equal(activeSplitTemplates(state).length, 3);
  assert.equal(nextSplitTemplate(state)?.template.id, push.id);
  assert.equal(nextSplitTemplate(state)?.index, 0);

  state = { ...state, settings: advanceSplitRotation(state.settings, push.id, "2026-11-29T11:00:00.000Z") };
  assert.equal(nextSplitTemplate(state)?.template.id, pull.id);
  assert.equal(nextSplitTemplate(state)?.index, 1);

  state = { ...state, settings: advanceSplitRotation(state.settings, legs.id, "2026-11-29T12:00:00.000Z") };
  assert.equal(nextSplitTemplate(state)?.template.id, push.id);
  assert.equal(nextSplitTemplate(state)?.index, 0);

  const valid = validatedState(state);
  const olderRemote = defaultState();
  olderRemote.workouts = [push, pull, legs];
  olderRemote.settingsUpdatedAt = "2026-11-29T09:00:00.000Z";
  const merged = mergeTrainingStates(valid, olderRemote);
  assert.deepEqual(merged.settings.splitRotation?.templateIds, [push.id, pull.id, legs.id]);
  assert.equal(merged.settings.splitRotation?.lastCompletedTemplateId, legs.id);

  const backupJson = serializeBackup(valid);
  const reviewed = parseBackupReview(backupJson);
  assert.deepEqual(reviewed.state.settings.splitRotation?.templateIds, [push.id, pull.id, legs.id]);

  const cleaned = removeTemplateFromRotation(state.settings, legs.id, "2026-11-29T13:00:00.000Z");
  assert.deepEqual(cleaned.splitRotation?.templateIds, [push.id, pull.id]);
  assert.equal(cleaned.splitRotation?.lastCompletedTemplateId, pull.id, "the split carries on instead of restarting");
});

test("v129: quiet 14-day backup reminder respects threshold, new sessions, and 7-day snooze", () => {
  const base = defaultState();
  assert.equal(backupReminderState(base, "2026-11-29"), null);

  const completedOld = makeWorkout("lb", 90, "Old session");
  completedOld.status = "completed";
  completedOld.date = "2026-11-10";
  completedOld.createdAt = "2026-11-10T11:00:00.000Z";
  completedOld.completedAt = "2026-11-10T12:00:00.000Z";
  completedOld.updatedAt = "2026-11-10T12:00:00.000Z";
  base.workouts = [completedOld];

  // 13 days -> null, 19 days -> due
  assert.equal(backupReminderState(base, "2026-11-23"), null);
  const dueNoBackup = backupReminderState(base, "2026-11-29");
  assert.ok(dueNoBackup);
  assert.equal(dueNoBackup.daysSinceBackup, null);
  assert.equal(dueNoBackup.sessionsSinceBackup, 1);

  // Backed up yesterday, even if old date -> 0 new sessions -> null
  base.settings.lastBackupAt = "2026-11-28T12:00:00.000Z";
  assert.equal(backupReminderState(base, "2026-11-29"), null);

  // Backed up 15 days ago and new session logged since -> due
  base.settings.lastBackupAt = "2026-11-14T12:00:00.000Z";
  const newerCompleted = makeWorkout("lb", 90, "Newer session");
  newerCompleted.id = "w-new";
  newerCompleted.status = "completed";
  newerCompleted.date = "2026-11-20";
  newerCompleted.completedAt = "2026-11-20T12:00:00.000Z";
  newerCompleted.updatedAt = "2026-11-20T12:00:00.000Z";
  base.workouts = [completedOld, newerCompleted];
  const dueStale = backupReminderState(base, "2026-11-29");
  assert.ok(dueStale);
  assert.equal(dueStale.daysSinceBackup, 15);
  assert.equal(dueStale.sessionsSinceBackup, 1);

  const snoozeUntil = nextBackupSnoozeDate("2026-11-29");
  assert.equal(snoozeUntil, "2026-12-06");
  assert.equal(isBackupNudgeSnoozed(snoozeUntil, "2026-11-29"), true);
  assert.equal(isBackupNudgeSnoozed(snoozeUntil, "2026-12-06"), false);
});

test("v129: gym_busy exercise swap preserves set structure and flags Coach brief", () => {
  const workout = makeWorkout("lb", 120, "Push Day");
  const bench = makeExercise("lb", 150, "Barbell Bench Press");
  bench.sets = [
    makeSet("lb", { id: "b1", plannedReps: "8", plannedWeight: 185, plannedRir: "2" }),
    makeSet("lb", { id: "b2", plannedReps: "8", plannedWeight: 185, plannedRir: "2" }),
  ];
  workout.exercises = [bench];
  workout.blockOrder = [{ type: "exercise", id: bench.id }];

  const swapped = substituteExercise(workout, bench.id, "Dumbbell Bench Press", "lb", { reason: "gym_busy" });
  assert.equal(swapped.exercises.length, 2);
  assert.equal(swapped.exercises[1].name, "Dumbbell Bench Press");
  assert.equal(swapped.exercises[1].substitutedFor, "Barbell Bench Press");
  assert.equal(swapped.exercises[1].substitutionReason, "gym_busy");
  assert.equal(swapped.exercises[1].sets.length, 2);
  assert.equal(swapped.exercises[1].sets[0].plannedReps, "8");
  assert.equal(swapped.exercises[1].sets[0].plannedRir, "2");

  const briefText = workoutToText({ ...swapped, status: "completed" });
  assert.match(briefText, /substituted for Barbell Bench Press — temporary gym swap, keep original in plan/);

  const state = defaultState();
  const suggestions = suggestedSubstitutions(state, "Barbell Bench Press");
  assert.equal(suggestions.includes("Dumbbell bench press"), true);
});

test("v129: computeExerciseImportDiff highlights weight/rep progression, new exercises, and hallucination jumps", () => {
  const state = defaultState();
  const prev = makeWorkout("lb", 120, "Last Push");
  prev.status = "completed";
  prev.date = "2026-11-25";
  const prevBench = makeExercise("lb", 120, "Barbell Bench Press");
  prevBench.sets = [
    makeSet("lb", { loadType: "weighted", completed: true, actualReps: "8", actualWeight: 100 }),
    makeSet("lb", { loadType: "weighted", completed: true, actualReps: "8", actualWeight: 100 }),
    makeSet("lb", { loadType: "weighted", completed: true, actualReps: "8", actualWeight: 100 }),
  ];
  prev.exercises = [prevBench];
  state.workouts = [prev];

  const imported = parseFitlog(`[FITLOG:3]
WORKOUT|Next Push|2026-12-01
EXERCISE|Barbell Bench Press
SET|10|105 lb total|RIR 2
SET|10|105 lb total|RIR 2
SET|10|105 lb total|RIR 2
EXERCISE|Overhead Press
SET|8|95 lb total|RIR 2
[/FITLOG]`, "lb", {});

  const benchDiff = computeExerciseImportDiff(state, imported.exercises[0]);
  assert.equal(benchDiff.status, "changed");
  assert.equal(benchDiff.badges.some((b) => b.label === "+5 lb" && b.tone === "up"), true);
  assert.equal(benchDiff.badges.some((b) => b.label === "+2 reps" && b.tone === "up"), true);

  const ohpDiff = computeExerciseImportDiff(state, imported.exercises[1]);
  assert.equal(ohpDiff.status, "new");
  assert.equal(ohpDiff.badges[0].label, "New exercise");

  const crazyJump = makeExercise("lb", 120, "Barbell Bench Press");
  crazyJump.sets = [makeSet("lb", { loadType: "weighted", plannedReps: "8", plannedWeight: 200 })];
  const jumpDiff = computeExerciseImportDiff(state, crazyJump);
  assert.equal(jumpDiff.status, "warning");
  assert.match(jumpDiff.hallucinationWarning ?? "", /Large load jump/);

  const summary = summarizeWorkoutImportDiff(state, {
    ...imported,
    exercises: [crazyJump, imported.exercises[1]],
  });
  assert.equal(summary.warningCount, 1);
  assert.equal(summary.newCount, 1);
});
