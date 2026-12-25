"use client";

import type { RefObject } from "react";
import { isUnnamedExercise, suggestedSubstitutions } from "../domain/training-workflow";
import type { ExerciseBlock, TrainingState } from "../domain/training-types";
import { ExerciseActivityPicker } from "./exercise-picker";

const nothing = () => undefined;

/** The Add exercise screen, choosing one exercise to do instead. */
export function ExerciseSubstitution({ exercise, state, onClose, onSelect, returnFocus }: {
  exercise: ExerciseBlock | null;
  state: TrainingState;
  onClose: () => void;
  onSelect: (name: string, options: { reason: "gym_busy" | "plan_change" }) => void;
  returnFocus?: RefObject<HTMLButtonElement | null>;
}) {
  return <ExerciseActivityPicker
    open={exercise !== null}
    onOpenChange={(open) => { if (!open) onClose(); }}
    initialTab="Recent"
    title={!exercise ? "Swap exercise" : isUnnamedExercise(exercise.name) ? "Choose exercise" : `Swap ${exercise.name}`}
    state={state}
    swap={exercise ? {
      name: exercise.name,
      suggestions: suggestedSubstitutions(state, exercise.name),
      returnFocus,
      onSwap: (name, busy) => onSelect(name, { reason: busy ? "gym_busy" : "plan_change" }),
    } : undefined}
    onAddItems={nothing} onAddBlankExercise={nothing} onSaveCustomExercise={nothing}
  />;
}
