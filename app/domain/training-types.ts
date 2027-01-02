import type { ColorTheme, MuscleColor, WeeklyCard, ProgressSection, LiftsSection } from "./display-preferences";
import type { HyroxSession } from "./hyrox";
export type Unit = "lb" | "kg";
export type LoadType = "weighted" | "bodyweight" | "unrecorded";
/** "assisted" is help from a machine or band: it takes weight off you, so it is never lifted weight. */
export type WeightMode = "total" | "per_hand" | "added" | "assisted";
export type WorkoutBlockType = "exercise" | "activity";

export interface MobilityMove {
  id: string;
  name: string;
  prescription: string;
  updatedAt?: string;
}

export type WorkoutStatus = "planned" | "active" | "completed" | "skipped";

export interface CoachCheckIn {
  /** The local date this readiness snapshot belongs to; stale values must not carry into a new day. */
  date: string;
  energy: string;
  sleep: string;
  soreness: string;
  restrictions: string;
  schedule: string;
  /** Remembered across days for QoL #12 so equipment and time don't need re-typing. */
  equipment?: string;
  timeAvailable?: string;
}

export const currentCoachCheckIn = (checkIn: CoachCheckIn, today = localDate()): CoachCheckIn =>
  checkIn.date === today
    ? checkIn
    : { ...checkIn, energy: "", sleep: "", soreness: "", restrictions: "", schedule: "", equipment: checkIn.equipment ?? "", timeAvailable: checkIn.timeAvailable ?? "" };

export interface TrainingSet {
  skipped?: boolean;
  id: string;
  plannedReps: string;
  plannedWeight: number | null;
  plannedRpe: string;
  plannedRir: string;
  actualReps: string;
  actualWeight: number | null;
  loadType: LoadType;
  weightMode: WeightMode;
  unit: Unit;
  rpe: string;
  rir: string;
  completed: boolean;
  completedAsPlanned: boolean;
  warmup: boolean;
  failure?: boolean;
  dropSet?: boolean;
  /** What the plan asked for. `failure` and `dropSet` hold what was done. */
  plannedFailure?: boolean;
  plannedDropSet?: boolean;
  notes: string;
  updatedAt: string;
}

export interface ExerciseBlock {
  substitutedFor?: string;
  substitutedForId?: string;
  substitutionReason?: "gym_busy" | "plan_change";
  supersetId?: string;
  id: string;
  name: string;
  restSec: number;
  notes: string;
  coachNotes: string;
  sets: TrainingSet[];
  deletedSetIds?: string[];
  updatedAt: string;
}

export interface ActivityEffort {
  id: string;
  plannedDistanceM: number | null;
  actualDistanceM: number | null;
  plannedDurationSec: number | null;
  actualDurationSec: number | null;
  plannedLoad: number | null;
  actualLoad: number | null;
  /** Resistance setting on a wheeled sled such as a Tank M4. Absent on ordinary sleds. */
  plannedLevel?: number | null;
  actualLevel?: number | null;
  completed: boolean;
  updatedAt?: string;
}

export type PartStatus = "completed" | "modified" | "skipped" | "unknown";
export interface ActivitySegment {
  id: string;
  kind: "run" | "walk" | "rest" | "other";
  /** Optional human label ("Tempo", "Freestyle", "Push-ups x15"). Display text only; never parsed. Must not contain | or newlines (enforced in UI + v110 parser). */
  label?: string;
  plannedDurationSec?: number | null;
  actualDurationSec?: number | null;
  plannedDistanceM?: number | null;
  actualDistanceM?: number | null;
  status: PartStatus;
  groupId?: string;
  iteration?: number;
  updatedAt?: string;
}

