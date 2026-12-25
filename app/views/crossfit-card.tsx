"use client";

import { Camera, Check, ChevronDown, Copy, Minus, Pause, Play, Plus, Undo2 } from "lucide-react";
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { WOD_FORMATS, lastSameWod, parseWod, withFormat, wodClock, wodHeading, wodOf, wodText, type Wod } from "../domain/crossfit";
import { minutesText, roundsText } from "../domain/completion";
import { clockElapsed, pauseClock, resumeClock, startClock, type RunClock } from "../domain/interval-run";
import type { CardioEntry, WorkoutSession } from "../domain/training-types";
import { playRestChime, unlockRestAudio } from "../pwa/rest-chime";
import { useWakeLock } from "../pwa/use-wake-lock";
import { RecipeRow, clockText, readClock, writeClock } from "./interval-run";
import { toast } from "sonner";
import { fitlogRequest } from "../interchange/fitlog";
import { DecimalInput, copyText, formatDate } from "./shared";

const LEAD_MS = 10_000;
const DAY_MS = 86_400_000;
const toMinutes = (ms: number) => Number((Math.round(ms / 1000) / 60).toFixed(4));
export const MovesList = ({ wod }: { wod: Wod }) => <ol className="wod-moves">{wod.moves.map((move, index) => <li key={index}><span>{index + 1}</span>{move}</li>)}</ol>;

