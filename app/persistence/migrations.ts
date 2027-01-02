import { defaultState, makeCardio, makeExercise, makeSet, type TrainingSet, type TrainingState, type LoadType, type WeightMode } from "../domain/training-types";
import { validMeasurementDate } from "../domain/training-workflow";
import { normalizeExerciseMuscleOverrides } from "../domain/training-coverage";
import { normalizedBlockOrder } from "../domain/block-order";
import { migrateAcceptedEvidence } from "./training-migrations";
import { validateLocalState, validateSyncedState } from "./training-validation";
import { selectedActiveWorkout } from "../domain/workout-transitions";

const inferredLoadType = (exerciseName: string, set: TrainingSet): LoadType => {
  // Help is never lifted weight, whatever an edited backup calls it.
  if (set.weightMode === "assisted" && set.loadType !== "unrecorded") return "bodyweight";
  if (set.loadType === "weighted" || set.loadType === "bodyweight" || set.loadType === "unrecorded") return set.loadType;
  if (typeof set.actualWeight === "number" || typeof set.plannedWeight === "number") return "weighted";
  return /bodyweight|push[ -]?up|pull[ -]?up|chin[ -]?up|leg raise|plank|dead bug/i.test(exerciseName)
    ? "bodyweight"
    : "unrecorded";
};

const inferredWeightMode = (exerciseName: string, set: TrainingSet): WeightMode => {
  if (set.weightMode === "total" || set.weightMode === "per_hand" || set.weightMode === "added" || set.weightMode === "assisted") return set.weightMode;
  if (/weighted (dip|pull|chin)/i.test(exerciseName)) return "added";
  // Legacy Coach Loop entries stored one number without semantics. Preserve it as
  // a total rather than silently reinterpreting old dumbbell history as per-hand.
  return "total";
};

const dedupeByKey = <T>(items: T[], keyOf: (item: T) => string, stampOf?: (item: T) => string): T[] => {
  const byKey = new Map<string, T>();
  for (const item of items) {
    const key = keyOf(item);
    const prev = byKey.get(key);
    if (!prev) {
      byKey.set(key, item);
    } else if (stampOf && stampOf(item) >= stampOf(prev)) {
      byKey.set(key, item);
    }
  }
  return [...byKey.values()];
};

const cleanSettings = (rawSettings: TrainingState["settings"] | undefined): TrainingState["settings"] => {
  const merged = {
    ...defaultState().settings,
    ...(rawSettings ?? {}),
    coachCheckIn: {
      ...defaultState().settings.coachCheckIn,
      ...(rawSettings?.coachCheckIn ?? {}),
    },
  } as TrainingState["settings"] & Record<string, unknown>;
  delete merged.portraitLock;
  delete merged.installedHintDismissed;
  if (Array.isArray(merged.progressSections)) {
    merged.progressSections = merged.progressSections.filter((section) => (section as string) !== "records");
  }
  return merged;
};

