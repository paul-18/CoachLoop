import { useEffect, useRef, useState } from "react";
import { X } from "lucide-react";
import { toast } from "sonner";
import { Input } from "@/components/ui/input";
import { EFFORT_SCALE, effortStep, exactEffort } from "../domain/effort-scale";

/** A box for a number such as 7.5. Anything that is not from 1 to 10 is never saved, and leaving the box puts the last good number back. */
export function ExactEffortInput({ effort, onEffort, label, placeholder, className }: { effort: string; onEffort: (effort: string) => void; label?: string; placeholder: string; className?: string }) {
  const [typed, setTyped] = useState<string | null>(null);
  return <Input inputMode="decimal" aria-label={label} aria-invalid={(typed !== null && exactEffort(typed) === null) || undefined} value={typed ?? effort} placeholder={placeholder} className={className}
    onChange={(event) => {
      setTyped(event.target.value);
      const next = exactEffort(event.target.value);
      if (next !== null && next !== effort) onEffort(next);
    }}
    onBlur={() => {
      if (typed !== null && exactEffort(typed) === null) toast.error("Effort must be a number from 1 to 10");
      setTyped(null);
    }} />;
}

/** The same five words after a set, a run and a CrossFit workout. */
export function EffortChips({ effort, onEffort, className = "mt-5" }: { effort: string; onEffort: (effort: string) => void; className?: string }) {
  const step = effortStep(effort);
  return <fieldset className={`effort-chips ${className}`}>
    <legend>How hard was it?</legend>
    <div className="choice-chips mt-2">
      {EFFORT_SCALE.map((choice) => <button key={choice.value} type="button" aria-pressed={step === choice} onClick={() => onEffort(step === choice ? "" : choice.value)}>{choice.word}</button>)}
    </div>
    {step && <p>{effort.trim()} out of 10</p>}
  </fieldset>;
}

const ASK_MS = 5000, ANSWERED_MS = 1500, FOLD_MS = 220, RING = 2 * Math.PI * 17;

/** Asks once, then leaves by itself while the wheel empties. Time only counts while the app is on screen and nothing in the question is held or reached by keyboard. */
export function PassingEffortQuestion({ effort, onEffort, onClose }: { effort: string; onEffort: (effort: string) => void; onClose: () => void }) {
  const [time, setTime] = useState({ left: ASK_MS, total: ASK_MS });
  const box = useRef<HTMLDivElement>(null);
  const held = useRef(false);
  const close = useRef(onClose);
  useEffect(() => { close.current = onClose; });
  const leaving = time.left <= 0;
  useEffect(() => {
    // Folding the sets makes the page shorter, which can leave the question off the screen.
    const frame = requestAnimationFrame(() => {
      const place = box.current?.getBoundingClientRect();
      if (place && (place.top < 90 || place.bottom > window.innerHeight)) box.current?.scrollIntoView({ block: "center", behavior: "instant" });
    });
    return () => cancelAnimationFrame(frame);
  }, []);
  useEffect(() => {
    if (leaving) {
      const timer = setTimeout(() => close.current(), FOLD_MS);
      return () => clearTimeout(timer);
    }
    const release = () => { held.current = false; };
    let last = performance.now();
    const timer = setInterval(() => {
      const now = performance.now(), passed = Math.min(now - last, 250);
      last = now;
      if (document.visibilityState !== "visible" || held.current || box.current?.querySelector(":focus-visible")) return;
      setTime((before) => ({ ...before, left: before.left - passed }));
    }, 50);
    window.addEventListener("pointerup", release);
    window.addEventListener("pointercancel", release);
    return () => { clearInterval(timer); window.removeEventListener("pointerup", release); window.removeEventListener("pointercancel", release); };
  }, [leaving]);
  return <div ref={box} className={`effort-passing${leaving ? " is-leaving" : ""}`} inert={leaving} onPointerDown={() => { held.current = true; }}>
    <div>
      <EffortChips className="effort-after-sets" effort={effort} onEffort={(next) => { onEffort(next); setTime(next ? { left: ANSWERED_MS, total: ANSWERED_MS } : { left: ASK_MS, total: ASK_MS }); }} />
      <button type="button" className="effort-passing-close" aria-label="Close this question" onClick={() => setTime((before) => ({ ...before, left: 0 }))}>
        <svg viewBox="0 0 40 40" aria-hidden="true"><circle cx="20" cy="20" r="17" /><circle cx="20" cy="20" r="17" strokeDasharray={RING} strokeDashoffset={RING * (1 - Math.max(0, time.left) / time.total)} /></svg>
        <X aria-hidden="true" />
      </button>
    </div>
  </div>;
}
