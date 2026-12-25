import { canonicalExerciseName, exerciseIdentity } from "./exercise-identity";
import { localDateDaysEarlier } from "./training-insights";
import { convertWeight, hasAddedLoad, performedWeight, repEvidence } from "./training-metrics";
import { localDate, type LoadType, type TrainingState, type Unit, type WeightMode } from "./training-types";

export interface ExerciseComparisonPoint {
  display: string;
  date: string;
  e1rm: number;
}

export interface ExerciseComparisonEntry {
  key: string;
  name: string;
  family: string;
  familyLabel: string;
  previous: ExerciseComparisonPoint | null;
  latest: ExerciseComparisonPoint;
  best: ExerciseComparisonPoint;
  trendLabel: string | null;
}

function loadFamilyLabel(loadType: LoadType, weightMode: WeightMode): string {
  if (loadType === "bodyweight") {
    return weightMode === "added" ? "Bodyweight + added" : "Bodyweight";
  }
  if (loadType === "weighted") {
    if (weightMode === "per_hand") return "Per hand (each)";
    if (weightMode === "added") return "Added load";
    return "Total load";
  }
  return "Unrecorded load";
}

function estimateSetScore(weight: number | null, reps: number, loadType: LoadType, weightMode: WeightMode): number {
  if (loadType === "bodyweight") {
    if (weightMode === "added" && weight !== null && weight > 0) {
      return reps <= 1 || reps > 10 ? weight : weight * (1 + reps / 30);
    }
    return reps;
  }
  if (weight === null || weight <= 0) return reps;
  return reps <= 1 || reps > 10 ? weight : weight * (1 + reps / 30);
}

function formatSetDisplay(
  loadType: LoadType,
  weight: number | null,
  reps: number,
  unit: Unit,
  weightMode: WeightMode,
): string {
  if (loadType === "bodyweight") {
    return weightMode === "added" && weight !== null
      ? `BW + ${weight} ${unit} × ${reps}`
      : `BW × ${reps}`;
  }
  if (loadType === "weighted" && weight !== null) {
    const suffix = weightMode === "per_hand" ? " each" : weightMode === "added" ? " added" : "";
    return `${weight} ${unit}${suffix} × ${reps}`;
  }
  return `${reps} reps`;
}

export function exerciseComparisons(
  state: TrainingState,
  unit: Unit,
  today = localDate(),
): ExerciseComparisonEntry[] {
  const cutoff42 = localDateDaysEarlier(41, today);

  interface SessionBest {
    date: string;
    order: number;
    display: string;
    e1rm: number;
  }

  const buckets = new Map<
    string,
    {
      name: string;
      family: string;
      familyLabel: string;
      loadType: LoadType;
      sessions: SessionBest[];
    }
  >();

  let seq = 0;
  const completed = [...state.workouts]
    .filter((w) => w.status === "completed" && w.date <= today)
    .sort((a, b) => a.date.localeCompare(b.date) || (a.completedAt ?? "").localeCompare(b.completedAt ?? ""));

  for (const w of completed) {
    const perWorkoutBest = new Map<string, { name: string; family: string; familyLabel: string; loadType: LoadType; best: SessionBest }>();
    for (const ex of w.exercises) {
      const idKey = exerciseIdentity(ex.name, state.exerciseAliases);
      if (!idKey) continue;
      const displayName = canonicalExerciseName(ex.name, state.exerciseAliases) || ex.name.trim();

      for (const s of ex.sets) {
        if (!s.completed || s.skipped || s.warmup) continue;
        if (s.loadType === "unrecorded" || s.weightMode === "assisted") continue;
        const evidence = repEvidence(s);
        if (evidence === null) continue;
        const { reps, perSide } = evidence;
        const rawWeight = performedWeight(s);
        // Typed and imported "Bodyweight + 25 lb" sets are the same lift.
        const loadType: LoadType = hasAddedLoad(s, rawWeight) ? "bodyweight" : s.loadType;
        if (s.loadType === "weighted" && (rawWeight === null || rawWeight <= 0)) continue;

        const normWeight = rawWeight !== null ? Number(convertWeight(rawWeight, s.unit, unit).toFixed(1)) : null;
        const e1rm = estimateSetScore(normWeight, reps, loadType, s.weightMode);
        const family = `${loadType}:${s.weightMode}${perSide ? ":side" : ""}`;
        const key = `${idKey}::${family}`;
        const existing = perWorkoutBest.get(key);
        if (!existing || e1rm > existing.best.e1rm) {
          perWorkoutBest.set(key, {
            name: displayName,
            family,
            familyLabel: `${loadFamilyLabel(loadType, s.weightMode)}${perSide ? " · per side" : ""}`,
            loadType,
            best: {
              date: w.date,
              order: seq++,
              display: `${formatSetDisplay(loadType, normWeight, reps, unit, s.weightMode)}${perSide ? "/side" : ""}`,
              e1rm: Number(e1rm.toFixed(1)),
            },
          });
        }
      }
    }

    for (const [key, entry] of perWorkoutBest.entries()) {
      let bucket = buckets.get(key);
      if (!bucket) {
        bucket = {
          name: entry.name,
          family: entry.family,
          familyLabel: entry.familyLabel,
          loadType: entry.loadType,
          sessions: [],
        };
        buckets.set(key, bucket);
      }
      bucket.sessions.push(entry.best);
    }
  }

  const out: ExerciseComparisonEntry[] = [];
  for (const [key, bucket] of buckets.entries()) {
    if (bucket.sessions.length === 0) continue;
    const latest = bucket.sessions[bucket.sessions.length - 1]!;
    const previous = bucket.sessions.length >= 2 ? bucket.sessions[bucket.sessions.length - 2]! : null;
    let best = bucket.sessions[0]!;
    for (const s of bucket.sessions) {
      if (s.e1rm > best.e1rm || (s.e1rm === best.e1rm && s.date > best.date)) best = s;
    }

    let trendLabel: string | null = null;
    const recent = bucket.sessions.filter((s) => s.date >= cutoff42);
    if (recent.length >= 2) {
      const first = recent[0]!;
      const last = recent[recent.length - 1]!;
      const diff = Number((last.e1rm - first.e1rm).toFixed(1));
      if (bucket.loadType === "weighted" || bucket.family === "bodyweight:added") {
        const rounded = Math.round(diff);
        if (rounded > 0) trendLabel = `↑ +${rounded} ${unit} est. since ${first.date}`;
        else if (rounded < 0) trendLabel = `↓ ${rounded} ${unit} est. since ${first.date}`;
        else trendLabel = `Steady since ${first.date}`;
      } else {
        if (diff > 0) trendLabel = `↑ +${diff} reps since ${first.date}`;
        else if (diff < 0) trendLabel = `↓ ${diff} reps since ${first.date}`;
        else trendLabel = `Steady since ${first.date}`;
      }
    }

    out.push({
      key,
      name: bucket.name,
      family: bucket.family,
      familyLabel: bucket.familyLabel,
      previous: previous ? { display: previous.display, date: previous.date, e1rm: previous.e1rm } : null,
      latest: { display: latest.display, date: latest.date, e1rm: latest.e1rm },
      best: { display: best.display, date: best.date, e1rm: best.e1rm },
      trendLabel,
    });
  }

  return out.sort((a, b) => b.latest.date.localeCompare(a.latest.date) || a.name.localeCompare(b.name));
}
