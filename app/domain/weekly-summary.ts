import { hasCompletedActivityWork, hasTrainingEvidence, isWorkoutFullySkipped, performedDistance, performedDuration } from "./completion";
import { localDateDaysEarlier } from "./training-insights";
import { localDate, type TrainingState, type WorkoutSession } from "./training-types";

export interface WeeklySnapshotMetrics {
  start: string;
  end: string;
  daysTrained: number;
  sessions: number;
  runKm: number;
  strengthSets: number;
  soccerMin: number;
}

export interface WeeklyProgressSummary {
  current: WeeklySnapshotMetrics;
  previous: WeeklySnapshotMetrics;
  deltas: {
    daysTrained: number;
    sessions: number;
    runKm: number;
    strengthSets: number;
    soccerMin: number;
  };
}

export function monSunBounds(today: string): { start: string; end: string } {
  const d = new Date(`${today}T12:00:00`);
  const mondayOffset = (d.getDay() + 6) % 7;
  d.setDate(d.getDate() - mondayOffset);
  const start = localDate(d);
  d.setDate(d.getDate() + 6);
  const end = localDate(d);
  return { start, end };
}

function summarizeWindow(workouts: readonly WorkoutSession[], start: string, end: string): WeeklySnapshotMetrics {
  const days = new Set<string>();
  let sessions = 0;
  let runKm = 0;
  let strengthSets = 0;
  let soccerMin = 0;

  for (const w of workouts) {
    if (w.status !== "completed" || isWorkoutFullySkipped(w) || !hasTrainingEvidence(w)) continue;
    if (w.date < start || w.date > end) continue;
    sessions += 1;
    days.add(w.date);

    for (const ex of w.exercises) {
      for (const s of ex.sets) {
        if (s.completed && !s.skipped && !s.warmup) strengthSets += 1;
      }
    }

    if (!w.hyrox) {
      for (const c of w.cardio) {
        if (!hasCompletedActivityWork(c)) continue;
        if (c.activityType === "run") {
          const dist = performedDistance(c);
          if (dist !== null && Number.isFinite(dist)) runKm += dist;
        } else if (c.activityType === "soccer") {
          const dur = performedDuration(c);
          if (dur !== null && Number.isFinite(dur)) soccerMin += dur;
        }
      }
    }
  }

  return {
    start,
    end,
    daysTrained: days.size,
    sessions,
    runKm: Number(runKm.toFixed(2)),
    strengthSets,
    soccerMin: Math.round(soccerMin),
  };
}

export function weeklyProgressSummary(state: TrainingState, today = localDate()): WeeklyProgressSummary {
  const { start, end } = monSunBounds(today);
  const currentEnd = end < today ? end : today;
  // Same point last week: a Tuesday is compared with Monday and Tuesday, not with seven full days.
  const prevStart = localDateDaysEarlier(7, start);
  const prevEnd = localDateDaysEarlier(7, currentEnd);
  const current = summarizeWindow(state.workouts, start, currentEnd);
  const previous = summarizeWindow(state.workouts, prevStart, prevEnd);
  return {
    current,
    previous,
    deltas: {
      daysTrained: current.daysTrained - previous.daysTrained,
      sessions: current.sessions - previous.sessions,
      runKm: Number((current.runKm - previous.runKm).toFixed(2)),
      strengthSets: current.strengthSets - previous.strengthSets,
      soccerMin: current.soccerMin - previous.soccerMin,
    },
  };
}

/** Monday-to-Sunday weeks, oldest first; the last one is the current week. */
export function weekWindows(today: string, weeks: number): Array<{ start: string; end: string }> {
  const { start } = monSunBounds(today);
  return Array.from({ length: weeks }, (_, index) => {
    const monday = localDateDaysEarlier((weeks - 1 - index) * 7, start);
    const sunday = new Date(`${monday}T12:00:00`);
    sunday.setDate(sunday.getDate() + 6);
    return { start: monday, end: localDate(sunday) };
  });
}

export const weeklySessions = (state: TrainingState, today: string, weeks = 8) =>
  weekWindows(today, weeks).map(({ start, end }) => summarizeWindow(state.workouts, start, end < today ? end : today).sessions);
