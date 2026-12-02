import test from "node:test";
import assert from "node:assert/strict";

import { APP_RELEASE } from "../app/app-release";
import { makeActivityEffort, sanitizeActivityForTypeChange } from "../app/domain/activity-logging";
import { addGroupIteration, parsePlanTextToSegments, preserveUneditedDualMetric } from "../app/domain/activity-segments";
import { markTypedActivitiesComplete, supersetLabels } from "../app/domain/completion";
import { buildDemoState } from "../app/domain/demo-session";
import { PROGRESS_SECTION_OPTIONS } from "../app/domain/display-preferences";
import { makeHyroxWorkout, updateHyrox } from "../app/domain/hyrox";
import { defaultState, makeCardio, makeExercise, makeSet, makeWorkout } from "../app/domain/training-types";
import { substituteExercise } from "../app/domain/training-workflow";
import { repeatWorkoutDraft } from "../app/domain/workout-copy";
import { discardOrRestoreWorkoutState, startWorkoutState } from "../app/domain/workout-transitions";
import { buildCoachPrompt } from "../app/interchange/coach-export";
import { parseFitlogWithRecovery } from "../app/interchange/fitlog";
import { exportCompletedHistory } from "../app/interchange/history-export";

test("v140: APP_RELEASE is v140", () => {
  assert.equal(APP_RELEASE, "v140");
});

test("v138 High #3 & Med #17: unplanned HYROX/FITLOG Discard removes workout, while planned Discard restores clean plan", () => {
  const state = defaultState();
  const unplannedHyrox = makeHyroxWorkout("men_open");
  unplannedHyrox.status = "active";
  const startedUnplanned = startWorkoutState(state, unplannedHyrox);
  const created = startedUnplanned.workouts.find((w) => w.id === unplannedHyrox.id)!;
  assert.equal(Boolean(created.startedFromPlan), false);
  const discardedUnplanned = discardOrRestoreWorkoutState(startedUnplanned, unplannedHyrox.id);
  assert.equal(discardedUnplanned.restoredPlan, false);
  assert.equal(discardedUnplanned.state.workouts.some((w) => w.id === unplannedHyrox.id), false);

  const planned = makeWorkout("lb", 90, "Planned Push");
  planned.status = "planned";
  const plannedEx = makeExercise("lb", 90, "Barbell Bench Press");
  plannedEx.sets = [makeSet("lb", { plannedReps: "8", plannedWeight: 185 })];
  const plannedAct = makeCardio("run", "Cooldown Jog");
  planned.exercises = [plannedEx];
  planned.cardio = [plannedAct];
  planned.blockOrder = [
    { type: "exercise", id: plannedEx.id },
    { type: "activity", id: plannedAct.id },
  ];

  const withPlan = { ...defaultState(), workouts: [planned] };
  const startedPlan = startWorkoutState(withPlan, planned);
  const live = startedPlan.workouts.find((w) => w.id === planned.id)!;
  assert.equal(live.startedFromPlan, true);
  live.notes = "Felt heavy";
  live.sessionRpe = "9";
  live.exercises[0]!.notes = "Shoulder tight";
  live.exercises[0]!.sets[0]!.notes = "Paused";
  live.cardio[0]!.notes = "Windy";

  const swappedLive = substituteExercise(live, live.exercises[0]!.id, "Dumbbell Bench Press", "lb", { reason: "gym_busy" });
  const dirtyState = { ...startedPlan, workouts: [swappedLive] };
  const restored = discardOrRestoreWorkoutState(dirtyState, planned.id);
  assert.equal(restored.restoredPlan, true);
  const revertedPlan = restored.state.workouts.find((w) => w.id === planned.id)!;
  assert.equal(revertedPlan.status, "planned");
  assert.equal(revertedPlan.notes, "");
  assert.equal(revertedPlan.sessionRpe, "");
  assert.equal(revertedPlan.exercises.length, 1);
  assert.equal(revertedPlan.exercises[0]!.name, "Barbell Bench Press");
  assert.equal(revertedPlan.exercises[0]!.notes, "");
  assert.equal(revertedPlan.exercises[0]!.sets[0]!.notes, "");
  assert.equal(revertedPlan.cardio[0]!.notes, "");
});

