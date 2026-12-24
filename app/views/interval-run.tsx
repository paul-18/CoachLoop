"use client";

import { ChevronDown, Minus, MoreHorizontal, Pause, Play, Plus, Undo2 } from "lucide-react";
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";

import { formatMmSs } from "../domain/activity-segments";
import { DEFAULT_RECIPE, RUN_CLOCK_PREFIX, advanceRun, barWeight, buildRecipe, clockElapsed, clockTotal, comparableLaps, currentInterval, intervalName, isTimedOnly, lapHeadline, parseClock, pauseClock, resumeClock, roundOf, runPhase, secondsLeft, startClock, stepBack, tapDone, type RunClock, type RunRecipe } from "../domain/interval-run";
import { formatMeasure } from "../domain/training-metrics";
import type { ActivitySegment, CardioEntry } from "../domain/training-types";
import { useWakeLock } from "../pwa/use-wake-lock";
import { playRestChime, unlockRestAudio } from "../pwa/rest-chime";

export const clockText = (seconds: number) => {
  const whole = Math.max(0, Math.floor(seconds));
  const hours = Math.floor(whole / 3600);
  const rest = `${Math.floor((whole % 3600) / 60)}:${String(whole % 60).padStart(2, "0")}`;
  return hours ? `${hours}:${rest.padStart(5, "0")}` : rest;
};
const aboutMinutes = (seconds: number) => `${Math.max(1, Math.round(seconds / 60))} min`;
const distanceText = (metres: number) => metres >= 1000 ? `${formatMeasure(metres / 1000)} km` : `${formatMeasure(metres)} m`;
const planText = (segment: ActivitySegment) => segment.kind !== "rest" && segment.plannedDistanceM ? distanceText(segment.plannedDistanceM) : segment.plannedDurationSec ? formatMmSs(segment.plannedDurationSec) : "";

export const readClock = (activityId: string) => { try { return parseClock(localStorage.getItem(RUN_CLOCK_PREFIX + activityId)); } catch { return null; } };
export const writeClock = (activityId: string, clock: RunClock | null) => {
  try {
    if (clock) localStorage.setItem(RUN_CLOCK_PREFIX + activityId, JSON.stringify(clock));
    else localStorage.removeItem(RUN_CLOCK_PREFIX + activityId);
  } catch { /* The run still works; only a restart of the app would lose its clock. */ }
};
export const forgetRunClock = (activityId: string) => writeClock(activityId, null);
export const runWasStarted = (activityId: string) => readClock(activityId) !== null;

/** The whole run as one row of bars: tall is hard, short is easy, and the current one is outlined. */
export function PlanBar({ segments, captions = false }: { segments: readonly ActivitySegment[]; captions?: boolean }) {
  const current = currentInterval(segments);
  const done = segments.filter((segment) => segment.status === "completed" || segment.status === "modified").length;
  const phases = segments.map((segment) => runPhase(segment, segments));
  const rounds = segments.map((segment) => roundOf(segment, segments)).find(Boolean);
  return (
    <div>
      <div className={`plan-bar ${segments.length > 40 ? "is-dense" : ""}`} role="img" aria-label={`${done} of ${segments.length} intervals done`}>
        {segments.map((segment, index) => (
          <span key={segment.id} style={{ flexGrow: barWeight(segment) }} className={`stepper-dot is-${phases[index]} ${segment.status === "completed" ? "is-done" : segment.status === "modified" ? "is-measured" : segment.status === "skipped" ? "is-skipped" : "is-ahead"} ${segment.id === current?.id ? "is-current" : ""}`} />
        ))}
      </div>
      {captions && (
        <div className="plan-bar-captions" aria-hidden="true">
          <span>{phases[0] === "warmup" ? "Warm-up" : ""}</span>
          <span>{rounds ? `${rounds.of} rounds` : ""}</span>
          <span>{phases.at(-1) === "cooldown" ? "Cool-down" : ""}</span>
        </div>
      )}
    </div>
  );
}

