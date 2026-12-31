import { uid, type ActivitySegment, type CardioEntry } from "./training-types";

export type SegmentMeasure = {
  value: number | null;
  fullyRecorded: boolean;
  inferred: boolean;
  measured: boolean;
  done: number;
  total: number;
};

const doneStatus = (segment: ActivitySegment) => segment.status === "completed" || segment.status === "modified";
const formatMeasure = (value: number) => String(Number(value.toFixed(2)));
export const segmentHasTypedActual = (segment: ActivitySegment) => segment.actualDurationSec != null || segment.actualDistanceM != null;

/** Planned values on completed parts are inferred; modified parts use actual values only. */
export function segmentMeasure(activity: CardioEntry, measure: "duration" | "distance", kind?: ActivitySegment["kind"]): SegmentMeasure | null {
  if (!activity.segments?.length) return null;
  const relevant = activity.segments.filter(segment => (!kind || segment.kind === kind) && !(measure === "distance" && segment.kind === "rest"));
  const done = relevant.filter(doneStatus);
  if (!done.length) return { value: null, fullyRecorded: false, inferred: false, measured: false, done: 0, total: relevant.length };
  let total = 0;
  let inferred = false;
  let measured = false;
  let missing = false;
  for (const segment of done) {
    const value = segment.status === "completed"
      ? measure === "duration" ? segment.plannedDurationSec : segment.plannedDistanceM
      : measure === "duration" ? segment.actualDurationSec : segment.actualDistanceM;
    if (value === null || value === undefined) { missing = true; continue; }
    total += value;
    if (segment.status === "completed") inferred = true;
    else measured = true;
  }
  return { value: missing ? null : total, fullyRecorded: !missing, inferred, measured, done: done.length, total: relevant.length };
}

export const segmentCounts = (segments: readonly ActivitySegment[]) => ({
  done: segments.filter(doneStatus).length,
  total: segments.length,
  completed: segments.filter(segment => segment.status === "completed").length,
  modified: segments.filter(segment => segment.status === "modified").length,
  skipped: segments.filter(segment => segment.status === "skipped").length,
  unknown: segments.filter(segment => segment.status === "unknown").length,
});

/** v111: the word is caller-chosen ("intervals", "rounds", "sets") so steppers never show "parts"; the default is "intervals" and no user-visible label uses "parts". */
export function segmentCountLabel(segments: readonly ActivitySegment[], word = "intervals") {
  const { done, total } = segmentCounts(segments);
  return `${done} of ${total} ${word} done`;
}

/** Plain-words plan for one segment, label first when present. Never parses the label. */
export function segmentPlanText(segment: ActivitySegment): string {
  const kindWord = segment.kind === "other" ? "Interval" : segment.kind[0]!.toUpperCase() + segment.kind.slice(1);
  const measures: string[] = [];
  if (segment.plannedDurationSec != null) measures.push(segment.plannedDurationSec < 60 ? `${formatMeasure(segment.plannedDurationSec)} sec` : Number.isInteger(segment.plannedDurationSec) && segment.plannedDurationSec % 60 !== 0 ? `${Math.floor(segment.plannedDurationSec / 60)}:${String(segment.plannedDurationSec % 60).padStart(2, "0")}` : `${formatMeasure(segment.plannedDurationSec / 60)} min`);
  if (segment.kind !== "rest" && segment.plannedDistanceM != null) measures.push(segment.plannedDistanceM >= 1000 ? `${formatMeasure(segment.plannedDistanceM / 1000)} km` : `${formatMeasure(segment.plannedDistanceM)} m`);
  const base = segment.label?.trim() ? segment.label.trim() : kindWord;
  return measures.length ? (segment.label?.trim() ? `${base} · ${measures.join(" · ")}` : `${base} ${measures.join(" · ")}`) : base;
}

/** Labels are pipe-separated in FITLOG, so | and newlines would break parsing. Plain message, enforced in UI (v108) and parser (v110). */
export function segmentLabelError(label: string): string | null {
  if (label.includes("|")) return "Labels cannot contain |.";
  if (/[\r\n]/.test(label)) return "Labels cannot contain line breaks.";
  return null;
}

/** Compact import-preview lines in stored order: one line per ungrouped segment, one collapsed line per repeat group at its first occurrence. */
export function previewSegmentLines(segments: readonly ActivitySegment[]): string[] {
  const lines: string[] = [];
  const emitted = new Set<string>();
  for (const segment of segments) {
    if (!segment.groupId) { lines.push(segmentPlanText(segment)); continue; }
    if (emitted.has(segment.groupId)) continue;
    emitted.add(segment.groupId);
    const parts = segments.filter(part => part.groupId === segment.groupId);
    const iterations = [...new Set(parts.map(part => part.iteration ?? 1))].sort((a, b) => a - b);
    const first = iterations[0] ?? 1;
    const pattern = parts.filter(part => (part.iteration ?? 1) === first);
    lines.push(`Repeat ${iterations.length}x: ${pattern.map(segmentPlanText).join(" + ")}`);
  }
  return lines;
}

