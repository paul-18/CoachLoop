import { uid, type TrainingState } from "../domain/training-types";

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

export const loadTrainingState = async (): Promise<TrainingState | null> => {
  const database = await openDatabase();
  return new Promise((resolve, reject) => {
    let transaction: IDBTransaction | undefined;
    const fail = (error: unknown) => { database.close(); reject(error ?? new Error("Local transaction failed")); };
    try {
      transaction = database.transaction([STATE_STORE, SNAPSHOT_META_STORE], "readonly");
      const stateRequest = transaction.objectStore(STATE_STORE).get(STATE_KEY);
      const metaRequest = transaction.objectStore(SNAPSHOT_META_STORE).getAll();
      transaction.oncomplete = () => {
        database.close();
        const metas = Array.isArray(metaRequest.result) ? (metaRequest.result as SnapshotMetadata[]) : [];
        routineSnapshotsPresent = metas.some(isRoutineSnapshot);
        resolve((stateRequest.result as TrainingState | undefined) ?? null);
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

let pendingSave: Promise<unknown> = Promise.resolve();
let queuedState: TrainingState | null = null;
let draining: Promise<void> | null = null;
let storageEpoch = 0;
export const clearQueuedState = () => {
  queuedState = null;
};
export const saveTrainingState = (state: TrainingState): Promise<void> => {
  return enqueueState(structuredClone(validateSyncedState(state)));
};
/** Internal immutable candidates need neither a second parse nor a pre-queue
 * clone. IndexedDB still performs its own structured clone at store.put. */
export const saveValidatedState = (state: ValidatedState): Promise<void> => {
  assertValidatedState(state);
  return enqueueState(state);
};
const putStateOnDatabase = (database: IDBDatabase, snapshot: TrainingState): Promise<void> =>
  new Promise((resolve, reject) => {
    let transaction: IDBTransaction | undefined;
    const fail = (error: unknown) => reject(error ?? new Error("Local transaction failed"));
    try {
      transaction = database.transaction(STATE_STORE, "readwrite");
      const request = transaction.objectStore(STATE_STORE).put(snapshot, STATE_KEY);
      transaction.oncomplete = () => resolve();
      transaction.onerror = () => fail(transaction?.error ?? request.error);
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

const putStateWithQuotaRecovery = async (snapshot: TrainingState): Promise<void> => {
  const database = await openDatabase();
  try {
    try {
      await putStateOnDatabase(database, snapshot);
    } catch (error) {
      if (error instanceof DOMException && error.name === "QuotaExceededError" && routineSnapshotsPresent !== false) {
        const deleted = await pruneRoutineSnapshotsOnDatabase(database).catch(() => 0);
        if (deleted > 0) {
          await putStateOnDatabase(database, snapshot);
          return;
        }
      }
      throw error;
    }
  } finally {
    database.close();
  }
};

const enqueueState = (snapshot: TrainingState): Promise<void> => {
  queuedState = snapshot;
  if (!draining) {
    draining = pendingSave.catch(() => undefined).then(async () => {
      let inFlight: TrainingState | null = null;
      try {
        while (queuedState) {
          inFlight = queuedState;
          queuedState = null;
          await putStateWithQuotaRecovery(inFlight);
          inFlight = null;
        }
      } catch (error) {
        if (!queuedState && inFlight) queuedState = inFlight;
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
  queuedState ? enqueueState(queuedState) : Promise.resolve();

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
          const dropReset = reason === "before-reset" ? resetCopies : resetCopies.slice(1);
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

export const resetTrainingData = (nextState: TrainingState, meta?: SyncMeta, checkpoint?: TrainingState): Promise<void> => {
  storageEpoch += 1;
  queuedState = null;
  const snapshot = structuredClone(nextState);
  const retained = checkpoint ? structuredClone(checkpoint) : undefined;
  const reset = pendingSave.catch(() => undefined).then(async () => {
    queuedState = null;
    const database = await openDatabase();
    await new Promise<void>((resolve, reject) => {
      let transaction: IDBTransaction | undefined;
      try {
        transaction = database.transaction([STATE_STORE, SNAPSHOT_STORE, SNAPSHOT_META_STORE, SYNC_STORE, DEVICE_STORE], "readwrite");
        transaction.objectStore(STATE_STORE).clear();
        transaction.objectStore(STATE_STORE).put(snapshot, STATE_KEY);
        transaction.objectStore(SNAPSHOT_STORE).clear();
        transaction.objectStore(SNAPSHOT_META_STORE).clear();
        if (retained) {
          const info: SnapshotMetadata = { id: uid("snapshot"), createdAt: new Date().toISOString(), reason: "before-reset" };
          transaction.objectStore(SNAPSHOT_STORE).add({ ...info, state: retained });
          transaction.objectStore(SNAPSHOT_META_STORE).add(info);
        }
        transaction.objectStore(SYNC_STORE).clear();
        if (meta) transaction.objectStore(SYNC_STORE).put(structuredClone(meta), "cloud-sync");
        transaction.objectStore(DEVICE_STORE).delete("conflict-overrides");
        transaction.oncomplete = () => { routineSnapshotsPresent = false; database.close(); resolve(); };
        const fail = () => { database.close(); reject(transaction?.error ?? new Error("Local reset failed")); };
        transaction.onerror = fail;
        transaction.onabort = fail;
      } catch (error) {
        try { transaction?.abort(); } catch { /* Already inactive. */ }
        database.close(); reject(error);
      }
    });
  });
  pendingSave = reset;
  return reset;
};