test("v138 Med #14, #15 & #16: Weighted dips keep added load, A->B->A clears swap metadata, collapse honors plan_change, and supersets skip swapped originals", () => {
  const workout = makeWorkout("lb", 90, "Swap & Superset");
  const dips = makeExercise("lb", 90, "Pull-ups");
  dips.sets = [makeSet("lb", { plannedReps: "8", loadType: "bodyweight", weightMode: "total" })];
  const row = makeExercise("lb", 90, "Chest-Supported Row");
  row.sets = [makeSet("lb", { plannedReps: "10", plannedWeight: 90 })];
  dips.supersetId = "ss-1";
  row.supersetId = "ss-1";
  workout.exercises = [dips, row];
  workout.blockOrder = [{ type: "exercise", id: dips.id }, { type: "exercise", id: row.id }];

  const swappedWeightedDips = substituteExercise(workout, dips.id, "Weighted Dips", "lb", { reason: "plan_change" });
  const weightedDips = swappedWeightedDips.exercises.find((e) => e.name === "Weighted Dips")!;
  assert.equal(weightedDips.sets[0]!.loadType, "weighted");
  assert.equal(weightedDips.sets[0]!.weightMode, "added");

  // Superset map excludes the skipped swapped original and preserves live pair labels.
  const ssMap = supersetLabels(swappedWeightedDips);
  assert.equal(ssMap.get(dips.id), undefined);
  assert.equal(ssMap.get(weightedDips.id), "A1");
  assert.equal(ssMap.get(row.id), "A2");

  // Permanent plan_change swap stays as Weighted Dips when repeated instead of reverting to Pull-ups.
  const repeated = repeatWorkoutDraft({ ...swappedWeightedDips, status: "completed", completedAt: new Date().toISOString() });
  assert.equal(repeated.exercises.some((e) => e.name === "Weighted Dips"), true);
  assert.equal(repeated.exercises.some((e) => e.name === "Pull-ups"), false);

  // A -> B -> A clears substitutedFor / substitutionReason.
  const swappedBack = substituteExercise(swappedWeightedDips, weightedDips.id, "Pull-ups", "lb", { reason: "gym_busy" });
  const revertedBack = swappedBack.exercises.find((e) => e.name === "Pull-ups" && !e.sets[0]!.skipped)!;
  assert.equal(revertedBack.substitutedFor, undefined);
  assert.equal(revertedBack.substitutionReason, undefined);
});

test("v138 High #4, #10, Med #19e & #20: dual-metric preservation, editable pattern cloning, Circuit->Grappling roundsDone, and typed effort completion", () => {
  const segs = parsePlanTextToSegments("2 x (2 min 400 m run / 1 min rest)")!;
  assert.equal(segs.length, 4);
  segs[0] = { ...segs[0]!, status: "completed", actualDurationSec: 120, actualDistanceM: 400 };
  segs[1] = { ...segs[1]!, status: "completed", actualDurationSec: 60 };
  segs[2] = { ...segs[2]!, plannedDurationSec: 180, plannedDistanceM: 500 };

  const editedSingleMetric = preserveUneditedDualMetric({
    ...segs[2]!,
    actualDistanceM: 450,
    actualDurationSec: null,
    status: "modified",
  });
  assert.equal(editedSingleMetric.actualDurationSec, 180);
  assert.equal(editedSingleMetric.actualDistanceM, 450);

  const appended = addGroupIteration(segs, segs[0]!.groupId!);
  assert.equal(appended.length, 6);
  assert.equal(appended[4]!.plannedDurationSec, 180, "addGroupIteration clones editable round instead of completed round");

  const circuit = makeCardio("circuit", "Conditioning");
  circuit.roundsDone = 3;
  const grappling = sanitizeActivityForTypeChange(circuit, "grappling");
  assert.equal(grappling.roundsDone, undefined);
  assert.equal(grappling.completed, true);

  const workout = makeWorkout("lb", 90, "Sled");
  const sled = makeCardio("force", "Sled Push");
  sled.efforts = [{ ...makeActivityEffort(), plannedDistanceM: 40, plannedLoad: 180, plannedDurationSec: 30, actualLoad: 200 }];
  workout.exercises = [];
  workout.cardio = [sled];
  workout.blockOrder = [{ type: "activity", id: sled.id }];
  const marked = markTypedActivitiesComplete(workout, [sled.id]);
  const markedEffort = marked.cardio[0]!.efforts![0]!;
  assert.equal(markedEffort.completed, true);
  assert.equal(markedEffort.actualDistanceM, 40);
  assert.equal(markedEffort.actualLoad, 200);
  assert.equal(markedEffort.actualDurationSec, 30);
});