export interface CardioEntry {
  id: string;
  /** The selected external activity already attached to this entry. */
  externalSourceId?: string;
  name: string;
  activityType:
    | "run"
    | "swim"
    | "water_polo"
    | "bike"
    | "row"
    | "walk"
    | "hike"
    | "ruck"
    | "mobility"
    | "circuit"
    | "force"
    | "soccer"
    | "grappling"
    | "yoga"
    | "other";
  loggingStyle?: "single" | "routine" | "efforts";
  efforts?: ActivityEffort[];
  segments?: ActivitySegment[];
  deletedEffortIds?: string[];
  deletedSegmentIds?: string[];
  deletedMobilityMoveIds?: string[];
  /** v111, segment-free routine circuits only: how many rounds the user tapped Done for. Optional, so old-shape activities load unchanged and older builds ignore it (activity schemas passthrough unknown fields). Never bumps evidenceVersion. */
  roundsDone?: number;
  /** How long each round was, in minutes. */
  roundMinutes?: number;
  /** Reps done after the last full round of an AMRAP. */
  extraReps?: number;
  /** Done or not done, with no numbers to fill in. */
  tickOnly?: boolean;
  effortRestSec?: number;
  effortLoadUnit?: Unit;
  plannedDurationMin: number | null;
  actualDurationMin: number | null;
  plannedDistanceKm: number | null;
  actualDistanceKm: number | null;
  ruckLoad: number | null;
  ruckLoadUnit: Unit;
  averageHr: number | null;
  elevationM: number | null;
  speedKmh?: number | null;
  pace: string;
  intensity: string;
  intervals: string;
  mobilityMoves: MobilityMove[];
  effort: string;
  notes: string;
  coachNotes: string;
  completed: boolean;
  completedAsPlanned: boolean;
  skipped?: boolean;
  updatedAt: string;
}

export interface WorkoutSession {
  hyrox?: HyroxSession;
  id: string;
  name: string;
  date: string;
  /** The timezone in which the training date was intentionally recorded. */
  timezone: string;
  createdAt: string;
  startedAt: string | null;
  completedAt: string | null;
  skippedAt: string | null;
  skipReason: string;
  status: WorkoutStatus;
  exercises: ExerciseBlock[];
  cardio: CardioEntry[];
  deletedExerciseIds?: string[];
  deletedActivityIds?: string[];
  blockOrder: Array<{ type: WorkoutBlockType; id: string }>;
  notes: string;
  /** Optional session-level cue from an AI coach import; distinct from athlete personal notes. */
  coachNotes?: string;
  sessionRpe: string;
  source: "manual" | "fitlog" | "repeat" | "history";
  importWarnings?: string[];
  /** Used only to warn before importing the same FITLOG block twice. */
  importFingerprint?: string;
  originKey?: string;
  /** True only for the untouched example plan created by Start with an example. */
  starterSeed?: boolean;
  /** True when saved in the reusable workout template library on Today. */
  isTemplate?: boolean;
  /** Template ID that spawned this workout, if any, used to advance split rotation on finish. */
  templateId?: string;
  /** True when activated from a saved planned workout so Discard can return it to the queue (F-1). */
  startedFromPlan?: boolean;
  /** Original planned calendar date saved when starting a plan (F-1). */
  originPlannedDate?: string;
  /** Block IDs present when a planned workout was started, so Discard can prune ad-hoc additions (F-3). */
  originBlockIds?: string[];
  /** The plan as it was when it was started, so what was taken out during the workout comes back with "Return to planned". */
  originPlan?: Pick<WorkoutSession, "exercises" | "cardio" | "blockOrder">;
  updatedAt?: string;
}

export interface BodyweightEntry {
  id: string;
  /** An explicit local calendar date; it is never derived from a UTC timestamp. */
  date: string;
  weight: number;
  unit: Unit;
  updatedAt: string;
}

export type CoverageMuscle =
  | "Chest" | "Lats" | "Upper back" | "Front delts" | "Side delts" | "Rear delts"
  | "Biceps" | "Triceps" | "Forearms" | "Abs" | "Quads" | "Hamstrings" | "Glutes" | "Calves";

export interface ExerciseMuscleTarget {
  primary: CoverageMuscle[];
  secondary?: CoverageMuscle[];
  updatedAt?: string;
  deletedAt?: string;
}

export const QUICK_LOG_OPTIONS = [
  { type: "run", label: "Run" }, { type: "walk", label: "Walk" }, { type: "hike", label: "Hike" },
  { type: "swim", label: "Swim" }, { type: "bike", label: "Bike" }, { type: "row", label: "Row" },
  { type: "ruck", label: "Ruck" }, { type: "circuit", label: "Circuit" }, { type: "force", label: "FORCE" },
  { type: "soccer", label: "Soccer" }, { type: "grappling", label: "Grappling" }, { type: "yoga", label: "Yoga" },
  { type: "water_polo", label: "Water polo" }, { type: "mobility", label: "Mobility" },
] as const;
export type QuickLogActivityType = (typeof QUICK_LOG_OPTIONS)[number]["type"];
/** Everything with its own button. CrossFit is a circuit with a format. */
export type QuickLogButton = QuickLogActivityType | "crossfit";
export const STARTER_QUICK_LOG_ACTIVITIES: QuickLogActivityType[] = ["run", "bike", "circuit", "yoga"];
export const DEFAULT_QUICK_LOG_ACTIVITIES: QuickLogActivityType[] = QUICK_LOG_OPTIONS.map(option => option.type);

