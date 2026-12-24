import { toast } from "sonner";

import { playRestChime } from "./rest-chime";

const LATE_MS = 5_000;
/** An old rest is no longer useful news. */
const STALE_MS = 30 * 60_000;

export const restDeadlineKey = (workoutId: string) => `coach-loop-rest-${workoutId}`;
export const restSourceKey = (workoutId: string) => `coach-loop-rest-from-${workoutId}`;

export function readRestDeadline(workoutId: string): number | null {
  try {
    const deadline = Number(localStorage.getItem(restDeadlineKey(workoutId)));
    return Number.isFinite(deadline) && deadline > 0 ? deadline : null;
  } catch { return null; }
}

export function clearRestDeadline(workoutId: string) {
  try {
    localStorage.removeItem(restDeadlineKey(workoutId));
    localStorage.removeItem(restSourceKey(workoutId));
  } catch { /* The deadline is optional device state. */ }
}

/** iOS pauses web apps behind the lock screen, so a rest that ended there is reported on return, with how long ago. */
export function announceRestComplete(deadline: number, soundEnabled: boolean, now = Date.now()) {
  const late = now - deadline;
  if (late > STALE_MS) return;
  if (late < LATE_MS) {
    toast.success("Rest complete");
  } else {
    const seconds = Math.round(late / 1000);
    toast.success(`Rest finished ${seconds < 60 ? `${seconds} sec` : `${Math.round(seconds / 60)} min`} ago`, { duration: 8000 });
  }
  if (soundEnabled) playRestChime();
}
