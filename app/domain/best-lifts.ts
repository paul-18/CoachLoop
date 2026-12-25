import { buildExerciseTrends, isBetter, localDateDaysEarlier, type TrendMetric, type TrendPoint } from "./training-insights";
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

const top = (points: readonly TrendPoint[], metric: TrendMetric) => points.reduce((best, point) => isBetter(metric, point.value, best.value) ? point : best);

/** Every exercise done in the window with its best set. Barbell lifts first, then what is trained most often. */
export function bestLifts(state: TrainingState, today: string, days: number | null): BestLift[] {
  const from = days === null ? "" : localDateDaysEarlier(days - 1, today);
  return buildExerciseTrends(state, today, false).flatMap((series) => {
    const recent = series.points.filter((point) => point.date >= from);
    if (!recent.length) return [];
    const best = top(recent, series.metric), ever = top(series.points, series.metric);
    const [part, whole] = series.metric === "help" ? [ever.value, best.value] : [best.value, ever.value];
    return [{ key: series.key, name: series.name, metric: series.metric, best, ever, share: whole > 0 ? part / whole : 1 }];
  }).sort((a, b) => Number(b.metric === "e1rm") - Number(a.metric === "e1rm"));
}
