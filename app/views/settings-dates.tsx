"use client";
import { UNDO_MS } from "../domain/undo-time";
import { useEffect, useRef, useState } from "react";
import { CalendarRange, ChevronDown, ChevronRight, Flag, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { dayDistance, scheduleRows, type ScheduleRow } from "../domain/schedule-rows";
import { uid, type TrainingState } from "../domain/training-types";
import { validMeasurementDate } from "../domain/training-workflow";
import { ChoiceChips } from "./choice-chips";
import type { SetTrainingState } from "./settings-parts";
import { formatDate } from "./shared";

type Draft = { id: string | null; kind: "event" | "phase"; label: string; start: string; end: string };
type Schedule = TrainingState["scheduleContext"];

/** Races, trips and time off in one list. Add and change both open the same small form. */
export function SettingsDates({ state, setState, today, demoActive }: { state: TrainingState; setState: SetTrainingState; today: string; demoActive: boolean }) {
  const [draft, setDraft] = useState<Draft | null>(null);
  const demoActiveRef = useRef(demoActive);
  useEffect(() => { demoActiveRef.current = demoActive; }, [demoActive]);
  const rows = scheduleRows(state.scheduleContext);
  const coming = rows.filter((row) => row.end >= today);
  const past = rows.filter((row) => row.end < today).reverse();
  const change = (update: (schedule: Schedule) => Schedule) => setState((current) => ({ ...current, scheduleContext: update(current.scheduleContext) }));
  /** Marks one row as removed, or brings it back. */
  const setRemoved = (row: Pick<Draft, "id" | "kind">, removed: boolean) => {
    const updatedAt = new Date().toISOString();
    const mark = <T extends { id: string }>(items: T[]): T[] => items.map((item) => item.id === row.id ? { ...item, updatedAt, deletedAt: removed ? updatedAt : undefined } : item);
    change((schedule) => row.kind === "event" ? { ...schedule, events: mark(schedule.events) } : { ...schedule, phases: mark(schedule.phases) });
  };
  const remove = (row: Draft) => {
    const wasDemo = demoActiveRef.current;
    setRemoved(row, true);
    setDraft(null);
    const toastId = toast(`Removed "${row.label}"`, { duration: UNDO_MS, action: { label: "Undo", onClick: () => { toast.dismiss(toastId); if (demoActiveRef.current === wasDemo) setRemoved(row, false); } } });
  };
  const save = () => {
    if (!draft) return;
    const label = draft.label.trim(), end = draft.kind === "event" ? draft.start : draft.end;
    if (!label) return toast.error("Give it a name");
    if (!validMeasurementDate(draft.start) || !validMeasurementDate(end)) return toast.error("Choose a date");
    if (end < draft.start) return toast.error("The last day is before the first day");
    const updatedAt = new Date().toISOString();
    change((schedule) => {
      if (draft.kind === "event") {
        const entry = { id: draft.id ?? uid("event"), date: draft.start, label, updatedAt };
        const events = draft.id ? schedule.events.map((item) => item.id === draft.id ? { ...item, ...entry } : item) : [...schedule.events, entry];
        return { ...schedule, events: events.sort((a, b) => a.date.localeCompare(b.date)) };
      }
      const entry = { id: draft.id ?? uid("phase"), start: draft.start, end, label, updatedAt };
      const phases = draft.id ? schedule.phases.map((item) => item.id === draft.id ? { ...item, ...entry } : item) : [...schedule.phases, entry];
      return { ...schedule, phases: phases.sort((a, b) => a.start.localeCompare(b.start)) };
    });
    setDraft(null);
  };
  const line = (row: ScheduleRow) => <button key={row.id} type="button" className="date-row" onClick={() => setDraft({ ...row })}>
    <i aria-hidden="true">{row.kind === "event" ? <Flag /> : <CalendarRange />}</i>
    <span><strong>{row.label}</strong><small>{row.kind === "event" ? `${formatDate(row.start)}${row.end >= today ? `, ${dayDistance(today, row.start)}` : ""}` : `${formatDate(row.start)} to ${formatDate(row.end)}`}</small></span><ChevronRight aria-hidden="true" />
  </button>;
  return <section className="settings-panel" id="settings-dates">
    <h2 className="settings-page-title">Dates</h2>
    <div className="date-rows">{coming.map(line)}</div>
    {!coming.length && <p className="text-sm text-white/60">Races, trips and time off. Your AI plans around them.</p>}
    <Button variant="outline" className="plain-add mt-3 w-full" onClick={() => setDraft({ id: null, kind: "event", label: "", start: today, end: today })}><Plus /> Add an event, trip or time off</Button>
    {past.length > 0 && <details className="sheet-more mt-3"><summary><span>Past dates</span><span className="sheet-more-value">{past.length}</span><ChevronDown aria-hidden="true" /></summary><div className="date-rows">{past.map(line)}</div></details>}
    <Dialog open={draft !== null} onOpenChange={(open) => { if (!open) setDraft(null); }}>
      <DialogContent onOpenAutoFocus={(event) => event.preventDefault()} className="border-white/10 bg-[#151713] text-white sm:max-w-md">
        {draft && <><DialogHeader className="text-left"><DialogTitle>{draft.id ? "Change date" : "Add a date"}</DialogTitle><DialogDescription className="text-white/65">It shows on your calendar and in the summary for your AI.</DialogDescription></DialogHeader>
          {!draft.id && <ChoiceChips label="How long?" value={draft.kind} options={[["event", "One day"], ["phase", "A few days"]]} onChange={(kind) => setDraft({ ...draft, kind, end: draft.end < draft.start ? draft.start : draft.end })} />}
          <label className="field-label block">Name<Input value={draft.label} placeholder={draft.kind === "event" ? "Race, test, competition" : "Trip, camp, night shifts, time off"} onChange={(event) => setDraft({ ...draft, label: event.target.value })} className="soft-field mt-1.5" /></label>
          <div className={draft.kind === "event" ? "" : "grid grid-cols-2 gap-3"}>
            <label className="field-label block min-w-0">{draft.kind === "event" ? "Date" : "First day"}<Input type="date" value={draft.start} onChange={(event) => setDraft({ ...draft, start: event.target.value })} className="soft-field mt-1.5" /></label>
            {draft.kind === "phase" && <label className="field-label block min-w-0">Last day<Input type="date" value={draft.end} onChange={(event) => setDraft({ ...draft, end: event.target.value })} className="soft-field mt-1.5" /></label>}
          </div>
          <div className="flex gap-2">{draft.id && <Button variant="ghost" className="min-h-12 text-red-300" aria-label={`Remove ${draft.label || "date"}`} onClick={() => remove(draft)}><Trash2 /> Remove</Button>}<Button className="min-h-12 flex-1 bg-[var(--lime)] font-bold text-[#11140d]" onClick={save}>Save</Button></div>
        </>}
      </DialogContent>
    </Dialog>
  </section>;
}
