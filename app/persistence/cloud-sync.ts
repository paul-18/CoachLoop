import { defaultState, type CardioEntry, type ExerciseBlock, type ExerciseMuscleTarget, type TrainingSet, type TrainingState, type WorkoutSession } from "../domain/training-types";
import { normalizedBlockOrder } from "../domain/block-order";
import { canonicalExerciseName, exerciseKey } from "../domain/exercise-identity";
import { mergeGyms, refreshActiveGym } from "../domain/gyms";
import { mergeSettings } from "./settings-merge";
import { MAX_STREAK_GOALS } from "../domain/training-streak";
export type SyncStatus = "connecting" | "synced" | "saving" | "offline" | "error";

const MAX_FUTURE_SKEW_MS = 86_400_000;
const timestampValue = (value?: string | null) => {
  const parsed = value ? Date.parse(value) : 0;
  if (!Number.isFinite(parsed)) return 0;
  // A stamp beyond clock skew is a broken clock, not a newer edit: any real edit outranks it,
  // but it is still an edit, so it outranks the untouched defaults of a fresh log (0).
  return parsed > Date.now() + MAX_FUTURE_SKEW_MS ? 1 : parsed;
};

/** Tombstones are bare IDs with no age, so they cannot expire by date.
 * Bound them instead, at the most the stored log accepts, and keep the newest.
 * A pruned tombstone lets a merge bring the deleted item back, and real logs
 * passed 280 within weeks because deleted plans count too. */
const MAX_TOMBSTONES = 10_000;
const MAX_PENDING_CONFLICTS = 500;
const MAX_RESOLVED_CONFLICTS = 10_000;
const compactTombstones = (ids: string[]) => ids.length > MAX_TOMBSTONES ? ids.slice(-MAX_TOMBSTONES) : ids;

const workoutTime = (workout: WorkoutSession) =>
  workout.updatedAt ??
  workout.completedAt ??
  workout.skippedAt ??
  workout.startedAt ??
  workout.createdAt;

const mergeById = <T extends { id: string; updatedAt: string }>(older: T[], newer: T[]) => {
  const items = new Map<string, T>();
  for (const item of [...older, ...newer]) {
    const current = items.get(item.id);
    if (!current || timestampValue(item.updatedAt) >= timestampValue(current.updatedAt)) items.set(item.id, item);
  }
  return [...items.values()];
};

/** The newer copy decides the order. What only the other copy has goes after the item it followed there. */
const inOrderOf = <T extends { id: string }>(items: T[], newer: readonly { id: string }[], other: readonly { id: string }[]): T[] => {
  const byId = new Map(items.map((item) => [item.id, item]));
  const order = newer.map((item) => item.id);
  const known = new Set(order);
  other.forEach((item, index) => {
    if (known.has(item.id)) return;
    known.add(item.id);
    order.splice(index === 0 ? 0 : order.indexOf(other[index - 1]!.id) + 1, 0, item.id);
  });
  return order.flatMap((id) => byId.get(id) ?? []);
};

const pickNewestSection = <T>(local: T, remote: T, localUpdatedAt?: string, remoteUpdatedAt?: string) =>
  timestampValue(localUpdatedAt) >= timestampValue(remoteUpdatedAt)
    ? local
    : remote;

const mergeExercise = (left: ExerciseBlock, right: ExerciseBlock): ExerciseBlock => {
  const newer = timestampValue(right.updatedAt) >= timestampValue(left.updatedAt) ? right : left;
  const allDeletedSetIds = [...new Set([...(left.deletedSetIds ?? []), ...(right.deletedSetIds ?? [])])];
  const deletedSets = new Set(allDeletedSetIds);
  const deletedSetIds = compactTombstones(allDeletedSetIds);
  return { ...newer, ...(deletedSetIds.length ? { deletedSetIds } : {}), sets: inOrderOf(mergeById<TrainingSet>(left.sets, right.sets), newer.sets, (newer === right ? left : right).sets).filter((set) => !deletedSets.has(set.id)) };
};

