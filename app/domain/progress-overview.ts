import { hasDoneWork, performedActivityMeasure, totalTimeText } from "./completion";
import { exerciseIdentity } from "./exercise-identity";
import { workoutLiftingVolume } from "./training-metrics";
import { activityRows, activityTotals, joinHyroxRuns } from "./training-workflow";
import { daysCoveredText, isBetter, localDateDaysEarlier, type TrendSeries } from "./training-insights";
import type { MuscleCoverage } from "./training-coverage";
import { allWorkoutPersonalRecords } from "./personal-records";
import { shareCardData } from "./share-card";
import { weekWindows, type WeeklyProgressSummary } from "./weekly-summary";
import type { CardioEntry, TrainingState, Unit } from "./training-types";

const count = (value: number, word: string) => `${value} ${word}${value === 1 ? "" : "s"}`;

/** One plain sentence about this week. It is compared with the same day last week, and says so. */
export function weekHeadline({ current, deltas }: WeeklyProgressSummary): { title: string; note: string } {
  const title = current.sessions === 0 ? "No workouts yet" : count(current.sessions, "workout");
  const change = deltas.sessions;
  const note = change === 0 && current.sessions === 0 ? "Finish one and your week shows up here" : change === 0 ? "Same as this time last week" : `${Math.abs(change)} ${change > 0 ? "more" : "fewer"} than this time last week`;
  return { title, note };
}

/** What changed for one lift inside a window: first against last, and the best set of all time. */
export function liftSummary(series: TrendSeries, today: string, unit: Unit, days = 90): { change: string | null; covers: string; best: string } {
  const from = localDateDaysEarlier(days - 1, today);
  const points = series.points.filter((point) => point.date >= from);
  const best = series.points.reduce((top, point) => isBetter(series.metric, point.value, top.value) ? point : top, series.points[0]!);
  const delta = points.length >= 2 ? points.at(-1)!.value - points[0]!.value : null;
  const rounded = delta === null ? null : Math.round(delta);
  return {
    change: rounded === null ? null : rounded === 0 ? "Steady" : `${rounded > 0 ? "+" : "−"}${Math.abs(rounded)} ${series.metric === "reps" ? "reps" : series.metric === "help" ? `${unit} of help` : unit}`,
    covers: rounded ? daysCoveredText(points) : "",
    best: best.setLabel.replace(" total ×", " ×"),
  };
}

/** The least trained muscles in the window. Empty when nothing was lifted: then every muscle would be "least". */
export function fewestMuscles(coverage: readonly MuscleCoverage[], amount = 3): string[] {
  if (!coverage.some((entry) => entry.effectiveSets > 0)) return [];
  // Forearms work along with every pull, so nobody needs a nudge about them.
  const sorted = coverage.filter((entry) => entry.muscle !== "Forearms").sort((a, b) => a.effectiveSets - b.effectiveSets);
  const top = sorted[Math.min(amount, sorted.length) - 1]!.effectiveSets;
  const most = sorted.at(-1)!.effectiveSets;
  return top >= most ? [] : sorted.slice(0, amount).map((entry) => entry.muscle);
}

const DISTANCE_TYPES: ReadonlySet<CardioEntry["activityType"]> = new Set(["run", "ruck", "swim", "bike", "row", "walk", "hike"]);
/** Training that is not really cardio comes last, however often it is logged. */
const LAST: ReadonlySet<CardioEntry["activityType"]> = new Set(["mobility", "yoga", "other"]);
export type CardioWeeks = { type: CardioEntry["activityType"]; measure: "km" | "m" | "min" | "sessions"; values: number[]; incomplete: boolean };

/** A finished session with no distance at all still makes the total too low. */
const missesDistance = (rows: ReturnType<typeof activityRows>) => rows.some((row) => { const measure = performedActivityMeasure(row.activity); return measure.distanceIncomplete || !measure.distanceKm; });
/** Something you only tick off never has a time, so nothing is missing. */
const missesTime = (rows: ReturnType<typeof activityRows>) => rows.some((row) => { if (row.activity.tickOnly) return false; const measure = performedActivityMeasure(row.activity); return measure.minutesIncomplete || !measure.minutes; });