/** v113 import preview: every interval on its own line; a repeat shows a "Repeat Nx" heading with its pattern lines nested beneath. */
export function previewSegmentRows(segments: readonly ActivitySegment[]): { text: string; nested: boolean; heading: boolean }[] {
  const rows: { text: string; nested: boolean; heading: boolean }[] = [];
  const emitted = new Set<string>();
  for (const segment of segments) {
    if (!segment.groupId) { rows.push({ text: segmentPlanText(segment), nested: false, heading: false }); continue; }
    if (emitted.has(segment.groupId)) continue;
    emitted.add(segment.groupId);
    const parts = segments.filter(part => part.groupId === segment.groupId);
    const iterations = [...new Set(parts.map(part => part.iteration ?? 1))].sort((a, b) => a - b);
    const first = iterations[0] ?? 1;
    rows.push({ text: `Repeat ${iterations.length}x`, nested: false, heading: true });
    parts.filter(part => (part.iteration ?? 1) === first).forEach(part => rows.push({ text: segmentPlanText(part), nested: true, heading: false }));
  }
  return rows;
}

/** Complete-all is unknown resolution: typed actuals become Measured, the rest complete as prescribed. Skips untouched. */
export const completeAllRemainingSegments = resolveUnknownSegments;

/** v111: an iteration counts as done when nothing in it is unknown and at least one segment was done — a round with a skipped rest is still a finished round, while an all-skipped round is skipped, not done. This keeps the circuit rounds counter, the dots, and the group footers in agreement. */
export function segmentGroupProgress(segments: readonly ActivitySegment[]) {
  const iterations = new Map<string, ActivitySegment[]>();
  segments.forEach(segment => {
    if (segment.iteration === undefined) return;
    const key = `${segment.groupId ?? ""}:${segment.iteration}`;
    iterations.set(key, [...(iterations.get(key) ?? []), segment]);
  });
  const roundsDone = [...iterations.values()].filter(parts => parts.length && parts.every(segment => segment.status !== "unknown") && parts.some(doneStatus)).length;
  return { roundsDone, roundsTotal: iterations.size, ...segmentCounts(segments) };
}

/** Preserves the unedited planned distance or duration when only one metric of a dual-target segment is modified. */
export function preserveUneditedDualMetric(segment: ActivitySegment): ActivitySegment {
  const hasActualDur = segment.actualDurationSec != null;
  const hasActualDist = segment.actualDistanceM != null;
  if (!hasActualDur && !hasActualDist) return segment;
  return {
    ...segment,
    actualDurationSec: hasActualDur ? segment.actualDurationSec : (segment.plannedDurationSec ?? null),
    actualDistanceM: segment.kind === "rest" ? null : (hasActualDist ? segment.actualDistanceM : (segment.plannedDistanceM ?? null)),
  };
}

/** UI boundary helper: preserves unedited planned metrics on any modified segments returned by bulk status resolvers. */
export function preserveUneditedDualMetrics(segments: readonly ActivitySegment[]): ActivitySegment[] {
  return segments.map((segment) => (segment.status === "modified" ? preserveUneditedDualMetric(segment) : segment));
}

export function resolveUnknownSegments(segments: readonly ActivitySegment[]): ActivitySegment[] {
  return segments.map(segment => segment.status === "unknown"
    ? { ...segment, status: segment.actualDurationSec != null || segment.actualDistanceM != null ? "modified" : "completed" }
    : segment);
}

export function completeSegmentGroup(segments: readonly ActivitySegment[], groupId: string): ActivitySegment[] {
  return segments.map(segment => segment.groupId === groupId && segment.status === "unknown"
    ? { ...segment, status: segment.actualDurationSec != null || segment.actualDistanceM != null ? "modified" : "completed" }
    : segment);
}

export type SegmentUnit = { key: string; groupId: string | null; iteration: number | null; segments: ActivitySegment[] };

/** Grouped-stepper units (v109): one REPEAT iteration = one unit (a circuit round / a swim set), in first-occurrence stored order. Ungrouped segments are single-segment units. A groupId without an iteration is one unit for the whole group. */
export function segmentUnits(segments: readonly ActivitySegment[]): SegmentUnit[] {
  const units: SegmentUnit[] = [];
  const byKey = new Map<string, SegmentUnit>();
  for (const segment of segments) {
    if (!segment.groupId) { units.push({ key: `part:${segment.id}`, groupId: null, iteration: null, segments: [segment] }); continue; }
    const key = `group:${segment.groupId}:${segment.iteration ?? ""}`;
    let unit = byKey.get(key);
    if (!unit) { unit = { key, groupId: segment.groupId, iteration: segment.iteration ?? null, segments: [] }; byKey.set(key, unit); units.push(unit); }
    unit.segments.push(segment);
  }
  return units;
}

/** Complete unknown segments of ONE iteration of a group only (v109 round/set Done). Other iterations, other groups, and skips are untouched. Typed actuals become Measured, the rest complete as prescribed. */
export function completeSegmentGroupIteration(segments: readonly ActivitySegment[], groupId: string, iteration: number | null): ActivitySegment[] {
  return segments.map(segment => segment.groupId === groupId && (segment.iteration ?? null) === iteration && segment.status === "unknown"
    ? { ...segment, status: segment.actualDurationSec != null || segment.actualDistanceM != null ? "modified" : "completed" }
    : segment);
}

