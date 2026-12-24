"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { ChevronDown, ChevronRight, Download, FileJson, FileSpreadsheet, Import, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { sessionsChangedSinceBackup } from "../domain/backup-reminder";
import { localDate, type TrainingState } from "../domain/training-types";
import { exportTrainingCsv } from "../interchange/training-csv";
import { backupChanges, LARGE_BACKUP_BYTES, MAX_BACKUP_BYTES, parseBackupReview, parseBackupReviewLarge, serializeBackup, type RestoreMode } from "../persistence/backup-tools";
import { reviewRestore, sharedProvenance, type ReviewedRestore } from "../persistence/backup-review";
import { portableBackup } from "../persistence/portable-backup";
import { listSnapshots, loadSnapshot, type SnapshotMetadata } from "../persistence/training-storage";
import { useStorageHealth } from "../pwa/use-storage-health";
import { BackupVerification } from "./backup-verification";
import { RestoreChanges } from "./restore-changes";
import { SettingsGroup, SettingsRow, settingsUpdater, type SetTrainingState } from "./settings-parts";
import { downloadText, savesWithShareSheet, shareTextFile } from "./shared";

type LogProps = { state: TrainingState; canonicalState: TrainingState; setState: SetTrainingState; demoActive: boolean };

/** Saving is offered on the Settings front page and on the backup page; both write the same file. */
export function useBackupExport({ state, canonicalState, setState, demoActive }: LogProps) {
  const { health, refresh: refreshStorageHealth } = useStorageHealth();
  const today = localDate();
  const updateSettings = settingsUpdater(setState);
  const exportBackup = async () => {
    void refreshStorageHealth(true);
    if (demoActive) { toast.error("Exit demo before backing up"); return; }
    try {
      const backedUpAt = new Date().toISOString();
      const canonicalStamped = { ...canonicalState, settings: { ...canonicalState.settings, lastBackupAt: backedUpAt }, settingsUpdatedAt: backedUpAt };
      const displayedStamped = { ...state, settings: { ...state.settings, lastBackupAt: backedUpAt }, settingsUpdatedAt: backedUpAt };
      const text = serializeBackup(portableBackup(canonicalStamped, displayedStamped));
      const sheet = savesWithShareSheet();
      if (!await downloadText(text, `coach-loop-backup-${today}.json`, "application/json")) { toast("No backup saved"); return; }
      updateSettings((settings) => ({ ...settings, lastBackupAt: backedUpAt }));
      toast(new Blob([text]).size > LARGE_BACKUP_BYTES ? "Large backup requested. Allow time to save it and confirm it is in Files." : sheet ? "Backup saved or shared" : "Backup download requested");
    } catch (error) { toast.error(error instanceof Error ? error.message : "Backup could not be prepared; keep your log"); }
  };
  const shareBackup = async () => {
    void refreshStorageHealth(true);
    if (demoActive) { toast.error("Exit demo before backing up"); return; }
    try {
      const backedUpAt = new Date().toISOString();
      const canonicalStamped = { ...canonicalState, settings: { ...canonicalState.settings, lastBackupAt: backedUpAt }, settingsUpdatedAt: backedUpAt };
      const displayedStamped = { ...state, settings: { ...state.settings, lastBackupAt: backedUpAt }, settingsUpdatedAt: backedUpAt };
      const text = serializeBackup(portableBackup(canonicalStamped, displayedStamped));
      await shareTextFile(text, `coach-loop-backup-${today}.json`, "application/json");
      updateSettings(settings => ({ ...settings, lastBackupAt: backedUpAt }));
      toast("Backup shared; confirm it is saved in Files");
    } catch (error) {
      if (error instanceof Error && error.name === "AbortError") return;
      toast.error(error instanceof Error ? error.message : "Use Download full backup");
    }
  };
  return { exportBackup, shareBackup, health };
}

/** When the last backup was made, in words, and what changed after it. */
export function backupAge(state: TrainingState, today = localDate()): { title: string; note: string } {
  const last = state.settings.lastBackupAt;
  const since = sessionsChangedSinceBackup(state);
  const workouts = `${since} ${since === 1 ? "workout" : "workouts"}`;
  if (!last || !Number.isFinite(Date.parse(last))) return { title: "No backup yet", note: since ? `${workouts} saved only on this device` : "Your log is saved only on this device" };
  const days = Math.max(0, Math.round((Date.parse(`${today}T12:00:00Z`) - Date.parse(`${localDate(new Date(last))}T12:00:00Z`)) / 86_400_000));
  return { title: days === 0 ? "Backed up today" : days === 1 ? "Last backup yesterday" : `Last backup ${days} days ago`, note: since ? `${workouts} since then` : "No new workouts since then" };
}

