import "fake-indexeddb/auto";
import assert from "node:assert/strict";
import test from "node:test";

import { defaultState } from "../app/domain/training-types";
import { listSnapshots, resetTrainingData, saveSnapshot } from "../app/persistence/training-storage";
import { validatedState } from "../app/persistence/training-validation";

test("FIX-04: async QuotaExceededError on snapshot add propagates DOMException and triggers routine prune + retry", async () => {
  const base = validatedState(defaultState());
  await resetTrainingData(base);
  await saveSnapshot(base, "workout-complete");

  const origAdd = IDBObjectStore.prototype.add;
  let failedOnce = false;
  IDBObjectStore.prototype.add = function (value, key) {
    if (!failedOnce && this.name === "snapshots") {
      failedOnce = true;
      const quotaErr = new DOMException("Simulated async quota", "QuotaExceededError");
      const req = {
        result: undefined,
        error: quotaErr,
        source: this,
        transaction: this.transaction,
        readyState: "pending",
        onsuccess: null as ((this: IDBRequest, ev: Event) => unknown) | null,
        onerror: null as ((this: IDBRequest, ev: Event) => unknown) | null,
        addEventListener() {},
        removeEventListener() {},
        dispatchEvent() { return true; },
      } as unknown as IDBRequest<IDBValidKey>;

      const tx = this.transaction;
      queueMicrotask(() => {
        (req as unknown as { readyState: string }).readyState = "done";
        req.onerror?.call(req, new Event("error"));
        // Simulate transaction failing with transaction.error === null (async request error before tx.error populates)
        tx.onerror?.call(tx, new Event("error"));
      });
      return req;
    }
    return origAdd.call(this, value, key);
  };

  try {
    await saveSnapshot(base, "before-restore");
  } finally {
    IDBObjectStore.prototype.add = origAdd;
  }

  const snaps = await listSnapshots();
  assert.equal(snaps.some((s) => s.reason === "workout-complete"), false, "routine snapshot pruned after async quota error");
  assert.equal(snaps.some((s) => s.reason === "before-restore"), true, "critical before-restore snapshot saved on retry");
});
