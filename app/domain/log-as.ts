import { isAssistedName } from "./training-metrics";
import { parseRepTarget } from "./rep-target";
import { normalizedBlockOrder } from "./block-order";
import { activityLoggingStyle } from "./activity-logging";
import { normalizeExerciseLookup } from "./exercise-catalog";
import { makeCardio, makeExercise, makeSet, uid, type CardioEntry, type CustomExerciseEntry, type ExerciseBlock, type TrainingSet, type WorkoutSession } from "./training-types";

/** The ways any exercise can be written down. The values are tracking types (and "tick"), so a choice is kept like one of your own exercises. */
export const LOG_AS = [
  { value: "weight_reps", label: "Weight and reps", example: "135 lb × 8" },
  { value: "bodyweight_optional_load", label: "Bodyweight reps", example: "12 reps" },
  { value: "bodyweight_optional_load_time", label: "Hold for time", example: "45 sec, with a timer" },
  { value: "weight_distance_time", label: "Distance and load", example: "20 m, 90 lb, 15 sec, like a sled or carry" },
  { value: "distance_time", label: "Time and distance", example: "5 km in 28 min" },
  { value: "time", label: "Time only", example: "20 min, like stretching or a sport" },
  { value: "tick", label: "Just tick it off", example: "Done or not done, no numbers" },
] as const;
export type LogAs = (typeof LOG_AS)[number]["value"];

const HOLD_NAME = /\b(?:(?:dead|active|passive|scap(?:ular)?|towel|bar|flexed[- ]arm|bent[- ]arm)[- ]?hangs?|planks?|wall[- ]?sits?|hollow(?: body)? holds?|l[- ]sits?|superman holds?|isometric holds?|iso holds?)$/i;
/** A hang, plank or wall sit by name. "Plank row" and "Hanging leg raise" are counted in reps. */
export const isHoldName = (name: string) => HOLD_NAME.test(name.replace(/\([^)]*\)/g, " ").replace(/\s+/g, " ").trim());

const loggedSet = (set: TrainingSet) => set.completed || Boolean(set.actualReps.trim()) || set.actualWeight !== null;
const isTime = (reps: string) => parseRepTarget(reps)?.kind === "time";
/** "30" or "20-30" under a hold means seconds. A very small number is more likely a count, so it is not turned into one second. */
const asSeconds = (reps: string) => {
  const target = parseRepTarget(reps);
  return target?.kind === "reps" && target.low >= 5 ? `${target.low}${target.high > target.low ? `-${target.high}` : ""} sec${target.perSide ? "/side" : ""}` : null;
};

const ACTIVITY_WAYS: ReadonlySet<LogAs> = new Set(["distance_time", "time", "tick"]);
export const activityLogAs = (activity: CardioEntry, own?: CustomExerciseEntry["trackingType"]): LogAs | null =>
  activity.tickOnly ? "tick" : activityLoggingStyle(activity) === "efforts" ? "weight_distance_time" : activity.activityType === "other" ? own === "time" && activity.actualDistanceKm === null && activity.plannedDistanceKm === null ? "time" : "distance_time" : null;
/** A plan whose boxes go away is kept as words, never dropped. */
const plannedWords = (sets: TrainingSet[]) => {
  const lines = sets.filter((set) => set.plannedReps.trim() || set.plannedWeight).map((set) => [set.plannedWeight ? `${set.plannedWeight} ${set.unit}` : "", set.plannedReps.trim()].filter(Boolean).join(" × "));
  return lines.length ? `Planned: ${lines.join(", ")}` : "";
};
const joined = (...lines: string[]) => lines.filter((line) => line.trim()).join("\n");
export const exerciseLogAs = (exercise: ExerciseBlock, timed: boolean): LogAs =>
  timed ? "bodyweight_optional_load_time" : exercise.sets.length > 0 && exercise.sets.every((set) => set.loadType === "bodyweight") ? "bodyweight_optional_load" : "weight_reps";

