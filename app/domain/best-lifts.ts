import { buildExerciseTrends, localDateDaysEarlier, type TrendMetric, type TrendPoint } from "./training-insights";
import type { TrainingState } from "./training-types";

export type BestLift = {
  /** Same key as the chart's series, so a row can open its own chart. */
  key: string;
  name: string;
  metric: TrendMetric;
  best: TrendPoint;
  /** Heaviest or strongest ever, for the bar under a recent best. */
  ever: TrendPoint;
  /** 1 when the best in this window is also the best ever. */
  share: number;
};

const top = (points: readonly TrendPoint[]) => points.reduce((best, point) => point.value > best.value ? point : best);

/** Every exercise done in the window with its best set. Barbell lifts first, then what is trained most often. */
export function bestLifts(state: TrainingState, today: string, days: number | null): BestLift[] {
  const from = days === null ? "" : localDateDaysEarlier(days - 1, today);
  return buildExerciseTrends(state, today, false).flatMap((series) => {
    const recent = series.points.filter((point) => point.date >= from);
    if (!recent.length) return [];
    const best = top(recent), ever = top(series.points);
    return [{ key: series.key, name: series.name, metric: series.metric, best, ever, share: ever.value > 0 ? best.value / ever.value : 1 }];
  }).sort((a, b) => Number(b.metric === "e1rm") - Number(a.metric === "e1rm"));
}
