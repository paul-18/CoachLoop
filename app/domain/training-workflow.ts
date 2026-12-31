import { makeExercise, makeSet, uid, type WorkoutSession, type TrainingState, type TrainingSet, type Unit } from './training-types';
import { normalizedBlockOrder } from "./block-order";
import { swappedOriginalExerciseMap } from "./completion";
import { hasCompletedActivityWork, performedActivityMeasure } from "./completion";
import { exerciseIdentity, convertWeight, isAssistedName } from './training-metrics';
import { coverageTarget } from './training-coverage';

/** Copy a result while retaining the destination set's displayed unit. */
export function matchedPreviousSetValues(previous: TrainingSet, target: TrainingSet): Partial<TrainingSet> {
  const weight = previous.actualWeight ?? previous.plannedWeight;
  return {
    actualReps: previous.actualReps || previous.plannedReps,
    actualWeight: weight === null ? null : Number(convertWeight(weight, previous.unit, target.unit).toFixed(4)),
    rpe: previous.rpe,
    rir: previous.rir,
    loadType: previous.loadType,
    weightMode: previous.weightMode,
  };
}

type Block = WorkoutSession["blockOrder"][number];

/** The superset a block belongs to, when at least two of its exercises are on screen. */
function supersetOf(workout: WorkoutSession): (block: Block | undefined) => string | undefined {
  const hidden = swappedOriginalExerciseMap(workout);
  const counts = new Map<string, number>();
  for (const e of workout.exercises) if (e.supersetId && !hidden.has(e.id)) counts.set(e.supersetId, (counts.get(e.supersetId) ?? 0) + 1);
  return (block) => {
    const group = block?.type === "exercise" ? workout.exercises.find(e => e.id === block.id)?.supersetId : undefined;
    return group && (counts.get(group) ?? 0) >= 2 ? group : undefined;
  };
}

/** An exercise that was swapped out is not shown, but comes back when the workout is repeated. So it travels right before its replacement. */
function withSwapsTogether(before: WorkoutSession, order: Block[]): Block[] {
  const hidden = swappedOriginalExerciseMap(before);
  if (!hidden.size) return order;
  const byId = new Map(before.exercises.map(e => [e.id, e])), shown = (b: Block) => b.type === "exercise" && !hidden.has(b.id);
  const was = normalizedBlockOrder(before), followers = new Map<string, Block[]>(), placed = new Set<string>();
  was.forEach((block, index) => {
    if (!hidden.has(block.id)) return;
    const root = byId.get(block.id)?.substitutedForId ?? block.id;
    const owner = was.find(b => shown(b) && byId.get(b.id)?.substitutedForId === root) ?? was.slice(index + 1).find(b => shown(b) && byId.get(b.id)?.name === hidden.get(block.id));
    if (!owner) return;
    followers.set(owner.id, [...(followers.get(owner.id) ?? []), block]);
    placed.add(block.id);
  });
  return order.flatMap(block => placed.has(block.id) ? [] : [...(followers.get(block.id) ?? []), block]);
}

/** Move a block to the end. A superset goes there together, in its own order. */
export function moveBlockLater(workout: WorkoutSession, id: string): WorkoutSession {
  const order = normalizedBlockOrder(workout);
  const block = order.find(b => b.id === id);
  if (!block) return workout;
  const groupOf = supersetOf(workout), group = groupOf(block);
  const moves = (b: Block) => b.id === id || (group !== undefined && groupOf(b) === group);
  return {...workout, blockOrder:withSwapsTogether(workout, [...order.filter(b => !moves(b)), ...order.filter(moves)]), updatedAt:new Date().toISOString()};
}

/** Move a block one step up or down in the visible (normalized) order. The
 *  exercises[]/cardio[] arrays are never reordered. At either end the
 *  workout is returned unchanged (menus disable the button there).
 *  Inside a superset a step swaps the two exercises; at its edge the whole
 *  superset moves. Any block steps over a neighbouring superset as one. */