/** Repeating a pattern replaces the pattern rows with fresh copies, so a pattern row that already carries entered actuals or a confirmed state would lose that data. Refuse instead of destroying it. */
export function repeatPatternError(pattern: readonly ActivitySegment[]): string | null {
  if (pattern.some(segment => segment.status !== "unknown" || segment.actualDurationSec != null || segment.actualDistanceM != null)) {
    return "Cannot repeat rows with entered results or confirmed states. Reset them to Not confirmed first.";
  }
  return null;
}

/** v111 one-tap repeat helper: clones the pattern iteration of groupId with fresh IDs and next iteration number. */
function cloneNextGroupIteration(segments: readonly ActivitySegment[], groupId: string, preferEditablePattern = false): ActivitySegment[] {
  const group = segments.filter(segment => segment.groupId === groupId);
  if (!group.length) throw new Error("That group has no segments to repeat.");
  const iterations = [...new Set(group.map(segment => segment.iteration ?? 1))].sort((a, b) => a - b);
  const firstIteration = iterations[0] ?? 1;
  const targetIter = preferEditablePattern
    ? (iterations.find(iter => group.some(s => (s.iteration ?? 1) === iter && s.status === "unknown" && !segmentHasTypedActual(s))) ?? firstIteration)
    : firstIteration;
  const pattern = group.filter(segment => (segment.iteration ?? 1) === targetIter);
  const nextIteration = Math.max(...group.map(segment => segment.iteration ?? 1)) + 1;
  if (nextIteration > 50) throw new Error("A repeated block can have at most 50 repetitions.");
  if (segments.length + pattern.length > 100) throw new Error("A repeated block can create at most 100 segments.");
  return pattern.map(segment => ({
    id: uid("segment"), kind: segment.kind,
    label: segment.label,
    plannedDurationSec: segment.plannedDurationSec ?? null,
    actualDurationSec: null,
    plannedDistanceM: segment.plannedDistanceM ?? null,
    actualDistanceM: null,
    status: "unknown" as const,
    groupId, iteration: nextIteration,
  }));
}

/** v111 one-tap repeat: append ONE more iteration of a group, cloned from its first iteration (the pattern), with fresh ids, no actuals, all unknown. The pattern itself is never touched, so unlike the old selection repeat there is nothing to guard and nothing to lose. Throws when the block would exceed 100 segments. */
export function appendSegmentGroupIteration(segments: readonly ActivitySegment[], groupId: string): ActivitySegment[] {
  return [...segments, ...cloneNextGroupIteration(segments, groupId)];
}

export function repeatedSegments(pattern: readonly ActivitySegment[], repetitions: number, groupId = uid("segment-group")): ActivitySegment[] {
  if (!Number.isInteger(repetitions) || repetitions < 2 || repetitions > 50) throw new Error("Repeat count must be a whole number from 2 to 50.");
  if (!pattern.length) throw new Error("Choose at least one segment to repeat.");
  if (pattern.length * repetitions > 100) throw new Error("A repeated block can create at most 100 segments.");
  return Array.from({ length: repetitions }, (_, index) => pattern.map(segment => ({
    id: uid("segment"), kind: segment.kind,
    label: segment.label,
    plannedDurationSec: segment.plannedDurationSec ?? null,
    actualDurationSec: null,
    plannedDistanceM: segment.plannedDistanceM ?? null,
    actualDistanceM: null,
    status: "unknown" as const,
    groupId, iteration: index + 1,
  }))).flat();
}

export function hasSegmentPrescription(activity: CardioEntry) {
  return activity.plannedDurationMin !== null || activity.plannedDistanceKm !== null
    || Boolean(activity.segments?.some(segment => segment.plannedDurationSec != null || segment.plannedDistanceM != null));
}

export function canCompleteAsPrescribed(activity: CardioEntry) {
  return hasSegmentPrescription(activity)
    && activity.actualDurationMin === null && activity.actualDistanceKm === null
    && !activity.segments?.some(segment => segment.status === "modified" || segment.status === "skipped" || segment.actualDurationSec != null || segment.actualDistanceM != null);
}

/** The totals an activity is saved with. Typing one number means it did not go as planned, so the other stays blank; with nothing typed it was done as planned. */
export function totalsWhenDone(activity: CardioEntry, usePlan = true): Pick<CardioEntry, "actualDurationMin" | "actualDistanceKm"> {
  const typed = activity.actualDurationMin !== null || activity.actualDistanceKm !== null;
  return {
    actualDurationMin: typed || !usePlan ? activity.actualDurationMin : activity.plannedDurationMin,
    actualDistanceKm: typed || !usePlan ? activity.actualDistanceKm : activity.plannedDistanceKm,
  };
}