/** The same exercise, written down another way. Null when something already logged would be lost or change its meaning. */
function exerciseAs(exercise: ExerciseBlock, to: LogAs, now: string): ExerciseBlock | CardioEntry | null {
  const logged = exercise.sets.filter(loggedSet);
  if (ACTIVITY_WAYS.has(to)) {
    if (logged.length || exercise.sets.some((set) => set.notes.trim())) return null;
    return { ...makeCardio("other", exercise.name), loggingStyle: "single", ...(to === "tick" ? { tickOnly: true } : {}), notes: exercise.notes, coachNotes: joined(exercise.coachNotes, plannedWords(exercise.sets)), updatedAt: now };
  }
  if (to === "weight_distance_time") {
    if (logged.length || exercise.sets.some((set) => set.notes.trim())) return null;
    const unit = exercise.sets[0]?.unit ?? "lb";
    return {
      ...makeCardio("force", exercise.name), loggingStyle: "efforts", effortLoadUnit: unit, ruckLoadUnit: unit, effortRestSec: exercise.restSec, notes: exercise.notes, coachNotes: exercise.coachNotes, updatedAt: now,
      efforts: exercise.sets.map((set) => {
        const target = parseRepTarget(set.plannedReps);
        const seconds = target?.kind === "time" && target.low === target.high ? target.low * (/\d\s*m/i.test(set.plannedReps) ? 60 : 1) : null;
        return { id: uid("effort"), plannedDistanceM: null, actualDistanceM: null, plannedDurationSec: seconds, actualDurationSec: null, plannedLoad: set.weightMode === "assisted" ? null : set.plannedWeight, actualLoad: null, completed: false };
      }),
    };
  }
  const hold = to === "bodyweight_optional_load_time";
  if (logged.some((set) => set.actualReps.trim() && isTime(set.actualReps) !== hold)) return null;
  return { ...exercise, updatedAt: now, sets: exercise.sets.map((set) => {
    if (loggedSet(set)) return set;
    const plannedReps = hold ? isTime(set.plannedReps) ? set.plannedReps : asSeconds(set.plannedReps) ?? "" : isTime(set.plannedReps) ? "" : set.plannedReps;
    const weighted = to === "weight_reps" && !isAssistedName(exercise.name);
    return {
      ...set, plannedReps, updatedAt: now,
      loadType: weighted ? "weighted" as const : "bodyweight" as const,
      weightMode: set.weightMode === "assisted" ? set.weightMode : weighted ? set.weightMode === "added" ? "total" as const : set.weightMode : "added" as const,
    };
  }) };
}

