import { stampSettings } from "./settings-merge";
import { z } from "zod";
import { COLOR_THEMES, MUSCLE_COLORS, type ColorTheme } from "../domain/display-preferences";
import { MUSCLE_TARGETS, type TrainingState, type WorkoutSession } from "../domain/training-types";

import { safeConflictPath } from "./conflict-path";
const finite = z.number().finite();
const nullableNumber = finite.nonnegative().nullable();
const loadNumber = finite.min(0).max(5000).nullable();
const levelNumber = finite.min(0).max(100).nullable().optional();
const durationMinNumber = finite.min(0).max(10080).nullable();
const distanceKmNumber = finite.min(0).max(1000).nullable();
const distanceMNumber = finite.min(0).max(1000000).nullable();
const durationSecNumber = finite.min(0).max(604800).nullable();
const restSecNumber = finite.min(0).max(86400);
const repsNumber = finite.min(0).max(5000).nullable();
const roundsNumber = z.number().int().min(0).max(500).optional();
const bodyweightNumber = finite.positive().max(5000);
const hrNumber = finite.min(0).max(300).nullable();
const elevationNumber = finite.min(0).max(100000).nullable();
const identifier = z.string().min(1).max(500);
const shortText = z.string().max(65536);
const noteText = z.string().max(262144);
const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine((value) => {
  const parsed = new Date(`${value}T00:00:00Z`);
  return Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
});
const unit = z.enum(["lb", "kg"]);
const loadType = z.enum(["weighted", "bodyweight", "unrecorded"]);
const weightMode = z.enum(["total", "per_hand", "added", "assisted"]);
const stringArray = z.array(shortText).max(10000);
const boundedKeys = (record: Record<string, unknown>) => Object.keys(record).length <= 2000;
const timestamp = z.string().datetime({ offset: true }).transform(value => new Date(value).toISOString());

