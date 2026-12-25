import { parsePlanTextToSegments } from "./activity-segments";
import { makeHyroxWorkout } from "./hyrox";
import { defaultState, localDate, makeCardio, makeExercise, makeSet, makeWorkout, uid, type CardioEntry, type ExerciseBlock, type TrainingSet, type TrainingState, type Unit, type WorkoutSession } from "./training-types";

function dateOffset(today: string, days: number) {
  const [year, month, day] = today.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

const dateBefore = (today: string, days: number) => dateOffset(today, -days);

function workingSet(
  unit: Unit,
  reps: string,
  weight: number | null,
  loadType: TrainingSet["loadType"] = "weighted",
  opts: Partial<TrainingSet> = {},
): TrainingSet {
  return makeSet(unit, {
    plannedReps: reps,
    plannedWeight: weight,
    actualReps: reps,
    actualWeight: weight,
    loadType,
    weightMode: "total",
    completed: true,
    completedAsPlanned: false,
    ...opts,
  });
}

function strengthSession(
  unit: Unit,
  name: string,
  date: string,
  now: string,
  exercises: Array<{ name: string; sets: TrainingSet[]; supersetId?: string; substitutedFor?: string; substitutionReason?: "gym_busy" | "plan_change"; coachNotes?: string }>,
  extraCardio: CardioEntry[] = [],
): WorkoutSession {
  const blocks: ExerciseBlock[] = exercises.map((item) => {
    const exercise = makeExercise(unit, 120, item.name);
    exercise.sets = item.sets;
    if (item.supersetId) exercise.supersetId = item.supersetId;
    if (item.substitutedFor) exercise.substitutedFor = item.substitutedFor;
    if (item.substitutionReason) exercise.substitutionReason = item.substitutionReason;
    if (item.coachNotes) exercise.coachNotes = item.coachNotes;
    return exercise;
  });
  const workout = makeWorkout(unit, 120, name);
  workout.date = date;
  workout.status = "completed";
  workout.startedAt = now;
  workout.completedAt = now;
  workout.updatedAt = now;
  workout.sessionRpe = "8";
  workout.exercises = blocks;
  workout.cardio = extraCardio;
  workout.blockOrder = [
    ...blocks.map((exercise) => ({ type: "exercise" as const, id: exercise.id })),
    ...extraCardio.map((activity) => ({ type: "activity" as const, id: activity.id })),
  ];
  return workout;
}

function activitySession(name: string, date: string, now: string, activities: CardioEntry | CardioEntry[]): WorkoutSession {
  const cardio = Array.isArray(activities) ? activities : [activities];
  const workout = makeWorkout("lb", 0, name);
  workout.date = date;
  workout.status = "completed";
  workout.startedAt = now;
  workout.completedAt = now;
  workout.updatedAt = now;
  workout.exercises = [];
  workout.cardio = cardio;
  workout.blockOrder = cardio.map((activity) => ({ type: "activity" as const, id: activity.id }));
  return workout;
}

function pace(distanceKm: number, durationMin: number) {
  const seconds = Math.round((durationMin * 60) / distanceKm);
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}/km`;
}

function run(name: string, distanceKm: number, durationMin: number, intensity: string, effort: string, intervals = ""): CardioEntry {
  const activity = makeCardio("run", name);
  activity.completed = true;
  activity.actualDistanceKm = distanceKm;
  activity.plannedDistanceKm = distanceKm;
  activity.actualDurationMin = durationMin;
  activity.plannedDurationMin = durationMin;
  activity.pace = pace(distanceKm, durationMin);
  activity.intensity = intensity;
  activity.effort = effort;
  activity.intervals = intervals;
  return activity;
}

/** Rich showcase sample log relative to the day demo is opened. Kept strictly in memory. */
export function buildDemoState(today = localDate()): TrainingState {
  const now = new Date().toISOString();
  const state = defaultState();
  const easyDistance = 5.4;
  const easyMinutes = 34;

  state.goals = ["Bench press 205 lb", "Run a 5k under 27 minutes", "Clean 10k prep block"];
  state.goalsUpdatedAt = now;
  state.coachProfile = "Demo profile for a hybrid lifter who also runs, rucks, and trains circuits. This is not your profile.";
  state.coachProfileUpdatedAt = now;
  state.settings = {
    ...state.settings,
    welcomeChoice: "starter",
    quickLogActivities: ["run", "bike", "circuit", "yoga"],
    weeklyCards: ["strength", "run", "ruck", "circuit"],
    progressSections: ["weekly", "coverage", "balance", "bodyweight", "trends", "benchmarks", "activities", "waist", "monthly", "calendar"],
    coachingPromptDismissed: true,
  };
  state.settingsUpdatedAt = now;

  // Templates + Split Rotation (Push / Pull / Lower)
  const makeTemplate = (title: string, exSpecs: Array<{ name: string; reps: string; weight: number | null; loadType?: TrainingSet["loadType"] }>): WorkoutSession => {
    const w = makeWorkout("lb", 90, title);
    w.status = "planned";
    w.isTemplate = true;
    w.date = today;
    w.exercises = exSpecs.map((spec) => {
      const ex = makeExercise("lb", 90, spec.name);
      ex.sets = [1, 2, 3].map(() => makeSet("lb", {
        plannedReps: spec.reps,
        plannedWeight: spec.weight,
        loadType: spec.loadType ?? (spec.weight === null ? "bodyweight" : "weighted"),
      }));
      return ex;
    });
    w.blockOrder = w.exercises.map((e) => ({ type: "exercise", id: e.id }));
    return w;
  };
  const tmplPush = makeTemplate("Push Foundation", [
    { name: "Barbell Bench Press", reps: "5", weight: 185 },
    { name: "Overhead Press", reps: "6", weight: 95 },
    { name: "Lateral Raise", reps: "12", weight: 20 },
  ]);
  const tmplPull = makeTemplate("Pull & Rear Delt", [
    { name: "Pull-Up", reps: "6", weight: null, loadType: "bodyweight" },
    { name: "Barbell Row", reps: "8", weight: 145 },
    { name: "Barbell Curl", reps: "10", weight: 65 },
  ]);
  const tmplLower = makeTemplate("Lower & Hinge", [
    { name: "Back Squat", reps: "5", weight: 205 },
    { name: "Deadlift", reps: "5", weight: 275 },
    { name: "Standing Calves", reps: "12", weight: 100 },
  ]);
  state.settings.splitRotation = {
    templateIds: [tmplPush.id, tmplPull.id, tmplLower.id],
    lastCompletedTemplateId: tmplPull.id,
    updatedAt: now,
  };

  // Planned Workouts (Today + Future)
  const todaySupersetId = uid("superset");
  const todayPlan = makeWorkout("lb", 90, "Upper Power · Today");
  todayPlan.status = "planned";
  todayPlan.date = today;
  todayPlan.templateId = tmplPush.id;
  todayPlan.coachNotes = "Keep 1–2 reps in reserve on pressing before tomorrow's tempo.";
  const planBench = makeExercise("lb", 120, "Barbell Bench Press");
  planBench.sets = [
    makeSet("lb", { plannedReps: "8", plannedWeight: 95, loadType: "weighted", warmup: true }),
    makeSet("lb", { plannedReps: "5", plannedWeight: 185, loadType: "weighted", plannedRpe: "8" }),
    makeSet("lb", { plannedReps: "5", plannedWeight: 185, loadType: "weighted", plannedRpe: "8.5" }),
  ];
  const planRow = makeExercise("lb", 90, "Dumbbell Row");
  planRow.supersetId = todaySupersetId;
  planRow.sets = [
    makeSet("lb", { plannedReps: "10", plannedWeight: 65, loadType: "weighted", weightMode: "per_hand" }),
    makeSet("lb", { plannedReps: "10", plannedWeight: 65, loadType: "weighted", weightMode: "per_hand" }),
  ];
  const planFly = makeExercise("lb", 90, "Rear Delt Fly");
  planFly.supersetId = todaySupersetId;
  planFly.sets = [
    makeSet("lb", { plannedReps: "15", plannedWeight: 20, loadType: "weighted", weightMode: "per_hand" }),
    makeSet("lb", { plannedReps: "15", plannedWeight: 20, loadType: "weighted", weightMode: "per_hand" }),
  ];
  todayPlan.exercises = [planBench, planRow, planFly];
  todayPlan.blockOrder = todayPlan.exercises.map((e) => ({ type: "exercise", id: e.id }));

  const upcomingPlan = makeWorkout("lb", 90, "Lower Hypertrophy & Carry");
  upcomingPlan.status = "planned";
  upcomingPlan.date = dateOffset(today, 2);
  upcomingPlan.templateId = tmplLower.id;
  const upcomingSquat = makeExercise("lb", 120, "Back Squat");
  upcomingSquat.sets = [
    makeSet("lb", { plannedReps: "6", plannedWeight: 205, loadType: "weighted" }),
    makeSet("lb", { plannedReps: "6", plannedWeight: 205, loadType: "weighted" }),
  ];
  const upcomingCarry = makeCardio("ruck", "Zone 2 Carry");
  upcomingCarry.plannedDurationMin = 30;
  upcomingCarry.plannedDistanceKm = 2.5;
  upcomingPlan.exercises = [upcomingSquat];
  upcomingPlan.cardio = [upcomingCarry];
  upcomingPlan.blockOrder = [
    { type: "exercise", id: upcomingSquat.id },
    { type: "activity", id: upcomingCarry.id },
  ];

  // Completed & Skipped Workouts over the last 14 days
  const push = (date: string, bench: number, press: number, extra: CardioEntry[] = []) => {
    const pushSuperset = uid("superset");
    return strengthSession("lb", extra.length ? "Upper push + Ruck" : "Upper push", date, now, [
      {
        name: "Barbell Bench Press",
        sets: [
          workingSet("lb", "8", bench - 40, "weighted", { warmup: true }),
          workingSet("lb", "6", bench, "weighted", { rpe: "7.5" }),
          workingSet("lb", "5", bench + 10, "weighted", { rpe: "8" }),
          workingSet("lb", "5", bench + 10, "weighted", { rpe: "8.5" }),
        ],
      },
      { name: "Overhead Press", supersetId: pushSuperset, sets: [workingSet("lb", "8", press), workingSet("lb", "6", press + 5), workingSet("lb", "6", press + 5)] },
      { name: "Lateral Raise", supersetId: pushSuperset, sets: [workingSet("lb", "12", 15, "weighted", { weightMode: "per_hand" }), workingSet("lb", "12", 15, "weighted", { weightMode: "per_hand" }), workingSet("lb", "10", 20, "weighted", { weightMode: "per_hand" })] },
      { name: "Triceps Pushdown", sets: [workingSet("lb", "12", 40), workingSet("lb", "10", 50), workingSet("lb", "10", 50)] },
    ], extra);
  };

  // Busy-gym swapped row in Upper pull (day 2)
  const pull = strengthSession("lb", "Upper pull", dateBefore(today, 2), now, [
    { name: "Pull-Up", sets: [workingSet("lb", "6", null, "bodyweight"), workingSet("lb", "5", null, "bodyweight"), workingSet("lb", "5", null, "bodyweight"), workingSet("lb", "4", null, "bodyweight")] },
    {
      name: "Barbell Row",
      sets: [
        makeSet("lb", { plannedReps: "8", plannedWeight: 135, loadType: "weighted", skipped: true }),
        makeSet("lb", { plannedReps: "8", plannedWeight: 135, loadType: "weighted", skipped: true }),
      ],
    },
    {
      name: "Chest-Supported Row",
      substitutedFor: "Barbell Row",
      substitutionReason: "gym_busy",
      sets: [workingSet("lb", "8", 135), workingSet("lb", "8", 145), workingSet("lb", "8", 145)],
    },
    { name: "Rear Delt Fly", sets: [workingSet("lb", "15", 15, "weighted", { weightMode: "per_hand" }), workingSet("lb", "12", 20, "weighted", { weightMode: "per_hand" }), workingSet("lb", "12", 20, "weighted", { weightMode: "per_hand" })] },
    { name: "Barbell Curl", sets: [workingSet("lb", "10", 55), workingSet("lb", "8", 65), workingSet("lb", "8", 65)] },
  ]);

  const lower = (date: string, squat: number, deadlift: number) => strengthSession("lb", "Lower body", date, now, [
    { name: "Back Squat", sets: [workingSet("lb", "8", squat - 50, "weighted", { warmup: true }), workingSet("lb", "6", squat), workingSet("lb", "5", squat + 10), workingSet("lb", "5", squat + 10)] },
    { name: "Deadlift", sets: [workingSet("lb", "5", deadlift - 20), workingSet("lb", "5", deadlift), workingSet("lb", "3", deadlift + 20, "weighted", { rpe: "8.5" })] },
    { name: "Romanian Deadlift", sets: [workingSet("lb", "8", squat - 40), workingSet("lb", "8", squat - 30), workingSet("lb", "6", squat - 20)] },
    { name: "Standing Calves", sets: [workingSet("lb", "12", 80), workingSet("lb", "10", 100)] },
    { name: "Plank", sets: [workingSet("lb", "45 sec", null, "bodyweight"), workingSet("lb", "45 sec", null, "bodyweight")] },
  ]);

  const tempoRun = run("Tempo interval run", 4.8, 24, "Moderate", "7", "4 x (2 min run / 1 min walk)");
  tempoRun.coachNotes = "Keep recovery jogs easy so the 2 min reps stay crisp.";
  const parsedTempo = parsePlanTextToSegments("4 x (2 min run / 1 min walk)");
  if (parsedTempo) {
    tempoRun.segments = parsedTempo.map((segment) => ({ ...segment, status: "completed" as const }));
  }

  const ruck = makeCardio("ruck", "Loaded walk");
  ruck.completed = true;
  ruck.actualDistanceKm = 4.6;
  ruck.plannedDistanceKm = 4.5;
  ruck.actualDurationMin = 58;
  ruck.plannedDurationMin = 55;
  ruck.ruckLoad = 25;
  ruck.ruckLoadUnit = "lb";
  ruck.pace = pace(4.6, 58);
  ruck.intensity = "Steady";
  ruck.effort = "6";

  const circuit = makeCardio("circuit", "Conditioning circuit");
  circuit.completed = true;
  circuit.roundsDone = 4;
  circuit.actualDurationMin = 16;
  circuit.plannedDurationMin = 16;
  circuit.effort = "7";
  circuit.intervals = "4 rounds: 10 KB swings · 10 push-ups · 200 m row";

  const mobility = makeCardio("mobility", "Recovery mobility");
  mobility.completed = true;
  mobility.actualDurationMin = 18;
  mobility.plannedDurationMin = 20;
  mobility.mobilityMoves = [
    { id: uid("move"), name: "90/90 hip switches", prescription: "2 × 8/side" },
    { id: uid("move"), name: "Thoracic open-book", prescription: "2 × 6/side" },
    { id: uid("move"), name: "Ankle dorsiflexion rocks", prescription: "2 × 10/side" },
  ];
  mobility.notes = "Hips, t-spine, and easy breathing.";

  const sled = makeCardio("force", "Heavy Sled Push");
  sled.completed = true;
  sled.effortLoadUnit = "lb";
  sled.effortRestSec = 90;
  sled.efforts = [
    { id: uid("effort"), plannedDistanceM: 20, actualDistanceM: 20, plannedLoad: 90, actualLoad: 90, plannedDurationSec: 12, actualDurationSec: 12, completed: true },
    { id: uid("effort"), plannedDistanceM: 20, actualDistanceM: 20, plannedLoad: 110, actualLoad: 110, plannedDurationSec: 13, actualDurationSec: 13, completed: true },
  ];

  // Completed HYROX session (day 9)
  const hyroxSession = makeHyroxWorkout("men_open", undefined, "Main track");
  hyroxSession.date = dateBefore(today, 9);
  hyroxSession.status = "completed";
  hyroxSession.startedAt = now;
  hyroxSession.completedAt = now;
  hyroxSession.updatedAt = now;
  hyroxSession.hyrox = {
    ...hyroxSession.hyrox!,
    started: true,
    segments: hyroxSession.hyrox!.segments.map((seg, idx) => ({
      ...seg,
      splitMs: seg.kind === "run" ? 265_000 + idx * 1_500 : 145_000 + idx * 4_000,
    })),
  };
  hyroxSession.cardio = hyroxSession.cardio.map((cardioItem, idx) => {
    const splitMs = hyroxSession.hyrox!.segments[idx]?.splitMs ?? 180_000;
    const seg = hyroxSession.hyrox!.segments[idx];
    return {
      ...cardioItem,
      completed: true,
      actualDurationMin: Number((splitMs / 60000).toFixed(4)),
      actualDistanceKm: seg?.distanceM ? seg.distanceM / 1000 : null,
      updatedAt: now,
    };
  });

  // Skipped conditioning day (day 7)
  const skippedWorkout = makeWorkout("lb", 0, "Mid-week conditioning");
  skippedWorkout.date = dateBefore(today, 7);
  skippedWorkout.status = "skipped";
  skippedWorkout.skippedAt = now;
  skippedWorkout.skipReason = "Travel day — rested before squat block";
  skippedWorkout.updatedAt = now;
  const skippedRun = makeCardio("run", "Fartlek run");
  skippedRun.plannedDurationMin = 30;
  skippedRun.skipped = true;
  skippedWorkout.cardio = [skippedRun];
  skippedWorkout.blockOrder = [{ type: "activity", id: skippedRun.id }];

  const earlyBench = strengthSession("lb", "Bench", dateBefore(today, 11), now, [
    { name: "Barbell Bench Press", sets: [workingSet("lb", "5", 125), workingSet("lb", "5", 135), workingSet("lb", "5", 145)] },
  ]);
  const laterBench = strengthSession("lb", "Bench", dateBefore(today, 3), now, [
    { name: "Barbell Bench Press", sets: [workingSet("lb", "5", 155), workingSet("lb", "5", 175), workingSet("lb", "5", 185, "weighted", { rpe: "9" })] },
  ]);

  state.workouts = [
    todayPlan,
    upcomingPlan,
    tmplPush,
    tmplPull,
    tmplLower,
    activitySession("Tempo interval run", dateBefore(today, 1), now, tempoRun),
    pull,
    laterBench,
    lower(dateBefore(today, 4), 185, 255),
    activitySession("Easy run + Circuit", dateBefore(today, 5), now, [run("Easy run", easyDistance, easyMinutes, "Easy", "4"), circuit]),
    push(dateBefore(today, 6), 155, 75, [ruck]),
    skippedWorkout,
    activitySession("Recovery & Sled", dateBefore(today, 8), now, [mobility, sled]),
    hyroxSession,
    lower(dateBefore(today, 10), 175, 225),
    earlyBench,
    push(dateBefore(today, 12), 115, 65),
    activitySession("Long run", dateBefore(today, 13), now, run("Long run", 10.4, 67, "Easy", "6")),
  ];

  state.bodyweightEntries = [
    { id: uid("bodyweight"), date: dateBefore(today, 2), weight: 181, unit: "lb", updatedAt: now },
    { id: uid("bodyweight"), date: dateBefore(today, 5), weight: 181.6, unit: "lb", updatedAt: now },
    { id: uid("bodyweight"), date: dateBefore(today, 9), weight: 182, unit: "lb", updatedAt: now },
    { id: uid("bodyweight"), date: dateBefore(today, 12), weight: 183, unit: "lb", updatedAt: now },
  ];
  state.waistEntries = [
    { id: uid("waist"), date: dateBefore(today, 3), cm: 83.2, updatedAt: now },
    { id: uid("waist"), date: dateBefore(today, 10), cm: 84, updatedAt: now },
  ];
  state.benchmarks = [
    {
      id: uid("benchmark"),
      name: "5K Run",
      protocol: "Flat road time trial",
      result: "25:42",
      testedOn: dateBefore(today, 12),
      attempts: [{ id: uid("attempt"), date: dateBefore(today, 12), result: "25:42", protocol: "Flat road time trial", updatedAt: now }],
      retestDays: 42,
      updatedAt: now,
    },
    {
      id: uid("benchmark"),
      name: "Weighted Pull-up",
      protocol: "Full dead hang · +35 lb",
      result: "5 reps",
      testedOn: dateBefore(today, 6),
      attempts: [{ id: uid("attempt"), date: dateBefore(today, 6), result: "5 reps", protocol: "Full dead hang · +35 lb", updatedAt: now }],
      retestDays: 28,
      updatedAt: now,
    },
  ];
  state.scheduleContext = {
    events: [{ id: uid("event"), date: dateOffset(today, 10), label: "Spring 10K Tune-up", updatedAt: now }],
    phases: [{ id: uid("phase"), start: dateBefore(today, 14), end: dateOffset(today, 14), label: "Base Strength + Engine Block", updatedAt: now }],
  };
  return state;
}

/** Demo edits stay on the sample. The real log is returned unchanged. */
export function projectDemoUpdate(real: TrainingState, demo: TrainingState | null, update: TrainingState | ((current: TrainingState) => TrainingState)) {
  if (!demo) {
    const next = typeof update === "function" ? update(real) : update;
    return { real: next, demo: null as TrainingState | null };
  }
  const next = typeof update === "function" ? update(demo) : update;
  return { real, demo: next };
}
