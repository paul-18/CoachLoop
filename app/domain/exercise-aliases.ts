import { canonicalExerciseName, exerciseKey, foldedName } from "./exercise-identity";
import { isRecordedWorkingSet } from "./completion";
import type { TrainingState } from "./training-types";

export interface LoggedName { key: string; name: string; workouts: number; sets: number; }

/** Every spelling used in finished workouts, before any linking, with how often it was logged. */
export function loggedExerciseNames(state: Pick<TrainingState, "workouts">): LoggedName[] {
  const names = new Map<string, LoggedName>();
  for (const workout of state.workouts) {
    if (workout.status !== "completed" || workout.isTemplate) continue;
    const seen = new Set<string>();
    for (const exercise of workout.exercises) {
      const key = exerciseKey(exercise.name);
      const sets = exercise.sets.filter(isRecordedWorkingSet).length;
      if (!key || !sets) continue;
      const entry = names.get(key) ?? { key, name: exercise.name.trim(), workouts: 0, sets: 0 };
      if (!seen.has(key)) entry.workouts += 1;
      seen.add(key);
      entry.sets += sets;
      names.set(key, entry);
    }
  }
  return [...names.values()].sort((a, b) => a.name.localeCompare(b.name));
}

/** Spellings that differ only by punctuation, spacing, accents or plurals and are still counted apart.
 * An entry that points at itself means the user chose to keep that name separate. */
export function duplicateNameGroups(names: readonly LoggedName[], aliases: Record<string, string>): LoggedName[][] {
  const groups = new Map<string, LoggedName[]>();
  for (const item of names) {
    if (Object.hasOwn(aliases, item.key) || exerciseKey(canonicalExerciseName(item.name, aliases)) !== item.key) continue;
    const fold = foldedName(item.name).replaceAll(" ", "");
    if (fold) groups.set(fold, [...(groups.get(fold) ?? []), item]);
  }
  return [...groups.values()].filter((group) => group.length > 1);
}

/** Links that change something; self-links only record a decision. */
export const activeAliases = (aliases: Record<string, string>) =>
  Object.entries(aliases).filter(([from, to]) => exerciseKey(from) !== exerciseKey(to)).sort(([a], [b]) => a.localeCompare(b));

/** Counts `from` as `to`. Workout records are not touched. */
export function linkNames(aliases: Record<string, string>, from: readonly string[], to: string): Record<string, string> {
  const target = to.trim();
  const targetKey = exerciseKey(target);
  if (!targetKey) return aliases;
  // The target must stay a primary name, or the two links would point at each other.
  const next = canonicalExerciseName(target, aliases) === target ? { ...aliases } : { ...aliases, [targetKey]: target };
  for (const name of from) {
    const key = exerciseKey(name);
    if (key && key !== targetKey) next[key] = target;
  }
  return next;
}

/** Keeps names apart. Stored as a self-link, so merging an older backup cannot bring the link back. */
export function separateNames(aliases: Record<string, string>, names: readonly string[]): Record<string, string> {
  const next = { ...aliases };
  for (const name of names) {
    // Older entries may be stored under a differently written key.
    for (const key of Object.keys(next)) if (exerciseKey(key) === exerciseKey(name)) delete next[key];
    if (exerciseKey(name)) next[exerciseKey(name)] = name;
  }
  return next;
}
