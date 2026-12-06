import test from "node:test";
import assert from "node:assert/strict";

import { APP_RELEASE } from "../app/app-release";
import { sanitizeActivityForTypeChange } from "../app/domain/activity-logging";
import { moveUngroupedSegmentAcrossBlocks, parsePlanTextToSegments, segmentMeasure, segmentUnits, updateGroupUncompletedPattern } from "../app/domain/activity-segments";
import { makeHyroxWorkout } from "../app/domain/hyrox";
import { defaultState, makeCardio, makeExercise, makeSet, makeWorkout, uid, type TrainingState } from "../app/domain/training-types";
import { repeatWorkoutDraft, templateWorkoutDraft } from "../app/domain/workout-copy";
import { discardOrRestoreWorkoutState, startWorkoutState } from "../app/domain/workout-transitions";
import { buildCoachPrompt } from "../app/interchange/coach-export";
import { parseFitlog } from "../app/interchange/fitlog";
import { prepareLoadedState } from "../app/persistence/migrations";
import { validateLocalState, validateSyncedState } from "../app/persistence/training-validation";

test("v135 N-1: sanitizeActivityForTypeChange clears sled/distance/segments when switching to yoga", () => {
  const sled = makeCardio("force", "Heavy Sled");
  sled.efforts = [{ id: uid("effort"), plannedDistanceM: 40, actualDistanceM: 40, plannedLoad: 180, actualLoad: 180, plannedDurationSec: null, actualDurationSec: null, completed: true }];
  sled.segments = parsePlanTextToSegments("2 x (2 min run / 1 min rest)") ?? [];
  sled.plannedDistanceKm = 0.2;
  sled.actualDistanceKm = 0.2;
  sled.pace = "5:00/km";

  const sanitized = { ...sanitizeActivityForTypeChange(sled, "yoga"), name: sled.name };
  assert.equal(sanitized.activityType, "yoga");
  assert.equal(sanitized.name, "Heavy Sled");
  assert.deepEqual(sanitized.efforts, []);
  assert.deepEqual(sanitized.segments, []);
  assert.equal(sanitized.plannedDistanceKm, null);
  assert.equal(sanitized.actualDistanceKm, null);
  assert.equal(sanitized.pace, "");
});

test("v135 HYROX discard: discardOrRestoreWorkoutState resets timer, runningSince, flags, and splits", () => {
  const state = defaultState();
  const hyroxPlan = makeHyroxWorkout("men_open");
  state.workouts = [hyroxPlan];

  const startedState = startWorkoutState(state, hyroxPlan, "2026-12-01T08:00:00Z", "2026-12-01");
  const active = startedState.workouts.find(w => w.id === hyroxPlan.id)!;
  active.startedFromPlan = true;
  active.originPlannedDate = "2026-12-01";
  active.hyrox!.runningSince = 1796000000000;
  active.hyrox!.segmentElapsedMs = 45000;
  active.hyrox!.started = true;
  active.hyrox!.paused = true;
  active.hyrox!.endedEarly = true;
  active.hyrox!.segments[0]!.splitMs = 240000;
  active.hyrox!.segments[0]!.corrected = true;

  const { state: restoredState, restoredPlan } = discardOrRestoreWorkoutState(startedState, hyroxPlan.id);
  assert.equal(restoredPlan, true);
  const restored = restoredState.workouts.find(w => w.id === hyroxPlan.id)!;
  assert.equal(restored.status, "planned");
  assert.equal(restored.hyrox!.runningSince, null);
  assert.equal(restored.hyrox!.segmentElapsedMs, 0);
  assert.equal(restored.hyrox!.started, false);
  assert.equal(restored.hyrox!.paused, false);
  assert.equal(restored.hyrox!.endedEarly, false);
  assert.ok(restored.hyrox!.segments.every(s => s.splitMs === null && s.corrected === false));
});

