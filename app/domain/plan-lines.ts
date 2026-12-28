/** One readable line per exercise or activity in a plan: "3 × 8 · 135 lb · RPE 7–8". Says only what the plan says. */

import { effortLines } from "./activity-logging";
import { distanceText, inMetres, setTypeText } from "./completion";
import { formatMeasure } from "./training-metrics";
import type { CardioEntry, ExerciseBlock, TrainingSet } from "./training-types";

const loadText = (set: TrainingSet) => {
  if (set.weightMode === "assisted") return set.loadType === "unrecorded" || set.plannedWeight === 0 ? "" : set.plannedWeight === null ? "assisted" : `${set.plannedWeight} ${set.unit} assisted`;
  if (set.loadType === "bodyweight") return set.weightMode === "added" && set.plannedWeight ? `+${set.plannedWeight} ${set.unit}` : "";
  if (set.loadType === "unrecorded" || set.plannedWeight === null) return "";
  return `${set.weightMode === "added" ? "+" : ""}${set.plannedWeight} ${set.unit}${set.weightMode === "per_hand" ? " each" : ""}`;
};
/** What the next set asks for: "185 lb × 5". Empty when the plan does not say. With `typed`, numbers already filled in win over the plan. */
export const setTargetText = (plan: TrainingSet, typed = false) => {
  const set = typed ? { ...plan, plannedWeight: plan.actualWeight ?? plan.plannedWeight, plannedReps: plan.actualReps.trim() || plan.plannedReps } : plan;
  const reps = set.plannedReps.trim(), load = loadText(set);
  return load && reps ? `${load} × ${reps}` : load || (reps ? `${reps} ${/^\d+(?:[-–]\d+)?$/.test(reps) ? "reps" : ""}`.trim() : "");
};
const range = (values: number[]) => {
  const low = Math.min(...values), high = Math.max(...values);
  return low === high ? `${low}` : `${low}–${high}`;
};
const count = (value: number, word: string) => `${value} ${word}${value === 1 ? "" : "s"}`;

/** RPE or RIR for the whole exercise, only when every set has a plain number for it. */
const effortTarget = (sets: TrainingSet[]) => {
  for (const [label, key] of [["RPE", "plannedRpe"], ["RIR", "plannedRir"]] as const) {
    if (sets.every((set) => /^\d+(?:\.\d+)?$/.test(set[key].trim()))) return `${label} ${range(sets.map((set) => Number(set[key])))}`;
  }
  return "";
};

export function exercisePlanLine(exercise: Pick<ExerciseBlock, "sets">, { short = false } = {}): string {
  const working = exercise.sets.filter((set) => !set.warmup);
  const sets = working.length ? working : exercise.sets;
  if (!sets.length) return "No sets yet";
  const groups: Array<{ reps: string; load: string; count: number }> = [];
  for (const set of sets) {
    const reps = set.plannedReps.trim(), load = loadText(set), last = groups.at(-1);
    if (last && last.reps === reps && last.load === load) last.count += 1; else groups.push({ reps, load, count: 1 });
  }
  const groupText = (group: typeof groups[number]) => [group.reps ? `${group.count} × ${group.reps}` : count(group.count, "set"), group.load].filter(Boolean).join(" · ");
  let main: string;
  if (groups.length === 1 || (!short && groups.length === 2)) main = groups.map(groupText).join(", ");
  else {
    // Several different sets: the count, then the weight range when one unit and meaning covers them all.
    const comparable = sets.every((set) => loadText(set) && set.unit === sets[0].unit && set.weightMode === sets[0].weightMode && set.loadType === sets[0].loadType);
    const text = comparable ? loadText(sets[0]).replace(String(sets[0].plannedWeight), range(sets.map((set) => set.plannedWeight!))) : "";
    main = [count(sets.length, "set"), text].filter(Boolean).join(" · ");
  }
  if (short) return main;
  const warmups = exercise.sets.length - sets.length;
  const types = [...new Set(sets.map(setTypeText).filter(Boolean))].map((text) => text.toLowerCase());
  return [main, effortTarget(sets), warmups ? count(warmups, "warm-up") : "", ...types].filter(Boolean).join(" · ");
}

export function activityPlanLine(activity: CardioEntry, { short = false } = {}): string {
  const efforts = activity.efforts?.length ? effortLines(activity.efforts.map((effort) => ({ ...effort, completed: false })), activity.effortLoadUnit ?? "lb") : [];
  const moves = activity.mobilityMoves.filter((move) => move.name.trim()).length;
  const pieces = [
    efforts.length ? efforts.length > (short ? 1 : 2) ? count(activity.efforts!.length, "set") : efforts.join(", ") : "",
    // The sets already say how far; the total would only repeat them.
    activity.plannedDistanceKm && !activity.efforts?.some((effort) => effort.plannedDistanceM !== null) ? distanceText(activity.plannedDistanceKm, inMetres(activity.activityType)) : "",
    activity.plannedDurationMin ? `${formatMeasure(activity.plannedDurationMin)} min` : "",
    activity.segments?.length ? count(activity.segments.length, "interval") : "",
    moves ? count(moves, "move") : "",
    activity.ruckLoad !== null ? `${activity.ruckLoad} ${activity.ruckLoadUnit} pack` : "",
    !short || (!activity.plannedDistanceKm && !activity.plannedDurationMin) ? activity.intensity.trim() : "",
  ].filter(Boolean);
  return (short ? pieces.slice(0, 2) : pieces).join(" · ");
}

/** Keeps "135 lb" and "RPE 7–8" whole when a narrow phone wraps the line. Long free text still wraps. */
export const unbroken = (line: string) => line.split(" · ").map((part) => part.length > 28 ? part : part.split(", ").map((group) => group.replace(/ /g, "\u00a0").replace(/([-–])/g, "$1\u2060")).join(", ")).join(" · ");

/** What a day holds, by name: "Squat, Romanian Deadlift, Lunge +1". */
export function planNames(names: readonly string[], limit = 3): string {
  const shown = names.map((name) => name.trim()).filter(Boolean);
  return `${shown.slice(0, limit).join(", ")}${shown.length > limit ? ` +${shown.length - limit}` : ""}`;
}
