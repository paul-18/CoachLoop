import { parseExactReps, performedReps, performedWeight } from "./completion";
import { convertWeight, exerciseIdentity } from "./training-metrics";
import type { ExerciseBlock, TrainingSet, TrainingState, Unit, WorkoutSession } from "./training-types";

export type ImportDiffBadge = {
  label: string;
  tone: "up" | "down" | "neutral" | "warn" | "new";
};

export type ExerciseImportDiff = {
  status: "new" | "same" | "changed" | "warning";
  lastDate: string | null;
  lastSummary: string | null;
  badges: ImportDiffBadge[];
  hallucinationWarning?: string;
  hallucinationWarnings: string[];
};

function parseRepMetric(raw: string): number | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const exact = parseExactReps(trimmed);
  if (exact !== null) return exact;
  const range = /^(\d{1,4})\s*-\s*(\d{1,4})$/.exec(trimmed);
  if (range) {
    const low = Number(range[1]);
    const high = Number(range[2]);
    if (Number.isFinite(low) && Number.isFinite(high)) return (low + high) / 2;
  }
  return null;
}

function medianValue(values: number[]): number | null {
  if (!values.length) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1 ? sorted[mid]! : (sorted[mid - 1]! + sorted[mid]!) / 2;
}

function roundOne(value: number): number {
  return Math.round(value * 10) / 10;
}

function formatDeltaNumber(value: number): string {
  const rounded = roundOne(value);
  return rounded > 0 ? `+${rounded}` : String(rounded);
}

/** 10, 8 and 8 is "8-10", so "+2 reps" beside it makes sense. */
function repsText(reps: string[]): string {
  if (new Set(reps).size < 2) return reps[0] ?? "?";
  const numbers = reps.map(parseExactReps);
  return numbers.every((value) => value !== null) ? `${Math.min(...numbers)}-${Math.max(...numbers)}` : reps.join(", ");
}

function findLastCompletedMatch(
  state: TrainingState,
  exerciseName: string,
): { date: string; exercise: ExerciseBlock; sets: TrainingSet[] } | null {
  const targetId = exerciseIdentity(exerciseName, state.exerciseAliases);
  if (!targetId) return null;
  const sortedWorkouts = [...state.workouts]
    .filter((workout) => workout.status === "completed")
    .sort((a, b) =>
      b.date.localeCompare(a.date)
      || (b.completedAt ?? b.updatedAt ?? b.createdAt).localeCompare(a.completedAt ?? a.updatedAt ?? a.createdAt),
    );
  for (const workout of sortedWorkouts) {
    for (const candidate of workout.exercises) {
      if (exerciseIdentity(candidate.name, state.exerciseAliases) !== targetId) continue;
      const working = candidate.sets.filter((set) => set.completed && !set.skipped && !set.warmup);
      if (working.length > 0) return { date: workout.date, exercise: candidate, sets: working };
    }
  }
  for (const workout of sortedWorkouts) {
    for (const candidate of workout.exercises) {
      if (exerciseIdentity(candidate.name, state.exerciseAliases) !== targetId) continue;
      const anyDone = candidate.sets.filter((set) => set.completed && !set.skipped);
      if (anyDone.length > 0) return { date: workout.date, exercise: candidate, sets: anyDone };
    }
  }
  return null;
}

function topWeightedSet(
  sets: TrainingSet[],
  getWeight: (set: TrainingSet) => number | null,
): { weight: number; unit: Unit; weightMode: TrainingSet["weightMode"] } | null {
  let best: { weight: number; unit: Unit; weightMode: TrainingSet["weightMode"] } | null = null;
  for (const set of sets) {
    if (set.loadType !== "weighted") continue;
    const weight = getWeight(set);
    if (weight === null || !Number.isFinite(weight)) continue;
    const weightInLb = set.unit === "kg" ? convertWeight(weight, "kg", "lb") : weight;
    const bestInLb = best ? (best.unit === "kg" ? convertWeight(best.weight, "kg", "lb") : best.weight) : -1;
    if (!best || weightInLb > bestInLb) {
      best = { weight, unit: set.unit, weightMode: set.weightMode };
    }
  }
  return best;
}