/** Confirm the activity, resolving untouched parts while preserving deliberate edits and skips. */
export function completeActivity(activity: CardioEntry, now = new Date().toISOString()): CardioEntry {
  const hasSegments = Boolean(activity.segments?.length);
  const segments = hasSegments ? activity.segments!.map(segment => segment.status !== "unknown" ? segment
    : segment.actualDurationSec != null || segment.actualDistanceM != null
      ? preserveUneditedDualMetric({ ...segment, status: "modified" as const, updatedAt: now })
      : { ...segment, status: "completed" as const, updatedAt: now }) : activity.segments;
  const next = hasSegments ? { ...activity, segments } : activity;
  const hasRealCompletedSegment = !hasSegments || Boolean(segments?.some(segment => (segment.status === "completed" || segment.status === "modified") && segment.kind !== "rest"));
  const allAsPrescribed = hasRealCompletedSegment
    && hasSegmentPrescription(activity)
    && activity.actualDurationMin === null && activity.actualDistanceKm === null
    && (!segments?.length || segments.every(segment => segment.status === "completed"));
  // Intervals that were changed, skipped or measured say what happened; the planned total must not be saved next to them.
  const usePlannedTotals = !hasSegments || allAsPrescribed;
  return {
    ...next,
    completed: hasRealCompletedSegment,
    completedAsPlanned: allAsPrescribed,
    ...totalsWhenDone(activity, usePlannedTotals),
    updatedAt: now,
  };
}

export function segmentMismatch(activity: CardioEntry): { summarySeconds: number; segmentsSeconds: number; message: string } | null {
  if (activity.actualDurationMin === null) return null;
  const duration = segmentMeasure(activity, "duration");
  if (!duration?.fullyRecorded || duration.value === null) return null;
  const summarySeconds = activity.actualDurationMin * 60;
  const segmentsSeconds = duration.value;
  if (Math.abs(summarySeconds - segmentsSeconds) <= 30) return null;
  const summary = `${formatMeasure(summarySeconds / 60)} min (${formatMeasure(summarySeconds)} sec)`;
  const parts = `${formatMeasure(segmentsSeconds / 60)} min (${formatMeasure(segmentsSeconds)} sec)`;
  return { summarySeconds, segmentsSeconds, message: `Summary duration ${summary} differs from segment duration ${parts}.` };
}

export function formatSegmentMeasure(result: SegmentMeasure | null, unit: "duration" | "distance", minutes = (value: number) => `${formatMeasure(value)} min`) {
  if (!result || !result.done) return "Not recorded";
  if (!result.fullyRecorded || result.value === null) return "Not fully recorded";
  const value = unit === "duration"
    ? minutes(result.value / 60)
    : result.value >= 1000
      ? `${formatMeasure(result.value / 1000)} km`
      : `${formatMeasure(result.value)} m`;
  return result.inferred && result.measured ? `${value} · includes as prescribed` : result.inferred ? `${value} · as prescribed` : value;
}

export function formatMmSs(sec: number | null | undefined): string {
  if (sec === null || sec === undefined || !Number.isFinite(sec) || sec < 0) return "";
  const total = Math.round(sec);
  const mins = Math.floor(total / 60);
  const rem = total % 60;
  return `${mins}:${String(rem).padStart(2, "0")}`;
}

export function parseMmSs(raw: string): number | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (/^\d{1,3}:\d{1,2}$/.test(trimmed)) {
    const [mStr, sStr] = trimmed.split(":");
    const m = Number(mStr);
    const s = Number(sStr);
    if (!Number.isFinite(m) || !Number.isFinite(s) || s >= 60 || m < 0 || s < 0) return null;
    const total = m * 60 + s;
    return total >= 0 && total <= 86400 ? total : null;
  }
  if (/^\d+([.,]\d+)?$/.test(trimmed)) {
    const mins = Number(trimmed.replace(",", "."));
    if (!Number.isFinite(mins) || mins < 0 || mins > 1440) return null;
    return Math.round(mins * 60);
  }
  return null;
}

export function segmentPhase(segment: ActivitySegment, allSegments?: readonly ActivitySegment[]): "warmup" | "cooldown" | "rest" | "work" {
  const label = (segment.label ?? "").toLowerCase();
  if (/warm[-\s]?up|wu\b/.test(label)) return "warmup";
  if (/cool[-\s]?down|cd\b/.test(label)) return "cooldown";
  if (segment.kind === "rest") return "rest";
  if (segment.kind === "walk" && allSegments?.some((other) => other.kind === "run")) return "rest";
  return "work";
}