export function moveBlock(workout: WorkoutSession, id: string, direction: "up" | "down"): WorkoutSession {
  const order = normalizedBlockOrder(workout);
  const step = direction === "up" ? -1 : 1;
  const index = order.findIndex(b => b.id === id);
  if (index < 0) return workout;
  const groupOf = supersetOf(workout), group = groupOf(order[index]);
  const hidden = swappedOriginalExerciseMap(workout);
  let target = index + step;
  // A swapped-out exercise is not shown, so stepping over it alone would look like nothing happened.
  while (order[target] && hidden.has(order[target]!.id)) target += step;
  const neighbour = order[target];
  if (!neighbour) return workout;
  const done = (blockOrder: Block[]) => ({...workout, blockOrder: withSwapsTogether(workout, blockOrder), updatedAt: new Date().toISOString()});
  if (group && groupOf(neighbour) === group) {
    const next = [...order];
    [next[index], next[target]] = [neighbour, order[index]!];
    return done(next);
  }
  const moves = (b: Block) => b.id === id || (group !== undefined && groupOf(b) === group);
  const rest = order.filter(b => !moves(b));
  const other = groupOf(neighbour);
  let edge = rest.findIndex(b => b.id === neighbour.id);
  while (other && groupOf(rest[edge + step]) === other) edge += step;
  rest.splice(direction === "up" ? edge : edge + 1, 0, ...order.filter(moves));
  return done(rest);
}

export type EquipmentFamily = "barbell" | "dumbbell" | "kettlebell" | "cable" | "machine" | "bodyweight" | "other";

export function equipmentFamily(name: string): EquipmentFamily {
  const value = name.toLowerCase();
  if (!value.trim()) return "other";
  if (/\b(?:dumbbell|db)\b/.test(value)) return "dumbbell";
  if (/\b(?:kettlebell|kb)\b/.test(value)) return "kettlebell";
  if (/\b(?:machine|smith|hack squat|leg press|leg extension|leg curl|pec deck|chest[- ]supported|assisted)\b/.test(value)) return "machine";
  if (/\bcable\b|lat pull ?down|push ?down|face pull/.test(value)) return "cable";
  if (/\b(?:barbell|bb)\b|bench press|back squat|front squat|deadlift|overhead press|military press|bent[- ]over row|barbell row/.test(value)) return "barbell";
  if (/\bweighted\b/.test(value)) return "other";
  if (/\b(?:push[- ]?ups?|pull[- ]?ups?|chin[- ]?ups?|dips?|bodyweight|air squat|plank)\b/.test(value)) return "bodyweight";
  return "other";
}

export function swapPreservesLoad(fromName: string, toName: string): boolean {
  const from = equipmentFamily(fromName);
  const to = equipmentFamily(toName);
  return from !== "other" && from === to;
}

// Keep the original prescription and performed sets; replacements get their own identity.
const setTags = (set: TrainingSet) => ({
  ...(set.failure ? { failure: true } : {}),
  ...(set.dropSet ? { dropSet: true } : {}),
  ...(set.plannedFailure ? { plannedFailure: true } : {}),
  ...(set.plannedDropSet ? { plannedDropSet: true } : {}),
});

/** A card that was added but has no exercise chosen yet. */
export const isUnnamedExercise = (name: string) => !name.trim() || name === "New exercise";

