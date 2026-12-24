"use client";
import { ChevronDown, ChevronRight } from "lucide-react";
import { useMemo, useState } from "react";

import { Button } from "@/components/ui/button";
import { bestLifts, type BestLift } from "../domain/best-lifts";
import { strengthComparisons, strengthProfile } from "../domain/strength-profile";
import { RECENT_STRENGTH_WINDOW_DAYS } from "../domain/training-insights";
import type { TrainingState, Unit } from "../domain/training-types";
import { formatDate } from "./shared";

const FIRST = 5;
const setText = (label: string) => label.replace(/ total(?= ×)/, "").replace("Bodyweight + ", "+");
const MEANING = { e1rm: "est. 1 rep max", load: "heaviest", reps: "most reps" } as const;

function Row({ lift, unit, recent, onOpen }: { lift: BestLift; unit: Unit; recent: boolean; onOpen?: () => void }) {
  const percent = Math.min(100, Math.floor(lift.share * 100));
  const isBest = lift.share >= 1;
  const content = <>
    <span className="best-lift-copy">
      <strong>{lift.name}</strong>
      <small className="strength-result-note">{setText(lift.best.setLabel)} · {formatDate(lift.best.date)}</small>
    </span>
    <span className="best-lift-value"><b>{Math.round(lift.best.value * 10) / 10 % 1 && lift.metric === "load" ? Math.round(lift.best.value * 10) / 10 : Math.round(lift.best.value)}{lift.metric !== "reps" && <i> {unit}</i>}</b><small>{MEANING[lift.metric]}</small></span>
    {onOpen && <ChevronRight aria-hidden="true" />}
    {recent && <span className="best-lift-bar"><span aria-hidden="true"><i style={{ width: `${percent}%` }} /></span><small className={isBest ? "is-best" : ""}>{isBest ? "Your best ever" : `${percent}% of your best ever`}</small></span>}
  </>;
  return <li>{onOpen ? <button type="button" className="best-lift" onClick={onOpen}>{content}</button> : <div className="best-lift">{content}</div>}</li>;
}

/** Each exercise once, with its best set. Tap one to see its chart. */
export function BestLiftsCard({ state, today, currentBodyweight, onOpenChart }: { state: TrainingState; today: string; currentBodyweight: number | null; onOpenChart?: (key: string) => void }) {
  const unit = state.settings.defaultUnit;
  const [windowMode, setWindowMode] = useState<"42d" | "all">("42d");
  const [showAll, setShowAll] = useState(false);
  const recent = windowMode === "42d";
  const lifts = useMemo(() => bestLifts(state, today, recent ? RECENT_STRENGTH_WINDOW_DAYS : null), [state, today, recent]);
  const profile = useMemo(() => strengthProfile(state, unit, recent ? RECENT_STRENGTH_WINDOW_DAYS : 36500, today), [state, unit, recent, today]);
  const compared = strengthComparisons.flatMap((item) => {
    const lift = profile.get(item.lift), anchor = profile.get(item.anchor);
    return lift && anchor ? [{ ...item, ratio: lift.value / anchor.value }] : [];
  });
  const toBodyweight = currentBodyweight ? (["Bench press", "Squat", "Deadlift", "Overhead press"] as const).flatMap((name) => { const lift = profile.get(name); return lift ? [{ name, ratio: lift.value / currentBodyweight }] : []; }) : [];
  return <section className="progress-panel best-lifts">
    <div className="progress-heading">
      <h2>Best lifts</h2>
      <div className="range-switch" role="group" aria-label="Best lifts range">
        <button type="button" aria-pressed={recent} className={recent ? "active" : ""} onClick={() => setWindowMode("42d")}>42 days</button>
        <button type="button" aria-pressed={!recent} className={recent ? "" : "active"} onClick={() => setWindowMode("all")}>All</button>
      </div>
    </div>
    {lifts.length ? <ul className="best-lift-list">{(showAll ? lifts : lifts.slice(0, FIRST)).map((lift) => <Row key={lift.key} lift={lift} unit={unit} recent={recent} onOpen={onOpenChart ? () => onOpenChart(lift.key) : undefined} />)}</ul>
      : <p className="mt-2 text-sm text-white/65">{recent ? "No finished sets in the last 42 days. Try All." : "Your best sets appear here after your first finished workout."}</p>}
    {lifts.length > FIRST && <Button type="button" variant="outline" className="mt-2 min-h-11 w-full border-white/10 text-white" aria-expanded={showAll} onClick={() => setShowAll((open) => !open)}>{showAll ? "Show fewer" : `Show all ${lifts.length} exercises`}</Button>}
    {(compared.length > 0 || toBodyweight.length > 0) && <details className="coverage-method mt-2">
      <summary><span>How your lifts compare</span><ChevronDown aria-hidden="true" className="size-4 shrink-0 opacity-60" /></summary>
      <ul className="best-lift-compare">
        {compared.map((item) => <li key={item.label}><span>{item.lift} is {item.ratio.toFixed(2)}× your {item.anchor.toLowerCase()}</span><small>A common guide is {item.guide}×</small></li>)}
        {toBodyweight.map((item) => <li key={item.name}><span>{item.name} is {item.ratio.toFixed(2)}× your bodyweight</span></li>)}
      </ul>
      <p className="mt-2 text-sm text-white/60">One rep max is an estimate from your best barbell set of 10 reps or fewer. Warm-ups don’t count.</p>
    </details>}
  </section>;
}
