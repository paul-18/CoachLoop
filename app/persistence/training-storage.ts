import { defaultState, uid, type TrainingState } from "../domain/training-types";

import { assertValidatedState, validateSyncedState, type ValidatedState } from "./training-validation";
import { localScopeSuffix } from "./local-scope";
const DB_NAME = `coach-loop${localScopeSuffix()}`;
const DB_VERSION = 4;
const STATE_STORE = "app";
const SNAPSHOT_STORE = "snapshots";
const SNAPSHOT_META_STORE = "snapshot-meta";
const SYNC_STORE = "sync";
const DEVICE_STORE = "device";
const STATE_KEY = "training-state";
const REVISION_KEY = "state-revision";

export interface SyncMeta {
  revision: number;
  lastSyncedHash: string | null;
  lastSyncedAt: string | null;
  baseline?: TrainingState | null;
  generation?: string | null;
}

const openDatabase = (): Promise<IDBDatabase> =>
  new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const database = request.result;
      if (!database.objectStoreNames.contains(STATE_STORE)) {
        database.createObjectStore(STATE_STORE);
      }
      if (!database.objectStoreNames.contains(SNAPSHOT_STORE)) {
        database.createObjectStore(SNAPSHOT_STORE, { keyPath: "id" });
      }
      if (!database.objectStoreNames.contains(SNAPSHOT_META_STORE)) {
        const metadata = database.createObjectStore(SNAPSHOT_META_STORE, { keyPath: "id" });
        // Upgrade in the same transaction: retain every old payload and backfill
        // small metadata records one at a time, never load all logs into memory.
        const cursor = request.transaction!.objectStore(SNAPSHOT_STORE).openCursor();
        cursor.onsuccess = () => {
          const row = cursor.result;
          if (!row) return;
          const snapshot = row.value as TrainingSnapshot;
          metadata.put({ id: snapshot.id, createdAt: snapshot.createdAt, reason: snapshot.reason });
          row.continue();
        };
      }
      if (!database.objectStoreNames.contains(SYNC_STORE)) {
        database.createObjectStore(SYNC_STORE);
      }
      if (!database.objectStoreNames.contains(DEVICE_STORE)) {
        database.createObjectStore(DEVICE_STORE);
      }
    };
    let rejected = false;
    request.onblocked = () => { rejected = true; reject(new Error("Database upgrade blocked. Close other Coach Loop windows.")); };
    request.onerror = () => { rejected = true; reject(request.error ?? new Error("Database open failed")); };
    request.onsuccess = () => {
      const database = request.result;
      if (rejected) { database.close(); return; }
      database.onversionchange = () => database.close();
      resolve(database);
    };
  });

const transact = async <T>(
  storeName: string,
  mode: IDBTransactionMode,
  action: (store: IDBObjectStore) => IDBRequest<T>,
): Promise<T> => {
  const database = await openDatabase();
  return new Promise((resolve, reject) => {
    let transaction: IDBTransaction | undefined;
    const fail = (error: unknown) => { database.close(); reject(error ?? new Error("Local transaction failed")); };
    try {
      transaction = database.transaction(storeName, mode);
      const request = action(transaction.objectStore(storeName));
      transaction.oncomplete = () => { database.close(); resolve(request.result); };
      transaction.onerror = () => fail(transaction?.error ?? request.error);
      transaction.onabort = () => fail(transaction?.error ?? new Error("Local transaction aborted"));
    } catch (error) {
      try { transaction?.abort(); } catch { /* Transaction may be inactive. */ }
      fail(error);
    }
  });
};

const isRoutineSnapshot = (item: SnapshotMetadata) =>
  item.reason !== "before-restore" && item.reason !== "before-evidence-migration" && item.reason !== "before-reset";

let routineSnapshotsPresent: boolean | null = null;

