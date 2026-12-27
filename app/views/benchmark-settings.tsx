"use client";

import { UNDO_MS } from "../domain/undo-time";
import { useEffect, useRef, useState } from "react";
import { Plus, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { dayDistance } from "../domain/schedule-rows";
import { benchmarkAttempts, benchmarkDueDate } from "../domain/benchmarks";
import { validMeasurementDate } from "../domain/training-workflow";
import { uid, type PinnedBenchmark, type TrainingState } from "../domain/training-types";
import { TestCard } from "./test-card";
import { useLocalDay } from "../pwa/use-local-day";

/** When to do it again, in one short line. */
const dueNote = (item: PinnedBenchmark, today: string) => {
  const due = benchmarkDueDate(item);
  return due ? due <= today ? "Time to do it again" : `Again ${dayDistance(today, due)}` : undefined;
};

function BenchmarkRow({ item, note, onSave, demoActiveRef }: { item: PinnedBenchmark; note?: string; onSave: (updater: (current: PinnedBenchmark) => PinnedBenchmark) => void; demoActiveRef: React.RefObject<boolean> }) {
  const today = useLocalDay();
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(item.name);
  const [protocol, setProtocol] = useState(item.protocol);
  const [result, setResult] = useState("");
  const [testedOn, setTestedOn] = useState(item.testedOn ?? today);
  const [retestDays, setRetestDays] = useState(item.retestDays === null ? "" : String(item.retestDays));
  const save = () => {
    const interval = retestDays.trim() ? Number(retestDays) : null;
    if (interval !== null && (!Number.isInteger(interval) || interval < 7 || interval > 365)) return toast.error("Use 7–365 days before testing again");
    if (!name.trim()) return toast.error("Name the test");
    if (result.trim() && (!validMeasurementDate(testedOn) || testedOn > today)) return toast.error("Choose a test date up to today");
    const now = new Date().toISOString();
    const previous = item.attempts?.length ? item.attempts : benchmarkAttempts(item);
    const trimmedProtocol = protocol.trim();
    const trimmedResult = result.trim();
    let nextAttempts = previous;
    let nextDeletedAttemptIds = item.deletedAttemptIds;
    if (trimmedResult) {
      const existingIndex = previous.findIndex((a) => a.date === testedOn && a.protocol.trim() === trimmedProtocol);
      const entry = { id: existingIndex >= 0 ? previous[existingIndex]!.id : uid("test"), date: testedOn, result: trimmedResult, protocol: trimmedProtocol, updatedAt: now };
      nextAttempts = existingIndex >= 0 ? previous.map((a, idx) => idx === existingIndex ? entry : a) : [...previous, entry];
      nextDeletedAttemptIds = item.deletedAttemptIds?.filter((id) => id !== entry.id);
    }
    const latest = [...nextAttempts].sort((a, b) => b.date.localeCompare(a.date) || b.updatedAt.localeCompare(a.updatedAt))[0];
    onSave((current) => ({ ...current, name: name.trim(), protocol: trimmedProtocol, result: latest?.result ?? "", testedOn: latest?.date ?? null, attempts: nextAttempts, deletedAttemptIds: nextDeletedAttemptIds, retestDays: interval, updatedAt: now }));
    setResult("");
    setEditing(false);
  };
  const removeTest = () => {
    const wasDemo = demoActiveRef.current;
    const now = new Date().toISOString();
    onSave((current) => ({ ...current, deletedAt: now, updatedAt: now }));
    setEditing(false);
    const toastId = toast(`Removed “${item.name}”`, { duration: UNDO_MS, action: { label: "Undo", onClick: () => {
      toast.dismiss(toastId);
      if (demoActiveRef.current !== wasDemo) return;
      onSave((current) => ({ ...current, deletedAt: undefined, updatedAt: new Date().toISOString() }));
    } } });
  };
  const removeAttempt = (attemptId: string) => {
    const now = new Date().toISOString();
    const wasDemo = demoActiveRef.current;
    const previous = item.attempts?.length ? item.attempts : benchmarkAttempts(item);
    const removedAttempt = previous.find((a) => a.id === attemptId);
    const nextAttempts = previous.filter((a) => a.id !== attemptId);
    const legacyId = removedAttempt ? `legacy-${item.id}-${removedAttempt.date}` : null;
    const nextDeletedIds = [...new Set([...(item.deletedAttemptIds ?? []), attemptId, ...(legacyId ? [legacyId] : [])])];
    const latest = [...nextAttempts].sort((a, b) => b.date.localeCompare(a.date) || b.updatedAt.localeCompare(a.updatedAt))[0];
    onSave((current) => ({ ...current, result: latest?.result ?? "", testedOn: latest?.date ?? null, attempts: nextAttempts, deletedAttemptIds: nextDeletedIds, updatedAt: now }));
    const toastId = toast("Attempt removed", removedAttempt ? {
      duration: UNDO_MS, action: {
        label: "Undo",
        onClick: () => {
          toast.dismiss(toastId);
          if (demoActiveRef.current !== wasDemo) return;
          const undoNow = new Date().toISOString();
          onSave((current) => {
            const currentAttempts = current.attempts?.length ? current.attempts : benchmarkAttempts(current);
            const restored = currentAttempts.some((a) => a.id === removedAttempt.id) ? currentAttempts : [...currentAttempts, removedAttempt];
            const restoredLatest = [...restored].sort((a, b) => b.date.localeCompare(a.date) || b.updatedAt.localeCompare(a.updatedAt))[0];
            return {
              ...current,
              result: restoredLatest?.result ?? "",
              testedOn: restoredLatest?.date ?? null,
              attempts: restored,
              deletedAttemptIds: (current.deletedAttemptIds ?? []).filter((id) => id !== attemptId && id !== legacyId),
              updatedAt: undoNow,
            };
          });
        },
      },
    } : undefined);
  };
  const openEditor = () => {
    setName(item.name); setProtocol(item.protocol); setResult(""); setTestedOn(today); setRetestDays(item.retestDays === null ? "" : String(item.retestDays));
    setEditing(true);
  };
  return <TestCard item={item} note={note} action={(attempt) => <Button type="button" size="icon" variant="ghost" aria-label={`Remove ${item.name} attempt ${attempt.date}`} onClick={() => removeAttempt(attempt.id)} className="min-h-11 min-w-11 text-white/55 hover:text-red-300"><X className="size-4" /></Button>}>
    {!editing && <button type="button" className="start-second" onClick={openEditor}><Plus aria-hidden="true" /> Add a result</button>}
    {editing && <div className="benchmark-edit">
      <label className="field-label">New result<Input value={result} onChange={(event) => setResult(event.target.value)} placeholder="24:30 or 10 strict reps" /></label>
      <label className="field-label">Tested on<Input type="date" max={today} value={testedOn} onChange={(event) => setTestedOn(event.target.value)} /></label>
      <label className="field-label">Test name<Input value={name} onChange={(event) => setName(event.target.value)} /></label>
      <label className="field-label">How you test it<Input value={protocol} onChange={(event) => setProtocol(event.target.value)} /></label>
      <label className="field-label">Test again after (days)<Input inputMode="numeric" value={retestDays} onChange={(event) => setRetestDays(event.target.value)} placeholder="Optional" /></label>
      <div className="flex flex-wrap gap-2"><Button onClick={save}>Save test</Button><Button variant="outline" onClick={() => setEditing(false)}>Cancel</Button><Button variant="ghost" className="ml-auto text-red-300" onClick={removeTest}>Remove test</Button></div>
    </div>}
  </TestCard>;
}

export function BenchmarkSettings({ state, setState, demoActive = false }: { state: TrainingState; setState: React.Dispatch<React.SetStateAction<TrainingState>>; demoActive?: boolean }) {
  const demoActiveRef = useRef(demoActive);
  useEffect(() => { demoActiveRef.current = demoActive; }, [demoActive]);
  const [name, setName] = useState("");
  const [protocol, setProtocol] = useState("");
  const [interval, setInterval] = useState("");
  const [adding, setAdding] = useState(false);
  const today = useLocalDay();
  const items = (state.benchmarks ?? []).filter((item) => !item.deletedAt);
  const add = () => {
    const days = interval.trim() ? Number(interval) : null;
    if (!name.trim()) return toast.error("Name the test");
    if (days !== null && (!Number.isInteger(days) || days < 7 || days > 365)) return toast.error("Use 7–365 days before testing again");
    const item: PinnedBenchmark = { id: uid("benchmark"), name: name.trim(), protocol: protocol.trim(), result: "", testedOn: null, retestDays: days, updatedAt: new Date().toISOString() };
    setState((current) => ({ ...current, benchmarks: [...(current.benchmarks ?? []), item] }));
    setName(""); setProtocol(""); setInterval("");
    setAdding(false);
  };
  return <section className="settings-panel">
    <h2 className="settings-page-title">Tests</h2>
    <p className="text-sm text-white/60">Something you repeat the same way, such as a 5 km run. Normal workouts don’t count as tests.</p>
    {items.length > 0 && <div className="test-list">{items.map((item) => <BenchmarkRow key={item.id} item={item} note={dueNote(item, today)} onSave={(updater) => setState((current) => ({ ...current, benchmarks: (current.benchmarks ?? []).map((entry) => entry.id === item.id ? updater(entry) : entry) }))} demoActiveRef={demoActiveRef} />)}</div>}
    <Button type="button" variant="outline" className="plain-add mt-3 w-full" onClick={() => setAdding(true)}><Plus /> Add a test</Button>
    <Dialog open={adding} onOpenChange={setAdding}><DialogContent onOpenAutoFocus={(event) => event.preventDefault()} className="border-white/10 bg-[#151713] text-white sm:max-w-md">
      <DialogHeader className="text-left"><DialogTitle>Add a test</DialogTitle><DialogDescription className="text-white/65">Do it the same way each time, so you can compare.</DialogDescription></DialogHeader>
      <div className="benchmark-edit">
        <label className="field-label">Test name<Input value={name} onChange={(event) => setName(event.target.value)} placeholder="5 km run, strict pull-ups" /></label>
        <label className="field-label">How you test it<Input value={protocol} onChange={(event) => setProtocol(event.target.value)} placeholder="Same course, pack weight or rules" /></label>
        <label className="field-label">Test again after (days)<Input inputMode="numeric" value={interval} onChange={(event) => setInterval(event.target.value)} placeholder="Optional" /></label>
        <Button className="min-h-12 bg-[var(--lime)] font-bold text-[#11140d]" onClick={add}>Save test</Button>
      </div>
    </DialogContent></Dialog>
  </section>;
}
