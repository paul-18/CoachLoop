import { formatLoad, performedDistance, performedDuration, performedReps, performedWeight, formatMeasure, minutesText } from "./training-metrics";
import { setDisplayNumbers } from "./completion";
import { segmentMeasure } from "./activity-segments";
import { localDate, type WorkoutSession } from "./training-types";
import { validMeasurementDate } from "./training-workflow";
import { parseRepTarget } from "./rep-target";

const dayName = (date: string, year = false) =>
  new Intl.DateTimeFormat(undefined, { month: "short", day: "numeric", ...(year ? { year: "numeric" } : {}) }).format(new Date(`${date}T12:00:00`));
/** The name a plan gets when it is added to a day without one: "Jan 1 plan". */
export const plainPlanName = (date: string) => `${dayName(date)} plan`;
/** A name the app made from the date moves with the date. A name you typed stays. */
const nameOnDate = (workout: WorkoutSession, date: string) =>
  [plainPlanName(workout.date), `${dayName(workout.date, true)} plan`].includes(workout.name) ? plainPlanName(date) : workout.name;

export function reschedulePlannedWorkout(workout: WorkoutSession, date: string, updatedAt: string): WorkoutSession {
  if (workout.status !== "planned" || !validMeasurementDate(date)) throw new Error("Choose a valid date for a saved plan.");
  return { ...workout, name: nameOnDate(workout, date), date, updatedAt };
}

/** Correct the calendar date without rewriting when work was actually saved. */
export function changeWorkoutDate(workout: WorkoutSession, date: string, today = localDate()): WorkoutSession {
  if (!validMeasurementDate(date) || (workout.status !== "planned" && date > today)) throw new Error("Choose a valid workout date up to today.");
  return { ...workout, name: nameOnDate(workout, date), date, updatedAt: new Date().toISOString() };
}

/** 8 reps is what a plan of 6-8, or 8+, asked for. So is 9/side of 8-10/side, 40 sec of 30-45 sec, and any number of AMRAP. */
function repsAsPlanned(planned: string, actual: string): boolean {
  const plan = planned.trim(), done = actual.trim();
  if (plan === done) return true;
  const target = parseRepTarget(plan), result = parseRepTarget(done);
  if (target && result) {
    if (target.kind === "amrap") return result.kind !== "amrap";
    if (target.kind !== result.kind || target.perSide !== result.perSide) return false;
    const unit = (text: string) => target.kind === "time" && /\d\s*m/i.test(text) ? 60 : 1;
    const value = result.low * unit(done);
    return value >= target.low * unit(plan) && value <= target.high * unit(plan);
  }
  if (!/^\d+$/.test(done)) return false;
  const atLeast = /^(\d+)\s*\+$/.exec(plan);
  return Boolean(atLeast) && Number(done) >= Number(atLeast![1]);
}

/** Numbers filled in from last time are stored like a plan, but a workout nobody planned has nothing to be compared with. */
export const hadPlan = (workout: Pick<WorkoutSession, "startedFromPlan" | "source" | "templateId" | "status">) =>
  Boolean(workout.startedFromPlan || workout.source === "fitlog" || workout.templateId)
  // Skipping a plan clears its mark, but it was a plan.
  || workout.status === "skipped";

/** Only compare completed work that had an actual prescription. Unfinished work has its own review. */
export function planDifferences(workout: WorkoutSession): string[] {
  const changes: string[] = [];
  for (const exercise of workout.exercises) {
    const numbers = setDisplayNumbers(exercise.sets);
    const warmupCount = exercise.sets.filter((s) => s.warmup).length;
    exercise.sets.forEach((set, index) => {
      if (!set.completed || (!set.plannedReps.trim() && set.plannedWeight === null)) return;
      const actualReps = performedReps(set);
      const actualWeight = performedWeight(set);
      const repsChanged = Boolean(set.plannedReps.trim()) && !repsAsPlanned(set.plannedReps, actualReps);
      const weightChanged = set.plannedWeight !== null && (actualWeight === null || Math.abs(actualWeight - set.plannedWeight) > 0.0001);
      if (!repsChanged && !weightChanged) return;
      const format = (weight: number | null, reps: string) => `${formatLoad(set.loadType, weight, set.unit, set.weightMode).replace(/ total$/, "")} × ${reps || "—"}`;
      const setLabel = set.warmup
        ? (warmupCount > 1 ? `Warm-up ${numbers[index]?.short.replace(/^W/, "")}` : "Warm-up")
        : (numbers[index]?.label ?? `Set ${index + 1}`);
      changes.push(`${exercise.name} · ${setLabel}: ${format(set.plannedWeight, set.plannedReps)} → ${format(actualWeight, actualReps)}`);
    });
  }
  for (const activity of workout.cardio) {
    if (!activity.completed || activity.skipped) continue;
    const planned: string[] = [];
    const actual: string[] = [];
    const segmentPlannedDurationMin = activity.segments?.length ? (() => { const total = activity.segments.reduce((sum, segment) => sum + (segment.plannedDurationSec ?? 0), 0); return total > 0 ? total / 60 : null; })() : null;
    const segmentPlannedDistanceKm = activity.segments?.length ? (() => {
      const distanceSegments = activity.segments.filter((segment) => segment.kind !== "rest");
      if (!distanceSegments.length || distanceSegments.some((segment) => segment.plannedDistanceM == null)) return null;
      const total = distanceSegments.reduce((sum, segment) => sum + (segment.plannedDistanceM ?? 0), 0);
      return total > 0 ? total / 1000 : null;
    })() : null;
    const plannedDurationMin = activity.plannedDurationMin ?? segmentPlannedDurationMin;
    const plannedDistanceKm = activity.plannedDistanceKm ?? segmentPlannedDistanceKm;
    const durationIncomplete = activity.segments?.length ? (() => { const measure = segmentMeasure(activity, "duration"); return measure !== null && measure.done > 0 && !measure.fullyRecorded; })() : false;
    const distanceIncomplete = activity.segments?.length ? (() => { const measure = segmentMeasure(activity, "distance"); return measure !== null && measure.done > 0 && !measure.fullyRecorded; })() : false;
    const actualDurationMin = performedDuration(activity);
    if (plannedDurationMin !== null && (actualDurationMin === null || Math.abs(actualDurationMin - plannedDurationMin) > 0.0001)) {
      planned.push(minutesText(plannedDurationMin));
      actual.push(actualDurationMin === null ? (durationIncomplete ? "Not fully recorded" : "— min") : minutesText(actualDurationMin));
    }
    if (plannedDistanceKm !== null && (performedDistance(activity) === null || Math.abs(performedDistance(activity)! - plannedDistanceKm) > 0.0001)) {
      planned.push(`${formatMeasure(plannedDistanceKm)} km`);
      actual.push(performedDistance(activity) === null ? (distanceIncomplete ? "Not fully recorded" : "— km") : `${formatMeasure(performedDistance(activity)!)} km`);
    }
    if (planned.length) changes.push(`${activity.name}: ${planned.join(" · ")} → ${actual.join(" · ")}`);
  }
  return changes;
}