const setSchema = z.object({
  id: identifier, plannedReps: shortText, plannedWeight: loadNumber,
  plannedRpe: shortText, plannedRir: shortText, actualReps: shortText,
  actualWeight: loadNumber, loadType, weightMode, unit,
  rpe: shortText, rir: shortText, completed: z.boolean(),
  completedAsPlanned: z.boolean(), warmup: z.boolean(), failure: z.boolean().optional(), dropSet: z.boolean().optional(), plannedFailure: z.boolean().optional(), plannedDropSet: z.boolean().optional(), notes: noteText,
  updatedAt: timestamp, skipped: z.boolean().optional(),
}).passthrough();
const exerciseSchema = z.object({
  id: identifier, name: shortText, restSec: restSecNumber, notes: noteText,
  coachNotes: noteText, sets: z.array(setSchema).max(500), deletedSetIds: stringArray.optional(),
  updatedAt: timestamp, substitutedFor: shortText.optional(), substitutedForId: identifier.optional(), substitutionReason: z.enum(["gym_busy", "plan_change"]).optional(), supersetId: identifier.optional(),
}).passthrough();
const moveSchema = z.object({ id: identifier, name: shortText, prescription: shortText, updatedAt: timestamp.optional() }).passthrough();
const effortSchema = z.object({
  id: identifier, plannedDistanceM: distanceMNumber, actualDistanceM: distanceMNumber,
  plannedDurationSec: durationSecNumber, actualDurationSec: durationSecNumber,
  plannedLoad: loadNumber, actualLoad: loadNumber, plannedLevel: levelNumber, actualLevel: levelNumber, completed: z.boolean(), updatedAt: timestamp.optional(),
}).passthrough();
const activitySegmentSchema = z.object({
  id: identifier,
  kind: z.enum(["run", "walk", "rest", "other"]),
  plannedDurationSec: durationSecNumber.optional(), actualDurationSec: durationSecNumber.optional(),
  plannedDistanceM: distanceMNumber.optional(), actualDistanceM: distanceMNumber.optional(),
  label: shortText.optional(),
  status: z.enum(["completed", "modified", "skipped", "unknown"]),
  groupId: identifier.optional(), iteration: z.number().int().min(1).max(50).optional(),
  updatedAt: timestamp.optional(),
}).passthrough().refine(segment => (segment.groupId === undefined) === (segment.iteration === undefined), "Repeated segments must include both groupId and iteration");
const activitySchema = z.object({
  id: identifier, name: shortText,
  externalSourceId: shortText.optional(),
  activityType: z.enum(["run", "swim", "water_polo", "bike", "row", "walk", "hike", "ruck", "mobility", "circuit", "force", "soccer", "grappling", "yoga", "other"]),
  loggingStyle: z.enum(["single", "routine", "efforts"]).optional(),
  efforts: z.array(effortSchema).max(500).optional(), segments: z.array(activitySegmentSchema).max(500).optional(), deletedEffortIds: stringArray.optional(), deletedSegmentIds: stringArray.optional(), deletedMobilityMoveIds: stringArray.optional(), roundsDone: roundsNumber, roundMinutes: z.number().finite().min(0).max(600).optional(), extraReps: z.number().int().min(0).max(100000).optional(), effortRestSec: restSecNumber.optional(), effortLoadUnit: unit.optional(),
  plannedDurationMin: durationMinNumber, actualDurationMin: durationMinNumber,
  plannedDistanceKm: distanceKmNumber, actualDistanceKm: distanceKmNumber,
  ruckLoad: loadNumber, ruckLoadUnit: unit, averageHr: hrNumber,
  elevationM: elevationNumber, speedKmh: finite.min(0).max(150).nullable().optional(), pace: shortText, intensity: shortText, intervals: noteText,
  mobilityMoves: z.array(moveSchema).max(200), effort: shortText, notes: noteText,
  coachNotes: noteText, completed: z.boolean(), completedAsPlanned: z.boolean(),
  skipped: z.boolean().optional(), tickOnly: z.boolean().optional(),
  updatedAt: timestamp,
}).passthrough();
const segmentSchema = z.object({
  id: identifier, kind: z.enum(["run", "station"]), name: shortText,
  distanceM: distanceMNumber, reps: repsNumber, loadKg: loadNumber,
  loadCount: finite.nonnegative(), targetM: nullableNumber, cue: noteText, splitMs: nullableNumber,
  corrected: z.boolean().optional(),
}).passthrough();
const hyroxSchema = z.object({
  version: z.literal(1), division: z.enum(["men_open", "women_open", "men_pro", "women_pro"]),
  season: shortText, setupLabel: shortText.optional(), focused: z.boolean().optional(),
  segments: z.array(segmentSchema).max(100), runningSince: nullableNumber,
  segmentElapsedMs: finite.nonnegative(), started: z.boolean(), modified: z.boolean(),
  paused: z.boolean(), endedEarly: z.boolean(), finishedAt: finite.optional(),
}).passthrough();
const workoutSchema = z.object({
  id: identifier, name: shortText, date, timezone: shortText, createdAt: timestamp,
  startedAt: timestamp.nullable(), completedAt: timestamp.nullable(),
  skippedAt: timestamp.nullable(), skipReason: noteText,
  status: z.enum(["planned", "active", "completed", "skipped"]),
  exercises: z.array(exerciseSchema).max(200), cardio: z.array(activitySchema).max(200),
  deletedExerciseIds: stringArray.optional(), deletedActivityIds: stringArray.optional(),
  blockOrder: z.array(z.object({ type: z.enum(["exercise", "activity"]), id: identifier })).max(400),
  notes: noteText, coachNotes: z.string().max(10000).optional(), sessionRpe: shortText,
  source: z.enum(["manual", "fitlog", "repeat", "history"]),
  importWarnings: z.array(noteText).max(200).optional(), importFingerprint: shortText.optional(),
  originKey: shortText.optional(), starterSeed: z.boolean().optional(), isTemplate: z.boolean().optional(), templateId: identifier.optional(), startedFromPlan: z.boolean().optional(), originPlannedDate: date.optional(), originBlockIds: stringArray.optional(), originPlan: z.object({ exercises: z.array(exerciseSchema).max(200), cardio: z.array(activitySchema).max(200), blockOrder: z.array(z.object({ type: z.enum(["exercise", "activity"]), id: identifier })).max(400) }).optional(), updatedAt: timestamp.optional(), hyrox: hyroxSchema.optional(),
}).passthrough();
const checkInSchema = z.object({ date: shortText, energy: shortText, sleep: shortText, soreness: shortText, restrictions: noteText, schedule: noteText, equipment: shortText.optional(), timeAvailable: shortText.optional() });
/** Saving refuses data nested deeper than this, so a backup with it must be refused while it is reviewed. */
const MAX_FREEZE_DEPTH = 64;
function nestedWithin(root: unknown, most: number): boolean {
  let level = [root];
  for (let depth = 0; level.length; depth += 1) {
    if (depth > most) return false;
    level = level.flatMap((value) => value && typeof value === "object" ? Object.values(value).filter((child) => child && typeof child === "object") : []);
  }
  return true;
}
// A conflict's values sit three levels inside the log.
const conflictValue = z.unknown().refine((value) => nestedWithin(value, MAX_FREEZE_DEPTH - 3), "nested too deeply");
const conflictSchema = z.object({
  id: identifier, recordId: identifier, fieldPath: z.string().min(1).max(500).refine(safeConflictPath),
  base: conflictValue, remoteValue: conflictValue, raisingDeviceId: identifier,
  raisingDeviceValue: conflictValue, createdAt: timestamp,
});

