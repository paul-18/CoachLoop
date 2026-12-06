"use client";

import { useState } from "react";
import { RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import type { Unit } from "../domain/training-types";

/**
 * Optional Barbell Plate Keypad sheet (Wildcard 3).
 * Never replaces the standard numeric Weight input; opened via an explicit button.
 */
export function PlateKeypadSheet({
  open,
  onOpenChange,
  exerciseName,
  initialWeight,
  unit,
  barWeight,
  onApply,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  exerciseName: string;
  initialWeight: number | null;
  unit: Unit;
  barWeight: number;
  onApply: (weight: number) => void;
}) {
  const syncKey = `${open}:${initialWeight ?? ""}:${barWeight}`;
  const [prevSyncKey, setPrevSyncKey] = useState(syncKey);
  const [total, setTotal] = useState<number>(() => initialWeight ?? barWeight);
  if (syncKey !== prevSyncKey) {
    setPrevSyncKey(syncKey);
    if (open) setTotal(initialWeight ?? barWeight);
  }

  const pairSteps = unit === "lb" ? [5, 10, 25, 45] : [2.5, 5, 10, 20];
  const fineStep = unit === "lb" ? 5 : 2.5;
  const perSide = Math.max(0, Number(((total - barWeight) / 2).toFixed(2)));

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="border-white/10 bg-[#151713] text-white sm:max-w-sm">
        <DialogHeader>
          <DialogTitle>Plate keypad · {exerciseName}</DialogTitle>
          <DialogDescription className="text-white/60">
            Tap plate pairs (both sides) to add to {barWeight} {unit} bar.
          </DialogDescription>
        </DialogHeader>

        <div className="rounded-xl border border-white/10 bg-black/30 p-4 text-center">
          <div className="text-3xl font-black tabular-nums text-[var(--lime)]">
            {total} <span className="text-base font-bold text-white/70">{unit}</span>
          </div>
          <p className="mt-1 text-xs tabular-nums text-white/60">
            Bar {barWeight} {unit} · {perSide} {unit} per side
          </p>
        </div>

        <div className="grid grid-cols-4 gap-2">
          {pairSteps.map((plate) => (
            <Button
              key={plate}
              type="button"
              variant="outline"
              onClick={() => setTotal((prev) => Math.min(5000, Number((prev + plate * 2).toFixed(2))))}
              className="min-h-12 flex-col gap-0 border-white/15 bg-white/[0.04] text-white hover:bg-white/10"
            >
              <span className="text-sm font-black tabular-nums">+{plate * 2}</span>
              <span className="text-[10px] text-white/55">{plate}/side</span>
            </Button>
          ))}
        </div>

        <div className="grid grid-cols-3 gap-2">
          <Button
            type="button"
            variant="outline"
            onClick={() => setTotal((prev) => Math.max(0, Number((prev - fineStep).toFixed(2))))}
            className="min-h-11 border-white/10 bg-transparent text-white"
          >
            −{fineStep} {unit}
          </Button>
          <Button
            type="button"
            variant="outline"
            onClick={() => setTotal((prev) => Math.min(5000, Number((prev + fineStep).toFixed(2))))}
            className="min-h-11 border-white/10 bg-transparent text-white"
          >
            +{fineStep} {unit}
          </Button>
          <Button
            type="button"
            variant="ghost"
            onClick={() => setTotal(barWeight)}
            className="min-h-11 text-white/70"
          >
            <RotateCcw className="size-3.5" /> Bar
          </Button>
        </div>

        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
          <Button
            type="button"
            onClick={() => {
              onApply(total);
              onOpenChange(false);
            }}
            className="bg-[var(--lime)] font-black text-[#11140d]"
          >
            Apply {total} {unit}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
