import { localDate, type AppSettings, type StreakBreak, type TrainingState } from "./training-types";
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

export const MAX_FREEZES = 2;
export const WEEKS_PER_FREEZE = 4;
/** This many days away and the week cannot break the streak at all. */
const WEEK_OFF_DAYS = 5;
export const PAUSE_REASONS = [["rest", "Rest"], ["sick", "Sick"], ["away", "Away"]] as const;

export const weekOf = monday;
export function addDays(date: string, days: number) {
  const day = new Date(`${date}T12:00:00Z`);
  day.setUTCDate(day.getUTCDate() + days);
  return day.toISOString().slice(0, 10);
}
export const daysBetween = (start: string, end: string) => Math.round((Date.parse(`${end}T12:00:00Z`) - Date.parse(`${start}T12:00:00Z`)) / 86_400_000) + 1;

export const livePauses = (breaks: readonly StreakBreak[] = []) => breaks.filter((item) => !item.deletedAt && item.kind !== "freeze").sort((a, b) => a.start.localeCompare(b.start) || a.id.localeCompare(b.id));
export const plannedFreezes = (breaks: readonly StreakBreak[] = []) => new Map(breaks.filter((item) => !item.deletedAt && item.kind === "freeze").map((item) => [monday(item.start), item]));

/** The goal for one week, made smaller by the days away but never below half. */
export function weekPlan(state: Pick<TrainingState, "settings" | "streakBreaks">, week: string) {
  const goal = goalForWeek(state.settings.streakGoals, week), end = addDays(week, 6);
  const pauses = livePauses(state.streakBreaks).filter((item) => item.start <= end && item.end >= week);
  const paused = pauses.length ? [0, 1, 2, 3, 4, 5, 6].filter((offset) => { const day = addDays(week, offset); return pauses.some((item) => item.start <= day && item.end >= day); }).length : 0;
  return { goal, paused, need: Math.max(Math.ceil(goal / 2), Math.round(goal * (7 - paused) / 7)), off: paused >= WEEK_OFF_DAYS };
}

export type WeekMark = "full" | "freeze" | "pause";

/** Goes through the log week by week. Freezes are worked out from the log each time, so editing an old workout or pause puts everything right by itself. */
export function streakDetails(state: TrainingState, today = localDate()) {
  const trained = new Map<string, Set<string>>();
  for (const workout of state.workouts) {
    if (workout.status !== "completed" || !hasTrainingEvidence(workout) || workout.date > today || !validMeasurementDate(workout.date)) continue;
    const key = monday(workout.date);
    if (!trained.has(key)) trained.set(key, new Set());
    trained.get(key)!.add(workout.date);
  }
  const currentWeek = monday(today), plan = weekPlan(state, currentWeek), planned = plannedFreezes(state.streakBreaks);
  const marks = new Map<string, WeekMark>();
  let weeks = 0, freezes = 0, progress = 0, earnedWeek: string | null = null, savedWeek: string | null = null;
  const oldest = addDays(currentWeek, -7 * 1040), first = [...trained.keys()].sort()[0] ?? currentWeek;
  for (let week = first < oldest ? oldest : first; week <= currentWeek; week = addDays(week, 7)) {
    const { need, off } = weekPlan(state, week);
    if ((trained.get(week)?.size ?? 0) >= need) {
      marks.set(week, "full");
      weeks += 1;
      if (freezes < MAX_FREEZES && ++progress === WEEKS_PER_FREEZE) { freezes += 1; progress = 0; earnedWeek = week; }
    } else if (off) marks.set(week, "pause");
    else if (week === currentWeek) { if (planned.has(week) && freezes > 0) marks.set(week, "freeze"); }
    else {
      progress = 0;
      if (freezes > 0) { freezes -= 1; marks.set(week, "freeze"); savedWeek = week; }
      else weeks = 0;
    }
  }
  const upcoming = [...planned.keys()].filter((week) => week >= currentWeek && marks.get(week) !== "full" && !weekPlan(state, week).off).sort();
  return {
    weeks, marks, freezes, earnedWeek, savedWeek,
    /** Planned weeks that still have a freeze for them, the first week first; an earlier bad week may have used it. */
    setAside: new Set(upcoming.slice(0, freezes)),
    /** Saved freezes that are not already set aside for a week. */
    ready: Math.max(0, freezes - upcoming.length),
    /** Full weeks still to go for the next freeze; null while no more can be saved. */
    weeksToFreeze: freezes >= MAX_FREEZES ? null : WEEKS_PER_FREEZE - progress,
    daysThisWeek: Math.min(trained.get(currentWeek)?.size ?? 0, plan.need),
    targetDays: plan.need, goalDays: plan.goal, pausedDays: plan.paused,
    thisWeek: marks.get(currentWeek) ?? null,
  };
}

/** Completed calendar days, not sessions; a planned rest day does not break a streak. */
export function trainingWeekStreak(state: TrainingState, today = localDate()) {
  const { weeks, daysThisWeek, targetDays } = streakDetails(state, today);
  return { weeks, daysThisWeek, targetDays };
}

/** Ends the pauses that are going on today. One that only started today is taken away. */
export function endPauses(breaks: readonly StreakBreak[] | undefined, today: string, now = new Date().toISOString()): StreakBreak[] {
  return livePauses(breaks).filter((item) => item.start <= today && item.end >= today)
    .map((item) => item.start === today ? { ...item, updatedAt: now, deletedAt: now } : { ...item, end: addDays(today, -1), updatedAt: now });
}

/** The one thing worth saying on Today about last week or this week, until it is tapped away. */
export function streakNote(details: ReturnType<typeof streakDetails>, state: TrainingState, today: string): { id: string; kind: "saved" | "earned"; week: string } | null {
  const lastWeek = priorWeek(monday(today)), { savedWeek, earnedWeek } = details;
  const note = savedWeek === lastWeek && !plannedFreezes(state.streakBreaks).has(lastWeek) ? { kind: "saved" as const, week: lastWeek }
    : earnedWeek && earnedWeek >= lastWeek ? { kind: "earned" as const, week: earnedWeek } : null;
  const id = note && `${note.kind}-${note.week}`;
  return note && id && state.settings.streakNoteSeen !== id ? { ...note, id } : null;
}
