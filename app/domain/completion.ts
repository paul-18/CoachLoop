import { isRecordedRepResult, parseRepTarget } from "./rep-target";
import { localDate, type ActivityEffort, type CardioEntry, type ExerciseBlock, type TrainingSet, type WorkoutSession } from "./training-types";
import { normalizedBlockOrder } from "./block-order";
import { preserveUneditedDualMetric, segmentCounts, segmentHasTypedActual, segmentMeasure, totalsWhenDone } from "./activity-segments";
import { canonicalExerciseName, exerciseIdentity } from "./exercise-identity";
export const hasCompletedActivityWork = (activity: CardioEntry) => !activity.skipped && (activity.segments?.length
  ? activity.segments.some((s) => s.kind !== "rest" && (s.status === "completed" || s.status === "modified"))
  : activity.completed || !!activity.efforts?.some((e) => e.completed) || (activity.roundsDone ?? 0) > 0);
/** "14 rounds + 7 reps": the score of an AMRAP or a sparring session, or nothing. */
export const roundsScore = (activity: Pick<CardioEntry, "roundsDone" | "extraReps">) => {
  const rounds = activity.roundsDone ?? 0, extra = activity.extraReps ?? 0;
  return [rounds > 0 ? `${rounds} ${rounds === 1 ? "round" : "rounds"}` : "", extra > 0 ? `${extra} ${extra === 1 ? "rep" : "reps"}` : ""].filter(Boolean).join(" + ");
};
/** "5 rounds done", or "5 rounds of 5 min" when the length of a round is known. */
export const roundsText = (activity: Pick<CardioEntry, "roundsDone" | "roundMinutes" | "extraReps">) => {
  const rounds = activity.roundsDone ?? 0;
  if ((activity.extraReps ?? 0) > 0) return roundsScore(activity);
  if (rounds <= 0) return "";
  return `${rounds} ${rounds === 1 ? "round" : "rounds"} ${activity.roundMinutes ? `of ${minutesText(activity.roundMinutes)}` : "done"}`;
};
export const performedDuration = (activity: CardioEntry) => {
  if (activity.actualDurationMin !== null) return activity.actualDurationMin;
  if (activity.segments?.length) {
    const result = segmentMeasure(activity, "duration");
    return result?.fullyRecorded ? (result.value === null ? null : result.value / 60) : null;
  }
  if (activity.efforts?.length) {
    const completedEfforts = activity.efforts.filter((e) => e.completed);
    if (!completedEfforts.length) return null;
    if (completedEfforts.some((e) => e.actualDurationSec === null)) return null;
    return completedEfforts.reduce((sum, e) => sum + e.actualDurationSec! / 60, 0);
  }
  return null;
};
export const performedDistance = (activity: CardioEntry) => {
  if (activity.actualDistanceKm !== null) return activity.actualDistanceKm;
  if (activity.segments?.length) {
    const result = segmentMeasure(activity, "distance");
    return result?.fullyRecorded ? (result.value === null ? null : result.value / 1000) : null;
  }
  if (activity.efforts?.length) {
    const completedEfforts = activity.efforts.filter((e) => e.completed);
    if (!completedEfforts.length) return null;
    if (completedEfforts.some((e) => e.actualDistanceM === null)) return null;
    return completedEfforts.reduce((sum, e) => sum + e.actualDistanceM! / 1000, 0);
  }
  return null;
};


/** One shared performed measure for an activity, used by every view that
 * totals it (History, Progress cards, Activity histories, Monthly review,
 * coach export): the summary wins and the segments are the breakdown. An
 * activity is "not fully recorded" only when it has completed work whose
 * segments or efforts are partly recorded and there is no summary to stand in. */
export const performedActivityMeasure = (activity: CardioEntry) => {
  const minutes = performedDuration(activity);
  const distanceKm = performedDistance(activity);
  if (activity.segments?.length) {
    const durationMeasure = segmentMeasure(activity, "duration");
    const distanceMeasure = segmentMeasure(activity, "distance");
    return {
      minutes,
      distanceKm,
      minutesIncomplete: minutes === null && durationMeasure !== null && durationMeasure.done > 0 && !durationMeasure.fullyRecorded,
      distanceIncomplete: distanceKm === null && distanceMeasure !== null && distanceMeasure.done > 0 && !distanceMeasure.fullyRecorded,
    };
  }
  if (activity.efforts?.length) {
    const completedEfforts = activity.efforts.filter((effort) => effort.completed);
    return {
      minutes,
      distanceKm,
      minutesIncomplete:
        minutes === null &&
        completedEfforts.length > 0 &&
        completedEfforts.some((effort) => effort.actualDurationSec !== null || effort.plannedDurationSec !== null) &&
        completedEfforts.some((effort) => effort.actualDurationSec === null),
      distanceIncomplete:
        distanceKm === null &&
        completedEfforts.length > 0 &&
        completedEfforts.some((effort) => effort.actualDistanceM !== null || effort.plannedDistanceM !== null) &&
        completedEfforts.some((effort) => effort.actualDistanceM === null),
    };
  }
  return {
    minutes,
    distanceKm,
    minutesIncomplete: activity.completed && minutes === null && activity.plannedDurationMin !== null,
    distanceIncomplete: activity.completed && distanceKm === null && activity.plannedDistanceKm !== null,
  };
};

/** Print a measured total. Does not change stored metres, seconds or sums. */
export function formatMeasure(value: number, maxDecimals = 2): string {
  if (!Number.isFinite(value)) return "";
  return String(Number(value.toFixed(maxDecimals)));
}

/** A short sled push is 25 seconds, not "0 min". Whole totals stay in minutes. */
export function totalTimeText(minutes: number, decimals = 0): string {
  return minutes > 0 && minutes < 1 ? `${Math.max(1, Math.round(minutes * 60))} sec` : `${Number(minutes.toFixed(decimals)).toLocaleString()} min`;
}

