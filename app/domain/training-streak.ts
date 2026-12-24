import { localDate, type AppSettings, type TrainingState } from "./training-types";
import { hasTrainingEvidence } from "./completion";
import { validMeasurementDate } from "./training-workflow";

export const DEFAULT_STREAK_DAYS = 5;
/** The most entries a backup may hold; the oldest go first. */
export const MAX_STREAK_GOALS = 1000;
export const STREAK_DAY_OPTIONS = [1, 2, 3, 4, 5, 6, 7] as const;

function monday(date: string) {
  const day = new Date(`${date}T12:00:00Z`);
  day.setUTCDate(day.getUTCDate() - ((day.getUTCDay() + 6) % 7));
  return day.toISOString().slice(0, 10);
}

function priorWeek(start: string) {
  const date = new Date(`${start}T12:00:00Z`);
  date.setUTCDate(date.getUTCDate() - 7);
  return date.toISOString().slice(0, 10);
}

/** The goal in force for the week starting on this Monday. */
function goalForWeek(goals: AppSettings["streakGoals"], week: string) {
  let best: { from: string; days: number } | undefined;
  for (const goal of goals ?? []) if (goal.from <= week && (!best || goal.from >= best.from)) best = goal;
  return best?.days ?? DEFAULT_STREAK_DAYS;
}

/** Applies from this week on, so lowering the goal cannot inflate past weeks and raising it cannot erase them. */
export function withStreakGoal(settings: AppSettings, days: number, today = localDate()): AppSettings {
  const from = monday(today);
  const kept = (settings.streakGoals ?? []).filter((goal) => goal.from < from).sort((a, b) => a.from.localeCompare(b.from));
  // Once a goal was ever set, going back is written down too: an older backup must not bring the other goal back.
  const isPlainDefault = !settings.streakGoals?.length && days === DEFAULT_STREAK_DAYS;
  return { ...settings, streakGoals: isPlainDefault ? [] : [...kept, { from, days }].slice(-MAX_STREAK_GOALS) };
}

/** Completed calendar days, not sessions; a planned rest day does not break a streak. */
export function trainingWeekStreak(state: TrainingState, today = localDate()) {
  const weeks = new Map<string, Set<string>>();
  for (const workout of state.workouts) {
    if (workout.status !== "completed" || !hasTrainingEvidence(workout) || workout.date > today || !validMeasurementDate(workout.date)) continue;
    const key = monday(workout.date);
    if (!weeks.has(key)) weeks.set(key, new Set());
    weeks.get(key)!.add(workout.date);
  }
  const currentWeek = monday(today);
  const rawDaysThisWeek = weeks.get(currentWeek)?.size ?? 0;
  const goals = state.settings.streakGoals;
  const targetDays = goalForWeek(goals, currentWeek);
  const daysThisWeek = Math.min(rawDaysThisWeek, targetDays);
  let cursor = rawDaysThisWeek >= targetDays ? currentWeek : priorWeek(currentWeek);
  let count = 0;
  while ((weeks.get(cursor)?.size ?? 0) >= goalForWeek(goals, cursor) && count < 520) {
    count += 1;
    cursor = priorWeek(cursor);
  }
  return { weeks: count, daysThisWeek, targetDays };
}
