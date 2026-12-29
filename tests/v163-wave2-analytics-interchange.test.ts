import test from "node:test";
import assert from "node:assert/strict";
import { performance } from "node:perf_hooks";
import {
  defaultState,
  makeCardio,
  makeExercise,
  makeSet,
  makeWorkout,
  type TrainingState,
} from "../app/domain/training-types";
import { weeklyProgressSummary } from "../app/domain/weekly-summary";
import { activityBreakdownForLastDays, unmappedExerciseNamesLastDays } from "../app/domain/training-coverage";
import { finishWorkoutState } from "../app/domain/workout-transitions";
import { workoutComplianceSummary } from "../app/domain/compliance-summary";
import { makeHyroxWorkout, hyroxTotal } from "../app/domain/hyrox";
import { exerciseComparisons } from "../app/domain/exercise-comparison";
import { workoutPersonalRecords } from "../app/domain/personal-records";
import { parseFitlog, parseFitlogBatch, workoutToFitlogV3 } from "../app/interchange/fitlog";
import { trainingCsvRows } from "../app/interchange/training-csv";
import { buildCoachPrompt } from "../app/interchange/coach-export";
import { clearCoachDraft, defaultCoachDraft } from "../app/domain/coach-draft";

test("Wave 2 (BUG-CALC-01/03/04): weeklyProgressSummary excludes future dates and, since v234, counts HYROX running; coverage excludes skipped & warmup-only circuits", () => {
  const base = defaultState();
  const hyrox = { ...makeHyroxWorkout("men_open"), date: "2026-12-21", status: "completed" as const, completedAt: "2026-12-21T10:00:00Z" };
  hyrox.cardio = hyrox.cardio.map((c) => c.activityType === "run" ? { ...c, completed: true, actualDistanceKm: 1, actualDurationMin: 4 } : c);
  const futureRun = { ...makeWorkout("lb", 120, "Future Run"), date: "2026-12-25", status: "completed" as const, exercises: [], cardio: [{ ...makeCardio("run", "Run"), completed: true, actualDistanceKm: 10, actualDurationMin: 50 }] };
  const warmupCircuit = { ...makeWorkout("lb", 120, "Garage Circuit"), date: "2026-12-21", status: "completed" as const, exercises: [{ ...makeExercise("lb", 120, "Zorgon Press"), sets: [makeSet("lb", { warmup: true, completed: true, actualReps: "10" }), makeSet("lb", { completed: true, skipped: true, actualReps: "10" })] }] };

  const state: TrainingState = { ...base, workouts: [hyrox, futureRun, warmupCircuit] };
  const summary = weeklyProgressSummary(state, "2026-12-21");
  assert.equal(summary.current.runKm, 8);
  assert.equal(summary.current.daysTrained, 1);

  const act = activityBreakdownForLastDays(state, "lb", 7, "2026-12-21");
  assert.equal(act.circuits.sessions, 0);
  assert.deepEqual(unmappedExerciseNamesLastDays(state, 7, "2026-12-21"), []);
});

test("Wave 2 (BUG-04 & BUG-15): finishWorkoutState keeps startedFromPlan and compliance ignores swapped-out skipped sets", () => {
  const base = defaultState();
  const origEx = { ...makeExercise("lb", 120, "Bench"), id: "ex-orig", sets: [makeSet("lb", { plannedReps: "5", skipped: true })] };
  const subEx = { ...makeExercise("lb", 120, "DB Bench"), id: "ex-sub", substitutedFor: "Bench", substitutedForId: "ex-orig", substitutionReason: "gym_busy" as const, sets: [makeSet("lb", { plannedReps: "5", actualReps: "5", actualWeight: 50, completed: true, completedAsPlanned: true, loadType: "weighted" })] };
  const w = { ...makeWorkout("lb", 120, "Manual Plan"), date: "2026-12-21", status: "active" as const, startedFromPlan: true, exercises: [origEx, subEx], blockOrder: [{ type: "exercise" as const, id: "ex-orig" }, { type: "exercise" as const, id: "ex-sub" }] };
  const finished = finishWorkoutState({ ...base, workouts: [w] }, w, "2026-12-21T12:00:00Z").workouts[0];
  assert.equal(finished.startedFromPlan, true);
  const comp = workoutComplianceSummary(finished, [finished]);
  assert.equal(comp.badge, "1/1 sets");
  assert.doesNotMatch(comp.detail ?? "", /skipped/);
});

