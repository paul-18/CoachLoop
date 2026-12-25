"use client";

import { Check } from "lucide-react";
import { useState, type ReactNode } from "react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { EFFORT_SCALE, effortStep, effortStepForRir } from "../domain/effort-scale";
import type { TrainingSet } from "../domain/training-types";

type Effort = Pick<TrainingSet, "rpe" | "rir">;

/** One row per set. It opens the five words; an exact number can still be typed. */
export function SetEffort({ set, label, exact, onChange }: {
  set: TrainingSet; label: string;
  /** The box for an exact number, RPE or reps left. */
  exact: (rir: boolean) => ReactNode;
  onChange: (effort: Effort) => void;
}) {
  const [open, setOpen] = useState(false);
  const rir = Boolean(set.rir) || (!set.rpe && !set.plannedRpe && Boolean(set.plannedRir));
  const step = rir ? effortStepForRir(set.rir) : effortStep(set.rpe);
  const target = set.plannedRpe ? `Plan: RPE ${set.plannedRpe}. ` : set.plannedRir ? `Plan: RIR ${set.plannedRir}. ` : "";
  const shown = rir ? set.rir : set.rpe;
  return <>
    <button type="button" id={`effort-${set.id}`} className="set-effort-row" aria-label={`How hard was ${label}?${step ? ` ${step.word}` : ""}`} onClick={() => setOpen(true)}>
      <span>{label}</span><strong className={step ? "" : "is-empty"}>{step ? step.word : "Choose"}</strong>{shown && <small>{rir ? "RIR" : "RPE"} {shown}</small>}
    </button>
    <Dialog open={open} onOpenChange={setOpen}>
      {open && <DialogContent onOpenAutoFocus={(event) => event.preventDefault()} className="effort-sheet border-white/10 bg-[#171916] text-white sm:max-w-sm">
        <DialogHeader><DialogTitle>How hard was it?</DialogTitle><DialogDescription>{target}{label}</DialogDescription></DialogHeader>
        <div className="effort-list" role="group" aria-label="How hard was it?">{EFFORT_SCALE.map((choice) => <button key={choice.value} type="button" aria-pressed={step === choice} onClick={() => {
          const value = step === choice ? "" : rir ? choice.rir : choice.value;
          onChange(rir ? { rir: value, rpe: "" } : { rpe: value, rir: "" });
          setOpen(false);
        }}><b>{choice.value}</b><span><strong>{choice.word}</strong><small>{choice.left}</small></span>{step === choice && <Check aria-hidden="true" />}</button>)}</div>
        <label className="field-label effort-exact">Exact {rir ? "RIR" : "RPE"}, such as {rir ? "1.5" : "7.5"}{exact(rir)}</label>
        <p className="effort-note">The same five words for lifts, runs and CrossFit. Kept as {rir ? "RIR" : "RPE"} for your AI.</p>
      </DialogContent>}
    </Dialog>
  </>;
}