const mergeOptionalById = <T extends { id: string; updatedAt?: string }>(
  left: T[] | undefined,
  right: T[] | undefined,
  leftParentUpdatedAt?: string,
  rightParentUpdatedAt?: string,
): T[] | undefined => {
  if (left === undefined && right === undefined) return undefined;
  const items = new Map<string, { item: T; ts: number; own: boolean }>();
  const ingest = (list: T[] | undefined, parentUpdatedAt?: string) => {
    for (const item of list ?? []) {
      const ts = timestampValue(item.updatedAt ?? parentUpdatedAt), own = Boolean(item.updatedAt);
      const current = items.get(item.id);
      // An item without its own time was never touched, so a note on its activity must not undo a finished one.
      if (!current || (own !== current.own ? own : ts >= current.ts)) items.set(item.id, { item, ts, own });
    }
  };
  ingest(left, leftParentUpdatedAt);
  ingest(right, rightParentUpdatedAt);
  const rightIsNewer = timestampValue(rightParentUpdatedAt) >= timestampValue(leftParentUpdatedAt);
  return inOrderOf([...items.values()].map((entry) => entry.item), (rightIsNewer ? right : left) ?? [], (rightIsNewer ? left : right) ?? []);
};

const mergeCardio = (left: CardioEntry, right: CardioEntry): CardioEntry => {
  const newer = timestampValue(right.updatedAt) >= timestampValue(left.updatedAt) ? right : left;
  const allDeletedSegments = [...new Set([...(left.deletedSegmentIds ?? []), ...(right.deletedSegmentIds ?? [])])];
  const deletedSegmentSet = new Set(allDeletedSegments);
  const deletedSegmentIds = compactTombstones(allDeletedSegments);
  const allDeletedEfforts = [...new Set([...(left.deletedEffortIds ?? []), ...(right.deletedEffortIds ?? [])])];
  const deletedEffortSet = new Set(allDeletedEfforts);
  const deletedEffortIds = compactTombstones(allDeletedEfforts);
  const allDeletedMoves = [...new Set([...(left.deletedMobilityMoveIds ?? []), ...(right.deletedMobilityMoveIds ?? [])])];
  const deletedMoveSet = new Set(allDeletedMoves);
  const deletedMobilityMoveIds = compactTombstones(allDeletedMoves);
  const segments = mergeOptionalById(left.segments, right.segments, left.updatedAt, right.updatedAt)
    ?.filter((s) => !deletedSegmentSet.has(s.id));
  const efforts = mergeOptionalById(left.efforts, right.efforts, left.updatedAt, right.updatedAt)
    ?.filter((e) => !deletedEffortSet.has(e.id));
  const mobilityMoves = (mergeOptionalById(left.mobilityMoves, right.mobilityMoves, left.updatedAt, right.updatedAt) ?? [])
    .filter((m) => !deletedMoveSet.has(m.id));
  return {
    ...newer,
    ...(segments !== undefined ? { segments } : {}),
    ...(efforts !== undefined ? { efforts } : {}),
    mobilityMoves,
    ...(deletedSegmentIds.length ? { deletedSegmentIds } : { deletedSegmentIds: undefined }),
    ...(deletedEffortIds.length ? { deletedEffortIds } : { deletedEffortIds: undefined }),
    ...(deletedMobilityMoveIds.length ? { deletedMobilityMoveIds } : { deletedMobilityMoveIds: undefined }),
  };
};

