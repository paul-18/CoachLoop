import { canonicalExerciseName } from "./exercise-identity";
import { dateInWindow } from "./training-insights";
import { parseExactReps, performedReps } from "./training-metrics";
import { localDate, type TrainingState } from "./training-types";
import { hasTrainingEvidence, hasCompletedActivityWork } from "./completion";

/** A log summary, not a readiness or fatigue score. Missing effort remains unknown. */
export function weeklyTrainingSignals(state: TrainingState, today = localDate()) {
  const workouts = state.workouts.filter((item) => item.status === "completed" && hasTrainingEvidence(item) && dateInWindow(item.date, 7, today));
  const hard = (value: string) => Number(value) >= 7 && Number(value) <= 10;
  const hardEnduranceDates = workouts.filter((item) => item.cardio.some((entry) => hasCompletedActivityWork(entry) && ["run", "ruck", "water_polo"].includes(entry.activityType) && hard(entry.effort))).map((item) => item.date);
  const lowerLiftingDates = workouts.filter((item) => item.exercises.some((exercise) => {
    const resolved = `${exercise.name} ${canonicalExerciseName(exercise.name, state.exerciseAliases)}`;
    return /\b(squats?|deadlifts?|leg press|lunges?|split squats?|romanian|rdls?)\b/i.test(resolved) && exercise.sets.some((set) => set.completed && !set.skipped && !set.warmup && parseExactReps(performedReps(set)) !== null);
  })).map((item) => item.date);
  const day = (date: string) => Date.parse(`${date}T12:00:00Z`) / 86400000;
  return {
    loggedSessions: workouts.length,
    overlap: hardEnduranceDates.some((runDate) => lowerLiftingDates.some((liftDate) => Math.abs(day(runDate) - day(liftDate)) <= 1)),
  };
}
