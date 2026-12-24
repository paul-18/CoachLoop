import { isRecordedWorkingSet, performedReps, performedWeight, repEvidence } from "./completion";
import { workoutPersonalRecords, type SetPersonalRecord } from "./personal-records";
import { coverageTarget, type MuscleGroup } from "./training-coverage";
import { convertWeight, formatLoad, hasAddedLoad, workoutLiftingVolume } from "./training-metrics";
import type { TrainingSet, TrainingState, Unit, WorkoutSession } from "./training-types";

export interface ShareCardData {
  title: string;
  date: string;
  unit: Unit;
  /** Zero when no set had a load, such as a bodyweight session. */
  volume: number;
  sets: number;
  exercises: number;
  rpe: string;
  topLift: { name: string; result: string; isPr: boolean } | null;
  primary: MuscleGroup[];
  secondary: MuscleGroup[];
}

const loadText = (set: TrainingSet) => {
  const weight = performedWeight(set);
  return hasAddedLoad(set, weight) ? `+${weight} ${set.unit}` : formatLoad(set.loadType, weight, set.unit, set.weightMode).replace(/ total$/, "");
};

/** Everything on the card comes from recorded working sets, through the same helpers as History. Null without strength work. */
export function shareCardData(state: TrainingState, workout: WorkoutSession, known?: readonly SetPersonalRecord[]): ShareCardData | null {
  if (workout.status !== "completed") return null;
  const unit = state.settings.defaultUnit;
  const records = known ? new Map(known.map((record) => [record.setId, record])) : workoutPersonalRecords(state, workout);
  const primary = new Set<MuscleGroup>();
  const secondary = new Set<MuscleGroup>();
  const lifts: Array<{ name: string; set: TrainingSet; load: number; isPr: boolean }> = [];
  let exercises = 0;
  for (const exercise of workout.exercises) {
    const sets = exercise.sets.filter(isRecordedWorkingSet);
    if (!sets.length) continue;
    exercises += 1;
    const target = coverageTarget(state, exercise.name);
    target?.primary.forEach((muscle) => primary.add(muscle));
    target?.secondary?.forEach((muscle) => secondary.add(muscle));
    for (const set of sets) {
      const weight = performedWeight(set);
      const loaded = set.loadType === "weighted" || hasAddedLoad(set, weight);
      lifts.push({ name: exercise.name, set, load: loaded && weight ? convertWeight(weight, set.unit, unit) : 0, isPr: records.has(set.id) });
    }
  }
  if (!lifts.length) return null;
  const top = [...lifts].sort((a, b) => Number(b.isPr) - Number(a.isPr) || b.load - a.load || (repEvidence(b.set)?.reps ?? 0) - (repEvidence(a.set)?.reps ?? 0))[0];
  return {
    title: workout.name.trim() || "Strength session",
    date: workout.date,
    unit,
    volume: Math.round(workoutLiftingVolume(workout, unit).volume),
    sets: lifts.length,
    exercises,
    rpe: workout.sessionRpe.trim(),
    topLift: top.load > 0 || top.isPr ? { name: top.name, result: `${loadText(top.set)} × ${performedReps(top.set)}`, isPr: top.isPr } : null,
    primary: [...primary],
    secondary: [...secondary].filter((muscle) => !primary.has(muscle)),
  };
}
