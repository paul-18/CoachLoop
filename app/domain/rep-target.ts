export interface RepTarget {
  kind: "reps" | "time" | "total" | "amrap";
  low: number;
  high: number;
  /** The number is for one side, leg or arm; both sides were prescribed. */
  perSide: boolean;
}

const TARGET = /^([1-9]\d*)(?:\s*-\s*([1-9]\d*))?(?:\s*(seconds?|secs?|s|minutes?|mins?))?((?:\s*\/\s*|\s+(?:per|each)\s+)(?:side|leg|arm))?(\s+total)?$/i;

/** One grammar for the rep text the app stores, copies and re-imports. Unknown text stays null, never guessed. */
export function parseRepTarget(value: string): RepTarget | null {
  const text = value.replace(/[\u2013\u2014]/g, "-").trim();
  if (/^amrap$/i.test(text)) return { kind: "amrap", low: 0, high: 0, perSide: false };
  const match = TARGET.exec(text);
  if (!match) return null;
  const low = Number(match[1]);
  const high = match[2] ? Number(match[2]) : low;
  if (match[2] && high <= low) return null;
  if (match[5] && (match[2] || match[3] || match[4])) return null;
  return { kind: match[5] ? "total" : match[3] ? "time" : "reps", low, high, perSide: Boolean(match[4]) };
}

/** A plank, wall sit or hang is counted in time when a target or result says so, or when nothing planned it in reps. */
export function isTimedHold(sets: ReadonlyArray<{ plannedReps: string; actualReps: string }>, knownHold: boolean): boolean {
  if (sets.some((set) => parseRepTarget(set.plannedReps)?.kind === "time" || parseRepTarget(set.actualReps)?.kind === "time")) return true;
  return knownHold && !sets.some((set) => set.plannedReps.trim());
}

/** What was typed for a hold, saved so it can never be read as reps: 45 becomes 45 sec. The set's own target decides the unit and side. */
export function asHoldResult(typed: string, plannedReps: string): string {
  const text = typed.trim(), planned = parseRepTarget(plannedReps);
  if (!/^[1-9]\d*$/.test(text) || (plannedReps.trim() && planned?.kind !== "time")) return text;
  return `${text} ${/\d\s*m/i.test(plannedReps) ? "min" : "sec"}${planned?.perSide ? "/side" : ""}`;
}

/** The plain number inside a saved hold, for editing on the number pad; null when putting the unit back would change it. */
export function holdNumber(saved: string, plannedReps: string): string | null {
  const number = /^\d+(?=\s*(?:s|m))/i.exec(saved.trim())?.[0];
  return number && asHoldResult(number, plannedReps) === saved.trim() ? number : null;
}

export const validRepTarget = (value: string) => parseRepTarget(value) !== null;

/** A single recorded result such as 12, 12/side or 30 sec. Ranges and AMRAP are targets, not results. */
export function isRecordedRepResult(value: string) {
  const target = parseRepTarget(value);
  return target !== null && target.kind !== "amrap" && target.low === target.high;
}