export function CrossfitCard({ activity, history, soundEnabled, showResult, onShowResult, onPatch }: {
  activity: CardioEntry; history: readonly WorkoutSession[]; soundEnabled: boolean; showResult: boolean;
  onShowResult: (show: boolean) => void; /** A name comes along when a pasted workout has one, like Cindy. */
  onPatch: (changes: Partial<CardioEntry>, workoutName?: string) => void;
}) {
  const [wod, setWod] = useState<Wod>(() => wodOf(activity));
  const [text, setText] = useState(() => wodOf(activity).moves.join("\n"));
  const [clockOpen, setClockOpen] = useState(false);
  const started = !showResult && readClock(activity.id) !== null;
  const last = lastSameWod(activity, history);

  const save = (next: Wod, name?: string) => {
    setWod(next);
    onPatch({ intervals: wodText(next), plannedDurationMin: next.format === "amrap" || next.format === "emom" ? next.minutes : null }, name);
  };
  const readPaste = (value: string) => {
    const read = parseWod(value);
    if (!read) return false;
    const { name, ...next } = read;
    save(next, name || undefined);
    setText(next.moves.join("\n"));
    return true;
  };
  const copyRequest = async () => { if (await copyText(fitlogRequest(""))) toast.success("Copied. Send it with your photo"); else toast.error("Copying is blocked on this device. Import workout has the same text to select."); };
  const typeMoves = (value: string) => { setText(value); save({ ...wod, moves: value.split("\n").map((line) => line.trim()).filter(Boolean).slice(0, 30) }); };
  const already = () => { if (activity.actualDurationMin === null && wod.minutes && wod.format !== "for_time") onPatch({ actualDurationMin: wod.minutes }); onShowResult(true); };
  const minutes = activity.actualDurationMin === null ? null : Math.floor(Math.round(activity.actualDurationMin * 60) / 60);
  const seconds = activity.actualDurationMin === null ? null : Math.round(activity.actualDurationMin * 60) % 60;
  const setTime = (m: number | null, s: number | null) => onPatch({ actualDurationMin: m === null && s === null ? null : toMinutes(((m ?? 0) * 60 + (s ?? 0)) * 1000) });
  const rounds = activity.roundsDone ?? 0;

  if (showResult) return <>
    <div className="wod-summary"><strong>{wodHeading(wod)}</strong>{wod.moves.length > 0 && <p>{wod.moves.join(", ")}</p>}</div>
    {(wod.format === "amrap" || wod.format === "rounds" || (wod.rounds ?? 0) > 1) && <div className="round-row" role="group" aria-label="Rounds">
      <span>Rounds</span>
      <Button type="button" variant="ghost" size="icon" aria-label="One round less" disabled={rounds === 0} onClick={() => onPatch({ roundsDone: rounds - 1 })}><Minus /></Button>
      <output aria-label="Rounds done">{rounds}</output>
      <Button type="button" variant="ghost" size="icon" aria-label="One round more" disabled={rounds >= 100} onClick={() => onPatch({ roundsDone: rounds + 1 })}><Plus /></Button>
    </div>}
    <div className="activity-numbers grid grid-cols-2 gap-3">
      {wod.format === "amrap" && <label className="field-label">Extra reps<DecimalInput min={0} max={2000} value={activity.extraReps ?? null} placeholder="0" onValueChange={(value) => onPatch({ extraReps: value === null ? undefined : Math.round(value) })} className="mt-1.5 min-h-11 border-white/10 bg-black/25" /></label>}
      {wod.format === "amrap" || wod.format === "emom"
        ? <label className="field-label">Time (min)<DecimalInput min={0} max={1440} entryUnit="min" value={activity.actualDurationMin} placeholder="0" onValueChange={(actualDurationMin) => onPatch({ actualDurationMin })} className="mt-1.5 min-h-11 border-white/10 bg-black/25" /></label>
        : <><label className="field-label">Minutes<DecimalInput min={0} max={1439} value={minutes} placeholder="0" onValueChange={(value) => setTime(value === null ? null : Math.floor(value), seconds)} className="mt-1.5 min-h-11 border-white/10 bg-black/25" /></label>
          <label className="field-label">Seconds<DecimalInput min={0} max={59} value={seconds} placeholder="0" onValueChange={(value) => setTime(minutes, value === null ? null : Math.floor(value))} className="mt-1.5 min-h-11 border-white/10 bg-black/25" /></label></>}
    </div>
    {last && <p className="mt-2 text-sm text-white/70">{lastLine(last)}</p>}
    <Button type="button" variant="ghost" className="mt-1 min-h-11 w-full text-sm font-bold text-white/75" onClick={() => onShowResult(false)}>Change the workout</Button>
  </>;

  return <div className="wod-setup">
    <div className="choice-chips" role="group" aria-label="Kind of CrossFit workout">{WOD_FORMATS.map((format) => <button key={format.id} type="button" aria-pressed={wod.format === format.id} onClick={() => save(withFormat(wod, format.id))}>{format.label}</button>)}</div>
    <p className="wod-note">{WOD_FORMATS.find((format) => format.id === wod.format)!.note}</p>
    <div className="recipe">
      {(wod.format === "amrap" || wod.format === "emom") && <RecipeRow label="Minutes" tone="rounds" value={`${wod.minutes ?? 10} min`} lessOff={(wod.minutes ?? 10) <= 1} moreOff={(wod.minutes ?? 10) >= 180} onLess={() => save({ ...wod, minutes: (wod.minutes ?? 10) - 1 })} onMore={() => save({ ...wod, minutes: (wod.minutes ?? 10) + 1 })} />}
      {wod.format === "for_time" && wod.scheme && <div className="recipe-row"><i className="is-hard" aria-hidden="true" /><div className="recipe-label"><span>Reps each round</span><button type="button" onClick={() => save({ ...wod, scheme: "" })}>Remove</button></div><output aria-label="Reps each round">{wod.scheme}</output></div>}
      {(wod.format === "rounds" || (wod.format === "for_time" && !wod.scheme)) && <RecipeRow label="Rounds" tone="rounds" value={String(wod.rounds ?? 1)} lessOff={(wod.rounds ?? 1) <= (wod.format === "rounds" ? 2 : 1)} moreOff={(wod.rounds ?? 1) >= 100} onLess={() => save({ ...wod, rounds: (wod.rounds ?? 1) - 1 })} onMore={() => save({ ...wod, rounds: (wod.rounds ?? 1) + 1 })} />}
      {wod.format === "for_time" && <RecipeRow label="Time cap" tone="warmup" value={wod.minutes ? `${wod.minutes} min` : "Off"} lessOff={!wod.minutes} moreOff={(wod.minutes ?? 0) >= 180} onLess={() => save({ ...wod, minutes: (wod.minutes ?? 0) > 1 ? wod.minutes! - 1 : null })} onMore={() => save({ ...wod, minutes: wod.minutes ? wod.minutes + 1 : 10 })} />}
    </div>
    <label className="field-label mt-3 block">Moves, one on each line
      <Textarea value={text} rows={4} placeholder={"5 pull-ups\n10 push-ups\n15 air squats"} className="mt-1.5 min-h-28 border-white/10 bg-black/25 text-base"
        onPaste={(event) => { if (readPaste(event.clipboardData.getData("text"))) event.preventDefault(); }}
        onChange={(event) => typeMoves(event.target.value)} onBlur={(event) => { readPaste(event.target.value); }} />
    </label>
    <p className="wod-note">Got one from your gym? Paste it here and it fills itself in.</p>
    {!wod.moves.length && <button type="button" className="photo-help" onClick={() => void copyRequest()}><Camera aria-hidden="true" /><span><strong>Got a photo of the board?</strong><small>Copy a request for your AI chat and send it with the photo. Then use Import workout.</small></span><Copy aria-hidden="true" /></button>}
    {last && <p className="wod-last">{lastLine(last)}</p>}
    <Button type="button" className="min-h-12 w-full bg-[var(--lime)] font-black text-[#11140d] hover:bg-[var(--lime)]/90" onClick={() => { if (soundEnabled) unlockRestAudio(); setClockOpen(true); }}><Play /> {started ? "Back to the clock" : "Start clock"}</Button>
    <Button type="button" variant="ghost" className="min-h-11 w-full text-sm font-bold text-white/75" onClick={already}>I already did this</Button>
    {clockOpen && <WodClock activity={activity} wod={wod} soundEnabled={soundEnabled} onRounds={(roundsDone) => onPatch({ roundsDone })} onClose={() => setClockOpen(false)}
      onFinish={(ms, done) => { setClockOpen(false); onPatch({ actualDurationMin: wod.format === "amrap" || wod.format === "emom" ? Number((Math.min(ms, DAY_MS) / 60_000).toFixed(1)) : toMinutes(Math.min(ms, DAY_MS)), ...(done ? { roundsDone: done } : {}) }); onShowResult(true); }} />}
  </div>;
}

