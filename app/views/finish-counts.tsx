import { hasCompletedActivityWork, nonSubstitutedWorkoutSets } from "../domain/completion";
import type { WorkoutSession } from "../domain/training-types";

/** The three numbers worth a look before saving. The full sentence is still read out by screen readers. */
export function FinishCounts({ workout, unfinished }: { workout: WorkoutSession; unfinished: number }) {
  const sets = workout.exercises.flatMap((exercise) => exercise.sets);
  const working = sets.filter((set) => set.completed && !set.warmup).length;
  const activities = workout.cardio.filter((item) => !item.skipped && hasCompletedActivityWork(item)).length;
  // Sets left behind by a swap were replaced, not skipped.
  const skipped = nonSubstitutedWorkoutSets(workout).filter((set) => set.skipped && !set.completed).length + workout.cardio.filter((item) => item.skipped).length;
  const items = [
    ...(sets.length ? [[working, working === 1 ? "set" : "sets"]] : []),
    ...(workout.cardio.length ? [[activities, activities === 1 ? "activity" : "activities"]] : []),
    ...(skipped ? [[skipped, "skipped"]] : []),
    [unfinished, "not done"],
  ] as Array<[number, string]>;
  return <dl className="finish-counts" aria-hidden="true">{items.map(([count, label]) => <div key={label} className={label === "not done" && count ? "is-open" : ""}><dt>{label}</dt><dd>{count}</dd></div>)}</dl>;
}
