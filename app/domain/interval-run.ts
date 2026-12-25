import { preserveUneditedDualMetric, repeatedSegments, segmentPhase } from "./activity-segments";
import { uid, type ActivitySegment, type CardioEntry } from "./training-types";

/** The clock of one interval run. Everything is derived from timestamps, so it stays right while the phone is locked. */
export type RunClock = {
  /** The interval the clock is on. */
  segmentId: string;
  /** Time already spent on this interval before `runningSince`. */
  heldMs: number;
  /** Time spent on earlier intervals. */
  earlierMs: number;
  /** null while paused. */
  runningSince: number | null;
  /** Last time the run was on screen. */
  seenAt: number;
};

export const RUN_CLOCK_PREFIX = "coach-loop-interval-clock-";
/** Away longer than this, on top of what the interval still needed, means the run was left and not followed. */
export const AWAY_LIMIT_MS = 30 * 60_000;
/** A tap this soon after the interval began is logging, not timing. */
const TAP_ONLY_MS = 5_000;

/** Ends by itself: only time is planned. A planned distance always waits for the runner. */
export const isTimedOnly = (segment: ActivitySegment) => Boolean(segment.plannedDurationSec) && !(segment.kind !== "rest" && segment.plannedDistanceM);
export const currentInterval = (segments: readonly ActivitySegment[]) => segments.find((segment) => segment.status === "unknown") ?? null;
export const clockElapsed = (clock: RunClock, now: number) => clock.heldMs + (clock.runningSince === null ? 0 : Math.max(0, now - clock.runningSince));
export const clockTotal = (clock: RunClock, now: number) => clock.earlierMs + clockElapsed(clock, now);
export const startClock = (segmentId: string, now: number, earlierMs = 0): RunClock => ({ segmentId, heldMs: 0, earlierMs, runningSince: now, seenAt: now });
export const pauseClock = (clock: RunClock, now: number): RunClock => ({ ...clock, heldMs: clockElapsed(clock, now), runningSince: null, seenAt: now });
export const resumeClock = (clock: RunClock, now: number): RunClock => clock.runningSince === null ? { ...clock, runningSince: now, seenAt: now } : clock;

export function parseClock(text: string | null): RunClock | null {
  if (!text) return null;
  try {
    const value = JSON.parse(text) as Partial<RunClock> | null;
    const time = (item: unknown): item is number => typeof item === "number" && Number.isFinite(item) && item >= 0;
    if (!value || typeof value.segmentId !== "string" || !time(value.heldMs) || !time(value.earlierMs) || !time(value.seenAt)) return null;
    if (value.runningSince !== null && !time(value.runningSince)) return null;
    return { segmentId: value.segmentId, heldMs: value.heldMs, earlierMs: value.earlierMs, runningSince: value.runningSince, seenAt: value.seenAt };
  } catch {
    return null;
  }
}

/** Marks one interval done with what the clock measured. Planned and measured never mix: a measured interval says so. */
export function finishInterval(segment: ActivitySegment, elapsedMs: number): ActivitySegment {
  if (segment.actualDurationSec != null || segment.actualDistanceM != null) return preserveUneditedDualMetric({ ...segment, status: "modified" });
  const seconds = Math.round(elapsedMs / 1000);
  if (isTimedOnly(segment)) {
    if (seconds >= (segment.plannedDurationSec ?? 0) - 1) return { ...segment, status: "completed" };
    if (elapsedMs < TAP_ONLY_MS) return { ...segment, status: "skipped" };
    return { ...segment, status: "modified", actualDurationSec: seconds };
  }
  if (elapsedMs < TAP_ONLY_MS) return { ...segment, status: "completed" };
  return preserveUneditedDualMetric({ ...segment, status: "modified", actualDurationSec: seconds });
}

export type RunStep = { segments: ActivitySegment[]; clock: RunClock; advanced: number; wentAway: boolean };

