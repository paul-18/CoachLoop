import { localDate, type TrainingSet, type TrainingState, type WorkoutSession, type Unit, type WeightMode } from "./training-types";

export { canonicalExerciseName, exerciseIdentity } from "./exercise-identity";
import { canonicalExerciseName, exerciseIdentity } from "./exercise-identity";
export { performedDuration, performedDistance, parseExactReps, performedReps, performedWeight, completedSetValues, repEvidence, formatMeasure, minutesText, roundedMeasure, displayedDistance, totalTimeText, distanceText } from "./completion";
import { parseRepTarget } from "./rep-target";
import { parseExactReps, performedReps, performedWeight, repEvidence } from "./completion";
export const weightModeLabel = (mode: WeightMode) =>
  mode === "per_hand" ? "each" : mode === "added" ? "added" : mode === "assisted" ? "assisted" : "total";

/** A converted weight keeps its exact value in the log and is shown with two decimals at most. */
const weightText = (weight: number) => Number(weight.toFixed(2));

const LOAD_NOT_RECORDED = "Load not recorded";
export const formatLoad = (
  loadType: TrainingSet["loadType"],
  weight: number | null,
  unit: Unit,
  mode: WeightMode,
) => {
  if (mode === "assisted" && loadType !== "unrecorded") return weight === null ? "Assisted" : weight > 0 ? `${weightText(weight)} ${unit} assisted` : "Bodyweight";
  if (loadType === "bodyweight") return mode === "added" && weight !== null && weight > 0 ? `Bodyweight + ${weightText(weight)} ${unit}` : "Bodyweight";
  if (loadType === "unrecorded" || weight === null) return LOAD_NOT_RECORDED;
  const suffix = mode === "per_hand" ? " each" : mode === "added" ? " added" : " total";
  return `${weightText(weight)} ${unit}${suffix}`;
};

/** "185 lb total × 5". A plank held without a weight is only its time: "40 sec". */
export const loadTimesReps = (set: Pick<TrainingSet, "loadType" | "unit" | "weightMode">, weight: number | null, reps: string, noReps = "—") => {
  const load = formatLoad(set.loadType, weight, set.unit, set.weightMode);
  return load === LOAD_NOT_RECORDED && parseRepTarget(reps)?.kind === "time" ? reps : `${load} × ${reps || noReps}`;
};

/** What was done, nothing else: the words for comparing old results. */
export const describePerformedSet = (set: TrainingSet) => {
  const reps = performedReps(set);
  const effortParts = [set.rpe ? `RPE ${set.rpe}` : "", set.rir ? `RIR ${set.rir}` : ""].filter(Boolean);
  const effort = effortParts.length ? ` @ ${effortParts.join(" · ")}` : "";
  return `${loadTimesReps(set, performedWeight(set), reps, "reps not recorded")}${effort}${set.warmup ? " (warm-up)" : ""}`;
};

/** The same line for a coach, who also wants to know the plan was followed. */
export const formatPerformedSet = (set: TrainingSet) => {
  const result = describePerformedSet(set);
  return set.completedAsPlanned ? `completed as prescribed (${result})` : result;
};

export const convertWeight = (weight: number, from: Unit, to: Unit) => {
  if (from === to) return weight;
  return to === "lb" ? weight * 2.2046226218 : weight / 2.2046226218;
};

/** Converts weight while snapping within 0.005 of standard 0.25 increments to prevent lb↔kg drift. */
export const roundConvertedWeight = (weight: number, from: Unit, to: Unit): number => {
  if (from === to) return weight;
  const raw = convertWeight(weight, from, to);
  const nearestQuarter = Math.round(raw * 4) / 4;
  if (Math.abs(raw - nearestQuarter) <= 0.005) return nearestQuarter;
  return Number(raw.toFixed(4));
};

/** For sets still to do: one decimal is all a gym can load, and a round trip gives the same number back (225 lb, 102.1 kg, 225 lb). */
export const gymWeight = (weight: number, from: Unit, to: Unit): number => {
  if (from === to) return weight;
  const raw = convertWeight(weight, from, to), quarter = Math.round(raw * 4) / 4;
  // A tidy number is only worth it when going back still gives the weight that was there: 30 kg is 66.1 lb, not 66.25.
  const comesBack = Math.abs(convertWeight(quarter, to, from) - weight) <= 0.05;
  return comesBack && Math.abs(raw - quarter) <= (to === "lb" ? 0.115 : 0.03) ? quarter : Number(raw.toFixed(1));
};

/**
 * e1RM is only useful for low-rep, barbell-style strength work.  It is deliberately
 * not used for high-rep accessories or bodyweight conditioning.
 */
export const estimatedOneRepMax = (weight: number, reps: number) =>
  reps > 0 && reps <= 10 ? reps === 1 ? weight : weight * (1 + reps / 30) : null;