export type SplitRotation = {
  templateIds: string[];
  lastCompletedTemplateId?: string | null;
  updatedAt?: string;
};

export const MUSCLE_TARGETS = ["fewer", "usual", "more", "off"] as const;
export type MuscleTarget = (typeof MUSCLE_TARGETS)[number];

/** One date to compare everything with, such as the day after a test. */
export interface StartLine {
  /** Local date, today or earlier. */
  date: string;
  /** Only when typed by hand. Otherwise the trend on that date is used. */
  weight?: { value: number; unit: Unit };
  goalWeight?: { value: number; unit: Unit };
}

export interface AppSettings {
  startLine?: StartLine;
  /** The "Since" card is turned off in Modify Progress. Missing means shown. */
  hideStartLineCard?: boolean;
  colorTheme?: ColorTheme;
  restTimerSound?: boolean;
  restTimerVisualCue?: boolean;
  splitRotation?: SplitRotation;
  /** Training days a week needed for the streak, each from the Monday it was chosen. Earlier weeks keep their own goal. */
  streakGoals?: { from: string; days: number }[];
  /** The last streak message that was tapped away on Today. */
  streakNoteSeen?: string;
  weeklyCards?: WeeklyCard[];
  progressSections?: ProgressSection[];
  /** The order of the cards on the Lifts page. Missing means the usual order. */
  liftsOrder?: LiftsSection[];
  bodyDiagram?: "male" | "female";
  /** Colors of the muscles on the body picture. Missing or "theme" follows the app accent. */
  muscleColor?: MuscleColor;
  /** Weekly hard sets per muscle to aim for. Missing means the usual 10 to 20. */
  muscleTarget?: MuscleTarget;
  exerciseIconStyle?: "light" | "dark";
  quickLogActivities?: QuickLogButton[];
  /** Buttons taken out of the list. Set as soon as someone pins or hides one. */
  hiddenActivities?: QuickLogButton[];
  /** Places you train and what each one has. The one in use fills in Equipment for the summary. */
  gyms?: SavedGym[];
  /** Removed gyms, so an older backup does not bring them back. */
  deletedGyms?: { id: string; at: string }[];
  activeGymId?: string | null;
  showHyroxOnToday?: boolean;
  defaultUnit: Unit;
  defaultRestSec: number;
  barWeightLb: number;
  barWeightKg: number;
  defaultWeightStepLb?: number;
  defaultWeightStepKg?: number;
  lastBackupAt: string | null;
  backupReminderSnoozedUntil?: string | null;
  coachCheckIn: CoachCheckIn;
  lastCoachBriefAt: string | null;
  welcomeChoice?: "starter" | "blank";
  /** Shown once after the first real completed workout, then dismissed for good. */
  firstWorkoutNote?: "show" | "dismissed";
  /** The Today coaching prompt was opened once. The profile itself may still be empty. */
  coachingPromptDismissed?: boolean;
}

export interface FieldConflict {
  id: string;
  recordId: string;
  fieldPath: string;
  base: unknown;
  remoteValue: unknown;
  raisingDeviceId: string;
  raisingDeviceValue: unknown;
  createdAt: string;
}

export type ExerciseTrackingType =
  | "weight_reps"
  | "bodyweight_optional_load"
  | "bodyweight_reps"
  | "bodyweight_optional_load_time"
  | "weight_distance_time"
  | "distance_time"
  | "time";

export interface SavedGym { id: string; name: string; equipment: string; /** Anything the AI should know about this place. */ notes?: string; updatedAt?: string }

export interface CustomExerciseEntry {
  id: string;
  name: string;
  category: string;
  trackingType: ExerciseTrackingType;
  svgSlug?: string | null;
  /** Done or not done, with no numbers to fill in. */
  tickOnly?: boolean;
  updatedAt: string;
  deletedAt?: string;
}

export interface WaistEntry { id: string; date: string; cm: number; updatedAt: string; deletedAt?: string; }
/** Physical stress outside workouts, for the coach only. */
export interface TrainingContextEntry { id: string; start: string; end: string; categories: string[]; hours?: number; note: string; updatedAt: string; deletedAt?: string; }
/** A week to freeze (any day in it), or days off from one date to another. Neither is a workout. */
export interface StreakBreak { id: string; kind: "freeze" | "rest" | "sick" | "away"; start: string; end: string; updatedAt: string; deletedAt?: string; }
export interface LoadIncrement { value: number; updatedAt: string; }
export interface PinnedBenchmark {
  id: string;
  name: string;
  protocol: string;
  result: string;
  testedOn: string | null;
  attempts?: { id: string; date: string; result: string; protocol: string; updatedAt: string }[];
  deletedAttemptIds?: string[];
  retestDays: number | null;
  updatedAt: string;
  deletedAt?: string;
}

