import { canonicalExerciseName, exerciseKey as identityExerciseKey } from "./exercise-identity";
import { isRecordedWorkingSet } from "./completion";
import { convertWeight } from "./training-metrics";
import { localDate, type CoverageMuscle, type ExerciseMuscleTarget, type TrainingState, type Unit } from "./training-types";
import { dateInWindow } from "./training-insights";

export type MuscleGroup = CoverageMuscle;

export type MuscleCoverage = { muscle: MuscleGroup; effectiveSets: number; days: number };

export const MUSCLE_GROUPS: MuscleGroup[] = ["Chest", "Lats", "Upper back", "Front delts", "Side delts", "Rear delts", "Biceps", "Triceps", "Forearms", "Abs", "Quads", "Hamstrings", "Glutes", "Calves"];
const groups = MUSCLE_GROUPS;

const exerciseKey = identityExerciseKey;

export const normalizeExerciseMuscleOverrides = (value: unknown): Record<string, ExerciseMuscleTarget> => {
  if (!value || typeof value !== "object" || Array.isArray(value)) return {};
  return Object.fromEntries(Object.entries(value).flatMap(([name, raw]) => {
    if (!name.trim() || !raw || typeof raw !== "object") return [];
    const target = raw as Partial<ExerciseMuscleTarget>;
    const primary = Array.isArray(target.primary) ? [...new Set(target.primary.filter((muscle): muscle is MuscleGroup => MUSCLE_GROUPS.includes(muscle as MuscleGroup)))] : [];
    const secondary = Array.isArray(target.secondary) ? [...new Set(target.secondary.filter((muscle): muscle is MuscleGroup => MUSCLE_GROUPS.includes(muscle as MuscleGroup) && !primary.includes(muscle as MuscleGroup)))] : [];
    if (!primary.length && typeof target.deletedAt !== "string") return [];
    return [[exerciseKey(name), { primary, ...(secondary.length ? { secondary } : {}), updatedAt: typeof target.updatedAt === "string" ? target.updatedAt : "1970-01-01T00:00:00.000Z", ...(typeof target.deletedAt === "string" ? { deletedAt: target.deletedAt } : {}) }]];
  }));
};

/** Exercise names are free text, so "constructor" must not reach Object.prototype. */
const ownOverride = (overrides: Record<string, ExerciseMuscleTarget>, key: string): ExerciseMuscleTarget | undefined =>
  Object.hasOwn(overrides, key) ? overrides[key] : undefined;

/** Inner thighs have no place on the body map, so these are neither counted nor asked about. */
const NO_TRACKED_MUSCLE = /\bhip adduct(?:ions?|ors?)\b|\badductor machines?\b/;

