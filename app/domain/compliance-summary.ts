import { isWorkoutFullySkipped, nonSubstitutedWorkoutSets } from "./completion";
import { effortOver, effortRecorded, setsWithEffortTarget } from "./effort-target";
import { hadPlan, planDifferences } from "./plan-review";
import { timestampMs, type WorkoutSession } from "./training-types";

export interface WorkoutComplianceSummary {
  badge: string | null;
  detail: string | null;
  sessionOrdinal: string | null;
}

function ordinalLabel(index: number): string {
  const n = index + 1;
  if (n === 1) return "1st session";
  if (n === 2) return "2nd session";
  if (n === 3) return "3rd session";
  return `${n}th session`;
}

export function workoutComplianceSummary(
  workout: WorkoutSession,
  sameDayCompleted: readonly WorkoutSession[],
): WorkoutComplianceSummary {
  if (workout.status !== "completed" || isWorkoutFullySkipped(workout)) {
    return { badge: null, detail: null, sessionOrdinal: null };
  }

  const orderedSameDay = [...sameDayCompleted]
    .filter((w) => w.status === "completed" && !isWorkoutFullySkipped(w))
    .sort((a, b) => {
      const ta = timestampMs(a.completedAt ?? a.updatedAt ?? a.createdAt) || 0;
      const tb = timestampMs(b.completedAt ?? b.updatedAt ?? b.createdAt) || 0;
      return ta - tb || a.id.localeCompare(b.id);
    });

  const dayIdx = orderedSameDay.findIndex((w) => w.id === workout.id);
  const sessionOrdinal = orderedSameDay.length > 1 && dayIdx >= 0 ? ordinalLabel(dayIdx) : null;

  if (!hadPlan(workout)) {
    return { badge: null, detail: null, sessionOrdinal };
  }

  // The same sets as the bar at the top of the workout: sets done before a swap count, sets the swap replaced do not.
  const workingSets = nonSubstitutedWorkoutSets(workout).filter((s) => !s.warmup);
  const doneSets = workingSets.filter((s) => s.completed && !s.skipped).length;
  const skippedSets = workingSets.filter((s) => s.skipped && !s.completed).length;
  const totalSets = workingSets.length;

  const doneActivities = workout.cardio.filter((c) => c.completed && !c.skipped).length;
  const skippedActivities = workout.cardio.filter((c) => c.skipped).length;
  const totalActivities = workout.cardio.length;

  // A different warm-up is not a different workout.
  const diffs = planDifferences(workout).filter((change) => !change.includes(" · Warm-up"));
  const hasSwaps = workout.exercises.some((ex) => Boolean(ex.substitutedFor));

  const hasIncompleteSegments = workout.cardio.some((c) => (c.segments ?? []).some((s) => s.status === "skipped" || s.status === "unknown"));

  if (
    diffs.length === 0
    && skippedSets === 0
    && skippedActivities === 0
    && !hasIncompleteSegments
    && !hasSwaps
    && doneSets === totalSets
    && doneActivities === totalActivities
    && (totalSets > 0 || totalActivities > 0)
  ) {
    const asked = setsWithEffortTarget(workingSets);
    const badge = asked.some((set) => (effortOver(set) ?? 0) >= 1) ? "Harder than planned"
      : asked.length && !asked.some(effortRecorded) ? "Reps and load as planned" : "As prescribed";
    return { badge, detail: null, sessionOrdinal };
  }

  const badgeParts: string[] = [];
  if (totalSets > 0) badgeParts.push(`${doneSets}/${totalSets} sets`);
  if (totalActivities > 0) badgeParts.push(`${doneActivities}/${totalActivities} ${totalActivities === 1 ? "activity" : "activities"}`);
  if (skippedSets > 0) badgeParts.push(`${skippedSets} skipped`);
  const badge = badgeParts.join(" · ") || "Completed";

  const detail = diffs.length > 0 ? diffs.slice(0, 2).join(" · ") : null;
  return { badge, detail, sessionOrdinal };
}
