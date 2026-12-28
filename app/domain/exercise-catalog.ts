import { ownIconFor } from "./activity-icons";
import {
  makeBlankExercise,
  makeCardio,
  type CardioEntry,
  type CustomExerciseEntry,
  type ExerciseBlock,
  type ExerciseTrackingType,
  type TrainingState,
  type Unit,
} from "./training-types";

import { canonicalExerciseName, foldedName } from "./exercise-identity";
import { isAssistedName } from "./training-metrics";

export const PICKER_CATEGORIES = [
  "Recent",
  "All",
  "Chest",
  "Back",
  "Shoulders",
  "Arms",
  "Legs",
  "Core",
  "FORCE & Power",
  "Activity",
  "+ Custom",
] as const;

export type PickerCategory = (typeof PICKER_CATEGORIES)[number];

export const CUSTOM_CATEGORIES = [
  "Chest",
  "Back",
  "Shoulders",
  "Arms",
  "Legs",
  "Core",
  "FORCE & Power",
  "Activity",
] as const;

export const TRACKING_TYPE_OPTIONS: Array<{ value: ExerciseTrackingType; label: string; short: string }> = [
  { value: "weight_reps", label: "Weight & reps (barbell, dumbbell, machine)", short: "Weight and reps" },
  { value: "bodyweight_optional_load", label: "Bodyweight + optional added weight", short: "Bodyweight, weight optional" },
  { value: "bodyweight_reps", label: "Bodyweight reps only", short: "Bodyweight reps" },
  { value: "bodyweight_optional_load_time", label: "Timed hold + optional weight", short: "Timed hold" },
  { value: "weight_distance_time", label: "Loaded carry / sled / ruck (weight, distance, time)", short: "Carry or sled" },
  { value: "distance_time", label: "Cardio (distance & time)", short: "Distance and time" },
  { value: "time", label: "Sport / mobility / timed session", short: "Time only" },
];

export function trackingShortLabel(trackingType: ExerciseTrackingType): string {
  return TRACKING_TYPE_OPTIONS.find((opt) => opt.value === trackingType)?.short ?? "Weight and reps";
}

export interface CatalogExercise {
  id: number | string;
  slug: string;
  name: string;
  category: string;
  svg: string;
  trackingType: ExerciseTrackingType;
  aliases: string[];
  activityType?: CardioEntry["activityType"];
  isCustom?: boolean;
  tickOnly?: boolean;
  /** Only the drawing is shared: this is not the same exercise as the one in the list. */
  borrowedPicture?: boolean;
}

/** CrossFit is a circuit with a format, a clock and its own screen. */
export const CROSSFIT_ITEM: CatalogExercise = { id: "core-crossfit", slug: "own-crossfit", name: "CrossFit", category: "Activity", svg: "svgs/own-crossfit.svg", trackingType: "time", aliases: ["WOD", "Cross fit"], activityType: "circuit" };

const CORE_EXTRA_ACTIVITIES: CatalogExercise[] = [
  { id: "core-hike", slug: "hike", name: "Hike", category: "Activity", svg: "svgs/hike.svg", trackingType: "distance_time", aliases: ["Hiking", "Trail hike"], activityType: "hike" },
  { id: "core-grappling", slug: "grappling", name: "Grappling", category: "Activity", svg: "svgs/grappling.svg", trackingType: "time", aliases: ["BJJ", "Jiu-Jitsu", "Wrestling"], activityType: "grappling" },
  { id: "core-circuit", slug: "circuit", name: "Circuit", category: "Activity", svg: "svgs/circuit.svg", trackingType: "time", aliases: ["Conditioning circuit", "AMRAP", "EMOM"], activityType: "circuit" },
  { id: "core-mobility", slug: "mobility", name: "Mobility", category: "Activity", svg: "svgs/stretching.svg", trackingType: "time", aliases: ["Stretching", "Mobility drills", "Recovery"], activityType: "mobility" },
  { id: "core-other", slug: "other-activity", name: "Other activity", category: "Activity", svg: "svgs/other-activity.svg", trackingType: "time", aliases: ["Custom activity", "Sport"], activityType: "other" },
  // Last: a plain circuit keeps its own picture.
  CROSSFIT_ITEM,
];

