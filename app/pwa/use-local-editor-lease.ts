import { useCallback, useEffect, useRef, useState } from "react";
import { acquireEditorLease, editorLeaseChannelName, leaseAfterFinish } from "./editor-lease";

type Lease = "checking" | "owner" | "busy" | "unsupported" | "interrupted";

const BUSY_RETRY_DELAYS = [100, 250, 500];

/** Keep one writable Coach Loop context for the shared IndexedDB snapshot. */
export function useLocalEditorLease(): { lease: Lease; retry: () => void } {
  const [lease, setLease] = useState<Lease>("checking");
  const [attempt, setAttempt] = useState(0);
  const needsReacquireRef = useRef(false);
  const retry = useCallback(() => {
    needsReacquireRef.current = false;
    setLease("checking");
    setAttempt((value) => value + 1);
  }, []);
  useEffect(() => {
    let disposed = false;
    let hiddenByPageHide = false;
    let backoffTimer = 0;
    let currentRequest: ReturnType<typeof acquireEditorLease> | null = null;
    if (!navigator.locks) {
      // The HTTP development preview is not a secure context, so Web Locks is absent.
      // Production keeps the single-editor guard; this only permits local QA.
      // Resolve browser capability after mounting in a client environment.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setLease(import.meta.env?.PROD ? "unsupported" : "owner");
      return;
    }
    const onPageHide = () => {
      hiddenByPageHide = true;
      needsReacquireRef.current = true;
      setLease((current) => (current === "owner" ? "checking" : current));
    };
    window.addEventListener("pagehide", onPageHide);

    const tryAcquire = (busyRetryIndex: number) => {
      if (disposed) return;
      hiddenByPageHide = false;
      const req = acquireEditorLease(navigator.locks, () => {
        if (!disposed) {
          needsReacquireRef.current = false;
          setLease("owner");
        }
      });
      currentRequest = req;
      const settle = (settled: "fulfilled" | "rejected", error?: unknown) => {
        if (disposed || currentRequest !== req) return;
        if (settled === "rejected" && error instanceof DOMException && error.name === "NotAllowedError") {
          if (busyRetryIndex < BUSY_RETRY_DELAYS.length) {
            backoffTimer = window.setTimeout(() => tryAcquire(busyRetryIndex + 1), BUSY_RETRY_DELAYS[busyRetryIndex]);
            return;
          }
          needsReacquireRef.current = false;
          setLease("busy");
          return;
        }
        if (hiddenByPageHide) {
          // Released cleanly for background/bfcache without unmounting app state;
          // reacquire on return to foreground.
          needsReacquireRef.current = true;
          setLease((current) => (current === "owner" ? "checking" : current));
          return;
        }
        if (leaseAfterFinish(settled, error, disposed) === "interrupted") {
          needsReacquireRef.current = false;
          setLease("interrupted");
        }
      };
      void req.finished.then(() => settle("fulfilled"), (error: unknown) => settle("rejected", error));
    };

    tryAcquire(0);
    return () => {
      disposed = true;
      window.clearTimeout(backoffTimer);
      window.removeEventListener("pagehide", onPageHide);
      currentRequest?.dispose();
    };
  }, [attempt]);
  useEffect(() => {
    const onResume = () => {
      if (document.visibilityState !== "visible") return;
      if (lease === "interrupted" || lease === "busy") {
        retry();
      } else if (needsReacquireRef.current) {
        needsReacquireRef.current = false;
        setLease((current) => (current === "owner" ? "checking" : current));
        setAttempt((value) => value + 1);
      }
    };
    document.addEventListener("visibilitychange", onResume);
    window.addEventListener("pageshow", onResume);
    window.addEventListener("focus", onResume);
    let channel: BroadcastChannel | null = null;
    if (lease === "busy" && typeof BroadcastChannel !== "undefined") {
      try {
        channel = new BroadcastChannel(editorLeaseChannelName());
        channel.onmessage = () => retry();
      } catch { /* Ignore BroadcastChannel restrictions. */ }
    }
    return () => {
      document.removeEventListener("visibilitychange", onResume);
      window.removeEventListener("pageshow", onResume);
      window.removeEventListener("focus", onResume);
      channel?.close();
    };
  }, [lease, retry]);
  return { lease, retry };
}