test("Wave 2 (BUG-HYROX-01): endedEarly HYROX total excludes unfinished elapsed time", () => {
  const w = makeHyroxWorkout("men_open");
  w.hyrox!.segments[0].splitMs = 240_000;
  w.hyrox!.segmentElapsedMs = 120_000;
  w.hyrox!.endedEarly = true;
  assert.equal(hyroxTotal(w.hyrox!), 240_000);
});

test("Wave 2 (C-4 & BUG-16): high-rep sets don't inflate Epley e1RM and added-weight bodyweight PRs include load", () => {
  const base = defaultState();
  const w1 = {
    ...makeWorkout("lb", 120, "Pull 1"),
    date: "2026-12-10",
    status: "completed" as const,
    completedAt: "2026-12-10T10:00:00Z",
    exercises: [
      { ...makeExercise("lb", 120, "Pull-Up"), sets: [makeSet("lb", { loadType: "bodyweight", weightMode: "added", actualWeight: 25, actualReps: "5", completed: true })] },
      { ...makeExercise("lb", 120, "Bicep Curl"), sets: [makeSet("lb", { loadType: "weighted", weightMode: "total", actualWeight: 60, actualReps: "20", completed: true })] },
    ],
  };
  const w2 = {
    ...makeWorkout("lb", 120, "Pull 2"),
    date: "2026-12-20",
    status: "completed" as const,
    completedAt: "2026-12-20T10:00:00Z",
    exercises: [
      { ...makeExercise("lb", 120, "Pull-Up"), sets: [makeSet("lb", { loadType: "bodyweight", weightMode: "added", actualWeight: 45, actualReps: "5", completed: true })] },
    ],
  };
  const state: TrainingState = { ...base, workouts: [w1, w2] };
  const prs = workoutPersonalRecords(state, w2);
  const pr = [...prs.values()][0];
  assert.equal(pr.kind, "Load PR");
  assert.match(pr.summary, /Bodyweight \+ 45 lb|45 lb/);

  const comps = exerciseComparisons(state, "lb");
  const curl = comps.find((c) => c.name === "Bicep Curl");
  assert.ok(curl);
  assert.doesNotMatch(curl.trendLabel ?? "", /est\./);
});

