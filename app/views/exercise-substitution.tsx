"use client";

import { useState, type RefObject } from "react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { suggestedSubstitutions, swapPreservesLoad } from "../domain/training-workflow";
import { type ExerciseBlock, type TrainingState } from "../domain/training-types";
import { exerciseIdentity, formatPerformedSet } from "../domain/training-metrics";

export function ExerciseSubstitution({
  exercise,
  state,
  onClose,
  onSelect,
  returnFocus,
}: {
  exercise: ExerciseBlock | null;
  state: TrainingState;
  onClose: () => void;
  onSelect: (name: string, options: { reason: "gym_busy" | "plan_change" }) => void;
  returnFocus?: RefObject<HTMLButtonElement | null>;
}) {
  const [name, setName] = useState("");
  const [gymBusy, setGymBusy] = useState(true);
  const suggestions = exercise ? suggestedSubstitutions(state, exercise.name) : [];
  const names = [...new Set(state.workouts.flatMap((w) => w.exercises.map((e) => e.name)).filter((n) => n !== exercise?.name))].sort();
  const latest = [...state.workouts]
    .filter((w) => w.status === "completed")
    .sort((a, b) => b.date.localeCompare(a.date) || (b.completedAt ?? "").localeCompare(a.completedAt ?? ""))
    .flatMap((w) =>
      w.exercises
        .filter((e) => exerciseIdentity(e.name, state.exerciseAliases) === exerciseIdentity(name, state.exerciseAliases) && e.sets.some((s) => s.completed))
        .map((e) => ({ date: w.date, exercise: e })),
    )[0];

  const resetAndClose = () => {
    setName("");
    setGymBusy(true);
    onClose();
  };

  const trimmedName = name.trim();
  const sameEquipment = Boolean(exercise && trimmedName && swapPreservesLoad(exercise.name, trimmedName));

  return (
    <Dialog open={!!exercise} onOpenChange={(open) => { if (!open) resetAndClose(); }}>
      <DialogContent onCloseAutoFocus={(event) => { event.preventDefault(); returnFocus?.current?.focus(); }} className="max-h-[85dvh] overflow-y-auto border-white/10 bg-[#151713] text-white">
        {exercise && (
          <>
            <DialogHeader>
              <DialogTitle>Swap {exercise.name}</DialogTitle>
              <DialogDescription>
                Keeps your remaining sets, reps, and effort targets intact. Completed sets stay under {exercise.name}.
              </DialogDescription>
            </DialogHeader>

            {suggestions.length > 0 && (
              <div className="space-y-1.5">
                <p className="text-xs font-bold uppercase tracking-[0.1em] text-white/55">Quick swaps</p>
                <div className="flex flex-wrap gap-2">
                  {suggestions.map((suggestion) => {
                    const selected = exerciseIdentity(name, state.exerciseAliases) === exerciseIdentity(suggestion, state.exerciseAliases);
                    return (
                      <button
                        key={suggestion}
                        type="button"
                        aria-pressed={selected}
                        onClick={() => setName(suggestion)}
                        className={`min-h-11 rounded-xl border px-3 py-1.5 text-left text-sm font-semibold transition ${selected ? "border-[var(--lime)] bg-[var(--lime)]/15 text-[var(--lime)]" : "border-white/10 bg-white/[0.03] text-white/85 hover:bg-white/[0.07]"}`}
                      >
                        {suggestion}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            <label className="field-label">
              Replacement exercise
              <Input
                list="replacement-exercises"
                value={name}
                onChange={(event) => setName(event.target.value)}
                placeholder="Choose a quick swap or type an exercise"
                className="mt-1 border-white/10 bg-black/20"
              />
            </label>
            <datalist id="replacement-exercises">
              {names.map((item) => <option key={item} value={item} />)}
            </datalist>

            {trimmedName && (
              <p className="rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2 text-xs leading-5 text-white/70">
                {sameEquipment
                  ? "Same equipment family: planned sets, reps, and weights carry over."
                  : "Equipment change: planned sets and reps carry over; weights are cleared so you can enter the right load."}
              </p>
            )}

            <div className="feature-note">
              {latest ? (
                <>
                  <strong>Last · {latest.date}</strong>
                  {latest.exercise.sets.filter((set) => set.completed).map((set) => <p key={set.id}>{formatPerformedSet(set)}</p>)}
                </>
              ) : (
                "No completed history for this exercise."
              )}
            </div>

            <label className="flex min-h-11 cursor-pointer items-start gap-3 rounded-xl border border-white/8 bg-white/[0.02] p-3 text-sm text-white/85">
              <Checkbox checked={gymBusy} onCheckedChange={(checked) => setGymBusy(checked === true)} className="mt-0.5" />
              <span>Flag as busy-machine gym swap in Coach brief (keep {exercise.name} in future plans)</span>
            </label>

            <Button
              disabled={!trimmedName || exerciseIdentity(trimmedName, state.exerciseAliases) === exerciseIdentity(exercise.name, state.exerciseAliases)}
              onClick={() => {
                onSelect(trimmedName, { reason: gymBusy ? "gym_busy" : "plan_change" });
                setName("");
                setGymBusy(true);
              }}
              className="min-h-11 bg-[var(--lime)] font-black text-[#11140d]"
            >
              Swap exercise
            </Button>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