/** Brings a run up to date: timed intervals that ran out are done and the next begins. The last one always waits for a tap. */
export function advanceRun(segments: readonly ActivitySegment[], clock: RunClock, now: number): RunStep {
  let list = [...segments];
  const first = currentInterval(list);
  if (!first) return { segments: list, clock, advanced: 0, wentAway: false };
  let next = clock.segmentId === first.id ? clock : { ...startClock(first.id, now, clockTotal(clock, now)), runningSince: clock.runningSince === null ? null : now };
  if (next.runningSince === null) return { segments: list, clock: next, advanced: 0, wentAway: false };
  const atLastLook = clockElapsed(next, Math.max(next.runningSince, next.seenAt));
  const stillPlanned = isTimedOnly(first) ? Math.max(0, first.plannedDurationSec! * 1000 - atLastLook) : 0;
  if (now - next.seenAt > AWAY_LIMIT_MS + stillPlanned) {
    return { segments: list, clock: { ...next, heldMs: atLastLook, runningSince: null, seenAt: now }, advanced: 0, wentAway: true };
  }
  let advanced = 0;
  for (;;) {
    const at = list.findIndex((segment) => segment.id === next.segmentId);
    const segment = list[at]!;
    const following = list.slice(at + 1).find((item) => item.status === "unknown");
    const planned = (segment.plannedDurationSec ?? 0) * 1000;
    const elapsed = clockElapsed(next, now);
    if (!following || !isTimedOnly(segment) || elapsed < planned) break;
    list = list.map((item) => item.id === segment.id ? finishInterval(item, planned) : item);
    next = { segmentId: following.id, heldMs: elapsed - planned, earlierMs: next.earlierMs + planned, runningSince: now, seenAt: now };
    advanced += 1;
  }
  return { segments: list, clock: { ...next, seenAt: now }, advanced, wentAway: false };
}

/** The runner tapped Done. `clock` is null when that was the last interval. */
export function tapDone(segments: readonly ActivitySegment[], clock: RunClock, now: number): { segments: ActivitySegment[]; clock: RunClock | null } {
  const current = currentInterval(segments);
  if (!current) return { segments: [...segments], clock: null };
  const elapsed = clock.segmentId === current.id ? clockElapsed(clock, now) : 0;
  const list = segments.map((segment) => segment.id === current.id ? finishInterval(segment, elapsed) : segment);
  const following = currentInterval(list);
  return { segments: list, clock: following ? startClock(following.id, now, clockTotal(clock, now)) : null };
}

/** Done was tapped too early: the interval before opens again and its time carries on. */
export function stepBack(segments: readonly ActivitySegment[], clock: RunClock, now: number): { segments: ActivitySegment[]; clock: RunClock } | null {
  const current = currentInterval(segments);
  const at = current ? segments.findIndex((segment) => segment.id === current.id) : segments.length;
  const previous = segments.slice(0, at).at(-1);
  if (!previous) return null;
  const total = clockTotal(clock, now);
  const measuredMs = previous.status === "modified" ? (previous.actualDurationSec ?? 0) * 1000 : 0;
  const carried = previous.status === "completed" && isTimedOnly(previous) ? 0 : Math.min(total, measuredMs + clockElapsed(clock, now));
  const heldMs = isTimedOnly(previous) && carried >= (previous.plannedDurationSec ?? 0) * 1000 ? 0 : carried;
  return {
    segments: segments.map((segment) => segment.id === previous.id
      ? { ...segment, status: "unknown", actualDurationSec: null, actualDistanceM: segment.actualDistanceM === segment.plannedDistanceM ? null : segment.actualDistanceM }
      : segment),
    clock: { segmentId: previous.id, heldMs, earlierMs: total - heldMs, runningSince: clock.runningSince === null ? null : now, seenAt: now },
  };
}

export type RunPhase = "warmup" | "cooldown" | "easy" | "hard";
export function runPhase(segment: ActivitySegment, all: readonly ActivitySegment[]): RunPhase {
  const phase = segmentPhase(segment, all);
  if (phase === "warmup" || phase === "cooldown") return phase;
  return phase === "rest" || /\b(easy|recover\w*|float|jog)\b/i.test(segment.label ?? "") ? "easy" : "hard";
}

export const intervalName = (segment: ActivitySegment) => segment.label?.trim() || (segment.kind === "other" ? "Interval" : segment.kind[0]!.toUpperCase() + segment.kind.slice(1));

export function roundOf(segment: ActivitySegment, all: readonly ActivitySegment[]) {
  if (!segment.groupId) return null;
  const rounds = [...new Set(all.filter((item) => item.groupId === segment.groupId).map((item) => item.iteration ?? 1))].sort((a, b) => a - b);
  return rounds.length > 1 ? { round: rounds.indexOf(segment.iteration ?? 1) + 1, of: rounds.length } : null;
}

/** Seconds per metre over the distances timed so far, by kind. null until one was measured. */
function measuredPace(all: readonly ActivitySegment[], kind: ActivitySegment["kind"]) {
  let seconds = 0, metres = 0;
  for (const segment of all) {
    if (segment.kind !== kind || segment.status !== "modified" || !segment.actualDurationSec || !segment.actualDistanceM) continue;
    seconds += segment.actualDurationSec;
    metres += segment.actualDistanceM;
  }
  return metres > 0 ? seconds / metres : null;
}

