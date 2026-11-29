import { MAX_BACKUP_BYTES, parseBackupReview } from "./backup-tools";

/** Runs the backup parse off the main thread so a large file cannot freeze the page. */
type WorkerScope = {
  onmessage: ((event: MessageEvent<{ buffer: ArrayBuffer }>) => void) | null;
  postMessage: (message: unknown) => void;
};

const scope = self as unknown as WorkerScope;
scope.onmessage = (event) => {
  try {
    if (event.data.buffer.byteLength > MAX_BACKUP_BYTES) {
      throw new Error("Backup is too large (maximum 50 MB). Keep your log; do not reset or clear storage. A split-backup export is needed for logs this large.");
    }
    const text = new TextDecoder().decode(event.data.buffer);
    const review = parseBackupReview(text, { skipSizeCheck: true });
    scope.postMessage({ ok: true, review });
  } catch (error) {
    scope.postMessage({ ok: false, message: error instanceof Error ? error.message : "That file is not a valid Coach Loop backup" });
  }
};
