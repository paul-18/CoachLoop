import assert from "node:assert/strict";
import test from "node:test";
import { bodyweightChange, bodyweightTrendSeries, smoothPath, weightTicks } from "../app/domain/progress-trends";
import type { BodyweightEntry } from "../app/domain/training-types";

const entry = (date: string, weight: number): BodyweightEntry => ({ id: date, date, weight, unit: "lb", updatedAt: `${date}T08:00:00Z` });

test("v182: the trend follows days, so weighing weekly or daily tells the same story", () => {
  const start = entry("2026-12-01", 180);
  const daily = Array.from({ length: 14 }, (_, index) => entry(`2026-12-${String(index + 2).padStart(2, "0")}`, 170));
  const weekly = [entry("2026-12-08", 170), entry("2026-12-15", 170)];
  const a = bodyweightTrendSeries([start, ...daily], "lb"), b = bodyweightTrendSeries([start, ...weekly], "lb");
  assert.ok(Math.abs(a.latestEma! - b.latestEma!) <= 0.1, `${a.latestEma} vs ${b.latestEma}`);
  assert.equal(b.deltaDays, 7);
  assert.equal(bodyweightTrendSeries([entry("2026-10-01", 180), entry("2026-12-10", 178)], "lb").deltaDays, 70, "a long gap is never called 7 days");
});

test("v182: the change over a range states its real days, and one weigh-in has none", () => {
  const { points } = bodyweightTrendSeries([entry("2026-12-01", 180), entry("2026-12-21", 178)], "lb");
  assert.deepEqual(bodyweightChange(points), { delta: -2, days: 20 });
  assert.equal(bodyweightChange(points.slice(0, 1)), null);
  assert.equal(Object.is(bodyweightChange(bodyweightTrendSeries([entry("2026-12-01", 180.02), entry("2026-12-21", 180)], "lb").points)!.delta, 0), true, "never minus zero");
});

test("v182: the scale covers every value with a few whole numbers", () => {
  for (const values of [[180, 180], [179.6, 180.2], [150, 260], [70.4, 71.1], [1, 1], [0.5, 2000]]) {
    const ticks = weightTicks(values);
    assert.ok(ticks[0]! <= Math.min(...values) && ticks.at(-1)! >= Math.max(...values), values.join());
    assert.ok(ticks.length >= 2 && ticks.length <= 7 && ticks.every(Number.isInteger), ticks.join());
  }
  assert.deepEqual(weightTicks([]), []);
});

test("v182: the smooth line never swings past the weigh-ins", () => {
  const path = smoothPath([[0, 10], [10, 10], [20, 40], [30, 40], [40, 5]]);
  const ys = [...path.matchAll(/,(-?[\d.]+)/g)].map((match) => Number(match[1]));
  assert.ok(Math.min(...ys) >= 5 && Math.max(...ys) <= 40, path);
  assert.doesNotMatch(smoothPath([[5, 5], [5, 9]]), /NaN|Infinity/);
});
