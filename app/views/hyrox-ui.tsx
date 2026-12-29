/* External persistence, timers, and controlled-dialog hydration intentionally update state in effects. */
/* eslint-disable react-hooks/set-state-in-effect */
"use client";
import { useEffect, useRef, useState } from "react";
import { ArrowLeft, Check, ChevronDown, MoreHorizontal, Timer, Undo2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { AlertDialog, AlertDialogTrigger, AlertDialogContent, AlertDialogHeader, AlertDialogTitle, AlertDialogDescription, AlertDialogFooter, AlertDialogCancel, AlertDialogAction } from "@/components/ui/alert-dialog";
import { type Unit, type WorkoutSession } from "../domain/training-types";
import { validMeasurementDate } from "../domain/training-workflow";
import { HYROX_DIVISIONS, HYROX_RULEBOOK, HYROX_SEASON, hyroxPreset, hyroxPrescription, makeHyroxWorkout, hyroxCurrentIndex, hyroxSegmentElapsed, hyroxTotal, hyroxTime, hyroxShownSplits, hyroxChanged, parseHyroxTime, updateHyrox, correctHyroxSplit, comparableHyrox, hyroxComparisonKey, type HyroxDivision, type HyroxSegment } from "../domain/hyrox";
import { readDecimalEntry } from "../domain/decimal-entry";
import { formatDate } from "./shared";
import { ChoiceChips } from "./choice-chips";
import { SwitchRow } from "./settings-parts";
import { useLocalDay } from "../pwa/use-local-day";
import { useWakeLock } from "../pwa/use-wake-lock";

function NumberField({ label, value, onChange, integer = false, max, ariaLabel }: { label: string; value: number; onChange: (value: number) => void; integer?: boolean; max?: number; ariaLabel?: string }) {
  const [draft, setDraft] = useState(String(value));
  useEffect(() => setDraft(String(value)), [value]);
  return <label className="field-label">{label}<Input aria-label={ariaLabel} inputMode={integer ? "numeric" : "decimal"} value={draft} onChange={(event) => setDraft(event.target.value)} onBlur={() => { const entry = readDecimalEntry(draft), n = entry.ok ? entry.value : null; if (n !== null && n > 0 && (max === undefined || n <= max) && (!integer || Number.isInteger(n))) { onChange(n); setDraft(String(n)); } else { setDraft(String(value)); toast.error(`Enter a positive ${integer ? "whole " : ""}number${max !== undefined ? ` up to ${max}` : ""} for ${label.toLowerCase()}`); } }} /></label>;
}

export function HyroxSetup({ open, onOpenChange, onSave, onStart, active, unit }: { open: boolean; onOpenChange: (open: boolean) => void; onSave: (workout: WorkoutSession) => Promise<void>; onStart: (workout: WorkoutSession) => Promise<void>; active: boolean; unit: Unit }) {
  const [mode, setMode] = useState<"full" | "focused">("full");
  const [selected, setSelected] = useState<string[]>(["run-1","station-1","run-2","station-2"]);
  const [setupLabel, setSetupLabel] = useState("");
  const [division, setDivision] = useState<HyroxDivision>("men_open");
  const [segments, setSegments] = useState(() => hyroxPreset("men_open"));
  const update = (id: string, changes: Partial<HyroxSegment>) => setSegments((items) => items.map((s) => s.id === id ? { ...s, ...changes } : s));
  const [saving, setSaving] = useState(false);
  useEffect(() => {
    setSaving(false);
    if (!open) {
      setMode("full");
      setSelected(["run-1", "station-1", "run-2", "station-2"]);
      setSetupLabel("");
      setDivision("men_open");
      setSegments(hyroxPreset("men_open"));
    }
  }, [open]);
  const create = async (start: boolean) => { if (saving) return; setSaving(true); try { const workout = makeHyroxWorkout(division, mode === "full" ? segments : segments.filter(s => selected.includes(s.id)), setupLabel); await (start ? onStart(workout) : onSave(workout)); onOpenChange(false); } catch { toast.error("Could not save HYROX setup. Retry when storage is available."); } finally { setSaving(false); } };
  return <Dialog open={open} onOpenChange={value => { if (!saving) onOpenChange(value); }}><DialogContent onOpenAutoFocus={(event) => event.preventDefault()} className="hyrox-setup border-white/10 bg-[#151713] text-white">
    <DialogHeader><DialogTitle>HYROX gym simulation</DialogTitle><DialogDescription>Singles · full simulation or focused practice.</DialogDescription></DialogHeader>
    <div className="hyrox-scroll">
      <ChoiceChips label="Session" value={mode} onChange={setMode} options={[["full", "Full simulation"], ["focused", "Choose parts"]]} />
      <label className="field-label">Gym / route label · optional<Input className="mt-1" placeholder="Base gym · treadmill / turf" value={setupLabel} onChange={e=>setSetupLabel(e.target.value)} /></label><p className="hyrox-muted">Use the same label for comparable equipment and routes.</p>
      <ChoiceChips label="Division" value={division} onChange={(next) => { setDivision(next); setSegments(hyroxPreset(next)); }} options={Object.entries(HYROX_DIVISIONS) as Array<[HyroxDivision, string]>} />
      <p className="hyrox-muted">Changing division resets setup edits. Presets use kg; {unit === "lb" ? "pound equivalents are approximate." : "edit loads below if your gym differs."}</p>
      <details className="hyrox-info"><summary>Equipment & timing <ChevronDown size={16} /></summary><p>Measured run route or treadmill, SkiErg, sled and rope, measured lanes, rower, two kettlebells, sandbag and a wall ball with a target.</p><p>Sled loads include the sled itself. Gym turf and equipment affect difficulty. Tap Complete segment at the end of each run or station; transitions count toward the next segment. Pause only for gym interruptions—paused time is excluded and flagged.</p><p>Self-timed training, not an official result. <a href={HYROX_RULEBOOK} target="_blank" rel="noopener noreferrer">{HYROX_SEASON} singles rulebook</a> · Independent tracker.</p></details>
      <ol className="hyrox-plan">{segments.map((s,index) => <li key={s.id}><div className="hyrox-plan-line"><span>{mode === "focused" ? <Checkbox className="hyrox-include" aria-label={`Include ${s.name}`} checked={selected.includes(s.id)} onCheckedChange={v=>setSelected(ids=>v?[...ids,s.id]:ids.filter(id=>id!==s.id))} /> : index+1}</span><div><strong>{s.name}</strong><small>{hyroxPrescription(s, unit)}</small></div></div><details className="hyrox-adjust"><summary>How to do it, or change it <ChevronDown size={16} /></summary><p>{s.cue}</p><label className="field-label">Exercise or substitution<Input value={s.name} onChange={(event) => update(s.id, { name: event.target.value })} /></label><div className="hyrox-fields">{s.distanceM !== null && <NumberField label="Distance (m)" ariaLabel={`${s.name} distance (m)`} max={100000} value={s.distanceM} onChange={(distanceM) => update(s.id, { distanceM })} />}{s.reps !== null && <NumberField label="Reps" ariaLabel={`${s.name} reps`} integer max={10000} value={s.reps} onChange={(reps) => update(s.id, { reps })} />}{s.loadKg !== null && <NumberField label={s.loadCount === 2 ? "Each weight (kg)" : "Load (kg)"} ariaLabel={`${s.name} ${s.loadCount === 2 ? "each weight (kg)" : "load (kg)"}`} max={1000} value={s.loadKg} onChange={(loadKg) => update(s.id, { loadKg })} />}{s.targetM !== null && <NumberField label="Target height (m)" ariaLabel={`${s.name} target height (m)`} max={10} value={s.targetM} onChange={(targetM) => update(s.id, { targetM })} />}</div></details></li>)}</ol>
    </div>
    <div className="hyrox-actions"><Button variant="outline" onClick={() => create(false)} disabled={saving || (mode === "focused" && !selected.length) || segments.some((s) => !s.name.trim())}>Save for later</Button><Button disabled={saving || active || (mode === "focused" && !selected.length) || segments.some((s) => !s.name.trim())} onClick={() => create(true)} className="bg-[var(--lime)] text-black">Open session</Button></div>{active && <p className="hyrox-muted">You can save this plan while another workout is active.</p>}
  </DialogContent></Dialog>;
}

function SplitEdit({ workout, segment, shownMs, onUpdate }: { workout: WorkoutSession; segment: HyroxSegment; shownMs: number; onUpdate: (workout: WorkoutSession) => void }) {
  const [value, setValue] = useState(hyroxTime(shownMs));
  useEffect(() => setValue(hyroxTime(shownMs)), [shownMs]);
  return <details className="hyrox-adjust"><summary>Correct split <ChevronDown size={16} /></summary><div className="hyrox-actions"><Input aria-label={`Time for ${segment.name} such as 4:35`} value={value} placeholder="4:35" onChange={(event) => setValue(event.target.value)} /><Button variant="outline" onClick={() => { const ms = parseHyroxTime(value); if (!ms || ms > 6 * 3_600_000) return toast.error("Enter a time such as 4:35 or 1:05:30"); onUpdate(correctHyroxSplit(workout, segment.id, ms)); toast.success("Split corrected; total updated"); }}>Save</Button></div></details>;
}

export function HyroxResults({ workout, onUpdate, unit = "kg", history = [] }: { workout: WorkoutSession; history?: WorkoutSession[]; onUpdate?: (workout: WorkoutSession) => void; unit?: Unit }) {
  const session = workout.hyrox;
  if (!session) return null;
  const done = session.segments.filter((s) => s.splitMs !== null);
  const shown = hyroxShownSplits(session), changed = hyroxChanged(session);
  return <div className="hyrox-results"><p className="hyrox-muted">{HYROX_DIVISIONS[session.division]} · {session.season}{session.focused ? " · Focused practice" : ""}{session.setupLabel ? ` · ${session.setupLabel}` : ""}{changed ? " · Modified setup" : session.focused ? "" : " · Division preset"}</p><div className="hyrox-result-total"><span>{session.endedEarly ? "Partial session" : done.length === session.segments.length ? "Total time" : "Recorded splits"}</span><strong>{hyroxTime(done.reduce((sum,s) => sum + s.splitMs!, 0))}</strong></div><p className="hyrox-muted">{done.length}/{session.segments.length} segments completed{session.paused ? " · Pauses excluded" : ""}{session.segments.some((s) => s.corrected) ? " · Times manually corrected" : ""}. Transitions included in the next split.</p>{session.endedEarly && session.segmentElapsedMs > 0 && <p className="hyrox-muted">You also spent {hyroxTime(session.segmentElapsedMs)} on the segment you didn’t finish. It isn’t counted.</p>}
    <HyroxComparison workout={workout} history={history} />
    <ol className="hyrox-plan">{session.segments.map((s,index) => <li key={s.id}><div className="hyrox-plan-line"><span>{index+1}</span><div><strong>{s.name}</strong><small>{hyroxPrescription(s, unit)}</small></div><b>{shown[index] === null ? "—" : hyroxTime(shown[index])}</b></div>{onUpdate && shown[index] !== null && <SplitEdit workout={workout} segment={s} shownMs={shown[index]} onUpdate={onUpdate} />}</li>)}</ol>
  </div>;
}

/** Ignores the second half of a double tap. */
const COOL_DOWN_MS = 800;

export function HyroxWorkout({ saveStatus, isOffline = false, workout, onUpdate, onFinish, onBack, onDiscard, unit, history, backLabel = "Back to today", demoMode = false }: { saveStatus?: "saving" | "saved" | "error"; isOffline?: boolean; history: WorkoutSession[]; workout: WorkoutSession; onUpdate: (workout: WorkoutSession) => void; onFinish: (workout: WorkoutSession) => Promise<boolean | void>; onBack: () => void; onDiscard?: () => void; unit: Unit; backLabel?: string; demoMode?: boolean }) {
  const session = workout.hyrox!;
  const index = hyroxCurrentIndex(session);
  const current = session.segments[index];
  const editing = Boolean(workout.completedAt);
  const [saving, setSaving] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const finish = async (next: WorkoutSession, confirmed = false) => { if (saving) return;
    // The last Complete turns into Save in the same spot; a double tap must not save by accident.
    if (!confirmed && lastAction.current === "complete" && Date.now() - lastTap.current < COOL_DOWN_MS) return; setSaving(true); try { await onFinish(next); } catch { toast.error("Could not save; your session is retained. Retry when storage is available."); } finally { setSaving(false); } };
  const [now, setNow] = useState(() => Date.now());
  const { keepAwakeRequested: awake, setKeepAwakeRequested: setAwake } = useWakeLock();
  const lastTap = useRef(0);
  const lastAction = useRef<string | null>(null);
  const [cooling, setCooling] = useState(false);
  useEffect(() => {
    if (!cooling) return;
    const timer = window.setTimeout(() => setCooling(false), COOL_DOWN_MS);
    return () => clearTimeout(timer);
  }, [cooling]);
  useEffect(() => {
    if (editing || session.runningSince === null || !current) return;
    const handle = window.setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(handle);
  }, [editing, session.runningSince, current]);
  const today = useLocalDay();
  const act = (action: "start" | "pause" | "complete" | "undo") => { const time = Date.now(); if (action === lastAction.current && time-lastTap.current < COOL_DOWN_MS) return; lastTap.current = time; lastAction.current = action; if (action === "complete") setCooling(true); onUpdate(updateHyrox(workout, action, time)); setNow(time); };
  const handleDateChange = (date: string) => {
    if (validMeasurementDate(date) && date <= today) {
      onUpdate({ ...workout, date, updatedAt: new Date().toISOString() });
    } else {
      toast.error("Choose a valid workout date up to today");
    }
  };
  const priorMatch = (() => {
    if (!current || session.endedEarly) return undefined;
    return history
      .filter((w) =>
        w.id !== workout.id &&
        w.status === "completed" &&
        w.hyrox &&
        !w.hyrox.endedEarly &&
        w.hyrox.division === session.division &&
        hyroxComparisonKey(w.hyrox) === hyroxComparisonKey(session) &&
        w.hyrox.segments.every((s) => s.splitMs !== null)
      )
      .sort((a, b) => hyroxTotal(a.hyrox!) - hyroxTotal(b.hyrox!))[0];
  })();
  const priorSplitMs = current && priorMatch?.hyrox ? priorMatch.hyrox.segments[index]?.splitMs ?? null : null;
  const liveElapsedMs = current ? hyroxSegmentElapsed(session, now) : 0;
  const liveDeltaMs = priorSplitMs !== null && session.started ? liveElapsedMs - priorSplitMs : null;
  const status = demoMode ? "Demo, not saved" : saveStatus === "error" ? "Not saved, try again" : isOffline ? "Offline" : "";
  const next = session.segments[index + 1];
  const splits = session.segments.slice(0, Math.max(0, index)).slice(-2);
  const dateBox = <label className="field-label block">Workout date<Input type="date" max={today} value={workout.date} onChange={(event) => handleDateChange(event.target.value)} className="mt-1.5" /></label>;
  const notesBox = <label className="field-label block">Your notes<Textarea aria-label="HYROX session notes" value={workout.notes} onChange={(event) => onUpdate({ ...workout, notes: event.target.value })} placeholder="Turf, substitutions, interruptions…" className="mt-1.5" /></label>;
  const results = <HyroxResults workout={workout} onUpdate={onUpdate} unit={unit} history={history} />;
  return <div className={`hyrox-workout${demoMode ? " in-demo" : ""}`}><header className="hyrox-header"><Button variant="ghost" size="icon" aria-label={backLabel} title={backLabel} onClick={onBack} className="min-h-11 min-w-11 shrink-0 text-white/85"><ArrowLeft className="size-5" /></Button><div><strong>{editing ? "Edit HYROX session" : "HYROX"}</strong>{status && <small role="status">{status}</small>}</div>{!editing && <>{current && <span className="hyrox-count">{index + 1} of {session.segments.length}</span>}<Button variant="ghost" size="icon" aria-label="Session options" className="min-h-11 min-w-11 shrink-0" onClick={() => setMenuOpen(true)}><MoreHorizontal className="size-5" /></Button></>}</header>
    <div className={`hyrox-main${current && !editing ? " is-race" : ""}`}>{!editing && current ? <>
      <div className="hyrox-bars" aria-hidden="true">{session.segments.map((segment, at) => <i key={segment.id} className={at < index ? "is-done" : at === index ? "is-now" : ""} />)}</div>
      <section className="hyrox-now" aria-label={`Part ${index + 1} of ${session.segments.length}`}>
        <p className="hyrox-label">{!session.started ? "First" : session.runningSince === null ? "Paused" : "Now"}</p>
        <h1>{current.name}</h1><p className="hyrox-requirement">{hyroxPrescription(current, unit)}</p>
        <p className="hyrox-clock" role="timer" aria-label="This part">{hyroxTime(liveElapsedMs)}</p>
        <p className="hyrox-total"><strong>{hyroxTime(hyroxTotal(session, now))}</strong> in total</p>
        {liveDeltaMs !== null && <p className={`hyrox-delta${liveDeltaMs <= 0 ? " is-ahead" : ""}`}>{hyroxTime(Math.abs(liveDeltaMs))} {liveDeltaMs <= 0 ? "ahead of" : "behind"} your best</p>}
        {session.runningSince === null && <p className="hyrox-muted">{session.started ? "Breaks are not counted." : current.cue}</p>}
      </section>
      {(splits.length > 0 || next) && <div className="hyrox-splits">{splits.map((segment) => <p key={segment.id}><span>{segment.name}</span><b>{hyroxTime(segment.splitMs!)}</b></p>)}{next && <p className="is-next"><span>Next: <strong>{next.name}</strong> · {hyroxPrescription(next, unit)}</span></p>}</div>}
    </> : <div className="grid gap-4">{editing && dateBox}{results}{notesBox}</div>}
    </div>
    <Dialog open={menuOpen} onOpenChange={setMenuOpen}><DialogContent onOpenAutoFocus={(event) => event.preventDefault()} className="hyrox-menu border-white/10 bg-[#151713] text-white">
      <DialogHeader><DialogTitle>This session</DialogTitle><DialogDescription>{HYROX_DIVISIONS[session.division]}{hyroxChanged(session) ? ", your own setup" : ""}.{session.runningSince !== null ? " The clock keeps going." : ""}</DialogDescription></DialogHeader>
      <div className="hyrox-menu-body">
        <SwitchRow label="Keep the screen on" checked={awake} onChange={setAwake} />
        {current && <details className="hyrox-info"><summary>All parts and times <ChevronDown size={16} /></summary>{results}</details>}
        {dateBox}{current && notesBox}
        {current && session.started && <AlertDialog><AlertDialogTrigger asChild><Button variant="outline" className="min-h-12">Stop here and save</Button></AlertDialogTrigger><AlertDialogContent className="bg-[#151713] text-white border-white/10"><AlertDialogHeader><AlertDialogTitle>Save what you finished?</AlertDialogTitle><AlertDialogDescription>Only finished parts count. The time on the part you are doing is kept, but not its distance.</AlertDialogDescription></AlertDialogHeader><AlertDialogFooter><AlertDialogCancel>Keep training</AlertDialogCancel><AlertDialogAction disabled={saving} onClick={() => void finish(updateHyrox(workout, "end"), true)}>Save partial session</AlertDialogAction></AlertDialogFooter></AlertDialogContent></AlertDialog>}
        <AlertDialog><AlertDialogTrigger asChild><Button variant="ghost" className="text-red-300 min-h-12">{workout.startedFromPlan ? "Return to planned" : "Discard session"}</Button></AlertDialogTrigger><AlertDialogContent className="bg-[#151713] text-white border-white/10"><AlertDialogHeader><AlertDialogTitle>{workout.startedFromPlan ? "Put this HYROX session back in your plan?" : "Discard this HYROX session?"}</AlertDialogTitle><AlertDialogDescription>{workout.startedFromPlan ? "The times you recorded are cleared, and the planned workout goes back to Today." : "This removes the session and its times. To keep the parts you finished, use Stop here and save."}</AlertDialogDescription></AlertDialogHeader><AlertDialogFooter><AlertDialogCancel>Keep session</AlertDialogCancel><AlertDialogAction variant="destructive" onClick={onDiscard}>{workout.startedFromPlan ? "Return to planned" : "Discard session"}</AlertDialogAction></AlertDialogFooter></AlertDialogContent></AlertDialog>
      </div>
    </DialogContent></Dialog>
    <footer className="hyrox-controls">{!editing && index !== 0 && <Button variant="outline" size="icon" className="hyrox-undo" aria-label="Undo last part" title="Undo last part" onClick={() => act("undo")}><Undo2 /></Button>}{editing || !current ? <Button className="hyrox-primary" disabled={saving || cooling} onClick={() => void finish(workout)}><Check />{editing ? "Finish editing" : cooling ? "Recorded…" : "Save to history"}</Button>
      : session.runningSince !== null ? <><Button variant="outline" onClick={() => act("pause")}>Pause</Button><Button className="hyrox-primary" disabled={cooling} onClick={() => act("complete")}><Check />{cooling ? "Recorded…" : next ? "Done, next" : "Done"}</Button></>
      : <Button className="hyrox-primary" onClick={() => act("start")}><Timer />{session.started ? "Resume timer" : "Start timer"}</Button>}</footer>
  </div>;
}

function HyroxComparison({workout,history}:{workout:WorkoutSession;history:WorkoutSession[]}) {
 const [selected,setSelected]=useState('');
 const matches=comparableHyrox(workout,history);
 const prior=matches.find(w=>w.id===selected)??matches[0];
 if (!workout.hyrox || workout.hyrox.segments.some(s=>s.splitMs===null) || workout.hyrox.endedEarly) return null;
 const delta=(ms:number)=>`${ms<0?'−':ms>0?'+':''}${hyroxTime(Math.abs(ms))}`;
 const mine=hyroxShownSplits(workout.hyrox),theirs=prior?hyroxShownSplits(prior.hyrox!):[],whole=(ms:number)=>Math.floor(ms/1000)*1000;
 return <details className="hyrox-info"><summary>Compare matching sessions <ChevronDown size={16}/></summary>{prior ? <><ChoiceChips label="Compare with" value={prior.id} options={matches.slice(0,6).map(w=>[w.id,`${formatDate(w.date)} · ${hyroxTime(hyroxTotal(w.hyrox!))}`] as const)} onChange={setSelected} /><p>Total difference: <strong>{delta(whole(hyroxTotal(workout.hyrox))-whole(hyroxTotal(prior.hyrox!)))}</strong> · minus means faster</p><p>Same recorded order, loads, distances, division and pause category. Gym conditions are not measured.{!workout.hyrox.setupLabel?' No gym / route label was recorded.':''}</p><div className="hyrox-compare">{workout.hyrox.segments.map((s,i)=><div key={s.id}><span>{s.name}</span><span>{hyroxTime(mine[i]!)} vs {hyroxTime(theirs[i]!)}</span><strong>{delta(mine[i]!-theirs[i]!)}</strong></div>)}</div></> : <p>No matching completed session yet. Repeat this setup to build a comparison. Partial sessions and different pause categories are kept separate.</p>}</details>;
}