export function substituteExercise(
  workout: WorkoutSession,
  id: string,
  name: string,
  unit: Unit,
  options?: { reason?: "gym_busy" | "plan_change" },
): WorkoutSession {
  const original = workout.exercises.find(e => e.id === id);
  if (!original || !name.trim()) return workout;
  if (name.trim().toLocaleLowerCase() === original.name.trim().toLocaleLowerCase()) return workout;
  const remaining = original.sets.filter(s => !s.completed && !s.skipped);
  if (!remaining.length) return workout;
  const now = new Date().toISOString();
  const trimmedName = name.trim();
  const assisted = isAssistedName(trimmedName);
  // Help on one exercise says nothing about the weight on another.
  const sameEquipment = swapPreservesLoad(original.name, trimmedName) && assisted === isAssistedName(original.name);
  const targetFamily = equipmentFamily(trimmedName);
  const isWeightedBodyweight = /\bweighted\b/i.test(trimmedName);
  const nextLoadType: TrainingSet["loadType"] = assisted || targetFamily === "bodyweight" ? "bodyweight" : "weighted";
  const nextWeightMode: TrainingSet["weightMode"] = assisted ? "assisted" : targetFamily === "dumbbell" || targetFamily === "kettlebell" ? "per_hand" : isWeightedBodyweight ? "added" : "total";
  // Nothing was chosen before, so this names the card. A swap would leave an empty exercise with skipped sets behind.
  if (isUnnamedExercise(original.name)) {
    const named = { ...original, name: trimmedName, updatedAt: now, sets: original.sets.map((set) => set.completed || set.skipped ? set : { ...set, loadType: nextLoadType, weightMode: nextWeightMode, updatedAt: now }) };
    return { ...workout, exercises: workout.exercises.map((exercise) => exercise.id === id ? named : exercise), updatedAt: now };
  }
  const rootName = original.substitutedFor ?? original.name;
  const rootId = original.substitutedForId ?? original.id;
  const revertsToRoot = trimmedName.toLocaleLowerCase() === rootName.trim().toLocaleLowerCase();
  // Swapped back: the sets left behind under the first exercise still know the weight that was planned.
  const left = revertsToRoot ? workout.exercises.find((e) => e.id === rootId)?.sets.filter((s) => !s.completed) ?? [] : [];
  const replacement = {
    ...makeExercise(unit, original.restSec, trimmedName),
    ...(revertsToRoot ? {} : { substitutedFor: rootName, substitutedForId: rootId }),
    ...(options?.reason && !revertsToRoot ? { substitutionReason: options.reason } : {}),
    ...(original.supersetId ? { supersetId: original.supersetId } : {}),
    sets: remaining.map((s, index) => {
      const first = left[index - remaining.length + left.length];
      if (first && !sameEquipment) {
        return makeSet(first.unit ?? unit, {
          plannedReps: first.plannedReps, plannedWeight: first.plannedWeight, actualReps: s.actualReps, actualWeight: first.actualWeight,
          loadType: first.loadType, weightMode: first.weightMode, plannedRpe: first.plannedRpe, plannedRir: first.plannedRir, warmup: first.warmup, ...setTags(first),
        });
      }
      if (sameEquipment) {
        return makeSet(s.unit ?? unit, {
          plannedReps: s.plannedReps,
          plannedWeight: s.plannedWeight,
          actualReps: s.actualReps,
          actualWeight: s.actualWeight,
          loadType: s.loadType,
          weightMode: s.weightMode,
          plannedRpe: s.plannedRpe,
          plannedRir: s.plannedRir,
          warmup: s.warmup,
          ...setTags(s),
        });
      }
      return makeSet(s.unit ?? unit, {
        plannedReps: s.plannedReps,
        plannedWeight: null,
        actualReps: s.actualReps,
        actualWeight: null,
        loadType: nextLoadType,
        weightMode: nextWeightMode,
        plannedRpe: s.plannedRpe,
        plannedRir: s.plannedRir,
        warmup: s.warmup,
        ...setTags(s),
      });
    }),
    updatedAt: now,
  };
  const exercises = workout.exercises.map((e) => {
    if (e.id !== id) return e;
    return {
      ...e,
      ...(e.supersetId ? { supersetId: undefined } : {}),
      updatedAt: now,
      sets: e.sets.map(s => s.completed || s.skipped ? s : { ...s, skipped: true, updatedAt: now }),
    };
  });
  exercises.push(replacement);
  const order = [...workout.blockOrder];
  if (!order.some(b => b.id === id)) order.push({ type: 'exercise', id });
  order.splice(order.findIndex(b => b.id === id) + 1, 0, { type: 'exercise', id: replacement.id });
  return { ...workout, exercises, blockOrder: order, updatedAt: now };
}