export const loadTrainingStateWithRevision = async (): Promise<{ state: TrainingState | null; revision: number }> => {
  const database = await openDatabase();
  return new Promise((resolve, reject) => {
    let transaction: IDBTransaction | undefined;
    const fail = (error: unknown) => { database.close(); reject(error ?? new Error("Local transaction failed")); };
    try {
      transaction = database.transaction([STATE_STORE, SNAPSHOT_META_STORE], "readonly");
      const stateStore = transaction.objectStore(STATE_STORE);
      const stateRequest = stateStore.get(STATE_KEY);
      const revRequest = stateStore.get(REVISION_KEY);
      const metaRequest = transaction.objectStore(SNAPSHOT_META_STORE).getAll();
      transaction.oncomplete = () => {
        database.close();
        const revision = typeof revRequest.result === "number" ? revRequest.result : 0;
        const metas = Array.isArray(metaRequest.result) ? (metaRequest.result as SnapshotMetadata[]) : [];
        routineSnapshotsPresent = metas.some(isRoutineSnapshot);
        resolve({ state: (stateRequest.result as TrainingState | undefined) ?? null, revision });
      };
      transaction.onerror = () => fail(
        transaction?.error
        ?? (stateRequest.readyState === "done" ? stateRequest.error : null)
        ?? (metaRequest.readyState === "done" ? metaRequest.error : null),
      );
      transaction.onabort = () => fail(transaction?.error ?? new Error("Local transaction aborted"));
    } catch (error) {
      try { transaction?.abort(); } catch { /* Transaction may be inactive. */ }
      fail(error);
    }
  });
};

export const loadTrainingState = async (): Promise<TrainingState | null> =>
  (await loadTrainingStateWithRevision()).state;

let pendingSave: Promise<unknown> = Promise.resolve();
let queuedState: TrainingState | null = null;
let queuedExpectedRevision: number | null = null;
let queuedRevisionCallback: ((nextRev: number) => void) | null = null;
let draining: Promise<void> | null = null;
let storageEpoch = 0;
export const clearQueuedState = () => {
  queuedState = null;
  queuedExpectedRevision = null;
  queuedRevisionCallback = null;
};
export const saveTrainingState = (state: TrainingState): Promise<void> => {
  return enqueueState(structuredClone(validateSyncedState(state)));
};
/** Internal immutable candidates need neither a second parse nor a pre-queue
 * clone. IndexedDB still performs its own structured clone at store.put. */
export const saveValidatedState = (
  state: ValidatedState,
  expectedRevision?: number | null,
  onRevision?: (nextRev: number) => void,
): Promise<void> => {
  assertValidatedState(state);
  return enqueueState(state, expectedRevision ?? null, onRevision ?? null);
};
const putStateOnDatabase = (
  database: IDBDatabase,
  snapshot: TrainingState,
  expectedRevision: number | null = null,
): Promise<number> =>
  new Promise((resolve, reject) => {
    let transaction: IDBTransaction | undefined;
    let settled = false;
    let nextRev = (expectedRevision ?? 0) + 1;
    const fail = (error: unknown) => {
      if (settled) return;
      settled = true;
      reject(error ?? new Error("Local transaction failed"));
    };
    try {
      transaction = database.transaction(STATE_STORE, "readwrite");
      const store = transaction.objectStore(STATE_STORE);
      const revRequest = store.get(REVISION_KEY);
      revRequest.onerror = () => fail(revRequest.error);
      revRequest.onsuccess = () => {
        try {
          const storedRev = typeof revRequest.result === "number" ? revRequest.result : 0;
          if (expectedRevision !== null && storedRev > expectedRevision) {
            try { transaction?.abort(); } catch { /* Already inactive. */ }
            fail(new Error("Another window saved newer training data. Reload before saving."));
            return;
          }
          nextRev = storedRev + 1;
          store.put(snapshot, STATE_KEY);
          store.put(nextRev, REVISION_KEY);
        } catch (error) {
          try { transaction?.abort(); } catch { /* Already inactive. */ }
          fail(error);
        }
      };
      transaction.oncomplete = () => {
        if (settled) return;
        settled = true;
        resolve(nextRev);
      };
      transaction.onerror = () => fail(transaction?.error ?? revRequest.error);
      transaction.onabort = () => fail(transaction?.error ?? new Error("Local transaction aborted"));
    } catch (error) {
      try { transaction?.abort(); } catch { /* Transaction may be inactive. */ }
      fail(error);
    }
  });

const pruneRoutineSnapshotsOnDatabase = (database: IDBDatabase): Promise<number> =>
  new Promise((resolve, reject) => {
    let transaction: IDBTransaction | undefined;
    let deleted = 0;
    try {
      transaction = database.transaction([SNAPSHOT_STORE, SNAPSHOT_META_STORE], "readwrite");
      const store = transaction.objectStore(SNAPSHOT_STORE);
      const metadata = transaction.objectStore(SNAPSHOT_META_STORE);
      const allRequest = metadata.getAll();
      allRequest.onsuccess = () => {
        const snapshots = allRequest.result as SnapshotMetadata[];
        for (const item of snapshots) {
          if (isRoutineSnapshot(item)) {
            store.delete(item.id);
            metadata.delete(item.id);
            deleted += 1;
          }
        }
      };
      transaction.oncomplete = () => {
        routineSnapshotsPresent = false;
        resolve(deleted);
      };
      const fail = () => reject(transaction?.error ?? new Error("Snapshot prune failed"));
      transaction.onerror = fail;
      transaction.onabort = fail;
    } catch (error) {
      try { transaction?.abort(); } catch { /* Already inactive. */ }
      reject(error);
    }
  });