const HOURS = String.raw`(?:hours?|hrs?|h)(?![a-z])`, MINUTES = String.raw`(?:minutes?|mins?|m)(?![a-z])`, SECONDS = String.raw`(?:seconds?|secs?|s)(?![a-z])`, AND = String.raw`\s*(?:and\s+)?`;
/** A time written in parts: "1 h 30 min", "2 min 30 sec", "1h30m", "1:30:00". One "m" alone is metres, so it is only minutes after hours. */
const LONG_TIME = /\b(\d{1,2}):([0-5]\d):([0-5]\d)\b/;
const HOUR_TIME = new RegExp(String.raw`\b(\d+(?:\.\d+)?)\s*${HOURS}(?:${AND}(\d+)\s*${MINUTES})?(?:${AND}(\d+)\s*${SECONDS})?`, "i");
const MINUTE_TIME = new RegExp(String.raw`\b(\d+(?:\.\d+)?)\s*(?:minutes?|mins?)(?![a-z])(?:${AND}(\d+)\s*${SECONDS})?`, "i");
/** "2 min 30 hard": the 30 is probably seconds, but that is a guess. */
const LOOSE_PART = /^\s*[0-5]?\d(?=\s*$|\s+(?!(?:km?|m|mi|miles?|met(?:er|re)s?|bpm|rpm|spm|w|watts?|cal(?:orie)?s?|reps?|x|kg|lbs?)\b)[a-z])/i;
const DAY_SEC = 86_400;

function timeInStep(text: string): { seconds: number | null; rest: string } | null {
  const long = LONG_TIME.exec(text), hours = long ? null : HOUR_TIME.exec(text);
  const clock = long || hours ? null : /\b(\d{1,2}:\d{2})\b/.exec(text), minutes = long || hours || clock ? null : MINUTE_TIME.exec(text);
  const match = long ?? hours ?? clock ?? minutes ?? /\b(\d+(?:\.\d+)?)\s*(?:s|sec|secs|second|seconds)\b/i.exec(text);
  if (!match) return { seconds: null, rest: text };
  const after = text.slice(match.index + match[0].length);
  if ((hours || minutes) && LOOSE_PART.test(after)) return null;
  const [first, second, third] = [match[1]!, Number(match[2] ?? 0), Number(match[3] ?? 0)];
  const seconds = long || hours ? Number(first) * 3600 + second * 60 + third : clock ? parseMmSs(first) : minutes ? Number(first) * 60 + second : Number(first);
  if (seconds !== null && seconds > DAY_SEC) return null;
  return { seconds: seconds === null ? null : Math.round(seconds), rest: `${text.slice(0, match.index)} ${after}` };
}

function parseSingleStep(step: string, defaultLabel?: string): ActivitySegment | null {
  const s = step.trim();
  if (!s) return null;
  const kind: ActivitySegment["kind"] = /\bwalk\b/i.test(s)
    ? "walk"
    : /\b(?:rest|recovery|jog\s*rest|easy\s*rest)\b|\d\s*(?:s|secs?|seconds?|mins?|minutes?)\s+off\b/i.test(s)
      ? "rest"
      : /\b(run|stride|sprint|tempo|threshold|jog)\b/i.test(s)
        ? "run"
        : "other";
  let distanceM: number | null = null;
  const targetText = s.replace(/\b\d{1,2}:\d{2}(?:\s*(?:-|–|to)\s*\d{1,2}:\d{2})?\s*(?:\/|per\s)\s*(?:km|mi|mile|100m|500m|m)\b/gi, "");
  const time = timeInStep(targetText);
  if (!time) return null;
  const durationSec = time.seconds;
  // "1 km 500 m" is one distance.
  const kmMatch = /\b(\d+(?:\.\d+)?)\s*km\b(?:\s*(?:and\s+)?(\d+)\s*(?:m|met(?:er|re)s?)\b)?/i.exec(time.rest);
  const mMatch = /\b(\d+(?:\.\d+)?)\s*(?:m|meter|meters|metre|metres)\b/i.exec(time.rest);
  if (kind !== "rest") {
    if (kmMatch) distanceM = Math.round(Number(kmMatch[1]) * 1000) + Number(kmMatch[2] ?? 0);
    else if (mMatch) distanceM = Math.round(Number(mMatch[1]));
  }
  if (durationSec === null && distanceM === null) return null;
  const label = defaultLabel ?? (/warm[-\s]?up/i.test(s) ? "Warm-up" : /cool[-\s]?down/i.test(s) ? "Cool-down" : kind === "other" && /\b(?:easy|float)\b/i.test(s) ? "Easy" : undefined);
  return {
    id: uid("segment"),
    kind: label === "Cool-down" && kind === "other" ? "walk" : label === "Warm-up" && kind === "other" ? "run" : kind,
    ...(label ? { label } : {}),
    plannedDurationSec: durationSec,
    actualDurationSec: null,
    plannedDistanceM: distanceM,
    actualDistanceM: null,
    status: "unknown",
  };
}

const PACE_SLASH = String.raw`\/(?=\s*(?:km|mi|mile|100m|500m)\b)`, PAIR_SLASH = String.raw`\/(?!\s*(?:km|mi|mile|100m|500m)\b)`;
const PAIR_TEXT = String.raw`(?:[^()\n;,+\/]|${PACE_SLASH})+`;
/** "12 x 1 min hard / 1 min easy" and "20 sec on / 10 sec off x 8" repeat the pair, as if it stood in brackets. */
const bracketPairs = (text: string) => text
  .replace(new RegExp(String.raw`(^|[\n;,])(\s*)(?!\s*\d+\s*[x×])(${PAIR_TEXT}${PAIR_SLASH}${PAIR_TEXT}?)\s*[x×]\s*(\d{1,2})\s*(?=$|[\n;,])`, "gi"), "$1$2$4 x ($3)")
  .replace(new RegExp(String.raw`(\d+\s*[x×]\s*)(${PAIR_TEXT}${PAIR_SLASH}(?!\s*(?:warm|cool))${PAIR_TEXT})`, "gi"), "$1($2)");