/* Kept in code, not in exercises.json: phones that already cached that file would never see the change. */
const EXTRA_EXERCISES: CatalogExercise[] = [
  { id: "core-back-extension-90", slug: "back-extension-90", name: "90-Degree Back Extension Machine", category: "Core", svg: "svgs/back-extension-90.svg", trackingType: "bodyweight_optional_load", aliases: ["90 Degree Back Extension Machine"] },
  { id: "core-power-clean", slug: "power-clean", name: "Power Clean", category: "FORCE & Power", svg: "svgs/power-clean.svg", trackingType: "weight_reps", aliases: ["Barbell Power Clean", "Clean"] },
  { id: "core-sit-up", slug: "sit-up", name: "Sit-Up", category: "Core", svg: "svgs/sit-up.svg", trackingType: "bodyweight_optional_load", aliases: ["Situp", "Abdominal Sit-Up"] },
  { id: "core-dead-hang", slug: "dead-hang", name: "Dead Hang", category: "Back", svg: "svgs/dead-hang.svg", trackingType: "bodyweight_optional_load_time", aliases: ["Bar Hang", "Hang"] },
  { id: "core-wall-sit", slug: "wall-sit", name: "Wall Sit", category: "Legs", svg: "svgs/wall-sit.svg", trackingType: "bodyweight_optional_load_time", aliases: ["Wall Squat Hold"] },
  { id: "core-bird-dog", slug: "bird-dog", name: "Bird Dog", category: "Core", svg: "svgs/bird-dog.svg", trackingType: "bodyweight_reps", aliases: ["Bird Dogs"] },
  { id: "core-inverted-row", slug: "inverted-row", name: "Inverted Row", category: "Back", svg: "svgs/inverted-row.svg", trackingType: "bodyweight_optional_load", aliases: ["Bodyweight Row", "Australian Pull-Up"] },
];
const EXTRA_ALIASES = new Map([
  ["triceps-pushdown", ["Rope Triceps Pushdown", "Rope Tricep Pushdown"]],
  ["farmers-carry", ["Farmer Carry", "Farmers Carry", "Farmer's Walk"]],
  ["dumbbell-romanian-deadlift", ["Dumbbell Romanian Dead Lift", "DB Romanian Deadlift"]],
  ["medicine-ball-slams", ["Ball Slam", "Slam Ball"]],
]);

/** Listed as a timed activity in that file, but it is a hold done in sets, like a plank. */
const HOLDS = new Set(["side-plank"]);

const FALLBACK_CORE_ACTIVITIES: CatalogExercise[] = [
  { id: "fb-run", slug: "running", name: "Running / Intervals / Treadmill", category: "Activity", svg: "svgs/running.svg", trackingType: "distance_time", aliases: ["Run"], activityType: "run" },
  { id: "fb-walk", slug: "walking", name: "Walking / Treadmill Walk", category: "Activity", svg: "svgs/walking.svg", trackingType: "distance_time", aliases: ["Walk"], activityType: "walk" },
  { id: "fb-bike", slug: "cycling", name: "Indoor / Stationary Bike", category: "Activity", svg: "svgs/cycling.svg", trackingType: "distance_time", aliases: ["Bike"], activityType: "bike" },
  { id: "fb-row", slug: "rowing", name: "Rowing Machine", category: "Activity", svg: "svgs/rowing.svg", trackingType: "distance_time", aliases: ["Row"], activityType: "row" },
  { id: "fb-swim", slug: "swimming", name: "Swimming", category: "Activity", svg: "svgs/swimming.svg", trackingType: "distance_time", aliases: ["Swim"], activityType: "swim" },
  { id: "fb-ruck", slug: "ruck-march", name: "Ruck March", category: "FORCE & Power", svg: "svgs/ruck-march.svg", trackingType: "weight_distance_time", aliases: ["Ruck"], activityType: "ruck" },
  { id: "fb-force", slug: "sled-push-tank", name: "Sled Push / Tank M4", category: "FORCE & Power", svg: "svgs/sled-push-tank.svg", trackingType: "weight_distance_time", aliases: ["FORCE / Sled"], activityType: "force" },
  { id: "fb-water-polo", slug: "water-polo", name: "Water Polo", category: "Activity", svg: "svgs/water-polo.svg", trackingType: "time", aliases: ["Water polo"], activityType: "water_polo" },
  { id: "fb-soccer", slug: "football-soccer", name: "Soccer", category: "Activity", svg: "svgs/football-soccer.svg", trackingType: "time", aliases: ["Football"], activityType: "soccer" },
  { id: "fb-yoga", slug: "yoga", name: "Yoga", category: "Activity", svg: "svgs/yoga.svg", trackingType: "time", aliases: [], activityType: "yoga" },
  ...CORE_EXTRA_ACTIVITIES,
];

