import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { APP_RELEASE } from "../app/app-release";
import { makeHyroxWorkout } from "../app/domain/hyrox";
import { DEFAULT_COACH_BRIEF_SECTIONS, defaultState, makeCardio, makeSet, makeWorkout, type CoachOptions } from "../app/domain/training-types";
import { buildCoachPrompt } from "../app/interchange/coach-export";
import { canSerializeFitlogV3, parseFitlog, workoutToFitlogV3 } from "../app/interchange/fitlog";
import { trainingCsvRows } from "../app/interchange/training-csv";

test("v151: APP_RELEASE is v151", () => {
  assert.equal(APP_RELEASE, "v153");
});

test("v151 M22: workoutToFitlogV3 round-trips strength, supersets, segmented run, mobility, force, and coachNotes", () => {
  const workout = makeWorkout("lb", 90);
  workout.name = "Upper | Power\nDay";
  workout.date = "2026-12-10";
  workout.coachNotes = "Keep bracing crisp | stay smooth";
  workout.exercises = [
    {
      id: "ex-1",
      name: "Bench Press",
      restSec: 120,
      notes: "",
      coachNotes: "Pause 1s on chest",
      supersetId: "ss-a",
      sets: [
        makeSet("lb", { plannedReps: "5", plannedWeight: 135, loadType: "weighted", weightMode: "total", warmup: true }),
        makeSet("lb", { plannedReps: "6-8", plannedWeight: 185, loadType: "weighted", weightMode: "total", plannedRpe: "8" }),
      ],
      updatedAt: "2026-12-10T10:00:00.000Z",
    },
    {
      id: "ex-2",
      name: "Weighted Dip",
      restSec: 90,
      notes: "",
      coachNotes: "",
      supersetId: "ss-a",
      sets: [
        makeSet("lb", { plannedReps: "8", plannedWeight: 25, loadType: "bodyweight", weightMode: "added", plannedRir: "2" }),
      ],
      updatedAt: "2026-12-10T10:00:00.000Z",
    },
  ];
  const run = makeCardio("run", "Tempo Intervals");
  run.coachNotes = "Relax shoulders";
  run.segments = [
    { id: "s1", kind: "run", plannedDurationSec: 180, actualDurationSec: null, plannedDistanceM: null, actualDistanceM: null, status: "unknown", groupId: "g1", iteration: 1, label: "Fast" },
    { id: "s2", kind: "rest", plannedDurationSec: 60, actualDurationSec: null, plannedDistanceM: null, actualDistanceM: null, status: "unknown", groupId: "g1", iteration: 1 },
    { id: "s3", kind: "run", plannedDurationSec: 180, actualDurationSec: null, plannedDistanceM: null, actualDistanceM: null, status: "unknown", groupId: "g1", iteration: 2, label: "Fast" },
    { id: "s4", kind: "rest", plannedDurationSec: 60, actualDurationSec: null, plannedDistanceM: null, actualDistanceM: null, status: "unknown", groupId: "g1", iteration: 2 },
  ];
  const mob = makeCardio("mobility", "Hip Flow");
  mob.coachNotes = "Breathe into end range";
  mob.mobilityMoves = [{ id: "m1", name: "90/90 Switch", prescription: "2 x 8/side" }];
  const force = makeCardio("force", "Sled Push");
  force.loggingStyle = "efforts";
  force.effortRestSec = 90;
  force.effortLoadUnit = "lb";
  force.coachNotes = "Drive low";
  force.efforts = [{ id: "ef1", plannedDistanceM: 20, actualDistanceM: null, plannedLoad: 180, actualLoad: null, plannedDurationSec: 15, actualDurationSec: null, completed: false }];
  workout.cardio = [run, mob, force];
  workout.blockOrder = [
    { type: "exercise", id: "ex-1" },
    { type: "exercise", id: "ex-2" },
    { type: "activity", id: "run" },
    { type: "activity", id: "mob" },
    { type: "activity", id: "force" },
  ].map((b, idx) => ({ type: b.type as "exercise" | "activity", id: idx === 2 ? run.id : idx === 3 ? mob.id : idx === 4 ? force.id : b.id }));

  assert.equal(canSerializeFitlogV3(workout), true);
  const fitlog = workoutToFitlogV3(workout);
  assert.match(fitlog, /^\[FITLOG:3\]/);
  assert.match(fitlog, /NOTES\|Keep bracing crisp , stay smooth/);
  assert.match(fitlog, /SUPERSET\|A/);
  assert.match(fitlog, /REPEAT\|2/);

  const reparsed = parseFitlog(fitlog, "lb", {});
  assert.equal(reparsed.name, "Upper , Power Day");
  assert.equal(reparsed.coachNotes, "Keep bracing crisp , stay smooth");
  assert.equal(reparsed.exercises[0].coachNotes, "Pause 1s on chest");
  assert.ok(reparsed.exercises[0].supersetId && reparsed.exercises[0].supersetId === reparsed.exercises[1].supersetId);
  assert.equal(reparsed.cardio[0].segments?.length, 4);
  assert.equal(reparsed.cardio[0].coachNotes, "Relax shoulders");
  assert.equal(reparsed.cardio[1].mobilityMoves.length, 1);
  assert.equal(reparsed.cardio[2].efforts?.length, 1);

  const hyrox = makeHyroxWorkout("men_open");
  assert.equal(canSerializeFitlogV3(hyrox), false);
});