const normalizeLoadedState = (state: TrainingState): TrainingState => {
  const deletedWorkoutIds = (Array.isArray(state.deletedWorkoutIds) ? state.deletedWorkoutIds : []).slice(-10_000);
  const rawWorkouts = Array.isArray(state.workouts) ? state.workouts : [];
  const workouts = dedupeByKey(rawWorkouts, (w) => w.id, (w) => w.updatedAt ?? w.completedAt ?? w.skippedAt ?? w.createdAt ?? "").map((workout) => {
    const rawExercises = Array.isArray(workout.exercises) ? workout.exercises : [];
    const exercises = dedupeByKey(rawExercises, (e) => e.id, (e) => e.updatedAt ?? "").map((exercise) => {
      const deletedSetIds = (Array.isArray(exercise.deletedSetIds) ? exercise.deletedSetIds : []).slice(-10_000);
      const sets = dedupeByKey(Array.isArray(exercise.sets) ? exercise.sets : [], (s) => s.id, (s) => s.updatedAt ?? "").map((set) => {
        const nextSet = {
          ...makeSet(set.unit ?? state.settings?.defaultUnit ?? "lb"),
          ...set,
          plannedRpe: set.plannedRpe ?? "",
          plannedRir: set.plannedRir ?? "",
          loadType: inferredLoadType(exercise.name, set),
          weightMode: inferredWeightMode(exercise.name, set),
          completedAsPlanned: set.completedAsPlanned === true,
          actualReps: set.actualReps ?? "",
          actualWeight: set.actualWeight ?? null,
          updatedAt: set.updatedAt ?? exercise.updatedAt ?? workout.updatedAt ?? workout.completedAt ?? workout.createdAt,
        };
        if (nextSet.completed && nextSet.skipped) nextSet.skipped = false;
        return nextSet;
      });
      return {
        ...makeExercise(state.settings?.defaultUnit ?? "lb", exercise.restSec),
        ...exercise,
        ...(deletedSetIds.length ? { deletedSetIds } : {}),
        coachNotes: exercise.coachNotes ?? "",
        updatedAt: exercise.updatedAt ?? workout.updatedAt ?? workout.completedAt ?? workout.createdAt,
        sets,
      };
    });
    const exerciseIds = new Set(exercises.map((e) => e.id));
    const rawCardio = Array.isArray(workout.cardio) ? workout.cardio : [];
    const cardio = dedupeByKey(
      rawCardio.filter((a) => !exerciseIds.has(a.id)),
      (a) => a.id,
      (a) => a.updatedAt ?? "",
    ).map((activity) => {
      const nextActivity = {
        ...makeCardio(activity.activityType ?? "other"),
        ...activity,
        coachNotes: activity.coachNotes ?? "",
        mobilityMoves: Array.isArray(activity.mobilityMoves) ? activity.mobilityMoves : [],
        efforts: dedupeByKey(Array.isArray(activity.efforts) ? activity.efforts : [], (e) => e.id),
        segments: Array.isArray(activity.segments) ? dedupeByKey(activity.segments, (s) => s.id) : undefined,
        effortRestSec: activity.effortRestSec ?? 0,
        effortLoadUnit: (activity.effortLoadUnit === "kg" ? "kg" : "lb") as "lb" | "kg",
        ruckLoad: activity.ruckLoad ?? null,
        ruckLoadUnit: (activity.ruckLoadUnit === "kg" ? "kg" : "lb") as "lb" | "kg",
        averageHr: activity.averageHr ?? null,
        elevationM: activity.elevationM ?? null,
        pace: activity.pace ?? "",
        completedAsPlanned: activity.completedAsPlanned === true,
        updatedAt: activity.updatedAt ?? workout.updatedAt ?? workout.completedAt ?? workout.createdAt,
      };
      if (nextActivity.completed && nextActivity.skipped) nextActivity.skipped = false;
      return nextActivity;
    });
    const normalizedWorkout = {
      ...workout,
      timezone: workout.timezone || "UTC",
      updatedAt: workout.updatedAt ?? workout.completedAt ?? workout.skippedAt ?? workout.createdAt,
      skippedAt: workout.completedAt ? null : (workout.skippedAt ?? null),
      skipReason: workout.completedAt ? "" : (workout.skipReason ?? ""),
      exercises,
      cardio,
    };
    return {
      ...normalizedWorkout,
      blockOrder: normalizedBlockOrder(normalizedWorkout),
    };
  });
  const deletedBodyweightIds = (Array.isArray(state.deletedBodyweightIds) ? state.deletedBodyweightIds : []).slice(-10_000);
  const rawBodyweight = Array.isArray(state.bodyweightEntries)
    ? state.bodyweightEntries.map((entry) => ({ ...entry, updatedAt: entry.updatedAt ?? `${entry.date}T00:00:00.000Z` }))
    : [];
  const bodyweightEntries = dedupeByKey(
    dedupeByKey(rawBodyweight, (e) => e.id, (e) => e.updatedAt),
    (e) => e.date,
    (e) => e.updatedAt,
  );
  const waistEntries = dedupeByKey(
    Array.isArray(state.waistEntries) ? state.waistEntries.map(entry => ({ ...entry, updatedAt: entry.updatedAt ?? `${entry.date}T00:00:00.000Z` })) : [],
    (e) => e.id,
    (e) => e.updatedAt,
  );
  const benchmarks = dedupeByKey(Array.isArray(state.benchmarks) ? state.benchmarks : [], (b) => b.id, (b) => b.updatedAt ?? "").map((b) => ({
    ...b,
    ...(b.attempts ? { attempts: dedupeByKey(b.attempts, (a) => a.id, (a) => a.updatedAt) } : {}),
  }));
  const customExercises = Array.isArray(state.customExercises)
    ? dedupeByKey(state.customExercises, (c) => c.id, (c) => c.updatedAt ?? "")
    : [];
  const trainingContext = Array.isArray(state.trainingContext) ? dedupeByKey(state.trainingContext, (entry) => entry.id, (entry) => entry.updatedAt ?? "") : [];
  const streakBreaks = Array.isArray(state.streakBreaks) ? dedupeByKey(state.streakBreaks, (entry) => entry.id, (entry) => entry.updatedAt ?? "") : [];
  return {
    ...defaultState(),
    ...state,
    ...(streakBreaks.length ? { streakBreaks } : {}),
    ...(trainingContext.length ? { trainingContext } : {}),
    ...(customExercises.length ? { customExercises } : {}),
    settings: cleanSettings(state.settings),
    goals: Array.isArray(state.goals) ? state.goals : defaultState().goals,
    goalsUpdatedAt: typeof state.goalsUpdatedAt === "string" ? state.goalsUpdatedAt : defaultState().goalsUpdatedAt,
    coachProfile: typeof state.coachProfile === "string" ? state.coachProfile : "",
    coachProfileUpdatedAt: typeof state.coachProfileUpdatedAt === "string" ? state.coachProfileUpdatedAt : defaultState().coachProfileUpdatedAt,
    settingsUpdatedAt: typeof state.settingsUpdatedAt === "string" ? state.settingsUpdatedAt : defaultState().settingsUpdatedAt,
    workouts,
    bodyweightEntries,
    benchmarks,
    waistEntries,
    loadIncrements: state.loadIncrements ?? {},
    deletedWorkoutIds,
    ...(deletedBodyweightIds.length ? { deletedBodyweightIds } : {}),
    pendingConflicts: (Array.isArray(state.pendingConflicts) ? state.pendingConflicts : []).slice(-500),
    resolvedConflictIds: (Array.isArray(state.resolvedConflictIds) ? state.resolvedConflictIds : []).slice(-10_000),
    exerciseAliases: state.exerciseAliases ?? defaultState().exerciseAliases,
    ...(typeof state.exerciseAliasesUpdatedAt === "string" ? { exerciseAliasesUpdatedAt: state.exerciseAliasesUpdatedAt } : {}),
    exerciseMuscleOverrides: normalizeExerciseMuscleOverrides(state.exerciseMuscleOverrides),
    scheduleContext: {
      events: Array.isArray(state.scheduleContext?.events) ? state.scheduleContext.events : [],
      phases: Array.isArray(state.scheduleContext?.phases) ? state.scheduleContext.phases : [],
    },
  };
};