/** Sleds, swims and rows are measured in metres, and very short distances read better that way too: 40 m, not 0.04 km. */
export function distanceText(kilometres: number, metres = false): string {
  return metres || (kilometres > 0 && kilometres < 0.1) ? `${Math.round(kilometres * 1000).toLocaleString()} m` : `${Number(kilometres.toFixed(2)).toLocaleString()} km`;
}

const METRE_ACTIVITIES: ReadonlySet<CardioEntry["activityType"]> = new Set(["swim", "row", "force"]);
/** Swims, rows and sleds are measured in metres, whatever the distance. */
export const inMetres = (type: CardioEntry["activityType"]) => METRE_ACTIVITIES.has(type);

/** One style everywhere: whole minutes as minutes, less than a minute as seconds, anything else as a clock: 40 min, 25 sec, 7:30, 1:04:10. */
export function minutesText(minutes: number): string {
  const seconds = Math.round(minutes * 60);
  if (seconds % 60 === 0) return `${seconds / 60} min`;
  if (seconds > 0 && seconds < 60) return `${seconds} sec`;
  const hours = Math.floor(seconds / 3600);
  const rest = String(seconds % 60).padStart(2, "0");
  const mins = Math.floor((seconds % 3600) / 60);
  return hours ? `${hours}:${String(mins).padStart(2, "0")}:${rest}` : `${mins}:${rest}`;
}

/** Kilometres shown in km, or metres, without a binary tail such as 1004.9999999999999. */
export function displayedDistance(kilometres: number, unit: "m" | "km" = "km"): number {
  if (!Number.isFinite(kilometres)) return kilometres;
  const shown = unit === "m" ? kilometres * 1000 : kilometres;
  return Number(shown.toFixed(2));
}

/** Same rounding as formatMeasure, for a copied plan target rather than a display string. */
export function roundedMeasure(value: number | null, maxDecimals = 2): number | null {
  if (value === null || !Number.isFinite(value)) return value;
  return Number(value.toFixed(maxDecimals));
}

export const parseExactReps = (value: string) => {
  const trimmed = value.trim();
  if (!/^[1-9]\d*$/.test(trimmed)) return null;
  const number = Number(trimmed);
  return Number.isFinite(number) && number > 0 && number <= 5000 ? number : null;
};

const LEFT_RUNNING_MS = 5 * 60 * 60 * 1000;
/** "Started 7 hours ago" or "Started yesterday" once a workout has been open for five hours without a change; null before that. */
export function leftRunningCopy(workout: Pick<WorkoutSession, "startedAt" | "updatedAt">, today: string, now = Date.now()): string | null {
  const started = Date.parse(workout.startedAt ?? ""), touched = Date.parse(workout.updatedAt ?? "");
  const last = Math.max(Number.isFinite(started) ? started : 0, Number.isFinite(touched) ? touched : 0);
  if (!last || !Number.isFinite(started) || now - last < LEFT_RUNNING_MS) return null;
  const day = localDate(new Date(started));
  if (day === today) return `Started ${Math.floor((now - started) / 3600000)} hours ago`;
  const days = Math.round((Date.parse(`${today}T12:00:00Z`) - Date.parse(`${day}T12:00:00Z`)) / 86400000);
  return days === 1 ? "Started yesterday" : `Started ${days} days ago`;
}

const MAX_REPS = 5000;

/** Reps performed and whether they are for one side. Null for times, ranges, AMRAP and free text.
 * A plain number logged against a per-side target (12/side, logged 10) is still per side. */
export const repEvidence = (set: Pick<TrainingSet, "actualReps" | "plannedReps">): { reps: number; perSide: boolean } | null => {
  const actual = isRecordedRepResult(set.actualReps) ? parseRepTarget(set.actualReps) : null;
  if (!actual || actual.kind === "time" || actual.low > MAX_REPS) return null;
  const planned = actual.kind === "reps" && !actual.perSide ? parseRepTarget(set.plannedReps) : null;
  // A plain 25 logged against "30 sec" is 25 seconds, not 25 reps.
  if (planned?.kind === "time") return null;
  return { reps: actual.low, perSide: actual.perSide || (planned?.kind === "reps" && planned.perSide) };
};

/** A finished working set with a real result, including per-side and timed work. */
export const isRecordedWorkingSet = (set: TrainingSet) => {
  if (!set.completed || set.skipped || set.warmup || !isRecordedRepResult(set.actualReps)) return false;
  return Number.parseInt(set.actualReps, 10) <= MAX_REPS;
};

/** Validation for actual evidence, not editable prescription ranges. Legacy
 * records remain readable; an invalid new edit becomes an incomplete draft. */
export function setEvidenceError(set: TrainingSet): string | null {
  if (!isRecordedRepResult(set.actualReps)) return "Enter actual reps as a positive whole number";
  if (Number.parseInt(set.actualReps, 10) > 5000) return "Actual reps must not exceed 5,000";
  if (set.actualWeight !== null && (set.actualWeight < 0 || set.actualWeight > 5000 || Number.isNaN(set.actualWeight))) return "Actual load must be between 0 and 5,000";
  if (set.rpe.trim() && set.rir.trim()) return "Use either RPE or RIR, not both";
  const effort = (text: string, min: number, max: number) => !text.trim() || (/^\d+(?:\.\d+)?$/.test(text.trim()) && Number(text) >= min && Number(text) <= max);
  if (!effort(set.rpe, 1, 10)) return "Actual RPE must be a number from 1 to 10";
  if (!effort(set.rir, 0, 10)) return "Actual RIR must be a number from 0 to 10";
  return null;
}

