import { localDate, uid, type ExerciseBlock, type TrainingSet, type WorkoutSession } from "./training-types";
import { normalizedBlockOrder } from "./block-order";
import { makeHyroxWorkout } from "./hyrox";
import { performedReps, performedWeight, performedDuration, performedDistance, roundedMeasure } from "./training-metrics";

const currentTimezone = () => Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";

/** Marks to carry into a new plan. On a set that was never done the mark is still the plan;
 * on a finished set "to failure" is a result, so only a planned one carries over. */
function plannedSetMarks(set: TrainingSet) {
  const failure = (set.completed ? set.plannedFailure : set.failure) || undefined;
  const dropSet = (set.completed ? set.plannedDropSet ?? set.dropSet : set.dropSet) || undefined;
  return { failure, dropSet, plannedFailure: failure, plannedDropSet: dropSet };
}

function collapseTemporaryGymSwaps(
  exercises: ExerciseBlock[],
  blockOrder: WorkoutSession["blockOrder"],
): { exercises: ExerciseBlock[]; blockOrder: WorkoutSession["blockOrder"] } {
  const dropIds = new Set<string>();
  const clearSwapMetaIds = new Set<string>();
  const restoredSupersets = new Map<string, string>();
  const normalize = (name: string) => name.trim().toLocaleLowerCase();
  const isSwappedSource = (ex: ExerciseBlock) =>
    ex.sets.length > 0 &&
    ex.sets.some((set) => set.skipped && !set.completed) &&
    ex.sets.every((set) => set.completed || set.skipped);

  // Handle A -> B -> A revert chains first (where reverted A omits substitutedFor).
  for (let mIdx = 0; mIdx < exercises.length; mIdx += 1) {
    const mid = exercises[mIdx]!;
    if (dropIds.has(mid.id) || !mid.substitutedFor?.trim() || !isSwappedSource(mid)) continue;
    const targetName = normalize(mid.substitutedFor);
    let reverted: ExerciseBlock | undefined;
    for (let rIdx = mIdx + 1; rIdx < exercises.length; rIdx += 1) {
      const candidate = exercises[rIdx]!;
      if (!dropIds.has(candidate.id) && !candidate.substitutedFor && normalize(candidate.name) === targetName) {
        reverted = candidate;
        break;
      }
    }
    if (!reverted) continue;
    dropIds.add(mid.id);
    // Drop any earlier intermediate steps in the same chain (e.g. A -> B -> C -> A).
    let root: ExerciseBlock | undefined;
    for (let oIdx = mIdx - 1; oIdx >= 0; oIdx -= 1) {
      const earlier = exercises[oIdx]!;
      if (dropIds.has(earlier.id)) continue;
      if (mid.substitutedForId && earlier.id === mid.substitutedForId) {
        root = earlier;
        break;
      }
      if (earlier.substitutedFor && (earlier.substitutedForId ? earlier.substitutedForId === mid.substitutedForId : normalize(earlier.substitutedFor) === targetName)) {
        dropIds.add(earlier.id);
        continue;
      }
      if (!mid.substitutedForId && !earlier.substitutedFor && normalize(earlier.name) === targetName) {
        root = earlier;
        break;
      }
    }
    if (root) {
      const keepRoot = root.sets.length > reverted.sets.length;
      const survivor = keepRoot ? root : reverted;
      const loser = keepRoot ? reverted : root;
      dropIds.add(loser.id);
      const ss = survivor.supersetId ?? reverted.supersetId ?? mid.supersetId ?? root.supersetId;
      if (ss && !survivor.supersetId) restoredSupersets.set(survivor.id, ss);
    } else if (mid.supersetId && !reverted.supersetId) {
      restoredSupersets.set(reverted.id, mid.supersetId);
    }
  }

  for (let idx = 0; idx < exercises.length; idx += 1) {
    const candidate = exercises[idx]!;
    if (dropIds.has(candidate.id) || !candidate.substitutedFor?.trim()) continue;
    const targetName = normalize(candidate.substitutedFor);
    const original = (candidate.substitutedForId
      ? exercises.find((ex) => ex.id !== candidate.id && !dropIds.has(ex.id) && ex.id === candidate.substitutedForId)
      : undefined)
      ?? exercises.find((ex) => ex.id !== candidate.id && !dropIds.has(ex.id) && normalize(ex.name) === targetName);
    if (!original) continue;
    // Collect any later nodes in the same swap chain sharing this root.
    const chain = [candidate];
    for (let j = idx + 1; j < exercises.length; j += 1) {
      const later = exercises[j]!;
      if (dropIds.has(later.id) || !later.substitutedFor?.trim()) continue;
      const sameRoot = candidate.substitutedForId && later.substitutedForId
        ? later.substitutedForId === candidate.substitutedForId
        : normalize(later.substitutedFor) === targetName;
      if (sameRoot) chain.push(later);
    }
    const terminal = chain[chain.length - 1]!;
    for (const mid of chain.slice(0, -1)) dropIds.add(mid.id);
    if (terminal.substitutionReason === "gym_busy") {
      dropIds.add(terminal.id);
      const ss = terminal.supersetId ?? chain.find(c => c.supersetId)?.supersetId;
      if (ss && !original.supersetId) restoredSupersets.set(original.id, ss);
    } else {
      dropIds.add(original.id);
      clearSwapMetaIds.add(terminal.id);
      const ss = original.supersetId ?? chain.find(c => c.supersetId)?.supersetId;
      if (ss && !terminal.supersetId) restoredSupersets.set(terminal.id, ss);
    }
  }
  if (!dropIds.size && !clearSwapMetaIds.size) return { exercises, blockOrder };
  return {
    exercises: exercises
      .filter((ex) => !dropIds.has(ex.id))
      .map((ex) => {
        const next = { ...ex };
        if (restoredSupersets.has(ex.id)) next.supersetId = restoredSupersets.get(ex.id);
        if (clearSwapMetaIds.has(ex.id)) {
          delete next.substitutedFor;
          delete next.substitutedForId;
          delete next.substitutionReason;
        }
        return next;
      }),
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
    originBlockIds: undefined,
    originPlan: undefined,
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
        ...plannedSetMarks(set),
        notes: "",
        updatedAt: now,
      })),
    })),
    cardio: original.cardio.map((item) => {
      const groupIds = new Map<string, string>();
      const remapGroupId = (id?: string) => {
        if (!id) return undefined;
        let next = groupIds.get(id);
        if (!next) { next = uid("group"); groupIds.set(id, next); }
        return next;
      };
      return {
        ...structuredClone(item),
        id: activityIds.get(item.id)!,
        externalSourceId: undefined,
        deletedEffortIds: undefined,
        deletedSegmentIds: undefined,
        deletedMobilityMoveIds: undefined,
        plannedDurationMin: item.completed ? (roundedMeasure(performedDuration(item)) ?? item.plannedDurationMin) : item.plannedDurationMin,
        plannedDistanceKm: item.completed ? (roundedMeasure(performedDistance(item)) ?? item.plannedDistanceKm) : item.plannedDistanceKm,
        efforts: (item.efforts ?? []).map((entry) => ({
          ...entry,
          id: uid("effort"),
          plannedDistanceM: entry.completed ? (entry.actualDistanceM ?? entry.plannedDistanceM) : entry.plannedDistanceM,
          plannedDurationSec: entry.completed ? (entry.actualDurationSec ?? entry.plannedDurationSec) : entry.plannedDurationSec,
          plannedLoad: entry.completed ? (entry.actualLoad ?? entry.plannedLoad) : entry.plannedLoad,
          plannedLevel: entry.completed ? (entry.actualLevel ?? entry.plannedLevel) : entry.plannedLevel,
          actualLevel: undefined,
          actualDistanceM: null,
          actualDurationSec: null,
          actualLoad: null,
          completed: false,
        })),
        segments: (item.segments ?? []).map((segment) => ({
          ...segment,
          id: uid("segment"),
          ...(segment.groupId ? { groupId: remapGroupId(segment.groupId) } : {}),
          plannedDurationSec: (segment.status === "completed" || segment.status === "modified") && segment.actualDurationSec != null ? segment.actualDurationSec : segment.plannedDurationSec,
          plannedDistanceM: (segment.status === "completed" || segment.status === "modified") && segment.actualDistanceM != null ? segment.actualDistanceM : segment.plannedDistanceM,
          actualDurationSec: null,
          actualDistanceM: null,
          status: "unknown" as const,
        })),
        mobilityMoves: item.mobilityMoves.map((move) => ({ ...move, id: uid("move") })),
        roundsDone: undefined,
        roundMinutes: undefined,
        extraReps: undefined,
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
        failure: undefined,
        notes: "",
        updatedAt: now,
      };
    }),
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
    originBlockIds: undefined,
    originPlan: undefined,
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
      sets: item.sets.map((set) => ({ ...set, id: uid("set"), actualReps: "", actualWeight: null, rpe: "", rir: "", completed: false, skipped: false, completedAsPlanned: false, ...plannedSetMarks(set), notes: "", updatedAt: now })),
    })),
    cardio: original.cardio.map((item) => {
      const groupIds = new Map<string, string>();
      const remapGroupId = (id?: string) => {
        if (!id) return undefined;
        let next = groupIds.get(id);
        if (!next) { next = uid("group"); groupIds.set(id, next); }
        return next;
      };
      return {
        ...structuredClone(item),
        id: activityIds.get(item.id)!,
        externalSourceId: undefined,
        deletedEffortIds: undefined,
        deletedSegmentIds: undefined,
        deletedMobilityMoveIds: undefined,
        efforts: (item.efforts ?? []).map((entry) => ({ ...entry, id: uid("effort"), actualDistanceM: null, actualDurationSec: null, actualLoad: null, actualLevel: undefined, completed: false })),
        segments: (item.segments ?? []).map((segment) => ({
          ...segment,
          id: uid("segment"),
          ...(segment.groupId ? { groupId: remapGroupId(segment.groupId) } : {}),
          actualDurationSec: null,
          actualDistanceM: null,
          status: "unknown" as const,
        })),
        mobilityMoves: item.mobilityMoves.map((move) => ({ ...move, id: uid("move") })),
        roundsDone: undefined,
        roundMinutes: undefined,
        extraReps: undefined,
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
        failure: undefined,
        notes: "",
        updatedAt: now,
      };
    }),
    blockOrder: collapsed.blockOrder.map((block) => ({ type: block.type, id: block.type === "exercise" ? exerciseIds.get(block.id)! : activityIds.get(block.id)! })),
  };
  return replanned;
}