/** Takes back one swap and leaves everything else done since. Null once a set of the new exercise is logged, or it was swapped again. */
export function undoSubstitution(latest: WorkoutSession, before: WorkoutSession, swapped: WorkoutSession): WorkoutSession | null {
  const added = swapped.exercises.find((exercise) => !before.exercises.some((item) => item.id === exercise.id));
  const original = before.exercises.find((exercise) => swapped.exercises.some((item) => item.id === exercise.id && item !== exercise));
  if (!added || !original) return null;
  const current = latest.exercises.find((item) => item.id === added.id);
  if (current && (current.sets.some((set) => set.completed) || current.sets.length && current.sets.every((set) => set.skipped))) return null;
  const now = new Date().toISOString();
  const reopened = new Map(original.sets.filter((set) => !set.completed && !set.skipped).map((set) => [set.id, set]));
  return {
    ...latest,
    updatedAt: now,
    deletedExerciseIds: [...new Set([...(latest.deletedExerciseIds ?? []), added.id])],
    blockOrder: latest.blockOrder.filter((block) => block.id !== added.id),
    exercises: latest.exercises.filter((exercise) => exercise.id !== added.id).map((exercise) => exercise.id !== original.id ? exercise : {
      ...exercise,
      ...(original.supersetId ? { supersetId: original.supersetId } : {}),
      updatedAt: now,
      sets: exercise.sets.map((set) => set.skipped && reopened.has(set.id) ? { ...reopened.get(set.id)!, updatedAt: now } : set),
    }),
  };
}

const SWAP_EQUIVALENTS: readonly (readonly string[])[] = [
  ["Barbell Bench Press", "Dumbbell Bench Press", "Incline Dumbbell Press", "Machine Chest Press", "Weighted Dips"],
  ["Incline Barbell Bench Press", "Incline Dumbbell Press", "Incline Chest Press Machine", "Push-Ups"],
  ["Back Squat", "Front Squat", "Hack Squat", "Leg Press", "Goblet Squat"],
  ["Deadlift", "Trap Bar Deadlift", "Romanian Deadlift", "Barbell Hip Thrust"],
  ["Romanian Deadlift", "Dumbbell Romanian Deadlift", "Leg Curl", "Barbell Hip Thrust"],
  ["Overhead Press", "Dumbbell Shoulder Press", "Machine Shoulder Press", "Landmine Press"],
  ["Barbell Row", "Dumbbell Row", "Seated Cable Row", "Chest-Supported Row"],
  ["Lat Pulldown", "Pull-Ups", "Neutral-Grip Lat Pulldown", "Assisted Pull-Ups"],
  ["Cable Fly", "Pec Deck", "Dumbbell Fly", "Push-Ups"],
  ["Lateral Raise", "Cable Lateral Raise", "Machine Lateral Raise"],
  ["Barbell Curl", "Dumbbell Curl", "Cable Curl", "Hammer Curl"],
  ["Tricep Pushdown", "Overhead Cable Tricep Extension", "Dumbbell Skullcrusher", "Weighted Dips"],
  ["Leg Extension", "Goblet Squat", "Split Squat", "Leg Press"],
  ["Leg Curl", "Seated Leg Curl", "Lying Leg Curl", "Romanian Deadlift"],
];

/** Suggests practical gym-floor swap exercises keeping the same movement pattern or primary muscle group. */
export function suggestedSubstitutions(state: TrainingState, exerciseName: string, limit = 6): string[] {
  const sourceIdentity = exerciseIdentity(exerciseName, state.exerciseAliases);
  const seen = new Set<string>(sourceIdentity ? [sourceIdentity] : []);
  const suggestions: string[] = [];
  const push = (candidate: string) => {
    const trimmed = candidate.trim();
    if (!trimmed) return;
    const id = exerciseIdentity(trimmed, state.exerciseAliases);
    if (!id || seen.has(id)) return;
    seen.add(id);
    suggestions.push(trimmed);
  };

  const lower = exerciseName.toLowerCase();
  const wordRegex = lower.length >= 4 ? new RegExp(`\\b${lower.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`, "i") : null;
  for (const group of SWAP_EQUIVALENTS) {
    const matches = group.some((item) => {
      const itemId = exerciseIdentity(item, state.exerciseAliases);
      const itemLower = item.toLowerCase();
      return (sourceIdentity && itemId === sourceIdentity)
        || (wordRegex ? wordRegex.test(itemLower) : itemLower === lower)
        || (itemLower.length >= 4 && lower.includes(itemLower));
    });
    if (matches) {
      for (const candidate of group) {
        if (suggestions.length >= limit) break;
        push(candidate);
      }
    }
  }

  const targetPrimary = coverageTarget(state, exerciseName)?.primary ?? [];
  if (targetPrimary.length > 0 && suggestions.length < limit) {
    const historyNames = state.workouts
      .filter((w) => w.status === "completed")
      .flatMap((w) => w.exercises.map((e) => e.name));
    for (const candidate of historyNames) {
      if (suggestions.length >= limit) break;
      const candidatePrimary = coverageTarget(state, candidate)?.primary ?? [];
      if (candidatePrimary.some((muscle) => targetPrimary.includes(muscle))) {
        push(candidate);
      }
    }
  }

  return suggestions.slice(0, limit);
}