export function editedSet(
  set: TrainingSet,
  changes: Partial<TrainingSet>,
  updatedAt: string,
  options?: { preserveAsPlanned?: boolean },
): TrainingSet {
  const isPureUnitSwitch = "unit" in changes && changes.unit !== set.unit
    && !("actualReps" in changes) && !("rpe" in changes) && !("rir" in changes)
    && !("loadType" in changes) && !("weightMode" in changes);
  const changesActual = ["actualWeight", "actualReps", "rpe", "rir"].some(key => key in changes);
  const changesLoadMeta = ("loadType" in changes && changes.loadType !== set.loadType)
    || ("weightMode" in changes && changes.weightMode !== set.weightMode);
  const next = {
    ...set,
    ...changes,
    updatedAt,
    completedAsPlanned: "completedAsPlanned" in changes
      ? Boolean(changes.completedAsPlanned)
      : changesLoadMeta
        ? false
        : (changesActual && !options?.preserveAsPlanned && !isPureUnitSwitch)
          ? false
          : set.completedAsPlanned,
  };
  // Clearing/typing an actual is allowed, but cannot remain credited as done.
  if (changesActual && next.completed && setEvidenceError(next)) {
    next.completed = false; next.completedAsPlanned = false;
  }
  return next;
}

export const hasWorkingStrength = (workout: WorkoutSession) => workout.exercises.some(e => e.sets.some(isRecordedWorkingSet));
export const hasTrainingActivity = (workout: WorkoutSession) =>
  workout.cardio.some(hasCompletedActivityWork)
  || !!workout.hyrox?.segments.some(s => s.splitMs !== null)
  || Boolean(workout.hyrox?.endedEarly && workout.hyrox.segmentElapsedMs > 0);
export const hasTrainingEvidence = (workout: WorkoutSession) => hasWorkingStrength(workout) || hasTrainingActivity(workout);

/** Anything really done, even a set logged as a range such as 6-8. Warm-ups alone do not count. */
export const hasDoneWork = (workout: WorkoutSession) =>
  workout.exercises.some((exercise) => exercise.sets.some((set) => set.completed && !set.skipped && !set.warmup)) || hasTrainingActivity(workout);

export const isWorkoutFullySkipped = (workout: WorkoutSession) => {
  if (workout.status === "skipped") return true;
  const allSets = workout.exercises.flatMap((e) => e.sets);
  const hasAnyItem = allSets.length > 0 || workout.cardio.length > 0;
  if (!hasAnyItem) return false;
  const allSetsSkipped = allSets.every((s) => s.skipped);
  const allActivitiesSkipped = workout.cardio.every((c) => c.skipped || (Boolean(c.segments?.length) && c.segments!.every((s) => s.status === "skipped")));
  return allSetsSkipped && allActivitiesSkipped;
};

export const hasCompletedWarmup = (workout: WorkoutSession) =>
  workout.exercises.some((e) => e.sets.some((s) => s.completed && !s.skipped && s.warmup));

export const emptyFinishMessage = (
  workout: WorkoutSession,
  { isEditingHistory = false, context }: { isEditingHistory?: boolean; context?: "live" | "unconfirmed" | "mark_failed" } = {},
) => {
  if (hasCompletedWarmup(workout)) {
    return "Warm-up logged. Complete a working set or activity to finish.";
  }
  if (context === "live") {
    return isEditingHistory
      ? "Nothing is marked complete yet — this edit would leave an empty session. Complete at least one set or activity, or delete the workout from History."
      : "Nothing is marked complete yet — complete at least one set or activity, or discard this workout from the menu.";
  }
  if (context === "mark_failed") {
    return "Nothing is marked complete yet — complete at least one working set or non-rest segment to finish this workout.";
  }
  if (context === "unconfirmed") {
    return "Nothing is marked complete yet — mark these results complete to finish this workout.";
  }
  return "Nothing is marked complete yet.";
};

/** Finish-gating check: requires working (non-warmup) completed sets,
 * completed activities (excluding rest-only segments), HYROX splits or early
 * elapsed work, or (when editing a completed session) all-skipped sessions. */
export const hasSessionWork = (workout: WorkoutSession, { allowFullySkipped = false } = {}) => {
  if (workout.exercises.some((e) => e.sets.some((s) => s.completed && !s.skipped && !s.warmup))) return true;
  if (workout.cardio.some((c) => !c.skipped && (c.segments?.length
    ? c.segments.some((s) => s.kind !== "rest" && (s.status === "completed" || s.status === "modified"))
    : hasCompletedActivityWork(c)))) return true;
  if (workout.hyrox && (workout.hyrox.segments.some((s) => s.splitMs !== null) || (workout.hyrox.endedEarly && workout.hyrox.segmentElapsedMs > 0))) return true;
  if (allowFullySkipped && isWorkoutFullySkipped(workout)) return true;
  return false;
};

/** "Drop set · To failure" for plans and results alike; empty for a plain set. */
export const setTypeText = (set: Pick<TrainingSet, "dropSet" | "failure" | "plannedDropSet" | "plannedFailure" | "completed">) =>
  [
    set.dropSet || (!set.completed && set.plannedDropSet) ? "Drop set" : "",
    set.failure || (!set.completed && set.plannedFailure) ? "To failure" : "",
  ].filter(Boolean).join(" · ");

/** The recorded result as text. A plain 10 logged against 12/side means 10 per side, so it says so. */
export const performedReps = (set: Pick<TrainingSet, "actualReps" | "plannedReps">) => {
  const actual = parseRepTarget(set.actualReps), planned = parseRepTarget(set.plannedReps);
  if (actual?.kind === "reps" && !actual.perSide && planned?.kind === "time") {
    return `${set.actualReps.trim()} ${/\dm| m/i.test(set.plannedReps) ? "min" : "sec"}${planned.perSide ? "/side" : ""}`;
  }
  return repEvidence(set)?.perSide && !parseRepTarget(set.actualReps)?.perSide ? `${set.actualReps.trim()}/side` : set.actualReps;
};

export const performedWeight = (set: TrainingSet) =>
  set.actualWeight;