export function IntervalRun({ activity, soundEnabled = true, onProgress, onFinish, onEdit, onClose }: {
  activity: CardioEntry;
  soundEnabled?: boolean;
  /** Intervals changed while the run goes on. */
  onProgress: (segments: ActivitySegment[]) => void;
  /** Save run was tapped. */
  onFinish: (segments: ActivitySegment[]) => void;
  onEdit: () => void;
  onClose: () => void;
}) {
  const segments = activity.segments ?? [];
  const [now, setNow] = useState(() => Date.now());
  const [clock, setClock] = useState<RunClock>(() => {
    const at = Date.now();
    const current = currentInterval(segments);
    return readClock(activity.id) ?? startClock(current?.id ?? "", at);
  });
  const [away, setAway] = useState(false);
  const [result, setResult] = useState<{ segments: ActivitySegment[]; totalMs: number } | null>(null);
  useWakeLock(true);

  // Taps and ticks can come before the saved change is back, so both work from the newest list.
  const latest = useRef(segments);
  const clockRef = useRef(clock);
  const savedAt = useRef(0);
  const finished = useRef(false);
  const soundRef = useRef(soundEnabled);
  const progressRef = useRef(onProgress);
  useLayoutEffect(() => {
    latest.current = activity.segments ?? [];
    soundRef.current = soundEnabled;
    progressRef.current = onProgress;
  });

  const put = useCallback((next: RunClock) => {
    clockRef.current = next;
    setClock(next);
    writeClock(activity.id, next);
    savedAt.current = Date.now();
  }, [activity.id]);

  const tick = useCallback(() => {
    if (finished.current || document.visibilityState !== "visible") return;
    const at = Date.now();
    setNow(at);
    const step = advanceRun(latest.current, clockRef.current, at);
    if (step.wentAway) setAway(true);
    if (step.advanced > 0) {
      latest.current = step.segments;
      progressRef.current(step.segments);
      if (soundRef.current) playRestChime();
    }
    const seen = { ...step.clock, seenAt: at };
    if (step.advanced > 0 || step.wentAway || seen.segmentId !== clockRef.current.segmentId || at - savedAt.current > 4000) put(seen);
    else clockRef.current = seen;
  }, [put]);

  useEffect(() => {
    const id = window.setInterval(tick, 200);
    document.addEventListener("visibilitychange", tick);
    return () => { window.clearInterval(id); document.removeEventListener("visibilitychange", tick); };
  }, [tick]);

  const current = currentInterval(segments);
  const ahead = segments.filter((segment) => segment.status === "unknown" && segment.id !== current?.id);
  const paused = clock.runningSince === null;
  const elapsed = clock.segmentId === current?.id ? clockElapsed(clock, now) : 0;
  const total = clockTotal(clock, now);
  const doneCount = segments.filter((segment) => segment.status === "completed" || segment.status === "modified").length;
  const left = secondsLeft(segments, elapsed);
  const round = current ? roundOf(current, segments) : null;
  const timed = current ? isTimedOnly(current) : false;
  const measured = (current?.kind !== "rest" && current?.plannedDistanceM) || null;
  const lastLap = measured ? segments.filter((segment) => segment.status === "modified" && segment.kind === current?.kind && segment.plannedDistanceM === measured && segment.actualDistanceM === measured && segment.actualDurationSec).at(-1) : undefined;
  const verb = current?.kind === "run" && activity.activityType === "run" ? "Running" : current?.kind === "walk" ? "Walking" : "Going";
  const workout = activity.activityType === "run" ? "run" : "session";

  const done = () => {
    if (finished.current) return;
    if (soundEnabled) unlockRestAudio();
    const at = Date.now();
    const next = tapDone(latest.current, clockRef.current, at);
    setAway(false);
    setNow(at);
    if (next.clock) {
      latest.current = next.segments;
      put(next.clock);
      onProgress(next.segments);
      return;
    }
    // Nothing is marked finished until Save run, so a stray tap or a closed app loses nothing.
    finished.current = true;
    const totalMs = clockTotal(clockRef.current, at);
    put(pauseClock(clockRef.current, at));
    setResult({ segments: next.segments, totalMs });
  };
  const back = () => {
    const at = Date.now();
    setNow(at);
    if (result) {
      finished.current = false;
      setResult(null);
      put(resumeClock(clockRef.current, at));
      return;
    }
    const step = stepBack(latest.current, clockRef.current, at);
    if (!step) return;
    latest.current = step.segments;
    put(step.clock);
    onProgress(step.segments);
  };
  const togglePause = () => {
    const at = Date.now();
    if (soundEnabled) unlockRestAudio();
    setAway(false);
    setNow(at);
    put(paused ? resumeClock(clockRef.current, at) : pauseClock(clockRef.current, at));
  };
  const leave = (then: () => void) => { writeClock(activity.id, { ...clockRef.current, seenAt: Date.now() }); then(); };

  const laps = result ? comparableLaps(result.segments) : [];
  const resultDone = result?.segments.filter((segment) => segment.status === "completed" || segment.status === "modified").length ?? 0;
  const slowest = Math.max(1, ...laps.map((lap) => lap.seconds));
  const fastest = Math.min(...laps.map((lap) => lap.seconds));
  const lapSeconds = laps.reduce((sum, lap) => sum + lap.seconds, 0);
  const lapMetres = laps.reduce((sum, lap) => sum + (lap.metres ?? 0), 0);

  return (
    <Dialog open onOpenChange={(open) => { if (!open) leave(onClose); }}>
      <DialogContent showCloseButton={false} className="interval-run" onOpenAutoFocus={(event) => event.preventDefault()}>
        <header className="interval-run-head">
          <Button type="button" variant="ghost" size="icon" aria-label={`Close ${workout} screen`} onClick={() => leave(onClose)}><ChevronDown /></Button>
          <DialogTitle className="interval-run-title">{activity.name}</DialogTitle>
          <DropdownMenu>
            <DropdownMenuTrigger asChild><Button type="button" variant="ghost" size="icon" aria-label={`${workout === "run" ? "Run" : "Session"} options`}><MoreHorizontal /></Button></DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="border-white/10 bg-[#20231e] text-white">
              <DropdownMenuItem className="min-h-11" onSelect={() => leave(onEdit)}>Edit intervals</DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </header>
        <DialogDescription className="sr-only">Follow each interval, then save the {workout}.</DialogDescription>

        {result ? (
          <div className="interval-run-body is-result">
            <h2>{lapHeadline(laps, resultDone, result.segments.length)}</h2>
            {laps.length >= 2 ? (
              <div className="interval-run-card">
                <p className="interval-run-note">Time for each {distanceText(laps[0]!.metres ?? 0)}</p>
                <ol className="lap-list">
                  {laps.map((lap, index) => (
                    <li key={lap.id} className={lap.seconds === fastest ? "is-best" : ""}>
                      <b>{index + 1}</b>
                      <span className="lap-track"><span style={{ width: `${Math.max(8, lap.seconds / slowest * 100)}%` }} /></span>
                      <strong>{clockText(lap.seconds)}</strong>
                    </li>
                  ))}
                </ol>
              </div>
            ) : <PlanBar segments={result.segments} captions />}
            <dl className="interval-run-stats">
              {laps.length >= 2 && <div><dt>Average</dt><dd>{clockText(lapSeconds / laps.length)}</dd></div>}
              {laps.length >= 2 && laps[0]!.metres && ["run", "walk"].includes(activity.activityType) ? <div><dt>Pace</dt><dd>{clockText(lapSeconds / lapMetres * 1000)} /km</dd></div> : null}
              <div><dt>Total</dt><dd>{clockText(result.totalMs / 1000)}</dd></div>
            </dl>
            <p className="interval-run-note">You can fix any time after saving.</p>
          </div>
        ) : current ? (
          <div className="interval-run-body">
            <PlanBar segments={segments} captions />
            <div className="interval-run-now">
              <p className={`interval-run-name is-${runPhase(current, segments)}`}>{intervalName(current)}{round ? `, round ${round.round} of ${round.of}` : ""}</p>
              <p className="interval-run-number">{timed ? clockText(Math.ceil(Math.max(0, (current.plannedDurationSec ?? 0) - elapsed / 1000))) : measured ? distanceText(measured) : clockText(elapsed / 1000)}</p>
              <p className="interval-run-sub" role="status">
                {away ? "Paused, because you were away for a while" : paused ? `Paused at ${clockText(elapsed / 1000)}`
                  : timed ? (ahead.length ? "left, then it moves on by itself" : elapsed >= (current.plannedDurationSec ?? 0) * 1000 ? `Time is up. Tap Finish ${workout}` : "left")
                    : measured ? `${verb} for ${clockText(elapsed / 1000)}${current.plannedDurationSec ? ` · aim for ${formatMmSs(current.plannedDurationSec)}` : lastLap?.actualDurationSec ? ` · last one ${clockText(lastLap.actualDurationSec)}` : ""}` : "Tap when you are done"}
              </p>
              {activity.intensity && <p className="interval-run-note">{activity.intensity}</p>}
            </div>
            <ul className="interval-run-next">
              {ahead.slice(0, 2).map((segment, index) => (
                <li key={segment.id}><i className={`is-${runPhase(segment, segments)}`} /><span>{index ? "Then" : "Next"}: {intervalName(segment)}</span><b>{planText(segment)}</b></li>
              ))}
              {!ahead.length && <li><span>This is the last one</span></li>}
            </ul>
            <dl className="interval-run-stats">
              <div><dt>So far</dt><dd>{clockText(total / 1000)}</dd></div>
              <div><dt>Done</dt><dd>{doneCount} of {segments.length}</dd></div>
              {left !== null && <div><dt>Left, about</dt><dd>{aboutMinutes(left)}</dd></div>}
            </dl>
          </div>
        ) : <div className="interval-run-body"><p className="interval-run-note">Every interval already has a result.</p></div>}

        <footer className="interval-run-controls">
          {result ? (
            <>
              <Button type="button" variant="ghost" aria-label="Back to the last interval" onClick={back}><Undo2 /></Button>
              <Button type="button" className="interval-run-main" onClick={() => { writeClock(activity.id, null); onFinish(result.segments); }}>Save {workout}</Button>
            </>
          ) : current ? (
            <>
              <Button type="button" variant="ghost" aria-label="Back one interval" disabled={segments[0]?.id === current.id} onClick={back}><Undo2 /></Button>
              <Button type="button" className="interval-run-main" onClick={done}>{!ahead.length ? `Finish ${workout}` : timed ? "Skip ahead" : "Done"}</Button>
              <Button type="button" variant="ghost" aria-label={paused ? `Resume ${workout}` : `Pause ${workout}`} onClick={togglePause}>{paused ? <Play /> : <Pause />}</Button>
            </>
          ) : <Button type="button" className="interval-run-main" onClick={() => leave(onClose)}>Close</Button>}
        </footer>
      </DialogContent>
    </Dialog>
  );
}

