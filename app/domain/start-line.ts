import { benchmarkAttempts } from "./benchmarks";
import { goalNamesLift, goalNamesTest } from "./goal-progress";
import { bodyweightTrendSeries, weightTicks, type BodyweightTrendPoint } from "./progress-trends";
import { isHold, testValue } from "./test-trend";
import { buildExerciseTrends, isBetter, localDateDaysEarlier, type TrendMetric, type TrendPoint, type TrendSeries } from "./training-insights";
import { convertWeight } from "./training-metrics";
import type { PinnedBenchmark, StartLine, TrainingState, Unit } from "./training-types";

const dayNumber = (date: string) => Math.round(Date.parse(`${date}T12:00:00Z`) / 86_400_000);
const NEAR_DAYS = 7, LIFT_DAYS = 28, MOST_CHANGES = 4;
const oneDecimal = (value: number) => Number(value.toFixed(1));
const signed = (value: number, unit: string) => value === 0 ? "Same" : `${value > 0 ? "+" : "−"}${Math.abs(value)} ${unit}`.trim();
const inUnit = (weight: { value: number; unit: Unit }, unit: Unit) => oneDecimal(convertWeight(weight.value, weight.unit, unit));

/** "Dec 3", with the year when it is not this one. */
export const startDay = (date: string, today: string) =>
  new Date(`${date}T12:00:00`).toLocaleDateString(undefined, { month: "short", day: "numeric", ...(date.slice(0, 4) === today.slice(0, 4) ? {} : { year: "numeric" }) });

/** The trend on that day, or on the nearest weigh-in up to a week before, or else up to a week after. */
export function trendOn(date: string, points: readonly BodyweightTrendPoint[]): BodyweightTrendPoint | null {
  const near = points.filter((point) => Math.abs(dayNumber(point.date) - dayNumber(date)) <= NEAR_DAYS);
  return near.filter((point) => point.date <= date).at(-1) ?? near[0] ?? null;
}

/** The weight to compare with. A number typed by hand always wins over the trend. */
export function startWeight(line: StartLine, points: readonly BodyweightTrendPoint[], unit: Unit): { value: number; typed: boolean } | null {
  if (line.weight) return { value: inUnit(line.weight, unit), typed: true };
  const near = trendOn(line.date, points);
  return near ? { value: oneDecimal(near.ema), typed: false } : null;
}
export const goalWeight = (line: StartLine, unit: Unit) => line.goalWeight ? inUnit(line.goalWeight, unit) : null;

/** The scale with room for both lines. A goal so far away that it would squeeze the trend into less than a third of the height is left out. */
export function weightScale(values: readonly number[], start: number | null, goal: number | null): { ticks: number[]; goalFits: boolean } {
  const base = start === null ? [...values] : [...values, start], ticks = weightTicks(base);
  if (goal === null || !values.length) return { ticks, goalFits: false };
  const wide = weightTicks([...base, goal]), size = (marks: number[]) => marks.at(-1)! - marks[0]!;
  // Even a flat trend gets four units of the scale, so a goal close by still shows.
  const trend = Math.max(4, Math.max(...values) - Math.min(...values));
  return trend / size(wide) < 1 / 3 && size(wide) > size(ticks) ? { ticks, goalFits: false } : { ticks: wide, goalFits: true };
}

export type LabelBox = { left: number; right: number; top: number; bottom: number };
const covers = (box: LabelBox, [x, y]: readonly [number, number], room: number) => x > box.left - room && x < box.right + room && y > box.top - room && y < box.bottom + room;
const meet = (a: LabelBox, b: LabelBox) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;

