import { isRecordedWorkingSet, performedReps, performedWeight } from "./completion";
import { exerciseIdentity } from "./exercise-identity";
import { formatLoad, hasAddedLoad } from "./training-metrics";
import { isUnnamedExercise } from "./training-workflow";
import { makeSet, type ExerciseBlock, type TrainingSet, type TrainingState, type Unit, type WorkoutSession } from "./training-types";

const loadText = (set: TrainingSet, weight: number | null) =>
  hasAddedLoad(set, weight) ? `+${weight} ${set.unit}` : weight === null || (set.loadType === "bodyweight" && !weight) ? "" : formatLoad(set.loadType, weight, set.unit, set.weightMode).replace(/ total$/, "");

/** "225 lb × 5, 5, 4 · 205 lb × 8": sets with the same weight share one line. */
export function setsLine(sets: readonly TrainingSet[]): string {
  const groups: Array<{ load: string; reps: string[] }> = [];
  for (const set of sets) {
    const load = loadText(set, performedWeight(set));
    const reps = performedReps(set) || "?";
    const last = groups.at(-1);
    if (last?.load === load) last.reps.push(reps); else groups.push({ load, reps: [reps] });
  }
  return groups.map(({ load, reps }) => {
    const text = reps.length > 1 && reps.every((value) => value === reps[0]) ? `${reps.length} × ${reps[0]}` : reps.join(", ");
    return !load ? text : reps.length > 1 && text.includes("×") ? `${load} · ${text}` : `${load} × ${text}`;
  }).join(" · ");
}

export type SetsToCopy = { from: string; label: string; sets: Array<{ reps: string; weight: number | null; like: TrainingSet | null }> };

const untouched = (set: TrainingSet) => !set.completed && !set.skipped && !set.warmup && !set.actualReps.trim() && set.actualWeight === null && !set.notes.trim();
/** Just added: nothing typed, nothing planned. */
export const isFreshExercise = (exercise: ExerciseBlock) => exercise.sets.every((set) => untouched(set) && !set.plannedReps.trim() && set.plannedWeight === null);

/** A workout nothing has been put into yet: the one empty exercise a blank workout starts with. */
export function isUntouchedWorkout(workout: WorkoutSession): boolean {
  const only = !workout.completedAt && workout.cardio.length === 0 && workout.exercises.length === 1 ? workout.exercises[0]! : null;
  return Boolean(only && isUnnamedExercise(only.name) && !only.notes.trim() && !only.coachNotes.trim() && only.sets.every((set) => !set.completed && !set.skipped) && isFreshExercise(only));
}

const repsLabel = (reps: readonly string[]) => reps.every((value) => value === reps[0]) ? `${reps.length} × ${reps[0]}` : reps.join(", ");

/** What a newly added exercise can start from: the last time you did it, or the exercise above it. */
export function setsToCopy(state: Pick<TrainingState, "workouts" | "exerciseAliases">, workout: WorkoutSession, exercise: ExerciseBlock): SetsToCopy[] {
  if (!isFreshExercise(exercise)) return [];
  const choices: SetsToCopy[] = [];
  const identity = exerciseIdentity(exercise.name, state.exerciseAliases);
  if (identity) {
    const before = state.workouts
      .filter((item) => item.status === "completed" && item.id !== workout.id && item.date <= workout.date)
      .sort((a, b) => b.date.localeCompare(a.date) || (b.completedAt ?? "").localeCompare(a.completedAt ?? ""));
    for (const item of before) {
      const done = item.exercises.filter((other) => exerciseIdentity(other.name, state.exerciseAliases) === identity).flatMap((other) => other.sets.filter(isRecordedWorkingSet)).filter((set) => performedReps(set).trim());
      if (!done.length) continue;
      choices.push({ from: "Last time", label: setsLine(done), sets: done.map((set) => ({ reps: performedReps(set), weight: performedWeight(set), like: set })) });
      break;
    }
  }
  const at = workout.blockOrder.findIndex((block) => block.type === "exercise" && block.id === exercise.id);
  const above = workout.blockOrder.slice(0, Math.max(0, at)).filter((block) => block.type === "exercise").map((block) => workout.exercises.find((other) => other.id === block.id)).filter((other) => other !== undefined).at(-1);
  if (above) {
    const reps = above.sets.filter((set) => !set.warmup && !set.skipped).map((set) => (set.completed ? performedReps(set) : set.plannedReps || set.actualReps).trim()).filter(Boolean);
    // The weight belongs to the other exercise, so only sets and reps come along.
    if (reps.length) choices.push({ from: `Same as ${above.name}`, label: repsLabel(reps), sets: reps.map((value) => ({ reps: value, weight: null, like: null })) });
  }
  return choices;
}

/** The copied numbers are a plan, shown in grey until each set is done. */
export function withCopiedSets(exercise: ExerciseBlock, copied: SetsToCopy, unit: Unit, now = new Date().toISOString()): ExerciseBlock {
  const own = exercise.sets.find((set) => !set.warmup);
  const removed = exercise.sets.filter(untouched).map((set) => set.id);
  return {
    ...exercise,
    updatedAt: now,
    deletedSetIds: removed.length ? [...(exercise.deletedSetIds ?? []), ...removed] : exercise.deletedSetIds,
    sets: [...exercise.sets.filter((set) => !untouched(set)), ...copied.sets.map(({ reps, weight, like }) => {
      const base = like ?? own;
      return makeSet(base?.unit ?? unit, { plannedReps: reps, plannedWeight: weight, ...(base ? { loadType: base.loadType, weightMode: base.weightMode } : {}) });
    })],
  };
}
