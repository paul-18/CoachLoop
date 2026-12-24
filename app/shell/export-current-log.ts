import { toast } from "sonner";
import { localDate, type TrainingState } from "../domain/training-types";
import { serializeBackup } from "../persistence/backup-tools";
import { portableBackup } from "../persistence/portable-backup";
import { downloadText, savesWithShareSheet } from "../views/shared";

/** Saves what is on screen, including edits this device could not store. */
export async function exportCurrentLog(state: TrainingState) {
  try {
    const saved = await downloadText(serializeBackup(portableBackup(state, state)), `coach-loop-backup-${localDate()}.json`, "application/json");
    toast(saved ? savesWithShareSheet() ? "Backup saved or shared" : "Backup download requested" : "No backup saved");
  } catch (error) { toast.error(error instanceof Error ? error.message : "Backup could not be prepared; keep your log"); }
}