export function computeExerciseImportDiff(
  state: TrainingState,
  exercise: ExerciseBlock,
): ExerciseImportDiff {
  const prior = findLastCompletedMatch(state, exercise.name);
  if (!prior) {
    return {
      status: "new",
      lastDate: null,
      lastSummary: null,
      badges: [{ label: "New exercise", tone: "new" }],
      hallucinationWarnings: [],
    };
  }

  const importedAll = exercise.sets;
  const importedWorkingRaw = importedAll.filter((set) => !set.warmup);
  const warmupOnlyImport = importedWorkingRaw.length === 0;
  const importedWorking = warmupOnlyImport ? importedAll : importedWorkingRaw;
  const lastWorking = prior.sets;

  const badges: ImportDiffBadge[] = [];
  const hallucinationWarnings: string[] = [];

  const importedTop = warmupOnlyImport ? null : topWeightedSet(importedWorking, (set) => set.plannedWeight);
  const lastTop = topWeightedSet(lastWorking, (set) => performedWeight(set));
  if (importedTop && lastTop) {
    if (importedTop.weightMode !== lastTop.weightMode) {
      badges.push({ label: "Load mode changed", tone: "neutral" });
    } else {
      const lastConverted = convertWeight(lastTop.weight, lastTop.unit, importedTop.unit);
      const weightDelta = roundOne(importedTop.weight - lastConverted);
      if (Math.abs(weightDelta) >= 0.1) {
        const ratio = lastConverted > 0 ? weightDelta / lastConverted : 0;
        const bigJump = lastConverted > 0 && Math.abs(ratio) >= 0.2;
        badges.push({
          label: `${formatDeltaNumber(weightDelta)} ${importedTop.unit}`,
          tone: bigJump ? "warn" : weightDelta > 0 ? "up" : "down",
        });
        if (bigJump) {
          hallucinationWarnings.push(`Large load ${weightDelta > 0 ? "jump" : "drop"} (${Math.round(Math.abs(ratio) * 100)}%) vs. ${prior.date}`);
        }
      }
    }
  }

  const importedReps = importedWorking
    .map((set) => parseRepMetric(set.plannedReps))
    .filter((value): value is number => value !== null);
  const lastReps = lastWorking
    .map((set) => parseRepMetric(performedReps(set)))
    .filter((value): value is number => value !== null);
  const medianImportedReps = medianValue(importedReps);
  const medianLastReps = medianValue(lastReps);
  if (!warmupOnlyImport && medianImportedReps !== null && medianLastReps !== null) {
    const repDelta = roundOne(medianImportedReps - medianLastReps);
    if (Math.abs(repDelta) >= 1) {
      const absDelta = Math.abs(repDelta);
      const bigRepDelta = absDelta >= 6;
      badges.push({
        label: `${formatDeltaNumber(repDelta)} ${absDelta === 1 ? "rep" : "reps"}`,
        tone: bigRepDelta ? "warn" : repDelta > 0 ? "up" : "down",
      });
      if (bigRepDelta) {
        hallucinationWarnings.push(`Large rep ${repDelta > 0 ? "jump" : "drop"} (${formatDeltaNumber(repDelta)} reps) vs. ${prior.date}`);
      }
    }
  }

  const setDelta = importedWorking.length - lastWorking.length;
  if (!warmupOnlyImport && setDelta !== 0) {
    const absSetDelta = Math.abs(setDelta);
    badges.push({
      label: `${setDelta > 0 ? "+" : ""}${setDelta} ${absSetDelta === 1 ? "set" : "sets"}`,
      tone: setDelta > 0 ? "up" : "down",
    });
  }

  if (!badges.length) {
    badges.push({ label: warmupOnlyImport ? "Warm-up only" : "Matches last session", tone: "neutral" });
  }

  const lastRepText = repsText(lastWorking.map((set) => (performedReps(set) || set.plannedReps).trim()).filter(Boolean));
  const displayUnit = importedTop?.unit ?? lastTop?.unit ?? "lb";
  const convertedLastWeight = lastTop ? roundOne(convertWeight(lastTop.weight, lastTop.unit, displayUnit)) : null;
  const lastWeightLabel = lastTop && convertedLastWeight !== null
    ? lastTop.unit !== displayUnit
      ? ` @ ${convertedLastWeight} ${displayUnit} (${roundOne(lastTop.weight)} ${lastTop.unit})`
      : ` @ ${roundOne(lastTop.weight)} ${lastTop.unit}`
    : "";
  const lastSummary = `${lastWorking.length} × ${lastRepText}${lastWeightLabel}`;
  const hallucinationWarning = hallucinationWarnings.length ? hallucinationWarnings.join(" · ") : undefined;
  const status: ExerciseImportDiff["status"] = hallucinationWarnings.length > 0 || badges.some((badge) => badge.tone === "warn")
    ? "warning"
    : badges.every((badge) => badge.tone === "neutral")
      ? "same"
      : "changed";

  return {
    status,
    lastDate: prior.date,
    lastSummary,
    badges,
    hallucinationWarnings,
    ...(hallucinationWarning ? { hallucinationWarning } : {}),
  };
}

export function summarizeWorkoutImportDiff(
  state: TrainingState,
  workout: WorkoutSession,
): { newCount: number; warningCount: number; changedCount: number; upCount: number; downCount: number } {
  let newCount = 0;
  let warningCount = 0;
  let changedCount = 0;
  // More on one count and less on another, such as heavier for fewer reps, is neither.
  let upCount = 0;
  let downCount = 0;
  for (const exercise of workout.exercises) {
    const diff = computeExerciseImportDiff(state, exercise);
    if (diff.status === "new") newCount += 1;
    else if (diff.status === "warning") warningCount += 1;
    else if (diff.status === "changed") {
      changedCount += 1;
      const tones = new Set(diff.badges.map((badge) => badge.tone).filter((tone) => tone !== "neutral"));
      if (tones.size === 1 && tones.has("up")) upCount += 1;
      else if (tones.size === 1 && tones.has("down")) downCount += 1;
    }
  }
  return { newCount, warningCount, changedCount, upCount, downCount };
}
