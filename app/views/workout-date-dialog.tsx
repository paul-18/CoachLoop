"use client";
import { useState, type RefObject } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { type WorkoutSession } from "../domain/training-types";
import { changeWorkoutDate } from "../domain/plan-review";
import { useLocalDay } from "../pwa/use-local-day";

function WorkoutDateForm({ workout, onCancel, onSave, returnFocus }: { workout: WorkoutSession; onCancel: () => void; onSave: (date: string) => void; returnFocus?: RefObject<HTMLButtonElement | null> }) {
  const [date, setDate] = useState(workout.date);
  const today = useLocalDay();
  return (
    <DialogContent onOpenAutoFocus={(event) => event.preventDefault()} onCloseAutoFocus={event => { if (returnFocus?.current) { event.preventDefault(); returnFocus.current.focus({ preventScroll: true }); } }} className="z-[60] border-white/10 bg-[#151713] text-white sm:max-w-sm">
      <DialogHeader>
        <DialogTitle>Change workout date</DialogTitle>
        <DialogDescription className="text-white/70">{workout.status === "skipped" ? "Choose the day this skipped workout belongs to. It stays marked as skipped." : "Choose the day you trained. History, the calendar and weekly totals use this date."}</DialogDescription>
      </DialogHeader>
      <label className="field-label block min-w-0">
        Workout date
        <Input
          type="date"
          max={workout.status === "planned" ? undefined : today}
          value={date}
          onChange={(event) => setDate(event.target.value)}
          onKeyDown={(event) => { if (event.key === "Escape") { event.stopPropagation(); onCancel(); } }}
          className="mt-2 block w-full min-w-0 max-w-full box-border border-white/10 bg-black/20"
        />
      </label>
      <DialogFooter>
        <Button variant="outline" onClick={onCancel}>Cancel</Button>
        <Button onClick={() => onSave(date)} className="bg-[var(--lime)] text-[#11140d]">Save date</Button>
      </DialogFooter>
    </DialogContent>
  );
}

export function WorkoutDateDialog({ workout, open, onOpenChange, onUpdate, returnFocus }: { workout: WorkoutSession; open: boolean; onOpenChange: (open: boolean) => void; onUpdate: (workout: WorkoutSession) => void; returnFocus?: RefObject<HTMLButtonElement | null> }) {
  const save = (date: string) => {
    try { onUpdate(changeWorkoutDate(workout, date)); }
    catch { toast.error("Choose a valid workout date up to today"); return; }
    onOpenChange(false);
    toast.success("Workout date updated");
  };
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      {open && (
        <WorkoutDateForm
          key={`${workout.id}:${workout.date}`}
          workout={workout}
          onCancel={() => onOpenChange(false)}
          onSave={save}
          returnFocus={returnFocus}
        />
      )}
    </Dialog>
  );
}