// Placeholders show the plan but are not input values. Commit any visible planned
// reps/load when the user checks the set, including when they only edited RPE.
export const completedSetValues = (set: TrainingSet) => {
  const enteredReps = set.actualReps.trim();
  if (enteredReps && !isRecordedRepResult(enteredReps)) throw new Error("Enter the reps you performed as a positive whole number");
  if (/^\d+(?:\.\d+)?\s*[-–]\s*\d+(?:\.\d+)?/.test(set.plannedReps.trim()) && !enteredReps) {
    throw new Error(`Enter the reps you performed for the ${set.plannedReps} rep target.`);
  }
  if (!enteredReps && !isRecordedRepResult(set.plannedReps)) throw new Error("Enter the reps you performed for this target");
  const actualReps = enteredReps ? set.actualReps : set.plannedReps;
  const error = setEvidenceError({ ...set, actualReps });
  if (error) throw new Error(error);
  return {
    completedAsPlanned: !enteredReps && set.actualWeight === null && !set.rpe.trim() && !set.rir.trim() && Boolean(set.failure) === Boolean(set.plannedFailure) && Boolean(set.dropSet) === Boolean(set.plannedDropSet),
    actualReps,
    actualWeight: set.actualWeight ?? set.plannedWeight,
  };
};


export const activityStillOpen = (activity: CardioEntry) => {
  if (activity.skipped) return false;
  if (activity.segments?.length && activity.segments.some(segment => segment.status === "unknown")) return true;
  if (activity.efforts?.length) return activity.efforts.some(effort => !effort.completed);
  if (activity.segments?.length) return false;
  return !activity.completed;
};

export function supersetGroupExercises(workout: WorkoutSession, supersetId?: string): ExerciseBlock[] {
  if (!supersetId) return [];
  const swappedOut = swappedOriginalExerciseMap(workout);
  const byId = new Map(workout.exercises.map(exercise => [exercise.id, exercise]));
  const ordered = normalizedBlockOrder(workout)
    .filter(block => block.type === "exercise")
    .map(block => byId.get(block.id))
    .filter((exercise): exercise is ExerciseBlock => Boolean(exercise && exercise.supersetId === supersetId && !swappedOut.has(exercise.id)));
  return ordered.length >= 2 ? ordered : [];
}

/** Assigns A1/A2, B1/B2 labels to exercises that share a supersetId with at least one other exercise. */
export function supersetLabels(workout: WorkoutSession): Map<string, string> {
  const labels = new Map<string, string>();
  const swappedOut = swappedOriginalExerciseMap(workout);
  const byId = new Map(workout.exercises.map(exercise => [exercise.id, exercise]));
  const orderedExercises = normalizedBlockOrder(workout)
    .filter(block => block.type === "exercise")
    .map(block => byId.get(block.id))
    .filter((exercise): exercise is ExerciseBlock => Boolean(exercise && !swappedOut.has(exercise.id)));
  const counts = new Map<string, number>();
  for (const exercise of orderedExercises) {
    if (exercise.supersetId) counts.set(exercise.supersetId, (counts.get(exercise.supersetId) ?? 0) + 1);
  }
  const groupLetters = new Map<string, string>();
  const groupIndex = new Map<string, number>();
  let nextGroupIndex = 0;
  const formatGroupLabel = (index: number): string => {
    let n = index;
    let out = "";
    do {
      out = String.fromCharCode(65 + (n % 26)) + out;
      n = Math.floor(n / 26) - 1;
    } while (n >= 0);
    return out;
  };
  for (const exercise of orderedExercises) {
    const groupId = exercise.supersetId;
    if (!groupId || (counts.get(groupId) ?? 0) < 2) continue;
    let letter = groupLetters.get(groupId);
    if (!letter) {
      letter = formatGroupLabel(nextGroupIndex);
      nextGroupIndex += 1;
      groupLetters.set(groupId, letter);
    }
    const memberNumber = (groupIndex.get(groupId) ?? 0) + 1;
    groupIndex.set(groupId, memberNumber);
    labels.set(exercise.id, `${letter}${memberNumber}`);
  }
  return labels;
}

type SwapRounds = ReadonlyMap<string, { warmups: number; rounds: number }>;

/** What was already done under the old name, for each exercise that took over from another. Without it a swap in round 2 would start again at round 1. */
export function roundsBeforeSwap(workout: WorkoutSession): SwapRounds {
  const found = new Map<string, { warmups: number; rounds: number }>();
  for (const [sourceId, replacement] of swapTargets(workout)) {
    const sets = workout.exercises.find((exercise) => exercise.id === sourceId)?.sets ?? [];
    // The sets after the last finished one moved to the replacement.
    const behind = sets.slice(0, sets.reduce((end, set, index) => set.completed ? index + 1 : end, 0)).filter((set) => !set.dropSet);
    const sum = found.get(replacement.id) ?? { warmups: 0, rounds: 0 }, warmups = behind.filter((set) => set.warmup).length;
    found.set(replacement.id, { warmups: sum.warmups + warmups, rounds: sum.rounds + behind.length - warmups });
  }
  return found;
}

/** The round its first working set belongs to. A drop set carried over still belongs to the round before. */
const firstRound = (exercise: Pick<ExerciseBlock, "sets"> & { id?: string }, before?: SwapRounds) => {
  const rounds = (exercise.id && before?.get(exercise.id)?.rounds) || 0;
  return rounds && exercise.sets.find((set) => !set.warmup)?.dropSet ? rounds - 1 : rounds;
};
export const roundOfSet = (exercise: Pick<ExerciseBlock, "sets"> & { id?: string }, setId: string, before?: SwapRounds) => {
  const at = supersetRounds(exercise.sets).findIndex((sets) => sets.some((set) => set.id === setId));
  return at < 0 ? -1 : at + firstRound(exercise, before);
};
/** "before" means that round was done under the old name. */
export const setsOfRound = (exercise: ExerciseBlock, round: number, before?: SwapRounds): TrainingSet[] | "before" | undefined => {
  const at = round - firstRound(exercise, before);
  return at < 0 ? "before" : supersetRounds(exercise.sets)[at];
};

