import { isCrossfit, wodOf } from "./crossfit";
import { hasGenuineTraining, isWorkoutFullySkipped } from "./completion";
import { hyroxSegmentElapsed } from "./hyrox";
import { localDate, timestampMs, type AppSettings, type TrainingState, type WorkoutSession } from "./training-types";

/** Restored logs can contain more than one unfinished session. Never orphan one. */
export function selectedActiveWorkout(state: TrainingState): WorkoutSession | null {
  return state.workouts.find(w => w.status === "active" && w.id === state.activeWorkoutId)
    ?? state.workouts.find(w => w.status === "active") ?? null;
}

export function resumeWorkoutState(state: TrainingState, id: string): TrainingState {
  if (!state.workouts.some(w => w.id === id && w.status === "active")) throw new Error("Choose an unfinished workout to resume");
  return { ...state, activeWorkoutId: id };
}

export function startWorkoutState(state: TrainingState, workout: WorkoutSession, now = new Date().toISOString(), today = localDate(), timezone = Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC", options?: { preserveDate?: boolean }): TrainingState {
  if (workout.isTemplate) throw new Error("Templates cannot be started directly");
  if (state.workouts.some(w => w.status === "active" && w.id !== workout.id)) throw new Error("Finish or discard the active workout first");
  const existing = state.workouts.find(w => w.id === workout.id && !w.isTemplate);
  const wasSavedPlan = Boolean(existing && existing.status === "planned");
  const replaceDate = workout.status === "planned" && !options?.preserveDate;
  const active: WorkoutSession = {
    ...workout, date: replaceDate ? today : workout.date,
    timezone: replaceDate ? timezone : workout.timezone,
    status: "active", startedAt: workout.startedAt ?? now, completedAt: null,
    skippedAt: null, skipReason: "", updatedAt: now,
    // The marks on a saved plan are the plan, so a mark added or removed mid-workout can be told apart later.
    ...(wasSavedPlan ? { exercises: workout.exercises.map(exercise => ({ ...exercise, sets: exercise.sets.map(set => (
      Boolean(set.failure) === Boolean(set.plannedFailure) && Boolean(set.dropSet) === Boolean(set.plannedDropSet)
        ? set
        : { ...set, plannedFailure: set.failure || undefined, plannedDropSet: set.dropSet || undefined })) })) } : {}),
    ...(wasSavedPlan ? {
      startedFromPlan: true,
      originPlannedDate: workout.originPlannedDate ?? workout.date,
      originBlockIds: [...workout.exercises.map(e => e.id), ...workout.cardio.map(a => a.id)],
      originPlan: { exercises: workout.exercises, cardio: workout.cardio, blockOrder: workout.blockOrder },
    } : {}),
  };
  return { ...state, workouts: existing ? state.workouts.map(w => w.id === active.id ? active : w) : [active, ...state.workouts], activeWorkoutId: active.id };
}

export function finishWorkoutState(state: TrainingState, workout: WorkoutSession, now = new Date().toISOString()): TrainingState {
  const existing = state.workouts.find(w => w.id === workout.id);
  if (!existing) throw new Error("This workout is no longer in the log");
  if (existing.status !== "active" && existing.status !== "completed") throw new Error("Only an active or completed workout can be finished");
  const nowMs = timestampMs(now) || Date.now();
  const frozenWorkout = workout.hyrox && workout.hyrox.runningSince !== null
    ? {
        ...workout,
        hyrox: {
          ...workout.hyrox,
          segmentElapsedMs: hyroxSegmentElapsed(workout.hyrox, nowMs),
          runningSince: null,
        },
      }
    : workout;
  const completed: WorkoutSession = { ...frozenWorkout, status: "completed", completedAt: frozenWorkout.completedAt ?? now, skippedAt: null, skipReason: "", originBlockIds: undefined, originPlan: undefined, originPlannedDate: undefined, updatedAt: now };
  const alreadyNoted = state.settings.firstWorkoutNote === "dismissed" || state.settings.firstWorkoutNote === "show";
  const firstReal = !alreadyNoted && hasGenuineTraining(completed) && !state.workouts.some(existing => existing.id !== completed.id && existing.status === "completed" && hasGenuineTraining(existing));
  const next = {
    ...state,
    workouts: state.workouts.map(w => w.id === completed.id ? completed : w),
    settings: firstReal ? { ...state.settings, firstWorkoutNote: "show" as const } : state.settings,
    settingsUpdatedAt: firstReal ? now : state.settingsUpdatedAt,
  };
  return { ...next, activeWorkoutId: selectedActiveWorkout(next)?.id ?? null };
}