/** The emptiest place beside each line: above or below it, from left to right. Never on the latest dot or on the label placed before. */
export function placeLabels(lines: readonly { y: number; width: number }[], area: LabelBox, curve: readonly (readonly [number, number])[], dot: readonly [number, number]): Array<{ x: number; y: number }> {
  const placed: LabelBox[] = [];
  // The line between two weigh-ins counts too, not only its ends.
  const drawn = curve.flatMap((point, index) => { const next = curve[index + 1]; return next ? [0, 0.25, 0.5, 0.75].map((part) => [point[0] + (next[0] - point[0]) * part, point[1] + (next[1] - point[1]) * part] as const) : [point]; });
  return lines.map((line, index) => {
    const places = [0, 1 / 3, 2 / 3, 1].flatMap((part) => (index ? [15, -6] : [-6, 15]).map((down) => {
      const x = area.left + (area.right - area.left - line.width) * part, y = line.y + down;
      const box = { left: x, right: x + line.width, top: y - 11, bottom: y + 3 };
      const blocked = box.top < area.top || box.bottom > area.bottom || covers(box, dot, 8) || placed.some((other) => meet(box, other)) || lines.some((other, at) => at !== index && other.y > box.top - 1 && other.y < box.bottom + 1);
      return { x, y, box, score: (blocked ? 10_000 : 0) + drawn.filter((point) => covers(box, point, 3)).length };
    }));
    const best = places.reduce((top, place) => place.score < top.score ? place : top);
    placed.push(best.box);
    return { x: best.x, y: best.y };
  });
}

/** What the trend did since the start line. Null until there is a weigh-in after it. */
export function weightSince(line: StartLine, points: readonly BodyweightTrendPoint[], unit: Unit): { from: number; to: number; delta: number; typed: boolean } | null {
  const start = startWeight(line, points, unit), now = points.at(-1);
  // A start taken from the first weigh-in after the date has nothing to compare with until the next one.
  const from = line.weight ? null : trendOn(line.date, points);
  if (!start || !now || now.date <= line.date || now.id === from?.id) return null;
  const to = oneDecimal(now.ema);
  return { from: start.value, to, delta: oneDecimal(to - start.value), typed: start.typed };
}

export type StartChange = {
  id: string;
  name: string;
  /** What is measured: "trend", "est. 1 rep max", "2 mile run". */
  kind: string;
  from: string;
  to: string;
  change: string;
  /** Only real progress is colored. A drop, and a weight without a goal, stay grey. */
  better: boolean;
  /** The same result in one line for the AI. */
  brief: string;
};

const KIND: Record<TrendMetric, string> = { e1rm: "est. 1 rep max", load: "heaviest", reps: "most reps", help: "least help" };
const best = (points: readonly TrendPoint[], metric: TrendMetric) => points.length ? points.reduce((top, point) => isBetter(metric, point.value, top.value) ? point : top) : null;

/** The same lift, measured the same way, in the four weeks up to the start line and in the last four weeks. */
function liftChange(series: TrendSeries, line: StartLine, today: string, unit: Unit): StartChange | null {
  const before = best(series.points.filter((point) => point.date <= line.date && point.date >= localDateDaysEarlier(LIFT_DAYS - 1, line.date)), series.metric);
  const after = best(series.points.filter((point) => point.date > line.date && point.date <= today && point.date >= localDateDaysEarlier(LIFT_DAYS - 1, today)), series.metric);
  if (!before || !after) return null;
  const from = Math.round(before.value * 10) / 10, to = Math.round(after.value * 10) / 10;
  // An estimate with decimals would look more exact than it is.
  const shown = (value: number) => series.metric === "e1rm" ? Math.round(value) : value;
  const [name, ...details] = series.name.split(" · "), measure = series.metric === "reps" ? "reps" : unit;
  const how = details.filter((detail) => /per hand|added|per side/.test(detail)), delta = oneDecimal(shown(to) - shown(from));
  return {
    id: series.key, name: name!, kind: [KIND[series.metric], ...how].join(", "),
    from: String(shown(from)), to: `${shown(to)} ${measure}`, change: signed(delta, measure),
    better: delta !== 0 && isBetter(series.metric, shown(to), shown(from)),
    brief: `${name} ${series.metric === "e1rm" ? "e1RM" : [KIND[series.metric], ...how].join(", ")} ${shown(from)} → ${shown(to)} ${measure}`,
  };
}