function activityAs(activity: CardioEntry, to: LogAs, now: string): ExerciseBlock | CardioEntry | null {
  const efforts = activity.efforts ?? [], hold = to === "bodyweight_optional_load_time";
  if (activity.segments?.length || activity.mobilityMoves.length || activity.externalSourceId) return null;
  if (activity.actualDurationMin !== null || activity.actualDistanceKm !== null || activity.averageHr !== null || activity.effort.trim()) return null;
  if (ACTIVITY_WAYS.has(to) || to === "weight_distance_time") {
    // Only an empty activity changes its boxes, so no time, distance or tick can disappear.
    if (activity.completed || activity.ruckLoad !== null || efforts.some((effort) => effort.completed || effort.actualDistanceM !== null || effort.actualDurationSec !== null || effort.actualLoad !== null || effort.actualLevel != null)) return null;
    const base: CardioEntry = { ...activity, activityType: "other", loggingStyle: "single", efforts: [], deletedEffortIds: [...(activity.deletedEffortIds ?? []), ...efforts.map((effort) => effort.id)], updatedAt: now };
    delete base.tickOnly;
    if (to === "weight_distance_time") {
      if (efforts.length) return { ...activity, tickOnly: false, loggingStyle: "efforts", updatedAt: now };
      return { ...base, activityType: "force", loggingStyle: "efforts", plannedDurationMin: null, plannedDistanceKm: null, efforts: [{
        id: uid("effort"), plannedDistanceM: activity.plannedDistanceKm === null ? null : Math.round(activity.plannedDistanceKm * 1000), actualDistanceM: null,
        plannedDurationSec: activity.plannedDurationMin === null ? null : Math.round(activity.plannedDurationMin * 60), actualDurationSec: null, plannedLoad: null, actualLoad: null, completed: false,
      }] };
    }
    const rows = efforts.map((effort) => [effort.plannedDistanceM ? `${effort.plannedDistanceM} m` : "", effort.plannedLoad ? `${effort.plannedLoad} ${activity.effortLoadUnit ?? "lb"}` : "", effort.plannedDurationSec ? `${effort.plannedDurationSec} sec` : ""].filter(Boolean).join(", ")).filter(Boolean);
    const distance = to !== "distance_time" && activity.plannedDistanceKm !== null ? `Planned: ${activity.plannedDistanceKm} km` : "";
    return { ...base, ...(to === "tick" ? { tickOnly: true } : {}), ...(distance ? { plannedDistanceKm: null } : {}), coachNotes: joined(activity.coachNotes, rows.length ? `Planned: ${rows.join("; ")}` : "", distance) };
  }
  const logged = efforts.filter((effort) => effort.completed || effort.actualDistanceM !== null || effort.actualDurationSec !== null || effort.actualLoad !== null || effort.actualLevel != null);
  if (logged.length ? logged.some((effort) => !hold || effort.actualDistanceM !== null || effort.actualLevel != null || !effort.actualDurationSec || !Number.isInteger(effort.actualDurationSec)) : activity.completed) return null;
  const unit = activity.effortLoadUnit ?? "lb";
  const time = (seconds: number | null) => hold && seconds && seconds >= 1 ? `${Math.round(seconds)} sec` : "";
  const loadType = to === "weight_reps" ? "weighted" as const : "bodyweight" as const, weightMode = to === "weight_reps" ? "total" as const : "added" as const;
  const sets = efforts.length
    ? efforts.map((effort) => makeSet(unit, {
      plannedReps: time(effort.plannedDurationSec), actualReps: time(effort.actualDurationSec), plannedWeight: effort.plannedLoad || null, actualWeight: effort.actualLoad || null,
      loadType, weightMode, completed: effort.completed, updatedAt: now,
    }))
    : [makeSet(unit, { plannedReps: time(activity.plannedDurationMin === null ? null : activity.plannedDurationMin * 60), loadType, weightMode, updatedAt: now })];
  return { ...makeExercise(unit, activity.effortRestSec || 60, activity.name), notes: activity.notes, coachNotes: activity.coachNotes, sets, updatedAt: now };
}

const isActivity = (block: ExerciseBlock | CardioEntry): block is CardioEntry => "activityType" in block;

/** Changes one exercise of a workout, in its own place. Null when it cannot be done without losing a result. */
export function withLogAs(workout: WorkoutSession, blockId: string, to: LogAs, now = new Date().toISOString()): WorkoutSession | null {
  const before = workout.exercises.find((item) => item.id === blockId) ?? workout.cardio.find((item) => item.id === blockId);
  if (!before || ("supersetId" in before && before.supersetId && (to === "weight_distance_time" || ACTIVITY_WAYS.has(to)))) return null;
  const after = isActivity(before) ? activityAs(before, to, now) : exerciseAs(before, to, now);
  if (!after) return null;
  if (isActivity(after) && after.id === before.id) return { ...workout, updatedAt: now, cardio: workout.cardio.map((item) => item.id === blockId ? after : item) };
  if (after.id === before.id) return { ...workout, updatedAt: now, exercises: workout.exercises.map((item) => item.id === blockId ? after as ExerciseBlock : item) };
  // A new kind of block gets a new id, and the old one is marked as gone so a merge cannot bring it back.
  const blockOrder = normalizedBlockOrder(workout).map((item) => item.id === blockId ? { type: isActivity(after) ? "activity" as const : "exercise" as const, id: after.id } : item);
  return isActivity(after)
    ? { ...workout, updatedAt: now, blockOrder, deletedExerciseIds: [...(workout.deletedExerciseIds ?? []), blockId], exercises: workout.exercises.filter((item) => item.id !== blockId), cardio: [...workout.cardio, after] }
    : { ...workout, updatedAt: now, blockOrder, deletedActivityIds: [...(workout.deletedActivityIds ?? []), blockId], cardio: workout.cardio.filter((item) => item.id !== blockId), exercises: [...workout.exercises, after as ExerciseBlock] };
}

