import { localScopeSuffix } from "../persistence/local-scope";

export function editorLeaseChannelName() {
  return `coach-loop-editor-lease${localScopeSuffix()}`;
}

function notifyLeaseReleased() {
  if (typeof BroadcastChannel === "undefined") return;
  try {
    const channel = new BroadcastChannel(editorLeaseChannelName());
    channel.postMessage("released");
    channel.close();
  } catch { /* Ignore BroadcastChannel restrictions. */ }
}

/** Acquire without joining an unbounded queue behind a suspended Safari tab. */
export function acquireEditorLease(locks: LockManager, onOwner: () => void) {
  let disposed = false;
  let pageHidden = false;
  let release: (() => void) | undefined;
  const name = `coach-loop-local-editor${localScopeSuffix()}`;
  const finishRelease = () => {
    release?.();
    release = undefined;
  };
  const finished = locks.request(name, {
    mode: "exclusive", ifAvailable: true,
  }, async lock => {
    if (disposed || pageHidden) return;
    if (!lock) throw new DOMException("Another Coach Loop window owns the editor lock", "NotAllowedError");
    const held = new Promise<void>(resolve => { release = resolve; });
    onOwner();
    try { await held; }
    finally {
      notifyLeaseReleased();
    }
  });
  const onPageHide = () => { pageHidden = true; queueMicrotask(finishRelease); };
  // Node test runs have no window; the browser path always does.
  if (typeof window !== "undefined") window.addEventListener("pagehide", onPageHide);
  return {
    finished,
    dispose: () => {
      disposed = true;
      if (typeof window !== "undefined") window.removeEventListener("pagehide", onPageHide);
      finishRelease();
    },
  };
}

/** Only our own disposed AbortError is ignored; browser aborts are interruptions. */
export function leaseAfterFinish(_settled: "fulfilled" | "rejected", _error: unknown, disposed: boolean): "ignore" | "interrupted" {
  return disposed ? "ignore" : "interrupted";
}