const SNAPSHOT_REASONS: Record<string, string> = { "workout-complete": "Workout saved", "before-start": "Before starting a workout", "before-skip": "Before skipping a planned workout", "before-evidence-migration": "Before data format upgrade", "before-restore": "Before restoring a backup", "before-reset": "Before resetting data" };

export function SettingsBackup({ state, canonicalState, setState, demoActive, localSaveStatus, onRestoreBackup, onReset }: LogProps & {
  localSaveStatus?: "saving" | "saved" | "error";
  onRestoreBackup: (backup: TrainingState, recover?: boolean, mode?: RestoreMode, reviewed?: ReviewedRestore) => Promise<void>;
  onReset: () => Promise<void>;
}) {
  const today = localDate();
  const { exportBackup, shareBackup, health } = useBackupExport({ state, canonicalState, setState, demoActive });
  const [recover, setRecover] = useState(false);
  const [restoring, setRestoring] = useState(false);
  const [readingBackup, setReadingBackup] = useState(false);
  const restoreReadRequest = useRef(0);
  const restoreAbortRef = useRef<AbortController | null>(null);
  useEffect(() => () => { restoreReadRequest.current++; restoreAbortRef.current?.abort(); }, []);
  const fileRef = useRef<HTMLInputElement>(null);
  const [snapshots, setSnapshots] = useState<SnapshotMetadata[]>([]);
  const [restoreMode, setRestoreMode] = useState<RestoreMode>("merge");
  const [restoreNotices, setRestoreNotices] = useState<string[]>([]);
  const [restoreCandidate, setRestoreCandidate] = useState<TrainingState | null>(null);
  const [restoreWarning, setRestoreWarning] = useState<string | null>(null);
  const [restoreWarningAcknowledged, setRestoreWarningAcknowledged] = useState(false);
  const readSnapshots = () => void listSnapshots().then(setSnapshots).catch(() => toast.error("Automatic copies could not be read"));
  const exportCsv = async () => {
    if (demoActive) { toast.error("Exit demo before exporting"); return; }
    const sheet = savesWithShareSheet();
    if (await downloadText(`\uFEFF${exportTrainingCsv(state)}`, `coach-loop-training-${today}.csv`, "text/csv;charset=utf-8")) toast(sheet ? "CSV saved or shared" : "CSV download requested");
  };
  const restore = async (file: File) => {
    if (demoActive) { toast.error("Exit demo before restoring a backup"); return; }
    const id = ++restoreReadRequest.current;
    restoreAbortRef.current?.abort();
    const controller = new AbortController();
    restoreAbortRef.current = controller;
    setReadingBackup(true);
    try {
      if (file.size > MAX_BACKUP_BYTES) throw new Error("Backup exceeds the 50 MB limit; keep the file and your existing log");
      if (file.size > LARGE_BACKUP_BYTES) toast("Reading large backup…");
      const review = file.size > LARGE_BACKUP_BYTES ? await parseBackupReviewLarge(file, { signal: controller.signal }) : parseBackupReview(await file.text());
      if (id !== restoreReadRequest.current) return;
      setRestoreMode("merge"); setRecover(false); setRestoreNotices(review.notices); setRestoreWarning(review.newerReleaseWarning); setRestoreWarningAcknowledged(!review.newerReleaseWarning); setRestoreCandidate(review.state);
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") return;
      if (id === restoreReadRequest.current) toast.error(error instanceof Error ? error.message : "That file is not a valid Coach Loop backup");
    } finally {
      if (id === restoreReadRequest.current) setReadingBackup(false);
    }
  };
  const restoreReview = useMemo(() => restoreCandidate ? reviewRestore(canonicalState, restoreCandidate, restoreMode, recover) : { review: null, error: "" }, [canonicalState, restoreCandidate, restoreMode, recover]);
  const restorePreview = restoreReview.review?.next ?? null;
  const provenance = useMemo(() => restorePreview ? sharedProvenance(restorePreview) : [], [restorePreview]);
  const { restoreAdditions, restoreRemovals, changes } = useMemo(() => {
    if (!restorePreview) return { restoreAdditions: 0, restoreRemovals: 0, changes: null };
    const currentIds = new Set(canonicalState.workouts.map((workout) => workout.id));
    const nextIds = new Set(restorePreview.workouts.map((workout) => workout.id));
    return {
      restoreAdditions: [...nextIds].filter((id) => !currentIds.has(id)).length,
      restoreRemovals: [...currentIds].filter((id) => !nextIds.has(id)).length,
      changes: backupChanges(canonicalState, restorePreview),
    };
  }, [canonicalState, restorePreview]);
  const sheet = savesWithShareSheet();
  return <>
      <Dialog open={Boolean(restoreCandidate)} onOpenChange={(open) => { if (!open && !restoring) setRestoreCandidate(null); }}><DialogContent className="max-h-[85dvh] overflow-y-auto border-white/10 bg-[#171916] text-white"><DialogHeader><DialogTitle>Review backup restore</DialogTitle><DialogDescription className="text-white/55">Choose how to restore. A recovery copy of the current log is saved before applying either option.</DialogDescription></DialogHeader>
        {restoreNotices.map(notice => <p key={notice} className="text-sm text-amber-100">{notice}</p>)}
        {restoreWarning && <div role="alert" className="rounded-xl border border-amber-300/40 bg-amber-300/10 p-3 text-sm text-amber-100"><p>{restoreWarning}</p><label className="mt-3 flex min-h-11 items-center gap-3"><Checkbox checked={restoreWarningAcknowledged} disabled={restoring} onCheckedChange={value => setRestoreWarningAcknowledged(value === true)} />I understand that some newer details may not appear here.</label></div>}
        <label className="field-label">Restore method<NativeSelect aria-label="Restore method" value={restoreMode} disabled={restoring} onChange={event => { setRestoreMode(event.target.value as RestoreMode); setRecover(false); }}><NativeSelectOption value="merge">Merge — keep newer changes</NativeSelectOption><NativeSelectOption value="replace">Complete restore — backup only</NativeSelectOption></NativeSelect></label>
        <p className="text-sm text-white/65">{restoreMode === "replace" ? "Replaces the current workouts, goals, coach profile, measurements and settings with exactly what is in the backup. Current records absent from the backup are removed." : "Combines both logs. Newer local goals, profile and measurements can win over older backup values."}</p>
        <p className="text-sm text-white/65">Adds {restoreAdditions} workouts; removes {restoreRemovals}; changes {changes?.changed ?? 0} existing workouts. Other changed sections: {changes?.sections.join(", ") || "none"}.</p>
        <p className="text-sm text-white/65">After restore: {restorePreview?.goals.length ?? 0} goals, {restorePreview?.bodyweightEntries.length ?? 0} bodyweight entries; coach profile {restorePreview?.coachProfile?.trim() ? "included" : "empty"}.</p>
        {restoreReview.error && <p role="alert" className="text-sm text-red-200">Could not preview this method: {restoreReview.error} Your log has not changed. You can cancel or choose Complete restore.</p>}
        {provenance.length > 0 && <p className="text-sm text-amber-100">Possible duplicates share an old import origin. All distinct workouts are kept: {provenance.map(group => group.map(w => `${w.name} (${w.date})`).join(", ")).join("; ")}. Review them after restore before deleting anything.</p>}
        {restorePreview && <RestoreChanges key={`${restoreMode}-${recover}`} base={canonicalState} next={restorePreview} sections={changes?.sections ?? []} />}
        {restoreMode === "merge" && <><label className="flex min-h-11 items-center gap-3"><Checkbox checked={recover} disabled={restoring} onCheckedChange={value => setRecover(value === true)} />Recover deleted records with new IDs</label><p className="text-sm text-white/60">Use recovery only for accidental deletions. Ordinary merge keeps deletion protection.</p></>}
        <DialogFooter><Button disabled={restoring} variant="outline" onClick={() => setRestoreCandidate(null)}>Cancel</Button><Button disabled={restoring || !restoreReview.review || (Boolean(restoreWarning) && !restoreWarningAcknowledged)} onClick={async () => { if (!restoreCandidate || !restoreReview.review || (restoreWarning && !restoreWarningAcknowledged)) return; setRestoring(true); try { await onRestoreBackup(restoreCandidate, recover, restoreMode, restoreReview.review); setRestoreCandidate(null); toast.success("Backup restored and saved"); } catch (error) { toast.error(error instanceof Error ? error.message : "Restore could not be saved; original log retained"); } finally { setRestoring(false); } }}>{restoring ? "Saving…" : restoreMode === "replace" ? "Complete restore" : "Merge backup"}</Button></DialogFooter></DialogContent></Dialog>
      <section id="backup" className="settings-panel">
        <h2 className="settings-page-title">{backupAge(state, today).title}</h2>
        <p className="text-sm leading-6 text-white/65">{demoActive ? "Backup and export are off in demo mode." : "Your log is saved only on this device. Keep a copy in Files or iCloud Drive."}{health.persisted === false ? " This device may clear storage, so back up often." : ""}</p>
        <Button disabled={demoActive || readingBackup} title={demoActive ? "Disabled in demo mode" : undefined} onClick={() => void exportBackup()} className="settings-main-button"><FileJson /> {sheet ? "Save full backup" : "Download full backup"}</Button>
        {!sheet && <Button variant="outline" className="mt-2 w-full" disabled={demoActive || readingBackup} title={demoActive ? "Disabled in demo mode" : undefined} onClick={() => void shareBackup()}>Share backup / Save to Files</Button>}
        <p className="mt-3 text-sm leading-5 text-white/60"><span role="status">{demoActive ? "Demo · not saved on this device" : localSaveStatus === "error" ? "Latest changes are not saved" : localSaveStatus === "saving" ? "Saving…" : "Saved on this device"}</span>. Last backup export requested: {state.settings.lastBackupAt ? new Date(state.settings.lastBackupAt).toLocaleString() : "Never"}.</p>
      </section>
      <SettingsGroup>
        <button type="button" className="settings-row" disabled={demoActive || readingBackup || restoring} title={demoActive ? "Disabled in demo mode" : undefined} onClick={() => { toast("Opening file chooser…"); fileRef.current?.click(); }}><span className="settings-row-icon"><Import aria-hidden="true" /></span><span className="settings-row-label">{readingBackup ? "Reading backup…" : "Restore a backup"}</span><ChevronRight aria-hidden="true" /></button>
        <input ref={fileRef} type="file" accept="application/json,.json" aria-label="Choose a backup to restore" className="hidden" onChange={(event) => { const file = event.target.files?.[0]; if (file) void restore(file); event.target.value = ""; }} />
        <BackupVerification disabled={demoActive} />
        <details className="settings-row-details" onToggle={event => { if (!demoActive && event.currentTarget.open) readSnapshots(); }}><summary className="settings-row"><span className="settings-row-icon"><Download aria-hidden="true" /></span><span className="settings-row-label">Automatic copies</span><ChevronDown aria-hidden="true" /></summary><div className="space-y-3"><p className="text-sm text-white/60">The app keeps a few copies on this device, for example before you restore or erase.</p>{snapshots.length ? snapshots.map((snapshot) => <div key={snapshot.id} className="flex items-center justify-between gap-3 rounded-xl border border-white/10 p-3"><p className="text-sm">{new Date(snapshot.createdAt).toLocaleString()} · {SNAPSHOT_REASONS[snapshot.reason] ?? "Saved checkpoint"}</p><Button size="sm" variant="outline" disabled={demoActive} onClick={() => void loadSnapshot(snapshot.id).then(async (copy) => { if (copy && !await downloadText(JSON.stringify(copy.state, null, 2), `coach-loop-recovery-${copy.id}.json`, "application/json")) toast("No file saved"); }).catch(() => toast.error("Copy could not be downloaded"))}>Download copy</Button></div>) : <p className="text-sm text-white/60">{demoActive ? "Exit demo to download a copy." : "No copies yet."}</p>}</div></details>
      </SettingsGroup>
      <SettingsGroup title="Other">
        <SettingsRow icon={FileSpreadsheet} label="Export for spreadsheets" value="CSV" onOpen={() => void exportCsv()} />
      </SettingsGroup>
      <SettingsGroup>
        <AlertDialog><AlertDialogTrigger asChild><button type="button" className="settings-row is-danger" disabled={demoActive}><span className="settings-row-icon"><Trash2 aria-hidden="true" /></span><span className="settings-row-label">Erase this device’s data</span><ChevronRight aria-hidden="true" /></button></AlertDialogTrigger><AlertDialogContent className="border-white/10 bg-[#171916] text-white"><AlertDialogHeader><AlertDialogTitle>Erase every workout on this device?</AlertDialogTitle><AlertDialogDescription className="text-white/60">Goals, aliases, history, and the active workout will be removed from this browser. Download a backup first if you want a file. Older automatic recovery copies are erased. One copy of the current log is kept on this device as Before resetting data.</AlertDialogDescription></AlertDialogHeader><AlertDialogFooter><AlertDialogCancel className="border-white/10 bg-transparent text-white">Cancel</AlertDialogCancel><AlertDialogAction variant="destructive" onClick={async () => { await onReset(); listSnapshots().then(setSnapshots).catch(() => {}); }}>Erase everything</AlertDialogAction></AlertDialogFooter></AlertDialogContent></AlertDialog>
      </SettingsGroup>
  </>;
}