export interface TrainingState {
  evidenceVersion?: 2;
  pendingConflicts?: FieldConflict[];
  resolvedConflictIds?: string[];
  waistEntries?: WaistEntry[];
  loadIncrements?: Record<string, LoadIncrement>;
  version: 1;
  workouts: WorkoutSession[];
  bodyweightEntries: BodyweightEntry[];
  deletedBodyweightIds?: string[];
  customExercises?: CustomExerciseEntry[];
  trainingContext?: TrainingContextEntry[];
  /** Pauses and planned freezes for the weekly streak. Missing means none. */
  streakBreaks?: StreakBreak[];
  benchmarks?: PinnedBenchmark[];
  deletedWorkoutIds: string[];
  activeWorkoutId: string | null;
  goals: string[];
  /** Section-level timestamps keep simple preference edits deterministic across devices. */
  goalsUpdatedAt: string;
  coachProfile: string;
  coachProfileUpdatedAt: string;
  exerciseAliases: Record<string, string>;
  exerciseAliasesUpdatedAt?: string;
  exerciseMuscleOverrides: Record<string, ExerciseMuscleTarget>;
  scheduleContext: {
    events: Array<{ id: string; date: string; label: string; updatedAt?: string; deletedAt?: string }>;
    phases: Array<{ id: string; start: string; end: string; label: string; updatedAt?: string; deletedAt?: string }>;
  };
  settings: AppSettings;
  settingsUpdatedAt: string;
  /** When each setting was last changed; "*" stands for all the others. */
  settingsChangedAt?: Record<string, string>;
}

export interface CoachBriefSections {
  goals: boolean;
  recentTraining: boolean;
  restrictions: boolean;
  bodyweight: boolean;
  waist: boolean;
  workoutNotes: boolean;
  coachCues: boolean;
  profileAndPrs: boolean;
  futureSchedule: boolean;
}

export const DEFAULT_COACH_BRIEF_SECTIONS: CoachBriefSections = {
  goals: true,
  recentTraining: true,
  restrictions: true,
  bodyweight: true,
  waist: false,
  workoutNotes: true,
  coachCues: false,
  profileAndPrs: true,
  futureSchedule: true,
};

export interface CoachOptions {
  mode: "new" | "continue";
  days: 0 | 1 | 2 | 7 | 14 | 30 | 60;
  since?: string | null;
  /** Precise sent time used to include corrections to sessions whose training date is older than the visible cutoff. */
  sinceAt?: string | null;
  energy: string;
  sleep: string;
  soreness: string;
  timeAvailable: string;
  equipment: string;
  restrictions: string;
  schedule: string;
  request: string;
  /** Per-brief emphasis; intentionally not remembered or added to the athlete profile. */
  emphasis?: string;
  planKind?: "single" | "multi_day" | "templates";
  planCount?: number;
  planSchedule?: string;
  templateStyle?: string;
  templateDuration?: string;
  includeRecentHistory?: boolean;
  includeFitlogRules?: boolean;
  includeSections?: Partial<CoachBriefSections>;
}

export const uid = (prefix = "id") => {
  const value =
    typeof crypto !== "undefined" && "randomUUID" in crypto
      ? crypto.randomUUID()
      : `${Date.now()}-${Math.random().toString(16).slice(2)}`;
  return `${prefix}-${value}`;
};

export const localDate = (date = new Date()) => {
  const offset = date.getTimezoneOffset();
  return new Date(date.getTime() - offset * 60_000).toISOString().slice(0, 10);
};

export const timestampMs = (value?: string | null): number => {
  if (!value) return 0;
  const parsed = Date.parse(value);
  return Number.isFinite(parsed) ? parsed : 0;
};

export const makeSet = (
  unit: Unit,
  overrides: Partial<TrainingSet> = {},
): TrainingSet => ({
  id: uid("set"),
  plannedReps: "8",
  plannedWeight: null,
  plannedRpe: "",
  plannedRir: "",
  actualReps: "",
  actualWeight: null,
  loadType: "unrecorded",
  weightMode: "total",
  unit,
  rpe: "",
  rir: "",
  completed: false,
  completedAsPlanned: false,
  warmup: false,
  notes: "",
  updatedAt: new Date().toISOString(),
  ...overrides,
});