export function RecipeRow({ label, tone, value, onLess, onMore, lessOff, moreOff, children }: { label: string; tone: string; value: string; onLess: () => void; onMore: () => void; lessOff: boolean; moreOff: boolean; children?: React.ReactNode }) {
  return (
    <div className="recipe-row">
      <i className={`is-${tone}`} />
      <div className="recipe-label"><span>{label}</span>{children}</div>
      <Button type="button" variant="ghost" size="icon" aria-label={`Less ${label.toLowerCase()}`} disabled={lessOff} onClick={onLess}><Minus /></Button>
      <output aria-label={label}>{value}</output>
      <Button type="button" variant="ghost" size="icon" aria-label={`More ${label.toLowerCase()}`} disabled={moreOff} onClick={onMore}><Plus /></Button>
    </div>
  );
}

const minutesOrOff = (seconds: number) => seconds === 0 ? "Off" : `${seconds / 60} min`;
/** Four plain rows that make a whole interval session. */
export function IntervalSetup({ kind, recipe: given, onRecipe, buildLabel = "Use this plan", metreStep: shortStep = 100, doneLabel = "I already ran this", onBuild, onLogDone }: {
  kind: ActivitySegment["kind"];
  /** Give both to keep the chosen numbers when this closes. */
  recipe?: RunRecipe;
  onRecipe?: (recipe: RunRecipe) => void;
  buildLabel?: string;
  /** Smallest change of a distance: 25 m suits a pool, 100 m a road. */
  metreStep?: number;
  doneLabel?: string;
  onBuild: (segments: ActivitySegment[]) => void;
  /** The session already happened, so there is nothing to time. */
  onLogDone?: (segments: ActivitySegment[]) => void;
}) {
  const [own, setOwn] = useState<RunRecipe>(DEFAULT_RECIPE);
  const recipe = given ?? own;
  const set = (change: Partial<RunRecipe>) => (onRecipe ?? setOwn)({ ...recipe, ...change });
  const metreStep = recipe.hardMetres >= 1000 ? 200 : shortStep;
  const segments = buildRecipe(recipe, kind);
  return (
    <div className="recipe" role="group" aria-label="Set up intervals">
      <PlanBar segments={segments} />
      <RecipeRow label="Warm-up" tone="warmup" value={minutesOrOff(recipe.warmupSec)} lessOff={recipe.warmupSec <= 0} moreOff={recipe.warmupSec >= 3600} onLess={() => set({ warmupSec: recipe.warmupSec - 60 })} onMore={() => set({ warmupSec: recipe.warmupSec + 60 })} />
      <RecipeRow label="Hard" tone="hard" value={recipe.hardBy === "distance" ? distanceText(recipe.hardMetres) : formatMmSs(recipe.hardSec)}
        lessOff={recipe.hardBy === "distance" ? recipe.hardMetres <= shortStep : recipe.hardSec <= 15} moreOff={recipe.hardBy === "distance" ? recipe.hardMetres >= 10000 : recipe.hardSec >= 3600}
        onLess={() => set(recipe.hardBy === "distance" ? { hardMetres: recipe.hardMetres - (recipe.hardMetres > 1000 ? 200 : shortStep) } : { hardSec: recipe.hardSec - 15 })}
        onMore={() => set(recipe.hardBy === "distance" ? { hardMetres: recipe.hardMetres + metreStep } : { hardSec: recipe.hardSec + 15 })}>
        <button type="button" onClick={() => set({ hardBy: recipe.hardBy === "distance" ? "time" : "distance" })}>{recipe.hardBy === "distance" ? "Use time" : "Use distance"}</button>
      </RecipeRow>
      <RecipeRow label="Easy" tone="easy" value={recipe.easySec === 0 ? "Off" : formatMmSs(recipe.easySec)} lessOff={recipe.easySec <= 0} moreOff={recipe.easySec >= 1800} onLess={() => set({ easySec: recipe.easySec - 15 })} onMore={() => set({ easySec: recipe.easySec + 15 })} />
      <RecipeRow label="Rounds" tone="rounds" value={String(recipe.rounds)} lessOff={recipe.rounds <= 2} moreOff={recipe.rounds >= 40} onLess={() => set({ rounds: recipe.rounds - 1 })} onMore={() => set({ rounds: recipe.rounds + 1 })} />
      <RecipeRow label="Cool-down" tone="cooldown" value={minutesOrOff(recipe.cooldownSec)} lessOff={recipe.cooldownSec <= 0} moreOff={recipe.cooldownSec >= 3600} onLess={() => set({ cooldownSec: recipe.cooldownSec - 60 })} onMore={() => set({ cooldownSec: recipe.cooldownSec + 60 })} />
      <Button type="button" className="min-h-12 w-full bg-[var(--lime)] font-black text-[#11140d]" onClick={() => onBuild(segments)}>{buildLabel}</Button>
      {onLogDone && <Button type="button" variant="ghost" className="min-h-11 w-full text-sm font-bold text-white/75" onClick={() => onLogDone(segments)}>{doneLabel}</Button>}
    </div>
  );
}
