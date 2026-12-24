"use client";

import { useEffect, useRef, useState } from "react";
import { ChevronDown, Plus, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { benchmarkAttempts, benchmarkDueDate } from "../domain/benchmarks";
import { validMeasurementDate } from "../domain/training-workflow";
import { uid, type PinnedBenchmark, type TrainingState } from "../domain/training-types";
import { useLocalDay } from "../pwa/use-local-day";

function BenchmarkRow({ item, onSave, demoActiveRef }: { item: PinnedBenchmark; onSave: (updater: (current: PinnedBenchmark) => PinnedBenchmark) => void; demoActiveRef: React.RefObject<boolean> }) {
  const today = useLocalDay();
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(item.name);
  const [protocol, setProtocol] = useState(item.protocol);
  const [result, setResult] = useState("");
  const [testedOn, setTestedOn] = useState(item.testedOn ?? today);
  const [retestDays, setRetestDays] = useState(item.retestDays === null ? "" : String(item.retestDays));
  const due = benchmarkDueDate(item);
  const attempts = benchmarkAttempts(item);
  const save = () => {
    const interval = retestDays.trim() ? Number(retestDays) : null;
    if (interval !== null && (!Number.isInteger(interval) || interval < 7 || interval > 365)) return toast.error("Use 7–365 days for a re-test interval");
    if (!name.trim()) return toast.error("Name the benchmark");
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
      action: {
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
  return <div className="benchmark-row"><div className="flex min-w-0 items-start justify-between gap-2"><div className="min-w-0"><strong>{item.name}</strong>{item.protocol && <p className="text-xs text-white/60">{item.protocol}</p>}<p className="text-xs text-white/55">{attempts[0] ? `${attempts[0].result} · ${attempts[0].date}` : "No result yet"}{due ? ` · re-test ${due}` : ""}</p>{attempts[1] && <p className="text-xs text-white/60">Previous: {attempts[1].result} · {attempts[1].date}{attempts[1].protocol !== attempts[0].protocol ? " · different protocol" : ""}</p>}</div><Button size="sm" variant="ghost" onClick={() => { if (!editing) { setName(item.name); setProtocol(item.protocol); setResult(""); setTestedOn(today); setRetestDays(item.retestDays === null ? "" : String(item.retestDays)); } setEditing((value) => !value); }}>{editing ? "Close" : "Update"}</Button></div>
    {editing && <div className="benchmark-edit"><label className="field-label">Test name<Input value={name} onChange={(event) => setName(event.target.value)} /></label><label className="field-label">Protocol<Input value={protocol} onChange={(event) => setProtocol(event.target.value)} /></label><label className="field-label">New result<Input value={result} onChange={(event) => setResult(event.target.value)} placeholder="24:30 or 10 strict reps" /></label><label className="field-label">Tested on<Input type="date" max={today} value={testedOn} onChange={(event) => setTestedOn(event.target.value)} /></label><label className="field-label">Re-test every (days)<Input inputMode="numeric" value={retestDays} onChange={(event) => setRetestDays(event.target.value)} placeholder="Optional" /></label><div className="flex gap-2"><Button onClick={save}>Save benchmark</Button><Button variant="ghost" className="text-red-300" onClick={() => { onSave((current) => ({ ...current, deletedAt: new Date().toISOString(), updatedAt: new Date().toISOString() })); setEditing(false); }}>Remove</Button></div></div>}
    {attempts.length > 0 && <details className="mt-2 text-xs text-white/55"><summary className="min-h-11 content-center">All {attempts.length} test{attempts.length === 1 ? "" : "s"}</summary><div className="mt-2 space-y-1">{attempts.map((attempt) => <div key={attempt.id} className="flex items-center justify-between gap-2"><span>{attempt.date} · {attempt.result}{attempt.protocol !== item.protocol ? ` · ${attempt.protocol}` : ""}</span><Button type="button" size="sm" variant="ghost" aria-label={`Remove ${item.name} attempt ${attempt.date}`} onClick={() => removeAttempt(attempt.id)} className="h-7 px-2 text-xs text-white/55 hover:text-red-300"><X className="size-3.5" /></Button></div>)}</div></details>}
  </div>;
}

export function BenchmarkSettings({ state, setState, demoActive = false }: { state: TrainingState; setState: React.Dispatch<React.SetStateAction<TrainingState>>; demoActive?: boolean }) {
  const demoActiveRef = useRef(demoActive);
  useEffect(() => { demoActiveRef.current = demoActive; }, [demoActive]);
  const [name, setName] = useState("");
  const [protocol, setProtocol] = useState("");
  const [interval, setInterval] = useState("");
  const items = (state.benchmarks ?? []).filter((item) => !item.deletedAt);
  const add = () => {
    const days = interval.trim() ? Number(interval) : null;
    if (!name.trim()) return toast.error("Name the benchmark");
    if (days !== null && (!Number.isInteger(days) || days < 7 || days > 365)) return toast.error("Use 7–365 days for a re-test interval");
    const item: PinnedBenchmark = { id: uid("benchmark"), name: name.trim(), protocol: protocol.trim(), result: "", testedOn: null, retestDays: days, updatedAt: new Date().toISOString() };
    setState((current) => ({ ...current, benchmarks: [...(current.benchmarks ?? []), item] }));
    setName(""); setProtocol(""); setInterval("");
  };
  return <details className="settings-panel profile-editor"><summary><span><strong>Pinned benchmarks</strong><small>Explicit tests and optional re-test intervals</small></span><ChevronDown /></summary><div className="mt-4 space-y-3"><p className="text-sm text-white/50">Pin a fixed protocol, then update its result here. Ordinary workouts are not treated as tests.</p>{items.map((item) => <BenchmarkRow key={item.id} item={item} onSave={(updater) => setState((current) => ({ ...current, benchmarks: (current.benchmarks ?? []).map((entry) => entry.id === item.id ? updater(entry) : entry) }))} demoActiveRef={demoActiveRef} />)}<div className="benchmark-edit"><label className="field-label">Test name<Input value={name} onChange={(event) => setName(event.target.value)} placeholder="5K, strict pull-ups, FORCE drag…" /></label><label className="field-label">Protocol<Input value={protocol} onChange={(event) => setProtocol(event.target.value)} placeholder="Same course, pack load, or test rules" /></label><label className="field-label">Re-test every (days)<Input inputMode="numeric" value={interval} onChange={(event) => setInterval(event.target.value)} placeholder="Optional" /></label><Button onClick={add}><Plus /> Pin benchmark</Button></div></div></details>;
}