test("Wave 2 (F4, BUG-09, BUG-FITLOG-01/03, BUG-CSV-01): FITLOG linear scan, [FITLOG:1] prose, repeat<=50, ruckload, blank mobility, CSV notes/HYROX", () => {
  // F4: 440 KB unclosed tags must not hang
  const spam = "[FITLOG:3]\nWORKOUT|A|2026-12-21\n".repeat(15000);
  const t0 = performance.now();
  assert.throws(() => parseFitlogBatch(spam, "lb"), /Workout 1 \(A\) is cut off: missing closing \[\/FITLOG\] line/);
  assert.ok(performance.now() - t0 < 250, "extractFitlogBlocks must run in linear time");

  // BUG-09: [FITLOG:1] in prose before [FITLOG:3]
  const prose = `Upgraded from [FITLOG:1] format:\n[FITLOG:3]\nWORKOUT|Clean|2026-12-21\nEXERCISE|Squat\nSET|5|135 lb total|RPE 7\n[/FITLOG]`;
  assert.equal(parseFitlog(prose, "lb").name, "Clean");

  // BUG-FITLOG-01/03: REPEAT<=50 chunking, skipped excluded, RUCKLOAD on efforts, blank mobility prescription
  const ruck = {
    ...makeCardio("ruck", "Heavy Ruck"),
    ruckLoad: 45,
    ruckLoadUnit: "lb" as const,
    efforts: [{ id: "e1", plannedDistanceM: 400, actualDistanceM: 400, plannedDurationSec: null, actualDurationSec: null, plannedLoad: 45, actualLoad: 45, completed: true }],
  };
  const mob = { ...makeCardio("mobility", "Mob"), completed: true, mobilityMoves: [{ id: "m1", name: "Cat-Cow", prescription: "" }] };
  const segs = Array.from({ length: 51 }, (_, i) => ({ id: `s-${i}`, kind: "run" as const, plannedDurationSec: 30, actualDurationSec: 30, status: "completed" as const, groupId: "g1", iteration: i + 1 }));
  const longRun = { ...makeCardio("run", "51x30s"), segments: segs };
  const ex = { ...makeExercise("lb", 120, "Squat"), sets: [makeSet("lb", { actualWeight: 205, actualReps: "5", completed: true, loadType: "weighted" }), makeSet("lb", { actualWeight: 205, actualReps: "5", skipped: true, loadType: "weighted" })] };
  const w = { ...makeWorkout("lb", 120, "Roundtrip"), status: "completed" as const, notes: "Session note", exercises: [ex], cardio: [ruck, mob, longRun], blockOrder: [{ type: "exercise" as const, id: ex.id }, { type: "activity" as const, id: ruck.id }, { type: "activity" as const, id: mob.id }, { type: "activity" as const, id: longRun.id }] };
  const exported = workoutToFitlogV3(w);
  assert.match(exported, /RUCKLOAD\|45 lb/);
  assert.match(exported, /MOVE\|Cat-Cow\|$/m);
  assert.match(exported, /REPEAT\|50/);
  assert.doesNotMatch(exported, /REPEAT\|51/);
  const reimported = parseFitlog(exported, "lb");
  assert.equal(reimported.exercises[0].sets.length, 1);

  // BUG-CSV-01: notes preserved, HYROX duration_min not doubled
  const hy = { ...makeHyroxWorkout("men_open"), status: "completed" as const, notes: "HY note" };
  hy.hyrox!.segments[0].splitMs = 180_000;
  hy.cardio[0].completed = true;
  hy.cardio[0].actualDurationMin = 3;
  const rows = trainingCsvRows({ ...defaultState(), workouts: [w, hy] });
  const hySummary = rows.find((r) => r[3] === "hyrox")!;
  assert.equal(hySummary[15], "");
  assert.ok(rows.some((r) => r[3] === "strength" && r[21].includes("Session note")));
});

test("Wave 2 (N2, N3, BUG-COACH-01): coach export gating, template continue profile omission, clearCoachDraft preservation", () => {
  const base = defaultState();
  const futurePlan = { ...makeWorkout("lb", 120, "FUTURE-SECRET"), date: "2026-12-25", status: "planned" as const };
  const active = { ...makeWorkout("lb", 120, "ACTIVE-SECRET"), date: "2026-12-21", status: "active" as const };
  const state: TrainingState = { ...base, coachProfile: "Coach Profile Text", workouts: [futurePlan, active] };
  const allOff = buildCoachPrompt(state, {
    mode: "new",
    request: "",
    days: 7,
    energy: "",
    sleep: "",
    soreness: "",
    restrictions: "",
    schedule: "",
    equipment: "",
    timeAvailable: "",
    includeSections: { goals: false, profileAndPrs: false, bodyweight: false, waist: false, coachCues: false, recentTraining: false, workoutNotes: false, restrictions: false, futureSchedule: false },
  }, "2026-12-21");
  assert.doesNotMatch(allOff, /FUTURE-SECRET/);
  assert.doesNotMatch(allOff, /ACTIVE-SECRET/);

  const tplContinue = buildCoachPrompt(state, {
    mode: "continue",
    planKind: "templates",
    request: "",
    days: 14,
    energy: "",
    sleep: "",
    soreness: "",
    restrictions: "",
    schedule: "",
    equipment: "",
    timeAvailable: "",
  }, "2026-12-21");
  assert.doesNotMatch(tplContinue, /ATHLETE PROFILE/);

  const prev = { ...defaultCoachDraft("2026-12-21"), planKind: "multi_day" as const, mode: "new" as const, days: 14 as const, energy: "8", emphasis: "Bench focus" };
  const cleared = clearCoachDraft("2026-12-21", null, prev);
  assert.equal(cleared.planKind, "multi_day");
  assert.equal(cleared.mode, "new");
  assert.equal(cleared.days, 14);
  assert.equal(cleared.energy, null);
  assert.equal(cleared.emphasis, "");
});