const lastLine = ({ activity, date }: { activity: CardioEntry; date: string }) => `Last time, ${formatDate(date)}: ${[roundsText(activity), activity.actualDurationMin !== null ? minutesText(activity.actualDurationMin) : ""].filter(Boolean).join(", ") || "done"}`;

function WodClock({ activity, wod, soundEnabled, onRounds, onFinish, onClose }: {
  activity: CardioEntry; wod: Wod; soundEnabled: boolean; onRounds: (rounds: number) => void; onFinish: (ms: number, rounds: number) => void; onClose: () => void;
}) {
  const [now, setNow] = useState(() => Date.now());
  const [clock, setClock] = useState<RunClock>(() => readClock(activity.id) ?? startClock("wod", Date.now() + LEAD_MS));
  const clockRef = useRef(clock);
  const rounds = activity.roundsDone ?? 0;
  const roundsRef = useRef(rounds);
  const chimed = useRef<number | null>(null);
  const sound = useRef(soundEnabled);
  useWakeLock(true);
  useLayoutEffect(() => { sound.current = soundEnabled; roundsRef.current = rounds; });

  const put = useCallback((next: RunClock) => { clockRef.current = next; setClock(next); writeClock(activity.id, next); }, [activity.id]);
  useEffect(() => { writeClock(activity.id, clockRef.current); }, [activity.id]);
  useEffect(() => {
    const tick = () => {
      if (document.visibilityState !== "visible") return;
      const at = Date.now();
      setNow(at);
      const running = clockRef.current.runningSince;
      if (running === null) return;
      // One mark for the start, for every new minute of an EMOM and for the end.
      const state = wodClock(wod, clockElapsed(clockRef.current, at) / 1000);
      const mark = running > at ? -1 : state.over ? 1_000_000 : state.minute ?? 0;
      if (chimed.current !== null && mark !== chimed.current && sound.current) playRestChime();
      chimed.current = mark;
    };
    const id = window.setInterval(tick, 200);
    document.addEventListener("visibilitychange", tick);
    return () => { window.clearInterval(id); document.removeEventListener("visibilitychange", tick); };
  }, [wod]);

  const paused = clock.runningSince === null;
  const lead = clock.runningSince !== null && clock.runningSince > now ? Math.ceil((clock.runningSince - now) / 1000) : 0;
  const elapsed = clockElapsed(clock, now);
  const state = wodClock(wod, elapsed / 1000);
  const target = wod.format === "rounds" || wod.format === "for_time" ? wod.rounds ?? 1 : null;
  const counts = wod.format === "amrap" || (target ?? 0) > 1;
  const finish = (done = roundsRef.current) => {
    const at = Date.now(), limit = wod.format === "rounds" ? Infinity : (wod.minutes ?? Infinity) * 60_000;
    const ms = Math.min(clockElapsed(clockRef.current, at), limit);
    put(pauseClock(clockRef.current, at));
    onFinish(ms, done);
  };
  const addRound = () => {
    const next = roundsRef.current + 1;
    roundsRef.current = next;
    onRounds(next);
    if (target !== null && next >= target) finish(next);
  };
  const togglePause = () => {
    const at = Date.now();
    if (soundEnabled) unlockRestAudio();
    setNow(at);
    put(paused ? resumeClock(clockRef.current, at) : pauseClock(clockRef.current, at));
  };

  return <Dialog open onOpenChange={(open) => { if (!open) onClose(); }}>
    <DialogContent showCloseButton={false} className="interval-run" onOpenAutoFocus={(event) => event.preventDefault()}>
      <header className="interval-run-head">
        <Button type="button" variant="ghost" size="icon" aria-label="Close clock" onClick={onClose}><ChevronDown /></Button>
        <DialogTitle className="interval-run-title">{wodHeading(wod)}</DialogTitle>
        <span className="wod-head-space" aria-hidden="true" />
      </header>
      <DialogDescription className="sr-only">Follow the clock, count rounds, then finish.</DialogDescription>
      <div className="interval-run-body">
        <div className="interval-run-now">
          <p className="interval-run-number" role="timer">{lead ? lead : clockText(state.label.startsWith("left") ? Math.ceil(state.shown) : state.shown)}</p>
          <p className="interval-run-sub" role="status">{lead ? "Get ready" : state.over ? "Time is up" : paused ? "Paused" : state.label}</p>
        </div>
        {counts && <p className="wod-rounds"><strong>{rounds}</strong> {target ? `of ${target} rounds` : rounds === 1 ? "round" : "rounds"}</p>}
        {wod.moves.length > 0 && <MovesList wod={wod} />}
      </div>
      <footer className="wod-foot">
        {counts && !state.over && <Button type="button" variant="ghost" className="wod-finish" disabled={lead > 0} onClick={() => finish()}>Finish now</Button>}
        <div className="interval-run-controls">
          {counts && <Button type="button" variant="ghost" aria-label="Take one round off" disabled={rounds === 0} onClick={() => { roundsRef.current = Math.max(0, roundsRef.current - 1); onRounds(roundsRef.current); }}><Undo2 /></Button>}
          {counts && !state.over ? <Button type="button" className="interval-run-main" disabled={lead > 0} onClick={addRound}><Plus /> 1 round</Button>
            : <Button type="button" className="interval-run-main" disabled={lead > 0} onClick={() => finish()}><Check /> Finish</Button>}
          <Button type="button" variant="ghost" aria-label={paused ? "Resume" : "Pause"} disabled={lead > 0 || state.over} onClick={togglePause}>{paused ? <Play /> : <Pause />}</Button>
        </div>
      </footer>
    </DialogContent>
  </Dialog>;
}