test("v151 M22: Coach brief omits coach cues by default and includes them when coachCues is true", () => {
  const state = defaultState();
  const w = makeWorkout("lb", 90);
  w.status = "completed";
  w.date = "2026-12-10";
  w.completedAt = "2026-12-10T10:30:00.000Z";
  w.coachNotes = "Session cue: stay explosive";
  w.exercises[0].coachNotes = "Drive feet into floor";
  w.exercises[0].sets[0].completed = true;
  w.exercises[0].sets[0].actualReps = "5";
  w.exercises[0].sets[0].actualWeight = 135;
  state.workouts = [w];

  assert.equal(DEFAULT_COACH_BRIEF_SECTIONS.coachCues, false);
  const baseOpts: CoachOptions = {
    mode: "new",
    days: 7,
    energy: "",
    sleep: "",
    soreness: "",
    restrictions: "",
    schedule: "",
    equipment: "",
    timeAvailable: "",
    request: "",
  };

  const withoutCues = buildCoachPrompt(state, baseOpts, "2026-12-10");
  assert.equal(withoutCues.includes("Session cue: stay explosive"), false);
  assert.equal(withoutCues.includes("Drive feet into floor"), false);

  const withCues = buildCoachPrompt(state, { ...baseOpts, includeSections: { ...DEFAULT_COACH_BRIEF_SECTIONS, coachCues: true } }, "2026-12-10");
  assert.match(withCues, /Session coach cue: Session cue: stay explosive/);
  assert.match(withCues, /Coach cue: Drive feet into floor/);
});

test("v151 M22: CSV export includes coach_cues column", () => {
  const state = defaultState();
  const w = makeWorkout("lb", 90);
  w.status = "completed";
  w.coachNotes = "Control tempo";
  w.exercises[0].coachNotes = "Elbows 45 deg";
  w.exercises[0].sets[0].completed = true;
  w.exercises[0].sets[0].actualReps = "5";
  state.workouts = [w];

  const rows = trainingCsvRows(state);
  const cueIdx = rows[0].indexOf("coach_cues");
  assert.ok(cueIdx >= 0);
  assert.equal(rows[1][cueIdx], "Control tempo · Elbows 45 deg");
});

test("v151: Coach preview pre blocks enforce vertical-only scroll and wrapping", () => {
  const coachView = fs.readFileSync(path.join(process.cwd(), "app/views/coach-view.tsx"), "utf8");
  const todayView = fs.readFileSync(path.join(process.cwd(), "app/views/today-view.tsx"), "utf8");
  assert.match(coachView, /overflow-y-auto overflow-x-hidden.*\[overflow-wrap:anywhere\].*\{quickPrompt\}/);
  assert.match(todayView, /overflow-y-auto overflow-x-hidden.*\[overflow-wrap:anywhere\].*\{prompt\}/);
});

