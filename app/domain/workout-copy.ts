import { localDate, uid, type ExerciseBlock, type WorkoutSession } from "./training-types";
import { normalizedBlockOrder } from "./block-order";
import { makeHyroxWorkout } from "./hyrox";
import { performedReps, performedWeight, performedDuration, performedDistance, roundedMeasure } from "./training-metrics";

const currentTimezone = () => Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";

function collapseTemporaryGymSwaps(
  exercises: ExerciseBlock[],
  blockOrder: WorkoutSession["blockOrder"],
): { exercises: ExerciseBlock[]; blockOrder: WorkoutSession["blockOrder"] } {
  const dropIds = new Set<string>();
  const restoredSupersets = new Map<string, string>();
  const normalize = (name: string) => name.trim().toLocaleLowerCase();

  for (const candidate of exercises) {
    if (candidate.substitutionReason !== "gym_busy" || !candidate.substitutedFor?.trim()) continue;
    const targetName = normalize(candidate.substitutedFor);
    const original = exercises.find((ex) => ex.id !== candidate.id && !dropIds.has(ex.id) && normalize(ex.name) === targetName);
    if (!original) continue;
    dropIds.add(candidate.id);
    if (candidate.supersetId && !original.supersetId) {
      restoredSupersets.set(original.id, candidate.supersetId);
    }
  }
  if (!dropIds.size) return { exercises, blockOrder };
  return {
    exercises: exercises
      .filter((ex) => !dropIds.has(ex.id))
      .map((ex) => (restoredSupersets.has(ex.id) ? { ...ex, supersetId: restoredSupersets.get(ex.id) } : ex)),
    blockOrder: blockOrder.filter((block) => !(block.type === "exercise" && dropIds.has(block.id))),
  };
}

/** Copies targets with fresh IDs; completed results never transfer as actuals. */
export function repeatWorkoutDraft(original: WorkoutSession): WorkoutSession {
  const now = new Date().toISOString();
  if (original.hyrox) {
    const fresh = makeHyroxWorkout(original.hyrox.division, original.hyrox.segments, original.hyrox.setupLabel);
    return {
      ...fresh,
      name: original.name,
      ...(original.coachNotes ? { coachNotes: original.coachNotes } : {}),
      ...(original.isTemplate ? { templateId: original.id } : original.templateId ? { templateId: original.templateId } : {}),
      date: localDate(),
      timezone: currentTimezone(),
      createdAt: now,
      startedAt: now,
      status: "active",
      source: "repeat",
      updatedAt: now,
    };
  }
  const collapsed = collapseTemporaryGymSwaps(original.exercises, normalizedBlockOrder(original));
  const exerciseIds = new Map(collapsed.exercises.map((exercise) => [exercise.id, uid("exercise")]));
  const activityIds = new Map(original.cardio.map((activity) => [activity.id, uid("cardio")]));
  const supersetIds = new Map<string, string>();
  for (const exercise of collapsed.exercises) {
    if (exercise.supersetId && !supersetIds.has(exercise.supersetId)) {
      supersetIds.set(exercise.supersetId, uid("superset"));
    }
  }
  const repeated: WorkoutSession = {
    ...structuredClone(original),
    id: uid("workout"),
    name: original.name,
    originKey: undefined,
    startedFromPlan: undefined,
    originPlannedDate: undefined,
    importFingerprint: undefined,
    importWarnings: undefined,
    starterSeed: undefined,
    isTemplate: undefined,
    templateId: original.isTemplate ? original.id : original.templateId,
    deletedExerciseIds: undefined,
    deletedActivityIds: undefined,
    date: localDate(),
    timezone: currentTimezone(),
    createdAt: now,
    startedAt: now,
    completedAt: null,
    skippedAt: null,
    skipReason: "",
    status: "active",
    source: "repeat",
    notes: "",
    sessionRpe: "",
    updatedAt: now,
    exercises: collapsed.exercises.map((exercise) => ({
      ...structuredClone(exercise),
      id: exerciseIds.get(exercise.id)!,
      ...(exercise.supersetId ? { supersetId: supersetIds.get(exercise.supersetId) } : {}),
      deletedSetIds: undefined,
      updatedAt: now,
      notes: "",
      sets: exercise.sets.map((set) => ({
        ...set,
        id: uid("set"),
        plannedReps: set.completed ? (performedReps(set) || set.plannedReps) : set.plannedReps,
        plannedWeight: set.completed ? (performedWeight(set) ?? set.plannedWeight) : set.plannedWeight,
        actualReps: "",
        actualWeight: null,
        rpe: "",
        rir: "",
        completed: false,
        skipped: false,
        completedAsPlanned: false,
        notes: "",
        updatedAt: now,
      })),
    })),
    cardio: original.cardio.map((item) => ({
      ...structuredClone(item),
      id: activityIds.get(item.id)!,
      externalSourceId: undefined,
      plannedDurationMin: item.completed ? (roundedMeasure(performedDuration(item)) ?? item.plannedDurationMin) : item.plannedDurationMin,
      plannedDistanceKm: item.completed ? (roundedMeasure(performedDistance(item)) ?? item.plannedDistanceKm) : item.plannedDistanceKm,
      efforts: (item.efforts ?? []).map((entry) => ({
        ...entry,
        id: uid("effort"),
        plannedDistanceM: entry.completed ? (entry.actualDistanceM ?? entry.plannedDistanceM) : entry.plannedDistanceM,
        plannedDurationSec: entry.completed ? (entry.actualDurationSec ?? entry.plannedDurationSec) : entry.plannedDurationSec,
        plannedLoad: entry.completed ? (entry.actualLoad ?? entry.plannedLoad) : entry.plannedLoad,
        actualDistanceM: null,
        actualDurationSec: null,
        actualLoad: null,
        completed: false,
      })),
      segments: (item.segments ?? []).map((segment) => ({
        ...segment,
        id: uid("segment"),
        plannedDurationSec: (segment.status === "completed" || segment.status === "modified") && segment.actualDurationSec != null ? segment.actualDurationSec : segment.plannedDurationSec,
        plannedDistanceM: (segment.status === "completed" || segment.status === "modified") && segment.actualDistanceM != null ? segment.actualDistanceM : segment.plannedDistanceM,
        actualDurationSec: null,
        actualDistanceM: null,
        status: "unknown" as const,
      })),
      roundsDone: undefined,
      actualDurationMin: null,
      actualDistanceKm: null,
      averageHr: null,
      elevationM: null,
      speedKmh: null,
      pace: "",
      effort: "",
      completed: false,
      skipped: false,
      completedAsPlanned: false,
      notes: "",
      updatedAt: now,
    })),
    blockOrder: collapsed.blockOrder.map((block) => ({ type: block.type, id: block.type === "exercise" ? exerciseIds.get(block.id)! : activityIds.get(block.id)! })),
  };
  return repeated;
}