/** Creates a reusable template workout draft preserving planned prescriptions; falls back to performed actuals only when an item had no planned target. */
export function templateWorkoutDraft(original: WorkoutSession): WorkoutSession {
  const base = replanWorkoutDraft(original);
  const collapsed = collapseTemporaryGymSwaps(original.exercises, normalizedBlockOrder(original));
  const fallbackFromActuals = original.status === "completed" || original.status === "active";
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
    exercises: fallbackFromActuals && !original.hyrox ? base.exercises.map((ex, exIdx) => {
      const srcEx = collapsed.exercises[exIdx];
      if (!srcEx) return ex;
      return {
        ...ex,
        sets: ex.sets.map((set, idx) => {
          const origSet = srcEx.sets[idx];
          if (!origSet || !origSet.completed) return set;
          const isDefaultBlankReps = original.source === "manual" && origSet.plannedWeight == null && origSet.loadType !== "bodyweight" && origSet.plannedReps.trim() === "8" && Boolean(performedReps(origSet));
          const hasPlannedReps = Boolean(origSet.plannedReps.trim()) && !isDefaultBlankReps;
          const hasPlannedLoad = origSet.plannedWeight != null || (origSet.loadType === "bodyweight" && origSet.weightMode !== "assisted");
          const fallbackWeight = !hasPlannedLoad ? performedWeight(origSet) : null;
          return {
            ...set,
            plannedReps: hasPlannedReps ? origSet.plannedReps : (performedReps(origSet) || set.plannedReps),
            plannedWeight: hasPlannedLoad ? origSet.plannedWeight : fallbackWeight,
            loadType: !hasPlannedLoad && fallbackWeight != null && origSet.loadType === "unrecorded" ? "weighted" : origSet.loadType,
          };
        }),
      };
    }) : base.exercises,
    cardio: fallbackFromActuals && !original.hyrox ? base.cardio.map((act, actIdx) => {
      const srcAct = original.cardio[actIdx];
      if (!srcAct) return act;
      return {
        ...act,
        plannedDurationMin: srcAct.plannedDurationMin != null ? srcAct.plannedDurationMin : (srcAct.completed ? (srcAct.segments?.length ? srcAct.actualDurationMin : (roundedMeasure(performedDuration(srcAct)) ?? null)) : null),
        plannedDistanceKm: srcAct.plannedDistanceKm != null ? srcAct.plannedDistanceKm : (srcAct.completed ? (srcAct.segments?.length ? srcAct.actualDistanceKm : (roundedMeasure(performedDistance(srcAct)) ?? null)) : null),
        efforts: (act.efforts ?? []).map((entry, idx) => {
          const origEff = srcAct.efforts?.[idx];
          if (!origEff || !origEff.completed) return entry;
          return {
            ...entry,
            plannedDistanceM: origEff.plannedDistanceM ?? origEff.actualDistanceM,
            plannedDurationSec: origEff.plannedDurationSec ?? origEff.actualDurationSec,
            plannedLoad: origEff.plannedLoad ?? origEff.actualLoad,
            plannedLevel: origEff.plannedLevel ?? origEff.actualLevel,
          };
        }),
        segments: (act.segments ?? []).map((seg, idx) => {
          const origSeg = srcAct.segments?.[idx];
          if (!origSeg || (origSeg.status !== "completed" && origSeg.status !== "modified")) return seg;
          return {
            ...seg,
            plannedDurationSec: origSeg.plannedDurationSec ?? origSeg.actualDurationSec,
            plannedDistanceM: origSeg.plannedDistanceM ?? origSeg.actualDistanceM,
          };
        }),
      };
    }) : base.cardio,
    updatedAt: new Date().toISOString(),
  };
}
