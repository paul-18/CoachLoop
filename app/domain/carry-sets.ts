import { isRecordedRepResult } from "./rep-target";
import type { TrainingSet } from "./training-types";

export type CarriedSet = { weight: number | null; reps: string; loadType?: TrainingSet["loadType"]; weightMode?: TrainingSet["weightMode"] };
const NOTHING: CarriedSet = { weight: null, reps: "" };

/** What a set without a plan shows in grey: the numbers typed in the nearest set above it.
 * A plan always wins, and a drop set is lighter by design, so neither gets a guess. */
export function carriedSet(sets: readonly TrainingSet[], setId: string): CarriedSet {
  const at = sets.findIndex((set) => set.id === setId);
  const target = sets[at];
  if (!target || target.completed || target.skipped || target.dropSet) return NOTHING;
  const above = sets.slice(0, at).reverse().filter((set) => !set.skipped && !set.dropSet && Boolean(set.warmup) === Boolean(target.warmup));
  const wantsWeight = target.actualWeight === null && target.plannedWeight === null;
  const wantsReps = !target.actualReps.trim() && !target.plannedReps.trim();
  const load = wantsWeight ? above.find((set) => set.unit === target.unit && set.actualWeight !== null) : undefined;
  const reps = wantsReps ? above.find((set) => isRecordedRepResult(set.actualReps)) : undefined;
  return {
    weight: load?.actualWeight ?? null,
    reps: reps?.actualReps.trim() ?? "",
    ...(load ? { loadType: load.loadType, weightMode: load.weightMode } : {}),
  };
}

/** The set as it is saved when it is ticked: what was typed, then the grey numbers. */
export function withCarried(set: TrainingSet, carried: CarriedSet): TrainingSet {
  const takesWeight = carried.weight !== null && set.actualWeight === null && set.plannedWeight === null;
  return {
    ...set,
    ...(takesWeight ? { actualWeight: carried.weight, loadType: carried.loadType ?? set.loadType, weightMode: carried.weightMode ?? set.weightMode } : {}),
    ...(carried.reps && !set.actualReps.trim() && !set.plannedReps.trim() ? { actualReps: carried.reps } : {}),
  };
}
