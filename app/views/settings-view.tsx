import { orderedQuickLogOptions } from "../domain/quick-log-order";
import { sessionsChangedSinceBackup } from "../domain/backup-reminder";
import { GoalExamples, goalListKey, goalsAreStarter } from "./goal-examples";
import { BackupVerification } from "./backup-verification";
import { useStorageHealth } from "../pwa/use-storage-health";
import { clearRedownloadableFiles } from "../pwa/free-space";
import { AliasManager } from "./alias-manager";
import { parseBackupReview, parseBackupReviewLarge, serializeBackup, backupChanges, MAX_BACKUP_BYTES, LARGE_BACKUP_BYTES, type RestoreMode } from "../persistence/backup-tools";
import { reviewRestore, restoreDetails, sharedProvenance, type ReviewedRestore } from "../persistence/backup-review";
import { exportTrainingCsv } from "../interchange/training-csv";
/* External persistence, timers, and controlled-dialog hydration intentionally update state in effects. */
/* eslint-disable react-hooks/set-state-in-effect */
"use client";

import { ChevronDown, ChevronUp, DatabaseBackup, Download, FileJson, Import, Plus, RotateCcw, Save, Trash2, X } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";

import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from "@/components/ui/alert-dialog";

import { Checkbox } from "@/components/ui/checkbox";
import { Button } from "@/components/ui/button";

import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";

import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";



import { MuscleMappingSettings } from "./muscle-mapping-settings";
import { BenchmarkSettings } from "./benchmark-settings";
import { DisplayPreferences } from "./display-preferences";
import { APP_RELEASE } from "../app-release";
import { DEFAULT_COACH_PROFILE } from "../interchange/coach-export";

import { type SyncStatus } from "../persistence/cloud-sync";


import { listSnapshots, loadSnapshot, type SnapshotMetadata } from "../persistence/training-storage";
import { useLocalDay } from "../pwa/use-local-day";
import { currentCoachCheckIn, DEFAULT_QUICK_LOG_ACTIVITIES, uid, type FieldConflict, type TrainingState } from "../domain/training-types";

const previewJson = (value: unknown) => {
  const json = JSON.stringify(value) ?? "";
  return json.length > 800 ? `${json.slice(0, 800)}… (${json.length.toLocaleString()} chars)` : json;
};

import { DecimalInput, savesWithShareSheet, shareTextFile, downloadText, formatDate } from "./shared";
import { cn } from "@/lib/utils";
import { validMeasurementDate } from "../domain/training-workflow";
import { portableBackup } from "../persistence/portable-backup";
import { TextEditorDialog } from "./text-editor-dialog";

function ConflictReviewItem({ conflict, onResolve }: { conflict: FieldConflict; onResolve: (id: string, value: unknown) => Promise<void> }) {
  const [fresh, setFresh] = useState("");
  const field = decodeURIComponent(conflict.fieldPath.split("/").at(-1) ?? "");
  const format = (value: unknown) => typeof value === "string" ? value : JSON.stringify(value);
  const freeText = /^(notes|coachNotes|coachProfile|skipReason)$/.test(field);
  const numeric = typeof conflict.remoteValue === "number" || /^(actualWeight|plannedWeight|ruckLoad|averageHr|elevationM|weight|cm|retestDays|actualDurationMin|plannedDurationMin|actualDistanceKm|plannedDistanceKm)$/.test(field);
  const options: Record<string, string[]> = { unit: ["lb", "kg"], defaultUnit: ["lb", "kg"], ruckLoadUnit: ["lb", "kg"], effortLoadUnit: ["lb", "kg"], loadType: ["weighted", "bodyweight", "unrecorded"], weightMode: ["total", "per_hand", "added"], status: ["planned", "active", "completed", "skipped"], loggingStyle: ["single", "routine", "efforts"], activityType: ["run", "swim", "water_polo", "bike", "row", "walk", "hike", "ruck", "mobility", "circuit", "force", "soccer", "grappling", "yoga", "other"] };
  const choices = typeof conflict.remoteValue === "boolean" ? ["true", "false"] : options[field];
  const resolveFresh = () => {
    let value: unknown = fresh;
    if (numeric) {
      value = fresh.trim() ? Number(fresh) : null;
      if (value !== null && !Number.isFinite(value)) return toast.error("Enter a finite number");
    } else if (!freeText && typeof conflict.remoteValue !== "string" && typeof conflict.raisingDeviceValue !== "string") {
      try { value = JSON.parse(fresh); } catch { return toast.error("Enter a valid value for this field"); }
    }
    void onResolve(conflict.id, value);
  };
  return <div className="rounded-xl border border-amber-300/20 bg-amber-300/[0.035] p-3">
    <p className="break-words font-semibold">{conflict.fieldPath}</p>
    <div className="mt-2 grid gap-2 text-sm sm:grid-cols-2"><div className="break-words"><span className="text-white/65">Saved value</span><p>{format(conflict.remoteValue)}</p></div><div className="break-words"><span className="text-white/65">Other edit</span><p>{format(conflict.raisingDeviceValue)}</p></div></div>
    <div className="mt-3 flex flex-wrap gap-2"><Button type="button" size="sm" variant="outline" onClick={() => void onResolve(conflict.id, conflict.remoteValue)}>Keep saved</Button><Button type="button" size="sm" variant="outline" onClick={() => void onResolve(conflict.id, conflict.raisingDeviceValue)}>Use other edit</Button>{freeText && typeof conflict.remoteValue === "string" && typeof conflict.raisingDeviceValue === "string" && <Button type="button" size="sm" variant="outline" onClick={() => void onResolve(conflict.id, `${conflict.remoteValue}\n${conflict.raisingDeviceValue}`)}>Keep both</Button>}</div>
    <div className="mt-2 flex gap-2">{choices ? <NativeSelect aria-label={`New value for ${field}`} value={fresh} onChange={(e) => setFresh(e.target.value)}><NativeSelectOption value="">Choose a value</NativeSelectOption>{choices.map((v) => <NativeSelectOption key={v} value={v}>{v}</NativeSelectOption>)}</NativeSelect> : <Input aria-label={`New value for ${field}`} type={/^(date|start|end|testedOn)$/.test(field) ? "date" : "text"} inputMode={numeric ? "decimal" : "text"} value={fresh} onChange={(e) => setFresh(e.target.value)} placeholder={numeric ? "Number, or blank to clear" : "Or enter a new value"} className="min-w-0 border-white/10 bg-black/20" />}<Button type="button" size="sm" disabled={!numeric && !fresh.trim()} onClick={resolveFresh}>Use new</Button></div>
  </div>;
}