/** The complete schema used at the cloud boundary and after legacy migration. */
export const storedStateBoundary = z.object({
  version: z.literal(1), evidenceVersion: z.literal(2).optional(), workouts: z.array(workoutSchema).max(5000),
  bodyweightEntries: z.array(z.object({ id: identifier, date, weight: bodyweightNumber, unit, updatedAt: timestamp })).max(5000),
  deletedBodyweightIds: stringArray.optional(),
  customExercises: z.array(z.object({
    id: identifier,
    name: shortText,
    category: shortText,
    trackingType: z.enum([
      "weight_reps",
      "bodyweight_optional_load",
      "bodyweight_reps",
      "bodyweight_optional_load_time",
      "weight_distance_time",
      "distance_time",
      "time",
    ]),
    svgSlug: shortText.nullable().optional(), tickOnly: z.boolean().optional(),
    updatedAt: timestamp,
    deletedAt: timestamp.optional(),
  }).passthrough()).max(500).optional(),
  benchmarks: z.array(z.object({ id: identifier, name: shortText.min(1), protocol: shortText, result: shortText, testedOn: date.nullable(), attempts: z.array(z.object({ id: identifier, date, result: shortText.min(1), protocol: shortText, updatedAt: timestamp })).max(500).optional(), deletedAttemptIds: stringArray.optional(), retestDays: finite.int().min(7).max(365).nullable(), updatedAt: timestamp, deletedAt: timestamp.optional() })).max(500).optional(),
  waistEntries: z.array(z.object({ id: identifier, date, cm: finite.positive().max(500), updatedAt: timestamp, deletedAt: timestamp.optional() })).max(5000).optional(),
  streakBreaks: z.array(z.object({ id: identifier, kind: z.enum(["freeze", "rest", "sick", "away"]), start: date, end: date, updatedAt: timestamp, deletedAt: timestamp.optional() }).passthrough().refine((item) => item.start <= item.end, "A pause must end on or after the day it starts")).max(2000).optional(),
  trainingContext: z.array(z.object({ id: identifier, start: date, end: date, categories: z.array(shortText).max(20), hours: finite.positive().max(2000).optional(), note: noteText, updatedAt: timestamp, deletedAt: timestamp.optional() }).passthrough()).max(2000).optional(),
  loadIncrements: z.record(shortText, z.object({ value: finite.nonnegative().max(1000), updatedAt: timestamp })).refine(boundedKeys).optional(),
  deletedWorkoutIds: stringArray, activeWorkoutId: identifier.nullable(),
  goals: z.array(noteText).max(200), goalsUpdatedAt: timestamp, coachProfile: z.string().max(52 * 1024 * 1024), coachProfileUpdatedAt: timestamp,
  exerciseAliases: z.record(shortText, shortText).refine(boundedKeys),
  exerciseAliasesUpdatedAt: timestamp.optional(),
  exerciseMuscleOverrides: z.record(shortText, z.object({
    primary: stringArray, secondary: stringArray.optional(), updatedAt: timestamp.optional(), deletedAt: timestamp.optional(),
  })).refine(boundedKeys),
  scheduleContext: z.object({
    events: z.array(z.object({ id: identifier, date, label: shortText, updatedAt: timestamp.optional(), deletedAt: timestamp.optional() })).max(500),
    phases: z.array(z.object({ id: identifier, start: date, end: date, label: shortText, updatedAt: timestamp.optional(), deletedAt: timestamp.optional() })).max(500),
  }),
  settings: z.object({
    colorTheme: z.enum(COLOR_THEMES.map(theme => theme.id) as [ColorTheme, ...ColorTheme[]]).optional(),
    startLine: z.object({
      date,
      weight: z.object({ value: bodyweightNumber, unit }).optional(),
      goalWeight: z.object({ value: bodyweightNumber, unit }).optional(),
    }).optional(),
    hideStartLineCard: z.boolean().optional(),
    restTimerSound: z.boolean().optional(),
    restTimerVisualCue: z.boolean().optional(),
    splitRotation: z.object({
      templateIds: z.array(identifier).max(200),
      lastCompletedTemplateId: identifier.nullable().optional(),
      updatedAt: timestamp.optional(),
    }).optional(),
    streakGoals: z.array(z.object({ from: date, days: z.number().int().min(1).max(7) })).max(1000).optional(),
    streakNoteSeen: shortText.optional(),
    weeklyCards: z.array(z.enum(["strength", "run", "ruck", "water_polo", "circuit", "swim", "bike", "row", "walk", "hike", "soccer", "grappling", "yoga", "mobility", "force", "hyrox", "other"])).refine(values => new Set(values).size === values.length).optional(),
    progressSections: z.array(z.enum(["weekly", "coverage", "balance", "bodyweight", "trends", "benchmarks", "activities", "waist", "monthly", "calendar"])).refine(values => new Set(values).size === values.length).optional(),
    liftsOrder: z.array(z.enum(["trends", "balance", "coverage", "benchmarks"])).refine(values => new Set(values).size === values.length).optional(),
    bodyDiagram: z.enum(["male", "female"]).optional(),
    muscleColor: z.enum(MUSCLE_COLORS).optional(),
    muscleTarget: z.enum(MUSCLE_TARGETS).optional(),
    exerciseIconStyle: z.enum(["light", "dark"]).optional(),
    quickLogActivities: z.array(z.enum(["run", "walk", "hike", "swim", "bike", "row", "ruck", "circuit", "force", "soccer", "grappling", "yoga", "water_polo", "mobility", "crossfit"])).refine(values => new Set(values).size === values.length, "Quick log choices must be unique").optional(),
    hiddenActivities: z.array(z.enum(["run", "walk", "hike", "swim", "bike", "row", "ruck", "circuit", "force", "soccer", "grappling", "yoga", "water_polo", "mobility", "crossfit"])).refine(values => new Set(values).size === values.length, "Hidden choices must be unique").optional(),
    showHyroxOnToday: z.boolean().optional(),
    gyms: z.array(z.object({ id: identifier, name: shortText.min(1), equipment: shortText, notes: shortText.optional(), updatedAt: timestamp.optional() })).max(50).refine(values => new Set(values.map(gym => gym.id)).size === values.length, "Duplicate gym IDs").optional(),
    deletedGyms: z.array(z.object({ id: identifier, at: timestamp })).max(200).optional(),
    activeGymId: identifier.nullable().optional(),
    defaultUnit: unit, defaultRestSec: restSecNumber, barWeightLb: loadNumber.unwrap().nonnegative(), barWeightKg: loadNumber.unwrap().nonnegative(),
    defaultWeightStepLb: finite.nonnegative().max(1000).optional(), defaultWeightStepKg: finite.nonnegative().max(500).optional(),
    lastBackupAt: timestamp.nullable(), backupReminderSnoozedUntil: date.nullable().optional(),
    coachCheckIn: checkInSchema, lastCoachBriefAt: timestamp.nullable(),
    welcomeChoice: z.enum(["starter", "blank"]).optional(),
    firstWorkoutNote: z.enum(["show", "dismissed"]).optional(),
    coachingPromptDismissed: z.boolean().optional(),
  }).passthrough(),
  settingsUpdatedAt: timestamp,
  settingsChangedAt: z.record(shortText, timestamp).refine(boundedKeys).optional(),
  pendingConflicts: z.array(conflictSchema).max(500).optional(), resolvedConflictIds: stringArray.optional(),
}).passthrough();