const mergeWorkout = (left: WorkoutSession, right: WorkoutSession): WorkoutSession => {
  const newer = timestampValue(workoutTime(right)) >= timestampValue(workoutTime(left)) ? right : left;
  const finished = [left, right].find((workout) => workout.status === "completed");
  // Finished on one copy, only planned or skipped on the other: what was done stands as a whole, with its sets and notes.
  if (finished && (newer.status === "planned" || newer.status === "skipped")) return { ...finished, updatedAt: newer.updatedAt };
  const allDeletedExerciseIds = [...new Set([...(left.deletedExerciseIds ?? []), ...(right.deletedExerciseIds ?? [])])];
  const deletedExercises = new Set(allDeletedExerciseIds);
  const deletedExerciseIds = compactTombstones(allDeletedExerciseIds);
  const allDeletedActivityIds = [...new Set([...(left.deletedActivityIds ?? []), ...(right.deletedActivityIds ?? [])])];
  const deletedActivities = new Set(allDeletedActivityIds);
  const deletedActivityIds = compactTombstones(allDeletedActivityIds);
  const exercises = new Map<string, ExerciseBlock>();
  for (const exercise of [...left.exercises, ...right.exercises]) {
    if (deletedExercises.has(exercise.id)) continue;
    const current = exercises.get(exercise.id);
    exercises.set(exercise.id, current ? mergeExercise(current, exercise) : exercise);
  }
  const cardio = new Map<string, CardioEntry>();
  for (const activity of [...left.cardio, ...right.cardio]) {
    if (deletedActivities.has(activity.id)) continue;
    const current = cardio.get(activity.id);
    cardio.set(activity.id, current ? mergeCardio(current, activity) : activity);
  }
  const merged = {
    ...newer,
    ...(deletedExerciseIds.length ? { deletedExerciseIds } : {}),
    ...(deletedActivityIds.length ? { deletedActivityIds } : {}),
    // A workout finished on either copy stays finished, even when the other copy was edited later.
    ...(newer.status !== "completed" && finished
      ? { status: "completed" as const, completedAt: finished.completedAt, date: finished.date, sessionRpe: newer.sessionRpe || finished.sessionRpe, notes: newer.notes || finished.notes, skippedAt: null, skipReason: "" }
      : {}),
    exercises: [...exercises.values()],
    cardio: [...cardio.values()],
  };
  return { ...merged, blockOrder: normalizedBlockOrder(merged) };
};

