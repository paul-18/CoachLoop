import { parsePlanTextToSegments } from "./activity-segments";
import { gymText } from "./gyms";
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

/** A session on that day, from half past five, taking as long as it would. */
function finishedOn(workout: WorkoutSession, date: string, minutes: number): WorkoutSession {
  const start = new Date(`${date}T17:30:00`), end = new Date(start.getTime() + minutes * 60_000).toISOString();
  return Object.assign(workout, { date, status: "completed" as const, startedAt: start.toISOString(), completedAt: end, updatedAt: end });
}

function strengthSession(
  unit: Unit,
  name: string,
  date: string,
  exercises: Array<{ name: string; sets: TrainingSet[]; supersetId?: string; substitutedFor?: string; substitutionReason?: "gym_busy" | "plan_change"; coachNotes?: string }>,
  extraCardio: CardioEntry[] = [],
  sessionRpe = "8",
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
  const sets = blocks.reduce((sum, exercise) => sum + exercise.sets.length, 0);
  const workout = finishedOn(makeWorkout(unit, 120, name), date, sets * 3 + 8 + extraCardio.reduce((sum, activity) => sum + (activity.actualDurationMin ?? 0), 0));
  workout.sessionRpe = sessionRpe;
  workout.exercises = blocks;
  workout.cardio = extraCardio;
  workout.blockOrder = [
    ...blocks.map((exercise) => ({ type: "exercise" as const, id: exercise.id })),
    ...extraCardio.map((activity) => ({ type: "activity" as const, id: activity.id })),
  ];
  return workout;
}

