"use client";
import { Flag, Save } from "lucide-react";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { readDecimalEntry } from "../domain/decimal-entry";
import type { BodyweightTrendPoint } from "../domain/progress-trends";
import { changesSince, goalWeight, startDay, startWeight, trendOn } from "../domain/start-line";
import { validMeasurementDate } from "../domain/training-workflow";
import type { StartLine, TrainingState, Unit } from "../domain/training-types";

/** Under the weight graph. */
export function StartLineRow({ line, today, onOpen }: { line?: StartLine; today: string; onOpen: () => void }) {
  return <button type="button" className="start-line-row" onClick={onOpen}>
    <Flag aria-hidden="true" />{line ? <span>Start line: {startDay(line.date, today)} · <b>Change</b></span> : <b>Set a start line</b>}
  </button>;
}

/** What changed since the start line, only where there is a real result on both sides. */
export function SinceCard({ state, today, onChange }: { state: TrainingState; today: string; onChange: () => void }) {
  const line = state.settings.startLine;
  const changes = useMemo(() => changesSince(state, today), [state, today]);
  if (!line) return null;
  return <section className="progress-panel since-card" aria-labelledby="since-title">
    <div className="since-head"><h2 id="since-title">Since {startDay(line.date, today)}</h2><button type="button" aria-label="Change start line" onClick={onChange}>Change</button></div>
    {changes.length ? <ul>{changes.map((item) => <li key={item.id}>
      <strong>{item.name}</strong><small>{item.kind}</small>
      <span>{item.from} <i aria-label="to">→</i> {item.to}</span><b className={item.better ? "is-better" : ""}>{item.change}</b>
    </li>)}</ul> : <p>Your changes show here after your next workouts.</p>}
  </section>;
}

const read = (text: string, unit: Unit) => { const entry = readDecimalEntry(text, unit); return !entry.ok ? NaN : entry.value; };
const usable = (value: number | null) => value === null || (Number.isFinite(value) && value > 0 && value <= 1500);

export function StartLineDialog({ line, points, unit, today, onSave, onRemove, onClose }: {
  line?: StartLine; points: BodyweightTrendPoint[]; unit: Unit; today: string;
  onSave: (line: StartLine) => void; onRemove: () => void; onClose: () => void;
}) {
  const [date, setDate] = useState(line?.date ?? today);
  const savedWeight = line?.weight ? String(startWeight(line, points, unit)!.value) : null, savedGoal = line ? goalWeight(line, unit) : null;
  /** Null until something is typed: then the box follows the trend on the chosen date. */
  const [typed, setTyped] = useState<string | null>(savedWeight);
  const [goal, setGoal] = useState(savedGoal === null ? "" : String(savedGoal));
  const near = validMeasurementDate(date) ? trendOn(date, points) : null, trend = near ? String(Number(near.ema.toFixed(1))) : "";
  const byHand = Boolean(typed?.trim());
  const note = byHand ? `Typed. Empty the box to use your trend${near ? `, ${trend} ${unit}` : ""}.`
    : near ? `From your trend on ${startDay(near.date, today)}.` : "No weigh-in within a week of this date. Type a weight, or leave it empty.";
  const save = () => {
    if (!validMeasurementDate(date) || date > today) return toast.error("Use a valid date that is not in the future");
    const weight = byHand ? read(typed!, unit) : null, target = read(goal, unit);
    if (!usable(weight) || !usable(target)) return toast.error("Enter a realistic bodyweight");
    onSave({
      date,
      // An untouched number keeps the unit it was typed in, so switching lb and kg never moves it.
      ...(weight !== null ? { weight: typed === savedWeight && line?.weight ? line.weight : { value: weight, unit } } : {}),
      ...(target !== null ? { goalWeight: goal === String(savedGoal) && line?.goalWeight ? line.goalWeight : { value: target, unit } } : {}),
    });
    onClose();
  };
  return <Dialog open onOpenChange={(open) => { if (!open) onClose(); }}>
    <DialogContent onOpenAutoFocus={(event) => event.preventDefault()} className="border-white/10 bg-[#151713] text-white sm:max-w-md">
      <DialogHeader className="text-left"><DialogTitle>Start line</DialogTitle><DialogDescription className="text-white/65">One date to compare everything with, such as the day after a test.</DialogDescription></DialogHeader>
      <div className="grid gap-4 py-2">
        <label className="field-label">Date<Input type="date" max={today} value={date} onChange={(event) => setDate(event.target.value)} className="mt-2 border-white/10 bg-black/20" /></label>
        <div><label className="field-label">Starting weight ({unit})<Input inputMode="decimal" aria-describedby="start-weight-note" value={typed ?? trend} onChange={(event) => setTyped(event.target.value)} placeholder={trend || "e.g. 180"} className="mt-2 border-white/10 bg-black/20" /></label>
          <p id="start-weight-note" className="mt-1.5 text-sm text-white/65">{note}</p></div>
        <label className="field-label">Goal weight ({unit}), optional<Input inputMode="decimal" value={goal} onChange={(event) => setGoal(event.target.value)} placeholder="e.g. 175" className="mt-2 border-white/10 bg-black/20" /></label>
      </div>
      <DialogFooter>{line && <Button variant="outline" onClick={() => { onRemove(); onClose(); }} className="border-white/10 bg-transparent text-white">Remove</Button>}<Button onClick={save} className="bg-[var(--lime)] font-black text-[#11140d] hover:bg-[var(--lime)]/90"><Save /> Save</Button></DialogFooter>
    </DialogContent>
  </Dialog>;
}