/** F-F-2: Allows finishing an active workout when every set and activity was explicitly skipped. */
export function finishSkippedWorkoutState(state: TrainingState, workout: WorkoutSession, now = new Date().toISOString()): TrainingState {
  const existing = state.workouts.find(w => w.id === workout.id);
  if (!existing) throw new Error("This workout is no longer in the log");
  if (existing.status !== "active") throw new Error("Only an active workout can be marked skipped");
  const nowMs = timestampMs(now) || Date.now();
  const frozenWorkout = workout.hyrox && workout.hyrox.runningSince !== null
    ? {
        ...workout,
        hyrox: {
          ...workout.hyrox,
          segmentElapsedMs: hyroxSegmentElapsed(workout.hyrox, nowMs),
          runningSince: null,
        },
      }
    : workout;
  const skipped: WorkoutSession = {
    ...frozenWorkout,
    status: "skipped",
    skippedAt: frozenWorkout.skippedAt ?? now,
    completedAt: null,
    originBlockIds: undefined, originPlan: undefined,
    startedFromPlan: undefined,
    originPlannedDate: undefined,
    updatedAt: now,
  };
  const next = {
    ...state,
    workouts: state.workouts.map(w => w.id === skipped.id ? skipped : w),
  };
  return { ...next, activeWorkoutId: selectedActiveWorkout(next)?.id ?? null };
}

/** What a finish changed, so it can be taken back. */
export interface FinishUndo { before: WorkoutSession; after: WorkoutSession; settingsBefore: AppSettings; settingsAfter: AppSettings }

export function rememberFinish(before: TrainingState, after: TrainingState, id: string): FinishUndo | null {
  const was = before.workouts.find(w => w.id === id && w.status === "active"), is = after.workouts.find(w => w.id === id);
  return was && is && is.status !== "active" ? { before: was, after: is, settingsBefore: before.settings, settingsAfter: after.settings } : null;
}

/** Only while nobody has edited or deleted the finished workout, and no other workout is open. */
export function canUndoFinish(state: TrainingState, undo: FinishUndo): boolean {
  return !selectedActiveWorkout(state) && state.workouts.some(w => w.id === undo.after.id && w.status === undo.after.status && w.updatedAt === undo.after.updatedAt);
}

/** Opens the workout again as it was. Settings changed since the finish stay. */
export function undoFinishState(state: TrainingState, undo: FinishUndo, now = new Date().toISOString()): TrainingState {
  if (!canUndoFinish(state, undo)) return state;
  // A HYROX clock stays paused: the time since the finish was not raced.
  const reopened: WorkoutSession = { ...undo.before, ...(undo.after.hyrox ? { hyrox: undo.after.hyrox } : {}), updatedAt: now };
  const { settingsBefore, settingsAfter } = undo;
  const note = settingsBefore.firstWorkoutNote !== settingsAfter.firstWorkoutNote && state.settings.firstWorkoutNote === settingsAfter.firstWorkoutNote;
  const split = settingsBefore.splitRotation && settingsAfter.splitRotation
    && settingsBefore.splitRotation.updatedAt !== settingsAfter.splitRotation.updatedAt && state.settings.splitRotation?.updatedAt === settingsAfter.splitRotation.updatedAt;
  return {
    ...state,
    workouts: state.workouts.map(w => w.id === reopened.id ? reopened : w),
    activeWorkoutId: reopened.id,
    ...(note || split ? {
      settings: { ...state.settings, ...(note ? { firstWorkoutNote: settingsBefore.firstWorkoutNote } : {}), ...(split ? { splitRotation: { ...settingsBefore.splitRotation!, updatedAt: now } } : {}) },
      settingsUpdatedAt: now,
    } : {}),
  };
}

