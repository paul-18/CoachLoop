import { exerciseIdentity, describePerformedSet } from "./training-metrics";
import { localDate, type TrainingState } from "./training-types";

export function exerciseHistoryFor(state: TrainingState, seriesKey: string, today = localDate()) {
  const identity = seriesKey.split("|")[0];
  return state.workouts
    .filter((workout) => workout.status === "completed" && workout.date <= today)
    .flatMap((workout) => workout.exercises
      .filter((exercise) => exerciseIdentity(exercise.name, state.exerciseAliases) === identity)
      .map((exercise) => ({
        id: `${workout.id}:${exercise.id}`,
        date: workout.date,
        workoutName: workout.name,
        sets: exercise.sets.filter((set) => set.completed && !set.skipped).map(describePerformedSet),
      })))
    .filter((entry) => entry.sets.length > 0)
    .sort((a, b) => b.date.localeCompare(a.date));
}
