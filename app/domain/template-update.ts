import { isRecordedWorkingSet } from "./completion";
import { exerciseIdentity } from "./exercise-identity";
import { parseRepTarget } from "./rep-target";
import { convertWeight, performedReps, performedWeight } from "./training-metrics";
import { uid, type ExerciseBlock, type TrainingSet, type TrainingState, type WorkoutSession } from "./training-types";

/** One exercise of a template that was done heavier, or with more sets, than the template says. */
export interface TemplateChange { exerciseId: string; name: string; text: string; sets: TrainingSet[] }

const tidy = (weight: number) => Number(weight.toFixed(2));
const seconds = (text: string) => /\d\s*m/i.test(text) ? 60 : 1;

/** The reps, or time, the template asks for. Fewer reps with more weight is a different set, not a better one. */
function reachedTarget(planned: string, actual: string): boolean {
  const target = parseRepTarget(planned), result = parseRepTarget(actual);
  if (!target || target.kind === "amrap") return true;
  if (!result || result.kind !== target.kind || result.perSide !== target.perSide) return false;
  const inSeconds = target.kind === "time";
  return result.low * (inSeconds ? seconds(actual) : 1) >= target.low * (inSeconds ? seconds(planned) : 1);
}

/** Heavier than the template, or less help from a machine or band. */
function heavier(template: TrainingSet, done: TrainingSet): boolean {
  const before = template.plannedWeight, now = performedWeight(done);
  if (before === null || now === null || template.loadType !== done.loadType || template.weightMode !== done.weightMode || !reachedTarget(template.plannedReps, performedReps(done))) return false;
  const by = convertWeight(now, done.unit, template.unit) - before;
  // Kilos and pounds never land on exactly the same number.
  return (template.weightMode === "assisted" ? -by : by) > (done.unit === template.unit ? 0.01 : 0.5);
}

function changeOf(template: ExerciseBlock, done: ExerciseBlock, now: string): TemplateChange | null {
  const work = done.sets.filter(isRecordedWorkingSet), planned = template.sets.filter((set) => !set.warmup);
  if (!work.length || !planned.length) return null;
  const raised: Array<{ from: TrainingSet; to: TrainingSet }> = [];
  let index = 0;
  const sets = template.sets.map((set) => {
    if (set.warmup) return set;
    const result = work[index++];
    if (!result || !heavier(set, result)) return set;
    const to = { ...set, plannedWeight: performedWeight(result), unit: result.unit, updatedAt: now };
    raised.push({ from: set, to });
    return to;
  });
  const last = sets.filter((set) => !set.warmup).at(-1)!;
  const extra = work.slice(planned.length).filter((set) => set.loadType === last.loadType && set.weightMode === last.weightMode);
  for (const set of extra) {
    sets.push({
      ...last, id: uid("set"), plannedWeight: performedWeight(set) ?? last.plannedWeight, unit: set.unit,
      plannedReps: reachedTarget(last.plannedReps, performedReps(set)) ? last.plannedReps : performedReps(set),
      dropSet: set.dropSet, plannedDropSet: set.dropSet, failure: undefined, plannedFailure: undefined, updatedAt: now,
    });
  }
  if (!raised.length && !extra.length) return null;
  const pair = ({ from, to }: { from: TrainingSet; to: TrainingSet }) => `${tidy(from.plannedWeight!)}${from.unit === to.unit ? "" : ` ${from.unit}`} → ${tidy(to.plannedWeight!)} ${to.unit}${to.weightMode === "assisted" ? " help" : to.weightMode === "per_hand" ? " each" : ""}`;
  const pairs = [...new Set(raised.map(pair))], some = raised.length < planned.length;
  const weight = !raised.length ? "" : pairs.length === 1 ? `${pairs[0]}${some ? ` (${raised.length} of ${planned.length} sets)` : ""}` : `${raised.length} sets heavier`;
  return { exerciseId: template.id, name: template.name, sets, text: [weight, extra.length ? `${planned.length} → ${planned.length + extra.length} sets` : ""].filter(Boolean).join(", ") };
}

/** The template a finished workout was started from. A plan from an AI chat has none. */
export const templateOf = (state: Pick<TrainingState, "workouts">, workout: WorkoutSession) =>
  workout.templateId ? state.workouts.find((item) => item.id === workout.templateId && item.isTemplate && item.status === "planned" && !item.hyrox) : undefined;

/** What this workout did beyond its template. Less than planned is never listed. */
export function templateChanges(state: Pick<TrainingState, "workouts" | "exerciseAliases">, workout: WorkoutSession, now = new Date().toISOString()): TemplateChange[] {
  const template = templateOf(state, workout);
  if (!template || workout.status !== "completed") return [];
  const keyOf = (exercise: ExerciseBlock) => exerciseIdentity(exercise.name, state.exerciseAliases);
  return template.exercises.flatMap((exercise) => {
    const key = keyOf(exercise), same = template.exercises.filter((item) => keyOf(item) === key);
    const done = workout.exercises.filter((item) => keyOf(item) === key);
    // The same exercise twice is paired in order, and only when both have it equally often.
    if (!key || done.length !== same.length) return [];
    return changeOf(exercise, done[same.indexOf(exercise)]!, now) ?? [];
  });
}

/** Writes the ticked changes into the template as it is now. The finished workout is not touched. */
export function keepInTemplate(state: TrainingState, workoutId: string, exerciseIds: readonly string[], now = new Date().toISOString()): TrainingState {
  const workout = state.workouts.find((item) => item.id === workoutId), template = workout && templateOf(state, workout);
  if (!workout || !template) return state;
  const wanted = new Map(templateChanges(state, workout, now).filter((change) => exerciseIds.includes(change.exerciseId)).map((change) => [change.exerciseId, change.sets]));
  if (!wanted.size) return state;
  const next = { ...template, updatedAt: now, exercises: template.exercises.map((exercise) => wanted.has(exercise.id) ? { ...exercise, sets: wanted.get(exercise.id)!, updatedAt: now } : exercise) };
  return { ...state, workouts: state.workouts.map((item) => item.id === template.id ? next : item) };
}

/** Puts the old template back, unless it was changed again since. */
export function undoKeep(state: TrainingState, before: WorkoutSession, keptAt: string, now = new Date().toISOString()): TrainingState {
  if (!state.workouts.some((item) => item.id === before.id && item.updatedAt === keptAt)) return state;
  // Newer times, so a later import of a backup cannot bring the undone numbers back.
  const kept = state.workouts.find((item) => item.id === before.id)!;
  const restored = {
    ...before, updatedAt: now,
    exercises: before.exercises.map((exercise) => {
      const sets = kept.exercises.find((item) => item.id === exercise.id)?.sets ?? [];
      const gone = sets.filter((set) => !exercise.sets.some((old) => old.id === set.id)).map((set) => set.id);
      return { ...exercise, updatedAt: now, sets: exercise.sets.map((set) => ({ ...set, updatedAt: now })), ...(gone.length ? { deletedSetIds: [...new Set([...(exercise.deletedSetIds ?? []), ...gone])] } : {}) };
    }),
  };
  return { ...state, workouts: state.workouts.map((item) => item.id === before.id ? restored : item) };
}