/** ".5 km", "1,5 km" and "1,000 m" are one number each. */
const plainNumbers = (text: string) => text
  .replace(/(^|[^\d.,])\.(\d)/g, "$10.$2")
  .replace(/(?<![\d.,])([1-9]\d?),(\d{3})(?=\s*(?:m|met(?:er|re)s?)\b)/gi, "$1$2")
  .replace(/(?<![\d.,])(\d{1,2}),(\d{1,2})(?=\s*(?:km|min(?:ute)?s?)\b)/gi, "$1.$2");

const SETS_OF = /^(\d+)\s*[x×]\s*\(\s*(\d+)\s*[x×]\s*(?:\(([^()]+)\)|([^()]*?\swith\s[^()]*))\s*\)\s*(?:with\s+)?(.*)$/i;
/** "3 x (4 x 100 m with 30 s rest) with 3 min rest": the short rest follows every repeat, the long one every set. */
function parseSets(clause: string): { count: number; pattern: ActivitySegment[] } | null {
  const match = SETS_OF.exec(clause);
  if (!match) return null;
  const count = Number(match[1]), repeats = Number(match[2]);
  const steps = (match[3] ?? match[4])!.split(/\s*(?:\/(?!\s*(?:km|mi|mile|100m|500m)\b)|[+|,])\s*|\s+with\s+/i).map((part) => part.trim()).filter(Boolean);
  const parsed = steps.map((step) => /\d\s*[x×]/i.test(step) ? null : parseSingleStep(step));
  const between = match[5]!.trim() ? parseSingleStep(match[5]!) : undefined;
  if (count < 2 || count > 50 || repeats < 2 || repeats > 50 || parsed.length < 2 || parsed.some((step) => !step) || between === null || (between && between.kind !== "rest")) return null;
  const pattern = Array.from({ length: repeats }, () => parsed.map((step) => ({ ...step!, id: uid("segment") }))).flat();
  if (between) { if (pattern.at(-1)!.kind === "rest") pattern.pop(); pattern.push(between); }
  return { count, pattern };
}

/** "400 m, 800 m, 400 m with 90 s rest" rests after every part but the last. */
function parseLadder(text: string): ActivitySegment[] | null {
  const match = /^([^()\n;x×]+?,[^()\n;x×]+?)\s+with\s+([^,;()\n]+)$/i.exec(text);
  const rest = match ? parseSingleStep(match[2]!) : null;
  if (!match || rest?.kind !== "rest") return null;
  const steps = match[1]!.split(",").map((step) => /^\s*\d+(?:\.\d+)?\s*(?:km|m|met(?:er|re)s?|min(?:ute)?s?|s|secs?|seconds?)\s*$/i.test(step) ? parseSingleStep(step) : null);
  if (steps.length < 3 || steps.some((step) => !step)) return null;
  return steps.flatMap((step, index) => index < steps.length - 1 ? [step!, { ...rest, id: uid("segment") }] : [step!]);
}

