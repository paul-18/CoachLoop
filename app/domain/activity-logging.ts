import { hasCompletedActivityWork, performedDistance, performedDuration, roundedMeasure } from "./completion";
import { makeCardio, uid, type ActivityEffort, type CardioEntry } from "./training-types";

const SEGMENT_INCOMPATIBLE_TYPES = new Set<CardioEntry["activityType"]>(["mobility", "yoga", "soccer", "grappling", "water_polo"]);

/** Done in rounds: a round counter makes sense next to the time. */
export const ROUND_TYPES = new Set<CardioEntry["activityType"]>(["circuit", "force", "grappling", "water_polo"]);
const ELEVATION_TYPES = new Set<CardioEntry["activityType"]>(["run", "ruck", "hike", "walk", "bike"]);
const DISTANCE_TYPES = new Set<CardioEntry["activityType"]>(["run", "walk", "hike", "swim", "bike", "row", "ruck", "other"]);
const PACE_TYPES = new Set<CardioEntry["activityType"]>(["run", "ruck", "hike", "walk", "swim", "row"]);

/** F-2: Clears activity-type-specific data (efforts, segments, moves, ruck load, speed, elevation, distance, pace) that does not belong to nextType. */
export function sanitizeActivityForTypeChange(
  activity: CardioEntry,
  nextType: CardioEntry["activityType"],
  now = new Date().toISOString(),
): CardioEntry {
  const defaultPrevName = makeCardio(activity.activityType).name;
  const shouldRename = !activity.name.trim() || activity.name === "Custom activity" || activity.name === defaultPrevName;
  const keepEfforts = nextType === "force" || nextType === "other";
  const keepSegments = !SEGMENT_INCOMPATIBLE_TYPES.has(nextType) && nextType !== "force";
  const keepRoundsDone = ROUND_TYPES.has(nextType);
  const clearingStructuredWork = (!keepSegments && Boolean(activity.segments?.length))
    || (!keepEfforts && Boolean(activity.efforts?.length))
    || (!keepRoundsDone && (activity.roundsDone ?? 0) > 0);
  const prevDuration = clearingStructuredWork ? performedDuration(activity) : null;
  const prevDistance = clearingStructuredWork ? performedDistance(activity) : null;
  const hadCompletedWork = clearingStructuredWork && !activity.skipped && hasCompletedActivityWork(activity);
  const clearIntervals = SEGMENT_INCOMPATIBLE_TYPES.has(nextType) || nextType === "force";
  const clearedEffortIds = !keepEfforts ? (activity.efforts ?? []).map((item) => item.id) : [];
  const clearedSegmentIds = !keepSegments ? (activity.segments ?? []).map((item) => item.id) : [];
  const clearedMoveIds = nextType !== "mobility" ? activity.mobilityMoves.map((item) => item.id) : [];
  const deletedEffortIds = [...new Set([...(activity.deletedEffortIds ?? []), ...clearedEffortIds])];
  const deletedSegmentIds = [...new Set([...(activity.deletedSegmentIds ?? []), ...clearedSegmentIds])];
  const deletedMobilityMoveIds = [...new Set([...(activity.deletedMobilityMoveIds ?? []), ...clearedMoveIds])];
  return {
    ...activity,
    activityType: nextType,
    loggingStyle: SEGMENT_INCOMPATIBLE_TYPES.has(nextType) || nextType === "force" || nextType === "circuit"
      ? "routine"
      : (nextType === "other" && keepEfforts && (activity.efforts?.length ?? 0) > 0 ? "efforts" : "single"),
    ...(shouldRename ? { name: makeCardio(nextType).name } : {}),
    ...(clearIntervals ? { intervals: "" } : {}),
    ...(clearingStructuredWork || clearIntervals ? { completedAsPlanned: false } : {}),
    ...(hadCompletedWork ? { completed: true } : {}),
    efforts: keepEfforts ? activity.efforts : [],
    segments: keepSegments ? activity.segments : [],
    ...(deletedEffortIds.length ? { deletedEffortIds } : {}),
    ...(deletedSegmentIds.length ? { deletedSegmentIds } : {}),
    ...(deletedMobilityMoveIds.length ? { deletedMobilityMoveIds } : {}),
    roundsDone: keepRoundsDone ? activity.roundsDone : undefined,
    extraReps: nextType === "circuit" ? activity.extraReps : undefined,
    roundMinutes: keepRoundsDone ? activity.roundMinutes : undefined,
    mobilityMoves: nextType === "mobility" ? activity.mobilityMoves : [],
    ruckLoad: nextType === "ruck" ? activity.ruckLoad : null,
    speedKmh: nextType === "bike" ? (activity.speedKmh ?? null) : null,
    elevationM: ELEVATION_TYPES.has(nextType) ? activity.elevationM : null,
    plannedDistanceKm: DISTANCE_TYPES.has(nextType) ? activity.plannedDistanceKm : null,
    actualDurationMin: activity.actualDurationMin ?? (prevDuration !== null ? roundedMeasure(prevDuration) : null),
    actualDistanceKm: DISTANCE_TYPES.has(nextType) ? (activity.actualDistanceKm ?? (prevDistance !== null ? roundedMeasure(prevDistance) : null)) : null,
    pace: PACE_TYPES.has(nextType) ? activity.pace : "",
    updatedAt: now,
  };
}