/** Whose turn it is in a superset: a drop set follows straight on, then warm-ups, then the exercise with the fewest rounds behind it. A warm-up or drop set is not a round. */
function supersetTurn(exercise: ExerciseBlock, before: SwapRounds) {
  const next = nextOpenSet(exercise.sets), at = next ? exercise.sets.indexOf(next) : -1;
  if (next?.dropSet && (at > 0 ? exercise.sets[at - 1].completed || exercise.sets[at - 1].skipped : before.get(exercise.id)?.rounds)) return -20_000;
  const done = (warmup: boolean) => exercise.sets.filter(set => Boolean(set.warmup) === warmup && !set.dropSet && (set.completed || set.skipped)).length + (before.get(exercise.id)?.[warmup ? "warmups" : "rounds"] ?? 0);
  // A warm-up left behind does not count: only the set that is really next does.
  const roundsLeft = exercise.sets.some(set => !set.warmup && !set.completed && !set.skipped);
  return next?.warmup ? (roundsLeft ? done(true) - 10_000 : 10_000) : done(false);
}

/** Pass `before` from the whole workout when only a part of it is given. */
export function nextOpenBlock(workout: WorkoutSession, before: SwapRounds = roundsBeforeSwap(workout)) {
  for (const block of normalizedBlockOrder(workout)) {
    if (block.type === "exercise") {
      const exercise = workout.exercises.find(item => item.id === block.id);
      // A finished half still points at its partner, even with another exercise between them.
      const group = supersetGroupExercises(workout, exercise?.supersetId);
      const openInGroup = group.filter(item => item.sets.some(set => !set.completed && !set.skipped));
      if (exercise && (openInGroup.length || exercise.sets.some(set => !set.completed && !set.skipped))) {
        if (openInGroup.length) {
          const chosen = openInGroup.reduce((best, candidate) => {
            return supersetTurn(candidate, before) < supersetTurn(best, before) ? candidate : best;
          }, openInGroup[0]!);
          return { type: "exercise" as const, exercise: chosen };
        }
        return { type: "exercise" as const, exercise };
      }
    } else {
      const activity = workout.cardio.find(item => item.id === block.id);
      if (activity && activityStillOpen(activity)) return { type: "activity" as const, activity };
    }
  }
  return undefined;
}

/** Warm-ups and working sets each start at 1. Stored set order is unchanged. */
export function setDisplayNumbers<T extends { warmup?: boolean }>(sets: readonly T[]) {
  let warmups = 0;
  let working = 0;
  return sets.map((set) => {
    if (set.warmup) {
      warmups += 1;
      return { short: `W${warmups}`, label: `W${warmups}` };
    }
    working += 1;
    return { short: String(working), label: `Set ${working}` };
  });
}

/** The set to do next: the first open one after the last finished set. A warm-up you left behind only comes back when nothing else is open. */
export function nextOpenSet<T extends Pick<TrainingSet, "completed" | "skipped">>(sets: readonly T[]): T | undefined {
  const isOpen = (set: T) => !set.completed && !set.skipped;
  const last = sets.reduce((at, set, index) => isOpen(set) ? at : index, -1);
  return sets.slice(last + 1).find(isOpen) ?? sets.find(isOpen);
}

/** The next unfinished set or activity at or after this block. Earlier open work is left behind. */
export function nextRestTarget(workout: WorkoutSession, fromBlockId: string, fromSetId?: string) {
  const order = normalizedBlockOrder(workout);
  const start = order.findIndex((block) => block.id === fromBlockId);
  if (start < 0) return undefined;
  const fromExercise = workout.exercises.find((item) => item.id === fromBlockId);
  const supersetGroup = supersetGroupExercises(workout, fromExercise?.supersetId);
  if (fromExercise && supersetGroup.length >= 2) {
    // The same turn as on the page, so the rest bar never names another set. A rest started before the set is ticked counts it as done.
    const group = supersetGroup.map((item) => item.id === fromBlockId ? { ...item, sets: item.sets.map((set) => set.id === fromSetId ? { ...set, completed: true } : set) } : item);
    const turn = nextOpenBlock({ ...workout, exercises: group, cardio: [], blockOrder: group.map((item) => ({ type: "exercise" as const, id: item.id })) }, roundsBeforeSwap(workout));
    const set = turn?.type === "exercise" ? nextOpenSet(turn.exercise.sets) : undefined;
    if (turn?.type === "exercise" && set) return { type: "exercise" as const, exercise: turn.exercise, set };
  }
  for (let index = start; index < order.length; index += 1) {
    const block = order[index];
    if (block.type === "exercise") {
      const exercise = workout.exercises.find((item) => item.id === block.id);
      if (!exercise) continue;
      let startAt = 0;
      if (index === start && fromSetId) {
        const found = exercise.sets.findIndex((set) => set.id === fromSetId);
        if (found < 0) continue;
        startAt = found + 1;
      }
      const set = exercise.sets.slice(startAt).find((item) => !item.completed && !item.skipped);
      if (set) return { type: "exercise" as const, exercise, set };
    } else {
      const activity = workout.cardio.find((item) => item.id === block.id);
      if (activity && activityStillOpen(activity)) return { type: "activity" as const, activity };
    }
  }
  return undefined;
}

const countableSets = (workout: WorkoutSession) => workout.exercises.flatMap(exercise => exercise.sets).filter(set => !set.skipped || set.completed);
const openActivities = (workout: WorkoutSession) => workout.cardio.filter(activity => !activity.skipped);

function formatSetCountPiece(sets: Array<{ completed: boolean; skipped?: boolean; warmup?: boolean }>) {
  const skippedSets = sets.filter(set => set.skipped && !set.completed).length;
  const countable = sets.filter(set => !set.skipped || set.completed);
  if (!countable.length) {
    return skippedSets > 0 ? `0 sets · ${skippedSets} skipped` : "";
  }
  const hasWarmup = countable.some(set => Boolean(set.warmup));
  const working = countable.filter(set => !set.warmup);
  if (hasWarmup && working.length > 0) {
    const workingDone = working.filter(set => set.completed && !set.skipped).length;
    const warmups = countable.filter(set => Boolean(set.warmup));
    const warmupsDone = warmups.filter(set => set.completed && !set.skipped).length;
    return `${workingDone}/${working.length} working · ${warmupsDone}/${warmups.length} warm-up done${skippedSets > 0 ? ` · ${skippedSets} skipped` : ""}`;
  }
  const done = countable.filter(set => set.completed && !set.skipped).length;
  return `${done}/${countable.length} ${countable.length === 1 ? "set" : "sets"}${skippedSets > 0 ? ` · ${skippedSets} skipped` : ""}`;
}

