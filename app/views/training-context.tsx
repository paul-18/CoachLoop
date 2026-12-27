"use client";
import { UNDO_MS } from "../domain/undo-time";
import { useState } from "react";
import { CalendarClock, ChevronRight, Pencil, Trash2 } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { CONTEXT_CATEGORIES, contextLabels, visibleContext } from "../domain/training-context";
import { uid, type TrainingContextEntry } from "../domain/training-types";
import { validMeasurementDate } from "../domain/training-workflow";
import { formatDate } from "./shared";
import { readDecimalEntry } from "../domain/decimal-entry";

const range = (entry: TrainingContextEntry) => entry.start === entry.end ? formatDate(entry.start) : `${formatDate(entry.start)} – ${formatDate(entry.end)}`;

/** Work, field and sleep stress for the coach. Kept apart from workouts, so it can never earn training credit. */
export function TrainingContext({ entries, today, open, onOpenChange, onSave }: { entries?: TrainingContextEntry[]; today: string; open: boolean; onOpenChange: (open: boolean) => void; onSave: (entry: TrainingContextEntry) => void }) {
  const blank = () => ({ id: "", start: today, end: today, categories: [] as string[], hours: "", note: "" });
  const [draft, setDraft] = useState(blank);
  const saved = visibleContext(entries);
  const current = saved.find((entry) => entry.start <= today && entry.end >= today);
  const set = (next: Partial<typeof draft>) => setDraft((value) => ({ ...value, ...next }));

  const save = () => {
    const typedHours = draft.hours.trim() ? readDecimalEntry(draft.hours) : null;
    if (typedHours && !typedHours.ok) return toast.error(typedHours.message);
    const hours = typedHours?.ok ? typedHours.value : null;
    if (!draft.categories.length && !draft.note.trim()) return toast.error("Choose at least one type or add a note");
    if (!validMeasurementDate(draft.start) || !validMeasurementDate(draft.end) || draft.end < draft.start) return toast.error("Choose an end date on or after the start date");
    if (draft.start > today) return toast.error("Log this once it has started. Upcoming events go in Settings.");
    if (new Date(draft.end).getTime() - new Date(today).getTime() > 92 * 86_400_000) return toast.error("Choose an end date within the next three months");
    if (typedHours && (hours === null || hours <= 0 || hours > 2000)) return toast.error("Enter hours as a number, such as 48");
    onSave({ id: draft.id || uid("context"), start: draft.start, end: draft.end, categories: draft.categories, ...(hours !== null ? { hours } : {}), note: draft.note.trim(), updatedAt: new Date().toISOString() });
    toast.success(draft.id ? "Context updated" : "Context saved for your next AI summary");
    onOpenChange(false);
    setDraft(blank());
  };
  const remove = (entry: TrainingContextEntry) => {
    const now = new Date().toISOString();
    onSave({ ...entry, deletedAt: now, updatedAt: now });
    if (draft.id === entry.id) setDraft(blank());
    const toastId = toast("Context removed", { duration: UNDO_MS, action: { label: "Undo", onClick: () => { toast.dismiss(toastId); onSave({ ...entry, updatedAt: new Date().toISOString() }); } } });
  };

  return (
    <>
      {/* On Today only while something is going on. Adding one is under Log something else. */}
      {current && <button type="button" className="context-entry" onClick={() => onOpenChange(true)}>
        <CalendarClock aria-hidden="true" /><span><strong>{contextLabels(current).join(", ") || current.note}</strong><small>{current.start === current.end ? "Today" : `Until ${formatDate(current.end)}`}</small></span><ChevronRight aria-hidden="true" />
      </button>}
      <Dialog open={open} onOpenChange={(next) => { onOpenChange(next); if (!next) setDraft(blank()); }}>
        <DialogContent onOpenAutoFocus={(event) => event.preventDefault()} className="max-h-[92dvh] overflow-y-auto border-white/10 bg-[#151713] text-white sm:max-w-md">
          <DialogHeader className="text-left"><DialogTitle>{draft.id ? "Edit context" : "Travel, sleep or hard work"}</DialogTitle><DialogDescription className="text-white/65">Included in the summary for your AI. It does not count as a workout, volume or a streak day.</DialogDescription></DialogHeader>
          <div role="group" aria-label="Type, choose any" className="flex flex-wrap gap-2">
            {CONTEXT_CATEGORIES.map(([id, label]) => {
              const on = draft.categories.includes(id);
              return <button key={id} type="button" aria-pressed={on} className="context-chip" onClick={() => set({ categories: on ? draft.categories.filter((item) => item !== id) : [...draft.categories, id] })}>{label}</button>;
            })}
          </div>
          <div className="grid min-w-0 grid-cols-2 gap-3">
            <label className="field-label min-w-0">From<Input type="date" max={today} value={draft.start} onChange={(event) => set({ start: event.target.value, ...(event.target.value > draft.end ? { end: event.target.value } : {}) })} className="mt-1 block w-full min-w-0 max-w-full border-white/10 bg-black/20" /></label>
            <label className="field-label min-w-0">To<Input type="date" min={draft.start} value={draft.end} onChange={(event) => set({ end: event.target.value })} className="mt-1 block w-full min-w-0 max-w-full border-white/10 bg-black/20" /></label>
          </div>
          <label className="field-label">Hours · optional<Input inputMode="decimal" value={draft.hours} onChange={(event) => set({ hours: event.target.value })} placeholder="e.g. 48" className="mt-1 border-white/10 bg-black/20" /></label>
          <label className="field-label">Note · optional<Textarea maxLength={1000} value={draft.note} onChange={(event) => set({ note: event.target.value })} placeholder="e.g. Lots of walking with kit, little sleep" className="mt-1 border-white/10 bg-black/20" /></label>
          <DialogFooter><Button type="button" onClick={save} className="min-h-11 bg-[var(--lime)] font-black text-[#11140d] hover:bg-[var(--lime)]/90">{draft.id ? "Save changes" : "Save context"}</Button></DialogFooter>
          {saved.length > 0 && <section aria-label="Saved context">
            <h3 className="mb-1 text-sm font-bold">Saved</h3>
            <ul className="alias-links max-h-56 overflow-y-auto">{saved.map((entry) => <li key={entry.id}>
              <span className="!block min-w-0"><strong className="block break-words">{contextLabels(entry).join(", ") || "Note"}</strong><small className="block break-words text-white/65">{range(entry)}{entry.hours ? ` · ${entry.hours} h` : ""}{entry.note ? ` · ${entry.note}` : ""}</small></span>
              <span className="!flex-nowrap shrink-0 !gap-0"><Button type="button" variant="ghost" size="icon" className="min-h-11 min-w-11" aria-label={`Edit context ${range(entry)}`} onClick={() => setDraft({ id: entry.id, start: entry.start, end: entry.end, categories: entry.categories, hours: entry.hours ? String(entry.hours) : "", note: entry.note })}><Pencil /></Button><Button type="button" variant="ghost" size="icon" className="min-h-11 min-w-11" aria-label={`Remove context ${range(entry)}`} onClick={() => remove(entry)}><Trash2 /></Button></span>
            </li>)}</ul>
          </section>}
        </DialogContent>
      </Dialog>
    </>
  );
}