export const targetForCoverage = (exerciseName: string, overrides: Record<string, ExerciseMuscleTarget> = {}): ExerciseMuscleTarget | null => {
  const legacyKey = exerciseName.trim().toLocaleLowerCase().replace(/\s+/g, " ");
  const custom = ownOverride(overrides, exerciseKey(exerciseName)) ?? ownOverride(overrides, legacyKey);
  if (custom?.primary.length && !custom.deletedAt) return custom;
  const name = exerciseName.toLowerCase().replace(/[-_]/g, " ");
  if (/\breverse pec deck\b/.test(name)) return { primary: ["Rear delts"], secondary: ["Upper back"] };
  if (NO_TRACKED_MUSCLE.test(name)) return null;
  if (/\b(?:reverse|bent over|rear delts?) (?:\w+ ){0,2}(?:fly(?:es|s)?|flies)\b|\bbent over (?:\w+ ){0,2}(?:lateral|rear) raises?\b/.test(name)) return { primary: ["Rear delts"], secondary: ["Upper back"] };
  if (/\b(?:wrist|forearm) (?:\w+ )?(?:curls?|extensions?)\b|\bdead hangs?\b/.test(name)) return { primary: ["Forearms"] };
  // Done on a leg press, it is still a calf exercise.
  if (/\b(?:calf|calves) (?:raises?|press(?:es)?)\b/.test(name)) return { primary: ["Calves"] };
  if (/\b(?:cleans?|snatch(?:es)?)\b/.test(name)) return { primary: ["Hamstrings", "Glutes"], secondary: ["Quads", "Upper back"] };
  if (/\b(?:hip )?abduct(?:ions?|ors?)\b|\bhip circles?\b/.test(name)) return { primary: ["Glutes"] };
  if (/\b(?:bench press|push ?ups?|chest press|chest fly(?:es|s)?|pec deck)\b/.test(name)) return { primary: ["Chest"], secondary: ["Triceps", "Front delts"] };
  if (/\b(?:weighted )?dips?\b/.test(name)) return { primary: ["Chest", "Triceps"], secondary: ["Front delts"] };
  if (/\b(?:pull ?ups?|chin ?ups?|lat pull(?:downs?)?)\b/.test(name)) return { primary: ["Lats"], secondary: ["Biceps", "Upper back", "Forearms"] };
  if (/\brear delt rows?\b/.test(name)) return { primary: ["Rear delts"], secondary: ["Upper back"] };
  if (/\b(?:rows?|face pulls?)\b/.test(name)) return { primary: ["Upper back"], secondary: /\bface pulls?\b/.test(name) ? ["Rear delts", "Biceps"] : ["Lats", "Biceps", "Forearms"] };
  if (/\blateral raises?\b/.test(name)) return { primary: ["Side delts"] };
  if (/\b(?:rear delts?|reverse fly(?:es|s)?)\b/.test(name)) return { primary: ["Rear delts"], secondary: ["Upper back"] };
  if (/\b(?:incline|decline) (?:\w+ ){0,2}press\b|\b(?:cable|dumbbell|machine) (?:fly(?:es|s)?|flies|crossovers?)\b/.test(name)) return { primary: ["Chest"], secondary: ["Triceps", "Front delts"] };
  if (/\bstraight arm (?:\w+ )?pull ?downs?\b/.test(name)) return { primary: ["Lats"] };
  if (/\bshrugs?\b/.test(name)) return { primary: ["Upper back"] };
  if (/\bfront raises?\b/.test(name)) return { primary: ["Front delts"] };
  if (/\barnold press\b/.test(name)) return { primary: ["Front delts"], secondary: ["Triceps", "Side delts"] };
  if (/\b(?:shoulder press|overhead press|military press)\b/.test(name)) return { primary: ["Front delts"], secondary: ["Triceps", "Side delts"] };
  if (/\b(?:leg curls?|hamstring curls?|nordic curls?)\b/.test(name)) return { primary: ["Hamstrings"] };
  if (/\b(?:hammer|reverse) (?:\w+ ){0,2}curls?\b/.test(name)) return { primary: ["Biceps"], secondary: ["Forearms"] };
  if (/\bcurls?\b/.test(name)) return { primary: ["Biceps"] };
  if (/\b(?:triceps?|skull crushers?|rope push(?:downs?)?|pushdowns?)\b/.test(name)) return { primary: ["Triceps"] };
  if (/\b(?:squats?|wall sits?|leg press|split squats?|lunges?|step ups?)\b/.test(name)) return { primary: ["Quads"], secondary: ["Glutes"] };
  if (/\b(?:deadlifts?|romanian|rdls?)\b/.test(name)) return { primary: ["Hamstrings", "Glutes"], secondary: ["Upper back", "Forearms"] };
  if (/\b(?:good mornings?|back extensions?)\b/.test(name)) return { primary: ["Hamstrings", "Glutes"], secondary: ["Upper back"] };
  if (/\bleg extensions?\b/.test(name)) return { primary: ["Quads"] };
  if (/\b(?:hip thrusts?|glute bridges?|kettlebell swings?)\b/.test(name)) return { primary: ["Glutes"], secondary: ["Hamstrings"] };
  if (/\bsuitcase (?:carry|carries|walks?)\b/.test(name)) return { primary: ["Abs", "Forearms"], secondary: ["Upper back"] };
  if (/\b(?:carry|carries)\b|\bfarmer['’]?s? walks?\b/.test(name)) return { primary: ["Upper back", "Forearms"], secondary: ["Abs"] };
  if (/\bsleds?\b/.test(name)) return { primary: ["Quads"], secondary: ["Glutes", "Calves"] };
  if (/\bwall balls?\b/.test(name)) return { primary: ["Quads"], secondary: ["Glutes", "Front delts"] };
  if (/\bbox jumps?\b/.test(name)) return { primary: ["Quads"], secondary: ["Glutes", "Calves"] };
  if (/\bburpees?\b/.test(name)) return { primary: ["Quads"], secondary: ["Chest", "Triceps"] };
  if (/\bslams?\b/.test(name)) return { primary: ["Abs"], secondary: ["Lats"] };
  if (/\bmountain climbers?\b/.test(name)) return { primary: ["Abs"], secondary: ["Front delts"] };
  if (/\bbattle ropes?\b/.test(name)) return { primary: ["Front delts"], secondary: ["Upper back"] };
  if (/\bsandbag lifts?\b/.test(name)) return { primary: ["Hamstrings", "Glutes"], secondary: ["Upper back"] };
  if (/\b(?:calf|calves)\b/.test(name)) return { primary: ["Calves"] };
  if (/\b(?:crunch(?:es)?|sit ?ups?|bird dogs?|russian twists?|(?:leg|knee) raises?|planks?|pallof|dead bugs?|ab wheels?|ab rollouts?)\b/.test(name)) return { primary: ["Abs"] };
  return null;
};

const customOverrideFor = (name: string, overrides: Record<string, ExerciseMuscleTarget> = {}): ExerciseMuscleTarget | null => {
  const legacyKey = name.trim().toLocaleLowerCase().replace(/\s+/g, " ");
  const custom = ownOverride(overrides, exerciseKey(name)) ?? ownOverride(overrides, legacyKey);
  return custom?.primary.length && !custom.deletedAt ? custom : null;
};

/** Use the same matching rules in totals, source explanations and unmapped lists. */
export const coverageTarget = (state: TrainingState, name: string) => {
  const canonical = canonicalExerciseName(name, state.exerciseAliases);
  const custom = customOverrideFor(canonical, state.exerciseMuscleOverrides) ?? customOverrideFor(name, state.exerciseMuscleOverrides);
  if (custom) return custom;
  return targetForCoverage(canonical, {}) ?? targetForCoverage(name, {});
};

export const coverageSources = (state: TrainingState, selected: MuscleGroup, days = 7, today = localDate()) => state.workouts
  .filter(workout => workout.status === "completed" && dateInWindow(workout.date, days, today))
  .flatMap(workout => workout.exercises.flatMap(exercise => {
    const target = coverageTarget(state, exercise.name);
    const credit = target?.primary.includes(selected) ? 1 : target?.secondary?.includes(selected) ? 0.5 : 0;
    const sets = exercise.sets.filter(isRecordedWorkingSet).length;
    return credit && sets ? [{ id: `${workout.id}:${exercise.id}`, date: workout.date, exercise: exercise.name, sets, effective: sets * credit }] : [];
  })).sort((a, b) => b.date.localeCompare(a.date));

export const coverageForLastDays = (state: TrainingState, days = 7, today = localDate()): MuscleCoverage[] => {
  const totals = new Map<MuscleGroup, { effectiveSets: number; dates: Set<string> }>(groups.map((muscle) => [muscle, { effectiveSets: 0, dates: new Set() }]));
  state.workouts
    .filter((workout) => workout.status === "completed" && dateInWindow(workout.date, days, today))
    .forEach((workout) => workout.exercises.forEach((exercise) => {
      const targets = coverageTarget(state, exercise.name);
      if (!targets) return;
      const workingSets = exercise.sets.filter(isRecordedWorkingSet);
      if (!workingSets.length) return;
      for (const muscle of targets.primary) {
        const current = totals.get(muscle)!;
        current.effectiveSets += workingSets.length;
        current.dates.add(workout.date);
      }
      for (const muscle of targets.secondary ?? []) {
        const current = totals.get(muscle)!;
        current.effectiveSets += workingSets.length * 0.5;
        current.dates.add(workout.date);
      }
    }));
  return groups.map((muscle) => ({ muscle, effectiveSets: totals.get(muscle)!.effectiveSets, days: totals.get(muscle)!.dates.size }));
};

export const unmappedExerciseNamesLastDays = (state: TrainingState, days = 7, today = localDate()) => {
  const names = new Map<string, string>();
  state.workouts
    .filter((workout) => workout.status === "completed" && dateInWindow(workout.date, days, today))
    .flatMap((workout) => workout.exercises)
    .filter((exercise) => exercise.sets.some(isRecordedWorkingSet) && !coverageTarget(state, exercise.name) && !NO_TRACKED_MUSCLE.test(exercise.name.toLowerCase().replace(/[-_]/g, " ")))
    .forEach((exercise) => {
      const trimmed = exercise.name.trim();
      const key = exerciseKey(trimmed);
      if (trimmed && key && !names.has(key)) names.set(key, trimmed);
    });
  return [...names.values()];
};

export const exerciseNamesNeedingCoverage = (state: TrainingState) => [...new Set(state.workouts
  .filter((workout) => workout.status === "completed")
  .flatMap((workout) => workout.exercises)
  .filter((exercise) => exercise.sets.some(isRecordedWorkingSet))
  .map((exercise) => exercise.name.trim())
  .filter((name) => name && !coverageTarget(state, name)))].sort((a, b) => a.localeCompare(b));

// Include saved/active workouts too; review is independent of completion.
export const exerciseMappingEntries = (state: TrainingState) => {
  const names = new Map<string, string>();
  state.workouts.forEach((workout) => workout.exercises.forEach((exercise) => {
    const name = exercise.name.trim();
    // "New exercise" is the empty one a blank workout starts with.
    if (name && name !== "New exercise" && !names.has(exerciseKey(name))) names.set(exerciseKey(name), name);
  }));
  Object.entries(state.exerciseMuscleOverrides).forEach(([key, target]) => {
    if (target.primary.length && !target.deletedAt && !names.has(key)) names.set(key, key);
  });
  return [...names].map(([key, name]) => ({ key, name,
    reviewed: Boolean(ownOverride(state.exerciseMuscleOverrides, key)?.primary.length && !ownOverride(state.exerciseMuscleOverrides, key)?.deletedAt),
    target: coverageTarget(state, name),
  })).sort((a, b) => a.name.localeCompare(b.name));
};

export const coverageExerciseKey = exerciseKey;

import { hasCompletedActivityWork, hasTrainingEvidence, performedActivityMeasure } from "./completion";
type ActivityTotals = { sessions: number; minutes: number; distanceKm: number; dates: string[]; minutesIncomplete: boolean; distanceIncomplete: boolean };
const emptyActivityTotals = (): ActivityTotals => ({ sessions: 0, minutes: 0, distanceKm: 0, dates: [], minutesIncomplete: false, distanceIncomplete: false });

export const activityBreakdownForLastDays = (state: TrainingState, unit: Unit, days = 7, today = localDate()) => {
  const result = { runs: emptyActivityTotals(), waterPolo: emptyActivityTotals(), rucks: { ...emptyActivityTotals(), loadDistance: 0, unit }, circuits: emptyActivityTotals() };
  const counted = new Map<ActivityTotals, Set<string>>([
    [result.runs, new Set()],
    [result.waterPolo, new Set()],
    [result.rucks, new Set()],
    [result.circuits, new Set()],
  ]);
  state.workouts.filter((workout) => workout.status === "completed" && dateInWindow(workout.date, days, today)).forEach((workout) => {
    let loggedCircuit = false;
    workout.cardio.forEach((item) => {
      // From a HYROX only the running counts here; its stations are not circuits.
      if (!hasCompletedActivityWork(item) || (workout.hyrox && item.activityType !== "run")) return;
      const totals = item.activityType === "run" ? result.runs : item.activityType === "water_polo" ? result.waterPolo : item.activityType === "ruck" ? result.rucks : item.activityType === "circuit" ? result.circuits : null;
      if (!totals) return;
      const measure = performedActivityMeasure(item);
      const minutes = measure.minutes ?? 0;
      const distance = measure.distanceKm ?? 0;
      if (measure.minutesIncomplete) totals.minutesIncomplete = true;
      if (measure.distanceIncomplete) totals.distanceIncomplete = true;
      const seen = counted.get(totals)!;
      if (!seen.has(workout.id)) {
        seen.add(workout.id);
        totals.sessions += 1;
      }
      totals.minutes += minutes;
      totals.distanceKm += distance;
      if (!totals.dates.includes(workout.date)) totals.dates.push(workout.date);
      if (totals === result.circuits) loggedCircuit = true;
      if (totals === result.rucks && item.ruckLoad !== null && distance > 0) result.rucks.loadDistance += convertWeight(item.ruckLoad, item.ruckLoadUnit, unit) * distance;
    });
    // A manually titled circuit still counts as a session when its movements
    // were logged as sets instead of as a circuit activity.
    if (!loggedCircuit && !workout.hyrox && hasTrainingEvidence(workout) && /\bcircuit\b/i.test(workout.name) && !/\bforce\b/i.test(workout.name) && !workout.cardio.some((item) => item.completed && item.activityType === "force") && workout.exercises.some((exercise) => exercise.sets.some((set) => set.completed && !set.skipped && !set.warmup))) {
      const seenCircuits = counted.get(result.circuits)!;
      if (!seenCircuits.has(workout.id)) {
        seenCircuits.add(workout.id);
        result.circuits.sessions += 1;
      }
      if (!result.circuits.dates.includes(workout.date)) result.circuits.dates.push(workout.date);
    }
  });
  return result;
};