/** Before normalization, allow missing legacy optional fields, but never malformed nesting. */
const legacyStateBoundary = z.object({
  version: z.literal(1), evidenceVersion: z.union([z.literal(1), z.literal(2)]).optional(), goals: z.array(noteText).max(200).optional(),
  workouts: z.array(z.object({
    id: identifier, date, exercises: z.array(z.object({
      id: identifier, name: shortText, sets: z.array(z.object({
        id: identifier, plannedReps: shortText, actualReps: shortText,
        plannedWeight: loadNumber, actualWeight: loadNumber,
        completed: z.boolean(), rpe: shortText, rir: shortText,
      }).passthrough()).max(500).optional(),
    }).passthrough()).max(200).optional(),
    cardio: z.array(z.object({ id: identifier }).passthrough()).max(200).optional(),
  }).passthrough()).max(5000),
}).passthrough();

export const validateLocalState = (raw: unknown): TrainingState =>
  legacyStateBoundary.parse(raw) as unknown as TrainingState;

const unique = (ids: string[], label: string) => { if (new Set(ids).size !== ids.length) throw new Error(`Duplicate ${label} IDs`); };
const disjoint = (live: string[], deleted: string[] = [], label: string) => {
    const tombstones = new Set(deleted);
    const overlap = live.find(id => tombstones.has(id));
    if (overlap) throw new Error(`${label} ${overlap}: live record is also marked deleted. Keep the original backup for recovery.`);
};
function validateWorkoutIntegrity(w: WorkoutSession) {
  disjoint(w.exercises.map(e => e.id), w.deletedExerciseIds, "Exercise");
  disjoint(w.cardio.map(a => a.id), w.deletedActivityIds, "Activity");
  unique([...w.exercises, ...w.cardio].map(b => b.id), "block");
  const blocks = new Set([...w.exercises, ...w.cardio].map(b => b.id));
  unique(w.blockOrder.map(b => b.id), "block order");
  if (w.blockOrder.some(b => !blocks.has(b.id) || !(b.type === "exercise" ? w.exercises : w.cardio).some(x => x.id === b.id))) throw new Error("Invalid workout block reference");
  for (const exercise of w.exercises) {
    disjoint(exercise.sets.map(s => s.id), exercise.deletedSetIds, "Set");
    unique(exercise.sets.map(s => s.id), "set");
    if (exercise.sets.some(s => s.completed && s.skipped)) throw new Error("A set cannot be completed and skipped");
  }
  for (const activity of w.cardio) {
    if (activity.completed && activity.skipped) throw new Error("An activity cannot be completed and skipped");
    unique((activity.efforts ?? []).map(e => e.id), "effort");
    disjoint((activity.efforts ?? []).map(e => e.id), activity.deletedEffortIds, "Effort");
    const segments = activity.segments ?? [];
    unique(segments.map(segment => segment.id), "activity segment");
    disjoint(segments.map(segment => segment.id), activity.deletedSegmentIds, "Activity segment");
    disjoint(activity.mobilityMoves.map(m => m.id), activity.deletedMobilityMoveIds, "Mobility move");
  }
}
function validateStateIntegrity(state: TrainingState) {
  unique(state.workouts.map(w => w.id), "workout");
  disjoint(state.workouts.map(w => w.id), state.deletedWorkoutIds, "Workout");
  unique(state.bodyweightEntries.map(e => e.id), "bodyweight");
  disjoint(state.bodyweightEntries.map(e => e.id), state.deletedBodyweightIds, "Bodyweight");
  unique(state.bodyweightEntries.map(e => e.date), "bodyweight date");
  unique((state.waistEntries ?? []).map(e => e.id), "waist");
  unique((state.trainingContext ?? []).map(e => e.id), "training context");
  unique((state.streakBreaks ?? []).map(e => e.id), "streak pause");
  unique((state.benchmarks ?? []).map(e => e.id), "benchmark");
  for (const b of state.benchmarks ?? []) {
    unique((b.attempts ?? []).map(a => a.id), "benchmark attempt");
    disjoint((b.attempts ?? []).map(a => a.id), b.deletedAttemptIds, "Benchmark attempt");
  }
  if (state.activeWorkoutId && !state.workouts.some(w => w.id === state.activeWorkoutId && w.status === "active")) throw new Error("Active workout reference is invalid");
}
export const validateSyncedState = (raw: unknown): TrainingState => {
  const state = storedStateBoundary.parse(raw) as TrainingState;
  validateStateIntegrity(state);
  state.workouts.forEach(validateWorkoutIntegrity);
  return state;
};