/** Artwork for an activity whose name has no picture of its own, such as "Easy aerobic run". */
export const activityTypeSvg = (type: CardioEntry["activityType"]): string =>
  FALLBACK_CORE_ACTIVITIES.find((item) => item.activityType === type)?.svg ?? "";

/** One activity chosen by its picture. It keeps the short name used on Today, so both ways add up in Progress. */
export const activityCatalogItem = (type: CardioEntry["activityType"]): CatalogExercise => ({
  id: `activity-${type}`, slug: "", name: makeCardio(type).name, category: "Activity", svg: activityTypeSvg(type),
  trackingType: type === "force" ? "weight_distance_time" : "time", aliases: [], activityType: type,
});

let cachedCatalogPromise: Promise<CatalogExercise[]> | null = null;
let cachedCatalogList: CatalogExercise[] | null = null;

export function getCachedExerciseCatalog(): CatalogExercise[] | null {
  return cachedCatalogList;
}

export async function loadExerciseCatalog(): Promise<CatalogExercise[]> {
  if (cachedCatalogList) return cachedCatalogList;
  if (!cachedCatalogPromise) {
    cachedCatalogPromise = (async () => {
      try {
        const res = await fetch("./assets/exercises/exercises.json");
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const raw = (await res.json()) as CatalogExercise[];
        const base = Array.isArray(raw) ? raw : [];
        const slugs = new Set(base.map((item) => item.slug));
        const merged = [
          ...base.map((item) => ({ ...item, ...(HOLDS.has(item.slug) ? { trackingType: "bodyweight_optional_load_time" as const } : {}), aliases: [...item.aliases, ...(EXTRA_ALIASES.get(item.slug) ?? [])] })),
          ...[...EXTRA_EXERCISES, ...CORE_EXTRA_ACTIVITIES].filter((extra) => !slugs.has(extra.slug)),
        ];
        cachedCatalogList = merged;
        return merged;
      } catch {
        cachedCatalogPromise = null;
        return FALLBACK_CORE_ACTIVITIES;
      }
    })();
  }
  return cachedCatalogPromise;
}

/* Redrawn in v176. The added number makes phones that saved the older, thinner drawing fetch the new one. */
const REDRAWN = new Set(["hike", "grappling", "circuit", "other-activity", "back-extension-90"]);