/** Undo of "Returned to planned workouts". Only a plan nobody has started, skipped or deleted since comes back. When another workout is open by now, this one stays in the plan with its sets, so there is never a second open workout. */
export function reopenReturnedPlanState(state: TrainingState, snapshot: WorkoutSession, now = new Date().toISOString()): TrainingState {
  if (!state.workouts.some(w => w.id === snapshot.id && w.status === "planned")) return state;
  const open = selectedActiveWorkout(state);
  return {
    ...state,
    workouts: state.workouts.map(w => w.id !== snapshot.id ? w : open
      ? { ...snapshot, date: w.date, status: "planned" as const, startedAt: null, completedAt: null, startedFromPlan: undefined, originPlannedDate: undefined, originBlockIds: undefined, originPlan: undefined, updatedAt: now }
      : { ...snapshot, updatedAt: now }),
    activeWorkoutId: open ? state.activeWorkoutId : snapshot.id,
  };
}

export function skipPlannedWorkoutState(state: TrainingState, id: string, reason: string, skippedAt = new Date().toISOString()): TrainingState {
  if (!state.workouts.some(w => w.id === id && w.status === "planned" && !w.isTemplate)) return state;
  return {
    ...state,
    workouts: state.workouts.map(w => w.id === id && w.status === "planned" && !w.isTemplate
      ? { ...w, status: "skipped" as const, skippedAt, skipReason: reason, startedAt: null, completedAt: null, startedFromPlan: undefined, originPlannedDate: undefined, updatedAt: skippedAt }
      : w),
  };
}

export function discardWorkoutState(state: TrainingState, id: string): TrainingState {
  if (!state.workouts.some(w => w.id === id && w.status === "active")) throw new Error("Only an unfinished workout can be discarded");
  const next = { ...state, workouts: state.workouts.filter(w => w.id !== id), deletedWorkoutIds: [...new Set([...state.deletedWorkoutIds, id])] };
  return { ...next, activeWorkoutId: selectedActiveWorkout(next)?.id ?? null };
}

/** Puts items back at the place they had, after the nearest one before them that is still there. */
function putBack<T extends { id: string }>(now: readonly T[], plan: readonly T[]): T[] {
  const list = [...now];
  plan.forEach((item, index) => {
    if (list.some((other) => other.id === item.id)) return;
    const before = plan.slice(0, index).reverse().find((other) => list.some((entry) => entry.id === other.id));
    list.splice(before ? list.findIndex((entry) => entry.id === before.id) + 1 : 0, 0, item);
  });
  return list;
}
/** A plan that goes back to the queue is the whole plan: exercises, sets and activities taken out during the workout return. */
function withRemovedParts(workout: WorkoutSession): WorkoutSession {
  const plan = workout.originPlan;
  if (!plan) return workout;
  const exercises = putBack(workout.exercises, plan.exercises).map((exercise) => {
    const planned = plan.exercises.find((item) => item.id === exercise.id);
    return planned ? { ...exercise, sets: putBack(exercise.sets, planned.sets), deletedSetIds: undefined } : exercise;
  });
  return { ...workout, exercises, cardio: putBack(workout.cardio, plan.cardio), blockOrder: putBack(workout.blockOrder, plan.blockOrder), deletedExerciseIds: undefined, deletedActivityIds: undefined };
}