export const prepareLoadedState = (raw: unknown): TrainingState => {
  const accepted = validateLocalState(raw);
  const currentFormat = accepted.evidenceVersion === 2;
  if (accepted.bodyweightEntries !== undefined && !Array.isArray(accepted.bodyweightEntries)) throw new Error("Invalid bodyweight record: the bodyweight list is damaged");
  if (accepted.bodyweightEntries?.some(e => !e || !Number.isFinite(e.weight) || e.weight <= 0 || !validMeasurementDate(e.date) || !["lb", "kg"].includes(e.unit) || ((currentFormat || e.updatedAt !== undefined) && typeof e.updatedAt !== "string"))) throw new Error("Invalid bodyweight record: check weight, date, lb/kg unit and updatedAt timestamp");
  if (accepted.waistEntries !== undefined && !Array.isArray(accepted.waistEntries)) throw new Error("Invalid waist record: the waist list is damaged");
  if (accepted.waistEntries?.some(e => !e || !Number.isFinite(e.cm) || e.cm <= 0 || e.cm > 500 || !validMeasurementDate(e.date) || ((currentFormat || e.updatedAt !== undefined) && typeof e.updatedAt !== "string"))) throw new Error("Invalid waist record: check measurement, date and updatedAt timestamp");
  const normalized = normalizeLoadedState(migrateAcceptedEvidence(accepted));
  return validateSyncedState({ ...normalized, activeWorkoutId: selectedActiveWorkout(normalized)?.id ?? null });
};
