"use client";

import { useState, type ClipboardEvent } from "react";
import { toast } from "sonner";
import { Input } from "@/components/ui/input";
import { performedDistance, performedDuration } from "../domain/completion";
import type { CardioEntry, Unit, WorkoutSession } from "../domain/training-types";
import { DecimalInput } from "./shared";

export const DISTANCE_TYPES = new Set<CardioEntry["activityType"]>(["run", "walk", "hike", "ruck", "bike", "swim", "row"]);
export const METRE_TYPES = new Set<CardioEntry["activityType"]>(["swim", "row"]);
const PACE_TYPES = new Set<CardioEntry["activityType"]>(["run", "walk", "hike", "ruck"]);
/** Seven days, the longest time the log can hold. */
const MOST_MINUTES = 10_080;

export function paceLine(activity: Pick<CardioEntry, "activityType" | "actualDurationMin" | "actualDistanceKm">): string {
  const { actualDurationMin: minutes, actualDistanceKm: km } = activity;
  if (!minutes || !km || minutes <= 0 || km <= 0) return "";
  if (PACE_TYPES.has(activity.activityType)) {
    const seconds = Math.round((minutes * 60) / km);
    return seconds < 3600 ? `Pace ${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")} per km` : "";
  }
  if (activity.activityType === "bike") return `Speed ${(km / (minutes / 60)).toFixed(1)} km per hour`;
  if (METRE_TYPES.has(activity.activityType)) {
    const per = activity.activityType === "row" ? 500 : 100;
    const seconds = Math.round((minutes * 60) / (km * 1000 / per));
    return seconds < 3600 ? `Pace ${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")} per ${per} m` : "";
  }
  return "";
}
const paceOnly = (line: string) => line.replace(/^(?:Pace|Speed) /, "");

/** The pace of the last one of the same kind, to compare with. */
export function lastPace(activity: CardioEntry, workout: Pick<WorkoutSession, "id" | "date">, history: readonly WorkoutSession[]): string {
  let best: { date: string; pace: string } | null = null;
  for (const item of history) {
    if (item.id === workout.id || item.status !== "completed" || item.date > workout.date || (best && item.date <= best.date)) continue;
    for (const entry of item.cardio) {
      // Intervals have their own pace; an easy run is not compared with them.
      if (entry.activityType !== activity.activityType || entry.skipped || entry.segments?.length) continue;
      const pace = paceOnly(paceLine({ ...entry, actualDurationMin: performedDuration(entry), actualDistanceKm: performedDistance(entry) }));
      if (pace) best = { date: item.date, pace };
    }
  }
  return best ? best.pace.replace(/ (?:per|km per).*$/, "") : "";
}

type Clock = { h: string; m: string; s: string };
const EMPTY: Clock = { h: "", m: "", s: "" };
export const clockParts = (minutes: number | null): Clock => {
  if (minutes === null) return EMPTY;
  const total = Math.round(minutes * 60), h = Math.floor(total / 3600);
  return { h: h ? String(h) : "", m: String(Math.floor((total % 3600) / 60)), s: String(total % 60) };
};
export const clockMinutes = ({ h, m, s }: Clock): number | null =>
  !h && !m && !s ? null : Number(((Number(h || 0) * 3600 + Number(m || 0) * 60 + Number(s || 0)) / 60).toFixed(4));
/** 27:30, 1:02:30 or 27.5, pasted from another app. */
export const readTimeText = (text: string): Clock | null => {
  const parts = text.trim().split(":");
  if (parts.length > 1 && parts.slice(1).some((part) => Number(part) >= 60)) return null;
  if (parts.length > 1) return parts.length <= 3 && parts.every((part) => /^\d{1,3}$/.test(part)) ? clockParts((parts.length === 3 ? Number(parts[0]) * 60 : 0) + Number(parts.at(-2)) + Number(parts.at(-1)) / 60) : null;
  return /^\d+(?:[.,]\d+)?$/.test(text.trim()) && /[.,]/.test(text) ? clockParts(Number(text.trim().replace(",", "."))) : null;
};

const WITH_UNITS = /^(?:(\d{1,3})\s*h(?:(?:ou)?rs?)?\.?)?\s*(?:(\d{1,4})\s*m(?:in(?:ute)?s?)?\.?)?\s*(?:(\d{1,5})\s*s(?:ec(?:ond)?s?)?\.?)?$/i;
/** A whole time put in at once: "30 sec", "1h 20m" or 27:30. Null for plain digits, "unclear" when it must not be guessed. */
export const readTimeEntry = (text: string): Clock | "unclear" | null => {
  const clean = text.trim();
  if (!clean || /^\d+$/.test(clean)) return null;
  const read = readTimeText(clean);
  if (read) return read;
  const units = WITH_UNITS.exec(clean);
  return units ? clockParts(Number(units[1] ?? 0) * 60 + Number(units[2] ?? 0) + Number(units[3] ?? 0) / 60) : "unclear";
};