test("v135 C-2: Coach templates mode with 14-day history includes days 1-14 even when options.days was 7", () => {
  const state = defaultState();
  const day10 = makeWorkout("lb", 90, "Day 10 Session");
  day10.status = "completed";
  day10.date = "2026-11-21";
  day10.completedAt = "2026-11-21T12:00:00Z";
  day10.exercises[0]!.sets[0]!.completed = true;
  day10.exercises[0]!.sets[0]!.actualReps = "5";
  day10.exercises[0]!.sets[0]!.actualWeight = 135;
  day10.exercises[0]!.sets[0]!.loadType = "weighted";

  const day20 = makeWorkout("lb", 90, "Day 20 Session");
  day20.status = "completed";
  day20.date = "2026-11-11";
  day20.completedAt = "2026-11-11T12:00:00Z";
  day20.exercises[0]!.sets[0]!.completed = true;
  day20.exercises[0]!.sets[0]!.actualReps = "5";
  day20.exercises[0]!.sets[0]!.actualWeight = 135;
  day20.exercises[0]!.sets[0]!.loadType = "weighted";

  state.workouts = [day10, day20];
  const prompt = buildCoachPrompt(state, {
    mode: "new",
    planKind: "templates",
    planCount: 3,
    includeRecentHistory: true,
    days: 7,
    since: null,
    sinceAt: null,
    energy: "",
    sleep: "",
    soreness: "",
    restrictions: "",
    schedule: "",
    equipment: "Full gym",
    timeAvailable: "60m",
    request: "",
  }, "2026-12-01");

  assert.match(prompt, /RECENT TRAINING REFERENCE — LAST 14 DAYS/);
  assert.match(prompt, /Day 10 Session/);
  assert.doesNotMatch(prompt, /Day 20 Session/);
});

test("v135 C-4 (M27) & C-5: templateWorkoutDraft prevents M27 drift and startWorkoutState supports preserveDate", () => {
  const planned = makeWorkout("lb", 90, "Bench Day");
  planned.status = "planned";
  planned.date = "2026-11-25";
  planned.startedAt = null;
  const ex = makeExercise("lb", 90, "Bench Press");
  ex.sets = [makeSet("lb", { plannedReps: "8", plannedWeight: 185, loadType: "weighted" })];
  planned.exercises = [ex];
  planned.blockOrder = [{ type: "exercise", id: ex.id }];

  const state = defaultState();
  state.workouts = [planned];
  const startedState = startWorkoutState(state, planned, "2026-12-01T10:00:00Z", "2026-12-01", "UTC", { preserveDate: true });
  const active = startedState.workouts[0]!;
  assert.equal(active.date, "2026-11-25");

  // Freestyle set without planned weight/reps vs planned set with 185x8
  const freeEx = makeExercise("lb", 90, "Lateral Raise");
  freeEx.sets[0]!.plannedReps = "";
  freeEx.sets[0]!.actualWeight = 20;
  freeEx.sets[0]!.actualReps = "15";
  freeEx.sets[0]!.completed = true;
  active.exercises[0]!.sets[0]!.actualWeight = 225;
  active.exercises[0]!.sets[0]!.actualReps = "5";
  active.exercises[0]!.sets[0]!.completed = true;
  active.exercises.push(freeEx);
  active.blockOrder.push({ type: "exercise", id: freeEx.id });

  const template = templateWorkoutDraft(active);
  assert.equal(template.exercises[0]?.sets[0]?.plannedWeight, 185);
  assert.equal(template.exercises[0]?.sets[0]?.plannedReps, "8");
  assert.equal(template.exercises[1]?.sets[0]?.plannedWeight, 20);
  assert.equal(template.exercises[1]?.sets[0]?.plannedReps, "15");
  void repeatWorkoutDraft;
});