/** What picking a partner does: who joins, and who leaves another superset for it. */
function supersetMove(workout: WorkoutSession, exerciseId: string, partnerId: string) {
  const hidden = swappedOriginalExerciseMap(workout), groupOf = supersetOf(workout);
  const shown = normalizedBlockOrder(workout).filter((block) => block.type === "exercise" && !hidden.has(block.id));
  const own = groupOf(shown.find((block) => block.id === exerciseId)), theirs = groupOf(shown.find((block) => block.id === partnerId));
  if (exerciseId === partnerId || (own && own === theirs) || ![exerciseId, partnerId].every((id) => shown.some((block) => block.id === id))) return null;
  const membersOf = (group: string | undefined) => group ? shown.filter((block) => groupOf(block) === group).map((block) => block.id) : [];
  // A lone exercise joins the superset it picks. From a superset, only the picked one comes over.
  const joining = !own && theirs ? membersOf(theirs) : [partnerId];
  return { own, theirs, joining, together: own ? membersOf(own) : [exerciseId], left: own && theirs ? membersOf(theirs).filter((id) => id !== partnerId) : [] };
}

/** Pair an exercise with any other one in the workout. The picked one moves right after it, or after its superset. */
export function linkSuperset(workout: WorkoutSession, exerciseId: string, partnerId: string): WorkoutSession {
  const move = supersetMove(workout, exerciseId, partnerId);
  if (!move) return workout;
  const updatedAt = new Date().toISOString(), supersetId = move.own ?? move.theirs ?? uid("superset");
  const members = new Set([...move.together, ...move.joining]), alone = new Set(move.left.length < 2 ? move.left : []);
  const order = normalizedBlockOrder(workout), rest = order.filter((block) => !move.joining.includes(block.id));
  rest.splice(rest.findIndex((block) => block.id === move.together.at(-1)) + 1, 0, ...order.filter((block) => move.joining.includes(block.id)));
  return {
    ...workout, updatedAt, blockOrder: withSwapsTogether(workout, rest),
    exercises: workout.exercises.map((exercise) => members.has(exercise.id) ? { ...exercise, supersetId, updatedAt } : alone.has(exercise.id) ? { ...exercise, supersetId: undefined, updatedAt } : exercise),
  };
}

/** Takes back a pairing. Sets logged since are kept, and so is an order that was changed since. */
export function undoLinkSuperset(latest: WorkoutSession, before: WorkoutSession, linked: WorkoutSession): WorkoutSession {
  const updatedAt = new Date().toISOString(), ids = (workout: WorkoutSession) => normalizedBlockOrder(workout).map((block) => block.id).join("|");
  const groupIn = (workout: WorkoutSession, id: string) => workout.exercises.find((exercise) => exercise.id === id)?.supersetId;
  return {
    ...latest, updatedAt, blockOrder: ids(latest) === ids(linked) ? before.blockOrder : latest.blockOrder,
    exercises: latest.exercises.map((exercise) => {
      const was = groupIn(before, exercise.id), became = groupIn(linked, exercise.id);
      return was !== became && exercise.supersetId === became ? { ...exercise, supersetId: was, updatedAt } : exercise;
    }),
  };
}

/** Every other exercise in the workout, in order, with what picking it does. */
export function supersetChoices(workout: WorkoutSession, exerciseId: string): Array<{ id: string; name: string; note: string }> {
  const named = new Map(workout.exercises.map((exercise) => [exercise.id, exercise]));
  return normalizedBlockOrder(workout).flatMap((block) => {
    const exercise = named.get(block.id), move = exercise && !isUnnamedExercise(exercise.name) ? supersetMove(workout, exerciseId, block.id) : null;
    if (!exercise || !move) return [];
    const sets = exercise.sets.filter((set) => !set.warmup), done = sets.filter((set) => set.completed).length;
    const count = done ? `${done} of ${sets.length} sets done` : `${sets.length} ${sets.length === 1 ? "set" : "sets"}`;
    const others = [...move.left, ...move.joining.filter((id) => id !== exercise.id)].map((id) => named.get(id)!.name).join(" and ");
    const effect = !others ? "" : move.left.length ? ` · leaves its superset with ${others}` : ` · comes with ${others}`;
    return [{ id: exercise.id, name: exercise.name, note: count + effect }];
  });
}