const putStateWithQuotaRecovery = async (
  snapshot: TrainingState,
  expectedRevision: number | null = null,
): Promise<number> => {
  const database = await openDatabase();
  try {
    try {
      return await putStateOnDatabase(database, snapshot, expectedRevision);
    } catch (error) {
      if (error instanceof DOMException && error.name === "QuotaExceededError" && routineSnapshotsPresent !== false) {
        const deleted = await pruneRoutineSnapshotsOnDatabase(database).catch(() => 0);
        if (deleted > 0) {
          return await putStateOnDatabase(database, snapshot, expectedRevision);
        }
      }
      throw error;
    }
  } finally {
    database.close();
  }
};

const enqueueState = (
  snapshot: TrainingState,
  expectedRevision: number | null = null,
  onRevision: ((nextRev: number) => void) | null = null,
): Promise<void> => {
  queuedState = snapshot;
  queuedExpectedRevision = expectedRevision;
  queuedRevisionCallback = onRevision;
  if (!draining) {
    draining = pendingSave.catch(() => undefined).then(async () => {
      let inFlight: TrainingState | null = null;
      let inFlightExpectedRev: number | null = null;
      let inFlightRevCb: ((nextRev: number) => void) | null = null;
      try {
        while (queuedState) {
          inFlight = queuedState;
          inFlightExpectedRev = queuedExpectedRevision;
          inFlightRevCb = queuedRevisionCallback;
          queuedState = null;
          queuedExpectedRevision = null;
          queuedRevisionCallback = null;
          const nextRev = await putStateWithQuotaRecovery(inFlight, inFlightExpectedRev);
          inFlightRevCb?.(nextRev);
          if (queuedState && queuedExpectedRevision !== null) {
            queuedExpectedRevision = nextRev;
          }
          inFlight = null;
          inFlightExpectedRev = null;
          inFlightRevCb = null;
        }
      } catch (error) {
        if (!queuedState && inFlight) {
          queuedState = inFlight;
          queuedExpectedRevision = inFlightExpectedRev;
          queuedRevisionCallback = inFlightRevCb;
        }
        if (error instanceof DOMException && error.name === "QuotaExceededError") {
          throw new Error("Device storage is full. Export a backup or free device storage, then retry saving.", { cause: error });
        }
        throw error;
      } finally {
        // Release ownership in the same continuation as the final queue check;
        // a later enqueue must obtain a new promise, not an already-done drain.
        draining = null;
      }
    });
    pendingSave = draining;
  }
  return draining;
};

/** Retry the newest immutable candidate retained after a failed IndexedDB write. */
export const retryQueuedState = (): Promise<void> =>
  queuedState ? enqueueState(queuedState, queuedExpectedRevision, queuedRevisionCallback) : Promise.resolve();

