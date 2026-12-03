interface UpdateEnvironment {
  workerEvents: EventTarget;
  pageEvents: EventTarget;
  waiting: () => ServiceWorker | null;
  controller: () => ServiceWorker | null;
  visible: () => boolean;
  reload: () => void;
  onStatus?: (message: string) => void;
}
interface Intent {
  worker: ServiceWorker;
  save: () => Promise<void>;
  safe: () => boolean;
  resolve: () => void;
  reject: (error: Error) => void;
  timer: ReturnType<typeof setTimeout>;
  channel: MessageChannel;
}

/** Only a deliberately requested worker may restart the page. If activation
 * times out, the intent is cleared so a later request can post again
 * instead of reporting "still pending" forever. */
export function createUpdateCoordinator(env: UpdateEnvironment, timeoutMs = 15_000) {
  let intent: Intent | null = null;
  let requesting = false, reconciling = false, reloaded = false, disposed = false;
  const notice = (message: string) => { if (!disposed) env.onStatus?.(message); };
  const clear = (current: Intent) => {
    clearTimeout(current.timer); current.channel.port1.close(); current.channel.port2.close();
    if (intent === current) intent = null;
  };
  const reconcile = async () => {
    const current = intent;
    if (!current || reconciling || reloaded || disposed || !env.visible() || !current.safe() || env.controller() !== current.worker) return;
    reconciling = true;
    try {
      await current.save();
      if (intent !== current || disposed || !env.visible() || !current.safe() || env.controller() !== current.worker) return;
      reloaded = true; clear(current); notice(""); current.resolve(); env.reload();
    } catch (error) {
      clear(current);
      notice("Restart deferred: the latest changes could not be saved. Retry saving, then restart here. Your log has not been reloaded.");
      current.reject(error instanceof Error ? error : new Error("Save failed; update restart is deferred"));
    }
    finally { reconciling = false; }
  };
  const resume = () => { void reconcile(); };
  env.workerEvents.addEventListener("controllerchange", resume);
  env.pageEvents.addEventListener("visibilitychange", resume);

  const apply = async (save: () => Promise<void>, safe: () => boolean) => {
    if (disposed) throw new Error("Update coordinator is closed");
    if (reloaded) throw new Error("An update restart is already running");
    if (intent && env.controller() === intent.worker) {
      await reconcile();
      if (reloaded) return;
      throw new Error("Update activation is still pending. Restart will wait until this window is visible, idle and saved.");
    }
    if (requesting) throw new Error("An update restart is already running");
    if (intent) {
      await reconcile();
      if (reloaded) return;
      throw new Error("Update activation is still pending. Restart will wait until this window is visible, idle and saved.");
    }
    requesting = true;
    try {
      if (!safe()) throw new Error("Finish your workout and close editors before updating");
      if (!env.waiting()) throw new Error("No downloaded update is ready yet");
      await save();
      if (disposed || !safe()) throw new Error("Restart deferred; an editor or save is now active");
      // Saving can take time: capture the current waiting worker after it commits.
      const worker = env.waiting();
      if (!worker) throw new Error("The downloaded worker changed while saving. Check updates again.");
      await new Promise<void>((resolve, reject) => {
        const channel = new MessageChannel();
        const current: Intent = {
          worker, save, safe, resolve, reject, channel,
          timer: setTimeout(() => {
            if (intent === current && env.controller() === current.worker) {
              void reconcile().then(() => {
                if (!reloaded && !disposed && intent === current) {
                  current.timer = setTimeout(function poll() {
                    if (intent !== current || reloaded || disposed) return;
                    if (env.controller() === current.worker) {
                      void reconcile().then(() => {
                        if (!reloaded && !disposed && intent === current) {
                          current.timer = setTimeout(poll, Math.min(timeoutMs, 2_000));
                        }
                      });
                    }
                  }, Math.min(timeoutMs, 2_000));
                }
              });
              return;
            }
            if (intent === current) clear(current);
            notice("Update activation timed out. Check for updates and try again when the app is ready.");
            reject(new Error("Update activation timed out. You can request the update again."));
          }, timeoutMs),
        };
        intent = current;
        notice("Restart requested. Waiting for activation and a final successful save; keep editors closed.");
        channel.port1.onmessage = event => {
          if (event.data?.applied === false && intent === current) {
            notice(event.data.reason ?? "Coach Loop is also open in Safari or the Home Screen app. Close the other copy and retry here.");
            clear(current); reject(new Error(event.data.reason ?? "Coach Loop is also open in Safari or the Home Screen app. Close the other copy before updating."));
          }
        };
        try { worker.postMessage({ type: "COACH_LOOP_APPLY_UPDATE" }, [channel.port2]); }
        catch (error) { clear(current); notice("Update activation could not be requested. Check updates and try again."); reject(error); }
      });
    } finally { requesting = false; }
  };
  return {
    apply,
    hasPending: () => intent !== null,
    dispose: () => {
      disposed = true;
      env.workerEvents.removeEventListener("controllerchange", resume);
      env.pageEvents.removeEventListener("visibilitychange", resume);
      if (intent) { const current = intent; clear(current); current.reject(new Error("Update window closed")); }
    },
  };
}
