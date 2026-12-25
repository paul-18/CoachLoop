/* External persistence, timers, and controlled-dialog hydration intentionally update state in effects. */
/* eslint-disable react-hooks/set-state-in-effect */
"use client";
/** Asks why a planned workout is skipped. */

import { Import, X } from "lucide-react";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { type WorkoutSession } from "../domain/training-types";
import { ChoiceChips } from "./choice-chips";

/** The first part is what is saved, so older logs and summaries keep matching. */
const REASONS = [
  ["Time / work / study", "No time"],
  ["Recovery / fatigue", "Tired"],
  ["Soreness / pain", "Sore or in pain"],
  ["Schedule changed", "Plans changed"],
  ["Weather / access", "Weather or gym closed"],
  ["Other", "Other"],
] as const;
type Reason = (typeof REASONS)[number][0];

export function SkipWorkoutDialog({
  workout,
  open,
  onOpenChange,
  onSkip,
}: {
  workout: WorkoutSession | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSkip: (id: string, reason: string, importReplacement: boolean) => Promise<boolean> | boolean | void;
}) {
  const [reason, setReason] = useState<Reason>("Time / work / study");
  const [details, setDetails] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setReason("Time / work / study");
    setDetails("");
    setSaving(false);
  }, [open]);

  if (!workout) return null;
  const completeReason = details.trim() ? `${reason}: ${details.trim()}` : reason;
  const finish = async (replacement: boolean) => {
    if (saving) return;
    setSaving(true);
    try {
      const ok = await onSkip(workout.id, completeReason, replacement);
      if (ok !== false) onOpenChange(false);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(nextOpen) => { if (!saving) onOpenChange(nextOpen); }}>
      <DialogContent onOpenAutoFocus={(event) => event.preventDefault()} onEscapeKeyDown={(event) => { if (saving) event.preventDefault(); }} className="border-white/10 bg-[#151713] text-white sm:max-w-lg">
        <DialogHeader className="text-left">
          <DialogTitle className="text-xl font-extrabold">Skip {workout.name}?</DialogTitle>
          <DialogDescription className="leading-6 text-white/65">
            It will stay in your timeline with the reason, but it will not count as completed training.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-4 py-2">
          <ChoiceChips label="Main reason" options={REASONS} value={reason} disabled={saving} onChange={setReason} />
          <label className="field-label">
            Anything to add?
            <Textarea value={details} onChange={(event) => setDetails(event.target.value)} placeholder="What changed?" className="mt-2 min-h-20" />
          </label>
        </div>
        <DialogFooter>
          <Button variant="outline" disabled={saving} onClick={() => void finish(false)} className="border-white/10 bg-white/[0.025] text-white hover:bg-white/8">
            <X /> Mark skipped
          </Button>
          <Button disabled={saving} onClick={() => void finish(true)} className="bg-[var(--lime)] font-black text-[#11140d] hover:bg-[var(--lime)]/90">
            <Import /> Skip & import replacement
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