/** The newest result after the start line that has an older one done the same way. */
function testChangeSince(item: PinnedBenchmark, line: StartLine, today: string): StartChange | null {
  const attempts = benchmarkAttempts(item).filter((attempt) => attempt.date <= today);
  for (const after of attempts.filter((attempt) => attempt.date > line.date)) {
    const before = attempts.find((attempt) => attempt.date <= line.date && attempt.protocol.trim() === after.protocol.trim());
    const now = testValue(after.result), then = before ? testValue(before.result) : null;
    if (!before || !now || !then || now.time !== then.time || now.unit !== then.unit) continue;
    const moved = oneDecimal(now.value - then.value), size = Math.abs(moved), hold = isHold(item);
    const amount = !now.time ? `${size}${now.unit ? ` ${now.unit}` : ""}` : size < 60 ? `${size} s` : `${Math.floor(size / 60)}:${String(Math.round(size % 60)).padStart(2, "0")}`;
    const change = !moved ? "Same" : now.time ? `${amount} ${hold ? moved > 0 ? "longer" : "shorter" : moved < 0 ? "faster" : "slower"}` : `${moved > 0 ? "+" : "−"}${amount}`;
    return { id: item.id, name: item.name, kind: after.protocol.trim() || "test", from: before.result.trim(), to: after.result.trim(), change, better: moved !== 0 && (now.time && !hold ? moved < 0 : moved > 0), brief: `${item.name} ${before.result.trim()} → ${after.result.trim()}` };
  }
  return null;
}

/** Up to four things with a real result on both sides: weight, waist, then what your ranked goals name. */
export function changesSince(state: TrainingState, today: string, include: { bodyweight: boolean; waist: boolean } = { bodyweight: true, waist: true }): StartChange[] {
  const line = state.settings.startLine, unit = state.settings.defaultUnit;
  if (!line || line.date > today) return [];
  const found: StartChange[] = [];
  if (include.bodyweight) {
    const moved = weightSince(line, bodyweightTrendSeries(state.bodyweightEntries.filter((entry) => entry.date <= today), unit).points, unit), goal = goalWeight(line, unit);
    if (moved) found.push({ id: "bodyweight", name: "Bodyweight", kind: moved.typed ? "trend, start typed" : "trend", from: String(moved.from), to: `${moved.to} ${unit}`, change: signed(moved.delta, unit),
      better: goal !== null && Math.abs(moved.to - goal) < Math.abs(moved.from - goal), brief: `bodyweight ${moved.from} → ${moved.to} ${unit}` });
  }
  if (include.waist) {
    const entries = (state.waistEntries ?? []).filter((entry) => !entry.deletedAt && entry.date <= today).sort((a, b) => a.date.localeCompare(b.date) || a.updatedAt.localeCompare(b.updatedAt));
    const before = entries.filter((entry) => entry.date <= line.date).at(-1), after = entries.at(-1);
    if (before && after && after.date > line.date) {
      const from = oneDecimal(before.cm), to = oneDecimal(after.cm);
      found.push({ id: "waist", name: "Waist", kind: "last measured", from: String(from), to: `${to} cm`, change: signed(oneDecimal(to - from), "cm"), better: false, brief: `waist ${from} → ${to} cm` });
    }
  }
  const goals = state.goals.map((goal) => goal.trim()).filter(Boolean);
  if (goals.length) {
    const trends = buildExerciseTrends(state, today, false), tests = (state.benchmarks ?? []).filter((item) => !item.deletedAt);
    const add = (change: StartChange | null) => { if (change && !found.some((item) => item.id === change.id)) found.push(change); return Boolean(change); };
    for (const goal of goals) {
      // A goal can fit more than one line of the same lift. The first with both sides is used: strength, then weight, then reps.
      const order: TrendMetric[] = /\d\s*(?:lb|kg|pound|kilo)/i.test(goal) || !/\breps?\b|ups?\b|\bdips?\b/i.test(goal) ? ["e1rm", "load", "reps", "help"] : ["reps", "load", "help", "e1rm"];
      const lifts = trends.filter((series) => goalNamesLift(goal, series.name.split(" · ")[0]!)).sort((a, b) => order.indexOf(a.metric) - order.indexOf(b.metric) || b.points.length - a.points.length);
      lifts.some((series) => add(liftChange(series, line, today, unit)));
      tests.filter((item) => goalNamesTest(goal, item)).forEach((item) => add(testChangeSince(item, line, today)));
    }
  }
  return found.slice(0, MOST_CHANGES);
}

/** One line under the goals. Empty when nothing has a result on both sides. */
export function startLineBrief(state: TrainingState, today: string, include: { bodyweight: boolean; waist: boolean }): string {
  const changes = changesSince(state, today, include);
  return changes.length ? `Since start line ${state.settings.startLine!.date}: ${changes.map((change) => change.brief).join("; ")}` : "";
}
