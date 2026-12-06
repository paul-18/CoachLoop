"use client";

import { ArrowLeft, ArrowRight, Check, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { setDisplayNumbers } from "../domain/completion";
import type { ExerciseBlock, TrainingSet, WorkoutSession } from "../domain/training-types";
import { DecimalInput } from "./shared";

/**
 * Optional single-set "Gym Focus Mode" view (Wildcard 1).
 * Opened explicitly from Workout Options (⋯) so it is never triggered accidentally.
 */
export function GymFocusView({
  workout,
  exercises,
  exerciseIndex,
  onSelectExercise,
  onUpdateExercise,
  onCompleteSet,
  onExit,
}: {
  workout: WorkoutSession;
  exercises: ExerciseBlock[];
  exerciseIndex: number;
  onSelectExercise: (index: number) => void;
  onUpdateExercise: (exerciseId: string, changes: Partial<ExerciseBlock>) => void;
  onCompleteSet: (exercise: ExerciseBlock, setId: string) => void;
  onExit: () => void;
}) {
  const exercise = exercises[exerciseIndex];
  if (!exercise) {
    return (
      <div className="mx-auto max-w-md space-y-4 px-4 py-8 text-center">
        <p className="text-sm text-white/70">No strength exercises in this workout yet.</p>
        <Button type="button" onClick={onExit} className="bg-[var(--lime)] font-bold text-[#11140d]">
          Back to full workout
        </Button>
      </div>
    );
  }

  const numbers = setDisplayNumbers(exercise.sets);
  const activeIndex = exercise.sets.findIndex((s) => !s.completed && !s.skipped);
  const targetIndex = activeIndex >= 0 ? activeIndex : Math.max(0, exercise.sets.length - 1);
  const set = exercise.sets[targetIndex];
  const numberLabel = numbers[targetIndex]?.label ?? `Set ${targetIndex + 1}`;
  const allDone = exercise.sets.length > 0 && exercise.sets.every((s) => s.completed || s.skipped);

  const patchSet = (changes: Partial<TrainingSet>) => {
    if (!set) return;
    onUpdateExercise(exercise.id, {
      updatedAt: new Date().toISOString(),
      sets: exercise.sets.map((s) => (s.id === set.id ? { ...s, ...changes, updatedAt: new Date().toISOString() } : s)),
    });
  };

  return (
    <div className="mx-auto max-w-md space-y-4 px-3 py-4">
      <div className="flex items-center justify-between gap-2 text-xs text-white/65">
        <span>Exercise {exerciseIndex + 1} of {exercises.length} · {workout.name}</span>
        <Button type="button" variant="outline" size="sm" onClick={onExit} className="min-h-10 border-white/15 bg-white/5 text-white">
          <X className="size-3.5" /> Exit focus
        </Button>
      </div>

      <div className="rounded-2xl border border-white/10 bg-[#171916] p-5 text-center space-y-4">
        <div>
          <p className="text-xs font-extrabold uppercase tracking-wider text-[var(--lime)]">
            {allDone ? "All sets complete" : numberLabel}
          </p>
          <h2 className="mt-1 text-2xl font-black tracking-tight text-white">{exercise.name}</h2>
          <p className="mt-1 text-xs text-white/55">{exercise.restSec}s rest</p>
        </div>

        {set && (
          <div className="grid grid-cols-2 gap-3 text-left">
            <label className="rounded-xl border border-white/10 bg-black/30 p-3">
              <span className="block text-[11px] font-bold uppercase tracking-wide text-white/60">
                Weight ({set.unit})
              </span>
              <DecimalInput
                min={0}
                max={5000}
                aria-label={`${exercise.name}, ${numberLabel}, actual weight`}
                value={set.actualWeight}
                disabled={set.loadType === "bodyweight"}
                onValueChange={(actualWeight) => patchSet({ actualWeight, loadType: actualWeight === null ? set.loadType : "weighted" })}
                placeholder={set.loadType === "bodyweight" ? "BW" : set.plannedWeight === null ? "—" : String(set.plannedWeight)}
                className="mt-1 h-12 border-0 bg-transparent px-0 text-2xl font-black tabular-nums text-white shadow-none focus-visible:ring-0"
              />
            </label>
            <label className="rounded-xl border border-white/10 bg-black/30 p-3">
              <span className="block text-[11px] font-bold uppercase tracking-wide text-white/60">Reps</span>
              <Input
                inputMode="numeric"
                pattern="[0-9]*"
                aria-label={`${exercise.name}, ${numberLabel}, actual reps`}
                value={set.actualReps}
                onChange={(event) => patchSet({ actualReps: event.target.value })}
                placeholder={set.plannedReps || "—"}
                className="mt-1 h-12 border-0 bg-transparent px-0 text-2xl font-black tabular-nums text-white shadow-none focus-visible:ring-0"
              />
            </label>
          </div>
        )}

        {set && (
          <Button
            type="button"
            onClick={() => onCompleteSet(exercise, set.id)}
            className="min-h-13 w-full rounded-xl bg-[var(--lime)] text-base font-black text-[#11140d] hover:bg-[var(--lime)]/90"
          >
            <Check className="size-5" />
            {set.completed ? `Completed · ${numberLabel}` : `Complete ${numberLabel}`}
          </Button>
        )}
      </div>

      <div className="flex items-center justify-between gap-2">
        <Button
          type="button"
          variant="outline"
          disabled={exerciseIndex <= 0}
          onClick={() => onSelectExercise(exerciseIndex - 1)}
          className="min-h-11 flex-1 border-white/10 bg-white/[0.03] text-white"
        >
          <ArrowLeft className="size-4" /> Previous
        </Button>
        <Button
          type="button"
          variant="outline"
          disabled={exerciseIndex >= exercises.length - 1}
          onClick={() => onSelectExercise(exerciseIndex + 1)}
          className="min-h-11 flex-1 border-white/10 bg-white/[0.03] text-white"
        >
          Next <ArrowRight className="size-4" />
        </Button>
      </div>
    </div>
  );
}
