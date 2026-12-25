import { isRecordedWorkingSet, performedReps, performedWeight, repEvidence } from "./completion";
import { convertWeight, formatLoad, hasAssist } from "./training-metrics";
import type { TrainingSet, Unit } from "./training-types";

export interface PriorEntry { date: string; sets: TrainingSet[]; notes?: string; }
export interface MemoryRow { date: string; lines: Array<{ text: string; rpe: string; rir: string }>; note: string; }
export interface ExerciseMemory { rows: MemoryRow[]; trend: { delta: number; unit: Unit; since: string; /** The number is help from a machine or band. */ help?: true } | null; }

const comparisonKey = (set: TrainingSet) => {
  const evidence = repEvidence(set);
  return evidence ? [evidence.reps, evidence.perSide, set.loadType, set.weightMode].join("|") : null;
};

/** The last three sessions of an exercise, from recorded working sets only. Entries come newest first. */
export function exerciseMemory(entries: readonly PriorEntry[], unit: Unit): ExerciseMemory {
  const keep = (wanted: (set: TrainingSet) => boolean) => entries
    .map((entry) => ({ ...entry, sets: entry.sets.filter(wanted) }))
    .filter((entry) => entry.sets.length > 0)
    .slice(0, 3);
  const working = keep(isRecordedWorkingSet);
  // With no working sets at all, labelled warm-ups are still better than "no previous result".
  const recent = working.length ? working : keep((set) => set.completed && !set.skipped && set.warmup);
  const rows = recent.map((entry) => {
    const lines: Array<{ text: string; rpe: string; rir: string; count: number }> = [];
    for (const set of entry.sets) {
      const text = `${set.warmup ? "Warm-up: " : ""}${formatLoad(set.loadType, performedWeight(set), set.unit, set.weightMode)} × ${performedReps(set)}`;
      const last = lines.at(-1);
      if (last && last.text === text && last.rpe === set.rpe && last.rir === set.rir) last.count += 1;
      else lines.push({ text, rpe: set.rpe, rir: set.rir, count: 1 });
    }
    return { date: entry.date, note: entry.notes?.trim() ?? "", lines: lines.map(({ count, ...line }) => ({ ...line, text: count > 1 ? `${line.text} (${count} sets)` : line.text })) };
  });
  return { rows, trend: trendOf(working, unit) };
}

/** Change in load at exactly the same reps and load type; anything else is not a fair comparison. */
function trendOf(recent: readonly PriorEntry[], unit: Unit): ExerciseMemory["trend"] {
  // Help is counted below zero: the set with the least help is the top one.
  const weightOf = (set: TrainingSet) => convertWeight(performedWeight(set) ?? 0, set.unit, unit) * (hasAssist(set, performedWeight(set)) ? -1 : 1);
  const top = [...(recent[0]?.sets ?? [])].filter((set) => (performedWeight(set) ?? 0) > 0).sort((a, b) => weightOf(b) - weightOf(a))[0];
  const key = top && comparisonKey(top);
  if (!top || !key) return null;
  for (const entry of recent.slice(1).reverse()) {
    const matching = entry.sets.filter((set) => (performedWeight(set) ?? 0) > 0 && comparisonKey(set) === key).map(weightOf);
    if (!matching.length) continue;
    const delta = Math.round((weightOf(top) - Math.max(...matching)) * 10) / 10;
    return delta ? { delta, unit, since: entry.date, ...(hasAssist(top, performedWeight(top)) ? { help: true } : {}) } : null;
  }
  return null;
}
