import { hasGenuineTraining } from "./completion";
import { hyroxSegmentElapsed } from "./hyrox";
import { localDate, timestampMs, type TrainingState, type WorkoutSession } from "./training-types";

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
  if (state.workouts.some(w => w.status === "active" && w.id !== workout.id)) throw new Error("Finish or discard the active workout first");
  const replaceDate = workout.status === "planned" && !options?.preserveDate;
  const active: WorkoutSession = {
    ...workout, date: replaceDate ? today : workout.date,
    timezone: replaceDate ? timezone : workout.timezone,
    status: "active", startedAt: workout.startedAt ?? now, completedAt: null,
    skippedAt: null, skipReason: "", updatedAt: now,
  };
  const exists = state.workouts.some(w => w.id === active.id);
  return { ...state, workouts: exists ? state.workouts.map(w => w.id === active.id ? active : w) : [active, ...state.workouts], activeWorkoutId: active.id };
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
  const completed: WorkoutSession = { ...frozenWorkout, status: "completed", completedAt: frozenWorkout.completedAt ?? now, skippedAt: null, skipReason: "", updatedAt: now };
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

export function skipPlannedWorkoutState(state: TrainingState, id: string, reason: string, skippedAt = new Date().toISOString()): TrainingState {
  if (!state.workouts.some(w => w.id === id && w.status === "planned")) return state;
  return {
    ...state,
    workouts: state.workouts.map(w => w.id === id && w.status === "planned"
      ? { ...w, status: "skipped" as const, skippedAt, skipReason: reason, startedAt: null, completedAt: null, updatedAt: skippedAt }
      : w),
  };
}

export function discardWorkoutState(state: TrainingState, id: string): TrainingState {
  if (!state.workouts.some(w => w.id === id && w.status === "active")) throw new Error("Only an unfinished workout can be discarded");
  const next = { ...state, workouts: state.workouts.filter(w => w.id !== id), deletedWorkoutIds: [...new Set([...state.deletedWorkoutIds, id])] };
  return { ...next, activeWorkoutId: selectedActiveWorkout(next)?.id ?? null };
}
