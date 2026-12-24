import { buildWorkoutItemFromCatalog, type CatalogExercise } from "./exercise-catalog";
import { makeWorkout, type ExerciseTrackingType, type Unit, type WorkoutSession } from "./training-types";

type FirstExercise = { name: string; slug: string; tracking: ExerciseTrackingType; reps: string };
export type FirstWorkout = { id: string; name: string; note: string; exercises: FirstExercise[] };

/** Three short workouts for someone who has never logged one. Weights are left empty: the app does not know them. */
export const FIRST_WORKOUTS: FirstWorkout[] = [
  { id: "full-body", name: "Full body", note: "Squat, bench press, pulldown", exercises: [
    { name: "Barbell Back Squat", slug: "back-squat", tracking: "weight_reps", reps: "8" },
    { name: "Barbell Bench Press", slug: "bench-press", tracking: "weight_reps", reps: "8" },
    { name: "Lat Pulldown", slug: "lat-pulldown", tracking: "weight_reps", reps: "10" },
  ] },
  { id: "no-equipment", name: "No equipment", note: "Push-up, squat, plank", exercises: [
    { name: "Push-Up", slug: "push-up", tracking: "bodyweight_optional_load", reps: "8" },
    { name: "Bodyweight Squat", slug: "bodyweight-squat", tracking: "bodyweight_optional_load", reps: "12" },
    { name: "Plank", slug: "plank", tracking: "bodyweight_optional_load_time", reps: "30 sec" },
  ] },
  { id: "dumbbells", name: "Dumbbells only", note: "Press, row, goblet squat", exercises: [
    { name: "Flat Dumbbell Bench Press", slug: "dumbbell-bench-press", tracking: "weight_reps", reps: "10" },
    { name: "Single-Arm Dumbbell Row", slug: "dumbbell-row", tracking: "weight_reps", reps: "10 each side" },
    { name: "Dumbbell Goblet Squat", slug: "goblet-squat", tracking: "weight_reps", reps: "10" },
  ] },
];

export function makeFirstWorkout(plan: FirstWorkout, unit: Unit, restSec: number): WorkoutSession {
  const exercises = plan.exercises.flatMap((item) => {
    const entry: CatalogExercise = { id: item.slug, slug: item.slug, name: item.name, category: "", svg: `svgs/${item.slug}.svg`, trackingType: item.tracking, aliases: [] };
    const built = buildWorkoutItemFromCatalog(entry, unit, restSec);
    if (built.kind !== "exercise") return [];
    // A goblet squat is one dumbbell held in both hands.
    const whole = item.slug === "goblet-squat";
    return [{ ...built.exercise, sets: built.exercise.sets.map((set) => ({ ...set, plannedReps: item.reps, ...(whole ? { weightMode: "total" as const } : {}) })) }];
  });
  return { ...makeWorkout(unit, restSec, plan.name), exercises, blockOrder: exercises.map((exercise) => ({ type: "exercise" as const, id: exercise.id })) };
}