/** Maps each swapped-out source exercise ID (including chained A -> B -> C swaps) to its final replacement name without colliding across duplicate exercise names. */
export const swappedOriginalExerciseMap = (workout: WorkoutSession): Map<string, string> =>
  new Map([...swapTargets(workout)].map(([id, replacement]) => [id, replacement.name]));

/** The same, with the replacement itself. */
function swapTargets(workout: WorkoutSession): Map<string, ExerciseBlock> {
  const order = normalizedBlockOrder(workout);
  const byId = new Map(workout.exercises.map((exercise) => [exercise.id, exercise]));
  const ordered = order
    .filter((block) => block.type === "exercise")
    .map((block) => byId.get(block.id))
    .filter((exercise): exercise is ExerciseBlock => Boolean(exercise));
  for (const exercise of workout.exercises) {
    if (!ordered.some((item) => item.id === exercise.id)) ordered.push(exercise);
  }
  const normalize = (value: string) => value.trim().toLocaleLowerCase();
  const isSwappedSource = (exercise: ExerciseBlock) =>
    exercise.sets.length > 0 &&
    exercise.sets.some((set) => set.skipped && !set.completed) &&
    exercise.sets.every((set) => set.completed || set.skipped);

  const map = new Map<string, ExerciseBlock>();
  const claimedSourceIds = new Set<string>();
  const replacements = ordered.filter((exercise) => Boolean(exercise.substitutedFor?.trim()));
  for (let rIdx = replacements.length - 1; rIdx >= 0; rIdx -= 1) {
    const replacement = replacements[rIdx]!;
    if (map.has(replacement.id)) continue;
    const rootName = normalize(replacement.substitutedFor!);
    const repPos = ordered.findIndex((exercise) => exercise.id === replacement.id);

    for (let i = repPos - 1; i >= 0; i -= 1) {
      const candidate = ordered[i]!;
      if (claimedSourceIds.has(candidate.id) || !isSwappedSource(candidate)) continue;
      if (candidate.substitutedFor && normalize(candidate.substitutedFor) === rootName) {
        claimedSourceIds.add(candidate.id);
        map.set(candidate.id, replacement);
      }
    }

    let rootSource: ExerciseBlock | undefined;
    if (replacement.substitutedForId) {
      rootSource = ordered.find((candidate) => !claimedSourceIds.has(candidate.id) && candidate.id === replacement.substitutedForId && isSwappedSource(candidate));
    }
    if (!rootSource) {
      for (let i = repPos - 1; i >= 0; i -= 1) {
        const candidate = ordered[i]!;
        if (!claimedSourceIds.has(candidate.id) && !candidate.substitutedFor && normalize(candidate.name) === rootName && isSwappedSource(candidate)) {
          rootSource = candidate;
          break;
        }
      }
    }
    if (!rootSource) {
      rootSource = ordered.find((candidate) => !claimedSourceIds.has(candidate.id) && !candidate.substitutedFor && normalize(candidate.name) === rootName && isSwappedSource(candidate));
    }
    if (rootSource) {
      claimedSourceIds.add(rootSource.id);
      map.set(rootSource.id, replacement);
    }
  }

  // Handle A -> B -> A revert chains where the reverted final exercise omits substitutedFor.
  for (let mIdx = 0; mIdx < ordered.length; mIdx += 1) {
    const mid = ordered[mIdx]!;
    if (claimedSourceIds.has(mid.id) || !mid.substitutedFor?.trim() || !isSwappedSource(mid)) continue;
    const rootName = normalize(mid.substitutedFor);
    let reverted: ExerciseBlock | undefined;
    for (let j = mIdx + 1; j < ordered.length; j += 1) {
      const candidate = ordered[j]!;
      if (!candidate.substitutedFor && normalize(candidate.name) === rootName) {
        reverted = candidate;
        break;
      }
    }
    if (!reverted) continue;
    claimedSourceIds.add(mid.id);
    map.set(mid.id, reverted);
    for (let i = mIdx - 1; i >= 0; i -= 1) {
      const earlier = ordered[i]!;
      const matchesRootOrChain = (!earlier.substitutedFor && normalize(earlier.name) === rootName)
        || (Boolean(earlier.substitutedFor) && normalize(earlier.substitutedFor!) === rootName);
      if (matchesRootOrChain && isSwappedSource(earlier) && (!map.has(earlier.id) || map.get(earlier.id)?.name === mid.name)) {
        claimedSourceIds.add(earlier.id);
        map.set(earlier.id, reverted);
      }
    }
  }
  return map;
}

/** Sets skipped only because their exercise was swapped out for a replacement should not show as skipped work. */
export function nonSubstitutedWorkoutSets(workout: WorkoutSession): TrainingSet[] {
  const swappedMap = swappedOriginalExerciseMap(workout);
  if (!swappedMap.size) return workout.exercises.flatMap((exercise) => exercise.sets);
  return workout.exercises.flatMap((exercise) =>
    swappedMap.has(exercise.id)
      ? exercise.sets.filter((set) => !(set.skipped && !set.completed))
      : exercise.sets,
  );
}