/** F-1: Discarding an active session started from a planned workout returns the clean plan to the planned queue instead of deleting it. */
export function discardOrRestoreWorkoutState(state: TrainingState, id: string, now = new Date().toISOString()): { state: TrainingState; restoredPlan: boolean } {
  let target = state.workouts.find(w => w.id === id && w.status === "active");
  if (!target) throw new Error("Only an unfinished workout can be discarded");
  if (!target.startedFromPlan) {
    return { state: discardWorkoutState(state, id), restoredPlan: false };
  }
  target = withRemovedParts(target);
  const originIds = target.originBlockIds?.length ? new Set(target.originBlockIds) : null;
  const normalizeName = (value: string) => value.trim().toLocaleLowerCase();
  const findOriginal = (rep: (typeof target.exercises)[number]) =>
    (rep.substitutedForId
      ? target.exercises.find(ex => ex.id !== rep.id && ex.id === rep.substitutedForId)
      : undefined)
    ?? target.exercises.find(ex => ex.id !== rep.id && normalizeName(ex.name) === normalizeName(rep.substitutedFor!));
  const dropExerciseIds = new Set<string>();
  const keptGymBusySupersets = new Map<string, string>();
  for (const rep of target.exercises) {
    if (!rep.substitutedFor?.trim() || rep.substitutionReason === "plan_change") continue;
    dropExerciseIds.add(rep.id);
    if (rep.supersetId) {
      const original = findOriginal(rep);
      if (original && !original.supersetId) keptGymBusySupersets.set(original.id, rep.supersetId);
    }
  }
  const keptPlanChangeSupersets = new Map<string, string>();
  const keptPlanChangeIds = new Set<string>();
  const replacedByPlanChange = new Set<string>();
  for (const rep of target.exercises) {
    if (!rep.substitutedFor?.trim() || rep.substitutionReason !== "plan_change") continue;
    keptPlanChangeIds.add(rep.id);
    const original = findOriginal(rep);
    if (original) {
      dropExerciseIds.add(original.id);
      replacedByPlanChange.add(original.id);
    }
  }
  for (const rep of target.exercises) {
    if (!keptPlanChangeIds.has(rep.id) || dropExerciseIds.has(rep.id) || rep.supersetId) continue;
    let cursor: (typeof target.exercises)[number] | undefined = rep;
    const seen = new Set<string>([rep.id]);
    while (cursor?.substitutedFor?.trim()) {
      const prev = findOriginal(cursor);
      if (!prev || seen.has(prev.id)) break;
      seen.add(prev.id);
      if (prev.supersetId) {
        keptPlanChangeSupersets.set(rep.id, prev.supersetId);
        break;
      }
      cursor = prev;
    }
  }
  if (originIds) {
    for (const ex of target.exercises) {
      if (!originIds.has(ex.id) && (!keptPlanChangeIds.has(ex.id) || replacedByPlanChange.has(ex.id))) {
        dropExerciseIds.add(ex.id);
      }
    }
  }
  const dropActivityIds = new Set(
    originIds ? target.cardio.filter(a => !originIds.has(a.id)).map(a => a.id) : [],
  );
  const restored: WorkoutSession = {
    ...target,
    status: "planned",
    date: target.originPlannedDate ?? target.date,
    notes: "",
    sessionRpe: "",
    startedAt: null,
    completedAt: null,
    skippedAt: null,
    skipReason: "",
    startedFromPlan: undefined,
    originPlannedDate: undefined,
    originBlockIds: undefined, originPlan: undefined,
    updatedAt: now,
    blockOrder: target.blockOrder.filter(block =>
      !(block.type === "exercise" && dropExerciseIds.has(block.id))
      && !(block.type === "activity" && dropActivityIds.has(block.id)),
    ),
    exercises: target.exercises
      .filter(exercise => !dropExerciseIds.has(exercise.id))
      .map(exercise => {
        const nextExercise = {
          ...exercise,
          ...(keptPlanChangeSupersets.has(exercise.id)
            ? { supersetId: keptPlanChangeSupersets.get(exercise.id) }
            : keptGymBusySupersets.has(exercise.id)
              ? { supersetId: keptGymBusySupersets.get(exercise.id) }
              : {}),
          notes: "",
          sets: exercise.sets.map(set => ({
            ...set,
            actualReps: "",
            actualWeight: null,
            rpe: "",
            rir: "",
            failure: set.plannedFailure,
            dropSet: set.plannedDropSet,
            notes: "",
            completed: false,
            skipped: false,
            completedAsPlanned: false,
            updatedAt: now,
          })),
          updatedAt: now,
        };
        if (keptPlanChangeIds.has(exercise.id)) {
          delete nextExercise.substitutedFor;
          delete nextExercise.substitutedForId;
          delete nextExercise.substitutionReason;
        }
        return nextExercise;
      }),
    cardio: target.cardio
      .filter(activity => !dropActivityIds.has(activity.id))
      .map(activity => ({
        ...activity,
        notes: "",
        actualDurationMin: null,
        actualDistanceKm: null,
        averageHr: null,
        elevationM: null,
        speedKmh: null,
        pace: "",
        effort: "",
        roundsDone: undefined,
        roundMinutes: undefined,
        extraReps: undefined,
        completed: false,
        completedAsPlanned: false,
        skipped: false,
        efforts: activity.efforts?.map(effort => ({
          ...effort,
          actualDistanceM: null,
          actualDurationSec: null,
          actualLoad: null,
          actualLevel: undefined,
          completed: false,
        })),
        segments: activity.segments?.map(segment => ({
          ...segment,
          actualDurationSec: null,
          actualDistanceM: null,
          status: "unknown" as const,
        })),
        externalSourceId: undefined,
        updatedAt: now,
      })),
    ...(target.hyrox ? {
      hyrox: {
        ...target.hyrox,
        runningSince: null,
        segmentElapsedMs: 0,
        started: false,
        modified: false,
        paused: false,
        endedEarly: false,
        segments: target.hyrox.segments.map((segment) => ({ ...segment, splitMs: null, corrected: false })),
      },
    } : {}),
  };
  const next: TrainingState = {
    ...state,
    workouts: state.workouts.map(w => (w.id === id ? restored : w)),
  };
  return { state: { ...next, activeWorkoutId: selectedActiveWorkout(next)?.id ?? null }, restoredPlan: true };
}