export const mergeTrainingStates = (
  local: TrainingState,
  remote: TrainingState,
): TrainingState => {
  const allDeletedWorkoutIds = [...new Set([
    ...(local.deletedWorkoutIds ?? []),
    ...(remote.deletedWorkoutIds ?? []),
  ])];
  const deleted = new Set(allDeletedWorkoutIds);
  const deletedWorkoutIds = compactTombstones(allDeletedWorkoutIds);
  const workouts = new Map<string, WorkoutSession>();

  for (const workout of [...remote.workouts, ...local.workouts]) {
    if (deleted.has(workout.id)) continue;
    const current = workouts.get(workout.id);
    workouts.set(workout.id, current ? mergeWorkout(current, workout) : workout);
  }

  // Provenance is not identity: distinct IDs must retain their own evidence.
  const deduped = [...workouts.values()];
  const allDeletedBodyweightIds = [...new Set([
    ...(local.deletedBodyweightIds ?? []),
    ...(remote.deletedBodyweightIds ?? []),
  ])];
  const deletedBodyweightSet = new Set(allDeletedBodyweightIds);
  const deletedBodyweightIds = compactTombstones(allDeletedBodyweightIds);
  const UNSAFE_KEYS = new Set(["__proto__", "constructor", "prototype"]);
  const exerciseMuscleOverrides: Record<string, ExerciseMuscleTarget> = {};
  for (const [key, value] of Object.entries(remote.exerciseMuscleOverrides ?? {})) {
    if (!UNSAFE_KEYS.has(key) && Object.hasOwn(remote.exerciseMuscleOverrides ?? {}, key)) exerciseMuscleOverrides[key] = value;
  }
  Object.entries(local.exerciseMuscleOverrides ?? {}).forEach(([key, localTarget]) => {
    if (UNSAFE_KEYS.has(key)) return;
    const remoteTarget = Object.hasOwn(exerciseMuscleOverrides, key) ? exerciseMuscleOverrides[key] : undefined;
    const localTime = localTarget.updatedAt ?? "1970-01-01T00:00:00.000Z";
    const remoteTime = remoteTarget?.updatedAt ?? "1970-01-01T00:00:00.000Z";
    if (!remoteTarget || timestampValue(localTime) >= timestampValue(remoteTime)) exerciseMuscleOverrides[key] = localTarget;
  });
  const mergeScheduleItems = <T extends { id: string; updatedAt?: string }>(localItems: T[] = [], remoteItems: T[] = []) => {
    const merged = new Map<string, T>();
    for (const item of [...remoteItems, ...localItems]) {
      const current = merged.get(item.id);
      const mine = timestampValue(item.updatedAt), theirs = timestampValue(current?.updatedAt);
      // At the very same moment a deletion wins, whichever copy it is in.
      const gone = (entry: T) => Boolean((entry as { deletedAt?: string }).deletedAt);
      if (!current || mine > theirs || (mine === theirs && (gone(item) || !gone(current)))) merged.set(item.id, item);
    }
    return [...merged.values()];
  };
  const scheduleContext = {
    events: mergeScheduleItems(local.scheduleContext?.events, remote.scheduleContext?.events),
    phases: mergeScheduleItems(local.scheduleContext?.phases, remote.scheduleContext?.phases),
  };
  const activeIds = new Set(deduped.filter((workout) => workout.status === "active").map((workout) => workout.id));
  const activeWorkoutId = [local.activeWorkoutId, remote.activeWorkoutId]
    .find((id): id is string => typeof id === "string" && activeIds.has(id))
    ?? (activeIds.size === 1 ? [...activeIds][0] : null);

  const mergeDatedEntries = <T extends { id: string; date: string; updatedAt: string }>(localItems: T[] = [], remoteItems: T[] = [], deletedIds: ReadonlySet<string> = new Set()) => {
    const byId = new Map<string, T>();
    for (const entry of [...remoteItems, ...localItems]) {
      const current = byId.get(entry.id);
      if (!current || timestampValue(entry.updatedAt) >= timestampValue(current.updatedAt)) byId.set(entry.id, entry);
    }
    const byDate = new Map<string, T>();
    for (const entry of byId.values()) {
      // Drop deleted entries before choosing one per date, or they can displace a valid one.
      if (deletedIds.has(entry.id)) continue;
      const current = byDate.get(entry.date);
      if (!current || timestampValue(entry.updatedAt) >= timestampValue(current.updatedAt)) byDate.set(entry.date, entry);
    }
    return [...byDate.values()].sort((a, b) => a.date.localeCompare(b.date));
  };
  const bodyweights = mergeDatedEntries(local.bodyweightEntries, remote.bodyweightEntries, deletedBodyweightSet);
  // Deleted waist entries stay in the log so the deletion travels, but must not compete for a date.
  const deletedWaists = mergeScheduleItems(local.waistEntries, remote.waistEntries).filter((entry) => entry.deletedAt);
  const waists = [...mergeDatedEntries(local.waistEntries, remote.waistEntries, new Set(deletedWaists.map((entry) => entry.id))), ...deletedWaists]
    .sort((a, b) => a.date.localeCompare(b.date));
  const loadIncrements: NonNullable<TrainingState["loadIncrements"]> = {};
  for (const [key, value] of Object.entries(remote.loadIncrements ?? {})) {
    if (!UNSAFE_KEYS.has(key) && Object.hasOwn(remote.loadIncrements ?? {}, key)) loadIncrements[key] = value;
  }
  for (const [key, value] of Object.entries(local.loadIncrements ?? {})) {
    if (UNSAFE_KEYS.has(key)) continue;
    const remoteValue = Object.hasOwn(loadIncrements, key) ? loadIncrements[key] : undefined;
    if (!remoteValue || timestampValue(value.updatedAt) >= timestampValue(remoteValue.updatedAt)) loadIncrements[key] = value;
  }
  const goals = pickNewestSection(local.goals, remote.goals, local.goalsUpdatedAt, remote.goalsUpdatedAt);
  const coachProfile = pickNewestSection(local.coachProfile, remote.coachProfile, local.coachProfileUpdatedAt, remote.coachProfileUpdatedAt);
  const newestSettings = pickNewestSection(local.settings, remote.settings, local.settingsUpdatedAt, remote.settingsUpdatedAt);
  // Streak goals are dated entries, so an unrelated settings change on the other copy must not erase them.
  const streakGoals = [...new Map([local.settings, remote.settings, newestSettings].flatMap((source) => source.streakGoals ?? []).map((goal) => [goal.from, goal])).values()]
    .sort((a, b) => a.from.localeCompare(b.from)).slice(-MAX_STREAK_GOALS);
  const olderSettings = newestSettings === local.settings ? remote.settings : local.settings;
  const gyms = mergeGyms(newestSettings, olderSettings);
  const [newestSide, olderSide] = newestSettings === local.settings ? [local, remote] : [remote, local];
  const { settings: chosen, settingsChangedAt } = mergeSettings(newestSide, olderSide, timestampValue);
  const settings = refreshActiveGym({
    ...chosen, ...gyms, ...(streakGoals.length ? { streakGoals } : {}),
    ...(chosen.activeGymId && !gyms.gyms?.some((gym) => gym.id === chosen.activeGymId) ? { activeGymId: null } : {}),
    // Whether this device was backed up is not something another copy can say.
    lastBackupAt: local.settings.lastBackupAt,
  }, [local.settings, remote.settings]);
  const localAliasTime = timestampValue(local.exerciseAliasesUpdatedAt);
  const remoteAliasTime = timestampValue(remote.exerciseAliasesUpdatedAt);
  const exerciseAliases: Record<string, string> = {};
  // Both sides' links are kept and the newer side wins per name. Unlinked names are stored as self-links, so they survive this.
  const [newerAliases, olderAliases] = remoteAliasTime > localAliasTime
    ? [remote.exerciseAliases ?? {}, local.exerciseAliases ?? {}]
    : [local.exerciseAliases ?? {}, remote.exerciseAliases ?? {}];
  for (const key of Object.keys(newerAliases)) if (!UNSAFE_KEYS.has(key)) exerciseAliases[key] = newerAliases[key];
  const linkedNames = new Set(Object.keys(exerciseAliases).map(exerciseKey));
  for (const key of Object.keys(olderAliases)) {
    if (UNSAFE_KEYS.has(key) || linkedNames.has(exerciseKey(key))) continue;
    // A link reversed on the newer side would point back here and split the exercise in two.
    const closesLoop = exerciseKey(olderAliases[key]) !== exerciseKey(key)
      && exerciseKey(canonicalExerciseName(olderAliases[key], { ...exerciseAliases })) === exerciseKey(key);
    if (closesLoop) continue;
    exerciseAliases[key] = olderAliases[key];
    linkedNames.add(exerciseKey(key));
  }
  const exerciseAliasesUpdatedAt = pickNewestSection(local.exerciseAliasesUpdatedAt, remote.exerciseAliasesUpdatedAt, local.exerciseAliasesUpdatedAt, remote.exerciseAliasesUpdatedAt);
  const customExercises = mergeScheduleItems(local.customExercises, remote.customExercises);
  const trainingContext = mergeScheduleItems(local.trainingContext, remote.trainingContext);
  const streakBreaks = mergeScheduleItems(local.streakBreaks, remote.streakBreaks);
  return {
    ...remote,
    ...local,
    waistEntries: waists,
    ...(customExercises.length ? { customExercises } : {}),
    ...(trainingContext.length ? { trainingContext } : {}),
    ...(streakBreaks.length ? { streakBreaks } : {}),
    loadIncrements,
    workouts: deduped,
    pendingConflicts: [...new Map([...(remote.pendingConflicts ?? []), ...(local.pendingConflicts ?? [])].map((item) => [item.id, item])).values()].filter((item) => !new Set([...(local.resolvedConflictIds ?? []), ...(remote.resolvedConflictIds ?? [])]).has(item.id)).slice(-MAX_PENDING_CONFLICTS),
    resolvedConflictIds: [...new Set([...(local.resolvedConflictIds ?? []), ...(remote.resolvedConflictIds ?? [])])].slice(-MAX_RESOLVED_CONFLICTS),
    deletedWorkoutIds,
    bodyweightEntries: bodyweights,
    ...(deletedBodyweightIds.length ? { deletedBodyweightIds } : {}),
    benchmarks: mergeScheduleItems(local.benchmarks, remote.benchmarks).map((item) => {
      const left = local.benchmarks?.find((entry) => entry.id === item.id);
      const right = remote.benchmarks?.find((entry) => entry.id === item.id);
      const deletedAttempts = new Set([...(left?.deletedAttemptIds ?? []), ...(right?.deletedAttemptIds ?? [])]);
      const legacy = [left, right].flatMap((entry) => {
        if (!entry?.result || !entry.testedOn) return [];
        if ((entry.attempts ?? []).some((attempt) => attempt.date === entry.testedOn && attempt.result === entry.result)) return [];
        const legacyId = `legacy-${entry.id}-${entry.testedOn}`;
        const other = entry === right ? left : right;
        const clearedOnNewerSide =
          Boolean(other?.deletedAttemptIds?.length)
          && !(other?.attempts?.length)
          && !other?.result
          && !other?.testedOn
          && timestampValue(other?.updatedAt) > timestampValue(entry.updatedAt);
        if (deletedAttempts.has(legacyId) || clearedOnNewerSide) return [];
        return [{ id: legacyId, date: entry.testedOn, result: entry.result, protocol: entry.protocol, updatedAt: entry.updatedAt }];
      });
      const attempts = new Map<string, NonNullable<typeof item.attempts>[number]>();
      for (const attempt of [...legacy, ...(left?.attempts ?? []), ...(right?.attempts ?? [])]) {
        if (deletedAttempts.has(attempt.id)) continue;
        const prior = attempts.get(attempt.id);
        if (!prior || timestampValue(attempt.updatedAt) >= timestampValue(prior.updatedAt)) attempts.set(attempt.id, attempt);
      }
      const ordered = [...attempts.values()].sort((a, b) => a.date.localeCompare(b.date) || timestampValue(a.updatedAt) - timestampValue(b.updatedAt) || a.id.localeCompare(b.id));
      const latest = ordered.at(-1);
      const compactedDeletedAttempts = compactTombstones([...deletedAttempts]);
      return {
        ...item,
        result: latest ? latest.result : (compactedDeletedAttempts.length > 0 ? "" : item.result),
        testedOn: latest ? latest.date : (compactedDeletedAttempts.length > 0 ? null : item.testedOn),
        attempts: ordered,
        ...(compactedDeletedAttempts.length ? { deletedAttemptIds: compactedDeletedAttempts } : {}),
      };
    }),
    activeWorkoutId: deduped.some((workout) => workout.id === activeWorkoutId && workout.status === "active")
      ? activeWorkoutId
      : null,
    goals,
    goalsUpdatedAt: pickNewestSection(local.goalsUpdatedAt, remote.goalsUpdatedAt, local.goalsUpdatedAt, remote.goalsUpdatedAt),
    coachProfile,
    coachProfileUpdatedAt: pickNewestSection(local.coachProfileUpdatedAt, remote.coachProfileUpdatedAt, local.coachProfileUpdatedAt, remote.coachProfileUpdatedAt),
    exerciseAliases,
    ...(exerciseAliasesUpdatedAt ? { exerciseAliasesUpdatedAt } : {}),
    exerciseMuscleOverrides: exerciseMuscleOverrides as Record<string, ExerciseMuscleTarget>,
    scheduleContext,
    settings,
    ...(settingsChangedAt ? { settingsChangedAt } : {}),
    settingsUpdatedAt: pickNewestSection(local.settingsUpdatedAt, remote.settingsUpdatedAt, local.settingsUpdatedAt, remote.settingsUpdatedAt),
  };
};

