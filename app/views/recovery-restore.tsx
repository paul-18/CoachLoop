import { useRef, useState } from "react";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import type { TrainingState } from "../domain/training-types";
import { parseBackupReviewLarge } from "../persistence/backup-tools";
import { loadTrainingState, saveSnapshot, saveValidatedState } from "../persistence/training-storage";
import { validatedState } from "../persistence/training-validation";
import { countLabel } from "./shared";

/** Settings cannot open when the saved log is unreadable, so the restore lives here too.
 * The unreadable log is kept as a recovery copy before anything replaces it. */
export function RecoveryRestore({ onRestored = () => window.location.reload() }: { onRestored?: () => void }) {
  const input = useRef<HTMLInputElement>(null);
  const [backup, setBackup] = useState<TrainingState | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const choose = async (file: File) => {
    setError(null); setBusy(true);
    try { setBackup((await parseBackupReviewLarge(file)).state); }
    catch (reason) { setError(reason instanceof Error ? reason.message : "That file could not be read."); }
    finally { setBusy(false); }
  };
  const restore = async () => {
    if (!backup) return;
    setBusy(true); setError(null);
    try {
      const unreadable = await loadTrainingState();
      if (unreadable) await saveSnapshot(unreadable, "before-restore");
      await saveValidatedState(validatedState(backup));
      onRestored();
    } catch (reason) {
      setError(`Nothing was replaced. ${reason instanceof Error ? reason.message : "The backup could not be saved."}`);
    } finally { setBusy(false); setBackup(null); }
  };
  return <section className="space-y-2" aria-label="Restore a backup">
    <input ref={input} type="file" accept="application/json,.json" className="hidden" aria-label="Backup file" onChange={(event) => { const file = event.target.files?.[0]; event.target.value = ""; if (file) void choose(file); }} />
    <Button className="min-h-11" variant="outline" disabled={busy} onClick={() => input.current?.click()}>{busy ? "Working…" : "Restore a backup file"}</Button>
    {error && <p role="alert" className="text-sm text-amber-200">{error}</p>}
    <AlertDialog open={backup !== null} onOpenChange={(open) => { if (!open && !busy) setBackup(null); }}>
      <AlertDialogContent className="border-white/10 bg-[#171916] text-white">
        <AlertDialogHeader>
          <AlertDialogTitle>Replace the log that cannot be opened?</AlertDialogTitle>
          <AlertDialogDescription className="text-white/65">This backup has {countLabel(backup?.workouts.length ?? 0, "workout")}. Anything logged after it was made will not be in the restored log. A copy of the unreadable log stays on this device.</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter><AlertDialogCancel disabled={busy}>Cancel</AlertDialogCancel><AlertDialogAction disabled={busy} onClick={(event) => { event.preventDefault(); void restore(); }}>Restore backup</AlertDialogAction></AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  </section>;
}
