import { canonicalExerciseName, exerciseIdentity } from "./exercise-identity";
import { performedWeight, repEvidence } from "./completion";
import { convertWeight, estimatedOneRepMax, formatLoad, hasAddedLoad, hasAssist, isHelpUnknown, isPrimaryStrengthExercise } from "./training-metrics";
import { timestampMs, type TrainingState, type WorkoutSession } from "./training-types";

export type PersonalRecordKind = "Load PR" | "Less help PR" | "Estimated best PR" | "Rep PR";

export interface SetPersonalRecord {
  setId: string;
  exerciseId: string;
  exerciseName: string;
  kind: PersonalRecordKind;
  label: "PR";
  summary: string;
  /** "185 lb × 5" */
  result: string;
}

interface BaselineBucket {
  /** At least one earlier workout holds this lift; a first session is a baseline, not a run of PRs. */
  hasPrior: boolean;
  bestWeight: number;
  bestE1rm: number;
  bestReps: number;
  /** Best reps per load: a lift has few loads, however long the log is. */
  sets: Map<number, number>;
}

/** Absorbs lb/kg rounding only; real plate jumps are far larger. */
const SAME_LOAD = 0.01;

/** One order for every screen: date, then finish time, then ID so ties never depend on storage order. */
const compareSessions = (a: WorkoutSession, b: WorkoutSession) =>
  a.date.localeCompare(b.date)
  || (timestampMs(a.completedAt ?? a.createdAt) || 0) - (timestampMs(b.completedAt ?? b.createdAt) || 0)
  || a.id.localeCompare(b.id);
export const newestFirst = (a: WorkoutSession, b: WorkoutSession) => compareSessions(b, a);

export const isPriorWorkout = (candidate: WorkoutSession, target: WorkoutSession): boolean => {
  if (candidate.status !== "completed" || candidate.id === target.id) return false;
  if (target.status !== "completed") return candidate.date <= target.date;
  return compareSessions(candidate, target) < 0;
};

/** Scores one workout against the buckets, then adds it to them. The only PR rules in the app. */
function scoreWorkout(state: TrainingState, workout: WorkoutSession, buckets: Map<string, BaselineBucket>): SetPersonalRecord[] {
  const records: SetPersonalRecord[] = [];
  const touched = new Set<BaselineBucket>();
  const targetUnit = state.settings.defaultUnit;
  for (const exercise of workout.exercises) {
    const identity = exerciseIdentity(exercise.name, state.exerciseAliases);
    const primary = isPrimaryStrengthExercise(canonicalExerciseName(exercise.name, state.exerciseAliases));
    for (const set of exercise.sets) {
      if (!set.completed || set.skipped || set.warmup) continue;
      const evidence = repEvidence(set);
      if (!evidence) continue;
      const weight = performedWeight(set);
      const added = hasAddedLoad(set, weight);
      const assisted = hasAssist(set, weight);
      if (isHelpUnknown(set, weight)) continue;
      const bodyweight = set.loadType === "bodyweight" && !added && !assisted;
      if (!bodyweight && !added && !assisted && (set.loadType !== "weighted" || weight === null || !Number.isFinite(weight) || weight <= 0)) continue;

      const { reps, perSide } = evidence;
      const family = bodyweight ? "bodyweight" : added ? "added" : assisted ? "assisted" : set.weightMode;
      const key = `${identity}|${family}|${perSide ? "side" : "all"}`;
      let bucket = buckets.get(key);
      if (!bucket) {
        bucket = { hasPrior: false, bestWeight: -Infinity, bestE1rm: 0, bestReps: 0, sets: new Map() };
        buckets.set(key, bucket);
      }
      touched.add(bucket);

      let kind: PersonalRecordKind | null = null;
      if (bodyweight) {
        if (reps > bucket.bestReps) { kind = "Rep PR"; bucket.bestReps = reps; }
      } else {
        // Help counts below zero, so less help is the heavier set and every rule here still holds.
        const load = Number(convertWeight(weight!, set.unit, targetUnit).toFixed(4)) * (assisted ? -1 : 1);
        const e1rm = primary && family === "total" && !perSide ? estimatedOneRepMax(load, reps) : null;
        if (load > bucket.bestWeight + SAME_LOAD) kind = assisted ? "Less help PR" : "Load PR";
        else if (e1rm !== null && bucket.bestE1rm > 0 && e1rm > bucket.bestE1rm + 1e-6) kind = "Estimated best PR";
        else {
          // More reps than ever at this load or heavier, and this load has been done before.
          let sameLoad = false;
          let bestReps = 0;
          for (const [weight, best] of bucket.sets) {
            if (weight < load - SAME_LOAD) continue;
            if (weight <= load + SAME_LOAD) sameLoad = true;
            if (best > bestReps) bestReps = best;
          }
          if (sameLoad && reps > bestReps) kind = "Rep PR";
        }
        bucket.bestWeight = Math.max(bucket.bestWeight, load);
        if (e1rm !== null) bucket.bestE1rm = Math.max(bucket.bestE1rm, e1rm);
        bucket.sets.set(load, Math.max(reps, bucket.sets.get(load) ?? 0));
      }
      if (!kind || !bucket.hasPrior) continue;
      const loadText = bodyweight ? "Bodyweight" : added ? `Bodyweight + ${weight} ${set.unit}` : formatLoad(set.loadType, weight, set.unit, set.weightMode);
      records.push({
        setId: set.id,
        exerciseId: exercise.id,
        exerciseName: exercise.name,
        kind,
        label: "PR",
        result: `${loadText} × ${reps}${perSide ? "/side" : ""}`.replace(" total ×", " ×"),
        summary: `${exercise.name}: ${loadText} × ${reps}${perSide ? "/side" : ""} (${kind})`,
      });
    }
  }
  for (const bucket of touched) bucket.hasPrior = true;
  return records;
}