test("v154 Step 16: workoutToFitlogV3 prefers actuals on completed workouts, never fabricates reps or load, and preserves cardio metadata", () => {
  const completed = makeWorkout("lb", 90, "Completed Probe");
  completed.status = "completed";
  completed.date = "2026-12-10";
  completed.exercises = [
    {
      id: "ex-honest",
      name: "Squat",
      restSec: 120,
      notes: "",
      coachNotes: "Sit back",
      sets: [
        // Completed set with edited actuals (planned 5 @ 185 -> actual 7 @ 205, actual RPE 9)
        makeSet("lb", {
          plannedReps: "5",
          actualReps: "7",
          plannedWeight: 185,
          actualWeight: 205,
          loadType: "weighted",
          weightMode: "total",
          plannedRpe: "7",
          rpe: "9",
          completed: true,
        }),
        // Skipped blank set (no plannedReps, no actualReps) -> must NOT fabricate "1"
        makeSet("lb", {
          plannedReps: "",
          actualReps: "",
          plannedWeight: 100,
          actualWeight: null,
          loadType: "weighted",
          weightMode: "total",
          skipped: true,
          completed: false,
        }),
        // Unrecorded load set -> must NOT fabricate load
        makeSet("lb", {
          plannedReps: "10",
          actualReps: "10",
          loadType: "unrecorded",
          plannedWeight: 100,
          actualWeight: 100,
          completed: true,
        }),
      ],
      updatedAt: "2026-12-10T10:00:00.000Z",
    },
  ];

  const run = makeCardio("run", "Edited Run");
  run.plannedDurationMin = 20;
  run.actualDurationMin = 33;
  run.plannedDistanceKm = 3;
  run.actualDistanceKm = 5.2;
  run.intensity = "Threshold";
  run.intervals = "4 x 4 min";
  run.segments = [
    { id: "s1", kind: "run", plannedDurationSec: 120, actualDurationSec: 150, plannedDistanceM: 400, actualDistanceM: 500, status: "modified", label: "Fast" },
  ];

  const ruck = makeCardio("ruck", "Weighted Ruck");
  ruck.ruckLoad = 45;
  ruck.ruckLoadUnit = "lb";
  ruck.segments = [
    { id: "rs1", kind: "walk", plannedDurationSec: 600, actualDurationSec: 600, status: "completed", label: "Steady" },
  ];

  const force = makeCardio("force", "Sled");
  force.loggingStyle = "efforts";
  force.plannedDurationMin = 12;
  force.actualDurationMin = 15;
  force.intensity = "Max effort";
  force.efforts = [
    { id: "ef1", plannedDistanceM: 20, actualDistanceM: 25, plannedLoad: 180, actualLoad: 200, plannedDurationSec: 15, actualDurationSec: 14, completed: true },
  ];

  completed.cardio = [run, ruck, force];
  completed.blockOrder = [
    { type: "exercise", id: "ex-honest" },
    { type: "activity", id: run.id },
    { type: "activity", id: ruck.id },
    { type: "activity", id: force.id },
  ];

  const fitlog = workoutToFitlogV3(completed);
  assert.match(fitlog, /SET\|7\|205 lb total\|RPE 9/);
  assert.doesNotMatch(fitlog, /SET\|1\|100 lb total/);
  assert.match(fitlog, /SET\|10\|\|/);
  assert.match(fitlog, /DURATION\|33/);
  assert.match(fitlog, /DISTANCE\|5\.2/);
  assert.match(fitlog, /SEGMENT\|run\|150 sec\|500 m\|Fast/);
  assert.match(fitlog, /INTENSITY\|Threshold/);
  assert.match(fitlog, /RUCKLOAD\|45 lb/);
  assert.match(fitlog, /DURATION\|15/);
  assert.match(fitlog, /INTENSITY\|Max effort/);
  assert.match(fitlog, /EFFORT\|25 m\|200 lb\|14 sec/);

  // Re-parses cleanly
  const reparsed = parseFitlog(fitlog, "lb", {});
  assert.equal(reparsed.exercises[0].sets.length, 2);
  assert.equal(reparsed.cardio[0].actualDurationMin ?? reparsed.cardio[0].plannedDurationMin, 33);
  assert.equal(reparsed.cardio[1].ruckLoad, 45);
});
