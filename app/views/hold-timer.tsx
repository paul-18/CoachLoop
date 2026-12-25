import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Timer } from "lucide-react";
import { Button } from "@/components/ui/button";
import { holdClock, holdTarget, holdTargetText, holdView, startHold, stopHold, type HoldRun } from "../domain/hold-timer";
import { useWakeLock } from "../pwa/use-wake-lock";
import { playRestChime, unlockRestAudio } from "../pwa/rest-chime";

const TITLE = { ready: "Get ready", first: "First side", change: "Change sides", hold: "Hold" } as const;

/** The phone must not lock in the middle of a plank. */
function KeepAwake() {
  useWakeLock(true);
  return null;
}

/** Countdown for a plank, hang or wall sit. It saves the time that was really held. */
export function HoldTimer({ context, target, soundEnabled, onStart, onHeld }: {
  context: string;
  /** The time asked for, such as "45 sec" or "30 sec/side". Empty counts up until Stop. */
  target: string;
  soundEnabled: boolean;
  onStart: () => void;
  onHeld: (seconds: number, perSide: boolean) => void;
}) {
  const [run, setRun] = useState<HoldRun | null>(null);
  const [now, setNow] = useState(0);
  const panel = useRef<HTMLDivElement>(null);
  const running = run !== null;
  useEffect(() => {
    if (!running) return;
    const show = () => {
      // The keyboard opening for a note elsewhere must not pull the page back here.
      if (document.activeElement?.matches("input, textarea")) return;
      panel.current?.scrollIntoView({ block: "nearest" });
    };
    show();
    window.addEventListener("resize", show);
    return () => window.removeEventListener("resize", show);
  }, [running]);
  const latest = useRef({ soundEnabled, onHeld });
  useLayoutEffect(() => { latest.current = { soundEnabled, onHeld }; });
  useEffect(() => {
    if (!run) return;
    let phase: string = holdView(run, Date.now()).phase, passedLow = false;
    const look = () => {
      const time = Date.now(), view = holdView(run, time);
      const chime = () => { if (latest.current.soundEnabled) playRestChime(); };
      if (view.phase === "done") {
        window.clearInterval(id);
        setRun(null);
        // Back from a locked screen minutes later: the time is saved, but a late sound helps nobody.
        if (view.lateBy < 3) chime();
        latest.current.onHeld(view.seconds, run.perSide);
        return;
      }
      if (view.phase !== phase) { phase = view.phase; passedLow = false; chime(); }
      if (!passedLow && run.low !== null && run.low !== run.high && view.held >= run.low) { passedLow = true; chime(); }
      setNow(time);
    };
    const id = window.setInterval(look, 200);
    document.addEventListener("visibilitychange", look);
    return () => { window.clearInterval(id); document.removeEventListener("visibilitychange", look); };
  }, [run]);

  if (!run) {
    const wanted = holdTarget(target), text = holdTargetText(wanted);
    return <Button type="button" variant="outline" className="hold-start" aria-label={`Start the timer for ${context}${text ? `, ${text}` : ""}${wanted.perSide ? " each side" : ""}`} onClick={() => {
      if (soundEnabled) unlockRestAudio();
      onStart();
      const time = Date.now();
      setNow(time);
      setRun(startHold(wanted, time));
    }}><Timer aria-hidden="true" /> {text ? `Start ${text}${wanted.perSide ? " each side" : ""}` : "Start the timer"}</Button>;
  }
  const view = holdView(run, now);
  if (view.phase === "done") return null;
  const title = view.phase === "hold" && run.perSide ? "Second side" : TITLE[view.phase];
  const holding = view.phase === "hold" || view.phase === "first";
  const stop = () => {
    const time = Date.now(), result = stopHold(run, time);
    setNow(time);
    if ("run" in result) { setRun(result.run); return; }
    setRun(null);
    if (result.seconds !== null) onHeld(result.seconds, run.perSide);
  };
  return <div ref={panel} className={`hold-timer${holding ? " is-holding" : ""}`} role="group" aria-label={`Timer for ${context}`}>
    <KeepAwake />
    <strong role="status">{title}</strong>
    <span className="hold-clock" role="timer" aria-live="off">{holdClock(view.left === null ? Math.floor(view.held) : Math.ceil(view.left))}</span>
    <span className="hold-bar" aria-hidden="true"><i style={{ transform: `scaleX(${Math.min(1, view.share)})` }} /></span>
    <div>{holding && <Button type="button" onClick={stop}>{view.phase === "first" ? "Stop this side" : "Stop and save"}</Button>}<Button type="button" variant="outline" onClick={() => setRun(null)}>Cancel</Button></div>
  </div>;
}