/** Interval redesign §3.1: Parse plain plan strings ("4 × (3 min run / 1 min walk)") into structured interval segments. Returns null when unparseable or single summary. */
export function parsePlanTextToSegments(planText: string): ActivitySegment[] | null {
  const clean = bracketPairs(plainNumbers(planText).replace(/\r/g, "\n").replace(/\bw\/\s*/gi, "with ").replace(/\s+(?:and\s+)?then\s+(?![^(]*\))/gi, ", ").trim());
  if (!clean) return null;
  if (/\b(?:amrap|emom|for\s+time)\b/i.test(clean)) return null;
  const ladder = parseLadder(clean);
  if (ladder) return ladder;
  const segments: ActivitySegment[] = [];
  let hasRepeatBlock = false;
  const clauses = clean
    .split(/\n|;|(?![^(]*\))\/(?!\s*(?:km|mi|mile|100m|500m)\b)|(?![^(]*\))\+|(?![^(]*\)),/i)
    .map(c => c.trim())
    .filter(Boolean);

  for (let index = 0; index < clauses.length; index += 1) {
    const clause = clauses[index];
    const sets = parseSets(clause);
    if (sets) {
      if (segments.length + sets.pattern.length * sets.count > 100) return null;
      hasRepeatBlock = true;
      segments.push(...repeatedSegments(sets.pattern, sets.count));
      continue;
    }
    const repeatMatch = /^(\d+)\s*[x×]\s*(?:\(([^)]+)\)|(.+))$/i.exec(clause);
    if (repeatMatch) {
      hasRepeatBlock = true;
      const count = Number(repeatMatch[1]);
      if (!Number.isInteger(count) || count < 2 || count > 50) return null;
      const body = (repeatMatch[2] ?? repeatMatch[3] ?? "").trim();
      const parts = body.split(/\s*(?:\/(?!\s*(?:km|mi|mile|100m|500m)\b)|[+|,])\s*|\s+with\s+|\s+then\s+/i).map(p => p.trim()).filter(Boolean);
      const pattern: ActivitySegment[] = [];
      for (const part of parts) {
        // "3 x (4 x 100 m)" is twelve repeats. Deeper nesting stays as text instead of being guessed.
        if (/[()]/.test(part)) return null;
        const inner = /^(\d+)\s*[x×]\s*(.+)$/i.exec(part);
        const parsed = parseSingleStep(inner ? inner[2] : part);
        const innerCount = inner ? Number(inner[1]) : 1;
        if (!parsed || innerCount < 1 || innerCount > 50) return null;
        pattern.push(...Array.from({ length: innerCount }, () => ({ ...parsed, id: uid("segment") })));
      }
      // "6 x 400 m, 90 s rest" rests after every repeat, not once at the end.
      const following = repeatMatch[2] ? null : parseSingleStep(clauses[index + 1] ?? "");
      // "5 x 3 min hard, 2 min easy" too. A longer easy part at the end is a cool-down, done once.
      const easyBetween = following && (!following.label || following.label === "Easy") && pattern.length === 1 && /\b(?:easy|float|jog)\b/i.test(clauses[index + 1]!)
        && (following.plannedDurationSec ?? Infinity) < (pattern[0]!.plannedDurationSec ?? 0);
      if (following && (following.kind === "rest" || easyBetween) && !pattern.some((item) => item.kind === "rest")) { pattern.push(following); index += 1; }
      if (!pattern.length || segments.length + pattern.length * count > 100) return null;
      segments.push(...repeatedSegments(pattern, count));
      continue;
    }
    const single = parseSingleStep(clause);
    if (!single) {
      const isTrailingCue = segments.length > 0 && (!/\d/.test(clause) || /\b(?:rpe|rir|zone|z[1-5]|hr|heart\s*rate|bpm|pace|tempo|effort|cadence|watts?|5k|10k|hm|marathon|easy|hard|moderate|recovery|steady|keep|hold|aim|target|focus|stay)\b/i.test(clause));
      if (isTrailingCue) continue;
      return null;
    }
    if (segments.length + 1 > 100) return null;
    segments.push(single);
  }
  if (
    !hasRepeatBlock &&
    segments.length === 2 &&
    segments.every((seg) => !seg.label && (seg.kind === "run" || seg.kind === "other")) &&
    ((segments[0].plannedDistanceM != null && segments[0].plannedDurationSec == null && segments[1].plannedDistanceM == null && segments[1].plannedDurationSec != null) ||
      (segments[0].plannedDurationSec != null && segments[0].plannedDistanceM == null && segments[1].plannedDurationSec == null && segments[1].plannedDistanceM != null))
  ) {
    return null;
  }
  return segments.length >= 2 ? segments : null;
}

export function summarizeSegmentsToPlanLine(segments: readonly ActivitySegment[]): string {
  return previewSegmentLines(segments).join(" · ");
}

export function addGroupIteration(segments: readonly ActivitySegment[], groupId: string): ActivitySegment[] {
  const added = cloneNextGroupIteration(segments, groupId, true);
  let lastGroupIndex = -1;
  segments.forEach((segment, idx) => {
    if (segment.groupId === groupId) lastGroupIndex = idx;
  });
  const insertAt = lastGroupIndex >= 0 ? lastGroupIndex + 1 : segments.length;
  return [...segments.slice(0, insertAt), ...added, ...segments.slice(insertAt)];
}

/** §3.4 − guard: only drops the trailing iteration if every segment in that iteration is still unconfirmed (unknown). */
export function removeLastUncompletedGroupIteration(
  segments: readonly ActivitySegment[],
  groupId: string,
): { segments: ActivitySegment[]; removed: boolean; reason?: string } {
  const group = segments.filter(s => s.groupId === groupId);
  if (!group.length) return { segments: [...segments], removed: false, reason: "Group not found." };
  const iterations = [...new Set(group.map(s => s.iteration ?? 1))].sort((a, b) => a - b);
  if (iterations.length <= 1) {
    return { segments: [...segments], removed: false, reason: "Keep at least 1 round." };
  }
  const lastIter = iterations[iterations.length - 1]!;
  const trailing = group.filter(s => (s.iteration ?? 1) === lastIter);
  if (trailing.some(s => s.status !== "unknown" || segmentHasTypedActual(s))) {
    return { segments: [...segments], removed: false, reason: "Logged rounds stay preserved." };
  }
  const dropIds = new Set(trailing.map(s => s.id));
  return { segments: segments.filter(s => !dropIds.has(s.id)), removed: true };
}

