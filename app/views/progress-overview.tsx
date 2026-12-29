"use client";
import { ChevronRight, type LucideIcon, Plus } from "lucide-react";
import { useMemo, useState } from "react";

import { cardioWeeks, weekHeadline } from "../domain/progress-overview";
import { weekWindows, weeklyProgressSummary, weeklySessions } from "../domain/weekly-summary";
import { distanceText, performedActivityMeasure, totalTimeText } from "../domain/completion";
import { ownIconFor } from "../domain/activity-icons";
import { foldedName } from "../domain/exercise-identity";
import { activityTypeSvg } from "../domain/exercise-catalog";
import { activityRows, joinHyroxRuns } from "../domain/training-workflow";
import { trainingWeekStreak } from "../domain/training-streak";
import { METRE_TYPES, paceLine } from "./activity-numbers";
import { ExerciseThumb } from "./exercise-thumb";
import { ownActivities, ownPicture } from "./own-activity";
import { formatDate } from "./shared";
import type { CardioEntry, TrainingState } from "../domain/training-types";

const LABELS: Record<CardioEntry["activityType"], string> = { run: "Runs", ruck: "Rucks", bike: "Cycling", row: "Rowing", swim: "Swimming", water_polo: "Water polo", circuit: "Circuits", mobility: "Mobility", walk: "Walks", hike: "Hikes", force: "Sled", soccer: "Soccer", grappling: "Grappling", yoga: "Yoga", other: "Other" };