export function sortCompletedWorkoutsNewestFirst(
  workouts: WorkoutSession[],
  maxDate?: string,
): WorkoutSession[] {
  return [...workouts]
    .filter((w) => w.status === "completed" && !isWorkoutFullySkipped(w) && (!maxDate || w.date <= maxDate))
    .sort((a, b) => {
      const dateCmp = b.date.localeCompare(a.date);
      if (dateCmp !== 0) return dateCmp;
      const bTime = timestampMs(b.completedAt ?? b.updatedAt ?? b.createdAt) || 0;
      const aTime = timestampMs(a.completedAt ?? a.updatedAt ?? a.createdAt) || 0;
      if (bTime !== aTime) return bTime - aTime;
      return a.id.localeCompare(b.id);
    });
}

export function latestCompletedWorkout(
  workouts: WorkoutSession[],
  maxDate?: string,
): WorkoutSession | null {
  return sortCompletedWorkoutsNewestFirst(workouts, maxDate)[0] ?? null;
}

/** Opened by mistake: one activity with nothing logged in it. Leaving it puts everything back as it was. */
export function isUntouchedActivity(workout: WorkoutSession | null | undefined): boolean {
  if (!workout || workout.status !== "active" || workout.exercises.length || workout.cardio.length !== 1 || workout.hyrox) return false;
  const activity = workout.cardio[0]!;
  if (!workout.startedFromPlan && !isCrossfit(activity) && quickActivityId(workout) !== activity.id) return false;
  if (workout.notes.trim() || workout.sessionRpe.trim() || activity.completed || activity.skipped || activity.notes.trim() || activity.effort.trim()) return false;
  if (activity.roundsDone || activity.extraReps || activity.roundMinutes) return false;
  if ([activity.actualDurationMin, activity.actualDistanceKm, activity.averageHr, activity.elevationM, activity.speedKmh].some((value) => value != null)) return false;
  if (activity.efforts?.some((effort) => effort.completed || effort.actualDistanceM !== null || effort.actualLoad !== null || effort.actualDurationSec !== null)) return false;
  if (activity.segments?.some((segment) => segment.status !== "unknown" || segment.actualDurationSec != null || segment.actualDistanceM != null)) return false;
  // Without a plan to go back to, anything you set up yourself is kept.
  return workout.startedFromPlan === true || (activity.ruckLoad === null && !activity.segments?.length && (!isCrossfit(activity) || !wodOf(activity).moves.length));
}

/** The activity of a workout started with one tap (Log a run, Log something else), so it opens on the same small screen every time. */
export function quickActivityId(workout: WorkoutSession | null | undefined): string | null {
  if (!workout || workout.source !== "manual" || workout.startedFromPlan || workout.hyrox || workout.exercises.length || workout.cardio.length !== 1) return null;
  const activity = workout.cardio[0]!;
  // The small screen has no place for a plan, so anything that came with one opens in the full editor.
  if (activity.intervals.trim() || activity.coachNotes.trim() || activity.plannedDurationMin !== null || activity.plannedDistanceKm !== null) return null;
  // "Training session" and "Dec 24 session" are blank workouts someone added one activity to.
  return / session$/.test(workout.name) && !/^training session$|\d/i.test(workout.name) ? activity.id : null;
}