test("v138 High #6, #9, #11, Med #21, #22 & Low #26: FITLOG v3 EFFORT without MODE, HYROX undo pause, exports, Progress sections & Demo overhaul", () => {
  // FITLOG v3 with EFFORT lines and omitted MODE parses cleanly.
  const fitlogV3Efforts = [
    "[FITLOG:3]",
    "WORKOUT|FORCE Sled Push|2026-11-30",
    "CARDIO|Sled Push Practice",
    "TYPE|force",
    "EFFORT|20 m|180 lb|25 sec",
    "EFFORT|20 m|200 lb|22 sec",
    "[/FITLOG]",
  ].join("\n");
  const parsed = parseFitlogWithRecovery(fitlogV3Efforts, "lb", {});
  assert.equal(parsed.cardio.length, 1);
  assert.equal(parsed.cardio[0]!.efforts?.length, 2);

  // HYROX undo on finished session keeps paused=true.
  let hyrox = makeHyroxWorkout("men_open");
  hyrox = updateHyrox(hyrox, "start", 1000);
  const segCount = hyrox.hyrox!.segments.length;
  for (let i = 0; i < segCount; i += 1) {
    hyrox = updateHyrox(hyrox, "complete", 10_000 * (i + 1));
  }
  assert.equal(hyrox.hyrox!.runningSince, null);
  const undoneHyrox = updateHyrox(hyrox, "undo", 500_000);
  assert.equal(undoneHyrox.hyrox!.paused, true);

  // Coach export does NOT emit NOT COMPLETED for planned sessions with EFFORTs.
  const coachState = { ...defaultState(), workouts: [parsed] };
  const prompt = buildCoachPrompt(coachState, {
    mode: "new",
    days: 7,
    since: null,
    sinceAt: null,
    energy: "",
    sleep: "",
    soreness: "",
    timeAvailable: "",
    equipment: "",
    restrictions: "",
    schedule: "",
    request: "Review",
    emphasis: "",
  }, "2026-11-30");
  assert.equal(prompt.includes("Effort 1: NOT COMPLETED"), false);

  // History export prints Weight unrecorded and Swim/Row distances in m.
  const completedWorkout = makeWorkout("lb", 90, "Unrecorded + Swim");
  completedWorkout.status = "completed";
  completedWorkout.completedAt = "2026-11-30T12:00:00.000Z";
  completedWorkout.date = "2026-11-30";
  const ex = makeExercise("lb", 90, "Cable Fly");
  ex.sets = [makeSet("lb", { loadType: "unrecorded", plannedWeight: null, actualWeight: null, actualReps: "12", completed: true })];
  const swim = makeCardio("swim", "Pool Swim");
  swim.completed = true;
  swim.actualDistanceKm = 1.5;
  completedWorkout.exercises = [ex];
  completedWorkout.cardio = [swim];
  completedWorkout.blockOrder = [{ type: "exercise", id: ex.id }, { type: "activity", id: swim.id }];
  const exported = exportCompletedHistory({ ...defaultState(), workouts: [completedWorkout] });
  assert.match(exported, /Weight unrecorded/);
  assert.match(exported, /1500 m/);

  // Progress options exclude dead "records" section.
  assert.equal(PROGRESS_SECTION_OPTIONS.some((opt) => (opt.id as string) === "records"), false);

  // Demo overhaul checks.
  const demo = buildDemoState();
  assert.equal(demo.settings.progressSections?.length, PROGRESS_SECTION_OPTIONS.length);
  assert.ok((demo.settings.splitRotation?.templateIds.length ?? 0) >= 3);
  assert.ok(demo.workouts.some((w) => w.hyrox && w.status === "completed"));
  assert.ok(demo.workouts.some((w) => w.status === "skipped"));
  assert.ok(demo.workouts.some((w) => w.status === "planned" && !w.isTemplate));
  assert.ok(demo.bodyweightEntries.length >= 4);
  assert.ok((demo.waistEntries?.length ?? 0) >= 2);
  for (const w of demo.workouts) {
    for (const c of w.cardio) {
      if (c.effort) assert.match(c.effort, /^\d+(?:\.\d+)?$/);
    }
  }
});
