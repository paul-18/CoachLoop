import { distanceText, hasCompletedActivityWork, hasDoneWork, inMetres, isRecordedWorkingSet, performedDistance, performedDuration, performedWeight } from "./completion";
import { isCrossfit } from "./crossfit";
import { canonicalExerciseName, exerciseIdentity } from "./exercise-identity";
import { convertWeight, isPrimaryStrengthExercise } from "./training-metrics";
import { makeCardio, type CardioEntry, type TrainingState, type WorkoutSession } from "./training-types";

export interface YearCard { year: number; /** The year is not nearly over yet. */ soFar: boolean; tiles: Array<{ value: string; label: string }>; rows: Array<{ label: string; value: string }> }

const trained = (workout: WorkoutSession, today: string) => workout.status === "completed" && !workout.isTemplate && workout.date <= today && hasDoneWork(workout);
/** The days with training, the same ones on the year map and on the card. */
export const trainingDates = (workouts: readonly WorkoutSession[], today: string) => new Set(workouts.filter((workout) => trained(workout, today)).map((workout) => workout.date));

const LONGEST: ReadonlyArray<readonly [CardioEntry["activityType"], string]> = [["run", "Longest run"], ["bike", "Longest ride"], ["hike", "Longest hike"], ["ruck", "Longest ruck"], ["walk", "Longest walk"], ["swim", "Longest swim"], ["row", "Longest row"]];
const count = (value: number, word: string) => `${value.toLocaleString()} ${word}${value === 1 ? "" : "s"}`;
/** Only good round numbers belong on a card: 214 km, 12.4 km. */
const kilometres = (km: number) => km >= 100 ? `${Math.round(km).toLocaleString()} km` : `${Number(km.toFixed(1))} km`;

/** One year in a few numbers, only from what was really done. Null for a year without training. */
export function yearCard(state: TrainingState, year: number, today: string): YearCard | null {
  const workouts = state.workouts.filter((workout) => workout.date.startsWith(`${year}-`) && trained(workout, today));
  if (!workouts.length) return null;
  const unit = state.settings.defaultUnit;
  const dates = new Set(workouts.map((workout) => workout.date));
  const months = Array.from({ length: 12 }, () => 0);
  for (const date of dates) months[Number(date.slice(5, 7)) - 1]! += 1;

  const often = new Map<string, { name: string; times: number }>();
  const farthest = new Map<string, number>();
  let sets = 0, runKm = 0, minutes = 0;
  let heaviest: { name: string; weight: number; text: string; main: boolean } | null = null;
  for (const workout of workouts) {
    const here = new Map<string, string>();
    for (const exercise of workout.exercises) {
      const done = exercise.sets.filter(isRecordedWorkingSet);
      if (!done.length || !exercise.name.trim()) continue;
      sets += done.length;
      const name = canonicalExerciseName(exercise.name, state.exerciseAliases);
      here.set(`e:${exerciseIdentity(exercise.name, state.exerciseAliases)}`, name);
      const main = isPrimaryStrengthExercise(name);
      for (const set of done) {
        const load = performedWeight(set);
        if (set.loadType !== "weighted" || set.weightMode !== "total" || !load) continue;
        const weight = convertWeight(load, set.unit, unit);
        // A barbell lift says more than the biggest number on a machine.
        if (!heaviest || Number(main) > Number(heaviest.main) || (main === heaviest.main && weight > heaviest.weight + 0.01)) heaviest = { name, weight, text: `${Number(load.toFixed(2)).toLocaleString()} ${set.unit}`, main };
      }
    }
    for (const activity of workout.cardio) {
      if (!hasCompletedActivityWork(activity)) continue;
      const type = activity.activityType, km = performedDistance(activity) ?? 0;
      const name = isCrossfit(activity) ? "CrossFit" : type === "other" ? activity.name.trim() || makeCardio(type).name : makeCardio(type).name;
      here.set(`a:${name.toLowerCase()}`, name);
      minutes += performedDuration(activity) ?? 0;
      if (type === "run") runKm += km;
      if (km > 0) farthest.set(type, Math.max(farthest.get(type) ?? 0, km));
    }
    if (workout.hyrox) here.set("hyrox", "HYROX");
    for (const [key, name] of here) often.set(key, { name: often.get(key)?.name ?? name, times: (often.get(key)?.times ?? 0) + 1 });
  }

  const tiles = [{ value: dates.size.toLocaleString(), label: dates.size === 1 ? "training day" : "training days" }];
  if (sets) tiles.push({ value: sets.toLocaleString(), label: sets === 1 ? "set" : "sets" });
  if (runKm >= 1) tiles.push({ value: kilometres(runKm), label: "run" });
  const hours = Math.round(minutes / 60);
  if (tiles.length < 3 && hours >= 1) tiles.push({ value: hours.toLocaleString(), label: hours === 1 ? "hour of activity" : "hours of activity" });
  if (tiles.length < 2) tiles.push({ value: workouts.length.toLocaleString(), label: workouts.length === 1 ? "workout" : "workouts" });

  const rows: YearCard["rows"] = [];
  const top = Math.max(...months);
  if (months.filter(Boolean).length > 1) rows.push({ label: "Best month", value: `${new Date(year, months.indexOf(top), 1).toLocaleDateString(undefined, { month: "long" })}, ${count(top, "day")}` });
  if (heaviest) rows.push({ label: `Heaviest ${heaviest.name}`, value: heaviest.text });
  const far = LONGEST.find(([type]) => farthest.has(type));
  if (far) { const km = farthest.get(far[0])!; rows.push({ label: far[1], value: inMetres(far[0]) || km < 1 ? distanceText(km, true) : `${Number(km.toFixed(1))} km` }); }
  const most = [...often.values()].reduce((best, item) => item.times > best.times ? item : best, { name: "", times: 0 });
  if (most.times > 1) rows.push({ label: "Most done", value: `${most.name}, ${most.times} times` });
  return { year, soFar: today.startsWith(`${year}-`) && today.slice(5) < "12-01", tiles, rows };
}