/** The same counts for the workout header and the finish dialog. Skipped work is left out. */
export function workoutProgressCopy(workout: WorkoutSession): string {
  const allSets = nonSubstitutedWorkoutSets(workout);
  const sets = countableSets(workout);
  const activities = openActivities(workout);
  const segmented = activities.filter(activity => activity.segments?.length);
  const effortActivities = activities.filter(activity => !activity.segments?.length && activity.efforts?.length);
  const singles = activities.filter(activity => !activity.segments?.length && !activity.efforts?.length);
  const doneSingles = singles.filter(activity => activity.completed).length;
  const openRounds = singles
    .filter(activity => !activity.completed && (activity.roundsDone ?? 0) > 0)
    .map(activity => `${activity.name} ${activity.roundsDone} ${activity.roundsDone === 1 ? "round" : "rounds"}`);
  const piece = (done: number, total: number, singular: string, plural: string) => total ? `${done}/${total} ${total === 1 ? singular : plural}` : "";
  const partProgress = segmented.map(activity => {
    const counts = segmentCounts(activity.segments ?? []);
    return `${activity.name} ${piece(counts.done, counts.total, "interval", "intervals")}`;
  });
  // Named, so sled sets are never mistaken for the lifting sets beside them.
  const effortProgress = effortActivities.map(activity => `${activity.name} ${piece(activity.efforts!.filter(effort => effort.completed).length, activity.efforts!.length, "set", "sets")}`);
  const setPiece = sets.length || allSets.some(set => set.skipped && !set.completed) ? formatSetCountPiece(allSets) : "";
  const counts = [setPiece, ...effortProgress, piece(doneSingles, singles.length, "activity", "activities"), ...openRounds, ...partProgress].filter(Boolean);
  return counts.join(" · ");
}

/** Keep completed efforts visible even when their parent activity is unfinished. */
export function workoutCompletionSummary(workout: WorkoutSession): string {
  const progress = workoutProgressCopy(workout);
  const sets = countableSets(workout);
  const doneSets = sets.filter(set => set.completed && !set.skipped).length;
  const activities = openActivities(workout);
  const doneEfforts = activities
    .filter(activity => !activity.segments?.length && activity.efforts?.length)
    .flatMap(activity => activity.efforts ?? [])
    .filter(effort => effort.completed).length;
  const doneSingles = activities.filter(activity => !activity.segments?.length && !activity.efforts?.length && hasCompletedActivityWork(activity)).length;
  const doneSegments = activities
    .filter(activity => activity.segments?.length && hasCompletedActivityWork(activity))
    .reduce((sum, activity) => sum + segmentCounts(activity.segments ?? []).done, 0);
  const anyDone = doneSets > 0 || doneEfforts > 0 || doneSingles > 0 || doneSegments > 0;
  if (!anyDone) return "Nothing is marked complete yet.";
  return /done$/.test(progress) ? `${progress}.` : `${progress} complete.`;
}

/** Names used by more than one exercise in a workout, by canonical identity. Blank names and the "New exercise" placeholder are not counted. */
export const duplicateExerciseEntries = (workout: WorkoutSession, aliases: Record<string, string> = {}): Array<{ name: string; count: number }> => {
  const counts = new Map<string, { name: string; count: number }>();
  workout.exercises.forEach((exercise) => {
    const name = exercise.name.trim();
    if (!name) return;
    const identity = exerciseIdentity(name, aliases);
    if (identity === "new exercise") return;
    const entry = counts.get(identity);
    if (entry) entry.count += 1;
    else counts.set(identity, { name: canonicalExerciseName(name, aliases), count: 1 });
  });
  return [...counts.values()].filter((entry) => entry.count > 1);
};

export const duplicateExerciseNames = (workout: WorkoutSession, aliases: Record<string, string> = {}): string[] =>
  duplicateExerciseEntries(workout, aliases).map((entry) => entry.name);

export function hasGenuineTraining(workout: WorkoutSession) {
  return hasTrainingEvidence(workout);
}

/** Same completed-set rule as the workout header: skipped work is left out. F-6: when warm-ups and working sets coexist, count working sets separately. */
export function exerciseSetProgress(sets: Array<{ completed: boolean; skipped?: boolean; warmup?: boolean }>) {
  const countable = sets.filter(set => !set.skipped || set.completed);
  const hasWarmup = countable.some(set => Boolean(set.warmup));
  const working = countable.filter(set => !set.warmup);
  const target = hasWarmup && working.length > 0 ? working : countable;
  const done = target.filter(set => set.completed && !set.skipped).length;
  return {
    done,
    total: target.length,
    workingOnly: hasWarmup && working.length > 0,
    skippedOnly: sets.length > 0 && sets.every(set => Boolean(set.skipped) && !set.completed),
  };
}

/** Matches workoutProgressCopy setPiece format for card headers and summaries. */
export function exerciseProgressCopy(sets: Array<{ completed: boolean; skipped?: boolean; warmup?: boolean }>): string {
  if (!sets.length) return "";
  return formatSetCountPiece(sets);
}

/** History badge. An explicit skip stays Skipped; a missing flag stays unfinished, not skipped. */
export function activityHistoryLabel(activity: CardioEntry): string {
  if (activity.skipped) return "Skipped";
  if (activity.segments?.length) {
    const counts = segmentCounts(activity.segments);
    if (activity.completed && counts.unknown === 0 && counts.skipped === 0) return activity.completedAsPlanned ? "As prescribed" : "Completed";
    return `${counts.done} of ${activity.segments.length} intervals done`;
  }
  if (activity.completed) return activity.completedAsPlanned ? "As prescribed" : "Completed";
  if (hasCompletedActivityWork(activity)) return "Partly completed";
  return "Not completed";
}

const finiteEntered = (value: number | null | undefined) => typeof value === "number" && Number.isFinite(value);

export function effortHasTypedActual(effort: ActivityEffort) {
  return finiteEntered(effort.actualDistanceM) || finiteEntered(effort.actualDurationSec) || finiteEntered(effort.actualLoad) || finiteEntered(effort.actualLevel ?? null);
}

