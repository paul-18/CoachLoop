import { EFFORT_SCALE, effortStep } from "../domain/effort-scale";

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