export const makeExercise = (
  unit: Unit,
  restSec = 120,
  name = "New exercise",
  setOverrides: Partial<TrainingSet> = {},
): ExerciseBlock => ({
  id: uid("exercise"),
  name,
  restSec,
  notes: "",
  coachNotes: "",
  sets: [makeSet(unit, setOverrides), makeSet(unit, setOverrides), makeSet(unit, setOverrides)],
  updatedAt: new Date().toISOString(),
});

export const makeBlankExercise = (
  unit: Unit,
  restSec = 120,
  name = "New exercise",
): ExerciseBlock => makeExercise(unit, restSec, name, { plannedReps: "" });

export const makeCardio = (
  activityType: CardioEntry["activityType"] = "run",
  name?: string,
): CardioEntry => ({
  id: uid("cardio"),
  name:
    name ??
    ({
      run: "Run",
      swim: "Swimming",
      water_polo: "Water polo",
      bike: "Cycling",
      row: "Rowing",
      walk: "Walking",
      hike: "Hiking",
      ruck: "Ruck march",
      mobility: "Mobility",
      circuit: "Circuit",
      force: "FORCE circuit",
      soccer: "Soccer",
      grappling: "Grappling",
      yoga: "Yoga",
      other: "Custom activity",
    } satisfies Record<CardioEntry["activityType"], string>)[activityType],
  activityType,
  loggingStyle: ["mobility", "circuit", "force", "soccer", "grappling", "yoga", "water_polo"].includes(activityType) ? "routine" : activityType === "other" ? undefined : "single",
  efforts: [],
  effortRestSec: 0,
  effortLoadUnit: "lb",
  plannedDurationMin: null,
  actualDurationMin: null,
  plannedDistanceKm: null,
  actualDistanceKm: null,
  ruckLoad: null,
  ruckLoadUnit: "lb",
  averageHr: null,
  elevationM: null,
  pace: "",
  intensity: "",
  intervals: "",
  mobilityMoves: [],
  effort: "",
  notes: "",
  coachNotes: "",
  completed: false,
  completedAsPlanned: false,
  updatedAt: new Date().toISOString(),
});

export const makeWorkout = (
  unit: Unit,
  restSec: number,
  name = "Training session",
): WorkoutSession => {
  const now = new Date().toISOString();
  const exercise = makeExercise(unit, restSec);
  return {
    id: uid("workout"),
    name,
    date: localDate(),
    timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC",
    createdAt: now,
    startedAt: now,
    completedAt: null,
    skippedAt: null,
    skipReason: "",
    status: "active",
    exercises: [exercise],
    cardio: [],
    blockOrder: [{ type: "exercise", id: exercise.id }],
    notes: "",
    sessionRpe: "",
    source: "manual",
    updatedAt: now,
  };
};

export const makeBlankWorkout = (
  unit: Unit,
  restSec: number,
  name = "Training session",
): WorkoutSession => {
  const workout = makeWorkout(unit, restSec, name);
  const exercise = makeBlankExercise(unit, restSec);
  return {
    ...workout,
    exercises: [exercise],
    blockOrder: [{ type: "exercise", id: exercise.id }],
  };
};

export const defaultState = (): TrainingState => ({
  version: 1,
  evidenceVersion: 2,
  pendingConflicts: [],
  resolvedConflictIds: [],
  workouts: [],
  bodyweightEntries: [],
  benchmarks: [],
  deletedWorkoutIds: [],
  activeWorkoutId: null,
  goals: [],
  goalsUpdatedAt: "1970-01-01T00:00:00.000Z",
  coachProfile: "",
  coachProfileUpdatedAt: "1970-01-01T00:00:00.000Z",
  exerciseAliases: {
    bench: "Barbell Bench Press",
    "bench press": "Barbell Bench Press",
    "bb bench": "Barbell Bench Press",
    deads: "Barbell Deadlift",
    deadlift: "Barbell Deadlift",
    pullups: "Pull-Up",
    "pull ups": "Pull-Up",
  },
  exerciseMuscleOverrides: {},
  scheduleContext: { events: [], phases: [] },
  settings: {
    bodyDiagram: "male",
    exerciseIconStyle: "light",
    defaultUnit: "lb",
    defaultRestSec: 120,
    barWeightLb: 45,
    barWeightKg: 20,
    lastBackupAt: null,
    coachCheckIn: { date: "", energy: "", sleep: "", soreness: "", restrictions: "", schedule: "" },
    lastCoachBriefAt: null,
  },
  settingsUpdatedAt: "1970-01-01T00:00:00.000Z",
});