/** Merge an imported backup into current state so stale backups cannot undo deletes or newer edits. */
const settingsUntouched = (state: TrainingState) => {
  const { lastBackupAt: _backup, lastCoachBriefAt: _brief, ...defaults } = defaultState().settings;
  void _backup; void _brief;
  return Object.entries(defaults).every(([key, value]) => JSON.stringify(state.settings[key as keyof typeof defaults]) === JSON.stringify(value));
};

export const mergeRestoredState = (current: TrainingState, backup: TrainingState): TrainingState => {
  const merged = mergeTrainingStates(current, backup);
  // Old backups carry no change date for these. On a phone where they were never set, the backup's own must not lose to an empty default.
  const neverSet = (time: string) => timestampValue(time) <= 0;
  return {
    ...merged,
    ...(neverSet(current.goalsUpdatedAt) && !current.goals.length ? { goals: backup.goals, goalsUpdatedAt: backup.goalsUpdatedAt } : {}),
    ...(neverSet(current.coachProfileUpdatedAt) && !current.coachProfile.trim() ? { coachProfile: backup.coachProfile, coachProfileUpdatedAt: backup.coachProfileUpdatedAt } : {}),
    ...(neverSet(current.settingsUpdatedAt) && settingsUntouched(current) ? { settingsChangedAt: backup.settingsChangedAt, settings: { ...backup.settings, ...(merged.settings.streakGoals ? { streakGoals: merged.settings.streakGoals } : {}), ...(merged.settings.gyms ? { gyms: merged.settings.gyms } : {}), ...(merged.settings.deletedGyms ? { deletedGyms: merged.settings.deletedGyms } : {}), lastBackupAt: merged.settings.lastBackupAt }, settingsUpdatedAt: backup.settingsUpdatedAt } : {}),
  };
};