/** Requeues a skipped prescription without inventing completion. */
export function replanWorkoutDraft(original: WorkoutSession): WorkoutSession {
  const now = new Date().toISOString();
  if (original.hyrox) {
    const fresh = makeHyroxWorkout(original.hyrox.division, original.hyrox.segments, original.hyrox.setupLabel);
    return {
      ...fresh,
      name: original.name,
      ...(original.coachNotes ? { coachNotes: original.coachNotes } : {}),
      templateId: original.isTemplate ? original.id : original.templateId,
      date: localDate(),
      timezone: currentTimezone(),
      createdAt: now,
      source: "repeat",
      updatedAt: now,
    };
  }
  const collapsed = collapseTemporaryGymSwaps(original.exercises, normalizedBlockOrder(original));
  const exerciseIds = new Map(collapsed.exercises.map((exercise) => [exercise.id, uid("exercise")]));
  const activityIds = new Map(original.cardio.map((activity) => [activity.id, uid("cardio")]));
  const supersetIds = new Map<string, string>();
  for (const exercise of collapsed.exercises) {
    if (exercise.supersetId && !supersetIds.has(exercise.supersetId)) {
      supersetIds.set(exercise.supersetId, uid("superset"));
    }
  }
  const replanned: WorkoutSession = {
    ...structuredClone(original),
    id: uid("workout"),
    originKey: undefined,
    startedFromPlan: undefined,
    originPlannedDate: undefined,
    importFingerprint: undefined,
    importWarnings: undefined,
    starterSeed: undefined,
    isTemplate: undefined,
    templateId: original.isTemplate ? original.id : original.templateId,
    deletedExerciseIds: undefined,
    deletedActivityIds: undefined,
    date: localDate(),
    timezone: currentTimezone(),
    createdAt: now,
    startedAt: null,
    completedAt: null,
    skippedAt: null,
    skipReason: "",
    status: "planned",
    source: "repeat",
    notes: "",
    sessionRpe: "",
    updatedAt: now,
    exercises: collapsed.exercises.map((item) => ({
      ...structuredClone(item),
      id: exerciseIds.get(item.id)!,
      ...(item.supersetId ? { supersetId: supersetIds.get(item.supersetId) } : {}),
      deletedSetIds: undefined,
      updatedAt: now,
      notes: "",
      sets: item.sets.map((set) => ({ ...set, id: uid("set"), actualReps: "", actualWeight: null, rpe: "", rir: "", completed: false, skipped: false, completedAsPlanned: false, notes: "", updatedAt: now })),
    })),
    cardio: original.cardio.map((item) => ({
      ...structuredClone(item),
      id: activityIds.get(item.id)!,
      externalSourceId: undefined,
      efforts: (item.efforts ?? []).map((entry) => ({ ...entry, id: uid("effort"), actualDistanceM: null, actualDurationSec: null, actualLoad: null, completed: false })),
      segments: (item.segments ?? []).map((segment) => ({ ...segment, id: uid("segment"), actualDurationSec: null, actualDistanceM: null, status: "unknown" as const })),
      roundsDone: undefined,
      actualDurationMin: null,
      actualDistanceKm: null,
      averageHr: null,
      elevationM: null,
      speedKmh: null,
      pace: "",
      effort: "",
      completed: false,
      skipped: false,
      completedAsPlanned: false,
      notes: "",
      updatedAt: now,
    })),
    blockOrder: collapsed.blockOrder.map((block) => ({ type: block.type, id: block.type === "exercise" ? exerciseIds.get(block.id)! : activityIds.get(block.id)! })),
  };
  return replanned;
}

/** Creates a reusable template workout draft that preserves prescriptions and supersets without actual results. */
export function templateWorkoutDraft(original: WorkoutSession): WorkoutSession {
  const base = original.status === "completed" || original.status === "active" ? repeatWorkoutDraft(original) : replanWorkoutDraft(original);
  return {
    ...base,
    id: uid("template"),
    status: "planned",
    startedAt: null,
    completedAt: null,
    skippedAt: null,
    skipReason: "",
    isTemplate: true,
    templateId: undefined,
    starterSeed: undefined,
    updatedAt: new Date().toISOString(),
  };
}