export function unlinkSuperset(workout: WorkoutSession, exerciseId: string): WorkoutSession {
  const target = workout.exercises.find(e => e.id === exerciseId);
  if (!target?.supersetId) return workout;
  const groupId = target.supersetId;
  const remainingInGroup = workout.exercises.filter(e => e.id !== exerciseId && e.supersetId === groupId);
  const cleanAll = remainingInGroup.length < 2;
  const now = new Date().toISOString();
  return {
    ...workout,
    updatedAt: now,
    exercises: workout.exercises.map(e => {
      if (e.id === exerciseId || (cleanAll && e.supersetId === groupId)) {
        const copy = { ...e, updatedAt: now };
        delete copy.supersetId;
        return copy;
      }
      return e;
    }),
  };
}
export function incrementKey(name: string, unit: Unit, mode: string, aliases: TrainingState['exerciseAliases']) {
  return `${exerciseIdentity(name, aliases)}|${unit}|${mode}`;
}
export const readableNumber = (n:number) => Number(n.toFixed(2)).toLocaleString();
/** Finished activities, newest first. From a HYROX only the running counts; its stations stay with the HYROX result. */
export function activityRows(state:TrainingState, type?:string, from='', to='9999-12-31', { includeHyrox = false } = {}) {
  return state.workouts.filter(w => w.status==='completed' && w.date>=from && w.date<=to)
    .flatMap(workout => workout.cardio.filter(a => hasCompletedActivityWork(a) && (includeHyrox || !workout.hyrox || a.activityType==='run') && (!type || a.activityType===type)).map(activity => ({workout,activity})))
    .sort((a,b)=>b.workout.date.localeCompare(a.workout.date));
}
/** For lists: the runs of one HYROX are one line, not eight. Totals use the rows as they are. */
export function joinHyroxRuns(rows:ReturnType<typeof activityRows>):ReturnType<typeof activityRows> {
  const seen = new Set<string>();
  return rows.flatMap((row) => {
    if (!row.workout.hyrox || row.activity.activityType !== 'run') return [row];
    if (seen.has(row.workout.id)) return [];
    seen.add(row.workout.id);
    const total = activityTotals(rows.filter(({workout, activity}) => workout.id === row.workout.id && activity.activityType === 'run'));
    return [{workout:row.workout, activity:{...row.activity, name:'HYROX runs', actualDurationMin:total.minutes || null, actualDistanceKm:total.distance || null}}];
  });
}
export function activityTotals(rows:ReturnType<typeof activityRows>) {
  return rows.reduce((sum, {activity:a}) => {
    const measure = performedActivityMeasure(a);
    return {minutes:sum.minutes+(measure.minutes??0),distance:sum.distance+(measure.distanceKm??0),
      ascent:sum.ascent+(a.elevationM??0),ruckKgKm:sum.ruckKgKm+(a.activityType==='ruck' && a.ruckLoad!==null ? convertWeight(a.ruckLoad,a.ruckLoadUnit,'kg')*(measure.distanceKm??0):0),
      minutesIncomplete: sum.minutesIncomplete || measure.minutesIncomplete,
      distanceIncomplete: sum.distanceIncomplete || measure.distanceIncomplete};
  },{minutes:0,distance:0,ascent:0,ruckKgKm:0,minutesIncomplete:false,distanceIncomplete:false});
}
export const validMeasurementDate = (date:string) => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return false;
  const year = Number(date.slice(0, 4));
  if (year < 2000 || year > 2100) return false;
  const parsed = Date.parse(`${date}T12:00:00Z`);
  return Number.isFinite(parsed) && new Date(parsed).toISOString().slice(0, 10) === date;
};
