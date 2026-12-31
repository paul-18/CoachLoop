/** What a superset tells you on screen: when to rest, for how long, and which exercise is next. */
import { dropSetFollows, nextOpenBlock, nextOpenSet, roundOfSet, roundsBeforeSwap, setsOfRound, shouldAutoStartRestForSet, supersetLabels } from "./completion";
import { workingSetsFinished } from "./effort-target";
import type { ExerciseBlock, WorkoutSession } from "./training-types";

const isOpen = (exercise: ExerciseBlock) => exercise.sets.some((set) => !set.completed && !set.skipped);

/** A pair rests once per round, so the longer of its rests counts. Each exercise keeps its own saved rest. */
export const supersetRest = (group: readonly ExerciseBlock[]) => Math.max(0, ...group.map((exercise) => exercise.restSec || 0));

/** The rest to show on this exercise. In a superset only the last one still open shows it; the others get null. */
export function restShown(exercise: ExerciseBlock, group: readonly ExerciseBlock[] = []): { seconds: number; words: string } | null {
  if (group.length < 2) return { seconds: exercise.restSec, words: "rest" };
  const open = group.filter(isOpen), sharing = open.length ? open : group;
  if (sharing[sharing.length - 1]!.id !== exercise.id) return null;
  return { seconds: supersetRest(group), words: sharing.length === 1 ? "rest" : sharing.length === 2 ? "after both" : `after all ${sharing.length}` };
}

/** One short line above the next set of a superset, such as "Straight from A1, no rest. Then rest 60s." */
export function supersetCue(workout: WorkoutSession, group: readonly ExerciseBlock[], exerciseId: string, setId: string): string {
  const exercise = group.find((item) => item.id === exerciseId), set = exercise?.sets.find((item) => item.id === setId);
  if (group.length < 2 || !exercise || !set || set.warmup || set.completed || set.skipped) return "";
  const labels = supersetLabels(workout);
  const swaps = roundsBeforeSwap(workout), round = roundOfSet(exercise, setId, swaps);
  const before = group.filter((item) => {
    const theirs = item.id === exerciseId ? undefined : setsOfRound(item, round, swaps);
    return theirs === "before" || theirs?.some((done) => done.completed);
  });
  const from = before[before.length - 1];
  const after = group.map((item) => item.id === exerciseId ? { ...item, sets: item.sets.map((done) => done.id === setId ? { ...done, completed: true } : done) } : item);
  const done = after.find((item) => item.id === exerciseId)!;
  const upNext = nextOpenBlock({ ...workout, exercises: after, cardio: [] }, swaps);
  const partner = upNext?.type === "exercise" && upNext.exercise.id !== exerciseId && !workingSetsFinished(upNext.exercise) && !nextOpenSet(upNext.exercise.sets)?.warmup ? labels.get(upNext.exercise.id) : undefined;
  const lead = set.dropSet ? "Drop set, no rest." : from ? `Straight from ${labels.get(from.id)}, no rest.` : "";
  const then = dropSetFollows(done, setId) ? "the drop set"
    : shouldAutoStartRestForSet(done, setId, after, swaps) ? `rest ${supersetRest(group)}s`
    : partner ? lead ? partner : `straight to ${partner}, no rest` : "";
  return [lead, then && `Then ${then}.`].filter(Boolean).join(" ");
}
