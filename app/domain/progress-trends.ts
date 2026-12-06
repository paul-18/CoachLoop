import { convertWeight } from "./training-metrics";
import { localDateDaysEarlier } from "./training-insights";
import { timestampMs, type BodyweightEntry, type Unit, type WorkoutSession } from "./training-types";

export interface BodyweightTrendPoint {
  id: string;
  date: string;
  raw: number;
  ema: number;
}

/** Computes a 7-day exponential moving average (alpha = 0.25) over bodyweight entries. */
export function bodyweightTrendSeries(entries: BodyweightEntry[], unit: Unit) {
  const byDate = new Map<string, BodyweightEntry>();
  for (const entry of entries) {
    const existing = byDate.get(entry.date);
    if (!existing || timestampMs(entry.updatedAt) >= timestampMs(existing.updatedAt)) {
      byDate.set(entry.date, entry);
    }
  }
  const sorted = [...byDate.values()].sort((a, b) => a.date.localeCompare(b.date));
  const alpha = 0.25;
  const points: BodyweightTrendPoint[] = [];
  let ema = 0;
  for (let i = 0; i < sorted.length; i += 1) {
    const raw = Number(convertWeight(sorted[i].weight, sorted[i].unit, unit).toFixed(2));
    ema = i === 0 ? raw : Number((alpha * raw + (1 - alpha) * ema).toFixed(2));
    points.push({ id: sorted[i].id, date: sorted[i].date, raw, ema });
  }
  const latest = points.at(-1) ?? null;
  let delta7d: number | null = null;
  if (latest && points.length >= 2) {
    const targetDate = localDateDaysEarlier(7, latest.date);
    const baseline = [...points].reverse().find((p) => p.date <= targetDate) ?? points[0]!;
    if (baseline.id !== latest.id) {
      delta7d = Number((latest.ema - baseline.ema).toFixed(1));
    }
  }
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
