import { useCallback, useEffect, useRef, useState } from "react";
import { createUpdateCoordinator } from "./update-coordinator";

export type UpdateCheckResult = "up-to-date" | "update-ready";

export function useOfflineStatus() {
  const [offlineReady, setOfflineReady] = useState<"checking" | "ready" | "failed">(() =>
    !import.meta.env?.PROD || typeof navigator === "undefined" || !("serviceWorker" in navigator) ? "failed" : "checking",
  );
  const [isOffline, setIsOffline] = useState(() => typeof navigator !== "undefined" && navigator.onLine === false);
  const [updateReady, setUpdateReady] = useState(false);
  const [release, setRelease] = useState<string | null>(null);
  const [updateStatus, setUpdateStatus] = useState("");
  const registrationRef = useRef<ServiceWorkerRegistration | null>(null);
  const refreshRef = useRef<(() => boolean) | null>(null);
  const coordinator = useRef<ReturnType<typeof createUpdateCoordinator> | null>(null);
  const checkUpdates = useCallback(async (): Promise<UpdateCheckResult> => {
    const registration = registrationRef.current;
    if (!registration) throw new Error("Offline installation is not ready yet. Open online and try again.");
    // iPhones can keep reporting offline while the network works, so only a failed request counts as offline.
    try { await registration.update(); } catch { throw new Error("Update check failed; try again while online."); }
    setIsOffline(false);
    const installing = registration.installing;
    if (installing && (installing.state === "installing" || installing.state === "parsed")) {
      let timedOut = false;
      await new Promise<void>(resolve => {
        const timer = setTimeout(() => { timedOut = true; installing.removeEventListener("statechange", onChange); resolve(); }, 15_000);
        const onChange = () => {
          if (installing.state !== "installing" && installing.state !== "parsed") {
            clearTimeout(timer);
            installing.removeEventListener("statechange", onChange);
            resolve();
          }
        };
        installing.addEventListener("statechange", onChange);
      });
      const finalState = installing.state as ServiceWorkerState;
      if (finalState === "redundant") {
        throw new Error("Update failed to install. Check your connection and try again.");
      }
      if (timedOut && finalState === "installing") {
        throw new Error("Update check timed out while installing. Try again on a stronger connection.");
      }
    }
    const hasUpdate = refreshRef.current ? refreshRef.current() : Boolean(registration.waiting || coordinator.current?.hasPending());
    return hasUpdate ? "update-ready" : "up-to-date";
  }, []);
  const applyUpdate = useCallback(async (save: () => Promise<void>, safe: () => boolean = () => false) => {
    if (!coordinator.current) throw new Error("Updates are not available in this window yet");
    await coordinator.current.apply(save, safe);
  }, []);
  useEffect(() => {
    if (!import.meta.env?.PROD || !("serviceWorker" in navigator)) return;
    coordinator.current = createUpdateCoordinator({ workerEvents: navigator.serviceWorker, pageEvents: document,
      waiting: () => registrationRef.current?.waiting ?? null, controller: () => navigator.serviceWorker.controller,
      visible: () => document.visibilityState === "visible", reload: () => window.location.reload(), onStatus: setUpdateStatus });
    let disposed = false;
    let registration: ServiceWorkerRegistration | undefined;
    let observedWorker: ServiceWorker | null = null;
    let lastCheck = 0;
    let offlineCheckId = 0;
    let retries = 0;
    let retryTimer: ReturnType<typeof setTimeout> | undefined;
    /** The first download can break off on a weak connection. Try again by itself: after 10 s, then less and less often. */
    const retryLater = () => {
      clearTimeout(retryTimer);
      if (disposed || retries >= 6) return;
      retryTimer = setTimeout(() => { retries += 1; if (navigator.onLine === false) retryLater(); else void register(); }, 10_000 * 2 ** retries);
    };
    const checkOfflineReady = async (current: ServiceWorkerRegistration) => {
      let worker = navigator.serviceWorker.controller ?? current.active;
      if (!worker) {
        let timer: ReturnType<typeof setTimeout> | undefined;
        try {
          const activated = await Promise.race([navigator.serviceWorker.ready, new Promise<never>((_, reject) => { timer = setTimeout(() => reject(new Error("Installation timed out")), 15_000); })]);
          worker = activated.active ?? navigator.serviceWorker.controller;
        } finally { if (timer) clearTimeout(timer); }
      }
      if (!worker) return { ready: false, release: null };
      const channel = new MessageChannel();
      let timeout: ReturnType<typeof setTimeout> | undefined;
      try {
        return await new Promise<{ ready: boolean; release: string | null }>((resolve, reject) => {
          timeout = setTimeout(() => reject(new Error("Offline check timed out")), 15_000);
          channel.port1.onmessage = event => resolve({ ready: event.data?.ready === true, release: typeof event.data?.release === "string" ? event.data.release : null });
          worker!.postMessage({ type: "COACH_LOOP_CHECK_OFFLINE", repair: navigator.onLine !== false }, [channel.port2]);
        });
      } finally { if (timeout) clearTimeout(timeout); channel.port1.close(); channel.port2.close(); }
    };
    const refresh = () => {
      if (!registration || disposed) return false;
      const pending = (!!registration.waiting && !!navigator.serviceWorker.controller) || !!coordinator.current?.hasPending();
      setUpdateReady(pending);
      const id = ++offlineCheckId;
      void checkOfflineReady(registration).then(result => {
        if (!disposed && id === offlineCheckId) { setOfflineReady(result.ready ? "ready" : "failed"); setRelease(result.release); if (!result.ready) retryLater(); }
      }).catch(() => { if (!disposed && id === offlineCheckId) { setOfflineReady("failed"); retryLater(); } });
      return pending;
    };
    refreshRef.current = refresh;
    const onState = () => { if (["installed", "activated"].includes(observedWorker?.state ?? "")) refresh(); };
    const onUpdate = () => {
      observedWorker?.removeEventListener("statechange", onState);
      observedWorker = registration?.installing ?? null;
      observedWorker?.addEventListener("statechange", onState);
      if (["installed", "activated"].includes(observedWorker?.state ?? "")) refresh();
    };
    const maybeUpdateRegistration = () => {
      if (registration && (navigator.onLine === false || Date.now() - lastCheck > 60_000)) {
        lastCheck = Date.now();
        void registration.update().then(() => { if (!disposed) setIsOffline(false); }, () => undefined);
      }
    };
    const foreground = () => {
      if (document.visibilityState !== "visible") return;
      refresh();
      maybeUpdateRegistration();
    };
    const register = async () => {
      try {
        registration = await navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`, { updateViaCache: "none" });
        if (disposed) return;
        registrationRef.current = registration;
        registration.addEventListener("updatefound", onUpdate);
        navigator.serviceWorker.addEventListener("controllerchange", refresh);
        onUpdate();
        if (document.visibilityState === "visible") foreground();
        else refresh();
      } catch { if (!disposed) { setOfflineReady("failed"); retryLater(); } }
    };
    let rafId = 0;
    const scheduleRegister = () => {
      if (typeof window.requestAnimationFrame === "function") {
        rafId = window.requestAnimationFrame(() => { if (!disposed) void register(); });
      } else {
        void Promise.resolve().then(() => { if (!disposed) void register(); });
      }
    };
    if (document.readyState === "complete") scheduleRegister(); else window.addEventListener("load", scheduleRegister, { once: true });
    document.addEventListener("visibilitychange", foreground); window.addEventListener("online", foreground);
    return () => {
      coordinator.current?.dispose(); coordinator.current = null;
      refreshRef.current = null;
      disposed = true; clearTimeout(retryTimer); if (rafId && typeof window.cancelAnimationFrame === "function") window.cancelAnimationFrame(rafId); window.removeEventListener("load", scheduleRegister); window.removeEventListener("online", foreground); document.removeEventListener("visibilitychange", foreground);
      navigator.serviceWorker.removeEventListener("controllerchange", refresh); registration?.removeEventListener("updatefound", onUpdate); observedWorker?.removeEventListener("statechange", onState);
    };
  }, []);
  useEffect(() => {
    const syncNetwork = () => setIsOffline(typeof navigator !== "undefined" && navigator.onLine === false);
    let recheck: ReturnType<typeof setTimeout> | undefined;
    const goOffline = () => {
      setIsOffline(true);
      // iPhones can report offline by mistake, so ask the network once before the message stays.
      clearTimeout(recheck);
      recheck = setTimeout(() => { void registrationRef.current?.update().then(() => setIsOffline(false), () => undefined); }, 2_000);
    };
    const goOnline = () => setIsOffline(false);
    syncNetwork();
    window.addEventListener("offline", goOffline);
    window.addEventListener("online", goOnline);
    return () => {
      clearTimeout(recheck);
      window.removeEventListener("offline", goOffline);
      window.removeEventListener("online", goOnline);
    };
  }, []);

  return { offlineReady, isOffline, updateReady, release, updateStatus, checkUpdates, applyUpdate };
}