/** Hours, minutes and seconds in their own boxes: the number keys on a phone have no colon. */
export function TimeBoxes({ label = "Time", value, planned, disabled, onChange }: { label?: string; value: number | null; planned?: number | null; disabled?: boolean; onChange: (minutes: number | null) => void }) {
  const [typed, setTyped] = useState<{ parts: Clock; value: number | null }>(() => ({ parts: clockParts(value), value }));
  // A new number from outside, such as Undo, replaces what is in the boxes; your own typing never jumps.
  const parts = typed.value === value ? typed.parts : clockParts(value);
  const plan = planned == null ? null : clockParts(planned);
  const put = (next: Clock) => {
    const minutes = clockMinutes(next);
    if (minutes !== null && minutes > MOST_MINUTES) return;
    setTyped({ parts: next, value: minutes });
    onChange(minutes);
  };
  const takeWhole = (text: string) => {
    const read = readTimeEntry(text);
    if (read === "unclear") toast.error(`“${text.trim().slice(0, 20)}” is not a time this box can read. Nothing was changed.`, { id: "number-entry" });
    else if (read) put(read);
    return read !== null;
  };
  const paste = (event: ClipboardEvent<HTMLInputElement>) => {
    if (takeWhole(event.clipboardData.getData("text"))) event.preventDefault();
  };
  const box = (key: keyof Clock, name: string, unit: string) => <label className="number-box">
    <Input aria-label={name} inputMode="numeric" enterKeyHint="done" autoComplete="off" disabled={disabled} value={parts[key]} placeholder={plan?.[key] || "0"} onPaste={paste}
      onChange={(event) => { const text = event.target.value, read = readTimeText(text); if (read) put(read); else if (Math.abs(text.length - parts[key].length) > 1 && takeWhole(text)) return; else { const digits = text.replace(/\D/g, ""); if (digits.length <= (key === "m" ? 3 : 2)) put({ ...parts, [key]: digits }); } }} />
    <span aria-hidden="true">{unit}</span>
  </label>;
  return <div className="number-field" role="group" aria-label={label}><p className="field-label">{label}</p><div className="time-boxes">{box("h", "Hours", "hr")}{box("m", "Minutes", "min")}{box("s", "Seconds", "sec")}</div></div>;
}

/** One number with its unit inside the box. */
export function NumberBox({ label, unit, name = `${label} (${unit})`, ...props }: { label: string; unit: string; name?: string } & Omit<React.ComponentProps<typeof DecimalInput>, "aria-label">) {
  return <div className="number-field"><p className="field-label" aria-hidden="true">{label}</p><label className="number-box is-wide"><DecimalInput {...props} aria-label={name} /><span aria-hidden="true">{unit}</span></label></div>;
}

/** Distance, time, pack weight and pace. Used wherever an activity is logged, so it is the same everywhere. */
export function ActivityNumbers({ activity, unit, showDistance, metres, total = false, timePlan, last = "", onPatch }: {
  activity: CardioEntry; unit: Unit; showDistance: boolean; metres: boolean;
  /** Intervals and rounds have parts, so these are the totals. */
  total?: boolean; timePlan?: number | null; last?: string;
  onPatch: (changes: Partial<CardioEntry>) => void;
}) {
  const shown = (km: number | null) => km === null ? null : metres ? Math.round(km * 1000) : km;
  const pace = activity.segments?.length ? "" : paceOnly(paceLine(activity));
  const word = activity.activityType === "run" ? "run" : "time";
  return <div className="activity-numbers">
    {showDistance && <NumberBox label={total ? "Total distance" : "Distance"} unit={metres ? "m" : "km"} min={0} max={metres ? 1_000_000 : 1000} entryUnit={metres ? "m" : "km"} value={shown(activity.actualDistanceKm)}
      placeholder={activity.plannedDistanceKm !== null ? String(shown(activity.plannedDistanceKm)) : "0"}
      onValueChange={(value) => onPatch({ actualDistanceKm: value === null ? null : metres ? Number((value / 1000).toFixed(4)) : value })} />}
    <TimeBoxes label={total ? "Total time" : "Time"} value={activity.actualDurationMin} planned={timePlan ?? activity.plannedDurationMin} onChange={(actualDurationMin) => onPatch({ actualDurationMin })} />
    {pace && <p className="pace-line" role="status"><strong>{pace}</strong>{last && ` · last ${word} ${last}`}</p>}
    {(activity.activityType === "grappling" || activity.activityType === "water_polo") && <NumberBox label="Each round" unit="min" min={0} max={600} entryUnit="min" value={activity.roundMinutes ?? null} placeholder="0" onValueChange={(value) => onPatch({ roundMinutes: value ?? undefined })} />}
    {activity.activityType === "ruck" && <NumberBox label="Pack weight" unit={activity.ruckLoadUnit || unit} min={0} max={1000} entryUnit={activity.ruckLoadUnit} value={activity.ruckLoad} placeholder="0" onValueChange={(ruckLoad) => onPatch({ ruckLoad })} />}
  </div>;
}
