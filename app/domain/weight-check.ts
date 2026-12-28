/** Catches a slipped digit, 1750 for 175, before it becomes a personal record. It only asks: nothing is changed by itself. */

import { performedWeight } from "./completion";
import { exerciseIdentity } from "./exercise-identity";
import { convertWeight } from "./training-metrics";
import type { ExerciseBlock, TrainingSet, Unit, WorkoutSession } from "./training-types";

/** Nobody triples a lift between two workouts. Small weights may, so the jump must also be a big one. */
const TIMES = 3;
const LEAST_JUMP_KG = 20;

const keyOf = (name: string, set: TrainingSet, aliases: Record<string, string>) => `${exerciseIdentity(name, aliases)}|${set.weightMode}`;
const counts = (set: TrainingSet) => set.completed && !set.skipped && set.loadType === "weighted" && set.weightMode !== "assisted" && (performedWeight(set) ?? 0) > 0;

/** The heaviest weight so far for each exercise, in kg. */
export function heaviestSoFar(prior: readonly WorkoutSession[], aliases: Record<string, string>): Map<string, number> {
  const best = new Map<string, number>();
  for (const workout of prior) for (const exercise of workout.exercises) for (const set of exercise.sets) {
    if (!counts(set)) continue;
    const key = keyOf(exercise.name, set, aliases), kg = convertWeight(performedWeight(set)!, set.unit, "kg");
    if (kg > (best.get(key) ?? 0)) best.set(key, kg);
  }
  return best;
}

export type OddWeight = { exerciseId: string; name: string; weight: number; unit: Unit; best: number; /** The same number with one digit less, when that fits this lift. */ fix: number | null; key: string };

/** Typed weights far above anything done before, once per exercise and weight. `fine` holds the ones already confirmed. */
export function oddWeights(exercises: readonly ExerciseBlock[], best: ReadonlyMap<string, number>, aliases: Record<string, string>, fine: ReadonlySet<string> = new Set()): OddWeight[] {
  const found = new Map<string, OddWeight>();
  for (const exercise of exercises) for (const set of exercise.sets) {
    // A weight that was planned is not a slip of the finger.
    if (!counts(set) || set.actualWeight === null || set.actualWeight === set.plannedWeight) continue;
    const top = best.get(keyOf(exercise.name, set, aliases));
    if (!top) continue;
    const kg = convertWeight(set.actualWeight, set.unit, "kg");
    if (kg < top * TIMES || kg - top < LEAST_JUMP_KG) continue;
    const key = `${exercise.id}:${set.actualWeight}:${set.unit}`;
    if (fine.has(key)) continue;
    const tenth = kg / 10;
    found.set(key, { exerciseId: exercise.id, name: exercise.name, weight: set.actualWeight, unit: set.unit, best: Number(convertWeight(top, "kg", set.unit).toFixed(1)), fix: tenth >= top / 2 && tenth <= top * 1.5 ? Number((set.actualWeight / 10).toFixed(2)) : null, key });
  }
  return [...found.values()];
}

/** Puts the shorter number in every set that has the slipped one. */
export const withFixedWeight = (exercise: ExerciseBlock, odd: OddWeight, now = new Date().toISOString()): ExerciseBlock => odd.fix === null ? exercise : {
  ...exercise, updatedAt: now,
  sets: exercise.sets.map((set) => set.actualWeight === odd.weight && set.unit === odd.unit ? { ...set, actualWeight: odd.fix, updatedAt: now } : set),
};

export const oddWeightText = (odd: OddWeight) => `${odd.name}: ${odd.weight} ${odd.unit} is far above your best, ${odd.best} ${odd.unit}. Check it before saving.`;
