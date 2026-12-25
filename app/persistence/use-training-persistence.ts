"use client";
import { RUN_CLOCK_PREFIX } from "../domain/interval-run";
import { useCallback, useEffect, useMemo, useRef, useState, type SetStateAction } from "react";
import { ZodError } from "zod";
import { toast } from "sonner";
import { COACH_DRAFT_STORAGE_KEY } from "../domain/coach-draft";
import { defaultState, type TrainingState } from "../domain/training-types";
import { buildDemoState, projectDemoUpdate } from "../domain/demo-session";
import { restoredState, type RestoreMode } from "./backup-tools";
import type { ReviewedRestore } from "./backup-review";
import { prepareLoadedState } from "./migrations";
import { resolveFieldConflict } from "./field-conflicts";
import { admitValidatedState, validateLocalState, validateSyncedState, validatedState, validateStateEdit, type ValidatedState } from "./training-validation";
import { loadTrainingState, loadTrainingStateWithRevision, resetTrainingData, saveSnapshot, saveValidatedState, clearQueuedState } from "./training-storage";

export function clearDeviceSessionStorage(
  storage: Pick<Storage, "removeItem"> & { key?: (i: number) => string | null; length?: number },
  { includeRest = false }: { includeRest?: boolean } = {},
) {
  try {
    storage.removeItem(COACH_DRAFT_STORAGE_KEY);
    const keys: string[] = [];
    if (typeof storage.key === "function" && typeof storage.length === "number") {
      for (let i = 0; i < storage.length; i++) {
        const key = storage.key(i);
        if (key !== null) keys.push(key);
      }
    } else if (typeof Object.keys === "function") {
      keys.push(...Object.keys(storage));
    }
    for (const key of keys) {
      if (key.startsWith("coach-loop-position-") || key.startsWith(RUN_CLOCK_PREFIX)) storage.removeItem(key);
      if (includeRest && key.startsWith("coach-loop-rest-")) storage.removeItem(key);
    }
    if (includeRest) {
      storage.removeItem("coach-loop-backup-nudge-until");
      storage.removeItem("coach-loop-bodyweight-nudge");
      storage.removeItem("coach-loop-progress");
    }
  } catch {
    /* Optional browser preferences. */
  }
}