/** Weekly totals per activity, oldest week first, most used activity first. */
export function cardioWeeks(state: TrainingState, today: string, weeks = 8, includeHyrox = false): CardioWeeks[] {
  const windows = weekWindows(today, weeks);
  const all = activityRows(state, undefined, windows[0]!.start, today, { includeHyrox });
  const types = [...new Set(all.map((row) => row.activity.activityType))];
  return types.map((type) => {
    const rows = all.filter((row) => row.activity.activityType === type);
    const totals = windows.map(({ start, end }) => {
      const inside = rows.filter((row) => row.workout.date >= start && row.workout.date <= end);
      return { ...activityTotals(inside), sessions: new Set(inside.map((row) => row.workout.id)).size };
    });
    const hasDistance = (DISTANCE_TYPES.has(type) || type === "force") && totals.some((week) => week.distance > 0);
    const measure = hasDistance ? (type === "swim" || type === "row" || type === "force" ? "m" as const : "km" as const) : totals.some((week) => week.minutes > 0) ? "min" as const : "sessions" as const;
    const values = totals.map((week) => measure === "km" ? Number(week.distance.toFixed(2)) : measure === "m" ? Math.round(week.distance * 1000) : measure === "min" ? (week.minutes < 1 ? Number(week.minutes.toFixed(2)) : Math.round(week.minutes)) : week.sessions);
    return { type, measure, values, incomplete: measure === "min" ? missesTime(rows) : measure !== "sessions" && missesDistance(rows), used: joinHyroxRuns(rows).length };
  }).sort((a, b) => Number(LAST.has(a.type)) - Number(LAST.has(b.type)) || b.used - a.used || a.type.localeCompare(b.type)).map(({ type, measure, values, incomplete }) => ({ type, measure, values, incomplete }));
}

export interface MonthSummary {
  month: string;
  workouts: number;
  days: number[];
  daysInMonth: number;
  /** Empty cells before the 1st in a week that starts on Monday. */
  offset: number;
  stats: Array<{ value: string; label: string }>;
  moment: { label: string; text: string } | null;
}

export function summaryMonths(state: TrainingState, today: string): string[] {
  return [...new Set([today.slice(0, 7), ...state.workouts.filter((workout) => workout.status === "completed" && workout.date <= today && hasDoneWork(workout)).map((workout) => workout.date.slice(0, 7))])].filter((month) => /^\d{4}-\d{2}$/.test(month)).sort().reverse();
}

/** Counts exactly what Monthly review counts, so the two never disagree. */
export function monthSummary(state: TrainingState, month: string, today: string): MonthSummary {
  const unit = state.settings.defaultUnit;
  const workouts = state.workouts.filter((workout) => workout.status === "completed" && workout.date.startsWith(month) && workout.date <= today && hasDoneWork(workout)).sort((a, b) => a.date.localeCompare(b.date));
  const days = [...new Set(workouts.map((workout) => Number(workout.date.slice(8, 10))))];
  const volume = workouts.reduce((sum, workout) => sum + workoutLiftingVolume(workout, unit).volume, 0);
  const sets = workouts.flatMap((workout) => workout.exercises.flatMap((exercise) => exercise.sets)).filter((set) => set.completed && !set.skipped && !set.warmup).length;
  const rows = activityRows({ ...state, workouts });
  const runs = rows.filter((row) => row.activity.activityType === "run");
  const run = activityTotals(runs);
  const minutes = activityTotals(rows).minutes;
  const bests = new Set<string>();
  let moment: MonthSummary["moment"] = null;
  const records = allWorkoutPersonalRecords(state);
  for (const workout of workouts) {
    const own = records.get(workout.id);
    if (!own) continue;
    for (const record of own) bests.add(exerciseIdentity(record.exerciseName, state.exerciseAliases));
    const top = shareCardData(state, workout, own)?.topLift;
    if (top?.isPr) moment = { label: "Latest best", text: `${top.name} ${top.result}` };
  }
  if (!moment) {
    const longest = runs.map((row) => activityTotals([row]).distance).reduce((top, value) => Math.max(top, value), 0);
    if (longest > 0) moment = { label: "Longest run", text: `${Number(longest.toFixed(2))} km` };
  }
  const [year, number] = month.split("-").map(Number) as [number, number];
  return {
    month,
    workouts: workouts.length,
    days,
    daysInMonth: new Date(year, number, 0).getDate(),
    offset: (new Date(year, number - 1, 1).getDay() + 6) % 7,
    stats: [
      ...(volume > 0 ? [{ value: `${Math.round(volume).toLocaleString()} ${unit}`, label: "lifted" }] : []),
      ...(run.distance > 0 ? [{ value: `${Number(run.distance.toFixed(1))} km`, label: missesDistance(runs) ? "run, some missing" : "run" }] : minutes > 0 ? [{ value: totalTimeText(minutes), label: "cardio" }] : []),
      ...(sets > 0 ? [{ value: String(sets), label: sets === 1 ? "working set" : "working sets" }] : []),
      ...(bests.size > 0 ? [{ value: String(bests.size), label: bests.size === 1 ? "lift with a new best" : "lifts with a new best" }] : []),
    ],
    moment,
  };
}