export const isPrimaryStrengthExercise = (name: string) => {
  const value = name.trim().toLowerCase().replace(/\s+/g, " ");
  if (/dumbbell|\bdb\b|machine|smith|kettlebell|cable|pull.?up|chin.?up|dip/.test(value)) return false;
  return /bench press|(?:back|front|barbell) squat|deadlift|overhead press|military press/.test(value)
    // The plain names Strength profile already accepts as the barbell lift.
    || /^(?:squats?|ohp|(?:standing |barbell |standing barbell )?shoulder press)$/.test(value);
};

/** "Bodyweight + 25 lb" is one kind of set whether it was typed (bodyweight) or imported (weighted). */
export const hasAddedLoad = (set: Pick<TrainingSet, "loadType" | "weightMode">, weight: number | null): weight is number =>
  (set.loadType === "bodyweight" || set.loadType === "weighted") && set.weightMode === "added" && weight !== null && Number.isFinite(weight) && weight > 0;

/** Help from a machine or band. Less of it is harder, and none of it was lifted. */
export const hasAssist = (set: Pick<TrainingSet, "loadType" | "weightMode">, weight: number | null): weight is number =>
  set.loadType !== "unrecorded" && set.weightMode === "assisted" && weight !== null && Number.isFinite(weight) && weight > 0;

/** Helped by an amount nobody wrote down: not a bodyweight set, and not one to compare. */
export const isHelpUnknown = (set: Pick<TrainingSet, "loadType" | "weightMode">, weight: number | null) => set.loadType !== "unrecorded" && set.weightMode === "assisted" && weight === null;

/** A pull-up, chin-up or dip whose own name says it is assisted. */
export const isAssistedName = (name: string) => /\bassisted\b/i.test(name) && /pull[- ]?ups?|chin[- ]?ups?|\bdips?\b|muscle[- ]?ups?|push[- ]?ups?/i.test(name);

export type StrengthRecord = {
  weight: number;
  unit: Unit;
  reps: number;
  e1rm: number;
  display: string;
};

export const strengthRecords = (state: TrainingState, targetUnit: Unit, sinceDate?: string, throughDate = localDate()) => {
  const byIdentity = new Map<string, { displayName: string; record: StrengthRecord }>();
  state.workouts
    .filter((workout) => workout.status === "completed" && workout.date <= throughDate && (!sinceDate || workout.date >= sinceDate))
    .forEach((workout) => workout.exercises.forEach((exercise) => exercise.sets.forEach((set) => {
      const name = canonicalExerciseName(exercise.name, state.exerciseAliases);
      const identity = exerciseIdentity(exercise.name, state.exerciseAliases);
      if (!identity || !isPrimaryStrengthExercise(name) || !set.completed || set.skipped || set.warmup || set.loadType !== "weighted" || set.weightMode !== "total") return;
      const reps = parseExactReps(performedReps(set));
      const weight = performedWeight(set);
      if (reps === null || weight === null || !Number.isFinite(weight) || weight <= 0) return;
      const normalizedWeight = convertWeight(weight, set.unit, targetUnit);
      const e1rm = estimatedOneRepMax(normalizedWeight, reps);
      if (e1rm === null) return;
      const current = byIdentity.get(identity);
      if (!current || e1rm > current.record.e1rm) {
        byIdentity.set(identity, {
          displayName: current?.displayName ?? name,
          record: {
            weight,
            unit: set.unit,
            reps,
            e1rm,
            display: `${Number(weight.toFixed(2))} ${set.unit} ${weightModeLabel(set.weightMode)} × ${reps}`,
          },
        });
      }
    })));
  const records = new Map<string, StrengthRecord>();
  byIdentity.forEach(({ displayName, record }) => records.set(displayName, record));
  return records;
};


/** External-load volume; never infer reps from ranges or body mass.
 * Both hands and both sides count, but a per-hand load done per side is doubled once, not twice. */
export const workoutLiftingVolume = (workout: WorkoutSession, unit: Unit) => {
  let volume = 0;
  let countedSets = 0;
  let excludedSets = 0;
  for (const exercise of workout.exercises) for (const set of exercise.sets) {
    if (!set.completed || set.skipped || set.warmup) continue;
    const evidence = repEvidence(set);
    const weight = performedWeight(set);
    const loaded = set.weightMode !== "assisted" && (set.loadType === "weighted" || hasAddedLoad(set, weight));
    if (!loaded || weight === null || !Number.isFinite(weight) || weight <= 0 || evidence === null) {
      excludedSets++;
      continue;
    }
    volume += convertWeight(weight, set.unit, unit) * evidence.reps * (set.weightMode === "per_hand" || evidence.perSide ? 2 : 1);
    countedSets++;
  }
  return { volume, countedSets, excludedSets };
};
