import { convertWeight } from "./training-metrics";
import type { BodyweightEntry, Unit, WorkoutSession } from "./training-types";

export interface BodyweightTrendPoint {
  id: string;
  date: string;
  raw: number;
  ema: number;
}

/** Computes a 7-day exponential moving average (alpha = 0.25) over bodyweight entries. */
export function bodyweightTrendSeries(entries: BodyweightEntry[], unit: Unit) {
  const sorted = [...entries].sort((a, b) => a.date.localeCompare(b.date));
  const alpha = 0.25;
  const points: BodyweightTrendPoint[] = [];
  let ema = 0;
  for (let i = 0; i < sorted.length; i += 1) {
    const raw = Number(convertWeight(sorted[i].weight, sorted[i].unit, unit).toFixed(2));
    ema = i === 0 ? raw : Number((alpha * raw + (1 - alpha) * ema).toFixed(2));
    points.push({ id: sorted[i].id, date: sorted[i].date, raw, ema });
  }
  const latest = points.at(-1) ?? null;
  const weekAgo = points.length >= 2 ? points[Math.max(0, points.length - 8)] : null;
  const delta7d = latest && weekAgo ? Number((latest.ema - weekAgo.ema).toFixed(1)) : null;
  return { points, latestEma: latest ? Number(latest.ema.toFixed(1)) : null, delta7d };
}

/** Auto-titles generic "Training session" blank workouts from their top 1-2 blocks for display only. */
export function workoutDisplayTitle(workout: WorkoutSession): string {
  const raw = workout.name.trim();
  if (raw && raw.toLowerCase() !== "training session" && raw.toLowerCase() !== "workout") {
    return raw;
  }
  const names = [
    ...workout.exercises.map((e) => e.name.trim()).filter((n) => n && n.toLowerCase() !== "new exercise"),
    ...workout.cardio.map((c) => c.name.trim()).filter(Boolean),
  ];
  if (names.length === 0) return raw || "Training session";
  if (names.length === 1) return names[0]!;
  return `${names[0]} & ${names[1]}`;
}