/** Only this module can admit immutable candidates to the internal save path.
 * Imported/loaded/restored data and final confirmations still use the full
 * validator. Unchanged workout objects are reused only after deep freezing. */
declare const validatedBrand: unique symbol;
export type ValidatedState = TrainingState & { readonly [validatedBrand]: true };
const admittedStates = new WeakSet<object>();
const admittedWorkouts = new WeakSet<object>();
const frozenObjects = new WeakSet<object>();
function freezeJson(root: unknown): void {
  const stack: Array<{ value: unknown; depth: number }> = [{ value: root, depth: 0 }];
  const postOrder: object[] = [];
  const visited = new WeakSet<object>();
  while (stack.length) {
    const { value, depth } = stack.pop()!;
    if (!value || typeof value !== "object" || frozenObjects.has(value) || visited.has(value)) continue;
    if (depth > MAX_FREEZE_DEPTH) throw new Error("Training data nesting depth exceeded");
    if (!Array.isArray(value) && Object.getPrototypeOf(value) !== Object.prototype && Object.getPrototypeOf(value) !== null) {
      throw new Error("Training data must contain plain records, not mutable class instances");
    }
    visited.add(value);
    postOrder.push(value);
    const children = Object.values(value);
    for (let i = 0; i < children.length; i += 1) {
      const child = children[i];
      if (child && typeof child === "object") stack.push({ value: child, depth: depth + 1 });
    }
  }
  for (let i = postOrder.length - 1; i >= 0; i -= 1) {
    Object.freeze(postOrder[i]);
    frozenObjects.add(postOrder[i]);
  }
}
function admit(state: TrainingState): ValidatedState {
  freezeJson(state);
  state.workouts.forEach(w => admittedWorkouts.add(w));
  admittedStates.add(state);
  return state as ValidatedState;
}
export function assertValidatedState(state: TrainingState): asserts state is ValidatedState {
  if (!admittedStates.has(state)) throw new Error("Internal save requires a validated immutable candidate");
}
export const validatedState = (raw: unknown): ValidatedState => admit(validateSyncedState(raw));
/** Brand an already-validated state (e.g., returned by prepareLoadedState) without a second full-history parse. */
export const admitValidatedState = (state: TrainingState): ValidatedState => admit(state);
const workoutList = z.array(z.unknown()).max(5000);
export function validateStateEdit(current: ValidatedState, candidate: TrainingState): ValidatedState {
  assertValidatedState(current);
  if (candidate === current) return current;
  // Check every non-workout section and all cross-record references on each edit.
  const state = storedStateBoundary.parse({ ...candidate, workouts: [] }) as TrainingState;
  state.workouts = workoutList.parse(candidate.workouts).map(raw => {
    if (raw && typeof raw === "object" && admittedWorkouts.has(raw)) return raw as WorkoutSession;
    const workout = workoutSchema.parse(raw) as WorkoutSession;
    validateWorkoutIntegrity(workout);
    return workout;
  });
  // The settings page changed: remember which setting, for a later merge.
  if (candidate.settings !== current.settings && state.settingsUpdatedAt !== current.settingsUpdatedAt) state.settingsChangedAt = stampSettings(current, state);
  validateStateIntegrity(state);
  return admit(state);
}