/** Activities the user typed results for but did not mark complete. Skipped and already complete activities are left out. */
export function unconfirmedActualActivities(workout: WorkoutSession) {
  return workout.cardio.filter((activity) => {
    if (activity.skipped) return false;
    if (activity.segments?.length) return activity.segments.some(segment => segment.status === "unknown" && segmentHasTypedActual(segment));
    if (activity.efforts?.length) return activity.efforts.some((effort) => !effort.completed && effortHasTypedActual(effort));
    if (activity.completed) return false;
    return finiteEntered(activity.actualDistanceKm) || finiteEntered(activity.actualDurationMin) || (activity.roundsDone ?? 0) > 0;
  });
}

export function unconfirmedActualKey(workout: WorkoutSession) {
  return unconfirmedActualActivities(workout).map((activity) => {
    const segments = (activity.segments ?? []).filter(segment => segment.status === "unknown" && segmentHasTypedActual(segment))
      .map(segment => `${segment.id}:${segment.actualDistanceM}:${segment.actualDurationSec}`).join(",");
    const efforts = (activity.efforts ?? []).filter((effort) => !effort.completed && effortHasTypedActual(effort))
      .map((effort) => `${effort.id}:${effort.actualDistanceM}:${effort.actualDurationSec}:${effort.actualLoad}:${effort.actualLevel ?? ""}`).join(",");
    return `${activity.id}:${activity.actualDistanceKm}:${activity.actualDurationMin}:${activity.roundsDone ?? 0}:${segments}:${efforts}`;
  }).join("|");
}

export function shouldPromptForUnconfirmedActuals(workout: WorkoutSession, acknowledgedKey: string | null) {
  const key = unconfirmedActualKey(workout);
  return key.length > 0 && key !== acknowledgedKey;
}

/** Mark the listed activities complete and use the planned totals only when no total was typed. */
export function markTypedActivitiesComplete(workout: WorkoutSession, ids: readonly string[], now = new Date().toISOString()): WorkoutSession {
  const chosen = new Set(ids);
  return {
    ...workout,
    cardio: workout.cardio.map((activity) => {
      if (!chosen.has(activity.id) || activity.skipped) return activity;
      if (activity.segments?.length) {
        const segments = activity.segments.map(segment => segment.status === "unknown" && segmentHasTypedActual(segment) ? preserveUneditedDualMetric({ ...segment, status: "modified" as const, updatedAt: now }) : segment);
        const completed = segments.every(segment => segment.status !== "unknown");
        return {
          ...activity,
          segments,
          completed,
          completedAsPlanned: false,
          updatedAt: now,
        };
      }
      if (activity.efforts?.length) {
        const efforts = activity.efforts.map((effort) => !effort.completed && effortHasTypedActual(effort) ? {
          ...effort,
          actualDistanceM: effort.actualDistanceM ?? effort.plannedDistanceM,
          actualDurationSec: effort.actualDurationSec ?? effort.plannedDurationSec,
          actualLoad: effort.actualLoad ?? effort.plannedLoad,
          ...(effort.plannedLevel != null ? { actualLevel: effort.actualLevel ?? effort.plannedLevel } : {}),
          completed: true,
          updatedAt: now,
        } : effort);
        return { ...activity, efforts, completed: efforts.length > 0 && efforts.every((effort) => effort.completed), completedAsPlanned: false, updatedAt: now };
      }
      return {
        ...activity,
        completed: true,
        completedAsPlanned: false,
        ...totalsWhenDone(activity),
        updatedAt: now,
      };
    }),
  };
}

/** True when an open drop set comes straight after this set, so any rest still counting down is out of date. */
export function dropSetFollows(exercise: Pick<ExerciseBlock, "sets">, completedSetId: string): boolean {
  const index = exercise.sets.findIndex((set) => set.id === completedSetId);
  const next = index >= 0 ? exercise.sets[index + 1] : undefined;
  return Boolean(next?.dropSet && !next.completed && !next.skipped);
}

/** Working sets by round: a drop set belongs to the set before it. */
export function supersetRounds(sets: readonly TrainingSet[]): TrainingSet[][] {
  const rounds: TrainingSet[][] = [];
  for (const set of sets) {
    if (set.warmup) continue;
    if (set.dropSet && rounds.length) rounds[rounds.length - 1].push(set);
    else rounds.push([set]);
  }
  return rounds;
}

/** Auto-start rest only when a working set finishes with open sets still remaining on this exercise (or after the final partner in a superset round). */
export function shouldAutoStartRestForSet(
  exercise: Pick<ExerciseBlock, "restSec" | "sets"> & { id?: string; supersetId?: string },
  completedSetId: string,
  supersetGroup?: ExerciseBlock[],
  before?: SwapRounds,
): boolean {
  const target = exercise.sets.find((set) => set.id === completedSetId);
  if (!target || target.warmup) return false;
  // A superset rests as long as its longest rest, so a 0 on one exercise does not cancel the other's.
  const paired = supersetGroup && supersetGroup.length >= 2 && exercise.supersetId;
  if (!(paired ? Math.max(exercise.restSec, ...supersetGroup.map((item) => item.restSec)) : exercise.restSec > 0 ? exercise.restSec : 0)) return false;
  if (paired) {
    if (dropSetFollows(exercise, completedSetId)) return false;
    const round = roundOfSet(exercise, completedSetId, before);
    if (round < 0) return false;
    // Defer auto-rest if any partner in the superset still has open work in this round.
    for (const partner of supersetGroup) {
      if (partner.id === exercise.id) continue;
      const theirs = setsOfRound(partner, round, before);
      if (theirs !== "before" && theirs?.some((set) => !set.completed && !set.skipped)) return false;
    }
    // Start rest only if at least one partner (or this exercise) still has an open working set in a later round.
    return supersetGroup.some((partner) =>
      partner.sets.some((set) => set.id !== completedSetId && !set.warmup && !set.completed && !set.skipped),
    );
  }
  // A drop set follows straight on, so no rest comes before it.
  if (dropSetFollows(exercise, completedSetId)) return false;
  return exercise.sets.some((set) => set.id !== completedSetId && !set.warmup && !set.completed && !set.skipped);
}
