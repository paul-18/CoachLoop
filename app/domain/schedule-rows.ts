import type { TrainingState } from "./training-types";

export type ScheduleRow = { id: string; kind: "event" | "phase"; label: string; start: string; end: string };

/** Events and longer periods together, soonest first. Removed ones are left out. */
export function scheduleRows(schedule: TrainingState["scheduleContext"]): ScheduleRow[] {
  return [
    ...schedule.events.filter((item) => !item.deletedAt).map((item) => ({ id: item.id, kind: "event" as const, label: item.label, start: item.date, end: item.date })),
    ...schedule.phases.filter((item) => !item.deletedAt).map((item) => ({ id: item.id, kind: "phase" as const, label: item.label, start: item.start, end: item.end })),
  ].sort((a, b) => a.start.localeCompare(b.start) || a.label.localeCompare(b.label));
}

/** "today", "tomorrow", "in 6 days" or "3 days ago". */
export function dayDistance(today: string, day: string): string {
  const days = Math.round((Date.parse(`${day}T12:00:00Z`) - Date.parse(`${today}T12:00:00Z`)) / 86_400_000);
  if (days === 0) return "today";
  if (days === 1) return "tomorrow";
  return days > 0 ? `in ${days} days` : days === -1 ? "yesterday" : `${-days} days ago`;
}
