import { hasCompletedActivityWork, hasDoneWork, isRecordedWorkingSet, performedDuration } from "./completion";
import { allWorkoutPersonalRecords, recordTitle, topRecords } from "./personal-records";
import { coverageTarget, type MuscleGroup } from "./training-coverage";
import { localDateDaysEarlier } from "./training-insights";
import type { TrainingState, WorkoutSession } from "./training-types";
import { monSunBounds } from "./weekly-summary";

export interface LastWeek { workouts: number; sets: number; minutes: number; bests: number; best: { title: string; result: string } | null }

/** Last week's result, until the first workout of this week. Null when there is nothing good to say. */
export function lastWeekRecap(state: TrainingState, today: string): LastWeek | null {
  const { start } = monSunBounds(today);
  const from = localDateDaysEarlier(7, start);
  const done = state.workouts.filter((workout) => workout.status === "completed" && !workout.isTemplate && workout.date >= from && workout.date <= today && hasDoneWork(workout));
  if (!done.length || done.some((workout) => workout.date >= start)) return null;
  const all = allWorkoutPersonalRecords(state);
  const records = topRecords(done.sort((a, b) => a.date.localeCompare(b.date)).flatMap((workout) => all.get(workout.id) ?? []), state.exerciseAliases);
  const top = records.find((record) => record.kind === "Load PR" || record.kind === "Less help PR") ?? records[0];
  return {
    workouts: done.length,
    sets: done.reduce((sum, workout) => sum + workout.exercises.reduce((all, exercise) => all + exercise.sets.filter(isRecordedWorkingSet).length, 0), 0),
    minutes: Math.round(done.reduce((sum, workout) => sum + workout.cardio.reduce((all, activity) => all + (hasCompletedActivityWork(activity) ? performedDuration(activity) ?? 0 : 0), 0), 0)),
    bests: records.length,
    best: top ? { title: recordTitle(top), result: top.result } : null,
  };
}

/** The muscles one or more workouts trained most, main ones only. */
export function musclesTrained(state: TrainingState, workouts: WorkoutSession | readonly WorkoutSession[], limit = 3): MuscleGroup[] {
  const sets = new Map<MuscleGroup, number>();
  for (const exercise of [workouts].flat().flatMap((workout) => workout.exercises)) {
    const done = exercise.sets.filter(isRecordedWorkingSet).length;
    if (done) for (const muscle of coverageTarget(state, exercise.name)?.primary ?? []) sets.set(muscle, (sets.get(muscle) ?? 0) + done);
  }
  return [...sets].sort((a, b) => b[1] - a[1]).slice(0, limit).map(([muscle]) => muscle);
}

const AREAS: ReadonlyArray<readonly [string, readonly MuscleGroup[]]> = [
  ["Chest", ["Chest"]], ["Back", ["Lats", "Upper back"]], ["Shoulders", ["Front delts", "Side delts", "Rear delts"]], ["Legs", ["Quads", "Hamstrings", "Glutes"]],
];
const RESTED_DAYS = 2;
/** Longer ago is a break, not rest, and Today never points at what was missed. */
const RECENT_DAYS = 7;

/** Big muscle areas trained lately that have had at least two days off, longest first. Helping along counts as training. */
export function restedAreas(state: TrainingState, today: string, limit = 2): Array<{ area: string; days: number }> {
  const from = localDateDaysEarlier(RECENT_DAYS + 1, today);
  const last = new Map<MuscleGroup, string>();
  for (const workout of state.workouts) {
    if (workout.status !== "completed" || workout.date < from || workout.date > today) continue;
    for (const exercise of workout.exercises) {
      if (!exercise.sets.some(isRecordedWorkingSet)) continue;
      const target = coverageTarget(state, exercise.name);
      for (const muscle of [...(target?.primary ?? []), ...(target?.secondary ?? [])]) if ((last.get(muscle) ?? "") < workout.date) last.set(muscle, workout.date);
    }
  }
  return AREAS.flatMap(([area, muscles]) => {
    const date = muscles.map((muscle) => last.get(muscle) ?? "").reduce((a, b) => a > b ? a : b);
    // Trained on Monday, now Thursday: Tuesday and Wednesday were off.
    const days = date ? Math.round((Date.parse(`${today}T12:00:00Z`) - Date.parse(`${date}T12:00:00Z`)) / 86_400_000) - 1 : 0;
    return days >= RESTED_DAYS && days <= RECENT_DAYS ? [{ area, days }] : [];
  }).sort((a, b) => b.days - a.days).slice(0, limit);
}

/** "Legs have had 4 days off, chest 2." */
export function restedLine(areas: ReadonlyArray<{ area: string; days: number }>): string {
  const [first, second] = areas;
  if (!first) return "";
  const one = !["Legs", "Shoulders"].includes(first.area);
  if (!second) return `${first.area} ${one ? "has" : "have"} had ${first.days} days off.`;
  return first.days === second.days ? `${first.area} and ${second.area.toLowerCase()} have had ${first.days} days off.` : `${first.area} ${one ? "has" : "have"} had ${first.days} days off, ${second.area.toLowerCase()} ${second.days}.`;
}