function activitySession(name: string, date: string, activities: CardioEntry | CardioEntry[]): WorkoutSession {
  const cardio = Array.isArray(activities) ? activities : [activities];
  const workout = finishedOn(makeWorkout("lb", 0, name), date, cardio.reduce((sum, activity) => sum + (activity.actualDurationMin ?? 10), 0) + 5);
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

/** Six weeks of a believable log, relative to the day the demo is opened: about five sessions a week, one easier week, one skipped day,
 * and slow, steady progress. Kept strictly in memory. */
export function buildDemoState(today = localDate()): TrainingState {
  const now = new Date().toISOString();
  const state = defaultState();

  const cityGym = uid("gym");
  state.goals = ["Bench press 225 lb", "10 pull-ups in a row", "Run a 5K under 25 minutes", "Run 10 km without stopping"];
  state.goalsUpdatedAt = now;
  state.coachProfile = "Demo profile for a hybrid lifter who also runs, rucks, and trains circuits. This is not your profile.";
  state.coachProfileUpdatedAt = now;
  const cityGymHas = "Barbells, racks, cables, dumbbells to 100 lb, sled, rower";
  state.settings = {
    ...state.settings,
    welcomeChoice: "starter",
    quickLogActivities: ["run", "bike", "circuit", "yoga"],
    weeklyCards: ["strength", "run", "ruck", "circuit"],
    progressSections: ["weekly", "coverage", "balance", "bodyweight", "trends", "benchmarks", "activities", "waist", "monthly", "calendar"],
    coachingPromptDismissed: true,
    // Three days a week, so the streak holds through the easier week.
    streakGoals: [{ from: dateBefore(today, 70), days: 3 }],
    gyms: [
      { id: cityGym, name: "City gym", equipment: cityGymHas, updatedAt: now },
      { id: uid("gym"), name: "Home", equipment: "Dumbbells to 50 lb, bench, pull-up bar", updatedAt: now },
    ],
    activeGymId: cityGym,
    // A gym counts as picked only when its equipment is the one in use.
    coachCheckIn: { ...state.settings.coachCheckIn, equipment: gymText({ id: cityGym, name: "City gym", equipment: cityGymHas }) },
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
    { name: "Deadlift", reps: "5", weight: 265 },
    { name: "Standing Calf Raise", reps: "12", weight: 100 },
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

  // Completed and skipped workouts of the last six weeks. Each number is the heaviest set of that day.
  const push = (daysAgo: number, topBench: number, topPress: number, extra: CardioEntry[] = []) => {
    const pushSuperset = uid("superset"), bench = topBench - 10, press = topPress - 5;
    return strengthSession("lb", extra.length ? "Upper push + Ruck" : "Upper push", dateBefore(today, daysAgo), [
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

  const pull = (daysAgo: number, pullUps: number[], row: number, curl: number, gymBusy = false) => strengthSession("lb", "Upper pull", dateBefore(today, daysAgo), [
    { name: "Pull-Up", sets: pullUps.map((reps) => workingSet("lb", String(reps), null, "bodyweight")) },
    // The barbell was taken that day, so the row was swapped.
    ...(gymBusy ? [{ name: "Barbell Row", sets: [1, 2].map(() => makeSet("lb", { plannedReps: "8", plannedWeight: row, loadType: "weighted", skipped: true })) }] : []),
    {
      name: gymBusy ? "Chest-Supported Row" : "Barbell Row",
      ...(gymBusy ? { substitutedFor: "Barbell Row", substitutionReason: "gym_busy" as const } : {}),
      sets: [workingSet("lb", "8", row - 10), workingSet("lb", "8", row), workingSet("lb", "8", row)],
    },
    { name: "Rear Delt Fly", sets: [workingSet("lb", "15", 15, "weighted", { weightMode: "per_hand" }), workingSet("lb", "12", 20, "weighted", { weightMode: "per_hand" }), workingSet("lb", "12", 20, "weighted", { weightMode: "per_hand" })] },
    { name: "Barbell Curl", sets: [workingSet("lb", "10", curl - 10), workingSet("lb", "8", curl), workingSet("lb", "8", curl)] },
  ], [], "7.5");

  const lower = (daysAgo: number, topSquat: number, topDeadlift: number, squat = topSquat - 10, deadlift = topDeadlift - 20) => strengthSession("lb", "Lower body", dateBefore(today, daysAgo), [
    { name: "Back Squat", sets: [workingSet("lb", "8", squat - 50, "weighted", { warmup: true }), workingSet("lb", "6", squat), workingSet("lb", "5", squat + 10), workingSet("lb", "5", squat + 10)] },
    { name: "Deadlift", sets: [workingSet("lb", "5", deadlift - 20), workingSet("lb", "5", deadlift), workingSet("lb", "3", deadlift + 20, "weighted", { rpe: "8.5" })] },
    { name: "Romanian Deadlift", sets: [workingSet("lb", "8", squat - 40), workingSet("lb", "8", squat - 30), workingSet("lb", "6", squat - 20)] },
    { name: "Standing Calf Raise", sets: [workingSet("lb", "12", 80), workingSet("lb", "10", 100)] },
    { name: "Plank", sets: [workingSet("lb", "45 sec", null, "bodyweight"), workingSet("lb", "45 sec", null, "bodyweight")] },
  ], [], "8.5");

  const tempoRun = run("Tempo interval run", 4.2, 24, "Moderate", "7", "6 x (3 min run / 1 min walk)");
  tempoRun.coachNotes = "Keep recovery jogs easy so the 3 min reps stay crisp.";
  const parsedTempo = parsePlanTextToSegments("6 x (3 min run / 1 min walk)");
  if (parsedTempo) {
    tempoRun.segments = parsedTempo.map((segment) => ({ ...segment, status: "completed" as const }));
  }

  // The easier week.
  const easyRide = makeCardio("bike", "Easy ride");
  Object.assign(easyRide, { completed: true, actualDurationMin: 45, plannedDurationMin: 45, actualDistanceKm: 17.5, plannedDistanceKm: 18, intensity: "Easy", effort: "3" });
  const yoga = makeCardio("yoga", "Slow flow");
  Object.assign(yoga, { completed: true, actualDurationMin: 35, plannedDurationMin: 30, effort: "2" });
  const easierDay = strengthSession("lb", "Full body, easier week", dateBefore(today, 25), [
    { name: "Goblet Squat", sets: [workingSet("lb", "10", 50), workingSet("lb", "10", 50)] },
    { name: "Dumbbell Bench Press", sets: [workingSet("lb", "10", 45, "weighted", { weightMode: "per_hand" }), workingSet("lb", "10", 45, "weighted", { weightMode: "per_hand" })] },
    { name: "Lat Pulldown", sets: [workingSet("lb", "12", 100), workingSet("lb", "12", 100)] },
    { name: "Plank", sets: [workingSet("lb", "45 sec", null, "bodyweight")] },
  ], [], "5");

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

  // Completed HYROX session, three weeks ago
  const hyroxSession = makeHyroxWorkout("men_open", undefined, "Main track");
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
  finishedOn(hyroxSession, dateBefore(today, 21), hyroxSession.cardio.reduce((sum, activity) => sum + (activity.actualDurationMin ?? 0), 0));

  // Skipped conditioning day (day 7)
  const skippedWorkout = makeWorkout("lb", 0, "Mid-week conditioning");
  skippedWorkout.date = dateBefore(today, 7);
  skippedWorkout.status = "skipped";
  skippedWorkout.skippedAt = now;
  skippedWorkout.skipReason = "Schedule changed: travel day";
  skippedWorkout.updatedAt = now;
  const skippedRun = makeCardio("run", "Fartlek run");
  skippedRun.plannedDurationMin = 30;
  skippedRun.skipped = true;
  skippedWorkout.cardio = [skippedRun];
  skippedWorkout.blockOrder = [{ type: "activity", id: skippedRun.id }];

  state.workouts = [
    todayPlan,
    upcomingPlan,
    tmplPush,
    tmplPull,
    tmplLower,
    // This week
    activitySession("Tempo interval run", dateBefore(today, 1), tempoRun),
    pull(2, [7, 6, 5, 4], 145, 65, true),
    lower(4, 205, 275),
    activitySession("Easy run + Circuit", dateBefore(today, 5), [run("Easy run", 5.4, 34, "Easy", "4"), circuit]),
    push(6, 180, 90, [ruck]),
    skippedWorkout,
    activitySession("Recovery & Sled", dateBefore(today, 8), [mobility, sled]),
    pull(9, [6, 5, 5, 4], 140, 60),
    lower(11, 200, 270),
    push(12, 175, 85),
    activitySession("Long run", dateBefore(today, 13), run("Long run", 10.4, 67, "Easy", "6")),
    activitySession("5K time trial", dateBefore(today, 15), run("5K time trial", 5, 25.7, "Hard", "9")),
    push(16, 170, 85),
    lower(17, 195, 265),
    pull(18, [6, 5, 4, 4], 135, 60),
    hyroxSession,
    // The easier week
    activitySession("Easy ride", dateBefore(today, 23), easyRide),
    easierDay,
    activitySession("Slow flow", dateBefore(today, 27), yoga),
    // How it began
    activitySession("Easy run", dateBefore(today, 29), run("Easy run", 5, 32, "Easy", "4")),
    pull(30, [5, 5, 4, 3], 130, 55),
    lower(32, 190, 260),
    push(33, 165, 80),
    activitySession("Long run", dateBefore(today, 34), run("Long run", 8.2, 54, "Easy", "6")),
    activitySession("5K time trial", dateBefore(today, 36), run("5K time trial", 5, 26.5, "Hard", "9")),
    pull(37, [5, 4, 4, 3], 125, 55),
    lower(39, 185, 255),
    push(40, 160, 80),
    activitySession("Easy run", dateBefore(today, 41), run("Easy run", 4.6, 30, "Easy", "4")),
  ];

  state.bodyweightEntries = [[1, 181], [6, 181.4], [13, 182], [20, 182.6], [27, 183.4], [34, 183.6], [41, 184.2]].map(([daysAgo, weight]) =>
    ({ id: uid("bodyweight"), date: dateBefore(today, daysAgo!), weight: weight!, unit: "lb" as const, updatedAt: now }));
  state.waistEntries = [[3, 83.2], [17, 84], [31, 84.8]].map(([daysAgo, cm]) => ({ id: uid("waist"), date: dateBefore(today, daysAgo!), cm: cm!, updatedAt: now }));
  const testOf = (name: string, protocol: string, retestDays: number, results: Array<[number, string]>) => ({
    // Oldest first, as the app writes them.
    id: uid("benchmark"), name, protocol, result: results.at(-1)![1], testedOn: dateBefore(today, results.at(-1)![0]), retestDays, updatedAt: now,
    attempts: results.map(([daysAgo, result]) => ({ id: uid("attempt"), date: dateBefore(today, daysAgo), result, protocol, updatedAt: now })),
  });
  state.benchmarks = [
    testOf("5K Run", "Flat road time trial", 42, [[36, "26:30"], [15, "25:42"]]),
    testOf("Push-ups", "One set, no rest", 28, [[36, "32 reps"], [8, "38 reps"]]),
  ];
  state.scheduleContext = {
    events: [{ id: uid("event"), date: dateOffset(today, 24), label: "10K race", updatedAt: now }],
    phases: [{ id: uid("phase"), start: dateBefore(today, 21), end: dateOffset(today, 24), label: "Strength + 10K build", updatedAt: now }],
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