const writeSnapshotOnce = async (state: TrainingState, reason: string, expectedEpoch = storageEpoch) => {
  if (expectedEpoch !== storageEpoch) return;
  const database = await openDatabase();
  if (expectedEpoch !== storageEpoch) { database.close(); return; }
  await new Promise<void>((resolve, reject) => {
    let transaction: IDBTransaction | undefined;
    let settled = false;
    const failWith = (error: unknown) => {
      if (settled) return;
      settled = true;
      database.close();
      reject(error);
    };
    try {
      transaction = database.transaction([SNAPSHOT_STORE, SNAPSHOT_META_STORE], "readwrite");
      const store = transaction.objectStore(SNAPSHOT_STORE);
      const metadata = transaction.objectStore(SNAPSHOT_META_STORE);
      const info: SnapshotMetadata = { id: uid("snapshot"), createdAt: new Date().toISOString(), reason };
      let requestError: unknown = null;
      const rememberRequestError = (req: IDBRequest) => {
        if (!requestError && req.error) requestError = req.error;
      };
      const allRequest = metadata.getAll();
      allRequest.onerror = () => rememberRequestError(allRequest);
      allRequest.onsuccess = () => {
        try {
          if (expectedEpoch !== storageEpoch) {
            try { transaction?.abort(); } catch { /* Already inactive. */ }
            if (!settled) { settled = true; database.close(); resolve(); }
            return;
          }
          const existing = (allRequest.result as SnapshotMetadata[]).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
          const checkpoints = existing.filter((item) => item.reason === "before-restore" || item.reason === "before-evidence-migration");
          const resetCopies = existing.filter((item) => item.reason === "before-reset");
          const routine = existing.filter((item) => item.reason !== "before-restore" && item.reason !== "before-evidence-migration" && item.reason !== "before-reset");
          const dropCheckpoints = reason === "before-restore" || reason === "before-evidence-migration" ? checkpoints.slice(1) : checkpoints.slice(2);
          // Erasing chose which of these to keep (three at most); an ordinary copy must not undo that.
          const dropReset = reason === "before-reset" ? resetCopies : [];
          const dropRoutine = reason !== "before-restore" && reason !== "before-evidence-migration" && reason !== "before-reset" ? routine.slice(4) : routine.slice(5);
          for (const item of [...dropCheckpoints, ...dropReset, ...dropRoutine]) { store.delete(item.id); metadata.delete(item.id); }
          if (isRoutineSnapshot(info)) routineSnapshotsPresent = true;
          const addStateRequest = store.add({ ...info, state }); // IndexedDB clones once inside its transaction.
          const addMetaRequest = metadata.add(info);
          addStateRequest.onerror = () => rememberRequestError(addStateRequest);
          addMetaRequest.onerror = () => rememberRequestError(addMetaRequest);
        } catch (error) {
          try { transaction?.abort(); } catch { /* Already inactive. */ }
          failWith(error);
        }
      };
      transaction.oncomplete = () => {
        if (settled) return;
        settled = true;
        database.close();
        resolve();
      };
      const fail = () => failWith(transaction?.error ?? requestError ?? new Error("Snapshot write failed"));
      transaction.onerror = fail;
      transaction.onabort = fail;
    } catch (error) {
      try { transaction?.abort(); } catch { /* Already inactive. */ }
      failWith(error);
    }
  });
};

export const saveSnapshot = async (state: TrainingState, reason: string) => {
  const epoch = storageEpoch;
  try {
    await writeSnapshotOnce(state, reason, epoch);
  } catch (error) {
    if (epoch !== storageEpoch) return;
    const isCritical = reason === "before-restore" || reason === "before-evidence-migration";
    const isQuota = error instanceof DOMException && error.name === "QuotaExceededError";
    if (isCritical && isQuota && routineSnapshotsPresent !== false) {
      const database = await openDatabase();
      try {
        await pruneRoutineSnapshotsOnDatabase(database);
        routineSnapshotsPresent = false;
      } finally {
        database.close();
      }
      await writeSnapshotOnce(state, reason, epoch);
      return;
    }
    throw error;
  }
};

export interface SnapshotMetadata { id: string; createdAt: string; reason: string; }
export interface TrainingSnapshot extends SnapshotMetadata { state: TrainingState; }
export const listSnapshots = async (): Promise<SnapshotMetadata[]> =>
  (await transact<SnapshotMetadata[]>(SNAPSHOT_META_STORE, "readonly", (store) => store.getAll()))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
/** Diagnostic bundle export deliberately reads full payloads; ordinary listings do not. */
export const loadAllSnapshots = async (): Promise<TrainingSnapshot[]> =>
  (await transact<TrainingSnapshot[]>(SNAPSHOT_STORE, "readonly", store => store.getAll())).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
export const loadSnapshot = (id: string): Promise<TrainingSnapshot | undefined> =>
  transact<TrainingSnapshot | undefined>(SNAPSHOT_STORE, "readonly", (store) => store.get(id));

/** A new log already links a few common spellings; only links the person changed count as theirs. */
const hasOwnNameLinks = (aliases: Record<string, string>) => {
  const builtIn = defaultState().exerciseAliases;
  return [...new Set([...Object.keys(aliases), ...Object.keys(builtIn)])].some((key) => aliases[key] !== builtIn[key]);
};

/** What a log holds, counted. The untouched sample plan is not history. */
const logSize = (state: TrainingState) => {
  const workouts = state.workouts.filter((workout) => !(workout.starterSeed && workout.status === "planned")).length;
  const other = [state.bodyweightEntries, state.waistEntries, state.benchmarks, state.customExercises, state.trainingContext, state.streakBreaks, state.settings.gyms, state.scheduleContext.events, state.scheduleContext.phases]
    .reduce((sum, items) => sum + (items?.length ?? 0), 0)
    + state.goals.filter((goal) => goal.trim()).length + Number(Boolean(state.coachProfile.trim())) + Number(hasOwnNameLinks(state.exerciseAliases));
  return { workouts, total: workouts + other };
};
const hasLoggedData = (state: TrainingState) => logSize(state).total > 0;

