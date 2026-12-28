import { hasCompletedActivityWork } from "./completion";
import { convertWeight } from "./training-metrics";
import { localDateDaysEarlier } from "./training-insights";
import { timestampMs, type BodyweightEntry, type Unit, type WorkoutSession } from "./training-types";

export interface BodyweightTrendPoint {
  id: string;
  date: string;
  raw: number;
  ema: number;
}

const dayNumber = (date: string) => Math.round(Date.parse(`${date}T12:00:00Z`) / 86_400_000);

/** How the trend moved over these points, with the days it really covers. */
export function bodyweightChange(points: readonly BodyweightTrendPoint[]): { delta: number; days: number } | null {
  const first = points[0], last = points.at(-1);
  if (!first || !last || first.id === last.id) return null;
  return { delta: Number((last.ema - first.ema).toFixed(1)) || 0, days: dayNumber(last.date) - dayNumber(first.date) };
}

/** Whole-number scale marks around the values. Never tighter than 4 units, so a tiny change does not look dramatic. */
export function weightTicks(numbers: readonly number[]): number[] {
  const values = numbers.filter(Number.isFinite);
  if (!values.length) return [];
  let low = Math.floor(Math.min(...values)), high = Math.ceil(Math.max(...values));
  if (high - low < 4) { low = Math.max(0, Math.floor((low + high) / 2) - 2); high = low + 4; }
  const step = [1, 2, 5, 10, 20, 25, 50, 100, 200, 500].find((size) => (high - low) / size <= 4) ?? 1000;
  const ticks: number[] = [];
  for (let tick = Math.floor(low / step) * step; ; tick += step) { ticks.push(tick); if (tick >= high) return ticks; }
}

/** A smooth line through every point that never swings past them (monotone cubic). */
export function smoothPath(points: readonly (readonly [number, number])[]): string {
  if (!points.length) return "";
  const slopes = points.slice(1).map((point, index) => (point[1] - points[index]![1]) / Math.max(1e-6, point[0] - points[index]![0]));
  const tangents = points.map((_, index) => {
    const before = slopes[index - 1], after = slopes[index];
    if (before === undefined || after === undefined) return before ?? after ?? 0;
    return before * after <= 0 ? 0 : 2 * before * after / (before + after);
  });
  const at = (value: number) => Number(value.toFixed(1));
  return points.map(([x, y], index) => {
    if (!index) return `M${at(x)},${at(y)}`;
    const [fromX, fromY] = points[index - 1]!, third = (x - fromX) / 3;
    return `C${at(fromX + third)},${at(fromY + tangents[index - 1]! * third)} ${at(x - third)},${at(y - tangents[index]! * third)} ${at(x)},${at(y)}`;
  }).join(" ");
}

/** A trend that forgets a quarter of the gap per day, so weekly weigh-ins move it as much as seven daily ones. */
export function bodyweightTrendSeries(entries: BodyweightEntry[], unit: Unit) {
  const byDate = new Map<string, BodyweightEntry>();
  for (const entry of entries) {
    const existing = byDate.get(entry.date);
    if (!existing || timestampMs(entry.updatedAt) >= timestampMs(existing.updatedAt)) {
      byDate.set(entry.date, entry);
    }
  }
  const sorted = [...byDate.values()].sort((a, b) => a.date.localeCompare(b.date));
  const points: BodyweightTrendPoint[] = [];
  let ema = 0;
  for (let i = 0; i < sorted.length; i += 1) {
    const raw = Number(convertWeight(sorted[i].weight, sorted[i].unit, unit).toFixed(2));
    const kept = i === 0 ? 0 : 0.75 ** (dayNumber(sorted[i].date) - dayNumber(sorted[i - 1].date));
    ema = Number(((1 - kept) * raw + kept * ema).toFixed(2));
    points.push({ id: sorted[i].id, date: sorted[i].date, raw, ema });
  }
  const latest = points.at(-1) ?? null;
  let delta7d: number | null = null;
  /** The days it really covers: the nearest weigh-in at least a week back can be older. */
  let deltaDays = 0;
  if (latest && points.length >= 2) {
    const targetDate = localDateDaysEarlier(7, latest.date);
    const baseline = [...points].reverse().find((p) => p.date <= targetDate) ?? points[0]!;
    if (baseline.id !== latest.id) {
      delta7d = Number((latest.ema - baseline.ema).toFixed(1)) || 0;
      deltaDays = dayNumber(latest.date) - dayNumber(baseline.date);
    }
  }
  return { points, latestEma: latest ? Number(latest.ema.toFixed(1)) : null, delta7d, deltaDays };
}

/** Auto-titles generic "Training session" blank workouts from their first blocks for display only. Once finished, only what was done counts, and a run or yoga next to the lifting is named too. */
export function workoutDisplayTitle(workout: WorkoutSession): string {
  const raw = workout.name.trim();
  if (raw && raw.toLowerCase() !== "training session" && raw.toLowerCase() !== "workout") {
    return raw;
  }
  const finished = workout.status === "completed";
  const doneLifts = finished ? workout.exercises.filter((exercise) => exercise.sets.some((set) => set.completed && !set.skipped)) : workout.exercises;
  const doneActivities = finished ? workout.cardio.filter((activity) => !activity.skipped && hasCompletedActivityWork(activity)) : workout.cardio;
  const nothingDone = !doneLifts.length && !doneActivities.length;
  const lifts = (nothingDone ? workout.exercises : doneLifts).map((e) => e.name.trim()).filter((n) => n && n.toLowerCase() !== "new exercise");
  const activities = (nothingDone ? workout.cardio : doneActivities).map((c) => c.name.trim()).filter(Boolean).slice(0, 2);
  const names = activities.length ? [...lifts.slice(0, 3 - activities.length), ...activities] : lifts.slice(0, 2);
  if (names.length === 0) return raw || "Training session";
  return names.length === 1 ? names[0]! : `${names.slice(0, -1).join(", ")} & ${names.at(-1)}`;
}
