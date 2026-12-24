"use client";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { ladderReps, MAX_LADDER_SETS } from "../domain/rep-ladder";
import { DecimalInput } from "./shared";

/** Sets that climb or drop by the same number each time: 1, 2, 3 up to 10. */
export function LadderDialog({ exerciseName, onAdd, onOpenChange }: { exerciseName: string; onAdd: (reps: number[]) => void; onOpenChange: (open: boolean) => void }) {
  const [start, setStart] = useState<number | null>(1);
  const [step, setStep] = useState<number | null>(1);
  const [stop, setStop] = useState<number | null>(10);
  const reps = ladderReps(start, step, stop);
  const total = reps.reduce((sum, value) => sum + value, 0);
  const down = start !== null && stop !== null && stop < start;
  const field = (label: string, value: number | null, onChange: (value: number | null) => void) => <label className="field-label">{label}<DecimalInput min={1} max={500} value={value} onValueChange={onChange} className="mt-1.5 text-center" /></label>;
  return <Dialog open onOpenChange={onOpenChange}>
    <DialogContent onOpenAutoFocus={(event) => event.preventDefault()} className="coach-sheet border-white/10 bg-[#171916] text-white sm:max-w-sm">
      <DialogHeader><DialogTitle>Rep ladder</DialogTitle><DialogDescription className="text-white/65">{exerciseName}. Each set {down ? "drops" : "goes up"} by the same number.</DialogDescription></DialogHeader>
      <div className="grid grid-cols-3 gap-2">{field("Start at", start, setStart)}{field(down ? "Go down by" : "Go up by", step, setStep)}{field("Stop at", stop, setStop)}</div>
      <p className="ladder-preview" role="status">{reps.length ? <><b>{reps.join(", ")}</b><span>{reps.length} sets, {total} reps in all</span></> : <span>Use whole numbers that make 2 to {MAX_LADDER_SETS} sets.</span>}</p>
      <Button type="button" disabled={!reps.length} onClick={() => { onAdd(reps); onOpenChange(false); }} className="min-h-12 w-full bg-[var(--lime)] font-bold text-[#11140d]">Add ladder</Button>
    </DialogContent>
  </Dialog>;
}