test("v135 N-3 & N-4: pattern guard respects typed actuals and legacy flat segments migrate intact", () => {
  const grouped = parsePlanTextToSegments("3 x (3 min run / 1 min walk)")!;
  // Round 1: typed unconfirmed actual (status === "unknown", actualDurationSec set)
  grouped[0]!.actualDurationSec = 195;
  // Round 2: confirmed completed
  grouped[2]!.status = "completed";
  // Round 3: untouched unknown -> should update
  const updated = updateGroupUncompletedPattern(grouped, grouped[0]!.groupId!, 0, { plannedDurationSec: 210 });
  assert.equal(updated[0]!.plannedDurationSec, 180, "round 1 with typed actual stays frozen");
  assert.equal(updated[2]!.plannedDurationSec, 180, "round 2 completed stays frozen");
  assert.equal(updated[4]!.plannedDurationSec, 210, "round 3 untouched unknown updates");

  // Real legacy flat segments migration test (§6): flat segments without groupId/iteration
  const legacyState: TrainingState = {
    ...defaultState(),
    version: 1,
    evidenceVersion: 2,
    workouts: [
      {
        ...makeWorkout("lb", 90, "Legacy Flat Run"),
        status: "completed",
        date: "2026-11-15",
        completedAt: "2026-11-15T09:00:00Z",
        exercises: [],
        cardio: [
          {
            ...makeCardio("run", "Legacy Intervals"),
            completed: false,
            segments: [
              { id: "leg-1", kind: "run", label: "Warm-up", plannedDurationSec: 300, actualDurationSec: null, plannedDistanceM: 800, actualDistanceM: null, status: "completed" },
              { id: "leg-2", kind: "run", plannedDurationSec: 180, actualDurationSec: 175, plannedDistanceM: 750, actualDistanceM: 760, status: "modified" },
              { id: "leg-3", kind: "rest", plannedDurationSec: 60, actualDurationSec: null, plannedDistanceM: null, actualDistanceM: null, status: "skipped" },
              { id: "leg-4", kind: "walk", plannedDurationSec: 300, actualDurationSec: null, plannedDistanceM: 400, actualDistanceM: null, status: "unknown" },
            ],
          },
        ],
      },
    ],
  };

  const prepared = validateLocalState(prepareLoadedState(JSON.parse(JSON.stringify(legacyState))));
  const migratedSegs = prepared.workouts[0]!.cardio[0]!.segments!;
  assert.equal(migratedSegs.length, 4);
  assert.equal(migratedSegs[0]!.groupId, undefined);
  assert.equal(migratedSegs[0]!.iteration, undefined);
  assert.equal(segmentUnits(migratedSegs).length, 4);
  const reordered = moveUngroupedSegmentAcrossBlocks(migratedSegs, "leg-4", -1);
  assert.equal(reordered[2]!.id, "leg-4");
  const durMeasure = segmentMeasure(prepared.workouts[0]!.cardio[0]!, "duration");
  assert.equal(durMeasure?.value, 475);
  assert.equal(durMeasure?.done, 2);
});

test("v135 FITLOG & cue parser & bounds: WARM-UP, INTERVALS+MOVE, TYPE priority, WORKOUT arity, trailing cues, bounds", () => {
  const parsed = parseFitlog(`[FITLOG:3]
WORKOUT|Parser Fixes|2026-12-01
EXERCISE|Back Squat
SET|5|135 lb total|RPE 5|WARM-UP
CARDIO|Circuit With Moves
MODE|summary
TYPE|circuit
MOVE|Inchworm|2 x 6
MOVE|World's greatest stretch|30s/side
INTERVALS|4 x (3 min run / 1 min walk), tempo not all-out
[/FITLOG]`, "lb", {});

  assert.equal(parsed.exercises[0]!.sets[0]!.warmup, true);
  assert.equal(parsed.cardio[0]!.activityType, "circuit");
  assert.equal(parsed.cardio[0]!.mobilityMoves.length, 2);

  // Explicit mobility + MOVE + INTERVALS preserves MOVE list
  const mobParsed = parseFitlog(`[FITLOG:3]
WORKOUT|Mobility Session|2026-12-01
MOBILITY|Daily Mobility
MODE|summary
MOVE|Hip 90/90|2 x 30s
INTERVALS|Focus on breath
[/FITLOG]`, "lb", {});
  assert.equal(mobParsed.cardio[0]!.mobilityMoves.length, 1);
  assert.equal(mobParsed.cardio[0]!.mobilityMoves[0]!.name, "Hip 90/90");

  assert.throws(
    () => parseFitlog(`[FITLOG:3]\nWORKOUT|Missing Date\nEXERCISE|Squat\nSET|5|135 lb total\n[/FITLOG]`, "lb", {}),
    /missing date or extra pipe/i,
  );

  const cueSegments = parsePlanTextToSegments("4 x (3 min run / 1 min walk), tempo not all-out");
  assert.ok(cueSegments);
  assert.equal(cueSegments.length, 8);

  const oversized = defaultState();
  const oversizedWorkout = makeWorkout("lb", 90, "Big Notes");
  oversizedWorkout.notes = "x".repeat(300000);
  oversized.workouts = [oversizedWorkout];
  assert.throws(() => validateSyncedState(oversized));
  const oversizedGoal = defaultState();
  oversizedGoal.goals = ["x".repeat(300000)];
  assert.throws(() => validateLocalState(oversizedGoal));
  assert.equal(APP_RELEASE, "v148");
});
