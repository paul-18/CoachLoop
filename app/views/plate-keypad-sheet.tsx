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
  const available = unit === "lb" ? [45, 35, 25, 10, 5, 2.5, 1.25] : [25, 20, 15, 10, 5, 2.5, 1.25];
  const plateColors: Record<string, string> = {
    "45": "#4f83ff",
    "35": "#ffcf4a",
    "25": "#5bd58b",
    "20": "#4f83ff",
    "15": "#ffcf4a",
    "10": "#5bd58b",
    "5": "#f3f3ef",
    "2.5": "#ef5d63",
    "1.25": "#a9b0a3",
  };
  let remaining = Math.max(0, (total - barWeight) / 2);
  const plates: number[] = [];
  for (const plate of available) {
    const count = Math.min(24 - plates.length, Math.floor((remaining + 0.001) / plate));
    for (let i = 0; i < count; i += 1) plates.push(plate);
    remaining -= count * plate;
  }
  const grouped = Array.from(
    plates.reduce((acc, p) => acc.set(p, (acc.get(p) ?? 0) + 1), new Map<number, number>()),
  )
    .map(([p, count]) => (count > 1 ? `${p}×${count}` : String(p)))
    .join(" + ");

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="min-w-0 overflow-x-hidden border-white/10 bg-[#151713] text-white sm:max-w-sm">
        <DialogHeader>
          <DialogTitle>Plate keypad · {exerciseName}</DialogTitle>
          <DialogDescription className="text-white/60">
            Tap plate pairs (both sides) to add to {barWeight} {unit} bar.
          </DialogDescription>
        </DialogHeader>

        <div className="min-w-0 rounded-xl border border-white/10 bg-black/30 p-3.5 text-center">
          <div className="text-3xl font-black tabular-nums text-[var(--lime)]">
            {total} <span className="text-base font-bold text-white/70">{unit}</span>
          </div>
          <div className="plate-visualizer mt-2 max-w-full flex-nowrap overflow-x-auto pb-1" aria-label={`Barbell loading per side for ${total} ${unit}`}>
            <span className="plate-bar shrink-0" />
            {plates.map((plate, index) => (
              <span
                key={`${plate}-${index}`}
                className="plate-disc shrink-0"
                style={{ backgroundColor: plateColors[String(plate)] ?? "#888f82" }}
              >
                {plate}
              </span>
            ))}
            <span className="plate-copy shrink-0 whitespace-nowrap">
              {total < barWeight
                ? `Below bar weight (${barWeight} ${unit})`
                : plates.length
                  ? `${grouped} each side${remaining > 0.01 ? ` · +${remaining.toFixed(2).replace(/\.00$/, "")}` : ""}`
                  : `Bar only (${barWeight} ${unit})`}
            </span>
          </div>
        </div>

        <div className="grid grid-cols-4 gap-2">
          {pairSteps.map((plate) => (
            <Button
              key={plate}
              type="button"
              variant="outline"
              onClick={() => setTotal((prev) => Math.min(5000, Number((prev + plate * 2).toFixed(2))))}
              className="min-h-12 min-w-0 flex-col gap-0 border-white/15 bg-white/[0.04] px-1 text-white hover:bg-white/10"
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
            className="min-h-11 min-w-0 border-white/10 bg-transparent px-1 text-xs text-white"
          >
            −{fineStep} {unit}
          </Button>
          <Button
            type="button"
            variant="outline"
            onClick={() => setTotal((prev) => Math.min(5000, Number((prev + fineStep).toFixed(2))))}
            className="min-h-11 min-w-0 border-white/10 bg-transparent px-1 text-xs text-white"
          >
            +{fineStep} {unit}
          </Button>
          <Button
            type="button"
            variant="ghost"
            onClick={() => setTotal(barWeight)}
            className="min-h-11 min-w-0 px-1 text-xs text-white/70"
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
