import type { ExerciseBlock, TrainingSet } from "./training-types";

/** "RPE 7-8" or "RIR 2". Empty when the plan asked for no effort. */
export const effortTargetText = (set: TrainingSet) =>
  set.plannedRpe.trim() ? `RPE ${set.plannedRpe.trim()}` : set.plannedRir.trim() ? `RIR ${set.plannedRir.trim()}` : "";

/** A set taken to failure says how hard it was. */
export const effortRecorded = (set: TrainingSet) => Boolean(set.rpe.trim() || set.rir.trim() || set.failure);

/** Finished working sets that were planned with an effort, in order. Warm-ups, skipped and unfinished sets never count. */
export const setsWithEffortTarget = (sets: readonly TrainingSet[]) =>
  sets.filter((set) => set.completed && !set.skipped && !set.warmup && effortTargetText(set));

const numberIn = (text: string) => /^\d+(?:\.\d+)?$/.test(text.trim()) ? Number(text) : null;

/** How far above the plan a set was, on the RPE scale. Null when either side is unknown. "7-8" is only passed above 8, and RIR below its lowest number. */
export function effortOver(set: TrainingSet): number | null {
  const target = /^(\d+(?:\.\d+)?)(?:\s*[-–]\s*(\d+(?:\.\d+)?))?$/.exec((set.plannedRpe || set.plannedRir).trim());
  if (!target) return null;
  const ends = [Number(target[1]), Number(target[2] ?? target[1])];
  const hardest = set.plannedRpe.trim() ? Math.max(...ends) : 10 - Math.min(...ends);
  const rpe = numberIn(set.rpe), rir = numberIn(set.rir);
  const done = rpe ?? (rir !== null ? 10 - rir : set.failure ? (set.plannedFailure ? hardest : 10) : null);
  return done === null ? null : Number((done - hardest).toFixed(2));
}

const lastFinishedWorkingSet = (exercise: ExerciseBlock) => exercise.sets.filter((set) => set.completed && !set.skipped && !set.warmup).at(-1);

/** Every working set is done or skipped. A warm-up left out does not matter. */
export const workingSetsFinished = (exercise: ExerciseBlock) => {
  const working = exercise.sets.filter((set) => !set.warmup);
  return working.length > 0 && working.every((set) => set.completed || set.skipped);
};

/** The one set worth asking about: the last working set, when the plan had an effort and nobody wrote down how it went. */
export function setMissingEffort(exercise: ExerciseBlock): TrainingSet | undefined {
  const last = workingSetsFinished(exercise) ? lastFinishedWorkingSet(exercise) : undefined;
  return last && effortTargetText(last) && !effortRecorded(last) ? last : undefined;
}
