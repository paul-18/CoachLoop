"use client";
import { useMemo, useState, type KeyboardEvent, type PointerEvent } from "react";

import { bodyweightChange, smoothPath, weightTicks, type BodyweightTrendPoint } from "../domain/progress-trends";
import { localDateDaysEarlier } from "../domain/training-insights";
import type { Unit } from "../domain/training-types";

const RANGES = [["30", "30 days"], ["90", "90 days"], ["all", "All"]] as const;
type Range = (typeof RANGES)[number][0];
const HEIGHT = 200, LEFT = 38, RIGHT = 14, TOP = 12, BOTTOM = 28;
const day = (date: string) => Date.parse(`${date}T12:00:00Z`) / 86_400_000;
const short = (date: string, year = false) => new Date(`${date}T12:00:00`).toLocaleDateString(undefined, { month: "short", day: "numeric", ...(year ? { year: "2-digit" } : {}) });

/** Weigh-ins are faint dots, the trend is the line. Drag, tap or use the arrow keys to read any day. */
export function BodyweightChart({ points, unit, today, width }: { points: BodyweightTrendPoint[]; unit: Unit; today: string; width: number }) {
  const [range, setRange] = useState<Range>("90");
  const [pickedId, setPickedId] = useState<string | null>(null);
  const shown = useMemo(() => {
    if (range === "all") return points;
    const from = localDateDaysEarlier(Number(range) - 1, today);
    return points.filter((point) => point.date >= from);
  }, [points, range, today]);
  if (points.length < 2) return points.length ? <p className="bodyweight-chart-note">Log one more day to see your trend.</p> : null;

  const change = bodyweightChange(shown);
  const picked = shown.find((point) => point.id === pickedId) ?? null;
  const first = shown[0], last = shown.at(-1);
  const drawable = shown.length >= 2 && first && last;
  const ticks = weightTicks(shown.flatMap((point) => [point.raw, point.ema]));
  const low = ticks[0] ?? 0, high = ticks.at(-1) ?? 1;
  const start = first ? day(first.date) : 0, span = Math.max(1, last ? day(last.date) - start : 1);
  const x = (point: BodyweightTrendPoint) => LEFT + (day(point.date) - start) / span * (width - LEFT - RIGHT);
  const y = (value: number) => TOP + (1 - (value - low) / Math.max(1, high - low)) * (HEIGHT - TOP - BOTTOM);
  const pick = (event: PointerEvent<SVGSVGElement>) => {
    const box = event.currentTarget.getBoundingClientRect();
    const at = (event.clientX - box.left) / Math.max(1, box.width) * width;
    setPickedId(shown.reduce((best, point) => Math.abs(x(point) - at) < Math.abs(x(best) - at) ? point : best).id);
  };
  const step = (event: KeyboardEvent) => {
    const move = { ArrowLeft: -1, ArrowDown: -1, ArrowRight: 1, ArrowUp: 1 }[event.key];
    if (!move && event.key !== "Home" && event.key !== "End") return;
    event.preventDefault();
    const at = picked ? shown.indexOf(picked) : shown.length - 1;
    const next = event.key === "Home" ? 0 : event.key === "End" ? shown.length - 1 : Math.min(shown.length - 1, Math.max(0, at + (move ?? 0)));
    setPickedId(shown[next]?.id ?? null);
  };
  const read = (point: BodyweightTrendPoint) => `${short(point.date)}: ${Number(point.raw.toFixed(1))} ${unit}, trend ${point.ema.toFixed(1)}`;
  const years = first && last && first.date.slice(0, 4) !== last.date.slice(0, 4);

  return (
    <div className="bodyweight-chart">
      <p className="bodyweight-chart-change">{change ? change.delta === 0 ? `Trend steady over ${change.days} ${change.days === 1 ? "day" : "days"}` : `Trend ${change.delta > 0 ? "up" : "down"} ${Math.abs(change.delta)} ${unit} in ${change.days} ${change.days === 1 ? "day" : "days"}` : "Not enough weigh-ins here"}</p>
      {drawable ? (
        <>
          <svg
            viewBox={`0 0 ${width} ${HEIGHT}`} role="slider" tabIndex={0} aria-label="Bodyweight trend" aria-valuemin={1} aria-valuemax={shown.length}
            aria-valuenow={(picked ? shown.indexOf(picked) : shown.length - 1) + 1} aria-valuetext={read(picked ?? last)}
            onPointerDown={pick} onPointerMove={(event) => { if (event.buttons || event.pointerType === "mouse") pick(event); }} onKeyDown={step}
          >
            {ticks.map((tick) => <g key={tick}><line x1={LEFT} x2={width - RIGHT} y1={y(tick)} y2={y(tick)} className="trend-gridline" /><text x={LEFT - 8} y={y(tick) + 4} textAnchor="end" className="trend-axis-label">{tick}</text></g>)}
            {picked && <line x1={x(picked)} x2={x(picked)} y1={TOP} y2={HEIGHT - BOTTOM} className="bodyweight-chart-cursor" />}
            {shown.map((point) => <circle key={point.id} cx={x(point)} cy={y(point.raw)} r={shown.length > 90 ? 2 : 3.5} className="bodyweight-chart-dot" />)}
            <path d={smoothPath(shown.map((point) => [x(point), y(point.ema)]))} className="bodyweight-chart-line" />
            <circle cx={x(picked ?? last)} cy={y((picked ?? last).ema)} r="5" className="bodyweight-chart-now" />
            <text x={LEFT} y={HEIGHT - 8} className="trend-axis-label">{short(first.date, Boolean(years))}</text>
            <text x={width - RIGHT} y={HEIGHT - 8} textAnchor="end" className="trend-axis-label">{short(last.date, Boolean(years))}</text>
          </svg>
          <p className="bodyweight-chart-read">{picked ? read(picked) : "Line: your trend. Dots: each weigh-in. Tap to read one."}</p>
        </>
      ) : <p className="bodyweight-chart-note">{shown.length ? "Only one weigh-in" : "No weigh-ins"} in the last {range} days. Try a longer range.</p>}
      <div className="range-switch" role="group" aria-label="Bodyweight range">{RANGES.map(([value, label]) => <button key={value} type="button" aria-pressed={range === value} className={range === value ? "active" : ""} onClick={() => { setRange(value); setPickedId(null); }}>{label}</button>)}</div>
    </div>
  );
}
