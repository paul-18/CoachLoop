import { hasTrainingEvidence } from "./completion";
import { isCrossfit } from "./crossfit";
import { foldedName } from "./exercise-identity";
import { ACTIVITY_BUTTONS, hiddenButtons, pinnedButtons } from "./quick-log-order";
import { workoutDisplayTitle } from "./progress-trends";
import type { AppSettings, CustomExerciseEntry, QuickLogButton, WorkoutSession } from "./training-types";

/** Today says something about a break from this many days on. */
export const QUIET_DAYS = 7;

/** Whole days since the last workout, once that is a week or more. Null before that, or without any workout. */
export function quietDays(newestFirst: readonly WorkoutSession[], today: string): number | null {
  const last = newestFirst.find((workout) => workout.date <= today && hasTrainingEvidence(workout));
  if (!last) return null;
  const days = Math.round((Date.parse(`${today}T12:00:00Z`) - Date.parse(`${last.date}T12:00:00Z`)) / 86_400_000);
  return days >= QUIET_DAYS ? days : null;
}

const LINES = [
  "No catching up. Just start with today.",
  "Ten minutes still counts.",
  "One easy set is a good way back.",
  "Pick one thing you like today.",
  "The first one back can be short.",
];
const LONGER = [
  "Start lighter, then build back up.",
  "A fresh start. Your log is still here.",
  "Keep the first one short and easy.",
];
/** Never about what was missed. It changes with the day, not each time Today opens. */
export const quietLine = (days: number) => { const lines = days >= 21 ? LONGER : LINES; return lines[days % lines.length]!; };

export type Usual = { button: QuickLogButton; own?: undefined } | { own: CustomExerciseEntry; button?: undefined };

/** The activities done most, your own ones too. What you pinned fills any gap, and what you hid stays away. */
export function usualActivities(workouts: readonly WorkoutSession[], settings: Pick<AppSettings, "quickLogActivities" | "hiddenActivities">, own: readonly CustomExerciseEntry[], limit = 3): Usual[] {
  const hidden = new Set(hiddenButtons(settings));
  const known = new Set(ACTIVITY_BUTTONS.map((option) => option.type));
  const mine = new Map(own.map((entry) => [foldedName(entry.name), entry]));
  const counts = new Map<string, { usual: Usual; count: number }>();
  const add = (key: string, usual: Usual, count: number) => counts.set(key, { usual, count: (counts.get(key)?.count ?? 0) + count });
  for (const workout of workouts) {
    if (workout.status !== "completed" || workout.isTemplate || workout.hyrox) continue;
    for (const activity of workout.cardio) {
      if (!activity.completed) continue;
      const entry = mine.get(foldedName(activity.name));
      if (entry) { add(entry.id, { own: entry }, 1); continue; }
      const button = (isCrossfit(activity) ? "crossfit" : activity.activityType) as QuickLogButton;
      if (known.has(button) && !hidden.has(button)) add(button, { button }, 1);
    }
  }
  if (counts.size) for (const button of pinnedButtons(settings)) if (!counts.has(button)) add(button, { button }, 0);
  return [...counts.values()].sort((a, b) => b.count - a.count).slice(0, limit).map((item) => item.usual);
}

/** The last few workouts, each name once. */
export function lastWorkouts(newestFirst: readonly WorkoutSession[], limit = 3): WorkoutSession[] {
  const seen = new Set<string>();
  return newestFirst.filter((workout) => {
    const name = workoutDisplayTitle(workout).toLowerCase();
    if (workout.hyrox || !hasTrainingEvidence(workout) || seen.has(name)) return false;
    seen.add(name);
    return true;
  }).slice(0, limit);
}
