"use client";
import { APP_VERSION_SHORT } from "../app-release";

import { Activity, BarChart3, Bot, Dumbbell, History, Settings } from "lucide-react";
import { useEffect, useRef, useState } from "react";

import { toast } from "sonner";

import { Input } from "@/components/ui/input";
import { readDecimalEntry, type EntryUnit } from "../domain/decimal-entry";

import { hyroxSummary } from "../domain/hyrox";

import { type SyncStatus } from "../persistence/cloud-sync";

import { localDate, type CardioEntry, type ExerciseBlock, type WorkoutSession } from "../domain/training-types";

import { performedDuration, performedDistance, performedActivityMeasure, hasCompletedActivityWork, roundsScore, unconfirmedActualActivities, distanceText, inMetres, formatMeasure, minutesText, activityHistoryLabel, effortHasTypedActual } from "../domain/completion";
import { normalizedBlockOrder } from "../domain/block-order";
import { FormVideoLink } from "./form-video-link";
export type MainView = "today" | "history" | "coach" | "progress" | "settings";

export const copyText = async (text: string) => {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    try {
      const area = document.createElement("textarea");
      area.value = text;
      area.style.position = "fixed";
      area.style.opacity = "0";
      document.body.appendChild(area);
      area.select();
      const copied = document.execCommand("copy");
      area.remove();
      return copied;
    } catch {
      return false;
    }
  }
};

/** Keeps a partially typed decimal (for example `52.`) intact until the field blurs. */
export function DecimalInput({
  value,
  onValueChange,
  entryUnit,
  ...props
}: Omit<React.ComponentProps<typeof Input>, "value" | "onChange"> & {
  value: number | null;
  /** The unit this box stores. Pasted text in any other unit is refused, never relabelled. */
  entryUnit?: EntryUnit;
  onValueChange: (value: number | null) => void;
}) {
  const [raw, setRaw] = useState(value === null ? "" : String(value));
  const focused = useRef(false);
  const dirty = useRef(false);
  const lastSubmitted = useRef<number | null | undefined>(undefined);
  const baseline = useRef(value);
  const valueAtFocus = useRef(value);
  const parseRaw = (text: string) => { const entry = readDecimalEntry(text, entryUnit); return entry.ok ? entry.value : null; };
  const refuse = (message: string) => toast.error(message, { id: "number-entry" });
  const clamp = (candidate: number) => {
    const min = typeof props.min === "number" ? props.min : typeof props.min === "string" ? Number(props.min) : -Infinity;
    const max = typeof props.max === "number" ? props.max : typeof props.max === "string" ? Number(props.max) : Infinity;
    return Math.min(Number.isFinite(max) ? max : Infinity, Math.max(Number.isFinite(min) ? min : -Infinity, candidate));
  };
  useEffect(() => {
    if (!focused.current || !dirty.current || (value !== baseline.current && value !== lastSubmitted.current)) {
      dirty.current = false;
      setRaw(value === null ? "" : String(value));
    }
    baseline.current = value;
  }, [value]);
    const parsedCurrent = parseRaw(raw);
    const outOfRange = parsedCurrent !== null && Number.isFinite(parsedCurrent) && parsedCurrent !== clamp(parsedCurrent);
    return (
      <Input
        {...props}
        aria-invalid={props["aria-invalid"] ?? (outOfRange || undefined)}
        inputMode="decimal"
        value={raw}
      onFocus={(event) => {
        focused.current = true;
        baseline.current = value;
        valueAtFocus.current = value;
        props.onFocus?.(event);
      }}
      onBlur={(event) => {
        focused.current = false;
        const parsed = parseRaw(raw);
        if (parsed !== null && !Number.isFinite(parsed)) {
          setRaw(value === null ? "" : String(value));
        } else if (dirty.current && parsed !== null && parsed !== clamp(parsed)) {
          // A slip such as 1855 for 185.5 must not become some other number.
          const before = valueAtFocus.current;
          if (before !== value) onValueChange(before);
          setRaw(before === null ? "" : String(before));
          refuse(`${raw.trim()} is too ${parsed > clamp(parsed) ? "big" : "small"}: the ${parsed > clamp(parsed) ? "most" : "least"} is ${clamp(parsed)}. Nothing was changed.`);
        } else if (dirty.current) {
          if (parsed !== lastSubmitted.current) onValueChange(parsed);
          setRaw(parsed === null ? "" : String(parsed));
        }
        dirty.current = false;
        lastSubmitted.current = undefined;
        props.onBlur?.(event);
      }}
      onChange={(event) => {
        const entry = readDecimalEntry(event.target.value, entryUnit);
        if (!entry.ok) {
          refuse(entry.message);
          // Typing 1,000 passes through 1,0 and 1,00; put back what was there before.
          if (dirty.current && /^-?\d{1,3},\d{3}$/.test(event.target.value.trim())) {
            dirty.current = false;
            lastSubmitted.current = undefined;
            setRaw(valueAtFocus.current === null ? "" : String(valueAtFocus.current));
            onValueChange(valueAtFocus.current);
          }
          return;
        }
        setRaw(entry.raw);
        dirty.current = true;
        const parsed = entry.value;
        const next = parsed !== null && parsed !== clamp(parsed) ? valueAtFocus.current : parsed;
        if (next === null || Number.isFinite(next)) {
          lastSubmitted.current = next;
          onValueChange(next);
        }
      }}
    />
  );
}