export function SettingsView({ openSection, onSectionOpened, state, canonicalState, setState, onResolveConflict, onRestoreBackup, onReset, offlineReady, updateReady, release, localSaveStatus, updateStatus, updateBlocked, onCheckUpdates, onApplyUpdate, demoActive = false, onEnterDemo }: { openSection?: "coach-profile" | "training-goals" | "backup" | null; onSectionOpened?: () => void; state: TrainingState; canonicalState: TrainingState; setState: React.Dispatch<React.SetStateAction<TrainingState>>; onResolveConflict: (id: string, value: unknown) => Promise<void>; onRestoreBackup: (backup: TrainingState, recover?: boolean, mode?: RestoreMode, reviewed?: ReviewedRestore) => Promise<void>; onReset: () => Promise<void>; syncStatus: SyncStatus; syncFailure: string | null; onRetrySync: () => void; lastSyncedAt: string | null; offlineReady: "checking" | "ready" | "failed"; updateReady: boolean; release?: string | null; localSaveStatus?: "saving" | "saved" | "error"; updateStatus?: string; updateBlocked?: boolean; onCheckUpdates?: () => Promise<"up-to-date" | "update-ready" | void>; onApplyUpdate?: () => Promise<void>; demoActive?: boolean; onEnterDemo?: () => void }) {
  const [textEdit, setTextEdit] = useState<{ kind: "goal" | "new-goal" | "profile"; index?: number; value: string; starter?: boolean } | null>(null);
  const [goalsManagerOpen, setGoalsManagerOpen] = useState(false);
  useEffect(() => {
    if (!openSection) return;
    let raf = 0;
    const target = document.getElementById(openSection);
    if (target instanceof HTMLDetailsElement) target.open = true;
    raf = window.requestAnimationFrame(() => {
      target?.scrollIntoView({ behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth", block: "start" });
    });
    if (openSection === "coach-profile" && !state.coachProfile.trim()) setTextEdit({ kind: "profile", value: DEFAULT_COACH_PROFILE, starter: true });
    if (openSection === "training-goals") {
      if (state.goals.length === 0) setTextEdit({ kind: "new-goal", value: "" });
      else setGoalsManagerOpen(true);
    }
    onSectionOpened?.();
    return () => { if (raf) window.cancelAnimationFrame(raf); };
  }, [openSection, onSectionOpened, state.coachProfile, state.goals.length]);
  const { health, refresh: refreshStorageHealth } = useStorageHealth();
  const [recover, setRecover] = useState(false);
  const [restoring, setRestoring] = useState(false);
  const [readingBackup, setReadingBackup] = useState(false);
  const restoreReadRequest = useRef(0);
  const restoreAbortRef = useRef<AbortController | null>(null);
  const demoActiveRef = useRef(demoActive);
  useEffect(() => { demoActiveRef.current = demoActive; }, [demoActive]);
  useEffect(() => () => { restoreReadRequest.current++; restoreAbortRef.current?.abort(); }, []);
  const fileRef = useRef<HTMLInputElement>(null);
  const [snapshots, setSnapshots] = useState<SnapshotMetadata[]>([]);
  const [installed, setInstalled] = useState(false);
  const [updateNotice, setUpdateNotice] = useState("");
  const [restoreMode, setRestoreMode] = useState<RestoreMode>("merge");
  const [restoreNotices, setRestoreNotices] = useState<string[]>([]);
  const [restoreCandidate, setRestoreCandidate] = useState<TrainingState | null>(null);
  const [restoreWarning, setRestoreWarning] = useState<string | null>(null);
  const [restoreWarningAcknowledged, setRestoreWarningAcknowledged] = useState(false);
  const lastBackupAt = state.settings.lastBackupAt;
  const sessionsSinceBackup = sessionsChangedSinceBackup(state);

  const today = useLocalDay();
  useEffect(() => { setInstalled(window.matchMedia("(display-mode: standalone)").matches || (navigator as Navigator & { standalone?: boolean }).standalone === true); }, []);
  const [scheduleDate, setScheduleDate] = useState(today);
  const [scheduleLabel, setScheduleLabel] = useState("");
  const [phaseStart, setPhaseStart] = useState(today);
  const [phaseEnd, setPhaseEnd] = useState(today);
  const [phaseLabel, setPhaseLabel] = useState("");
  const scheduleToday = today;
  const upcomingEvents = state.scheduleContext.events.filter((entry) => !entry.deletedAt && entry.date >= scheduleToday);
  const archivedEvents = state.scheduleContext.events.filter((entry) => !entry.deletedAt && entry.date < scheduleToday);
  const currentAndUpcomingPhases = state.scheduleContext.phases.filter((phase) => !phase.deletedAt && phase.end >= scheduleToday);
  const archivedPhases = state.scheduleContext.phases.filter((phase) => !phase.deletedAt && phase.end < scheduleToday);
  const updateSettings = (update: (settings: TrainingState["settings"]) => TrainingState["settings"]) =>
    setState((current) => ({ ...current, settings: update(current.settings), settingsUpdatedAt: new Date().toISOString() }));
  const updateGoals = (update: (goals: string[]) => string[]) =>
    setState((current) => ({ ...current, goals: update(current.goals), goalsUpdatedAt: new Date().toISOString() }));
  const removeGoal = (goal: string, index: number) => {
    updateGoals((goals) => goals.filter((item, position) => position !== index || item !== goal));
    const toastId = toast("Goal removed", { action: { label: "Undo", onClick: () => {
      toast.dismiss(toastId);
      updateGoals((goals) => goals.includes(goal) || goals.length >= 200 ? goals : [...goals.slice(0, index), goal, ...goals.slice(index)]);
    } } });
  };
  const freeSpace = async () => {
    try {
      const removed = await clearRedownloadableFiles(release);
      await refreshStorageHealth(false);
      toast.success(removed ? "Downloaded drawings and old app files removed" : "Nothing to remove", { description: "Your workouts and recovery copies are untouched. Drawings download again when you see them online." });
    } catch { toast.error("Files could not be removed. Your log is unchanged."); }
  };
  const updateCoachProfile = (coachProfile: string) =>
    setState((current) => ({ ...current, coachProfile, coachProfileUpdatedAt: new Date().toISOString() }));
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
  const details = useMemo(() => restorePreview ? restoreDetails(canonicalState, restorePreview) : [], [canonicalState, restorePreview]);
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
  return (
    <div className="page-stack">
      <section className="topline"><div><h1>Settings</h1></div></section>
      <Dialog open={Boolean(restoreCandidate)} onOpenChange={(open) => { if (!open && !restoring) setRestoreCandidate(null); }}><DialogContent className="max-h-[85dvh] overflow-y-auto border-white/10 bg-[#171916] text-white"><DialogHeader><DialogTitle>Review backup restore</DialogTitle><DialogDescription className="text-white/55">Choose how to restore. A recovery copy of the current log is saved before applying either option.</DialogDescription></DialogHeader>
        {restoreNotices.map(notice => <p key={notice} className="text-sm text-amber-100">{notice}</p>)}
        {restoreWarning && <div role="alert" className="rounded-xl border border-amber-300/40 bg-amber-300/10 p-3 text-sm text-amber-100"><p>{restoreWarning}</p><label className="mt-3 flex min-h-11 items-center gap-3"><Checkbox checked={restoreWarningAcknowledged} disabled={restoring} onCheckedChange={value => setRestoreWarningAcknowledged(value === true)} />I understand that some newer details may not appear here.</label></div>}
        <label className="field-label">Restore method<NativeSelect aria-label="Restore method" value={restoreMode} disabled={restoring} onChange={event => { setRestoreMode(event.target.value as RestoreMode); setRecover(false); }}><NativeSelectOption value="merge">Merge — keep newer changes</NativeSelectOption><NativeSelectOption value="replace">Complete restore — backup only</NativeSelectOption></NativeSelect></label>
        <p className="text-sm text-white/65">{restoreMode === "replace" ? "Replaces the current workouts, goals, coach profile, measurements and settings with exactly what is in the backup. Current records absent from the backup are removed." : "Combines both logs. Newer local goals, profile and measurements can win over older backup values."}</p>
        <p className="text-sm text-white/65">Adds {restoreAdditions} workouts; removes {restoreRemovals}; changes {changes?.changed ?? 0} existing workouts. Other changed sections: {changes?.sections.join(", ") || "none"}.</p>
        <p className="text-sm text-white/65">After restore: {restorePreview?.goals.length ?? 0} goals, {restorePreview?.bodyweightEntries.length ?? 0} bodyweight entries; coach profile {restorePreview?.coachProfile?.trim() ? "included" : "empty"}.</p>
        {restoreReview.error && <p role="alert" className="text-sm text-red-200">Could not preview this method: {restoreReview.error} Your log has not changed. You can cancel or choose Complete restore.</p>}
        {provenance.length > 0 && <p className="text-sm text-amber-100">Possible duplicates share an old import origin. All distinct workouts are kept: {provenance.map(group => group.map(w => `${w.name} (${w.date})`).join(", ")).join("; ")}. Review them after restore before deleting anything.</p>}
        {restorePreview && <details><summary className="min-h-11 cursor-pointer">Review exact changes</summary><div className="space-y-3 break-words text-sm text-white/70">{details.map(item => <details key={item.id}><summary className="min-h-11 cursor-pointer">{item.date} · {item.name}</summary><ul className="list-disc space-y-2 pl-5">{item.lines.map((line, i) => <li key={i}>{line}</li>)}</ul></details>)}{changes?.sections.map(key => <details key={key}><summary className="min-h-11 cursor-pointer">{key}</summary><p>Current: {previewJson(canonicalState[key])}</p><p>After restore: {previewJson(restorePreview[key])}</p></details>)}</div></details>}
        {restoreMode === "merge" && <><label className="flex min-h-11 items-center gap-3"><Checkbox checked={recover} disabled={restoring} onCheckedChange={value => setRecover(value === true)} />Recover deleted records with new IDs</label><p className="text-sm text-white/60">Use recovery only for accidental deletions. Ordinary merge keeps deletion protection.</p></>}
        <DialogFooter><Button disabled={restoring} variant="outline" onClick={() => setRestoreCandidate(null)}>Cancel</Button><Button disabled={restoring || !restoreReview.review || (Boolean(restoreWarning) && !restoreWarningAcknowledged)} onClick={async () => { if (!restoreCandidate || !restoreReview.review || (restoreWarning && !restoreWarningAcknowledged)) return; setRestoring(true); try { await onRestoreBackup(restoreCandidate, recover, restoreMode, restoreReview.review); setRestoreCandidate(null); toast.success("Backup restored and saved"); } catch (error) { toast.error(error instanceof Error ? error.message : "Restore could not be saved; original log retained"); } finally { setRestoring(false); } }}>{restoring ? "Saving…" : restoreMode === "replace" ? "Complete restore" : "Merge backup"}</Button></DialogFooter></DialogContent></Dialog>
      {Boolean(state.pendingConflicts?.length) && <section className="settings-panel"><h2 className="text-lg font-bold">Needs review · {state.pendingConflicts?.length}</h2><p className="mt-1 text-sm text-white/55">This backup contains unresolved edits. Choose one value for each field.</p><div className="mt-4 space-y-3">{state.pendingConflicts?.map((conflict) => <ConflictReviewItem key={conflict.id} conflict={conflict} onResolve={onResolveConflict} />)}</div></section>}
      <section className="settings-panel">
        <div className="settings-title"><div><h2>On this device</h2></div><DatabaseBackup className="shrink-0 text-[var(--lime)]" /></div>
        <p className="text-sm text-white/65">Workouts save in this browser. Download a backup file regularly from below; this edition does not sync between devices.</p>
        <p className="mt-2 text-sm text-white/60">Storage: {health.persisted === true ? "This device is set to keep your log" : health.persisted === false ? "This device may clear storage — keep a backup" : "Storage status unavailable — keep a backup"}{health.usage !== undefined && health.quota ? ` · ${(health.usage / 1048576).toFixed(1)} MB used of ${health.quota >= 1073741824 ? `${Math.round(health.quota / 1073741824)} GB` : `${Math.round(health.quota / 1048576)} MB`} estimated quota` : ""}</p><details className="settings-sync-details"><summary className="justify-between gap-2 rounded-xl border border-white/10 bg-black/15 px-3 text-white/80"><span>Offline files</span><ChevronDown className="size-4 text-white/55" /></summary><p className="px-1">{offlineReady === "ready" ? "Ready for offline use" : offlineReady === "failed" ? "Could not be prepared yet; open while online and try again" : "Preparing…"}</p><p className="px-1 pt-2">Low on space? Remove drawings and files from old versions. Your log is not affected.</p><Button type="button" variant="outline" className="mt-2 min-h-11" onClick={() => void freeSpace()}>Free up space</Button></details>
        <p className="mt-3 text-sm" role="status">{demoActive ? "Demo · not saved on this device" : localSaveStatus === "error" ? "Latest changes are not saved" : localSaveStatus === "saving" ? "Saving…" : "Saved on this device"} · {APP_RELEASE}{release ? ` · ${release.split(":").at(-1)?.slice(0, 8)}` : ""}</p>
        <div className="mt-3 flex flex-wrap gap-2"><Button variant="outline" disabled={!onCheckUpdates} title={!onCheckUpdates ? (demoActive ? "Updates are managed from your real log" : "Update checking unavailable") : undefined} onClick={() => void onCheckUpdates?.().then(result => setUpdateNotice(result === "update-ready" || (result === undefined && updateReady) ? "Update downloaded — use Restart to update" : "You're up to date")).catch(() => setUpdateNotice("Update check failed; try again while online."))}>Check updates</Button>{updateReady && <Button disabled={updateBlocked || !onApplyUpdate} onClick={() => void onApplyUpdate?.().catch(error => toast.error(error instanceof Error ? error.message : "Update failed; try again"))}>Restart to update</Button>}</div>
        {updateNotice && <p role="status" aria-live="polite" className="mt-2 text-sm text-white/65">{updateNotice}</p>}
        {updateReady && <p className="mt-2 text-sm text-white/65">Update downloaded. Finish your workout, save and close any editor, then restart here. Close any other Coach Loop copy in Safari or the Home Screen app first.</p>}
        {updateStatus && <p role="status" className="mt-2 text-sm text-white/75">{updateStatus}</p>}
      </section>
      <details className="settings-panel profile-editor"><summary><span><strong>Appearance & quick log</strong><small>Colors, shortcuts, and Progress layout</small></span><ChevronDown /></summary><div className="space-y-5 pt-4">
        <DisplayPreferences settings={state.settings} onUpdate={updateSettings} />
        <label className="flex min-h-11 cursor-pointer items-center gap-3 rounded-xl border border-white/10 px-3">
          <Checkbox
            checked={state.settings.showHyroxOnToday !== false}
            onCheckedChange={(checked) => updateSettings((settings) => ({ ...settings, showHyroxOnToday: checked === true }))}
          />
          <span>Show HYROX simulation on Today</span>
        </label>
        <div className="field-label block"><span>Strength coverage visual</span><div className="import-mode-tabs mt-2" role="group" aria-label="Strength coverage visual">{(["male", "female"] as const).map((sex) => <button key={sex} type="button" aria-pressed={(state.settings.bodyDiagram ?? "male") === sex} className={(state.settings.bodyDiagram ?? "male") === sex ? "active" : ""} onClick={() => updateSettings(settings => ({ ...settings, bodyDiagram: sex }))}>{sex === "male" ? "Male" : "Female"}</button>)}</div><small className="mt-2 block text-white/55">Changes the diagram only. Your logged sets, coverage calculations, profile, and goals stay the same.</small></div>
        <div className="field-label block"><span>Exercise icons</span><div className="import-mode-tabs mt-2" role="group" aria-label="Exercise icons">{(["light", "dark"] as const).map((style) => <button key={style} type="button" aria-pressed={(state.settings.exerciseIconStyle ?? "light") === style} className={(state.settings.exerciseIconStyle ?? "light") === style ? "active" : ""} onClick={() => updateSettings(settings => ({ ...settings, exerciseIconStyle: style }))}>{style === "light" ? "Light" : "Dark"}</button>)}</div><small className="mt-2 block text-white/55">Light shows crisp black lines on a soft light tile. Dark shows white lines on a dark tile.</small></div>
        <div><h3 className="font-bold">Quick-log activities</h3><p className="mt-1 text-sm text-white/60">Select the buttons you want on Today. Hiding a button keeps its history and import support.</p><div className="mt-3 grid gap-2 sm:grid-cols-2">{orderedQuickLogOptions(state.settings.quickLogActivities ?? DEFAULT_QUICK_LOG_ACTIVITIES).map(option => {
          const selected = state.settings.quickLogActivities ?? DEFAULT_QUICK_LOG_ACTIVITIES;
          const index = selected.indexOf(option.type);
          return <div key={option.type} data-quick-log={option.type} className="flex min-h-11 items-center gap-2 rounded-xl border border-white/10 px-3"><label className="flex min-h-11 flex-1 cursor-pointer items-center gap-3"><Checkbox checked={index >= 0} onCheckedChange={checked => updateSettings(settings => { const current = settings.quickLogActivities ?? DEFAULT_QUICK_LOG_ACTIVITIES; return { ...settings, quickLogActivities: checked === true ? [...current.filter(type => type !== option.type), option.type] : current.filter(type => type !== option.type) }; })} />{option.label}</label>{index >= 0 && <><Button variant="ghost" size="icon" disabled={index === 0} aria-label={`Move ${option.label} earlier`} onClick={() => updateSettings(settings => { const next = [...(settings.quickLogActivities ?? DEFAULT_QUICK_LOG_ACTIVITIES)]; [next[index - 1], next[index]] = [next[index], next[index - 1]]; return { ...settings, quickLogActivities: next }; })}><ChevronUp /></Button><Button variant="ghost" size="icon" disabled={index === selected.length - 1} aria-label={`Move ${option.label} later`} onClick={() => updateSettings(settings => { const next = [...(settings.quickLogActivities ?? DEFAULT_QUICK_LOG_ACTIVITIES)]; [next[index], next[index + 1]] = [next[index + 1], next[index]]; return { ...settings, quickLogActivities: next }; })}><ChevronDown /></Button></>}</div>;
        })}</div><Button variant="outline" className="mt-3" onClick={() => updateSettings(settings => { const next = { ...settings }; delete next.quickLogActivities; return next; })}>Restore default shortcuts</Button></div>
      </div></details>
      <section id="backup" className="settings-panel">
        <div className="settings-title"><div><h2>Backup & export</h2><p>{demoActive ? "Backup and export are off in demo mode." : "Save a backup file to Files or iCloud Drive. Restoring can merge it into your log or replace your log. CSV is for spreadsheets and is not a backup."}</p></div><DatabaseBackup className="shrink-0 text-[var(--lime)]" /></div>
        <div className="grid gap-3 sm:grid-cols-2"><Button disabled={demoActive || readingBackup} title={demoActive ? "Disabled in demo mode" : undefined} onClick={() => void exportBackup()} className={cn("h-12 font-black", demoActive ? "border border-white/10 bg-white/5 text-white/40" : "bg-[var(--lime)] text-[#11140d] hover:bg-[var(--lime)]/90")}><FileJson /> {savesWithShareSheet() ? "Save full backup" : "Download full backup"}</Button><Button variant="outline" disabled={demoActive || readingBackup} title={demoActive ? "Disabled in demo mode" : undefined} onClick={() => void exportCsv()} className="h-12 border-white/10 bg-white/[0.025] text-white"><Download /> Export CSV</Button><Button variant="outline" disabled={demoActive || readingBackup || restoring} title={demoActive ? "Disabled in demo mode" : undefined} onClick={() => { toast("Opening file chooser…"); fileRef.current?.click(); }} className="h-12 border-white/10 bg-white/[0.025] text-white sm:col-span-2"><Import /> {readingBackup ? "Reading backup…" : "Restore backup"}</Button><input ref={fileRef} type="file" accept="application/json,.json" className="hidden" onChange={(event) => { const file = event.target.files?.[0]; if (file) void restore(file); event.target.value = ""; }} /></div>
        <div className="flex flex-wrap gap-3">{!savesWithShareSheet() && <Button variant="outline" className="mt-3 min-h-11" disabled={demoActive || readingBackup} title={demoActive ? "Disabled in demo mode" : undefined} onClick={() => void shareBackup()}>Share backup / Save to Files</Button>}<BackupVerification disabled={demoActive} /></div><p className="mt-4 text-xs leading-5 text-white/60">Saved on device. Last backup export requested: {state.settings.lastBackupAt ? new Date(state.settings.lastBackupAt).toLocaleString() : "Never"}.{sessionsSinceBackup > 0 ? ` ${sessionsSinceBackup} session${sessionsSinceBackup === 1 ? "" : "s"} ${lastBackupAt ? "changed since export" : "not yet backed up"}.` : ""} Use Verify saved backup above to confirm a saved file.</p>
      </section>
      <details className="settings-panel profile-editor" onToggle={event => { if (!demoActive && event.currentTarget.open) void listSnapshots().then(setSnapshots).catch(() => toast.error("Recovery copies could not be read")); }}><summary><span><strong>Recovery copies</strong><small>{demoActive ? "Downloads are off in demo mode" : "Automatic copies saved on this device"}</small></span><ChevronDown /></summary><div className="mt-4 space-y-3"><Button variant="outline" size="sm" disabled={demoActive} onClick={() => void listSnapshots().then(setSnapshots).catch(() => toast.error("Recovery copies could not be read"))}>Refresh copies</Button>{snapshots.length ? snapshots.map((snapshot) => <div key={snapshot.id} className="flex items-center justify-between gap-3 rounded-xl border border-white/10 p-3"><p className="text-sm">{new Date(snapshot.createdAt).toLocaleString()} · {({ "workout-complete": "Workout saved", "before-start": "Before starting a workout", "before-skip": "Before skipping a planned workout", "before-evidence-migration": "Before data format upgrade", "before-restore": "Before restoring a backup", "before-reset": "Before resetting data" } as Record<string, string>)[snapshot.reason] ?? "Saved checkpoint"}</p><Button size="sm" variant="outline" disabled={demoActive} onClick={() => void loadSnapshot(snapshot.id).then((copy) => { if (copy) downloadText(JSON.stringify(copy.state, null, 2), `coach-loop-recovery-${copy.id}.json`, "application/json"); }).catch(() => toast.error("Copy could not be downloaded"))}>Download copy</Button></div>) : <p className="text-sm text-white/50">{demoActive ? "Exit demo to download a recovery copy." : "No recovery copies yet."}</p>}</div></details>
      <details id="training-goals" className="settings-panel profile-editor">
        <summary><span><strong>Training goals</strong><small>{goalsAreStarter(state.goals, state.settings.defaultUnit) ? "Starter goals · edit anytime" : "Included in every coach brief"}</small></span><ChevronDown /></summary>
        <div className="pt-4">
        <p className="mb-3 text-sm leading-6 text-white/55">Rank your goals from most to least important. Each goal is one short aim, such as a lift, a race, or a habit.</p>
        <div className="space-y-2">
          {state.goals.map((goal, index) => <div key={goalListKey(state.goals, index)} className="goal-read-card"><p>{goal}</p><div className="goal-actions"><Button type="button" variant="outline" size="sm" onClick={() => setTextEdit({ kind: "goal", index, value: goal })}>Edit</Button><Button type="button" variant="ghost" size="icon" disabled={index === 0} onClick={() => updateGoals((goals) => { const next = [...goals]; [next[index - 1], next[index]] = [next[index], next[index - 1]]; return next; })} aria-label={`Move goal ${index + 1} up`}><ChevronUp /></Button><Button type="button" variant="ghost" size="icon" disabled={index === state.goals.length - 1} onClick={() => updateGoals((goals) => { const next = [...goals]; [next[index], next[index + 1]] = [next[index + 1], next[index]]; return next; })} aria-label={`Move goal ${index + 1} down`}><ChevronDown /></Button><Button type="button" variant="ghost" size="icon" onClick={() => removeGoal(goal, index)} aria-label={`Remove goal ${index + 1}`}><X /></Button></div></div>)}
          {!state.goals.length && <p className="text-sm text-white/60">No goals yet.</p>}
          <Button variant="outline" disabled={state.goals.length >= 200} onClick={() => setTextEdit({ kind: "new-goal", value: "" })}><Plus /> Add goal</Button>
          {state.goals.length >= 200 && <p className="text-xs text-amber-200/80">Goal limit reached (200 max).</p>}
          <GoalExamples unit={state.settings.defaultUnit} onChoose={(value) => { if (state.goals.length >= 200) { toast.error("Goal limit reached (200 max)."); return; } setTextEdit({ kind: "new-goal", value }); }} />
        </div>
        </div>
      </details>
      <details id="coach-profile" className="settings-panel profile-editor">
        <summary>
          <span><strong>Coach profile</strong><small>{state.coachProfile === DEFAULT_COACH_PROFILE ? "Starter coach profile" : "Your background and long-term coaching preferences"}</small></span>
          <ChevronDown />
        </summary>
        <div className="mt-5">
          <p className="profile-read-text">{state.coachProfile || "No profile yet."}</p>
          <div className="mt-4 flex flex-wrap gap-2"><Button variant="outline" onClick={() => setTextEdit({ kind: "profile", value: state.coachProfile })}>Edit coach profile</Button><Button type="button" variant="ghost" size="sm" onClick={() => setTextEdit({ kind: "profile", value: DEFAULT_COACH_PROFILE, starter: true })}><RotateCcw /> Use starter guidance</Button></div>
          <p className="mt-3 text-sm leading-5 text-white/60">Edit this whenever you want. Put today’s sleep, soreness, and upcoming PT in the Coach brief form, not here. PT means a scheduled training event, such as pool PT.</p>
        </div>
      </details>
      <details id="training-constraints" className="settings-panel profile-editor">
        <summary>
          <span><strong>Training constraints</strong><small>Equipment, session time, and restrictions used in Coach briefs</small></span>
          <ChevronDown />
        </summary>
        {(() => {
          const checkIn = currentCoachCheckIn(state.settings.coachCheckIn, today);
          const updateConstraint = (field: "equipment" | "timeAvailable" | "restrictions", value: string) => {
            updateSettings((settings) => ({
              ...settings,
              coachCheckIn: {
                ...currentCoachCheckIn(settings.coachCheckIn, today),
                date: today,
                [field]: value,
              },
            }));
          };
          return (
            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              <label className="field-label">
                Equipment
                <Input
                  value={checkIn.equipment ?? ""}
                  onChange={(event) => updateConstraint("equipment", event.target.value)}
                  placeholder="Barbell, dumbbells, pull-up bar…"
                  className="mt-2 min-h-11 border-white/8 bg-black/15"
                />
              </label>
              <label className="field-label">
                Time available
                <Input
                  value={checkIn.timeAvailable ?? ""}
                  onChange={(event) => updateConstraint("timeAvailable", event.target.value)}
                  placeholder="45 min"
                  className="mt-2 min-h-11 border-white/8 bg-black/15"
                />
              </label>
              <label className="field-label sm:col-span-2">
                Restrictions
                <Input
                  value={checkIn.restrictions ?? ""}
                  onChange={(event) => updateConstraint("restrictions", event.target.value)}
                  placeholder="No overhead press, left knee tweaks…"
                  className="mt-2 min-h-11 border-white/8 bg-black/15"
                />
              </label>
            </div>
          );
        })()}
      </details>
      <details className="settings-panel profile-editor">
        <summary><span><strong>Workout defaults</strong><small>Units, rest time and bar weight</small></span><ChevronDown /></summary>
        <div className="pt-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="field-label"><span>Default unit</span><div className="import-mode-tabs mt-2" role="group" aria-label="Default unit">{(["lb", "kg"] as const).map((unit) => <button key={unit} type="button" aria-pressed={state.settings.defaultUnit === unit} className={state.settings.defaultUnit === unit ? "active" : ""} onClick={() => updateSettings((settings) => ({ ...settings, defaultUnit: unit }))}>{unit === "lb" ? "Pounds (lb)" : "Kilograms (kg)"}</button>)}</div></div>
          <label className="field-label">Default rest (seconds)<DecimalInput min={0} max={3600} entryUnit="s" value={state.settings.defaultRestSec} onValueChange={(defaultRestSec) => { if (defaultRestSec !== null) updateSettings((settings) => ({ ...settings, defaultRestSec })); }} className="mt-2 border-white/8 bg-black/15" /></label>
          <label className="field-label">Pound bar weight<DecimalInput min={0} max={200} entryUnit="lb" value={state.settings.barWeightLb} onValueChange={(barWeightLb) => { if (barWeightLb !== null) updateSettings((settings) => ({ ...settings, barWeightLb })); }} className="mt-2 border-white/8 bg-black/15" /></label>
          <label className="field-label">Kilogram bar weight<DecimalInput min={0} max={100} entryUnit="kg" value={state.settings.barWeightKg} onValueChange={(barWeightKg) => { if (barWeightKg !== null) updateSettings((settings) => ({ ...settings, barWeightKg })); }} className="mt-2 border-white/8 bg-black/15" /></label>
          <label className="field-label">Default weight step (lb)<DecimalInput min={0} max={1000} entryUnit="lb" value={state.settings.defaultWeightStepLb ?? 5} placeholder="5" onValueChange={(value) => { if (value !== null) updateSettings((settings) => ({ ...settings, defaultWeightStepLb: value })); }} className="mt-2 border-white/8 bg-black/15" /></label>
          <label className="field-label">Default weight step (kg)<DecimalInput min={0} max={500} entryUnit="kg" value={state.settings.defaultWeightStepKg ?? 2.5} placeholder="2.5" onValueChange={(value) => { if (value !== null) updateSettings((settings) => ({ ...settings, defaultWeightStepKg: value })); }} className="mt-2 border-white/8 bg-black/15" /></label>
          <p className="text-xs text-white/50 sm:col-span-2">Set a weight step to 0 to hide the quick +step button during sets.</p>
          <label className="flex min-h-11 cursor-pointer items-center gap-3 pt-1 text-sm text-white/85 sm:col-span-2"><Checkbox checked={state.settings.restTimerSound !== false} onCheckedChange={(checked) => updateSettings((settings) => ({ ...settings, restTimerSound: checked === true }))} />Rest timer chime when countdown ends</label>
          <label className="flex min-h-11 cursor-pointer items-center gap-3 text-sm text-white/85 sm:col-span-2"><Checkbox checked={state.settings.restTimerVisualCue === true} onCheckedChange={(checked) => updateSettings((settings) => ({ ...settings, restTimerVisualCue: checked === true }))} />Flash screen when rest ends while muted (plus vibrate where supported)</label>
        </div>
        </div>
      </details>
      <AliasManager state={state} setState={setState} />
      <details className="settings-panel profile-editor">
        <summary><span><strong>Upcoming events &amp; periods</strong><small>Anything the coach should know about. Saved dates are added to your brief.</small></span><ChevronDown /></summary>
        <div className="mt-5 space-y-5">
          <div className="min-w-0">
            <p className="mb-2 text-sm font-bold text-white/75">Upcoming events</p>
            <div className="space-y-2">{upcomingEvents.map((entry) => <div key={entry.id} className="flex min-w-0 items-center justify-between gap-3 rounded-xl border border-white/8 bg-black/15 px-3 py-2"><p className="min-w-0 break-words text-sm text-white/75"><strong>{formatDate(entry.date)}</strong> · {entry.label}</p><Button variant="ghost" size="icon-sm" aria-label={`Remove ${entry.label}`} onClick={() => { const wasDemo = demoActiveRef.current; const deletedAt = new Date().toISOString(); setState((current) => ({ ...current, scheduleContext: { ...current.scheduleContext, events: current.scheduleContext.events.map((item) => item.id === entry.id ? { ...item, updatedAt: deletedAt, deletedAt } : item) } })); const toastId = toast(`Removed "${entry.label}"`, { action: { label: "Undo", onClick: () => { toast.dismiss(toastId); if (demoActiveRef.current !== wasDemo) return; setState((current) => ({ ...current, scheduleContext: { ...current.scheduleContext, events: current.scheduleContext.events.map((item) => item.id === entry.id ? { ...item, deletedAt: undefined, updatedAt: new Date().toISOString() } : item) } })); } } }); }}><X /></Button></div>)}
              {upcomingEvents.length === 0 && <p className="text-sm text-white/50">No upcoming events.</p>}
            </div>
            {archivedEvents.length > 0 && <details className="mt-3 rounded-xl border border-white/8 bg-black/10 p-3">
              <summary className="min-h-11 cursor-pointer text-sm font-semibold text-white/65">Archived events · {archivedEvents.length}</summary>
              <div className="mt-2 space-y-2">{archivedEvents.map((entry) => <div key={entry.id} className="flex min-w-0 items-center justify-between gap-3 rounded-xl border border-white/8 bg-black/15 px-3 py-2"><p className="min-w-0 break-words text-sm text-white/55"><strong>{formatDate(entry.date)}</strong> · {entry.label}</p><Button variant="ghost" size="icon-sm" aria-label={`Remove ${entry.label}`} onClick={() => setState((current) => ({ ...current, scheduleContext: { ...current.scheduleContext, events: current.scheduleContext.events.map((item) => item.id === entry.id ? { ...item, updatedAt: new Date().toISOString(), deletedAt: new Date().toISOString() } : item) } }))}><X /></Button></div>)}</div>
            </details>}
            <div className="schedule-form-grid mt-2 grid gap-2 sm:grid-cols-[minmax(145px,0.7fr)_minmax(0,1fr)_auto]"><Input type="date" aria-label="Event date" value={scheduleDate} onChange={(event) => setScheduleDate(event.target.value)} className="border-white/8 bg-black/15" /><Input aria-label="Event name" value={scheduleLabel} onChange={(event) => setScheduleLabel(event.target.value)} placeholder="Morning ruck, race, FORCE test…" className="border-white/8 bg-black/15" /><Button onClick={() => { if (!scheduleLabel.trim() || !validMeasurementDate(scheduleDate)) { toast.error("Enter an event name and valid date"); return; } setState((current) => ({ ...current, scheduleContext: { ...current.scheduleContext, events: [...current.scheduleContext.events, { id: uid("event"), date: scheduleDate, label: scheduleLabel.trim(), updatedAt: new Date().toISOString() }].sort((a, b) => a.date.localeCompare(b.date)) } })); setScheduleLabel(""); }} className="bg-white/8 text-white"><Plus /> Add</Button></div>
          </div>
          <div className="min-w-0">
            <p className="mb-2 text-sm font-bold text-white/75">Periods</p>
            <div className="space-y-2">{currentAndUpcomingPhases.map((phase) => <div key={phase.id} className="flex min-w-0 items-center justify-between gap-3 rounded-xl border border-white/8 bg-black/15 px-3 py-2"><p className="min-w-0 break-words text-sm text-white/75"><strong>{phase.label}</strong> · {formatDate(phase.start)} to {formatDate(phase.end)}</p><Button variant="ghost" size="icon-sm" aria-label={`Remove ${phase.label}`} onClick={() => { const wasDemo = demoActiveRef.current; const deletedAt = new Date().toISOString(); setState((current) => ({ ...current, scheduleContext: { ...current.scheduleContext, phases: current.scheduleContext.phases.map((item) => item.id === phase.id ? { ...item, updatedAt: deletedAt, deletedAt } : item) } })); const toastId = toast(`Removed "${phase.label}"`, { action: { label: "Undo", onClick: () => { toast.dismiss(toastId); if (demoActiveRef.current !== wasDemo) return; setState((current) => ({ ...current, scheduleContext: { ...current.scheduleContext, phases: current.scheduleContext.phases.map((item) => item.id === phase.id ? { ...item, deletedAt: undefined, updatedAt: new Date().toISOString() } : item) } })); } } }); }}><X /></Button></div>)}
              {currentAndUpcomingPhases.length === 0 && <p className="text-sm text-white/50">No active or upcoming periods.</p>}
            </div>
            {archivedPhases.length > 0 && <details className="mt-3 rounded-xl border border-white/8 bg-black/10 p-3">
              <summary className="min-h-11 cursor-pointer text-sm font-semibold text-white/65">Archived training periods · {archivedPhases.length}</summary>
              <div className="mt-2 space-y-2">{archivedPhases.map((phase) => <div key={phase.id} className="flex min-w-0 items-center justify-between gap-3 rounded-xl border border-white/8 bg-black/15 px-3 py-2"><p className="min-w-0 break-words text-sm text-white/55"><strong>{phase.label}</strong> · {formatDate(phase.start)} to {formatDate(phase.end)}</p><Button variant="ghost" size="icon-sm" aria-label={`Remove ${phase.label}`} onClick={() => setState((current) => ({ ...current, scheduleContext: { ...current.scheduleContext, phases: current.scheduleContext.phases.map((item) => item.id === phase.id ? { ...item, updatedAt: new Date().toISOString(), deletedAt: new Date().toISOString() } : item) } }))}><X /></Button></div>)}</div>
            </details>}
            <div className="schedule-form-grid periods mt-2 grid gap-2 sm:grid-cols-[minmax(130px,0.7fr)_minmax(130px,0.7fr)_minmax(0,1fr)_auto]"><Input type="date" aria-label="Period start" value={phaseStart} onChange={(event) => setPhaseStart(event.target.value)} className="border-white/8 bg-black/15" /><Input type="date" aria-label="Period end" value={phaseEnd} onChange={(event) => setPhaseEnd(event.target.value)} className="border-white/8 bg-black/15" /><Input aria-label="Period name" value={phaseLabel} onChange={(event) => setPhaseLabel(event.target.value)} placeholder="Trip, field exercise, time off…" className="border-white/8 bg-black/15" /><Button onClick={() => { if (!phaseLabel.trim() || !validMeasurementDate(phaseStart) || !validMeasurementDate(phaseEnd) || phaseEnd < phaseStart) { toast.error("Enter a name and valid start and end dates"); return; } setState((current) => ({ ...current, scheduleContext: { ...current.scheduleContext, phases: [...current.scheduleContext.phases, { id: uid("phase"), start: phaseStart, end: phaseEnd, label: phaseLabel.trim(), updatedAt: new Date().toISOString() }].sort((a, b) => a.start.localeCompare(b.start)) } })); setPhaseLabel(""); }} className="bg-white/8 text-white"><Plus /> Add</Button></div>
          </div>
          <p className="text-xs leading-5 text-white/60">Events and active or upcoming periods appear on your Training calendar and in coach context through their end date.</p>
        </div>
      </details>
      <BenchmarkSettings state={state} setState={setState} demoActive={demoActive} />
      <MuscleMappingSettings state={state} setState={setState} />
      {!installed && <details className="settings-panel profile-editor">
        <summary><span><strong>Install on iPhone</strong><small>Home Screen and offline use</small></span><ChevronDown /></summary>
        <div className="pt-4">
        <div className="settings-title"><div><h2>Install on iPhone</h2><p>In Safari, tap Share, then Add to Home Screen. The tracker works offline after the first load.</p></div><Save className="shrink-0 text-sky-300" /></div>
        </div>
      </details>}
      {onEnterDemo && !demoActive && <details className="settings-panel profile-editor"><summary><span><strong>Explore a sample log</strong><small>Sample log in this window only</small></span><ChevronDown /></summary><div className="pt-4"><p className="text-sm text-white/65">Opens sample workouts in this window. Your saved log is not changed. Exit demo, or refresh the page, to come back. Changes are discarded when you exit or refresh.</p><Button type="button" variant="outline" className="mt-3" onClick={onEnterDemo}>Explore a sample log</Button></div></details>}
      <details className="settings-panel border-red-400/10 profile-editor">
        <summary><span><strong>Reset & erase data</strong><small>Destructive actions · backup first</small></span><ChevronDown /></summary>
        <div className="pt-4">
        <div className="settings-title"><div><h2>Reset Coach Loop</h2><p>Download a backup first. This removes the log saved on this device.</p></div></div>
        <AlertDialog><AlertDialogTrigger asChild><Button variant="destructive" disabled={demoActive}><Trash2 /> Erase this device’s data</Button></AlertDialogTrigger><AlertDialogContent className="border-white/10 bg-[#171916] text-white"><AlertDialogHeader><AlertDialogTitle>Erase every workout on this device?</AlertDialogTitle><AlertDialogDescription className="text-white/60">Goals, aliases, history, and the active workout will be removed from this browser. Download a backup first if you want a file. Older automatic recovery copies are erased. One copy of the current log is kept on this device as Before resetting data.</AlertDialogDescription></AlertDialogHeader><AlertDialogFooter><AlertDialogCancel className="border-white/10 bg-transparent text-white">Cancel</AlertDialogCancel><AlertDialogAction variant="destructive" onClick={async () => { await onReset(); listSnapshots().then(setSnapshots).catch(() => {}); }}>Erase everything</AlertDialogAction></AlertDialogFooter></AlertDialogContent></AlertDialog>
        </div>
      </details>
      <Dialog open={goalsManagerOpen && !textEdit} onOpenChange={setGoalsManagerOpen}>
        <DialogContent className="max-h-[85dvh] overflow-y-auto border-white/10 bg-[#151713] text-white sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Edit training goals</DialogTitle>
            <DialogDescription className="text-white/60">Tap Edit on any goal or add a new one. Changes apply immediately.</DialogDescription>
          </DialogHeader>
          <div className="space-y-2 py-2">
            {state.goals.length === 0 ? (
              <p className="rounded-xl border border-white/8 bg-black/20 p-3 text-sm text-white/60">No training goals yet. Tap Add goal below to set your first target.</p>
            ) : state.goals.map((goal, index) => (
              <div key={goalListKey(state.goals, index)} className="goal-read-card">
                <p>{goal}</p>
                <div className="goal-actions">
                  <Button type="button" variant="outline" size="sm" onClick={() => setTextEdit({ kind: "goal", index, value: goal })}>Edit</Button>
                  <Button type="button" variant="ghost" size="icon" disabled={index === 0} onClick={() => updateGoals((goals) => { const next = [...goals]; [next[index - 1], next[index]] = [next[index], next[index - 1]]; return next; })} aria-label={`Move goal ${index + 1} up`}><ChevronUp /></Button>
                  <Button type="button" variant="ghost" size="icon" disabled={index === state.goals.length - 1} onClick={() => updateGoals((goals) => { const next = [...goals]; [next[index], next[index + 1]] = [next[index + 1], next[index]]; return next; })} aria-label={`Move goal ${index + 1} down`}><ChevronDown /></Button>
                  <Button type="button" variant="ghost" size="icon" onClick={() => removeGoal(goal, index)} aria-label={`Remove goal ${index + 1}`}><X /></Button>
                </div>
              </div>
            ))}
          </div>
          <DialogFooter className="gap-2">
            <Button type="button" variant="outline" disabled={state.goals.length >= 200} onClick={() => setTextEdit({ kind: "new-goal", value: "" })}><Plus /> Add goal</Button>
            <Button type="button" className="bg-[var(--lime)] font-black text-[#11140d]" onClick={() => setGoalsManagerOpen(false)}>Done</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      {textEdit && <TextEditorDialog compact={textEdit.kind !== "profile"} title={textEdit.kind === "profile" ? "Edit coach profile" : textEdit.kind === "new-goal" ? "Add training goal" : "Edit training goal"} description={textEdit.starter ? "Starting profile. Edit it if you want, then Save. Nothing is stored until you save." : textEdit.kind === "profile" ? "Changes apply when you tap Save." : "One short goal, such as a lift, a race, or a habit. It is not a long training note. Changes apply when you tap Save."} value={textEdit.value} allowEmpty={textEdit.kind === "profile"} onChange={(value) => setTextEdit((current) => current ? { ...current, value } : current)} onClose={() => setTextEdit(null)} onSave={() => {
        if (textEdit.kind === "profile") updateCoachProfile(textEdit.value);
        else if (textEdit.kind === "new-goal") updateGoals((goals) => [...goals, textEdit.value.trim()]);
        else updateGoals((goals) => goals.map((goal, index) => index === textEdit.index ? textEdit.value.trim() : goal));
        setTextEdit(null);
      }} />}
      <footer className="pt-4 text-center text-xs text-white/60">Coach Loop {APP_RELEASE} · Local storage</footer>
    </div>
  );
}