/** Resolves true when the erased log was kept as a recovery copy, false when there was nothing in it to keep. */
export const resetTrainingData = (nextState: TrainingState, meta?: SyncMeta, checkpoint?: TrainingState): Promise<boolean> => {
  storageEpoch += 1;
  queuedState = null;
  const snapshot = structuredClone(nextState);
  // Erasing an already empty log must not replace the copy that holds the real history.
  const keepsEarlierCopy = checkpoint !== undefined && !hasLoggedData(checkpoint);
  const retained = checkpoint && !keepsEarlierCopy ? structuredClone(checkpoint) : undefined;
  const reset = pendingSave.catch(() => undefined).then(async () => {
    queuedState = null;
    const database = await openDatabase();
    await new Promise<void>((resolve, reject) => {
      let transaction: IDBTransaction | undefined;
      let settled = false;
      const failWith = (error: unknown) => {
        if (settled) return;
        settled = true;
        database.close();
        reject(error ?? new Error("Local reset failed"));
      };
      try {
        transaction = database.transaction([STATE_STORE, SNAPSHOT_STORE, SNAPSHOT_META_STORE, SYNC_STORE, DEVICE_STORE], "readwrite");
        const stateStore = transaction.objectStore(STATE_STORE);
        const revReq = stateStore.get(REVISION_KEY);
        revReq.onerror = () => failWith(revReq.error);
        revReq.onsuccess = () => {
          try {
            const nextRev = (typeof revReq.result === "number" ? revReq.result : 0) + 1;
            stateStore.clear();
            stateStore.put(snapshot, STATE_KEY);
            stateStore.put(nextRev, REVISION_KEY);
          } catch (error) {
            try { transaction?.abort(); } catch { /* Already inactive. */ }
            failWith(error);
          }
        };
        const info: SnapshotMetadata | null = retained ? { id: uid("snapshot"), createdAt: new Date().toISOString(), reason: "before-reset" } : null;
        const snapshotStore = transaction.objectStore(SNAPSHOT_STORE);
        const metaStore = transaction.objectStore(SNAPSHOT_META_STORE);
        if (keepsEarlierCopy) {
          const metaRequest = metaStore.getAll();
          metaRequest.onsuccess = () => {
            for (const item of metaRequest.result as SnapshotMetadata[]) {
              if (item.reason === "before-reset") continue;
              snapshotStore.delete(item.id);
              metaStore.delete(item.id);
            }
          };
        } else {
          // Erasing a nearly empty log must not cost the copy that holds the real history: keep the earlier one with the most workouts and the one with the most of everything, when they hold more than this one.
          const earlier = snapshotStore.getAll();
          earlier.onsuccess = () => {
            const now = retained ? logSize(retained) : { workouts: 0, total: 0 };
            const fuller = (earlier.result as TrainingSnapshot[])
              .filter((item) => item.reason === "before-reset" && item.id !== info?.id && item.state)
              .map((item) => ({ id: item.id, ...logSize(item.state) }))
              .filter((size) => size.workouts > now.workouts || size.total > now.total);
            const keep = new Set([info?.id, ...(["workouts", "total"] as const).map((by) => [...fuller].sort((a, b) => b[by] - a[by])[0]?.id)]);
            for (const item of earlier.result as TrainingSnapshot[]) if (!keep.has(item.id)) {
              snapshotStore.delete(item.id);
              metaStore.delete(item.id);
            }
          };
        }
        if (retained && info) {
          transaction.objectStore(SNAPSHOT_STORE).add({ ...info, state: retained });
          transaction.objectStore(SNAPSHOT_META_STORE).add(info);
        }
        transaction.objectStore(SYNC_STORE).clear();
        if (meta) transaction.objectStore(SYNC_STORE).put(structuredClone(meta), "cloud-sync");
        transaction.objectStore(DEVICE_STORE).delete("conflict-overrides");
        transaction.oncomplete = () => { if (!settled) { settled = true; routineSnapshotsPresent = false; database.close(); resolve(); } };
        const fail = () => failWith(transaction?.error ?? new Error("Local reset failed"));
        transaction.onerror = fail;
        transaction.onabort = fail;
      } catch (error) {
        try { transaction?.abort(); } catch { /* Already inactive. */ }
        failWith(error);
      }
    });
  });
  pendingSave = reset;
  return reset.then(() => Boolean(retained));
};