export const effortHasData = (effort: ActivityEffort) =>
  effort.completed
  || effort.actualDistanceM != null
  || effort.actualDurationSec != null
  || effort.actualLoad != null
  || effort.plannedDistanceM != null
  || effort.plannedDurationSec != null
  || effort.plannedLoad != null
  || effort.actualLevel != null
  || effort.plannedLevel != null;

export const activityLoggingStyle = (activity: CardioEntry): "single" | "routine" | "efforts" => {
  // Respect an explicit switch back to Single/Intervals when no efforts carry logged or planned data.
  if (activity.loggingStyle === "single" && !activity.efforts?.some(effortHasData)) return "single";
  // Old custom activities had no logging style. Infer a useful view without rewriting them.
  if ((activity.efforts?.length ?? 0) > 0) return "efforts";
  if (activity.loggingStyle === "efforts") return "efforts";
  if (activity.loggingStyle === "routine") return "routine";
  if (activity.loggingStyle === "single") return "single";
  if (["mobility", "circuit", "force", "soccer", "grappling", "yoga", "water_polo"].includes(activity.activityType)) return "routine";
  if (activity.activityType === "other" && /\b(drag|carry|sled|sprint|shuttle|push|pull)\b/i.test(activity.name)) return "efforts";
  return activity.loggingStyle ?? "single";
};

export const makeActivityEffort = (): ActivityEffort => ({
  id: uid("effort"), plannedDistanceM: null, actualDistanceM: null,
  plannedDurationSec: null, actualDurationSec: null,
  plannedLoad: null, actualLoad: null, completed: false,
});

export const completeActivityEffort = (effort: ActivityEffort): ActivityEffort => ({
  ...effort, completed: true,
  actualDistanceM: effort.actualDistanceM ?? effort.plannedDistanceM,
  actualDurationSec: effort.actualDurationSec ?? effort.plannedDurationSec,
  actualLoad: effort.actualLoad ?? effort.plannedLoad,
  ...(effort.plannedLevel != null ? { actualLevel: effort.actualLevel ?? effort.plannedLevel } : {}),
});

const levelPart = (effort: ActivityEffort, which: "done" | "planned") => {
  const value = which === "planned" ? effort.plannedLevel : effort.actualLevel ?? effort.plannedLevel;
  return value == null ? "" : `level ${value}${which === "done" && effort.completed && effort.actualLevel == null ? " (planned)" : ""}`;
};

/** Whether any set uses a resistance level; ordinary sleds never show or mention one. */
export const usesLevel = (efforts: readonly ActivityEffort[] | undefined) => Boolean(efforts?.some((effort) => effort.plannedLevel != null || effort.actualLevel != null));

/** "20 m · 150 lb · 40 sec" for one set, as done (falling back to the plan) or as planned. */
export function effortText(effort: ActivityEffort, unit: string, which: "done" | "planned" = "done"): string {
  const part = (actual: number | null, planned: number | null, word: string) => {
    const value = which === "planned" ? planned : actual ?? planned;
    // A finished set that never got its own number says so instead of passing the plan off as a result.
    return value === null ? "" : `${value} ${word}${which === "done" && effort.completed && actual === null ? " (planned)" : ""}`;
  };
  return [part(effort.actualDistanceM, effort.plannedDistanceM, "m"), part(effort.actualLoad, effort.plannedLoad, unit), levelPart(effort, which), part(effort.actualDurationSec, effort.plannedDurationSec, "sec")].filter(Boolean).join(" · ");
}

/** The same sets in a row read as one: "4 × 20 m · 150 lb". */
export function effortLines(efforts: readonly ActivityEffort[], unit: string): string[] {
  const groups: Array<{ text: string; count: number }> = [];
  for (const effort of efforts) {
    const text = effortText(effort, unit) || "no measurement", last = groups.at(-1);
    if (last?.text === text) last.count += 1; else groups.push({ text, count: 1 });
  }
  return groups.map(({ text, count }) => `${count} × ${text}`);
}

export const activityEffortSummary = (activity: CardioEntry) => {
  const efforts = (activity.efforts ?? []).filter((effort) => effort.completed);
  if (!efforts.length) return "";
  const distances = efforts.map((effort) => effort.actualDistanceM).filter((value): value is number => value !== null);
  return `${efforts.length} effort${efforts.length === 1 ? "" : "s"}${distances.length === efforts.length ? ` · ${Number(distances.reduce((sum, value) => sum + value, 0).toFixed(2))} m` : ""}`;
};