const ownEntry = (name: string, custom: readonly CustomExerciseEntry[] = []) => custom.find((entry) => !entry.deletedAt && normalizeExerciseLookup(entry.name) === normalizeExerciseLookup(name));

/** Your choice, kept as one of your own exercises so it survives backups and merges. */
export function rememberLogAs(name: string, to: LogAs, custom: readonly CustomExerciseEntry[] | undefined, picture: { category: string; svg: string } | null, now = new Date().toISOString()): CustomExerciseEntry {
  const same = ownEntry(name, custom);
  const way = ACTIVITY_WAYS.has(to), category = same?.category ?? picture?.category ?? "";
  const svgSlug = same?.svgSlug || picture?.svg.replace(/^svgs\//, "").replace(/\.svg$/i, "") || null;
  const entry: CustomExerciseEntry = { ...same, id: same?.id ?? uid("cex"), name: same?.name ?? name.trim(), category: way ? "Activity" : category && category !== "Activity" ? category : "Your own", trackingType: to === "tick" ? "time" : to, svgSlug, updatedAt: now };
  if (to === "tick") entry.tickOnly = true; else delete entry.tickOnly;
  return entry;
}

/** A pasted plan, shown the way you chose before. A hang or plank written as distance rows becomes a timed hold, unless you chose otherwise. */
export function withRememberedLogAs(workout: WorkoutSession, custom: readonly CustomExerciseEntry[] | undefined): WorkoutSession {
  let next = workout;
  const notes: string[] = [];
  const wanted = (name: string): LogAs | null => {
    const own = ownEntry(name, custom);
    if (own) return own.tickOnly ? "tick" : own.trackingType === "bodyweight_reps" ? "bodyweight_optional_load" : own.trackingType;
    return isHoldName(name) ? "bodyweight_optional_load_time" : null;
  };
  for (const activity of workout.cardio) {
    if (wanted(activity.name) !== "bodyweight_optional_load_time" || !activity.efforts?.length) continue;
    // A planned distance or level is a real instruction: it is never dropped without asking.
    if (activity.efforts.some((effort) => effort.plannedDistanceM || effort.plannedLevel != null || !effort.plannedDurationSec)) continue;
    const changed = withLogAs(next, activity.id, "bodyweight_optional_load_time");
    if (!changed) continue;
    next = changed;
    notes.push(`“${activity.name}” is read as a timed hold, not as distance rows.`);
  }
  for (const exercise of workout.exercises) {
    const to = wanted(exercise.name);
    if (to === "bodyweight_optional_load_time" && exercise.sets.some((set) => asSeconds(set.plannedReps))) {
      next = { ...next, exercises: next.exercises.map((item) => item.id === exercise.id ? { ...item, sets: item.sets.map((set) => ({ ...set, plannedReps: asSeconds(set.plannedReps) ?? set.plannedReps })) } : item) };
      notes.push(`“${exercise.name}” is read as a timed hold, so its numbers are seconds.`);
    } else if (to === "weight_distance_time" || (to && ACTIVITY_WAYS.has(to))) {
      const changed = withLogAs(next, exercise.id, to);
      if (changed) { next = changed; notes.push(`“${exercise.name}” is read as ${to === "tick" ? "something to tick off" : LOG_AS.find((choice) => choice.value === to)!.label.toLowerCase()}, as you chose before.`); }
    }
  }
  return notes.length ? { ...next, importWarnings: [...(next.importWarnings ?? []), ...notes] } : workout;
}