/** Set-level personal records for one workout against every earlier completed session. */
export function workoutPersonalRecords(state: TrainingState, workout: WorkoutSession): Map<string, SetPersonalRecord> {
  const buckets = new Map<string, BaselineBucket>();
  for (const prior of state.workouts) if (isPriorWorkout(prior, workout)) scoreWorkout(state, prior, buckets);
  return new Map(scoreWorkout(state, workout, buckets).map((record) => [record.setId, record]));
}

/** One chronological pass: the records of every completed workout that holds one. */
export function allWorkoutPersonalRecords(state: TrainingState): Map<string, SetPersonalRecord[]> {
  const buckets = new Map<string, BaselineBucket>();
  const found = new Map<string, SetPersonalRecord[]>();
  for (const workout of state.workouts.filter((item) => item.status === "completed").sort(compareSessions)) {
    const records = scoreWorkout(state, workout, buckets);
    if (records.length) found.set(workout.id, records);
  }
  return found;
}

export const allWorkoutPersonalRecordIds = (state: TrainingState): Set<string> => new Set(allWorkoutPersonalRecords(state).keys());

/** What the record is for, in plain words. */
export function recordTitle({ kind, exerciseName, result }: Pick<SetPersonalRecord, "kind" | "exerciseName" | "result">): string {
  if (kind === "Load PR") return `Heaviest ${exerciseName}`;
  if (kind === "Less help PR") return `Least help on ${exerciseName}`;
  if (kind === "Estimated best PR") return `Best estimated ${exerciseName} max`;
  return result.startsWith("Bodyweight ×") ? `Most ${exerciseName} reps` : `Most ${exerciseName} reps at this weight`;
}

const WORTH: Record<PersonalRecordKind, number> = { "Load PR": 3, "Less help PR": 3, "Rep PR": 2, "Estimated best PR": 1 };
/** One record per exercise: warming up through three new weights is one new best, not three. */
export function topRecords(records: Iterable<SetPersonalRecord>, aliases: TrainingState["exerciseAliases"] = {}): SetPersonalRecord[] {
  const best = new Map<string, SetPersonalRecord>();
  for (const record of records) {
    const key = exerciseIdentity(record.exerciseName, aliases), held = best.get(key);
    // The later of two equal ones is the higher one.
    if (!held || WORTH[record.kind] >= WORTH[held.kind]) best.set(key, record);
  }
  return [...best.values()];
}
