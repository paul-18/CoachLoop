"use client";
import { CalendarDays } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { STREAK_DAY_OPTIONS } from "../domain/training-streak";

export function StreakGoalDialog({ open, weeks, daysThisWeek, targetDays, onOpenChange, onChoose, onOpenCalendar }: {
  open: boolean;
  weeks: number;
  daysThisWeek: number;
  targetDays: number;
  onOpenChange: (open: boolean) => void;
  onChoose: (days: number) => void;
  onOpenCalendar: () => void;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent onOpenAutoFocus={(event) => event.preventDefault()} className="border-white/10 bg-[#151713] text-white sm:max-w-sm">
        <DialogHeader className="text-left">
          <DialogTitle>Weekly streak goal</DialogTitle>
          <DialogDescription className="text-white/65">Train this many days, Monday to Sunday, to keep your streak.</DialogDescription>
        </DialogHeader>
        <p className="text-sm font-semibold" aria-live="polite">{weeks > 0 ? `${weeks}-week streak · ` : ""}{daysThisWeek} of {targetDays} {targetDays === 1 ? "day" : "days"} this week</p>
        <div role="group" aria-label="Training days a week" className="grid grid-cols-7 gap-1">
          {STREAK_DAY_OPTIONS.map((days) => (
            <button key={days} type="button" aria-label={`${days} ${days === 1 ? "day" : "days"} a week`} aria-pressed={days === targetDays} onClick={() => onChoose(days)} className="context-chip justify-center !px-0">{days}</button>
          ))}
        </div>
        <p className="text-xs leading-5 text-white/65">{targetDays === 7 ? "Seven days leaves no rest day. An easy walk or mobility session counts. " : ""}A new goal starts this week. Earlier weeks keep the goal they had.</p>
        <Button type="button" variant="outline" onClick={onOpenCalendar} className="min-h-11 bg-white/[0.03] text-white"><CalendarDays /> Open training calendar</Button>
      </DialogContent>
    </Dialog>
  );
}