/** An app opened from the iPhone Home Screen cannot download: iOS shows a preview page and saves nothing. */
export const savesWithShareSheet = () => (navigator as Navigator & { standalone?: boolean }).standalone === true
  && Boolean(navigator.share) && Boolean(navigator.canShare?.({ files: [new File(["{}"], "log.json", { type: "application/json" })] }));

/** Resolves false when nothing was saved: the iPhone share sheet was closed, or it did not open. */
export const downloadText = async (text: string, filename: string, type: string): Promise<boolean> => {
  let opened = true;
  if (savesWithShareSheet()) {
    try { await navigator.share({ files: [new File([text], filename, { type })] }); return true; }
    catch (error) {
      // Closed without saving, or a second tap while the sheet is already open.
      if (error instanceof Error && (error.name === "AbortError" || error.name === "InvalidStateError")) return false;
      // The sheet did not open. The page below only previews the file, so this never counts as a backup.
      opened = false;
    }
  }
  const blob = new Blob([text], { type });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
  return opened;
};

export const formatDate = (date: string) =>
  new Intl.DateTimeFormat(undefined, {
    month: "short",
    day: "numeric",
    year: new Date(`${date}T12:00:00`).getFullYear() === new Date().getFullYear() ? undefined : "numeric",
  }).format(new Date(`${date}T12:00:00`));

/** "today, 12:36 PM", "yesterday, 8:05 AM", or "Dec 3, 6:10 PM". */
export const friendlyTime = (iso: string, today: string) => {
  const when = new Date(iso);
  if (Number.isNaN(when.getTime())) return "unknown";
  const days = Math.round((Date.parse(`${today}T12:00:00Z`) - Date.parse(`${localDate(when)}T12:00:00Z`)) / 86400000);
  return `${days === 0 ? "today" : days === 1 ? "yesterday" : formatDate(localDate(when))}, ${when.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" })}`;
};

export const formatDuration = (seconds: number) => {
  const safe = Math.max(0, Math.round(seconds));
  return `${Math.floor(safe / 60)}:${String(safe % 60).padStart(2, "0")}`;
};

/** Mobility moves as a read-only list: the full name on the left, the full dose on the right. */
/** With `videos`, each move has a link to a form video before its name. */
export function MobilityMoves({ moves, className = "", videos = false }: { moves: CardioEntry["mobilityMoves"]; className?: string; videos?: boolean }) {
  const shown = moves.filter((move) => move.name.trim() || move.prescription.trim());
  if (!shown.length) return null;
  return <ul className={`mobility-list ${videos ? "has-videos " : ""}${className}`.trim()}>{shown.map((move) => <li key={move.id}>{videos && (move.name.trim() ? <FormVideoLink name={move.name} small /> : <i />)}<span>{move.name}</span><strong>{move.prescription.replace(/(\d) x (?=\d)/gi, "$1 × ")}</strong></li>)}</ul>;
}

export function countLabel(count: number, singular: string, plural = `${singular}s`) {
  return `${count} ${count === 1 ? singular : plural}`;
}

