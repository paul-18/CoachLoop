"use client";
import { ChevronRight, type LucideIcon } from "lucide-react";
import { useMemo, useState } from "react";

import { cardioWeeks, weekHeadline } from "../domain/progress-overview";
import { weeklyProgressSummary, weeklySessions } from "../domain/weekly-summary";
import type { CardioEntry, TrainingState } from "../domain/training-types";

const LABELS: Record<CardioEntry["activityType"], string> = { run: "Runs", ruck: "Rucks", bike: "Cycling", row: "Rowing", swim: "Swimming", water_polo: "Water polo", circuit: "Circuits", mobility: "Mobility", walk: "Walks", hike: "Hikes", force: "Sled", soccer: "Soccer", grappling: "Grappling", yoga: "Yoga", other: "Other" };

function WeekBars({ values, label }: { values: number[]; label: string }) {
  const most = Math.max(1, ...values);
  return (
    <>
      <div className="week-bars" role="img" aria-label={`${label}, oldest week first: ${values.join(", ")}`}>
        {values.map((value, index) => <span key={index} className={index === values.length - 1 ? "is-now" : ""} style={{ height: `${value ? Math.max(12, value / most * 100) : 4}%` }} />)}
      </div>
      <div className="week-bars-ends" aria-hidden="true"><span>{values.length - 1} weeks ago</span><span>This week</span></div>
    </>
  );
}

export function WeekCard({ state, today }: { state: TrainingState; today: string }) {
  const summary = useMemo(() => weeklyProgressSummary(state, today), [state, today]);
  const weeks = useMemo(() => weeklySessions(state, today), [state, today]);
  const { title, note } = weekHeadline(summary);
  const { current, previous } = summary;
  const stats = [
    { value: `${current.daysTrained} of 7`, label: "days" },
    { value: String(current.strengthSets), label: current.strengthSets === 1 ? "strength set" : "strength sets" },
    ...(current.runKm > 0 || previous.runKm > 0 ? [{ value: `${current.runKm} km`, label: "run" }] : []),
    ...(current.soccerMin > 0 || previous.soccerMin > 0 ? [{ value: `${current.soccerMin} min`, label: "soccer" }] : []),
  ];
  return (
    <section className="progress-panel week-card" data-v156="weekly-comparison" aria-label="This week summary">
      <p className="week-card-when">This week</p>
      <h2>{title}</h2>
      <p className="week-card-note">{note}</p>
      <WeekBars values={weeks} label="Workouts per week" />
      <dl className="week-card-stats">{stats.map((stat) => <div key={stat.label}><dt>{stat.label}</dt><dd>{stat.value}</dd></div>)}</dl>
    </section>
  );
}

export type OverviewRow = { id: string; icon: LucideIcon; title: string; note?: string; value?: string; accent?: boolean; onOpen: () => void };
export function OverviewRows({ rows }: { rows: OverviewRow[] }) {
  if (!rows.length) return null;
  return (
    <section aria-label="More progress">
      <h2 className="overview-label">Tap for more</h2>
      <div className="overview-rows">
        {rows.map((row) => (
          <button key={row.id} type="button" onClick={row.onOpen}>
            <span className="overview-icon"><row.icon aria-hidden="true" /></span>
            <span className="overview-copy"><strong>{row.title}</strong>{row.note && <small>{row.note}</small>}</span>
            {row.value && <b className={row.accent ? "is-accent" : ""}>{row.value}</b>}
            <ChevronRight aria-hidden="true" />
          </button>
        ))}
      </div>
    </section>
  );
}

export function CardioWeeksCard({ state, today }: { state: TrainingState; today: string }) {
  const weeks = useMemo(() => cardioWeeks(state, today), [state, today]);
  const [picked, setPicked] = useState<string | null>(null);
  const active = weeks.find((item) => item.type === picked) ?? weeks[0];
  if (!active) return <section className="progress-panel"><h2 className="font-bold">No cardio in the last 8 weeks</h2><p className="mt-1 text-sm text-white/65">Finished runs, rides, rucks and circuits show up here.</p></section>;
  const unit = (value: number) => active.measure === "sessions" ? `${value.toLocaleString()} session${value === 1 ? "" : "s"}` : `${value.toLocaleString()} ${active.measure}`;
  const now = active.values.at(-1)!;
  const best = Math.max(...active.values);
  const total = Number(active.values.reduce((sum, value) => sum + value, 0).toFixed(1));
  return (
    <section className="progress-panel week-card" aria-label="Cardio by week">
      {weeks.length > 1 && <div className="cardio-types" role="group" aria-label="Activity">{weeks.map((item) => <button key={item.type} type="button" aria-pressed={item === active} onClick={() => setPicked(item.type)}>{LABELS[item.type]}</button>)}</div>}
      <p className="week-card-when">{LABELS[active.type]}, this week</p>
      <h2>{unit(now)}</h2>
      <WeekBars values={active.values} label={`${LABELS[active.type]} per week in ${active.measure}`} />
      <dl className="week-card-stats"><div><dt>in 8 weeks</dt><dd>{unit(total)}</dd></div><div><dt>biggest week</dt><dd>{unit(best)}</dd></div></dl>
      {active.incomplete && <p className="week-card-note">Some sessions have no {active.measure === "min" ? "time" : "distance"}, so the real total is higher.</p>}
    </section>
  );
}
