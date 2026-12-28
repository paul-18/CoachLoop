import { isRecordedWorkingSet, performedReps, performedWeight } from "./completion";
import { exerciseIdentity } from "./exercise-identity";
import { isPriorWorkout, newestFirst } from "./personal-records";
import { parseRepTarget } from "./rep-target";
import { convertWeight, hasAddedLoad, hasAssist, isHelpUnknown } from "./training-metrics";
import type { TrainingSet, TrainingState, Unit, WorkoutSession } from "./training-types";

export interface SinceLine { name: string; change: string; up: boolean; /** The day it is compared with. */ date: string }

/** One finished set as numbers. Help from a machine or band counts below zero, so less help is the heavier set. */
interface Done { family: string; load: number; unit: Unit; amount: number; timed: boolean; each: boolean }

function doneSet(set: TrainingSet): Done | null {
  if (!isRecordedWorkingSet(set)) return null;
  const weight = performedWeight(set), text = performedReps(set), result = parseRepTarget(text);
  if (!result || isHelpUnknown(set, weight)) return null;
  const added = hasAddedLoad(set, weight), helped = hasAssist(set, weight), body = set.loadType === "bodyweight" || added || helped;
  if (!body && (set.loadType !== "weighted" || !weight || weight <= 0)) return null;
  const timed = result.kind === "time";
  return {
    family: [body ? "body" : set.weightMode, timed ? "time" : "reps", result.perSide ? "side" : ""].join("|"),
    load: helped ? -weight : added || !body ? weight ?? 0 : 0,
    unit: set.unit,
    amount: result.low * (timed && /\d\s*m/i.test(text) ? 60 : 1),
    timed,
    each: !body && set.weightMode === "per_hand",
  };
}

/** Kilos and pounds never land on exactly the same number, so a mixed pair needs more room. */
const more = (now: Done, before: Done) => {
  const unit = now.load ? now.unit : before.unit;
  const by = convertWeight(now.load, now.unit, unit) - convertWeight(before.load, before.unit, unit);
  return Math.abs(by) < (now.unit === before.unit || !now.load || !before.load ? 0.01 : 0.5) ? 0 : by;
};
const best = (sets: readonly Done[]) => sets.reduce((top, set) => { const by = more(set, top); return by > 0 || (by === 0 && set.amount > top.amount) ? set : top; });
const total = (sets: readonly Done[]) => sets.reduce((sum, set) => sum + set.amount, 0);
const amountText = (amount: number, timed: boolean) => timed ? `+${amount} sec` : `+${amount} ${amount === 1 ? "rep" : "reps"}`;

/** What went up, "Same", or null when it was less: that is never pointed out. */
function change(now: readonly Done[], before: readonly Done[]): { text: string; up: boolean } | null {
  const top = best(now), last = best(before), by = more(top, last);
  if (by < 0) return null;
  if (by > 0) {
    const unit = top.load ? top.unit : last.unit, amount = `${Number(by.toFixed(1))} ${unit}`;
    if (last.load < 0) return { text: top.load < 0 ? `${amount} less help` : top.load > 0 ? `No help, +${Number(top.load.toFixed(2))} ${top.unit}` : "No help", up: true };
    return { text: `+${amount}${top.each ? " each" : ""}`, up: true };
  }
  if (top.amount !== last.amount) return top.amount > last.amount ? { text: amountText(top.amount - last.amount, top.timed), up: true } : null;
  const extra = total(now) - total(before);
  if (extra < 0) return null;
  if (!extra) return { text: "Same", up: false };
  const sets = now.length - before.length;
  return { text: sets > 0 ? `+${sets} ${sets === 1 ? "set" : "sets"}` : `${amountText(extra, top.timed)} in all`, up: true };
}

/** One line per exercise against the last time it was done, in the order of the workout. */
export function sinceLastTime(state: TrainingState, workout: WorkoutSession): SinceLine[] {
  const keyOf = (name: string) => exerciseIdentity(name, state.exerciseAliases);
  const setsOf = (item: WorkoutSession, key: string) => item.exercises.filter((exercise) => keyOf(exercise.name) === key).flatMap((exercise) => exercise.sets.flatMap((set) => doneSet(set) ?? []));
  const earlier = state.workouts.filter((item) => !item.isTemplate && isPriorWorkout(item, workout)).sort(newestFirst);
  const seen = new Set<string>();
  return workout.exercises.flatMap((exercise) => {
    const key = keyOf(exercise.name);
    if (!key || seen.has(key)) return [];
    seen.add(key);
    const now = setsOf(workout, key);
    if (!now.length) return [];
    const last = earlier.find((item) => setsOf(item, key).length);
    if (!last) return [];
    // Reps are only held against reps, and one dumbbell only against one dumbbell.
    const family = now[0]!.family, before = setsOf(last, key).filter((set) => set.family === family);
    const result = before.length ? change(now.filter((set) => set.family === family), before) : null;
    return result ? [{ name: exercise.name.trim(), change: result.text, up: result.up, date: last.date }] : [];
  });
}
