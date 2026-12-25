import { useState } from "react";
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