export function exerciseSvgUrl(svgOrSlug: string | null | undefined): string | null {
  if (!svgOrSlug) return null;
  const trimmed = svgOrSlug.trim();
  if (!trimmed) return null;
  const file = trimmed.replace(/^\/?assets\/exercises\//, "").replace(/^svgs\//, "").replace(/\.svg$/i, "");
  if (!file) return null;
  return `./assets/exercises/${file}.svg${REDRAWN.has(file) ? "?2" : ""}`;
}

export function normalizeExerciseLookup(value: string): string {
  return value.trim().toLowerCase().replace(/\s+/g, " ");
}

export function customEntryToCatalog(entry: CustomExerciseEntry): CatalogExercise {
  const picture = entry.svgSlug || (entry.category === "Activity" ? ownIconFor(entry.name) : "");
  return {
    id: entry.id,
    slug: entry.svgSlug ?? entry.id,
    name: entry.name,
    category: entry.category,
    svg: picture ? `svgs/${picture.replace(/^svgs\//, "").replace(/\.svg$/i, "")}.svg` : "",
    trackingType: entry.trackingType,
    aliases: [],
    isCustom: true,
    ...(entry.tickOnly ? { tickOnly: true } : {}),
  };
}

export function findCatalogMatch(
  name: string,
  catalog: readonly CatalogExercise[],
  customExercises: readonly CustomExerciseEntry[] = [],
  aliases: Record<string, string> = {},
): CatalogExercise | null {
  const norm = normalizeExerciseLookup(name);
  if (!norm) return null;
  // Same resolver as history and PRs: ignores case and never reads inherited keys such as "constructor".
  const canonical = normalizeExerciseLookup(canonicalExerciseName(name, aliases));
  const aliasedTarget = canonical !== norm ? canonical : null;

  for (const custom of customExercises) {
    if (custom.deletedAt) continue;
    const cn = normalizeExerciseLookup(custom.name);
    if (cn === norm || (aliasedTarget && cn === aliasedTarget)) {
      return customEntryToCatalog(custom);
    }
  }

  for (const item of catalog) {
    const itemNorm = normalizeExerciseLookup(item.name);
    if (itemNorm === norm || (aliasedTarget && itemNorm === aliasedTarget)) return item;
    if (item.aliases.some((alias) => {
      const aNorm = normalizeExerciseLookup(alias);
      return aNorm === norm || (aliasedTarget && aNorm === aliasedTarget);
    })) {
      return item;
    }
  }
  // Last, a spelling that differs only by punctuation, spacing or plural.
  const folded = compactName(aliasedTarget ?? name);
  const found = folded && catalog.find((item) => compactNamesOf(item).includes(folded));
  if (found) return found;
  // A close variation borrows the picture but keeps its own name, so the two are never mixed up in lists.
  const lookalike = catalog.find((item) => item.slug === BORROWED_PICTURES.get(folded));
  return lookalike ? { ...lookalike, name: name.trim(), aliases: [], borrowedPicture: true } : null;
}

/** Short or looser names people type, with the closest drawing. Written as compactName leaves them: no spaces, no plurals. */
const BORROWED_PICTURES = new Map(Object.entries({
  "back-extension": ["45degreebackextension", "45degreebackextensionmachine", "hyperextension"],
  "bench-press": ["bench", "flatbench", "flatbenchpress"],
  "incline-bench-press": ["inclinebench", "inclinebenchpress", "inclinepress"],
  "incline-dumbbell-press": ["inclinedumbbellbench", "inclinedumbbellbenchpress"],
  "dumbbell-bench-press": ["dumbbellpress", "dumbbellbench"],
  "pec-deck": ["chestfly", "machinechestfly", "machinefly"],
  "cable-fly": ["cablecrossover", "cablechestfly"],
  "back-squat": ["squat", "barbellsquat"],
  "bodyweight-squat": ["airsquat"],
  "bulgarian-split-squat": ["splitsquat"],
  "walking-lunge": ["lunge", "bodyweightlunge"],
  "lying-leg-curl": ["legcurl", "legcurlmachine", "lyinghamstringcurl"],
  "hip-abduction": ["hipabduction", "hipabductionmachine"],
  "hip-adduction": ["hipadduction", "hipadductionmachine"],
  "dumbbell-shoulder-press": ["shoulderpress"],
  "overhead-press": ["ohp", "barbellshoulderpress"],
  "lateral-raise": ["sideraise", "sidelateralraise"],
  "reverse-pec-deck": ["reversefly", "machinereversefly"],
  "barbell-row": ["bentoverrow"],
  "seated-cable-row": ["seatedrow"],
  "dumbbell-row": ["onearmdumbbellrow", "onearmrow", "singlearmrow"],
  "bicep-curl": ["curl", "dumbbellcurl"],
  "low-cable-triceps-extension": ["tricepextension", "cabletricepextension"],
  "triceps-pushdown": ["triceppressdown"],
  "crunch": ["crunch", "crunche"],
}).flatMap(([slug, names]) => names.map((name) => [name, slug] as const)));

const compactName = (value: string) => foldedName(value).replaceAll(" ", "");
const compactNames = new WeakMap<CatalogExercise, string[]>();
function compactNamesOf(item: CatalogExercise): string[] {
  let names = compactNames.get(item);
  if (!names) {
    names = [item.name, ...item.aliases].map(compactName);
    compactNames.set(item, names);
  }
  return names;
}

/** One key per pickable exercise. A borrowed picture keeps its own name, so the name is part of the key. */
export const catalogItemKey = (item: CatalogExercise) => `${item.isCustom ? "c" : "b"}:${item.slug}:${normalizeExerciseLookup(item.name)}`;

export function recentCatalogItems(
  state: Pick<TrainingState, "workouts" | "customExercises" | "exerciseAliases">,
  catalog: readonly CatalogExercise[],
  limit = 20,
): CatalogExercise[] {
  const sorted = [...state.workouts]
    // HYROX segments are "Run 1", "Run 2" and so on: nobody adds those one at a time.
    .filter((w) => !w.isTemplate && !w.hyrox && w.status !== "planned" && w.status !== "skipped")
    .sort((a, b) => (b.completedAt ?? b.updatedAt ?? b.date).localeCompare(a.completedAt ?? a.updatedAt ?? a.date));

  const seen = new Set<string>();
  const results: CatalogExercise[] = [];
  const customList = state.customExercises ?? [];
  /** Two spellings of one exercise are one row, whether they were logged as an exercise or an activity. */
  const add = (item: CatalogExercise) => { if (!results.some((shown) => catalogItemKey(shown) === catalogItemKey(item))) results.push(item); };

  for (const workout of sorted) {
    for (const ex of workout.exercises) {
      const name = ex.name.trim();
      if (!name || name === "New exercise") continue;
      const key = normalizeExerciseLookup(name);
      if (seen.has(key)) continue;
      seen.add(key);
      const matched = findCatalogMatch(name, catalog, customList, state.exerciseAliases);
      if (matched && !matched.borrowedPicture) {
        add(matched);
      } else {
        const isBw = ex.sets.some((s) => s.loadType === "bodyweight");
        const isAdded = ex.sets.some((s) => s.weightMode === "added");
        results.push({
          id: `recent-${key}`,
          slug: "",
          name,
          category: "Recent",
          svg: matched?.svg ?? "",
          trackingType: isBw ? (isAdded ? "bodyweight_optional_load" : "bodyweight_reps") : "weight_reps",
          aliases: [],
        });
      }
      if (results.length >= limit) return results;
    }
    for (const act of workout.cardio) {
      const name = act.name.trim();
      if (!name) continue;
      const key = normalizeExerciseLookup(name);
      if (seen.has(key)) continue;
      seen.add(key);
      const matched = findCatalogMatch(name, catalog, customList, state.exerciseAliases);
      if (matched) {
        add(matched);
      } else {
        results.push({
          id: `recent-${key}`,
          slug: "",
          name,
          category: "Activity",
          svg: activityTypeSvg(act.activityType),
          trackingType: act.activityType === "ruck" || act.activityType === "force" ? "weight_distance_time" : "time",
          aliases: [],
          activityType: act.activityType,
        });
      }
      if (results.length >= limit) return results;
    }
  }
  return results;
}

const SLUG_ACTIVITY_MAP: Record<string, CardioEntry["activityType"]> = {
  "ruck-march": "ruck",
  "running": "run",
  "walking": "walk",
  "cycling": "bike",
  "rowing": "row",
  "swimming": "swim",
  "water-polo": "water_polo",
  "football-soccer": "soccer",
  "yoga": "yoga",
  "stretching": "mobility",
  "20m-rush": "force",
  "sled-push-tank": "force",
  "backward-sled-drag": "force",
  "farmers-carry": "force",
  "suitcase-carry": "force",
  "sandbag-carry": "force",
};

export function buildWorkoutItemFromCatalog(
  item: CatalogExercise,
  unit: Unit,
  defaultRestSec: number,
): { kind: "exercise"; exercise: ExerciseBlock } | { kind: "activity"; activity: CardioEntry } {
  const tt = item.trackingType;
  if (tt === "weight_reps" || tt === "bodyweight_optional_load" || tt === "bodyweight_reps" || tt === "bodyweight_optional_load_time") {
    const exercise = makeBlankExercise(unit, defaultRestSec);
    exercise.name = item.name;
    const assisted = isAssistedName(item.name);
    const loadType = tt === "weight_reps" && !assisted ? "weighted" : "bodyweight";
    const weightMode =
      assisted ? "assisted" : tt === "weight_reps"
        ? (/\b(dumbbell|db|kettlebell|kb|single[- ]arm|one[- ]arm)\b/i.test(item.name) ? "per_hand" : "total")
        : tt === "bodyweight_optional_load" || tt === "bodyweight_optional_load_time"
          ? "added"
          : "total";
    exercise.sets = exercise.sets.map((s) => ({ ...s, loadType, weightMode }));
    return { kind: "exercise", exercise };
  }

  const mappedType: CardioEntry["activityType"] =
    item.activityType
    // A custom Time activity only borrows the picture; the icon must not turn it into that sport.
    ?? (item.isCustom && tt === "time" ? undefined : SLUG_ACTIVITY_MAP[item.slug])
    ?? (tt === "weight_distance_time" ? "force" : "other");

  const activity = { ...makeCardio(mappedType, item.name), ruckLoadUnit: unit, effortLoadUnit: unit };
  if (item.tickOnly) activity.tickOnly = true;
  if (tt === "weight_distance_time" && mappedType === "force") {
    activity.loggingStyle = "efforts";
  }
  return { kind: "activity", activity };
}