/** GitHub Pages edition: local IndexedDB only. Backups are exported in Settings. */
export function useTrainingPersistence() {
  const [state, setReactState] = useState<ValidatedState>(() => validatedState(defaultState()));
  const latestStateRef = useRef(state);
  const [busy, setBusy] = useState(false);
  const [committing, setCommitting] = useState(false);
  const operation = useRef(false);
  const exclusiveOperation = useRef(false);
  const pendingUpdatesRef = useRef<SetStateAction<TrainingState>[]>([]);
  const lastPersistedStateRef = useRef<ValidatedState | null>(null);
  const expectedRevisionRef = useRef<number | null>(null);
  const logEpochRef = useRef(0);
  const [ready, setReady] = useState(false);
  const [loadError, setLoadError] = useState(false);
  const [localSaveStatus, setLocalSaveStatus] = useState<"saving" | "saved" | "error">("saving");
  const [localSaveError, setLocalSaveError] = useState<string | null>(null);
  const localSaveStatusRef = useRef(localSaveStatus);
  localSaveStatusRef.current = localSaveStatus;
  const dirtyRef = useRef(false);
  /** A confirmed action whose write failed, with the log it was meant for. */
  const failedActionRef = useRef<{ update: (current: TrainingState) => TrainingState; base: ValidatedState } | null>(null);
  const [failedAction, setFailedAction] = useState(false);
  const clearFailedAction = useCallback(() => { failedActionRef.current = null; setFailedAction(false); }, []);
  const [localSaveRetry, setLocalSaveRetry] = useState(0);
  const demoRef = useRef<ValidatedState | null>(null);
  const [demoState, setDemoState] = useState<ValidatedState | null>(null);
  const liveStateRef = useMemo(() => ({ get current() { return demoRef.current ?? latestStateRef.current; } }), []);

  const rememberDemo = (next: TrainingState) => {
    const checked = validatedState(next);
    demoRef.current = checked;
    setDemoState(checked);
    return checked;
  };
  const enterDemo = useCallback(() => {
    try { rememberDemo(buildDemoState()); }
    catch { toast.error("Demo could not be opened"); }
  }, []);
  const exitDemo = useCallback(() => {
    demoRef.current = null;
    setDemoState(null);
  }, []);

  const setState = useCallback((update: SetStateAction<TrainingState>) => {
    if (exclusiveOperation.current) { toast.error("Wait for recovery or reset to finish"); return; }
    if (operation.current) {
      pendingUpdatesRef.current.push(update);
      return;
    }
    let checked: ValidatedState;
    try {
      const next = typeof update === "function" ? update(latestStateRef.current) : update;
      checked = validateStateEdit(latestStateRef.current, next);
    }
    catch (error) {
      const issue = error instanceof ZodError ? error.issues[0] : null;
      const field = issue?.path?.length ? String(issue.path.at(-1)) : null;
      toast.error(field ? `Invalid ${field} value; your saved log was kept` : "This change is invalid; your saved log was kept");
      return;
    }
    latestStateRef.current = checked;
    dirtyRef.current = true;
    // The athlete moved on; replaying the older action could undo this edit.
    clearFailedAction();
    setLocalSaveStatus("saving");
    setReactState(checked);
  }, [clearFailedAction]);
  const applyProjectedUpdate = useCallback((update: SetStateAction<TrainingState>) => {
    if (demoRef.current) {
      try { rememberDemo(projectDemoUpdate(latestStateRef.current, demoRef.current, update).demo!); }
      catch { toast.error("This change is invalid; the demo was kept"); }
      return;
    }
    setState(update);
  }, [setState]);

  useEffect(() => {
    let disposed = false;
    const readStateWithRevision = () =>
      typeof loadTrainingStateWithRevision === "function"
        ? loadTrainingStateWithRevision()
        : loadTrainingState().then((state) => ({ state, revision: null }));
    void readStateWithRevision().then(async ({ state: stored, revision }) => {
      expectedRevisionRef.current = revision;
      if (stored && stored.evidenceVersion !== 2) {
        validateLocalState(stored);
        await saveSnapshot(stored, "before-evidence-migration");
      }
      const sanitizedStored = stored && typeof stored === "object" ? (() => {
        const delW = new Set(Array.isArray(stored.deletedWorkoutIds) ? stored.deletedWorkoutIds : []);
        const delBw = new Set(Array.isArray(stored.deletedBodyweightIds) ? stored.deletedBodyweightIds : []);
        return {
          ...stored,
          workouts: Array.isArray(stored.workouts)
            ? stored.workouts.filter((w) => !delW.has(w.id)).map((w) => {
                const delE = new Set(Array.isArray(w.deletedExerciseIds) ? w.deletedExerciseIds : []);
                const delA = new Set(Array.isArray(w.deletedActivityIds) ? w.deletedActivityIds : []);
                return {
                  ...w,
                  exercises: Array.isArray(w.exercises)
                    ? w.exercises.filter((e) => !delE.has(e.id)).map((e) => {
                        const delS = new Set(Array.isArray(e.deletedSetIds) ? e.deletedSetIds : []);
                        return { ...e, sets: Array.isArray(e.sets) ? e.sets.filter((s) => !delS.has(s.id)) : e.sets };
                      })
                    : w.exercises,
                  cardio: Array.isArray(w.cardio) ? w.cardio.filter((a) => !delA.has(a.id)) : w.cardio,
                };
              })
            : stored.workouts,
          bodyweightEntries: Array.isArray(stored.bodyweightEntries) ? stored.bodyweightEntries.filter((b) => !delBw.has(b.id)) : stored.bodyweightEntries,
        };
      })() : stored;
      const next = admitValidatedState(prepareLoadedState(sanitizedStored ?? defaultState()));
      if (disposed) return;
      if (stored && stored.evidenceVersion === 2) lastPersistedStateRef.current = next;
      latestStateRef.current = next;
      setReactState(next);
      setReady(true);
    }).catch(() => { if (!disposed) setLoadError(true); });
    return () => { disposed = true; };
  }, []);

  useEffect(() => {
    if (!ready) return;
    const timer = setTimeout(() => {
      void navigator.storage?.persist?.().catch(() => undefined);
    }, 1500);
    return () => clearTimeout(timer);
  }, [ready]);

  useEffect(() => {
    if (!ready || operation.current || demoRef.current || demoState !== null) return;
    if (state === lastPersistedStateRef.current && localSaveStatusRef.current === "saved") return;
    let current = true;
    let skipped = false;
    // IndexedDB status follows the start and completion of an external save.
    setLocalSaveStatus("saving");
    void Promise.resolve().then(() => {
      if (!current || operation.current || demoRef.current) { skipped = true; return; }
      return saveValidatedState(state, expectedRevisionRef.current, (nextRev) => {
        expectedRevisionRef.current = nextRev;
      });
    }).then(
      () => {
        if (!skipped && current && !operation.current) {
          lastPersistedStateRef.current = state;
          dirtyRef.current = false;
          setLocalSaveError(null);
          setLocalSaveStatus("saved");
        }
      },
      (error) => { if (!skipped && current && !operation.current) { setLocalSaveError(error instanceof Error ? error.message : null); setLocalSaveStatus("error"); } },
    );
    return () => { current = false; };
  }, [state, ready, localSaveRetry, demoState]);

  useEffect(() => {
    if (!ready) return;
    const flush = () => {
      if (demoRef.current || operation.current || (!dirtyRef.current && localSaveStatusRef.current === "saved")) return;
      const target = latestStateRef.current;
      void saveValidatedState(target, expectedRevisionRef.current, (nextRev) => {
        expectedRevisionRef.current = nextRev;
      }).then(
        () => {
          if (target === latestStateRef.current && !operation.current) {
            lastPersistedStateRef.current = target;
            dirtyRef.current = false;
            setLocalSaveError(null);
            setLocalSaveStatus("saved");
          }
        },
        (error) => {
          if (target === latestStateRef.current && !operation.current) {
            setLocalSaveError(error instanceof Error ? error.message : null);
            setLocalSaveStatus("error");
          }
        },
      );
    };
    const whenHidden = () => { if (document.visibilityState === "hidden") flush(); };
    document.addEventListener("visibilitychange", whenHidden);
    window.addEventListener("pagehide", flush);
    return () => { document.removeEventListener("visibilitychange", whenHidden); window.removeEventListener("pagehide", flush); };
  }, [ready]);

  useEffect(() => {
    if (!ready || localSaveStatus !== "error") return;
    const retry = () => { if (document.visibilityState === "visible") setLocalSaveRetry((value) => value + 1); };
    window.addEventListener("focus", retry);
    document.addEventListener("visibilitychange", retry);
    return () => { window.removeEventListener("focus", retry); document.removeEventListener("visibilitychange", retry); };
  }, [ready, localSaveStatus]);

  const resetAll = async () => {
    if (demoRef.current) { toast.error("Exit demo before erasing the log"); return false; }
    if (operation.current) return false;
    pendingUpdatesRef.current = [];
    operation.current = true; exclusiveOperation.current = true; setBusy(true);
    const cleared = validatedState(defaultState());
    try {
      const kept = await resetTrainingData(cleared, undefined, latestStateRef.current);
      if (typeof loadTrainingStateWithRevision === "function") {
        const { revision } = await loadTrainingStateWithRevision();
        expectedRevisionRef.current = revision;
      }
      logEpochRef.current += 1;
      clearFailedAction();
      toast.dismiss?.();
      try {
        clearDeviceSessionStorage(localStorage, { includeRest: true });
        clearDeviceSessionStorage(sessionStorage, { includeRest: true });
        sessionStorage.removeItem("coach-loop-history-view");
      } catch { /* Optional browser preferences. */ }
      lastPersistedStateRef.current = cleared;
      dirtyRef.current = false;
      latestStateRef.current = cleared; setReactState(cleared); setLocalSaveError(null); setLocalSaveStatus("saved");
      toast.success(kept === false ? "This device's log was erased. It was empty, so any earlier recovery copy was left as it is" : "This device's log was erased. One recovery copy of the previous log was kept");
      return true;
    } catch { toast.error("Reset failed; your local log was retained"); return false; }
    finally { operation.current = false; exclusiveOperation.current = false; setBusy(false); }
  };
  const flushLatest = async () => {
    if (operation.current) throw new Error("Recovery is still running");
    try {
      let candidate: ValidatedState;
      do {
        candidate = latestStateRef.current;
        await saveValidatedState(candidate, expectedRevisionRef.current, (nextRev) => {
          expectedRevisionRef.current = nextRev;
        });
      } while (candidate !== latestStateRef.current);
      lastPersistedStateRef.current = candidate;
      dirtyRef.current = false; setLocalSaveError(null); setLocalSaveStatus("saved");
    } catch (error) { setLocalSaveError(error instanceof Error ? error.message : null); setLocalSaveStatus("error"); throw error; }
  };
  /** Final confirmations publish success only after the transaction commits.
   * Keep the editable draft in memory on failure; prevent old lifecycle saves
   * from overtaking the final write while this operation is locked. */
  const commitState = async (update: SetStateAction<TrainingState>) => {
    if (demoRef.current) {
      const next = rememberDemo(projectDemoUpdate(latestStateRef.current, demoRef.current, update).demo!);
      return next;
    }
    if (operation.current) throw new Error("A save or recovery operation is already running");
    operation.current = true; setCommitting(true); setLocalSaveStatus("saving");
    let writing = false;
    clearFailedAction();
    try {
      const next = validatedState(typeof update === "function" ? update(latestStateRef.current) : update);
      writing = true;
      await saveValidatedState(next, expectedRevisionRef.current, (nextRev) => {
        expectedRevisionRef.current = nextRev;
      });
      writing = false;
      const queued = pendingUpdatesRef.current.splice(0);
      let resolved = next;
      if (queued.length > 0) {
        let queueFailed = false;
        for (const pending of queued) {
          try {
            const candidate = typeof pending === "function" ? pending(resolved) : pending;
            resolved = validateStateEdit(resolved, candidate);
          } catch { queueFailed = true; }
        }
        if (queueFailed) toast.error("An invalid queued edit was skipped; your saved log was kept");
        dirtyRef.current = resolved !== next;
        latestStateRef.current = resolved;
        setReactState(resolved);
        if (!dirtyRef.current) {
          lastPersistedStateRef.current = resolved;
          setLocalSaveError(null);
          setLocalSaveStatus("saved");
        }
        else setLocalSaveStatus("saving");
      } else {
        lastPersistedStateRef.current = resolved;
        dirtyRef.current = false;
        latestStateRef.current = resolved; setReactState(resolved); setLocalSaveError(null); setLocalSaveStatus("saved");
      }
      return resolved;
    } catch (error) {
      const queued = pendingUpdatesRef.current.splice(0);
      clearQueuedState?.();
      if (queued.length > 0) {
        let resolved = latestStateRef.current;
        let applied = 0;
        let dropped = 0;
        for (const pending of queued) {
          try {
            const candidate = typeof pending === "function" ? pending(resolved) : pending;
            resolved = validateStateEdit(resolved, candidate);
            applied += 1;
          } catch { dropped += 1; }
        }
        if (applied > 0) {
          dirtyRef.current = true;
          latestStateRef.current = resolved;
          setReactState(resolved);
        }
        toast.error(
          applied > 0
            ? `Your last action was not saved. Repeat it once saving works again. ${applied === 1 ? "1 later edit is" : `${applied} later edits are`} kept${dropped ? ` and ${dropped} could not be used` : ""}.`
            : "Your last action was not saved, and neither were the edits after it. Your saved log is unchanged.",
        );
      }
      // Edits queued behind a failed action mean the log moved on, so only a clean failure can be replayed.
      if (writing && queued.length === 0 && typeof update === "function") {
        failedActionRef.current = { update, base: latestStateRef.current };
        setFailedAction(true);
      }
      setLocalSaveError(error instanceof Error ? error.message : null);
      setLocalSaveStatus("error");
      throw error;
    }
    finally { operation.current = false; setCommitting(false); }
  };
  /** Retry repeats the failed action itself. Saving the unchanged log would only hide that it was lost. */
  const retrySave = async (): Promise<boolean> => {
    const failed = failedActionRef.current;
    if (!failed || demoRef.current) { setLocalSaveRetry((value) => value + 1); return false; }
    if (failed.base !== latestStateRef.current) {
      clearFailedAction();
      toast.info("Your log changed since then. Repeat the action if you still want it.");
      setLocalSaveRetry((value) => value + 1);
      return false;
    }
    try { await commitState(failed.update); }
    catch { return false; /* commitState keeps the banner and the action for another try. */ }
    toast.success("Your last action is now saved");
    return true;
  };
  const restoreBackup = async (backup: TrainingState, recover = false, mode: RestoreMode = "merge", reviewed?: ReviewedRestore) => {
    if (demoRef.current) throw new Error("Exit demo before restoring a backup");
    if (operation.current) throw new Error("Recovery is already running");
    operation.current = true; exclusiveOperation.current = true; setBusy(true);
    pendingUpdatesRef.current = [];
    let writingStorage = false;
    try {
      validateSyncedState(backup);
      if (reviewed && JSON.stringify(reviewed.base) !== JSON.stringify(latestStateRef.current)) throw new Error("Your log changed after preview. Review the restore again before applying it.");
      writingStorage = true;
      await saveValidatedState(latestStateRef.current, expectedRevisionRef.current, (nextRev) => {
        expectedRevisionRef.current = nextRev;
      });
      await saveSnapshot(latestStateRef.current, "before-restore");
      const next = validatedState(reviewed ? reviewed.next : restoredState(latestStateRef.current, backup, mode, recover));
      await saveValidatedState(next, expectedRevisionRef.current, (nextRev) => {
        expectedRevisionRef.current = nextRev;
      });
      clearFailedAction();
      if (mode === "replace") {
        logEpochRef.current += 1;
        toast.dismiss?.();
        try {
          clearDeviceSessionStorage(localStorage, { includeRest: false });
          clearDeviceSessionStorage(sessionStorage, { includeRest: false });
          sessionStorage.removeItem("coach-loop-history-view");
        } catch { /* Optional browser preferences. */ }
      }
      lastPersistedStateRef.current = next;
      dirtyRef.current = false;
      latestStateRef.current = next;
      setReactState(next);
      setLocalSaveError(null);
      setLocalSaveStatus("saved");
    } catch (error) {
      if (writingStorage) {
        clearQueuedState?.();
        setLocalSaveError(error instanceof Error ? error.message : null);
        setLocalSaveStatus("error");
      }
      throw error;
    } finally { operation.current = false; exclusiveOperation.current = false; setBusy(false); }
  };
  const saveRecoveryCopy = (snapshot: TrainingState, reason: string) => {
    if (demoRef.current) return;
    void saveSnapshot(snapshot, reason).catch(() => toast.error("Recovery copy could not be saved"));
  };
  const resolveConflict = async (id: string, value: unknown) => {
    if (demoRef.current) { toast.error("Exit demo before resolving a conflict"); return; }
    setState((current) => resolveFieldConflict(current, id, value));
  };

  return {
    state, setState: applyProjectedUpdate, busy, committing, commitState, flushLatest, displayedState: demoState ?? state, applyProjectedUpdate,
    demoActive: demoState !== null, enterDemo, exitDemo, liveStateRef,
    resolveConflict, restoreBackup, saveRecoveryCopy,
    loadError, ready, syncFailure: null, localSaveStatus, localSaveError, setLocalSaveRetry, retrySave,
    failedAction: failedAction && demoState === null, dismissFailedAction: clearFailedAction,
    syncStatus: "synced" as const, lastSyncedAt: null, resetMismatch: false,
    latestStateRef, logEpochRef, retrySync: () => undefined, resetAll, openResetLog: async () => undefined,
  };
}
