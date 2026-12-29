import { catalogItemKey, findCatalogMatch, type CatalogExercise } from "./exercise-catalog";
import { convertWeight, formatLoad, hasAssist, performedReps, performedWeight } from "./training-metrics";
import type { CardioEntry, ExerciseBlock, TrainingSet, TrainingState, WorkoutSession } from "./training-types";

const finished = (state: Pick<TrainingState, "workouts">) => state.workouts
  .filter((workout) => !workout.isTemplate && workout.status === "completed")
  .sort((a, b) => b.date.localeCompare(a.date) || (b.completedAt ?? "").localeCompare(a.completedAt ?? ""));

const doneSets = (exercise: ExerciseBlock) => exercise.sets.filter((set) => set.completed && !set.skipped && !set.warmup);

function heaviest(sets: TrainingSet[]): TrainingSet | undefined {
  const load = (set: TrainingSet) => convertWeight(performedWeight(set) ?? 0, set.unit, "lb") * (hasAssist(set, performedWeight(set)) ? -1 : 1);
  return sets.reduce<TrainingSet | undefined>((best, set) => !best || load(set) > load(best) + 0.01 ? set : best, undefined);
}

const repsText = (reps: string) => /[a-z]/i.test(reps) ? reps : `${reps} ${reps === "1" ? "rep" : "reps"}`;

function setText(set: TrainingSet): string {
  const reps = performedReps(set);
  const weight = performedWeight(set);
  if (set.loadType === "bodyweight" && !((set.weightMode === "added" || set.weightMode === "assisted") && weight)) {
    if (!reps) return "";
    return repsText(reps);
  }
  const load = formatLoad(set.loadType, weight, set.unit, set.weightMode).replace(/ total$/, "").replace(/^Bodyweight \+ /, "+");
  if (weight === null) return reps ? repsText(reps) : "";
  return reps ? `${load} × ${reps}` : load;
}

/** One key per exercise in the picker, whichever spelling was logged. */
function keyFinder(state: Pick<TrainingState, "customExercises" | "exerciseAliases">, catalog: readonly CatalogExercise[]) {
  const found = new Map<string, string>();
  return (name: string) => {
    let key = found.get(name);
    if (key === undefined) {
      const match = findCatalogMatch(name, catalog, state.customExercises ?? [], state.exerciseAliases);
      key = match ? catalogItemKey(match) : `b::${name.trim().toLowerCase().replace(/\s+/g, " ")}`;
      found.set(name, key);
    }
    return key;
  };
}

/** The heaviest set from the last time each exercise was done, in the words shown under its name. */
export function lastDoneByKey(state: Pick<TrainingState, "workouts" | "customExercises" | "exerciseAliases">, catalog: readonly CatalogExercise[]): Map<string, string> {
  const keyOf = keyFinder(state, catalog);
  const result = new Map<string, string>();
  for (const workout of finished(state)) for (const exercise of workout.exercises) {
    if (!exercise.name.trim()) continue;
    const key = keyOf(exercise.name);
    if (result.has(key)) continue;
    const best = heaviest(doneSets(exercise));
    if (best) result.set(key, setText(best));
  }
  return result;
}

/** The name you last logged for a library exercise, so adding it again carries on the same history. */
export function loggedNameFor(state: Pick<TrainingState, "workouts" | "customExercises" | "exerciseAliases">, catalog: readonly CatalogExercise[], item: CatalogExercise): string {
  const keyOf = keyFinder(state, catalog), wanted = catalogItemKey(item);
  for (const workout of finished(state)) for (const exercise of workout.exercises) {
    if (doneSets(exercise).length && keyOf(exercise.name) === wanted) return exercise.name.trim();
  }
  return item.name;
}

const LOOK_BACK = 40;

/** What is already in the workout being built, so it is not suggested again. */
export function workoutKeys(state: Pick<TrainingState, "customExercises" | "exerciseAliases">, catalog: readonly CatalogExercise[], current: Pick<WorkoutSession, "exercises"> | null): Set<string> {
  const keyOf = keyFinder(state, catalog);
  return new Set((current?.exercises ?? []).filter((exercise) => exercise.name.trim() && exercise.name !== "New exercise").map((exercise) => keyOf(exercise.name)));
}

/**
 * Exercises this person usually does in the same workout as what is already here.
 * It only counts their own finished workouts, and needs to have seen the pair at least twice.
 */
export function usuallyNextKeys(state: Pick<TrainingState, "workouts" | "customExercises" | "exerciseAliases">, catalog: readonly CatalogExercise[], current: Pick<WorkoutSession, "exercises"> | null, limit = 4): string[] {
  const keyOf = keyFinder(state, catalog);
  const here = workoutKeys(state, catalog, current);
  if (!here.size) return [];
  const seen = new Map<string, { score: number; times: number }>();
  for (const workout of finished(state).filter((item) => !item.hyrox).slice(0, LOOK_BACK)) {
    const keys = [...new Set(workout.exercises.filter((exercise) => exercise.name.trim() && doneSets(exercise).length).map((exercise) => keyOf(exercise.name)))];
    const shared = keys.filter((key) => here.has(key)).length;
    if (!shared) continue;
    for (const key of keys) {
      if (here.has(key)) continue;
      const entry = seen.get(key) ?? { score: 0, times: 0 };
      seen.set(key, { score: entry.score + shared, times: entry.times + 1 });
    }
  }
  return [...seen].filter(([, entry]) => entry.times >= 2).sort((a, b) => b[1].score - a[1].score).slice(0, limit).map(([key]) => key);
}

/** Activities this person logs most, most often first. */
export function usualActivityTypes(workouts: readonly WorkoutSession[], limit = 3): CardioEntry["activityType"][] {
  const counts = new Map<CardioEntry["activityType"], number>();
  for (const workout of workouts) {
    if (workout.isTemplate || workout.hyrox || workout.status !== "completed") continue;
    for (const activity of workout.cardio) if (activity.completed && activity.activityType !== "other") counts.set(activity.activityType, (counts.get(activity.activityType) ?? 0) + 1);
  }
  return [...counts].sort((a, b) => b[1] - a[1]).slice(0, limit).map(([type]) => type);
}