/** 32:12 or 1:05:30. */
const clockText = (minutes: number) => {
  const total = Math.round(minutes * 60), h = Math.floor(total / 3600), m = Math.floor((total % 3600) / 60), s = String(total % 60).padStart(2, "0");
  return h ? `${h}:${String(m).padStart(2, "0")}:${s}` : `${m}:${s}`;
};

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
  const goal = trainingWeekStreak(state, today).targetDays;
  const stats = [
    { value: current.daysTrained > goal ? String(current.daysTrained) : `${current.daysTrained} of ${goal}`, label: "days" },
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

const LIST_STEP = 5;
/** "Pace 5:22 per km" in two parts, so the number can be large. */
const splitPace = (line: string) => /^(?:Pace|Speed) (\S+) (.+)$/.exec(line);

export function CardioWeeksCard({ state, today, onOpenWorkout, onLogActivity }: { state: TrainingState; today: string; onLogActivity?: () => void; onOpenWorkout?: (workoutId: string) => void }) {
  const weeks = useMemo(() => cardioWeeks(state, today), [state, today]);
  const [picked, setPicked] = useState<string | null>(null);
  const [shown, setShown] = useState(LIST_STEP);
  const [allTypes, setAllTypes] = useState(false);
  const active = weeks.find((item) => item.type === picked) ?? weeks[0];
  const type = active?.type;
  const rows = useMemo(() => type ? joinHyroxRuns(activityRows(state, type, "", today)).map(({ workout, activity }) => {
    const { minutes, distanceKm } = performedActivityMeasure(activity);
    return { workout, activity, minutes, distanceKm, // HYROX splits include the way to the next station, so they say nothing about pace.
      pace: activity.segments?.length || workout.hyrox ? "" : paceLine({ activityType: type, actualDurationMin: minutes, actualDistanceKm: distanceKm }) };
  }) : [], [state, today, type]);
  const own = ownActivities(state.customExercises);
  // An activity of your own keeps the picture you picked for it.
  const pictureOf = (activity: CardioEntry) => { const entry = own.find((item) => foldedName(item.name) === foldedName(activity.name)); return entry ? ownPicture(entry) : activity.activityType === "other" ? ownIconFor(activity.name) : activityTypeSvg(activity.activityType); };
  const hyrox = !active && cardioWeeks(state, today, 8, true).length > 0;
  if (!active) return <section className="progress-panel"><h2 className="font-bold">{hyrox ? "Only HYROX in the last 8 weeks" : "No cardio in the last 8 weeks"}</h2><p className="mt-1 text-sm text-white/65">{hyrox ? "Your HYROX results are in History. Other runs, rides and rucks show up here." : "Finished runs, rides, rucks and circuits show up here."}</p>{onLogActivity && <button type="button" className="start-second mt-3" onClick={onLogActivity}><Plus aria-hidden="true" /> Log an activity</button>}</section>;
  const unit = (value: number) => active.measure === "sessions" ? `${value.toLocaleString()} session${value === 1 ? "" : "s"}` : active.measure === "min" ? value > 0 && value < 1 ? totalTimeText(value) : `${Math.round(value).toLocaleString()} min` : `${value.toLocaleString()} ${active.measure}`;
  const now = active.values.at(-1)!;
  const best = Math.max(...active.values);
  const paces = cardioPaces(rows.filter((row) => row.pace && row.workout.date >= weekWindows(today, 8)[0]!.start), active.type);
  const typesShown = allTypes ? weeks : weeks.slice(0, weeks.length > 4 ? 3 : 4);
  if (!typesShown.includes(active)) typesShown.push(active);
  const total = Number(active.values.reduce((sum, value) => sum + value, 0).toFixed(1));
  return (
    <>
    <section className="progress-panel week-card" aria-label="Cardio by week">
      {weeks.length > 1 && <div className="cardio-types" role="group" aria-label="Activity">{typesShown.map((item) => <button key={item.type} type="button" aria-pressed={item === active} onClick={() => { setPicked(item.type); setShown(LIST_STEP); }}>{LABELS[item.type]}</button>)}{typesShown.length < weeks.length && <button type="button" onClick={() => setAllTypes(true)}>More</button>}</div>}
      <p className="week-card-when">{LABELS[active.type]}, this week</p>
      <h2>{unit(now)}</h2>
      <WeekBars values={active.values} label={`${LABELS[active.type]} per week in ${active.measure}`} />
      <dl className="week-card-stats">{paces.map((item) => <div key={item.label}><dt>{item.label}</dt><dd>{item.value}</dd></div>)}<div><dt>in 8 weeks</dt><dd>{unit(total)}</dd></div>{!paces.length && <div><dt>biggest week</dt><dd>{unit(best)}</dd></div>}</dl>
      {active.incomplete && <p className="week-card-note">Some sessions have no {active.measure === "min" ? "time" : "distance"}, so the real total is higher.</p>}
    </section>
    <section aria-label={`Last ${LABELS[active.type].toLowerCase()}`}>
      <h2 className="overview-label">Last {active.type === "other" ? "other activities" : LABELS[active.type].toLowerCase()}</h2>
      <div className="overview-rows cardio-last">{rows.slice(0, shown).map(({ workout, activity, minutes, distanceKm, pace }) => {
        const main = [distanceKm ? distanceText(distanceKm, METRE_TYPES.has(active.type) || active.type === "force") : "", minutes ? clockText(minutes) : ""].filter(Boolean).join(" · ") || activity.name;
        const body = <><ExerciseThumb name={activity.name} svg={pictureOf(activity)} size={48} iconStyle={state.settings.exerciseIconStyle ?? "light"} /><span className="overview-copy"><strong>{main}</strong><small>{[formatDate(workout.date), pace.replace(/^(?:Pace|Speed) /, "") || (main === activity.name ? "" : activity.name)].filter(Boolean).join(" · ")}</small></span></>;
        return onOpenWorkout ? <button key={activity.id} type="button" onClick={() => onOpenWorkout(workout.id)}>{body}<ChevronRight aria-hidden="true" /></button> : <div key={activity.id}>{body}</div>;
      })}</div>
      {rows.length > shown && <button type="button" className="start-second mt-3" onClick={() => setShown(shown + 20)}>Show more</button>}
    </section>
    </>
  );
}

/** Average and fastest, from the ones with both a time and a distance. */
export function cardioPaces(rows: ReadonlyArray<{ minutes: number | null; distanceKm: number | null }>, type: CardioEntry["activityType"]): Array<{ label: string; value: string }> {
  const timed = rows.filter((row): row is { minutes: number; distanceKm: number } => Boolean(row.minutes && row.distanceKm));
  if (!timed.length) return [];
  const sum = timed.reduce((all, row) => ({ minutes: all.minutes + row.minutes, km: all.km + row.distanceKm }), { minutes: 0, km: 0 });
  const average = splitPace(paceLine({ activityType: type, actualDurationMin: sum.minutes, actualDistanceKm: sum.km }));
  // A short sprint is not compared with a real run.
  const long = type === "run" ? timed.filter((row) => row.distanceKm >= 5) : timed;
  const quickest = long.length > 1 ? long.reduce((a, b) => b.minutes / b.distanceKm < a.minutes / a.distanceKm ? b : a) : null;
  const fastest = quickest && splitPace(paceLine({ activityType: type, actualDurationMin: quickest.minutes, actualDistanceKm: quickest.distanceKm }));
  return [...(average ? [{ label: `average ${average[2]}`, value: average[1]! }] : []), ...(fastest ? [{ label: type === "run" ? "fastest, 5 km+" : "fastest", value: fastest[1]! }] : [])];
}