/** §3.3 Row vs header scope guard: updates slotIndex across uncompleted/unknown rounds of a group while keeping completed/skipped rounds frozen. */
export function updateGroupUncompletedPattern(
  segments: readonly ActivitySegment[],
  groupId: string,
  slotIndex: number,
  changes: Partial<Pick<ActivitySegment, "kind" | "plannedDurationSec" | "plannedDistanceM" | "label">>,
): ActivitySegment[] {
  const byIter = new Map<number, string[]>();
  for (const seg of segments) {
    if (seg.groupId !== groupId) continue;
    const iter = seg.iteration ?? 1;
    byIter.set(iter, [...(byIter.get(iter) ?? []), seg.id]);
  }
  const targetIds = new Set<string>();
  for (const ids of byIter.values()) {
    const id = ids[slotIndex];
    if (id) targetIds.add(id);
  }
  return segments.map(seg => {
    if (!targetIds.has(seg.id)) return seg;
    if (seg.status !== "unknown" || segmentHasTypedActual(seg)) return seg;
    return {
      ...seg,
      ...changes,
      ...(changes.kind === "rest" ? { plannedDistanceM: null, actualDistanceM: null } : {}),
    };
  });
}

export function moveSegmentOrGroup(segments: readonly ActivitySegment[], unitKey: string, direction: -1 | 1): ActivitySegment[] {
  const units = segmentUnits(segments);
  const index = units.findIndex(u => u.key === unitKey || (!u.groupId && u.segments[0]?.id === unitKey));
  if (index < 0) return [...segments];
  const target = index + direction;
  if (target < 0 || target >= units.length) return [...segments];
  const next = [...units];
  [next[index], next[target]] = [next[target]!, next[index]!];
  return next.flatMap(u => u.segments);
}

export function duplicateSegmentOrGroup(segments: readonly ActivitySegment[], unitKey: string): ActivitySegment[] {
  const units = segmentUnits(segments);
  const index = units.findIndex(u => u.key === unitKey || (!u.groupId && u.segments[0]?.id === unitKey));
  if (index < 0) return [...segments];
  const source = units[index]!;
  if (segments.length + source.segments.length > 100) return [...segments];
  const cloned = source.segments.map(seg => ({
    ...seg,
    id: uid("segment"),
    groupId: undefined,
    iteration: undefined,
    actualDurationSec: null,
    actualDistanceM: null,
    status: "unknown" as const,
  }));
  let insertUnitIndex = index + 1;
  if (source.groupId) {
    for (let i = index + 1; i < units.length; i += 1) {
      if (units[i]?.groupId === source.groupId) insertUnitIndex = i + 1;
    }
  }
  const before = units.slice(0, insertUnitIndex).flatMap(u => u.segments);
  const after = units.slice(insertUnitIndex).flatMap(u => u.segments);
  return [...before, ...cloned, ...after];
}

/** Moves a standalone interval across rendered blocks so repeat groups remain contiguous instead of being split per iteration. */
export function moveUngroupedSegmentAcrossBlocks(segments: readonly ActivitySegment[], segmentId: string, direction: -1 | 1): ActivitySegment[] {
  const blocks: Array<{ kind: "single"; segment: ActivitySegment } | { kind: "group"; groupId: string; segments: ActivitySegment[] }> = [];
  const seenGroups = new Map<string, { kind: "group"; groupId: string; segments: ActivitySegment[] }>();
  for (const segment of segments) {
    if (!segment.groupId) {
      blocks.push({ kind: "single", segment });
      continue;
    }
    let group = seenGroups.get(segment.groupId);
    if (!group) {
      group = { kind: "group", groupId: segment.groupId, segments: [] };
      seenGroups.set(segment.groupId, group);
      blocks.push(group);
    }
    group.segments.push(segment);
  }
  const index = blocks.findIndex(block => block.kind === "single" && block.segment.id === segmentId);
  if (index < 0) return [...segments];
  const target = index + direction;
  if (target < 0 || target >= blocks.length) return [...segments];
  const next = [...blocks];
  [next[index], next[target]] = [next[target]!, next[index]!];
  return next.flatMap(block => block.kind === "single" ? [block.segment] : block.segments);
}

/** N-5: Moves an entire rendered block (standalone segment or repeat group) up or down without splitting repeat iterations. */
export function moveSegmentBlock(segments: readonly ActivitySegment[], blockKey: string, direction: -1 | 1): ActivitySegment[] {
  const blocks: Array<{ key: string; segments: ActivitySegment[] }> = [];
  const seenGroups = new Map<string, { key: string; segments: ActivitySegment[] }>();
  for (const segment of segments) {
    if (!segment.groupId) {
      blocks.push({ key: segment.id, segments: [segment] });
      continue;
    }
    let group = seenGroups.get(segment.groupId);
    if (!group) {
      group = { key: segment.groupId, segments: [] };
      seenGroups.set(segment.groupId, group);
      blocks.push(group);
    }
    group.segments.push(segment);
  }
  const index = blocks.findIndex(block => block.key === blockKey);
  if (index < 0) return [...segments];
  const target = index + direction;
  if (target < 0 || target >= blocks.length) return [...segments];
  const next = [...blocks];
  [next[index], next[target]] = [next[target]!, next[index]!];
  return next.flatMap(block => block.segments);
}