/** One short line for a list: "5 exercises · 18 sets · 5 km · 28 min". The full wording is in the opened workout. */
export const historyLine = (workout: WorkoutSession): string => {
  if (workout.hyrox) return hyroxSummary(workout.hyrox);
  const done = workout.exercises.map((exercise) => exercise.sets.filter((set) => set.completed && !set.skipped)).filter((sets) => sets.length);
  const working = done.flat().filter((set) => !set.warmup).length;
  const activities = workout.cardio.filter((activity) => !activity.skipped && hasCompletedActivityWork(activity));
  const minutes = activities.reduce((sum, activity) => sum + (performedDuration(activity) ?? 0), 0);
  const km = activities.reduce((sum, activity) => sum + (performedDistance(activity) ?? 0), 0);
  // Yoga's minutes behind a run's distance would read as a very slow run, so then only the time is shown.
  const oneMeasure = !minutes || activities.every((activity) => !performedDuration(activity) || performedDistance(activity));
  const distance = km && oneMeasure ? activities.every((activity) => inMetres(activity.activityType)) ? distanceText(km, true) : km < 1 ? `${Math.round(km * 1000)} m` : `${formatMeasure(km)} km` : "";
  // Rounds are the score of a CrossFit or sparring session; next to other work they would only confuse.
  const rounds = activities.length === 1 && !done.length && !activities[0]!.segments?.length ? roundsScore(activities[0]!) : "";
  const pieces = [done.length ? countLabel(done.length, "exercise") : "", working ? countLabel(working, "set") : "", distance, rounds, minutes ? minutesText(minutes) : ""].filter(Boolean);
  return pieces.join(" · ") || summarizeWorkout(workout);
};

export const summarizeWorkout = (workout: WorkoutSession) => {
  if (workout.hyrox) return hyroxSummary(workout.hyrox);
  const doneSets = workout.exercises.flatMap((exercise) => exercise.sets.filter((set) => set.completed && !set.skipped));
  const warmups = doneSets.filter((set) => set.warmup).length;
  const sets = doneSets.length - warmups;
  const activities = workout.cardio.filter(activity => !activity.skipped && hasCompletedActivityWork(activity));
  const duration = activities.reduce(
    (sum, activity) => sum + (performedDuration(activity) ?? 0),
    0,
  );
  const distance = activities.reduce(
    (sum, activity) => sum + (performedDistance(activity) ?? 0),
    0,
  );
  const usedExercises = workout.exercises.filter(exercise => exercise.sets.some(set => set.completed && !set.skipped));
  const pieces = [];
  if (usedExercises.length) {
    pieces.push(`${usedExercises.length} exercise${usedExercises.length === 1 ? "" : "s"}`);
  }
  if (sets) pieces.push(`${countLabel(sets, "completed set")}${warmups ? ` + ${countLabel(warmups, "warm-up")}` : ""}`);
  else if (warmups) pieces.push(countLabel(warmups, "warm-up set"));
  const measures = activities.map(performedActivityMeasure);
  const durationIncomplete = measures.some(measure => measure.minutesIncomplete);
  const distanceIncomplete = measures.some(measure => measure.distanceIncomplete);
  if (duration) pieces.push(`${formatMeasure(duration)} cardio min${durationIncomplete ? " · not fully recorded" : ""}`);
  if (distance) pieces.push(`${formatMeasure(distance)} km${distanceIncomplete ? " · not fully recorded" : ""}`);
  if (activities.length && !duration && !distance) {
    pieces.push(`${activities.length} activit${activities.length === 1 ? "y" : "ies"}${durationIncomplete || distanceIncomplete ? " · not fully recorded" : ""}`);
  }
  const pending = unconfirmedActualActivities(workout);
  if (pending.length) {
    const note = pending.length === 1
      ? "1 activity has entered results that are not marked complete"
      : `${pending.length} activities have entered results that are not marked complete`;
    if (!pieces.length) {
      let distance = 0;
      let duration = 0;
      let hasDistance = false;
      let hasDuration = false;
      for (const activity of pending) {
        if (activity.efforts?.length) {
          for (const effort of activity.efforts) {
            if (effort.completed || !effortHasTypedActual(effort)) continue;
            if (typeof effort.actualDistanceM === "number") { distance += effort.actualDistanceM / 1000; hasDistance = true; }
            if (typeof effort.actualDurationSec === "number") { duration += effort.actualDurationSec / 60; hasDuration = true; }
          }
        } else {
          if (typeof activity.actualDistanceKm === "number") { distance += activity.actualDistanceKm; hasDistance = true; }
          if (typeof activity.actualDurationMin === "number") { duration += activity.actualDurationMin; hasDuration = true; }
        }
      }
      const labels = new Set(pending.map(activityHistoryLabel));
      const facts = [
        hasDistance ? `${formatMeasure(distance)} km` : "",
        hasDuration ? minutesText(duration) : "",
        labels.size === 1 ? [...labels][0] : "",
        note,
      ].filter(Boolean);
      return facts.join(" · ");
    }
    pieces.push(note);
  }
  if (!pieces.length) {
    const skippedSets = workout.exercises.reduce((sum, e) => sum + e.sets.filter(s => s.skipped && !s.completed).length, 0);
    const skippedActivities = workout.cardio.filter(c => c.skipped).length;
    if (skippedSets > 0 || skippedActivities > 0) {
      const parts = [];
      if (skippedSets > 0) parts.push(`${skippedSets} ${skippedSets === 1 ? "set" : "sets"} skipped`);
      if (skippedActivities > 0) parts.push(`${skippedActivities} ${skippedActivities === 1 ? "activity" : "activities"} skipped`);
      return parts.join(" · ");
    }
  }
  return pieces.join(" · ") || "No work recorded";
};

