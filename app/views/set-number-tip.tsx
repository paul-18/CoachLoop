import { useEffect, useSyncExternalStore } from "react";
import { X } from "lucide-react";

const TIP_KEY = "coach-loop-set-tip";
const listeners = new Set<() => void>();
/** Used when the browser refuses storage, so a closed tip still stays closed until the app is reopened. */
let fallback: string | null = null;

const read = () => { try { return localStorage.getItem(TIP_KEY) ?? fallback; } catch { return fallback; } };
const write = (value: string) => {
  fallback = value;
  try { localStorage.setItem(TIP_KEY, value); } catch { /* Optional preference. */ }
  for (const listener of listeners) listener();
};
const subscribe = (listener: () => void) => { listeners.add(listener); return () => { listeners.delete(listener); }; };

/** Closed with the X, or no longer needed because a set number was tapped. */
export const closeSetNumberTip = () => { if (read() !== "closed") write("closed"); };

/** Belongs to the first workout that shows it, and is gone for good after that one. */
export function SetNumberTip({ workoutId }: { workoutId: string }) {
  const seenIn = useSyncExternalStore(subscribe, read, () => "closed");
  useEffect(() => { if (read() === null) write(workoutId); }, [workoutId]);
  if (seenIn !== null && seenIn !== workoutId) return null;
  return <div className="set-number-tip" role="note">
    <p className="set-hint">Tap a set number for warm-up, skip or a note.</p>
    <button type="button" aria-label="Close tip" onClick={closeSetNumberTip}><X aria-hidden="true" /></button>
  </div>;
}
