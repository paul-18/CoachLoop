import { useEffect, useState } from "react";

export function useWakeLock(startOn = false) {
  const [keepAwakeRequested, setKeepAwakeRequested] = useState(startOn);
  const [wakeLockHeld, setWakeLockHeld] = useState(false);
  type WakeLockSentinelLike = {
    released?: boolean;
    release: () => Promise<void>;
    addEventListener: (type: "release", listener: () => void) => void;
  };
  useEffect(() => {
    if (!keepAwakeRequested) return;
    let disposed = false, pending = false, reacquireNeeded = false, retries = 0;
    let sentinel: WakeLockSentinelLike | null = null;
    let retryTimer: ReturnType<typeof setTimeout> | undefined;
    let resetTimer: ReturnType<typeof setTimeout> | undefined;
    const maxRetries = 3;
    const acquire = async () => {
      if (disposed || retries >= maxRetries || (sentinel && !sentinel.released) || document.visibilityState !== "visible") return;
      if (pending) { reacquireNeeded = true; return; }
      if (sentinel?.released) sentinel = null;
      const wakeLock = (navigator as Navigator & { wakeLock?: { request: (type: "screen") => Promise<WakeLockSentinelLike> } }).wakeLock;
      if (!wakeLock) { setWakeLockHeld(false); return; }
      pending = true;
      reacquireNeeded = false;
      try {
        const next = await wakeLock.request("screen");
        if (disposed || document.visibilityState !== "visible") { await next.release().catch(() => undefined); return; }
        const acquiredAt = Date.now();
        sentinel = next; setWakeLockHeld(true);
        clearTimeout(resetTimer);
        resetTimer = setTimeout(() => { if (!disposed && sentinel === next) retries = 0; }, 5000);
        next.addEventListener("release", () => {
          clearTimeout(resetTimer);
          if (sentinel !== next) return;
          if (Date.now() - acquiredAt >= 5000) retries = 0;
          sentinel = null; setWakeLockHeld(false);
          if (disposed || document.visibilityState !== "visible" || retries >= maxRetries) return;
          const delay = Math.min(4000, 250 * 2 ** retries++);
          clearTimeout(retryTimer); retryTimer = setTimeout(() => { void acquire(); }, delay);
        });
      } catch {
        if (!disposed) {
          setWakeLockHeld(false);
          // A failed request (e.g. Low Power Mode) schedules no retry on its
          // own: without this the lock stays dead while continuously visible
          // until the user leaves and returns. One bounded re-attempt per
          // failure, still capped by maxRetries so a permanently-blocked
          // request cannot spin.
          if (document.visibilityState === "visible" && retries < maxRetries) {
            const delay = Math.min(4000, 250 * 2 ** retries++);
            clearTimeout(retryTimer);
            retryTimer = setTimeout(() => { void acquire(); }, delay);
          }
        }
      }
      finally {
        pending = false;
        if (reacquireNeeded && !disposed && document.visibilityState === "visible") {
          reacquireNeeded = false;
          void acquire();
        }
      }
    };
    const onResume = () => {
      if (document.visibilityState !== "visible") return;
      clearTimeout(retryTimer);
      retryTimer = undefined;
      retries = 0;
      if (sentinel?.released) sentinel = null;
      void acquire();
    };
    void acquire();
    document.addEventListener("visibilitychange", onResume);
    window.addEventListener("pageshow", onResume);
    window.addEventListener("focus", onResume);
    return () => {
      disposed = true; clearTimeout(retryTimer); clearTimeout(resetTimer);
      document.removeEventListener("visibilitychange", onResume);
      window.removeEventListener("pageshow", onResume);
      window.removeEventListener("focus", onResume);
      void sentinel?.release().catch(() => undefined); setWakeLockHeld(false);
    };
  }, [keepAwakeRequested]);
  return { keepAwakeRequested, setKeepAwakeRequested, wakeLockHeld };
}