export type OrderedWorkoutBlock =
  | { type: "exercise"; exercise: ExerciseBlock }
  | { type: "activity"; activity: CardioEntry };

export const orderedWorkoutBlocks = (workout: WorkoutSession): OrderedWorkoutBlock[] =>
  normalizedBlockOrder(workout).reduce<OrderedWorkoutBlock[]>((blocks, block) => {
    if (block.type === "exercise") {
      const exercise = workout.exercises.find((item) => item.id === block.id);
      if (exercise) blocks.push({ type: "exercise", exercise });
    } else {
      const activity = workout.cardio.find((item) => item.id === block.id);
      if (activity) blocks.push({ type: "activity", activity });
    }
    return blocks;
  }, []);

export function AppMark({ compact = false }: { compact?: boolean }) {
  return (
    <div className="app-mark flex items-center gap-3">
      <span className="grid size-10 place-items-center rounded-[14px] bg-[var(--lime)] text-[#11140d] shadow-[0_0_24px_rgba(var(--theme-accent-rgb),.18)]">
        <Dumbbell className="size-5" strokeWidth={2.4} />
      </span>
      {!compact && (
        <div className="app-mark-copy min-w-0">
          <p className="text-[1.05rem] font-black tracking-[-0.04em] text-white">Coach Loop</p>
          <p className="text-xs font-medium text-white/60">Local training log · Version {APP_VERSION_SHORT}</p>
        </div>
      )}
    </div>
  );
}

export const navItems: { value: MainView; label: string; icon: typeof Activity }[] = [
  { value: "today", label: "Today", icon: Activity },
  { value: "history", label: "History", icon: History },
  { value: "coach", label: "Coach", icon: Bot },
  { value: "progress", label: "Progress", icon: BarChart3 },
  { value: "settings", label: "Settings", icon: Settings },
];

export function EmptyPanel({
  icon: Icon,
  title,
  text,
  action,
}: {
  icon: typeof Activity;
  title: string;
  text: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="empty-panel">
      <span className="grid size-12 shrink-0 place-items-center rounded-2xl border border-white/8 bg-white/[0.035] text-[var(--lime)]">
        <Icon className="size-5" />
      </span>
      <div>
        <h2 className="font-extrabold tracking-[-0.025em] text-white">{title}</h2>
        <p className="mt-1 max-w-md text-sm leading-6 text-white/60">{text}</p>
      </div>
      {action}
    </div>
  );
}

export const syncCopy: Record<SyncStatus, string> = {
  connecting: "Connecting…",
  saving: "Saving…",
  synced: "Saved on this device",
  offline: "Offline · saved here",
  error: "Sync needs attention",
};
