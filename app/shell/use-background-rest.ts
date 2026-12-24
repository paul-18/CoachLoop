import { useEffect } from "react";

import { announceRestComplete, clearRestDeadline, readRestDeadline } from "../pwa/rest-notice";

/** Finishes a rest that is still running after the workout screen was closed. Pass null while that screen is open. */
export function useBackgroundRest(workoutId: string | null, soundEnabled: boolean) {
  useEffect(() => {
    if (!workoutId) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const check = () => {
      clearTimeout(timer);
      if (document.visibilityState !== "visible") return;
      const deadline = readRestDeadline(workoutId);
      if (deadline === null) return;
      const left = deadline - Date.now();
      if (left > 0) { timer = setTimeout(check, left + 20); return; }
      clearRestDeadline(workoutId);
      announceRestComplete(deadline, soundEnabled);
    };
    check();
    document.addEventListener("visibilitychange", check);
    window.addEventListener("pageshow", check);
    return () => {
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", check);
      window.removeEventListener("pageshow", check);
    };
  }, [workoutId, soundEnabled]);
}
