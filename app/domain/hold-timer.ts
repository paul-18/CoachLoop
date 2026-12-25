import { parseRepTarget } from "./rep-target";

/** Seconds to get into position, and to change sides. */
export const GET_READY = 5, CHANGE_SIDES = 8;
/** A hold without a target stops by itself after this long. */
const LONGEST = 60 * 60;

export type HoldTarget = { low: number | null; high: number | null; perSide: boolean };
/** Where a running hold is, worked out from the clock so a locked phone never loses time. */
export type HoldRun = HoldTarget & { startedAt: number; /** Seconds held on the first side, once it was stopped early. */ first: number | null };
export type HoldView = { phase: "ready" | "first" | "change" | "hold"; held: number; left: number | null; /** 0 to 1. */ share: number } | { phase: "done"; seconds: number; lateBy: number };

/** "30-45 sec/side" in seconds. Anything that is not a time gives an open hold that counts up. */
export function holdTarget(text: string): HoldTarget {
  const target = parseRepTarget(text);
  if (target?.kind !== "time") return { low: null, high: null, perSide: false };
  const unit = /\d\s*m/i.test(text) ? 60 : 1;
  return { low: target.low * unit, high: target.high * unit, perSide: target.perSide };
}

export const startHold = (target: HoldTarget, now: number): HoldRun => ({ ...target, startedAt: now, first: null });

export function holdView(run: HoldRun, now: number): HoldView {
  const full = run.high ?? LONGEST;
  let at = Math.max(0, now - run.startedAt) / 1000;
  if (at < GET_READY) return { phase: "ready", held: 0, left: GET_READY - at, share: 0 };
  at -= GET_READY;
  const holding = (phase: "first" | "hold"): HoldView => ({ phase, held: at, left: run.high === null ? null : full - at, share: run.high === null ? 0 : at / full });
  let best = full;
  if (run.perSide) {
    const first = run.first ?? full;
    if (at < first) return holding("first");
    at -= first;
    if (at < CHANGE_SIDES) return { phase: "change", held: 0, left: CHANGE_SIDES - at, share: 0 };
    at -= CHANGE_SIDES;
    best = Math.min(full, first);
  }
  return at < full ? holding("hold") : { phase: "done", seconds: best, lateBy: at - full };
}

/** Stop pressed. The first side goes on to the second; otherwise the seconds to save, or null when nothing was held yet. */
export function stopHold(run: HoldRun, now: number): { run: HoldRun } | { seconds: number | null } {
  const view = holdView(run, now);
  if (view.phase === "done") return { seconds: Math.floor(view.seconds) };
  if (view.phase === "first" && view.held >= 1) return { run: { ...run, first: view.held } };
  if (view.phase !== "hold" || view.held < 1) return { seconds: null };
  // Both sides are one result, so the shorter side is the honest one.
  return { seconds: Math.floor(Math.min(view.held, run.first ?? Infinity)) };
}

/** Saved in the words the plan uses: "45 sec/side", or "2 min" when the plan counts minutes. */
export function holdResult(seconds: number, plannedReps: string, perSide: boolean): string {
  const minutes = /\d\s*m/i.test(plannedReps) && seconds % 60 === 0;
  return `${minutes ? seconds / 60 : seconds} ${minutes ? "min" : "sec"}${perSide ? "/side" : ""}`;
}

export const holdClock = (seconds: number) => seconds < 60 ? String(seconds) : `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;

/** "45 sec", "1 min 30 sec" or "30 to 45 sec", for the start button. */
export function holdTargetText({ low, high }: HoldTarget): string {
  if (high === null) return "";
  const words = (seconds: number) => [seconds >= 60 ? `${Math.floor(seconds / 60)} min` : "", seconds % 60 ? `${seconds % 60} sec` : ""].filter(Boolean).join(" ");
  if (low === null || low === high) return words(high);
  const [from, to] = [words(low), words(high)];
  return from.split(" ").at(-1) === to.split(" ").at(-1) ? `${from.replace(/ (?:sec|min)$/, "")} to ${to}` : `${from} to ${to}`;
}
