import { makeSet, type ExerciseBlock, type TrainingSet, type Unit } from "./training-types";

export const MAX_LADDER_SETS = 40;

/** 1 up to 10 by 1, or 21 down to 9 by 6. Empty when the numbers do not make a ladder of two or more sets. */
export function ladderReps(start: number | null, step: number | null, stop: number | null): number[] {
  if (!start || !step || !stop || ![start, step, stop].every((value) => Number.isInteger(value) && value > 0 && value <= 500) || start === stop) return [];
  const reps: number[] = [];
  for (let value = start; start < stop ? value <= stop : value >= stop; value += start < stop ? step : -step) reps.push(value);
  return reps.length >= 2 && reps.length <= MAX_LADDER_SETS ? reps : [];
}

/** Puts a ladder in place of the sets that were not started. Finished sets, warm-ups and typed results stay. */
export function withLadder(exercise: ExerciseBlock, reps: readonly number[], unit: Unit, now = new Date().toISOString()): ExerciseBlock {
  const untouched = (set: TrainingSet) => !set.completed && !set.skipped && !set.warmup && !set.actualReps.trim() && set.actualWeight === null && !set.notes.trim();
  const like = exercise.sets.find((set) => !set.warmup && !set.completed) ?? exercise.sets.at(-1);
  const kept = exercise.sets.filter((set) => !untouched(set));
  const removed = exercise.sets.filter(untouched).map((set) => set.id);
  return {
    ...exercise,
    updatedAt: now,
    deletedSetIds: removed.length ? [...(exercise.deletedSetIds ?? []), ...removed] : exercise.deletedSetIds,
    sets: [...kept, ...reps.map((count) => makeSet(like?.unit ?? unit, { plannedReps: String(count), plannedWeight: like?.plannedWeight ?? null, ...(like ? { loadType: like.loadType, weightMode: like.weightMode } : {}) }))],
  };
}