/** Seconds left, or null while a distance is still ahead that nothing has been timed for. */
export function secondsLeft(all: readonly ActivitySegment[], elapsedMs: number): number | null {
  const open = all.filter((segment) => segment.status === "unknown");
  let total = 0;
  for (const [index, segment] of open.entries()) {
    const pace = segment.plannedDurationSec ? null : measuredPace(all, segment.kind);
    const planned = segment.plannedDurationSec ?? (segment.plannedDistanceM && pace ? segment.plannedDistanceM * pace : null);
    if (planned === null) return null;
    total += index === 0 ? Math.max(0, planned - elapsedMs / 1000) : planned;
  }
  return total;
}

/** Bar width: about how long it takes, held between limits so every bar can be seen. */
export const barWeight = (segment: ActivitySegment) => {
  const seconds = segment.plannedDurationSec ?? (segment.plannedDistanceM ? segment.plannedDistanceM * (segment.kind === "walk" ? 0.7 : 0.35) : 60);
  return Math.min(600, Math.max(75, seconds));
};

export type Lap = { id: string; seconds: number; metres: number | null; name: string };
/** Hard intervals timed over the same plan, so they can be compared fairly. */
export function comparableLaps(all: readonly ActivitySegment[]): Lap[] {
  const sets = new Map<string, Lap[]>();
  for (const segment of all) {
    if (segment.status !== "modified" || !segment.actualDurationSec || segment.kind === "rest" || runPhase(segment, all) !== "hard") continue;
    if (!segment.plannedDistanceM || segment.actualDistanceM !== segment.plannedDistanceM) continue;
    const key = `${segment.kind}:${segment.plannedDistanceM}`;
    sets.set(key, [...(sets.get(key) ?? []), { id: segment.id, seconds: segment.actualDurationSec, metres: segment.plannedDistanceM, name: intervalName(segment) }]);
  }
  return [...sets.values()].sort((a, b) => b.length - a.length)[0] ?? [];
}

export function lapHeadline(laps: readonly Lap[], done: number, total: number): string {
  if (laps.length >= 2) {
    const best = Math.min(...laps.map((lap) => lap.seconds));
    const spread = Math.max(...laps.map((lap) => lap.seconds)) - best;
    if (spread <= Math.max(2, best * 0.02)) return "Very even rounds";
    if (laps.at(-1)!.seconds === best && laps.filter((lap) => lap.seconds === best).length === 1) return "Your last round was the fastest";
    return `Round ${laps.findIndex((lap) => lap.seconds === best) + 1} was the fastest`;
  }
  return done === total ? `All ${total} intervals done` : `${done} of ${total} intervals done`;
}

export type RunRecipe = { warmupSec: number; hardSec: number; hardMetres: number; hardBy: "distance" | "time"; easySec: number; rounds: number; cooldownSec: number };
export const DEFAULT_RECIPE: RunRecipe = { warmupSec: 600, hardSec: 180, hardMetres: 400, hardBy: "distance", easySec: 90, rounds: 5, cooldownSec: 600 };

/** A sensible start for each sport: time on a bike, 500s on a rower, pool lengths for a swim. */
const RECIPES: Partial<Record<CardioEntry["activityType"], RunRecipe>> = {
  bike: { warmupSec: 600, hardSec: 180, hardMetres: 1000, hardBy: "time", easySec: 120, rounds: 5, cooldownSec: 300 },
  row: { warmupSec: 300, hardSec: 120, hardMetres: 500, hardBy: "distance", easySec: 90, rounds: 5, cooldownSec: 300 },
  swim: { warmupSec: 300, hardSec: 60, hardMetres: 100, hardBy: "distance", easySec: 30, rounds: 8, cooldownSec: 300 },
};
export const INTERVAL_TYPES = new Set<CardioEntry["activityType"]>(["run", "bike", "row", "swim"]);
export const recipeFor = (type: CardioEntry["activityType"]): RunRecipe => RECIPES[type] ?? DEFAULT_RECIPE;

export function buildRecipe(recipe: RunRecipe, kind: ActivitySegment["kind"] = "run"): ActivitySegment[] {
  const part = (segmentKind: ActivitySegment["kind"], label: string, plannedDurationSec: number | null, plannedDistanceM: number | null = null): ActivitySegment =>
    ({ id: uid("segment"), kind: segmentKind, label, plannedDurationSec, actualDurationSec: null, plannedDistanceM, actualDistanceM: null, status: "unknown" });
  const pattern = [recipe.hardBy === "distance" ? part(kind, "Hard", null, recipe.hardMetres) : part(kind, "Hard", recipe.hardSec), ...(recipe.easySec > 0 ? [part("rest", "Easy", recipe.easySec)] : [])];
  return [
    ...(recipe.warmupSec > 0 ? [part(kind, "Warm-up", recipe.warmupSec)] : []),
    ...repeatedSegments(pattern, recipe.rounds),
    ...(recipe.cooldownSec > 0 ? [part(kind, "Cool-down", recipe.cooldownSec)] : []),
  ];
}
