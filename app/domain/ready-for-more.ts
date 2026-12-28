import { performedWeight, repEvidence } from "./completion";
import { parseRepTarget } from "./rep-target";
import { convertWeight, hasAssist } from "./training-metrics";
import type { TrainingSet } from "./training-types";

/** True when last time every working set reached its reps, the top of a range too, and today is not heavier already. */
export function gotEveryRep(today: readonly TrainingSet[], lastTime: readonly TrainingSet[] | undefined): boolean {
  const before = (lastTime ?? []).filter((set) => !set.warmup), now = today.filter((set) => !set.warmup);
  if (!before.length || !now.length) return false;
  let top = 0;
  for (const set of before) {
    const target = parseRepTarget(set.plannedReps), done = repEvidence(set), weight = performedWeight(set);
    if (!set.completed || set.skipped || target?.kind !== "reps" || !done || done.reps < target.high) return false;
    if (set.loadType !== "weighted" || !weight || weight <= 0 || hasAssist(set, weight)) return false;
    if (set.plannedWeight && weight < set.plannedWeight) return false;
    top = Math.max(top, convertWeight(weight, set.unit, "lb"));
  }
  const mode = before[0]!.weightMode;
  return now.every((set) => {
    const weight = set.actualWeight ?? set.plannedWeight;
    return set.weightMode === mode && (weight == null || convertWeight(weight, set.unit, "lb") <= top + 0.01);
  });
}
