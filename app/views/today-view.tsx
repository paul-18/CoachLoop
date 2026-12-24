/* External persistence, timers, and controlled-dialog hydration intentionally update state in effects. */
/* eslint-disable react-hooks/set-state-in-effect */
"use client";
import { useLocalDay } from "../pwa/use-local-day";
import { QuickLogButtons } from "./quick-log-buttons";
import { APP_RELEASE } from "../app-release";
import { latestCompletedWorkout, sortCompletedWorkoutsNewestFirst } from "../domain/workout-transitions";

import { Activity, ArrowDown, ArrowUp, Bot, Check, ChevronRight, CirclePlus, Clipboard, ClipboardCheck, CloudOff, Copy, Dumbbell, Flame, Import, Play, Plus, Redo2, Save, Trash2, X } from "lucide-react";
import { showsHyroxOnToday } from "../domain/display-preferences";
import { bodyweightTrendSeries, workoutDisplayTitle } from "../domain/progress-trends";
import { useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from "@/components/ui/alert-dialog";
import { Input } from "@/components/ui/input";

import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";

import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";

import { COACH_BRIEF_SECTION_ITEMS, resolveCoachOptionsFromDraft, type CoachDraft } from "../domain/coach-draft";
import { buildCoachPrompt } from "../interchange/coach-export";

import { type SyncStatus } from "../persistence/cloud-sync";
import { canSerializeFitlogV3, exampleSafeImportFitlog, extractFitlogBlocks, parseFitlogBatchWithRecovery, parseFitlogWithRecovery, suggestFitlogFix } from "../interchange/fitlog";
import { copyWorkoutFitlog } from "./copy-fitlog";

import { validMeasurementDate } from "../domain/training-workflow";

import { formatLoad, formatMeasure } from "../domain/training-metrics";
import { sanitizeActivityForTypeChange } from "../domain/activity-logging";
import { PlannedAccordion } from "./planned-accordion";
import { TrainingContext } from "./training-context";
import { StreakGoalDialog } from "./streak-goal-dialog";
import type { AppSettings, TrainingContextEntry } from "../domain/training-types";
import { previewSegmentRows } from "../domain/activity-segments";
import { selectedActiveWorkout } from "../domain/workout-transitions";
import { pendingRetests } from "../domain/benchmarks";
import { trainingWeekStreak, withStreakGoal } from "../domain/training-streak";
import { computeExerciseImportDiff, summarizeWorkoutImportDiff } from "../domain/import-diff";
import { activeSplitTemplates, nextSplitTemplate } from "../domain/split-rotation";
import { backupReminderState, isBackupNudgeSnoozed, nextBackupSnoozeDate } from "../domain/backup-reminder";

import { DEFAULT_COACH_BRIEF_SECTIONS, localDate, currentCoachCheckIn, STARTER_QUICK_LOG_ACTIVITIES, type CardioEntry, type CoachOptions, type QuickLogActivityType, type TrainingState, type WorkoutSession } from "../domain/training-types";
import { nextOpenBlock, setDisplayNumbers, supersetLabels, setTypeText } from "../domain/completion";
import { welcomePending } from "./first-steps";
import { blankStartReversible, coachingPromptVisible, starterRemovable, starterRemovalDescription } from "./starter-plan";

import { MobilityMoves, copyText, countLabel, formatDate, orderedWorkoutBlocks, syncCopy } from "./shared";
import { FirstWorkoutNote } from "./first-workout-note";

import { CoachCue } from "./workout-badges";
import { RunPlan } from "./run-plan";




type ImportMode = "single" | "week" | "template";

function ExerciseDiffBlock({ state, exercise }: { state: TrainingState; exercise: WorkoutSession["exercises"][number] }) {
  const diff = useMemo(() => computeExerciseImportDiff(state, exercise), [state, exercise]);
  return (
    <div className="import-diff-wrap">
      <div className="import-diff-row">
        {diff.badges.map((badge, index) => (
          <span key={`${badge.label}-${index}`} className={`import-diff-badge import-diff-badge--${badge.tone}`}>
            {badge.label}
          </span>
        ))}
      </div>
      {diff.lastDate && diff.lastSummary && (
        <p className="mt-1 text-xs text-white/50">Last ({formatDate(diff.lastDate)}): {diff.lastSummary}</p>
      )}
      {diff.hallucinationWarning && (
        <p role="note" className="import-diff-warning">{diff.hallucinationWarning} — double-check this prescription.</p>
      )}
    </div>
  );
}

export function ImportWorkoutDialog({
  open,
  onOpenChange,
  text,
  onTextChange,
  state,
  onStart,
  onSave,
  onSaveBatch,
  onSaveTemplates,
  onOpenExisting,
  listFirst: _listFirst = false,
  initialMode = "single",
  demoActive: _demoActive = false,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  text: string;
  onTextChange: (value: string) => void;
  state: TrainingState;
  onStart: (workout: WorkoutSession, options?: { preserveDate?: boolean }) => Promise<void>;
  onSave: (workout: WorkoutSession) => Promise<void>;
  onSaveBatch?: (workouts: WorkoutSession[]) => Promise<void>;
  onSaveTemplates?: (workouts: WorkoutSession[], options?: { addToSplit?: boolean }) => Promise<void>;
  onOpenExisting?: (workout: WorkoutSession) => void;
  listFirst?: boolean;
  initialMode?: ImportMode;
  demoActive?: boolean;
}) {
  const [destination, setDestination] = useState<"workout" | "template">(initialMode === "template" ? "template" : "workout");
  const [preview, setPreview] = useState<WorkoutSession | null>(null);
  const [batchPreview, setBatchPreview] = useState<WorkoutSession[] | null>(null);
  const [batchSkipped, setBatchSkipped] = useState<Array<{ index: number; error: string }>>([]);
  const [addBatchToSplit, setAddBatchToSplit] = useState(false);
  const [error, setError] = useState("");
  const [keepImportedDate, setKeepImportedDate] = useState(true);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState("");

  const deferredText = useDeferredValue(text);
  const resolvedMode: ImportMode = destination === "template" ? "template" : batchPreview ? "week" : "single";

  useEffect(() => {
    if (open) {
      setDestination(initialMode === "template" ? "template" : "workout");
    } else {
      setPreview(null);
      setBatchPreview(null);
      setBatchSkipped([]);
      setAddBatchToSplit(false);
      setError("");
      setKeepImportedDate(true);
      setSaving(false);
      setSaveError("");
    }
  }, [open, initialMode]);

  useEffect(() => {
    if (!open) return;
    if (!deferredText.trim()) {
      setPreview(null);
      setBatchPreview(null);
      setBatchSkipped([]);
      setError("");
      setKeepImportedDate(true);
      return;
    }
    if (deferredText.length > 500_000) {
      setPreview(null);
      setBatchPreview(null);
      setBatchSkipped([]);
      setError("Import text is too large (over 500 KB). Paste one workout or week at a time.");
      return;
    }
    let blockCount = 0;
    try { blockCount = extractFitlogBlocks(deferredText).length; } catch { blockCount = 0; }
    if (destination === "template" || blockCount > 1) {
      try {
        const parsed = parseFitlogBatchWithRecovery(deferredText, state.settings.defaultUnit, state.exerciseAliases);
        setBatchPreview(parsed.workouts);
        setBatchSkipped(parsed.skippedBlocks);
        setPreview(null);
        setError("");
      } catch (cause) {
        setPreview(null);
        setBatchPreview(null);
        setBatchSkipped([]);
        setError(cause instanceof Error ? cause.message : "These workouts could not be read.");
      }
      return;
    }
    try {
      setPreview(parseFitlogWithRecovery(deferredText, state.settings.defaultUnit, state.exerciseAliases));
      setBatchPreview(null);
      setBatchSkipped([]);
      setError("");
    } catch (cause) {
      setPreview(null);
      setBatchPreview(null);
      setBatchSkipped([]);
      setError(cause instanceof Error ? cause.message : "This workout could not be read.");
    }
  }, [open, deferredText, destination, state.settings.defaultUnit, state.exerciseAliases]);

  const duplicates = preview?.importFingerprint
    ? state.workouts.filter(workout => workout.importFingerprint === preview.importFingerprint)
    : [];
  const duplicate = duplicates[0];
  const singleDiffWarnings = useMemo(
    () => (preview ? preview.exercises.flatMap((ex) => {
      const diff = computeExerciseImportDiff(state, ex);
      return diff.hallucinationWarnings.map((w) => `${ex.name}: ${w}`);
    }) : []),
    [preview, state],
  );
  const batchDiffWarnings = useMemo(
    () => (resolvedMode === "week" && batchPreview
      ? batchPreview.flatMap((workout) => workout.exercises.flatMap((ex) => {
        const diff = computeExerciseImportDiff(state, ex);
        return diff.hallucinationWarnings.map((w) => `${workout.name} · ${ex.name}: ${w}`);
      }))
      : []),
    [resolvedMode, batchPreview, state],
  );
  const batchWarnings = [
    ...batchSkipped.map((item) => `Skipped workout ${item.index}: ${item.error}`),
    ...(batchPreview ?? []).flatMap((workout, index) =>
      (workout.importWarnings ?? []).map((warning) => `${workout.name || `Workout ${index + 1}`}: ${warning}`),
    ),
    ...batchDiffWarnings,
  ];
  const invalidBatchDates = resolvedMode === "week" && Boolean(batchPreview?.some((item) => !validMeasurementDate(item.date)));
  const duplicateBatchDates = useMemo(() => {
    if (resolvedMode !== "week" || !batchPreview) return false;
    const validDates = batchPreview.map((item) => item.date).filter((d) => validMeasurementDate(d));
    return new Set(validDates).size < validDates.length;
  }, [resolvedMode, batchPreview]);
  const singleHasReviewables = Boolean(preview?.importWarnings?.length || singleDiffWarnings.length);
  const fixHint = error ? suggestFitlogFix(error) : null;
  const apply = async (start: boolean) => {
    if (!preview || saving) return;
    if (start && selectedActiveWorkout(state)) {
      const msg = "Finish or discard the active workout first";
      setSaveError(msg);
      toast.error(msg);
      return;
    }
    const candidate = preview;
    const preserveDate = start && candidate.date < localDate() && keepImportedDate;
    setSaving(true);
    setSaveError("");
    try {
      await (start ? onStart(candidate, preserveDate ? { preserveDate: true } : undefined) : onSave(candidate));
      onTextChange("");
      onOpenChange(false);
    } catch (failure) {
      const msg = failure instanceof Error ? failure.message : "Could not save this import. Retry when storage is available.";
      setSaveError(msg);
      toast.error(msg);
    } finally {
      setSaving(false);
    }
  };

  const applyBatch = async (targetMode: "week" | "template") => {
    if (!batchPreview?.length || saving) return;
    const candidates = batchPreview;
    const shouldAddSplit = addBatchToSplit;
    setSaving(true);
    setSaveError("");
    try {
      if (targetMode === "week") {
        if (onSaveBatch) await onSaveBatch(candidates);
        else for (const workout of candidates) await onSave(workout);
      } else if (onSaveTemplates) {
        await onSaveTemplates(candidates, { addToSplit: shouldAddSplit });
      }
      onTextChange("");
      onOpenChange(false);
    } catch (failure) {
      const msg = failure instanceof Error ? failure.message : "Could not save this import. Retry when storage is available.";
      setSaveError(msg);
      toast.error(msg);
    } finally {
      setSaving(false);
    }
  };

  const hasPreview = Boolean(preview || batchPreview);

  const handlePasteFromClipboard = async () => {
    if (!navigator.clipboard?.readText) {
      toast.error("Tap the text box and paste manually");
      return;
    }
    try {
      const pasted = await navigator.clipboard.readText();
      if (!pasted.trim()) {
        toast.info("Clipboard is empty");
        return;
      }
      onTextChange(pasted);
    } catch {
      toast.error("Clipboard access blocked — tap the text box to paste");
    }
  };

  return (
    <Dialog open={open} onOpenChange={value => { if (!saving) onOpenChange(value); }}>
      <DialogContent onOpenAutoFocus={(event) => event.preventDefault()} onEscapeKeyDown={() => { if (!saving) onOpenChange(false); }} className="flex max-h-[88dvh] flex-col overflow-hidden border-white/10 bg-[#151713] p-0 text-white sm:max-w-2xl">
        <DialogHeader className="shrink-0 border-b border-white/8 p-5 pb-4 text-left">
          <DialogTitle className="text-xl font-black tracking-[-0.035em]">
            Bring a workout in
          </DialogTitle>
          <DialogDescription className="text-sm text-white/55">
            Nothing saved yet. Unrecognised lines aren’t saved.
          </DialogDescription>
        </DialogHeader>

        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-5" inert={saving}>
          <div className="import-mode-tabs w-full" role="group" aria-label="Save destination">
            <button type="button" aria-pressed={destination === "workout"} className={destination === "workout" ? "active" : ""} onClick={() => setDestination("workout")}>
              Workout / Schedule
            </button>
            <button type="button" aria-pressed={destination === "template"} className={destination === "template" ? "active" : ""} onClick={() => setDestination("template")}>
              Save as template
            </button>
          </div>
          {saveError && <p role="alert" className="text-sm text-red-200">{saveError}</p>}
          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="field-label">FITLOG workout text</span>
              <div className="flex items-center gap-2">
                <Button type="button" size="sm" variant="outline" onClick={() => void handlePasteFromClipboard()} disabled={saving} className="min-h-11 gap-1.5 border-white/15 bg-white/[0.04] px-2.5 text-xs font-bold text-white hover:bg-white/10">
                  <Clipboard className="size-3.5" /> Paste
                </Button>
                {!text.trim() && (
                  <Button type="button" size="sm" variant="ghost" onClick={() => onTextChange(exampleSafeImportFitlog(state.settings.defaultUnit))} className="min-h-11 px-2 text-xs font-semibold text-[var(--lime)]">
                    Load a safe example
                  </Button>
                )}
                {text.trim() && (
                  <Button type="button" size="sm" variant="ghost" onClick={() => onTextChange("")} className="min-h-11 px-2 text-xs text-white/60 hover:text-white">
                    Clear
                  </Button>
                )}
              </div>
            </div>
            <Textarea
              value={text}
              onChange={(event) => onTextChange(event.target.value)}
              aria-label="FITLOG workout text"
              placeholder="Paste one or more [FITLOG:3]...[/FITLOG] blocks here…"
              className={`${hasPreview ? "min-h-24" : "min-h-44"} resize-y border-white/10 bg-black/20 font-mono text-base leading-6 text-white placeholder:text-white/25`}
            />
          </div>
          {error && (
            <div className="rounded-xl border border-red-400/20 bg-red-400/8 p-3.5 text-sm leading-6 text-red-100">
              <p>{error}</p>
              {fixHint && <p className="mt-1.5 font-semibold">Fix: {fixHint}</p>}
            </div>
          )}
          {preview ? (
          <div className="space-y-4">
              <div className="rounded-2xl border border-[var(--lime)]/20 bg-[var(--lime)]/[0.055] p-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <p className="text-xs font-bold uppercase tracking-[0.13em] text-[var(--lime)]/70">
                      {preview.importWarnings?.length ? "Check before saving" : "Ready to import"}
                    </p>
                    <h3 className="mt-2 text-xl font-black tracking-[-0.035em]">{preview.name}</h3>
                    {preview.name.startsWith("Example session") && <p className="mt-2 text-sm leading-6 text-white/60">Example only. Edit loads after starting if needed.</p>}
                    <p className="mt-1 text-sm text-white/60">{formatDate(preview.date)}</p>
                  </div>
                  <Badge className={preview.importWarnings?.length ? "border-amber-300/20 bg-amber-300/10 text-amber-100" : "border-[var(--lime)]/20 bg-[var(--lime)]/10 text-[var(--lime)]"}>
                    {preview.importWarnings?.length ? "Warnings" : "Valid FITLOG"}
                  </Badge>
                </div>
                {preview.coachNotes && <p className="coach-cue mt-3"><strong>Session coach cue</strong>{preview.coachNotes}</p>}
                {preview.date < localDate() && (
                  <div className="mt-3 rounded-xl border border-amber-300/25 bg-amber-300/[0.08] p-3 text-sm text-amber-100">
                    <p>This plan is dated in the past ({formatDate(preview.date)}).</p>
                    <label className="mt-2 flex min-h-11 cursor-pointer items-center gap-3 text-sm">
                      <Checkbox checked={keepImportedDate} onCheckedChange={(checked) => setKeepImportedDate(checked === true)} />
                      Keep imported date ({formatDate(preview.date)}) when starting
                    </label>
                  </div>
                )}
              </div>
              {singleHasReviewables ? (
                <div className="rounded-xl border border-amber-300/20 bg-amber-300/[0.06] p-3 text-sm text-amber-100/85">
                  <strong>Heads up</strong>
                  <ul className="mt-1 list-disc space-y-1 pl-5">
                    {(preview.importWarnings ?? []).map((warning) => <li key={warning}>{warning}</li>)}
                    {singleDiffWarnings.map((warning) => <li key={warning}>{warning}</li>)}
                  </ul>
                </div>
              ) : null}
              {duplicate ? (
                <div className="rounded-xl border border-amber-300/20 bg-amber-300/[0.06] p-3 text-sm leading-6 text-amber-100/80">
                  <strong>This exact FITLOG was already imported.</strong> Open an existing copy, or deliberately save another copy.
                  {duplicates.map(workout => <div key={workout.id} className="mt-2 flex flex-wrap items-center justify-between gap-2"><span>“{workout.name}” · {formatDate(workout.date)} · {workout.status === "completed" ? "completed history" : workout.status === "skipped" ? "skipped history" : workout.status === "planned" ? "saved plan" : "active workout"}</span>{onOpenExisting && <Button disabled={saving} variant="outline" aria-label={`Open existing ${workout.name}, ${workout.status}, ${workout.date}`} onClick={() => { onOpenChange(false); onOpenExisting(workout); }}>Open existing</Button>}</div>)}
                </div>
              ) : null}
              {orderedWorkoutBlocks(preview).map((block) => block.type === "exercise" ? (
                <div key={block.exercise.id} className="rounded-xl border border-white/8 bg-white/[0.025] p-4">
                  <p className="font-bold">{block.exercise.name}</p>
                  <p className="mt-1 text-sm text-white/60">
                    {countLabel(block.exercise.sets.length, "set")} · {block.exercise.restSec}s rest
                  </p>
                  <ExerciseDiffBlock state={state} exercise={block.exercise} />
                  <div className="mt-3 flex flex-wrap gap-2">
                    {block.exercise.sets.map((set) => (
                      <span key={set.id} className="rounded-lg bg-black/25 px-2.5 py-1.5 text-xs text-white/65">
                        {formatLoad(set.loadType, set.plannedWeight, set.unit, set.weightMode)} × {set.plannedReps}{set.warmup ? " · Warm-up" : ""}{setTypeText(set) && ` · ${setTypeText(set)}`}{set.plannedRpe ? ` · target RPE ${set.plannedRpe}` : ""}
                      </span>
                    ))}
                  </div>
                  {block.exercise.coachNotes && <p className="coach-cue mt-3"><strong>Coach cue</strong>{block.exercise.coachNotes}</p>}
                </div>
              ) : (
                <div key={block.activity.id} className="rounded-xl border border-white/8 bg-white/[0.025] p-4">
                  <p className="min-w-0 font-bold">{block.activity.name}</p>
                  <label className="mt-2 block text-xs text-white/60">Category<span className="mt-1 block [&>[data-slot=native-select-wrapper]]:w-full"><NativeSelect aria-label={`Category for ${block.activity.name}`} value={block.activity.activityType} onChange={(event) => setPreview((current) => current ? { ...current, cardio: current.cardio.map((item) => item.id === block.activity.id ? sanitizeActivityForTypeChange(item, event.target.value as CardioEntry["activityType"]) : item) } : current)} className="h-11 w-full border-white/15 bg-[#20231e] text-white">{(["run", "ruck", "bike", "swim", "water_polo", "row", "walk", "hike", "mobility", "circuit", "force", "soccer", "grappling", "yoga", "other"] as const).map((type) => <NativeSelectOption key={type} value={type}>{type.replace("_", " ")}</NativeSelectOption>)}</NativeSelect></span></label>
                  <p className="mt-1 text-sm text-white/60">
                    {block.activity.plannedDurationMin ? `${formatMeasure(block.activity.plannedDurationMin)} min` : block.activity.segments?.length ? `${block.activity.segments.length} intervals` : "No set time"}
                    {block.activity.plannedDistanceKm ? ` · ${formatMeasure(block.activity.plannedDistanceKm)} km` : ""}
                    {block.activity.intensity ? ` · ${block.activity.intensity}` : ""}
                    {block.activity.ruckLoad !== null ? ` · Pack load ${block.activity.ruckLoad} ${block.activity.ruckLoadUnit}` : ""}
                    {(block.activity.effortRestSec ?? 0) > 0 ? ` · Effort rest ${block.activity.effortRestSec}s` : ""}
                  </p>
                  {block.activity.segments?.length ? <ul className="import-preview-lines mt-3 grid gap-1.5 text-xs text-white/80">{previewSegmentRows(block.activity.segments).map((row, index) => <li key={index} className={row.heading ? "preview-repeat-head" : `rounded-lg border border-white/7 bg-black/25 px-2.5 py-1.5${row.nested ? " preview-nested" : ""}`}>{row.text}</li>)}</ul> : null}
                  {block.activity.notes && ["yoga", "grappling", "soccer", "water_polo"].includes(block.activity.activityType) ? <p className="mt-1 text-sm text-white/60">Notes: {block.activity.notes.length > 100 ? `${block.activity.notes.slice(0, 100).trimEnd()}…` : block.activity.notes}</p> : null}
                  {block.activity.intervals && <RunPlan text={block.activity.intervals} />}
                  {!!block.activity.efforts?.length && <ol className="mt-3 flex flex-wrap gap-2 text-xs text-white/80">{block.activity.efforts.map((e, index) => <li key={e.id} className="rounded-lg border border-white/7 bg-black/25 px-2.5 py-1.5">{index + 1}. {[e.plannedDistanceM !== null ? `${e.plannedDistanceM} m` : "", e.plannedDurationSec !== null ? `${e.plannedDurationSec} sec` : "", e.plannedLoad !== null ? `${e.plannedLoad} ${block.activity.effortLoadUnit ?? "lb"}` : ""].filter(Boolean).join(" · ")}</li>)}</ol>}
                  <MobilityMoves moves={block.activity.mobilityMoves} className="mt-3" />
                  {block.activity.coachNotes && <p className="coach-cue mt-3"><strong>Coach cue</strong>{block.activity.coachNotes}</p>}
                </div>
              ))}
            </div>
          ) : batchPreview ? (
            <div className="space-y-4">
              <div className="rounded-2xl border border-[var(--lime)]/20 bg-[var(--lime)]/[0.055] p-5">
                <p className="text-xs font-bold uppercase tracking-[0.13em] text-[var(--lime)]/70">
                  {resolvedMode === "template" ? "Save as templates" : "Multi-day schedule"}
                </p>
                <h3 className="mt-1 text-xl font-black tracking-[-0.035em]">
                  Found {countLabel(batchPreview.length, "workout")}
                </h3>
                {resolvedMode === "template" && (
                  <label className="mt-3 flex min-h-11 cursor-pointer items-center gap-3 text-sm text-white/85">
                    <Checkbox checked={addBatchToSplit} onCheckedChange={(checked) => setAddBatchToSplit(checked === true)} />
                    Also add to split rotation on Today
                  </label>
                )}
              </div>
              {duplicateBatchDates && (
                <p role="note" className="rounded-xl border border-amber-300/20 bg-amber-300/[0.06] p-3 text-xs leading-5 text-amber-100/85">
                  Multiple workouts share a date. Adjust dates below if you meant consecutive days.
                </p>
              )}
              {batchWarnings.length > 0 && (
                <div className="rounded-xl border border-amber-300/20 bg-amber-300/[0.06] p-3 text-sm text-amber-100/80">
                  <strong>Heads up</strong>
                  <ul className="mt-1 list-disc space-y-1 pl-5">
                    {batchWarnings.map((warning, idx) => <li key={`${warning}-${idx}`}>{warning}</li>)}
                  </ul>
                </div>
              )}
              {batchPreview.map((item, idx) => {
                const setsCount = item.exercises.reduce((sum, ex) => sum + ex.sets.length, 0);
                const dup = item.importFingerprint ? state.workouts.some((w) => w.importFingerprint === item.importFingerprint) : false;
                const diffSummary = summarizeWorkoutImportDiff(state, item);
                return (
                  <div key={item.id} className="space-y-2.5 rounded-xl border border-white/8 bg-white/[0.025] p-4">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0 flex-1">
                        {resolvedMode === "template" ? (
                          <Input
                            value={item.name}
                            aria-label={`Template ${idx + 1} name`}
                            onChange={(event) => {
                              const nextName = event.target.value;
                              setBatchPreview((current) => current ? current.map((w) => w.id === item.id ? { ...w, name: nextName } : w) : current);
                            }}
                            className="border-white/10 bg-black/20 font-bold"
                          />
                        ) : (
                          <p className="font-bold text-white">{item.name}</p>
                        )}
                        <p className="mt-1 text-xs text-white/60">
                          {countLabel(item.exercises.length + item.cardio.length, "block")} · {countLabel(setsCount, "set")}
                          {dup ? " · Already imported before" : ""}
                        </p>
                      </div>
                      {batchPreview.length > 1 && (
                        <Button
                          type="button"
                          size="icon"
                          variant="ghost"
                          aria-label={`Remove ${item.name || `workout ${idx + 1}`} from import`}
                          onClick={() => setBatchPreview((current) => current ? current.filter((w) => w.id !== item.id) : current)}
                          className="min-h-11 min-w-11 text-white/60 hover:bg-white/8 hover:text-white"
                        >
                          <X className="size-4" />
                        </Button>
                      )}
                    </div>
                    {resolvedMode === "week" && (
                      <label className="block text-xs font-semibold text-white/60">
                        Scheduled date
                        <Input
                          type="date"
                          aria-label={`Scheduled date for ${item.name}`}
                          value={item.date}
                          onChange={(event) => {
                            const nextDate = event.target.value;
                            setBatchPreview((current) => current ? current.map((w) => w.id === item.id ? { ...w, date: nextDate } : w) : current);
                          }}
                          className="mt-1 border-white/10 bg-black/20 [color-scheme:dark]"
                        />
                        {!validMeasurementDate(item.date) && (
                          <span role="alert" className="mt-1 block text-xs font-semibold text-[var(--destructive-text)]">Choose a valid date</span>
                        )}
                      </label>
                    )}
                    {item.coachNotes && <p className="coach-cue"><strong>Session coach cue</strong>{item.coachNotes}</p>}
                    {item.exercises.length > 0 && resolvedMode === "week" && (
                      <div className="import-diff-row">
                        {diffSummary.newCount > 0 && <span className="import-diff-badge import-diff-badge--new">{diffSummary.newCount} new</span>}
                        {diffSummary.changedCount > 0 && <span className="import-diff-badge import-diff-badge--up">{diffSummary.changedCount} progressed</span>}
                        {diffSummary.warningCount > 0 && <span className="import-diff-badge import-diff-badge--warn">{diffSummary.warningCount} big jump{diffSummary.warningCount === 1 ? "" : "s"}</span>}
                      </div>
                    )}
                    {item.exercises.length > 0 && (
                      <details className="coverage-method">
                        <summary>Exercises ({item.exercises.length})</summary>
                        <div className="mt-2 space-y-2">
                          {item.exercises.map((ex) => (
                            <div key={ex.id} className="rounded-lg border border-white/8 bg-black/20 p-2.5 text-xs">
                              <p className="font-bold text-white/90">{ex.name} · {countLabel(ex.sets.length, "set")}</p>
                              <ExerciseDiffBlock state={state} exercise={ex} />
                            </div>
                          ))}
                        </div>
                      </details>
                    )}
                  </div>
                );
              })}
            </div>
          ) : null}
        </div>

        {(preview || batchPreview) && <DialogFooter className="shrink-0 flex-col gap-3 border-t border-white/8 p-5 sm:flex-col">
          {preview ? (
            <div className="flex w-full flex-wrap justify-end gap-2">
              <Button
                onClick={() => void apply(false)}
                variant="outline"
                disabled={saving}
                className="border-white/10 bg-white/[0.025] font-bold text-white hover:bg-white/8"
              >
                <Save /> {saving ? "Saving…" : duplicate ? "Save another copy" : "Save for later"}
              </Button>
              <Button
                onClick={() => void apply(true)}
                disabled={Boolean(state.activeWorkoutId) || saving}
                className="bg-[var(--lime)] font-black text-[#11140d] hover:bg-[var(--lime)]/90"
              >
                <Play /> {duplicate ? "Start another copy" : "Start workout"}
              </Button>
            </div>
          ) : batchPreview ? (
            <div className="flex w-full justify-end gap-2">
              <Button
                onClick={() => void applyBatch(resolvedMode === "template" ? "template" : "week")}
                disabled={saving || batchPreview.length === 0 || invalidBatchDates}
                className="bg-[var(--lime)] font-black text-[#11140d] hover:bg-[var(--lime)]/90"
              >
                {resolvedMode === "template" ? <Save /> : <ClipboardCheck />}
                {resolvedMode === "template"
                  ? `Save ${countLabel(batchPreview.length, "template")}`
                  : `Schedule ${countLabel(batchPreview.length, "workout")}`}
              </Button>
            </div>
          ) : null}
        </DialogFooter>}
      </DialogContent>
    </Dialog>
  );
}

export function SkipWorkoutDialog({
  workout,
  open,
  onOpenChange,
  onSkip,
}: {
  workout: WorkoutSession | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSkip: (id: string, reason: string, importReplacement: boolean) => Promise<boolean> | boolean | void;
}) {
  const [reason, setReason] = useState("Time / work / study");
  const [details, setDetails] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setReason("Time / work / study");
    setDetails("");
    setSaving(false);
  }, [open]);

  if (!workout) return null;
  const completeReason = details.trim() ? `${reason}: ${details.trim()}` : reason;
  const finish = async (replacement: boolean) => {
    if (saving) return;
    setSaving(true);
    try {
      const ok = await onSkip(workout.id, completeReason, replacement);
      if (ok !== false) onOpenChange(false);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(nextOpen) => { if (!saving) onOpenChange(nextOpen); }}>
      <DialogContent onEscapeKeyDown={(event) => { if (saving) event.preventDefault(); }} className="border-white/10 bg-[#151713] text-white sm:max-w-lg">
        <DialogHeader className="text-left">
          <DialogTitle className="text-xl font-black tracking-[-0.035em]">Skip {workout.name}?</DialogTitle>
          <DialogDescription className="leading-6 text-white/48">
            It will stay in your timeline with the reason, but it will not count as completed training.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-4 py-2">
          <label className="field-label">
            Main reason
            <NativeSelect value={reason} onChange={(event) => setReason(event.target.value)} className="mt-2 w-full border-white/10 bg-black/20 text-white">
              <NativeSelectOption value="Time / work / study">Time / work / study</NativeSelectOption>
              <NativeSelectOption value="Recovery / fatigue">Recovery / fatigue</NativeSelectOption>
              <NativeSelectOption value="Soreness / pain">Soreness / pain</NativeSelectOption>
              <NativeSelectOption value="Schedule changed">Schedule changed</NativeSelectOption>
              <NativeSelectOption value="Weather / access">Weather / access</NativeSelectOption>
              <NativeSelectOption value="Other">Other</NativeSelectOption>
            </NativeSelect>
          </label>
          <label className="field-label">
            Optional detail
            <Textarea value={details} onChange={(event) => setDetails(event.target.value)} placeholder="What changed?" className="mt-2 min-h-20 border-white/10 bg-black/20" />
          </label>
        </div>
        <DialogFooter>
          <Button variant="outline" disabled={saving} onClick={() => void finish(false)} className="border-white/10 bg-white/[0.025] text-white hover:bg-white/8">
            <X /> Mark skipped
          </Button>
          <Button disabled={saving} onClick={() => void finish(true)} className="bg-[var(--lime)] font-black text-[#11140d] hover:bg-[var(--lime)]/90">
            <Import /> Skip & import replacement
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

const initialCoachOptions = (): CoachOptions => ({
  mode: "continue",
  days: 7,
  since: null,
  sinceAt: null,
  energy: "",
  sleep: "",
  soreness: "",
  timeAvailable: "",
  equipment: "",
  restrictions: "",
  schedule: "",
  request: "",
  emphasis: "",
  planKind: "single",
  planCount: 3,
  planSchedule: "",
  templateStyle: "",
  templateDuration: "",
  includeRecentHistory: false,
});

export function CoachDialog({
  open,
  onOpenChange,
  state,
  draft,
  onDraftChange,
  onClearDraft,
  onRemember,
  onMarkSent,
  initialPlanKind = "single",
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  state: TrainingState;
  draft?: CoachDraft;
  onDraftChange?: (update: CoachDraft | ((current: CoachDraft) => CoachDraft)) => void;
  onClearDraft?: () => void;
  onRemember: (checkIn: TrainingState["settings"]["coachCheckIn"]) => void;
  onMarkSent: (stampedAt?: string) => void;
  initialPlanKind?: "single" | "multi_day" | "templates";
}) {
  const [localOptions, setLocalOptions] = useState<CoachOptions>(initialCoachOptions);
  const prevInitialPlanKind = useRef(initialPlanKind);
  const prevCheckInRef = useRef(state.settings.coachCheckIn);
  const today = useLocalDay();
  const openedDay = useRef(today);
  const hasInitializedCoach = useRef(false);

  const options: CoachOptions = useMemo(
    () => (draft ? resolveCoachOptionsFromDraft(draft, state, today) : localOptions),
    [draft, state, today, localOptions],
  );
  const setOptions = (update: CoachOptions | ((current: CoachOptions) => CoachOptions)) => {
    if (onDraftChange) {
      onDraftChange((currentDraft) => {
        const currentResolved = resolveCoachOptionsFromDraft(currentDraft, state, today);
        const nextResolved = typeof update === "function" ? update(currentResolved) : update;
        return {
          ...currentDraft,
          date: today,
          mode: nextResolved.mode,
          days: nextResolved.days,
          since: nextResolved.since ?? null,
          sinceAt: nextResolved.sinceAt ?? null,
          energy: nextResolved.energy === "" && (currentDraft.energy === null || currentResolved.energy !== "") ? null : nextResolved.energy,
          sleep: nextResolved.sleep === "" && (currentDraft.sleep === null || currentResolved.sleep !== "") ? null : nextResolved.sleep,
          soreness: nextResolved.soreness === "" && (currentDraft.soreness === null || currentResolved.soreness !== "") ? null : nextResolved.soreness,
          restrictions: nextResolved.restrictions === "" && (currentDraft.restrictions === null || currentResolved.restrictions !== "") ? null : nextResolved.restrictions,
          schedule: nextResolved.schedule === "" && (currentDraft.schedule === null || currentResolved.schedule !== "") ? null : nextResolved.schedule,
          equipment: nextResolved.equipment,
          timeAvailable: nextResolved.timeAvailable,
          emphasis: nextResolved.emphasis ?? "",
          request: nextResolved.request,
          planKind: nextResolved.planKind ?? currentDraft.planKind,
          planCount: nextResolved.planCount ?? currentDraft.planCount,
          planSchedule: nextResolved.planSchedule ?? currentDraft.planSchedule,
          templateStyle: nextResolved.templateStyle ?? currentDraft.templateStyle,
          templateDuration: nextResolved.templateDuration ?? currentDraft.templateDuration,
          includeRecentHistory: nextResolved.includeRecentHistory ?? currentDraft.includeRecentHistory,
          includeFitlogRules: nextResolved.includeFitlogRules ?? currentDraft.includeFitlogRules ?? true,
          includeSections: { ...DEFAULT_COACH_BRIEF_SECTIONS, ...currentDraft.includeSections, ...nextResolved.includeSections },
        };
      });
    } else {
      setLocalOptions(update);
    }
  };

  const prompt = useMemo(() => buildCoachPrompt(state, options, today), [state, options, today]);

  useEffect(() => {
    if (draft && onDraftChange) {
      if (open && prevInitialPlanKind.current !== initialPlanKind) {
        prevInitialPlanKind.current = initialPlanKind;
        const nextKind = initialPlanKind ?? "single";
        onDraftChange((current) => ({
          ...current,
          planKind: nextKind,
          mode: nextKind === "templates"
            ? "new"
            : (state.settings.lastCoachBriefAt ? "continue" : "new"),
        }));
      } else if (!open) {
        prevInitialPlanKind.current = initialPlanKind;
      }
      return;
    }
    if (prevCheckInRef.current !== state.settings.coachCheckIn) {
      prevCheckInRef.current = state.settings.coachCheckIn;
      if (!open) hasInitializedCoach.current = false;
    }
    if (!open) {
      prevInitialPlanKind.current = initialPlanKind;
      return;
    }
    const nextKind = initialPlanKind ?? "single";
    if (hasInitializedCoach.current && openedDay.current === today) {
      if (prevInitialPlanKind.current !== initialPlanKind) {
        prevInitialPlanKind.current = initialPlanKind;
        setLocalOptions((current) => ({
          ...current,
          planKind: nextKind,
          mode: nextKind === "templates" ? "new" : (state.settings.lastCoachBriefAt ? "continue" : "new"),
          days: nextKind === "templates" ? 14 : initialCoachOptions().days,
        }));
      }
      return;
    }
    hasInitializedCoach.current = true;
    openedDay.current = today;
    prevInitialPlanKind.current = initialPlanKind;
    const saved = state.settings.coachCheckIn;
    const checkIn = currentCoachCheckIn(saved, today);
    setLocalOptions({
      ...initialCoachOptions(),
      mode: nextKind === "templates" ? "new" : (state.settings.lastCoachBriefAt ? "continue" : "new"),
      planKind: nextKind,
      planCount: 3,
      days: nextKind === "templates" ? 14 : initialCoachOptions().days,
      includeRecentHistory: false,
      energy: checkIn.energy,
      sleep: checkIn.sleep,
      soreness: checkIn.soreness,
      restrictions: checkIn.restrictions,
      schedule: checkIn.schedule,
      equipment: checkIn.equipment ?? "",
      timeAvailable: checkIn.timeAvailable ?? "",
    });
  }, [open, today, initialPlanKind, state.settings.coachCheckIn, state.settings.lastCoachBriefAt, draft, onDraftChange]);

  const field = <K extends keyof CoachOptions>(key: K, value: CoachOptions[K]) =>
    setOptions((current) => ({ ...current, [key]: value }));

  const clearToday = () => {
    if (onClearDraft) {
      onClearDraft();
    } else {
      setLocalOptions((current) => ({ ...current, energy: "", sleep: "", soreness: "", restrictions: "", schedule: "", request: "", emphasis: "" }));
    }
    toast.success("Draft cleared — equipment, time, profile, goals and history kept");
  };

  const planKind = options.planKind ?? "single";
  const isTemplates = planKind === "templates";

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex max-h-[90dvh] flex-col overflow-hidden border-white/10 bg-[#151713] p-0 text-white sm:max-w-2xl">
        <DialogHeader className="shrink-0 border-b border-white/8 p-4 pr-12 pb-3 text-left">
          <DialogTitle className="text-lg font-black tracking-[-0.035em]">Build your coach brief</DialogTitle>
          <DialogDescription className="text-xs leading-5 text-white/75">
            {isTemplates
              ? "Tailored for reusable splits: focuses on goals, benchmarks, equipment, and schedule—no daily readiness noise."
              : "Choose whether your AI already knows your background. Recorded history and FITLOG instructions are added automatically."}
          </DialogDescription>
        </DialogHeader>
        <div className="grid min-h-0 flex-1 min-w-0 grid-cols-2 gap-3 overflow-y-auto p-4">
          <div className="col-span-2 space-y-2.5">
            <span className="field-label">What to request</span>
            <div className="import-mode-tabs" role="group" aria-label="Coach brief request type">
              {([
                { value: "single", label: "Next workout" },
                { value: "multi_day", label: "Next 2–5 workouts" },
                { value: "templates", label: "Workout templates" },
              ] as const).map((choice) => {
                const active = planKind === choice.value;
                return (
                  <button
                    key={choice.value}
                    type="button"
                    aria-pressed={active}
                    className={active ? "active" : ""}
                    onClick={() => setOptions((current) => ({
                      ...current,
                      planKind: choice.value,
                      mode: choice.value === "templates"
                        ? "new"
                        : current.planKind === "templates"
                          ? (state.settings.lastCoachBriefAt ? "continue" : "new")
                          : current.mode,
                      days: choice.value === "templates" ? 14 : current.days,
                      since: choice.value === "templates" ? null : current.since,
                      sinceAt: choice.value === "templates" ? null : current.sinceAt,
                      planCount: choice.value === "multi_day"
                        ? Math.min(5, Math.max(2, current.planCount ?? 3))
                        : Math.min(5, Math.max(1, current.planCount ?? 3)),
                    }))}
                  >
                    {choice.label}
                  </button>
                );
              })}
            </div>
          </div>

          {isTemplates ? (
            <>
              <div className="col-span-2 grid gap-2.5 rounded-xl border border-white/10 bg-black/20 p-3 sm:grid-cols-3">
                <label className="field-label">
                  How many templates
                  <NativeSelect
                    value={String(Math.min(5, Math.max(1, options.planCount ?? 3)))}
                    onChange={(event) => field("planCount", Number(event.target.value))}
                    className="mt-1.5 w-full border-white/10 bg-[#151713] text-white"
                  >
                    <NativeSelectOption value="1">1 template</NativeSelectOption>
                    <NativeSelectOption value="2">2 templates</NativeSelectOption>
                    <NativeSelectOption value="3">3 templates (PPL / Split)</NativeSelectOption>
                    <NativeSelectOption value="4">4 templates (Upper/Lower)</NativeSelectOption>
                    <NativeSelectOption value="5">5 templates</NativeSelectOption>
                  </NativeSelect>
                </label>
                <label className="field-label">
                  Split / routine style
                  <Input
                    value={options.templateStyle ?? ""}
                    onChange={(event) => field("templateStyle", event.target.value)}
                    placeholder="Push / Pull / Legs, Upper / Lower…"
                    className="mt-1.5 border-white/10 bg-[#151713]"
                  />
                </label>
                <label className="field-label">
                  Session length
                  <Input
                    value={options.templateDuration ?? ""}
                    onChange={(event) => field("templateDuration", event.target.value)}
                    placeholder="45–60 min"
                    className="mt-1.5 border-white/10 bg-[#151713]"
                  />
                </label>
              </div>
              <label className="field-label col-span-2 sm:col-span-1">
                Equipment available
                <Input
                  value={options.equipment}
                  onChange={(event) => field("equipment", event.target.value)}
                  placeholder="Full gym, dumbbells + bench…"
                  className="mt-1.5 border-white/10 bg-black/20"
                />
              </label>
              <label className="field-label col-span-2 sm:col-span-1">
                Injuries or constraints
                <Input
                  value={options.restrictions}
                  onChange={(event) => field("restrictions", event.target.value)}
                  placeholder="None, avoid overhead press…"
                  className="mt-1.5 border-white/10 bg-black/20"
                />
              </label>
              <label className="field-label min-w-0 col-span-2">
                Focus & priorities for these templates
                <Textarea
                  value={options.emphasis ?? ""}
                  onChange={(event) => field("emphasis", event.target.value)}
                  placeholder="Target muscle priorities, favorite lifts, rep ranges, or progression style…"
                  className="mt-1.5 min-h-20 border-white/10 bg-black/20"
                />
              </label>
              <label className="col-span-2 flex min-h-11 cursor-pointer items-center gap-2.5 text-xs font-semibold text-white/85">
                <Checkbox
                  checked={Boolean(options.includeRecentHistory)}
                  onCheckedChange={(checked) => {
                    const enabled = Boolean(checked);
                    setOptions((current) => ({
                      ...current,
                      includeRecentHistory: enabled,
                      days: enabled ? 14 : current.days,
                      since: enabled ? null : current.since,
                      sinceAt: enabled ? null : current.sinceAt,
                    }));
                  }}
                />
                <span>Include recent 14-day training log (optional)</span>
              </label>
            </>
          ) : (
            <>
              <div className="coach-mode-picker col-span-2" aria-label="Chat context">
                <button type="button" aria-pressed={options.mode === "continue"} className={options.mode === "continue" ? "active" : ""} onClick={() => field("mode", "continue")}>
                  <Redo2 />
                  <span><strong>Continue existing chat</strong><small>Recent log and readiness</small></span>
                </button>
                <button type="button" aria-pressed={options.mode === "new"} className={options.mode === "new" ? "active" : ""} onClick={() => field("mode", "new")}>
                  <CirclePlus />
                  <span><strong>Start a new chat</strong><small>Full athlete profile plus recent log</small></span>
                </button>
              </div>
              {planKind === "multi_day" && (
                <div className="col-span-2 grid gap-2.5 rounded-xl border border-white/10 bg-black/20 p-3 sm:grid-cols-2">
                  <label className="field-label">
                    How many workouts
                    <NativeSelect
                      value={String(Math.min(5, Math.max(2, options.planCount ?? 3)))}
                      onChange={(event) => field("planCount", Number(event.target.value))}
                      className="mt-1.5 w-full border-white/10 bg-[#151713] text-white"
                    >
                      <NativeSelectOption value="2">Next 2 workouts</NativeSelectOption>
                      <NativeSelectOption value="3">Next 3 workouts</NativeSelectOption>
                      <NativeSelectOption value="4">Next 4 workouts</NativeSelectOption>
                      <NativeSelectOption value="5">Next 5 workouts</NativeSelectOption>
                    </NativeSelect>
                  </label>
                  <label className="field-label">
                    Target schedule / days
                    <Input
                      value={options.planSchedule ?? ""}
                      onChange={(event) => field("planSchedule", event.target.value)}
                      placeholder="Mon / Wed / Fri starting tomorrow"
                      className="mt-1.5 border-white/10 bg-[#151713]"
                    />
                  </label>
                </div>
              )}
              <label className="field-label col-span-2 sm:col-span-1">
                Equipment
                <Input value={options.equipment} onChange={(event) => field("equipment", event.target.value)} placeholder="Full gym" className="mt-1.5 border-white/10 bg-black/20" />
              </label>
              <label className="field-label col-span-2 sm:col-span-1">
                Time available
                <Input value={options.timeAvailable} onChange={(event) => field("timeAvailable", event.target.value)} placeholder="60 minutes" className="mt-1.5 border-white/10 bg-black/20" />
              </label>
              <label className="field-label min-w-0 col-span-2">
                Anything to emphasize?
                <Textarea value={options.emphasis ?? ""} onChange={(event) => field("emphasis", event.target.value)} placeholder="Goals, preferences, changes since your last chat, or custom request…" className="mt-1.5 min-h-20 border-white/10 bg-black/20" />
              </label>
              <details className="col-span-2 rounded-xl border border-white/10 bg-black/15 p-3">
                <summary className="flex min-h-11 cursor-pointer items-center justify-between text-xs font-bold text-white/85">
                  <span>Today’s readiness & context</span>
                </summary>
                <div className="mt-2 grid grid-cols-2 gap-3">
                  <div className="col-span-2 flex justify-end">
                    <Button type="button" variant="outline" size="sm" onClick={clearToday} className="min-h-11 px-3 text-xs text-white/80 hover:text-white">Clear draft</Button>
                  </div>
                  <label className="field-label">
                    Energy (1–10)
                    <Input
                      inputMode="decimal"
                      value={options.energy}
                      placeholder="1–10"
                      onChange={(event) => field("energy", event.target.value)}
                      className="mt-1.5 border-white/10 bg-black/20"
                    />
                  </label>
                  <label className="field-label">
                    Sleep last night
                    <Input
                      value={options.sleep}
                      onChange={(event) => field("sleep", event.target.value)}
                      placeholder="7 hrs, good…"
                      className="mt-1.5 border-white/10 bg-black/20"
                    />
                  </label>
                  <label className="field-label">
                    Soreness
                    <Input
                      value={options.soreness}
                      onChange={(event) => field("soreness", event.target.value)}
                      placeholder="Low, legs 4/10…"
                      className="mt-1.5 border-white/10 bg-black/20"
                    />
                  </label>
                  <label className="field-label">
                    Restrictions
                    <Input
                      value={options.restrictions}
                      onChange={(event) => field("restrictions", event.target.value)}
                      placeholder="None, shoulder 3/10…"
                      className="mt-1.5 border-white/10 bg-black/20"
                    />
                  </label>
                  <label className="field-label min-w-0 col-span-2">
                    Mandatory PT / next 48 hours
                    <Input
                      value={options.schedule}
                      onChange={(event) => field("schedule", event.target.value)}
                      placeholder="Circuit this morning; 50 lb ruck tomorrow…"
                      className="mt-1.5 min-w-0 max-w-full border-white/10 bg-black/20"
                    />
                  </label>
                </div>
              </details>
              <details className="col-span-2 rounded-xl border border-white/8 bg-black/15 p-3">
                <summary className="flex min-h-11 cursor-pointer items-center text-xs font-bold text-white/85">More options</summary>
                <div className="mt-3 grid gap-3">
                  <label className="field-label">
                    Training history
                    <NativeSelect
                      value={options.days}
                      onChange={(event) => setOptions((current) => ({ ...current, days: Number(event.target.value) as CoachOptions["days"], since: null, sinceAt: null }))}
                      className="mt-1.5 w-full border-white/10 bg-black/20 text-white"
                    >
                      <NativeSelectOption value="0">Latest completed session</NativeSelectOption>
                      <NativeSelectOption value="1">Last 1 day</NativeSelectOption>
                      <NativeSelectOption value="2">Last 2 days</NativeSelectOption>
                      <NativeSelectOption value="7">Last 7 days</NativeSelectOption>
                      <NativeSelectOption value="14">Last 14 days</NativeSelectOption>
                      <NativeSelectOption value="30">Last 30 days</NativeSelectOption>
                      <NativeSelectOption value="60">Last 60 days</NativeSelectOption>
                    </NativeSelect>
                    {state.settings.lastCoachBriefAt && <button type="button" aria-pressed={Boolean(options.since)} onClick={() => setOptions((current) => current.since ? { ...current, since: null, sinceAt: null } : { ...current, since: state.settings.lastCoachBriefAt ? localDate(new Date(state.settings.lastCoachBriefAt)) : null, sinceAt: state.settings.lastCoachBriefAt })} className={options.since ? "mt-1.5 inline-flex min-h-11 items-center text-left text-xs font-bold text-[var(--lime)]" : "mt-1.5 inline-flex min-h-11 items-center text-left text-xs font-semibold text-white/75 hover:text-white"}>Use only sessions since your last brief ({formatDate(localDate(new Date(state.settings.lastCoachBriefAt)))})</button>}
                  </label>
                  <label className="field-label">What should your AI do?<Textarea value={options.request} onChange={(event) => field("request", event.target.value)} placeholder={planKind === "multi_day" ? "Plan my next 2–5 workouts based on my recent training, recovery, and goals." : "Recommend my next workout based on my recent training, recovery, and goals."} className="mt-1.5 min-h-16 border-white/10 bg-black/20" /></label>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      onRemember({ date: localDate(), energy: options.energy, sleep: options.sleep, soreness: options.soreness, restrictions: options.restrictions, schedule: options.schedule, equipment: options.equipment, timeAvailable: options.timeAvailable });
                      const stampedAt = new Date().toISOString();
                      onMarkSent(stampedAt);
                      if (options.since) {
                        setOptions((current) => ({ ...current, since: localDate(new Date(stampedAt)), sinceAt: stampedAt }));
                      }
                      toast.success("Marked as sent — next brief can filter to newer sessions");
                    }}
                    className="min-h-11 justify-start border-white/10 bg-transparent text-white hover:bg-white/8"
                  >
                    <Check /> Mark sent without copying
                  </Button>
                </div>
              </details>
            </>
          )}
          <details className="col-span-2 rounded-xl border border-white/8 bg-black/15 p-3">
            <summary className="flex min-h-11 cursor-pointer items-center justify-between text-xs font-bold text-white/85">
              <span>Included in brief</span>
              <span className="text-white/55">
                {COACH_BRIEF_SECTION_ITEMS.filter(({ key }) => (options.includeSections ?? DEFAULT_COACH_BRIEF_SECTIONS)[key]).length}/{COACH_BRIEF_SECTION_ITEMS.length} · {(options.includeSections ?? DEFAULT_COACH_BRIEF_SECTIONS).coachCues ? "includes coach cues" : "omits coach cues"}
              </span>
            </summary>
            <div className="mt-2 grid grid-cols-1 gap-1.5 sm:grid-cols-2">
              {COACH_BRIEF_SECTION_ITEMS.map(({ key, label }) => {
                const sections = { ...DEFAULT_COACH_BRIEF_SECTIONS, ...options.includeSections };
                return (
                  <label key={key} className="flex min-h-11 cursor-pointer items-center gap-2.5 text-xs text-white/85">
                    <Checkbox
                      checked={sections[key]}
                      onCheckedChange={(checked) => field("includeSections", { ...sections, [key]: Boolean(checked) })}
                    />
                    <span>{label}</span>
                  </label>
                );
              })}
              <label className="flex min-h-11 cursor-pointer items-center gap-2.5 text-xs text-white/85 sm:col-span-2">
                <Checkbox
                  checked={options.includeFitlogRules !== false}
                  onCheckedChange={(checked) => field("includeFitlogRules", Boolean(checked))}
                />
                <span>Include FITLOG format rules</span>
              </label>
            </div>
          </details>
          <details className="col-span-2 min-w-0 max-w-full rounded-xl border border-white/8 bg-black/15 p-3">
            <summary className="flex min-h-11 cursor-pointer items-center justify-between text-xs font-bold text-white/85">
              <span>Preview exact text</span>
              <span className="tabular-nums text-white/55">{prompt.length.toLocaleString()} chars</span>
            </summary>
            <p className="mt-2 text-xs text-white/60">Includes selected context &amp; saved workout notes — {(options.includeSections ?? DEFAULT_COACH_BRIEF_SECTIONS).coachCues ? "includes coach cues" : "omits coach cues"}.</p>
            <pre className="mt-2 max-h-56 max-w-full overflow-y-auto overflow-x-hidden whitespace-pre-wrap break-words [overflow-wrap:anywhere] touch-pan-y text-xs leading-5 text-white/80">{prompt}</pre>
          </details>
        </div>
        <DialogFooter className="shrink-0 border-t border-white/8 p-4 sm:p-5">
          <Button
            onClick={async () => {
              if (await copyText(prompt)) {
                if (!isTemplates) {
                  onRemember({ date: localDate(), energy: options.energy, sleep: options.sleep, soreness: options.soreness, restrictions: options.restrictions, schedule: options.schedule, equipment: options.equipment, timeAvailable: options.timeAvailable });
                }
                const stampedAt = new Date().toISOString();
                if (!isTemplates) onMarkSent(stampedAt);
                setOptions((current) => ({
                  ...current,
                  emphasis: "",
                  request: "",
                  ...(current.since ? { since: localDate(new Date(stampedAt)), sinceAt: stampedAt } : {}),
                }));
                toast.success("Coach brief copied — paste it into your AI chat");
                onOpenChange(false);
              } else {
                toast.error("Could not copy the brief. Use Preview exact text to select and copy it.");
              }
            }}
            className="bg-[var(--lime)] font-black text-[#11140d] hover:bg-[var(--lime)]/90"
          >
            <Copy /> {isTemplates ? "Copy template brief" : options.mode === "new" ? "Copy full context" : "Copy recent update"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function PlanPreviewExercise({ exercise, supersetLabel }: { exercise: WorkoutSession["exercises"][number]; supersetLabel?: string }) {
  const numbers = setDisplayNumbers(exercise.sets);
  return <section className="plan-preview-block">
    <h3>{supersetLabel && <span className="superset-badge mr-1.5">{supersetLabel}</span>}{exercise.name}</h3><p className="text-sm text-white/60">{countLabel(exercise.sets.length, "set")} · {exercise.restSec}s rest</p>
    <ol>{exercise.sets.map((set, index) => <li key={set.id}><span>{numbers[index].label}</span><strong>{formatLoad(set.loadType, set.plannedWeight, set.unit, set.weightMode)} × {set.plannedReps || "—"}{set.plannedRpe ? ` · RPE ${set.plannedRpe}` : set.plannedRir ? ` · RIR ${set.plannedRir}` : ""}{setTypeText(set) && ` · ${setTypeText(set)}`}</strong></li>)}</ol>
    {exercise.coachNotes && <CoachCue text={exercise.coachNotes} />}{exercise.notes && <p>{exercise.notes}</p>}
  </section>;
}

function SavedPlanPreview({ workout, active, onClose, onStart, onReschedule, onSaveTemplate, onQueueTemplate, onDeletePlan }: { workout: WorkoutSession | undefined; active: boolean; onClose: () => void; onStart: (id: string, options?: { preserveDate?: boolean }) => void; onReschedule: (id: string, date: string) => void; onSaveTemplate?: (id: string) => void; onQueueTemplate?: (id: string) => void; onDeletePlan?: (workout: WorkoutSession) => void }) {
  const today = useLocalDay();
  const [date, setDate] = useState(workout?.date ?? "");
  const [confirmTemplateOpen, setConfirmTemplateOpen] = useState(false);
  const titleRef = useRef<HTMLHeadingElement>(null);
  const dateInputRef = useRef<HTMLInputElement>(null);
  useEffect(() => { setDate(workout?.date ?? ""); }, [workout?.id, workout?.date]);
  const supersets = useMemo(() => workout ? supersetLabels(workout) : new Map<string, string>(), [workout]);
  const isFuture = Boolean(workout && !workout.isTemplate && workout.date > today);
  const isOverdue = Boolean(workout && !workout.isTemplate && workout.date < today);
  return <><Dialog open={Boolean(workout)} onOpenChange={(open) => { if (!open) onClose(); }}><DialogContent onOpenAutoFocus={(event) => { event.preventDefault(); titleRef.current?.focus(); }} className="plan-preview-dialog border-white/10 bg-[#151713] text-white">
    <DialogHeader><DialogTitle ref={titleRef} tabIndex={-1} className="pr-10 text-left break-words">{workout?.name}</DialogTitle><DialogDescription className="text-left text-white/60">{workout?.isTemplate ? "Saved workout template · Starting this template opens a fresh session and keeps the template in your library." : `Saved plan · ${workout ? formatDate(workout.date) : ""}. Previewing does not start or log anything.`}</DialogDescription></DialogHeader>
    {workout && !workout.isTemplate && <div className="flex min-w-0 flex-wrap items-end gap-2"><label className="min-w-0 flex-1 text-xs font-bold text-white/60">Planned date<Input ref={dateInputRef} type="date" value={date} onChange={(event) => setDate(event.target.value)} className="mt-1 min-w-0 w-full border-white/10 bg-black/20 text-base" /></label>{date !== workout.date && <Button type="button" variant="outline" disabled={!date} onClick={() => onReschedule(workout.id, date)} className="border-white/10 bg-transparent text-white">Save date</Button>}</div>}
    {workout?.coachNotes && <p className="coach-cue"><strong>Session coach cue</strong>{workout.coachNotes}</p>}
    <div className="plan-preview-body">{workout?.hyrox ? <section className="plan-preview-block"><h3>HYROX simulation</h3><p className="text-sm text-white/65">{workout.hyrox.segments.length} segments</p><ol>{workout.hyrox.segments.map((segment, index) => <li key={segment.id}><span>{index + 1}</span><strong>{segment.name}{segment.distanceM ? ` · ${segment.distanceM} m` : ""}{segment.reps ? ` · ${segment.reps} reps` : ""}</strong></li>)}</ol></section> : null}{workout && orderedWorkoutBlocks(workout).map((block) => block.type === "exercise" ? <PlanPreviewExercise key={block.exercise.id} exercise={block.exercise} supersetLabel={supersets.get(block.exercise.id)} /> : <section key={block.activity.id} className="plan-preview-block"><h3>{block.activity.name}</h3><p className="text-sm text-white/65">{[block.activity.activityType, block.activity.plannedDurationMin !== null ? `${formatMeasure(block.activity.plannedDurationMin)} min` : "", block.activity.plannedDistanceKm !== null ? `${formatMeasure(block.activity.plannedDistanceKm)} km` : "", block.activity.ruckLoad !== null ? `${block.activity.ruckLoad} ${block.activity.ruckLoadUnit} pack` : "", block.activity.efforts?.length ? `${block.activity.efforts.length} efforts` : "", block.activity.intensity].filter(Boolean).join(" · ")}</p>
      {block.activity.intervals && (block.activity.activityType === "run" ? <RunPlan text={block.activity.intervals} /> : <p>{block.activity.intervals}</p>)}<MobilityMoves moves={block.activity.mobilityMoves} className="my-2" />{block.activity.coachNotes && <CoachCue text={block.activity.coachNotes} />}{block.activity.notes && <p>{block.activity.notes}</p>}
    </section>)}{workout?.notes && <p className="text-sm text-white/65">{workout.notes}</p>}</div>
    <div className="plan-preview-actions">
      {isFuture && workout ? (
        <Button disabled={active} className="bg-[var(--lime)] font-black text-[#11140d]" onClick={() => { onClose(); onStart(workout.id, { preserveDate: false }); }}><Play /> Start today</Button>
      ) : isOverdue && workout ? (
        <>
          <Button disabled={active} className="bg-[var(--lime)] font-black text-[#11140d]" onClick={() => { onClose(); onStart(workout.id, { preserveDate: false }); }}><Play /> Perform today</Button>
          <Button variant="outline" disabled={active} onClick={() => { onClose(); onStart(workout.id, { preserveDate: true }); }}><Play /> Log for {formatDate(workout.date)}</Button>
        </>
      ) : (
        <Button disabled={active} className="bg-[var(--lime)] font-black text-[#11140d]" onClick={() => { if (workout) { onClose(); onStart(workout.id); } }}><Play /> Start workout</Button>
      )}
      <div className="plan-preview-secondary-row">
        {workout && canSerializeFitlogV3(workout) && <Button variant="outline" aria-label="Copy FITLOG" onClick={() => void copyWorkoutFitlog(workout)}><Copy className="size-4" /> Copy</Button>}
        {workout && !workout.isTemplate && onSaveTemplate && <Button variant="outline" aria-label="Save as template" onClick={() => setConfirmTemplateOpen(true)}><Save className="size-4" /> Template</Button>}
        {workout && workout.isTemplate && onQueueTemplate && <Button variant="outline" aria-label="Queue for Today" onClick={() => { onClose(); onQueueTemplate(workout.id); }}><Plus className="size-4" /> Today</Button>}
        {workout && !workout.isTemplate && onDeletePlan && <Button variant="outline" aria-label="Delete" className="border-white/10 text-[var(--destructive-text)] hover:bg-destructive/10 hover:text-[var(--destructive-text)]" onClick={() => { onClose(); onDeletePlan(workout); }}><Trash2 className="size-4" /> Delete</Button>}
      </div>
      {isFuture && workout && (
        <div className="plan-preview-secondary-row">
          <Button type="button" variant="outline" onClick={() => { if (date !== workout.date && date) onReschedule(workout.id, date); else dateInputRef.current?.focus(); }}>Reschedule</Button>
          <Button variant="outline" onClick={onClose}>Keep {formatDate(workout.date)}</Button>
        </div>
      )}
    </div>{active && <p className="text-sm text-white/60">Finish your current workout before starting another.</p>}
  </DialogContent></Dialog>
  <AlertDialog open={confirmTemplateOpen} onOpenChange={setConfirmTemplateOpen}>
    <AlertDialogContent className="border-white/10 bg-[#171916] text-white">
      <AlertDialogHeader>
        <AlertDialogTitle>Save this workout as a template?</AlertDialogTitle>
        <AlertDialogDescription className="text-white/60">Adds a reusable copy to Templates on Today.</AlertDialogDescription>
      </AlertDialogHeader>
      <AlertDialogFooter>
        <AlertDialogCancel className="border-white/10 bg-transparent text-white">Cancel</AlertDialogCancel>
        <AlertDialogAction onClick={() => { if (workout && onSaveTemplate) onSaveTemplate(workout.id); setConfirmTemplateOpen(false); }} className="bg-[var(--lime)] text-[#11140d] hover:bg-[var(--lime)]/90">Save template</AlertDialogAction>
      </AlertDialogFooter>
    </AlertDialogContent>
  </AlertDialog></>;
}

function SplitRotationDialog({
  open,
  onOpenChange,
  templates,
  state,
  onSave,
  demoActive = false,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  templates: WorkoutSession[];
  state: TrainingState;
  onSave: (templateIds: string[], lastCompletedTemplateId?: string | null) => void;
  demoActive?: boolean;
}) {
  const demoActiveRef = useRef(demoActive);
  useEffect(() => { demoActiveRef.current = demoActive; }, [demoActive]);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const wasOpenRef = useRef(false);
  useEffect(() => {
    if (open && !wasOpenRef.current) {
      setSelectedIds(activeSplitTemplates(state).map((item) => item.id));
    }
    wasOpenRef.current = open;
  }, [open, state]);
  const templateById = useMemo(() => new Map(templates.map((item) => [item.id, item])), [templates]);
  const available = templates.filter((item) => !selectedIds.includes(item.id));
  const move = (index: number, delta: -1 | 1) => {
    const target = index + delta;
    if (target < 0 || target >= selectedIds.length) return;
    const copy = [...selectedIds];
    const [moved] = copy.splice(index, 1);
    copy.splice(target, 0, moved!);
    setSelectedIds(copy);
  };
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[85dvh] overflow-y-auto border-white/10 bg-[#151713] text-white sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Split rotation</DialogTitle>
          <DialogDescription className="text-white/60">
            Order your saved templates into a repeating split. Finishing a split workout automatically lines up the next day on Today.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          {selectedIds.length > 0 ? (
            <div className="space-y-2">
              {selectedIds.map((id, index) => {
                const tpl = templateById.get(id);
                if (!tpl) return null;
                return (
                  <div key={id} className="flex items-center justify-between gap-2 rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2">
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-bold text-white">Day {index + 1} · {tpl.name}</p>
                    </div>
                    <div className="flex shrink-0 items-center gap-1">
                      <Button type="button" size="icon" variant="ghost" disabled={index === 0} aria-label={`Move ${tpl.name} up`} onClick={() => move(index, -1)} className="min-h-11 min-w-11 text-white/70 hover:bg-white/8 hover:text-white"><ArrowUp className="size-4" /></Button>
                      <Button type="button" size="icon" variant="ghost" disabled={index === selectedIds.length - 1} aria-label={`Move ${tpl.name} down`} onClick={() => move(index, 1)} className="min-h-11 min-w-11 text-white/70 hover:bg-white/8 hover:text-white"><ArrowDown className="size-4" /></Button>
                      <Button type="button" size="icon" variant="ghost" aria-label={`Remove ${tpl.name} from split`} onClick={() => setSelectedIds((ids) => ids.filter((item) => item !== id))} className="min-h-11 min-w-11 text-white/70 hover:bg-destructive/15 hover:text-[var(--destructive-text)]"><X className="size-4" /></Button>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <p className="text-sm text-white/60">No templates in your split rotation yet. Add one below.</p>
          )}
          {available.length > 0 && (
            <div className="space-y-2">
              <p className="text-xs font-bold uppercase tracking-[0.1em] text-white/55">Add template to rotation</p>
              <div className="flex flex-wrap gap-2">
                {available.map((tpl) => (
                  <Button
                    key={tpl.id}
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => setSelectedIds((ids) => [...ids, tpl.id])}
                    className="min-h-11 border-white/10 bg-white/[0.025] text-white hover:bg-white/8"
                  >
                    <Plus className="size-3.5" /> {tpl.name}
                  </Button>
                ))}
              </div>
            </div>
          )}
        </div>
        <DialogFooter className="gap-2">
          {selectedIds.length > 0 && (
            <Button type="button" variant="ghost" onClick={() => {
              const wasDemo = demoActiveRef.current;
              const prevIds = state.settings.splitRotation?.templateIds ?? [];
              const prevLast = state.settings.splitRotation?.lastCompletedTemplateId ?? null;
              onSave([], null);
              onOpenChange(false);
              if (prevIds.length > 0) {
                const toastId = toast("Split rotation cleared", { action: { label: "Undo", onClick: () => { toast.dismiss(toastId); if (demoActiveRef.current !== wasDemo) return; onSave(prevIds, prevLast); } } });
              }
            }} className="text-[var(--destructive-text)] hover:bg-destructive/10">
              Clear rotation
            </Button>
          )}
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
          <Button type="button" className="bg-[var(--lime)] font-black text-[#11140d]" onClick={() => { onSave(selectedIds); onOpenChange(false); }}>
            Save rotation
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function safeBackupSnooze() {
  try { return localStorage.getItem("coach-loop-backup-nudge-until"); } catch { return null; }
}

export function TodayView({
  existingWorkoutRequest,
  onExistingWorkoutOpened,
  state,
  onStartBlank,
  onQuickCardio,
  onHyrox,
  onImport,
  onImportTemplates,
  onCoach,
  onResume,
  onToggleQuickLog,
  onSaveContext,
  onUpdateSettings,
  onStartPlan,
  onSaveTemplate,
  onQueueTemplate,
  onUpdateSplitRotation,
  onSkipSplitDay,
  onDeleteTemplate,
  onDeletePlan,
  onReschedulePlan,
  onSkipPlan,
  onHistory,
  onBodyweightLog,
  onTrainingCalendar,
  onOpenBackup,
  onSnoozeBackup,
  onRemoveStarter,
  onUndoBlank,
  onDismissCoachingPrompt,
  onOpenCoachingPreferences,
  onDismissFirstNote,
  syncStatus,
  updateReady = false,
  onOpenUpdate,
  demoActive = false,
  committing = false,
}: {
  existingWorkoutRequest?: string | null;
  onExistingWorkoutOpened?: () => void;
  state: TrainingState;
  onHyrox: () => void;
  onStartBlank: () => void;
  onQuickCardio: (type: CardioEntry["activityType"]) => void;
  onToggleQuickLog?: (type: QuickLogActivityType) => void;
  onSaveContext?: (entry: TrainingContextEntry) => void;
  onUpdateSettings?: (update: (settings: AppSettings) => AppSettings) => void;
  onImport: () => void;
  onImportTemplates?: () => void;
  onCoach: () => void;
  onResume: () => void;
  onStartPlan: (id: string, options?: { preserveDate?: boolean }) => void;
  onSaveTemplate?: (id: string) => void;
  onQueueTemplate?: (id: string) => void;
  onUpdateSplitRotation?: (templateIds: string[], lastCompletedTemplateId?: string | null) => void;
  onSkipSplitDay?: () => void;
  onDeleteTemplate?: (id: string) => void;
  onDeletePlan?: (id: string) => void;
  onReschedulePlan: (id: string, date: string) => void;
  onSkipPlan: (id: string) => void;
  onHistory: () => void;
  onBodyweightLog: () => void;
  onTrainingCalendar: () => void;
  onEditGoals?: () => void;
  onOpenBackup?: () => void;
  onSnoozeBackup?: (until: string) => void;
  onRemoveStarter?: () => void;
  onUndoBlank?: () => void;
  onDismissCoachingPrompt?: () => void;
  onOpenCoachingPreferences?: () => void;
  onDismissFirstNote?: () => void;
  syncStatus: SyncStatus;
  updateReady?: boolean;
  onOpenUpdate?: () => void;
  demoActive?: boolean;
  committing?: boolean;
}) {
  const [previewId, setPreviewId] = useState<string | null>(null);
  const [splitDialogOpen, setSplitDialogOpen] = useState(false);
  const [pendingTemplateDelete, setPendingTemplateDelete] = useState<{ id: string; name: string } | null>(null);
  const [pendingPlanDelete, setPendingPlanDelete] = useState<{ id: string; name: string } | null>(null);
  const [overduePrompt, setOverduePrompt] = useState<WorkoutSession | null>(null);
  useEffect(() => {
    if (!existingWorkoutRequest || !state.workouts.some(workout => workout.id === existingWorkoutRequest && workout.status === "planned")) return;
    setPreviewId(existingWorkoutRequest);
    onExistingWorkoutOpened?.();
  }, [existingWorkoutRequest, onExistingWorkoutOpened, state.workouts]);
  const [dismissedNudge, setDismissedNudge] = useState<string | null>(() => typeof window === "undefined" ? null : safeNudge());
  const [localBackupSnoozedUntil, setLocalBackupSnoozedUntil] = useState<string | null>(() => typeof window === "undefined" ? null : safeBackupSnooze());
  const backupSnoozedUntil = state.settings.backupReminderSnoozedUntil ?? localBackupSnoozedUntil;
  const active = selectedActiveWorkout(state);
  const nextActiveBlock = active ? nextOpenBlock(active) : undefined;
  const nextActiveLabel = nextActiveBlock?.type === "exercise" ? nextActiveBlock.exercise.name : nextActiveBlock?.activity.name;
  const planned = [...state.workouts]
    .filter((workout) => workout.status === "planned" && !workout.isTemplate)
    .sort((a, b) => a.date.localeCompare(b.date) || a.createdAt.localeCompare(b.createdAt));
  const templates = [...state.workouts]
    .filter((workout) => workout.status === "planned" && workout.isTemplate === true)
    .sort((a, b) => (b.updatedAt ?? b.createdAt).localeCompare(a.updatedAt ?? a.createdAt));
  const nextSplit = useMemo(() => nextSplitTemplate(state), [state]);
  const today = useLocalDay();
  const backupReminder = useMemo(() => backupReminderState(state, today), [state, today]);
  const todayEntries = state.workouts.filter((workout) => workout.date === today && workout.status === "completed");
  const streak = trainingWeekStreak(state, today);
  const [streakOpen, setStreakOpen] = useState(false);
  // [V152-1: TODAY-STATE] Explicit Today state derivation (active -> scheduled today -> post-workout -> idle/split)
  const todayScheduled = !active ? planned.find((w) => w.date === today) ?? null : null;
  const otherPlanned = todayScheduled ? planned.filter((w) => w.id !== todayScheduled.id) : planned;
  const todayCompleted = sortCompletedWorkoutsNewestFirst(todayEntries);
  const todayCompletedCount = todayCompleted.length;
  const latestTodayCompleted = latestCompletedWorkout(todayCompleted);
  const activeProgress = useMemo(() => {
    if (!active) return null;
    if (active.hyrox) {
      const total = active.hyrox.segments.length;
      const done = active.hyrox.segments.filter((s) => s.splitMs !== null).length;
      return { done, total, percent: total > 0 ? Math.min(100, Math.round((done / total) * 100)) : 0 };
    }
    const workingSets = active.exercises.flatMap((ex) => ex.sets.filter((s) => !s.warmup));
    const doneSets = workingSets.filter((s) => s.completed || s.skipped).length;
    const doneCardio = active.cardio.filter((c) => c.completed || c.skipped).length;
    const total = workingSets.length + active.cardio.length;
    const done = doneSets + doneCardio;
    return { done, total, percent: total > 0 ? Math.min(100, Math.round((done / total) * 100)) : 0 };
  }, [active]);
  const weekStartDate = (() => {
    const d = new Date(`${today}T12:00:00`);
    d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
    return localDate(d);
  })();
  const completedSorted = sortCompletedWorkoutsNewestFirst(state.workouts, today);
  const weekCompletedCount = completedSorted.filter((w) => w.date >= weekStartDate).length;
  const upcomingEvents = state.scheduleContext.events.filter((event) => !event.deletedAt && event.date >= today && event.label.trim()).sort((a, b) => a.date.localeCompare(b.date)).slice(0, 3);
  const upcomingRetests = pendingRetests(state.benchmarks ?? [], today).slice(0, 1);
  const visibleEvents = upcomingEvents.slice(0, upcomingRetests.length ? 2 : 3);
  const primaryEvent = !active && state.workouts.length > 0 ? (visibleEvents[0] ?? null) : null;
  const contextEvents = primaryEvent ? visibleEvents.slice(1) : visibleEvents;
  const unit = state.settings.defaultUnit;
  const bwTrend = useMemo(
    () => bodyweightTrendSeries(state.bodyweightEntries.filter((entry) => entry.date <= today), unit),
    [state.bodyweightEntries, today, unit],
  );
  const latestBwPoint = bwTrend.points.at(-1) ?? null;
  const latestWeightDate = state.bodyweightEntries.filter((entry) => entry.date <= today).map((entry) => entry.date).sort().at(-1);
  const weightAge = latestWeightDate ? Math.round((Date.parse(`${today}T12:00:00Z`) - Date.parse(`${latestWeightDate}T12:00:00Z`)) / 86400000) : Infinity;
  const nudgeKey = `${today}:${latestWeightDate ?? "none"}`;

  return (
    <div className="page-stack today-stack">
      <SavedPlanPreview workout={state.workouts.find((item) => item.id === previewId && item.status === "planned")} active={Boolean(active)} onClose={() => setPreviewId(null)} onStart={onStartPlan} onReschedule={onReschedulePlan} onSaveTemplate={onSaveTemplate} onQueueTemplate={onQueueTemplate} onDeletePlan={onDeletePlan ? (w) => setPendingPlanDelete({ id: w.id, name: w.name }) : undefined} />
      {onUpdateSplitRotation && <SplitRotationDialog open={splitDialogOpen} onOpenChange={setSplitDialogOpen} templates={templates} state={state} onSave={onUpdateSplitRotation} demoActive={demoActive} />}
      {onUpdateSettings && <StreakGoalDialog open={streakOpen} {...streak} onOpenChange={setStreakOpen} onChoose={(days) => onUpdateSettings((settings) => withStreakGoal(settings, days, today))} onOpenCalendar={() => { setStreakOpen(false); onTrainingCalendar?.(); }} />}
      <section className="topline">
        <div className="min-w-0">
          <h1 className="today-date">{new Intl.DateTimeFormat(undefined, { weekday: "long", month: "long", day: "numeric" }).format(new Date())}</h1>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          {!active && state.workouts.length > 0 && (
            <button
              type="button"
              className="today-streak-link min-h-11 min-w-11"
              onClick={() => onUpdateSettings ? setStreakOpen(true) : onTrainingCalendar?.()}
              aria-haspopup={onUpdateSettings ? "dialog" : undefined}
              aria-label={`${streak.weeks}-week training streak, ${streak.daysThisWeek} of ${streak.targetDays} days this week (Mon–Sun). ${onUpdateSettings ? "Change weekly goal or open training calendar." : "Open training calendar."}`}
            >
              {streak.weeks >= 1 && (
                <>
                  <Flame className="size-3.5 text-amber-400" aria-hidden="true" />
                  <span className="font-bold text-[var(--lime)] tabular-nums">{streak.weeks}w</span>
                  <span className="text-white/45">·</span>
                </>
              )}
              <span className="tabular-nums text-white/80">{streak.daysThisWeek}/{streak.targetDays}d</span>
            </button>
          )}
          {updateReady ? (
            <button
              type="button"
              onClick={onOpenUpdate}
              className="today-version-update"
              aria-label={`Installed app version ${APP_RELEASE} — update available`}
              title="New update available — open Settings"
            >
              <span className="today-version-dot" aria-hidden="true" />
              <span>{APP_RELEASE}</span>
              <span className="today-version-tag">Update</span>
            </button>
          ) : null}
          {(syncStatus === "offline" || syncStatus === "error") && <span className="data-pill sync-exception"><CloudOff />{syncCopy[syncStatus]}</span>}
        </div>
      </section>

      {blankStartReversible(state) && <section className="starter-guide" aria-label="Your first workout"><h2>Your first workout</h2><ol><li>Add an exercise, like Bench Press.</li><li>Type your weight and reps, then tap ✓.</li><li>Tap <strong>Finish workout</strong> when you’re done.</li></ol><div className="first-steps-actions"><Button type="button" disabled={committing} onClick={() => onStartBlank()}>Start my first workout</Button><Button type="button" variant="ghost" onClick={onUndoBlank}>Back</Button></div></section>}

      {!active && state.workouts.some(workout => workout.starterSeed && workout.status === "planned") && !state.workouts.some(workout => workout.status === "completed") && <section className="starter-guide"><p className="text-sm font-extrabold text-white">Sample plan</p><p>Preview, start, tap sets to log, and finish when done.</p></section>}

      {!demoActive && starterRemovable(state) && <section className="starter-guide"><p className="mb-2 text-sm text-white/60">Remove starter plan to start from blank.</p><AlertDialog><AlertDialogTrigger asChild><Button type="button" variant="ghost" className="starter-remove">Remove starter</Button></AlertDialogTrigger><AlertDialogContent className="border-white/10 bg-[#171916] text-white"><AlertDialogHeader><AlertDialogTitle>Remove starter setup?</AlertDialogTitle><AlertDialogDescription className="text-white/60">{starterRemovalDescription(state)}</AlertDialogDescription></AlertDialogHeader><AlertDialogFooter><AlertDialogCancel className="border-white/10 bg-transparent text-white">Keep starter</AlertDialogCancel><AlertDialogAction onClick={onRemoveStarter}>Remove starter</AlertDialogAction></AlertDialogFooter></AlertDialogContent></AlertDialog></section>}

      {!active && !blankStartReversible(state) && coachingPromptVisible(state) && <section className="starter-guide"><p>{state.settings.welcomeChoice === "blank" ? "Add coaching preferences in Settings to include them in AI briefs." : "Update your starter coach profile before asking an AI."}</p><div className="first-steps-actions"><Button type="button" variant="outline" onClick={onOpenCoachingPreferences}>Set coaching preferences</Button><Button type="button" variant="ghost" onClick={onDismissCoachingPrompt}>Not now</Button></div></section>}

      {state.settings.firstWorkoutNote === "show" && <FirstWorkoutNote onDismiss={onDismissFirstNote} />}

      {!active && state.workouts.length > 0 && (contextEvents.length > 0 || upcomingRetests.length > 0) && <div className="today-context-list">{contextEvents.map((event) => { const days = Math.round((Date.parse(`${event.date}T12:00:00Z`) - Date.parse(`${today}T12:00:00Z`)) / 86400000); return <p key={event.id} className="today-context-line">{days === 0 ? "Today" : `${days} day${days === 1 ? "" : "s"} until`} · {event.label}</p>; })}{upcomingRetests.map(({ item, due }) => { const days = Math.round((Date.parse(`${due}T12:00:00Z`) - Date.parse(`${today}T12:00:00Z`)) / 86400000); return <p key={item.id} className="today-context-line">{days <= 0 ? "Re-test due" : `${days} day${days === 1 ? "" : "s"} until re-test`} · {item.name}</p>; })}</div>}

      {/* [V152-1: TODAY-STATE] State 2: Scheduled Today hero card above Split Rotation */}
      {!active && todayScheduled && (() => {
        const exerciseSets = todayScheduled.exercises.reduce((sum, item) => sum + item.sets.length, 0);
        const blockNames = [...todayScheduled.exercises.map((e) => e.name), ...todayScheduled.cardio.map((c) => c.name)].slice(0, 3);
        return (
          <section className="plan-card today-hero-card" data-v152="today-hero" aria-label="Scheduled workout for today">
            <div className="flex items-center justify-between gap-2">
              <span className="rounded-full bg-[var(--lime)]/15 px-2.5 py-0.5 text-[11px] font-extrabold uppercase tracking-wider text-[var(--lime)]">
                Scheduled today
              </span>
              <span className="text-xs font-semibold text-white/60 tabular-nums">
                {countLabel(todayScheduled.exercises.length + todayScheduled.cardio.length, "block")} · {countLabel(exerciseSets, "set")}
              </span>
            </div>
            <h2 className="mt-2 text-lg font-black tracking-[-0.03em] text-white sm:text-xl">{todayScheduled.name}</h2>
            {blockNames.length > 0 && (
              <p className="mt-1 truncate text-xs text-white/65">{blockNames.join(" · ")}</p>
            )}
            {nextSplit && todayScheduled.templateId !== nextSplit.template.id && (
              <p className="mt-1.5 text-xs text-white/60">Scheduled today · takes priority over your next split day ({nextSplit.template.name}).</p>
            )}
            <div className="plan-card-actions mt-3 flex-wrap">
              <Button
                size="sm"
                variant="default"
                data-primary-start="true"
                disabled={committing}
                aria-label={`Start ${todayScheduled.name}`}
                onClick={() => onStartPlan(todayScheduled.id)}
                className="plan-card-start min-h-11 w-full bg-[var(--lime)] px-4 font-black text-[#11140d] hover:bg-[var(--lime)]/90"
              ><Play /> Start workout</Button>
              <Button size="sm" variant="outline" onClick={() => setPreviewId(todayScheduled.id)} className="plan-card-preview min-h-11 border-white/12 bg-black/25 px-3 text-white hover:bg-white/8">Preview</Button>
              <Button size="sm" variant="ghost" aria-label={`Skip ${todayScheduled.name}`} onClick={() => onSkipPlan(todayScheduled.id)} className="min-h-11 px-2.5 text-xs text-white/70 hover:bg-white/7 hover:text-white">Skip</Button>
              {onDeletePlan && <Button size="icon-sm" variant="ghost" aria-label={`Delete ${todayScheduled.name}`} onClick={() => setPendingPlanDelete({ id: todayScheduled.id, name: todayScheduled.name })} className="min-h-11 min-w-11 text-white/70 hover:bg-destructive/15 hover:text-[var(--destructive-text)]"><Trash2 /></Button>}
            </div>
          </section>
        );
      })()}

      {/* [V152-1: TODAY-STATE] State 3: Post-workout Logged Today strip (keeps two-a-day options reachable) */}
      {!active && !todayScheduled && todayCompletedCount > 0 && latestTodayCompleted && (
        <section className="today-done-strip" data-v152="today-done-strip" aria-label="Completed today">
          <div className="min-w-0">
            <span className="text-[11px] font-extrabold uppercase tracking-wider text-[var(--lime)]">
              ✓ Logged today{todayCompletedCount > 1 ? ` (${todayCompletedCount})` : ""}
            </span>
            <p className="truncate text-sm font-bold text-white">{workoutDisplayTitle(latestTodayCompleted)}</p>
          </div>
          <Button type="button" size="sm" variant="outline" onClick={onHistory} className="min-h-10 shrink-0 border-white/15 bg-black/25 text-xs font-bold text-white">
            View
          </Button>
        </section>
      )}

      {!active && !todayScheduled && todayCompletedCount > 0 && (state.settings.welcomeChoice || state.workouts.length > 0 || state.goals.some(goal => goal.trim()) || state.coachProfile.trim()) && (
        <section className="today-two-a-day" data-v154="two-a-day-primary" aria-label="Log another session">
          <div className="section-heading">
            <div>
              <h2>Log another session</h2>
            </div>
          </div>
          <div className="mb-3 flex flex-wrap gap-2">
            <Button type="button" onClick={onStartBlank} disabled={committing} className="min-h-11 flex-1 bg-[var(--lime)] font-black text-[#11140d] hover:bg-[var(--lime)]/90">
              <Plus /> Start blank session
            </Button>
          </div>
          <QuickLogButtons settings={state.settings} workouts={state.workouts} disabled={Boolean(active) || committing} onChoose={onQuickCardio} onTogglePin={onToggleQuickLog} onHyrox={onHyrox} />
        </section>
      )}

      {!active && nextSplit && (
        <section className={`split-next-card ${todayScheduled || todayCompletedCount > 0 ? "today-split-secondary" : "is-hero"}`} aria-label="Next workout in split rotation">
          <p className="eyebrow">Split rotation · Day {nextSplit.index + 1} of {nextSplit.total}</p>
          <div className="mt-1 flex items-start justify-between gap-2">
            <div className="min-w-0 flex-1">
              <h2 className="truncate text-base font-black tracking-[-0.03em] text-white sm:text-lg">{nextSplit.template.name}</h2>
              <p className="mt-0.5 text-xs text-white/60">
                {countLabel(nextSplit.template.exercises.length + nextSplit.template.cardio.length, "block")} · {countLabel(nextSplit.template.exercises.reduce((sum, item) => sum + item.sets.length, 0), "set")}
              </p>
            </div>
            <div className="flex shrink-0 items-center gap-1">
              <Button type="button" size="sm" variant="ghost" onClick={() => setPreviewId(nextSplit.template.id)} className="min-h-11 px-2 text-xs font-semibold text-white/65 hover:bg-white/8 hover:text-white">
                Preview
              </Button>
              {onUpdateSplitRotation && (
                <Button type="button" size="sm" variant="ghost" onClick={() => setSplitDialogOpen(true)} className="min-h-11 px-2 text-xs font-semibold text-white/65 hover:bg-white/8 hover:text-white">
                  Edit
                </Button>
              )}
            </div>
          </div>
          <div className="split-next-actions">
            {(() => {
              const hasPrimaryAbove = Boolean(todayScheduled) || todayCompletedCount > 0;
              return (
                <Button
                  type="button"
                  size="sm"
                  variant={hasPrimaryAbove ? "outline" : "default"}
                  data-primary-start={hasPrimaryAbove ? undefined : "true"}
                  disabled={committing}
                  onClick={() => onStartPlan(nextSplit.template.id)}
                  className={hasPrimaryAbove
                    ? "min-h-11 flex-1 border-white/15 bg-white/[0.03] font-semibold text-white hover:bg-white/8 sm:flex-none"
                    : "min-h-11 flex-1 bg-[var(--lime)] font-black text-[#11140d] hover:bg-[var(--lime)]/90 sm:flex-none"}
                >
                  <Play /> Start
                </Button>
              );
            })()}
            {onSkipSplitDay && nextSplit.total > 1 && (
              <Button type="button" size="sm" variant="ghost" disabled={committing} onClick={onSkipSplitDay} className="min-h-11 text-white/70 hover:bg-white/8 hover:text-white">
                Next day
              </Button>
            )}
          </div>
        </section>
      )}

      {/* [V152-1: TODAY-STATE] State 1: Active workout with live progress bar */}
      {active && (
        <button type="button" onClick={onResume} className="active-workout-card group">
          <div className="flex min-w-0 flex-1 items-start gap-4">
            <span className="pulse-dot mt-1.5 shrink-0" />
            <div className="min-w-0 flex-1 text-left">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs font-bold uppercase tracking-[0.13em] text-[var(--lime)]/75">Workout in progress</p>
                {activeProgress && activeProgress.total > 0 && (
                  <span className="text-xs font-bold tabular-nums text-white/75">
                    {activeProgress.done}/{activeProgress.total} done
                  </span>
                )}
              </div>
              <h2 className="mt-1.5 truncate text-xl font-black tracking-[-0.035em] text-white">{active.name}</h2>
              <p className="mt-1 truncate text-xs font-medium text-white/55">{nextActiveLabel ? `Next: ${nextActiveLabel}` : "All logged items complete"}</p>
              {activeProgress && activeProgress.total > 0 && (
                <div className="active-progress-track mt-2.5" aria-hidden="true">
                  <div className="active-progress-fill" style={{ width: `${activeProgress.percent}%` }} />
                </div>
              )}
            </div>
          </div>
          <span className="shrink-0 rounded-xl bg-[var(--lime)] px-4 py-2 text-sm font-black text-[#11140d] transition group-hover:scale-[1.02]">Resume</span>
        </button>
      )}

      {!active && otherPlanned.length > 0 && (
        <section>
          <div className="section-heading">
            <div>
              <p className="eyebrow">Saved for later</p>
              <h2>Planned workouts</h2>
            </div>
            <Badge variant="outline" className="border-white/10 text-white/60">{otherPlanned.length}</Badge>
          </div>
          {otherPlanned.length > 1 ? <PlannedAccordion workouts={otherPlanned} today={today} committing={committing} onStart={(workout) => workout.date < today ? setOverduePrompt(workout) : onStartPlan(workout.id)} onPreview={setPreviewId} onSkip={onSkipPlan} onDelete={onDeletePlan ? (workout) => setPendingPlanDelete({ id: workout.id, name: workout.name }) : undefined} /> : <div className="space-y-2">
            {otherPlanned.map((workout) => {
                const exerciseSets = workout.exercises.reduce((sum, item) => sum + item.sets.length, 0);
                const isFuture = !workout.isTemplate && workout.date > today;
                const isOverdue = !workout.isTemplate && workout.date < today;
                const timing = isOverdue ? "Overdue" : workout.date === today ? "Today" : formatDate(workout.date);
                return (
                  <article key={workout.id} className="plan-card">
                    <div className="plan-card-main min-w-0 flex-1">
                      <div className="plan-card-title-row">
                        <h3 className="text-[0.95rem] font-extrabold leading-snug tracking-[-0.02em] text-white">{workout.name}</h3>
                        <div className="flex shrink-0 items-center gap-1.5">
                          {workout.starterSeed && <Badge variant="outline" className="border-white/15 text-white/75">Starter</Badge>}
                          <Badge className="border-sky-300/15 bg-sky-300/8 text-sky-200/85">{timing}</Badge>
                        </div>
                      </div>
                      <p className="mt-1 text-xs text-white/70">{countLabel(workout.exercises.length + workout.cardio.length, "block")} · {countLabel(exerciseSets, "set")}</p>
                    </div>
                    <div className="plan-card-actions">
                      {!isFuture && (
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={committing}
                          onClick={() => isOverdue ? setOverduePrompt(workout) : onStartPlan(workout.id)}
                          className="plan-card-start min-h-11 border-white/15 bg-white/[0.03] px-3.5 font-semibold text-white hover:bg-white/8"
                        ><Play /> Start</Button>
                      )}
                      <Button size="sm" variant="outline" onClick={() => setPreviewId(workout.id)} className="plan-card-preview min-h-11 border-white/12 bg-white/[0.03] px-3 text-white hover:bg-white/8">Preview</Button>
                      <Button size="sm" variant="ghost" aria-label={`Skip ${workout.name}`} onClick={() => onSkipPlan(workout.id)} className="min-h-11 px-2.5 text-xs text-white/70 hover:bg-white/7 hover:text-white">Skip</Button>
                      {onDeletePlan && <Button size="icon-sm" variant="ghost" aria-label={`Delete ${workout.name}`} onClick={() => setPendingPlanDelete({ id: workout.id, name: workout.name })} className="min-h-11 min-w-11 text-white/70 hover:bg-destructive/15 hover:text-[var(--destructive-text)]"><Trash2 /></Button>}
                    </div>
                  </article>
                );
              })}
          </div>}
        </section>
      )}

      {!active && planned.length > 0 && (
        <>
          <AlertDialog open={Boolean(overduePrompt)} onOpenChange={(open) => { if (!open) setOverduePrompt(null); }}>
            <AlertDialogContent className="border-white/10 bg-[#171916] text-white">
              <AlertDialogHeader>
                <AlertDialogTitle>Start overdue workout “{overduePrompt?.name}”?</AlertDialogTitle>
                <AlertDialogDescription className="text-white/60">
                  Choose whether to log it for its original planned date ({overduePrompt ? formatDate(overduePrompt.date) : ""}) or perform it today.
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter className="flex-wrap gap-2">
                <AlertDialogCancel className="min-h-11 border-white/10 bg-transparent text-white">Cancel</AlertDialogCancel>
                <Button type="button" variant="outline" onClick={() => { if (overduePrompt) onStartPlan(overduePrompt.id, { preserveDate: true }); setOverduePrompt(null); }} className="min-h-11 border-white/15 bg-white/[0.03] text-white">
                  Log for {overduePrompt ? formatDate(overduePrompt.date) : ""}
                </Button>
                <AlertDialogAction onClick={() => { if (overduePrompt) onStartPlan(overduePrompt.id, { preserveDate: false }); setOverduePrompt(null); }} className="min-h-11 bg-[var(--lime)] font-black text-[#11140d] hover:bg-[var(--lime)]/90">
                  Perform today
                </AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
          <AlertDialog open={Boolean(pendingPlanDelete)} onOpenChange={(open) => { if (!open) setPendingPlanDelete(null); }}>
            <AlertDialogContent className="border-white/10 bg-[#171916] text-white">
              <AlertDialogHeader>
                <AlertDialogTitle>Delete planned workout “{pendingPlanDelete?.name}”?</AlertDialogTitle>
                <AlertDialogDescription className="text-white/60">Remove from your planned queue. This does not add a skipped entry to History.</AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel className="border-white/10 bg-transparent text-white">Keep plan</AlertDialogCancel>
                <AlertDialogAction variant="destructive" className="min-h-11" onClick={() => { if (pendingPlanDelete && onDeletePlan) onDeletePlan(pendingPlanDelete.id); setPendingPlanDelete(null); }}>Delete plan</AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        </>
      )}

      {active ? <div className="active-secondary-actions"><button type="button" onClick={onImport}>Import a plan</button><button type="button" onClick={onCoach}>Ask your AI chat</button></div> : !welcomePending(state) && <section className="action-grid">
        <button type="button" className="primary-action" onClick={onImport}>
          <span className="action-icon"><Clipboard /></span>
          <span>
            <strong>Import workout</strong>
            <small>Paste your AI chat’s FITLOG plan</small>
          </span>
          <CirclePlus className="ml-auto size-5 opacity-50" />
        </button>
        <button type="button" className="secondary-action" onClick={onCoach}>
          <span className="action-icon"><Bot /></span>
          <span>
            <strong>Ask your AI chat</strong>
            <small>Copy recent training and goals</small>
          </span>
        </button>
        <button type="button" className="secondary-action" disabled={committing} onClick={() => onStartBlank()}>
          <span className="action-icon"><Dumbbell /></span>
          <span>
            <strong>Blank workout</strong>
            <small>Build as you train</small>
          </span>
        </button>
      </section>}

      {!active && !demoActive && backupReminder && !isBackupNudgeSnoozed(backupSnoozedUntil, today) && onOpenBackup ? (
        <div className="today-bodyweight-nudge today-backup-nudge">
          <button type="button" onClick={onOpenBackup}>
            {backupReminder.daysSinceBackup !== null
              ? `Last backup was ${backupReminder.daysSinceBackup} days ago (${countLabel(backupReminder.sessionsSinceBackup, "new session")}) — save a copy?`
              : `${countLabel(backupReminder.sessionsSinceBackup, "logged session")} without a backup yet — save a copy?`}
          </button>
          <button
            type="button"
            aria-label="Dismiss backup reminder"
            onClick={() => {
              const until = nextBackupSnoozeDate(today);
              try { localStorage.setItem("coach-loop-backup-nudge-until", until); } catch { /* Optional preference. */ }
              setLocalBackupSnoozedUntil(until);
              onSnoozeBackup?.(until);
            }}
          >
            <X size={16} />
          </button>
        </div>
      ) : !active && !demoActive && latestWeightDate && weightAge >= 7 && dismissedNudge !== nudgeKey ? (
        <div className="today-bodyweight-nudge">
          <button type="button" onClick={onBodyweightLog}>Haven’t logged bodyweight in a while — log now?</button>
          <button type="button" aria-label="Dismiss bodyweight reminder" onClick={() => { try { localStorage.setItem("coach-loop-bodyweight-nudge", nudgeKey); } catch { /* Optional preference. */ } setDismissedNudge(nudgeKey); }}><X size={16} /></button>
        </div>
      ) : null}

      {!active && !(!todayScheduled && todayCompletedCount > 0) && (state.settings.welcomeChoice || state.workouts.length > 0 || state.goals.some(goal => goal.trim()) || state.coachProfile.trim()) && <section>
        <div className="section-heading">
          <div>
            <h2>Quick log</h2>
          </div>
        </div>
        <QuickLogButtons settings={state.settings} workouts={state.workouts} disabled={Boolean(active) || committing} onChoose={onQuickCardio} onTogglePin={onToggleQuickLog} onHyrox={onHyrox} />
        {state.settings.quickLogActivities?.join() === STARTER_QUICK_LOG_ACTIVITIES.join() && <p className="mt-2 text-sm text-white/60">More activities are in All sports or Settings.</p>}
      </section>}

      {!active && state.workouts.length > 0 && (() => {
        const completedDates = new Set(completedSorted.map((w) => w.date));
        const weekLetters = ["M", "T", "W", "T", "F", "S", "S"];
        const weekDots = weekLetters.map((label, offset) => {
          const d = new Date(`${weekStartDate}T12:00:00`);
          d.setDate(d.getDate() + offset);
          const dateKey = localDate(d);
          return { label, dateKey, done: completedDates.has(dateKey), isToday: dateKey === today };
        });
        return (
          <button
            type="button"
            data-v157="weekly-summary-card"
            onClick={onTrainingCalendar}
            className="flex min-h-11 w-full flex-col gap-3 rounded-2xl border border-white/10 bg-[#171916] px-4 py-3.5 text-left transition hover:border-white/20"
          >
            <div className="flex w-full items-center justify-between gap-3">
              <div>
                <span className="text-sm font-black tracking-[-0.02em] text-white">This week</span>
                <span className="ml-2 text-xs font-semibold text-white/55">Mon–Sun</span>
              </div>
              <span className="shrink-0 text-xs font-bold text-[var(--lime)] tabular-nums">
                {streak.daysThisWeek}/{streak.targetDays} goal · {weekCompletedCount} {weekCompletedCount === 1 ? "session" : "sessions"}
              </span>
            </div>
            <div className="grid w-full grid-cols-7 gap-2" role="group" aria-label="Training days this week">
              {weekDots.map((dot) => (
                <span
                  key={dot.dateKey}
                  aria-label={`${dot.dateKey}${dot.done ? " trained" : ""}`}
                  className={`inline-flex h-9 items-center justify-center rounded-xl border text-xs font-extrabold transition ${
                    dot.done
                      ? "border-[var(--lime)] bg-[var(--lime)] text-[#11140d]"
                      : dot.isToday
                        ? "border-[var(--lime)]/45 bg-white/[0.04] text-white"
                        : "border-white/10 bg-black/20 text-white/45"
                  }`}
                >
                  {dot.label}
                </span>
              ))}
            </div>
          </button>
        );
      })()}

      {!active && state.workouts.length > 0 && (latestBwPoint || primaryEvent) && (
        <div
          data-v161="today-snapshot-grid"
          className={`grid gap-2.5 ${latestBwPoint && primaryEvent ? "grid-cols-2" : "grid-cols-1"}`}
        >
          {latestBwPoint && (
            <button
              type="button"
              onClick={onBodyweightLog}
              className="flex min-h-11 flex-col items-start rounded-2xl border border-white/10 bg-[#171916] px-4 py-3 text-left transition hover:border-white/20"
            >
              <span className="text-[11px] font-extrabold uppercase tracking-[0.06em] text-white/50">Bodyweight</span>
              <strong className="mt-1 text-base font-black tracking-[-0.02em] text-white tabular-nums">
                {Number(latestBwPoint.raw.toFixed(1))} {unit}
              </strong>
              <span className={`mt-0.5 text-xs font-semibold tabular-nums ${bwTrend.delta7d !== null ? "text-[var(--lime)]" : "text-white/55"}`}>
                {bwTrend.delta7d !== null
                  ? `${bwTrend.delta7d > 0 ? "+" : ""}${bwTrend.delta7d} ${unit} · ${bwTrend.deltaDays}d`
                  : formatDate(latestBwPoint.date)}
              </span>
            </button>
          )}
          {primaryEvent && (() => {
            const days = Math.round((Date.parse(`${primaryEvent.date}T12:00:00Z`) - Date.parse(`${today}T12:00:00Z`)) / 86400000);
            const targetLabel = days <= 180
              ? new Intl.DateTimeFormat(undefined, { month: "short", day: "numeric" }).format(new Date(`${primaryEvent.date}T12:00:00`))
              : formatDate(primaryEvent.date);
            return (
              <button
                type="button"
                onClick={onTrainingCalendar}
                className="flex min-h-11 flex-col items-start rounded-2xl border border-white/10 bg-[#171916] px-4 py-3 text-left transition hover:border-white/20"
              >
                <span className="max-w-full truncate text-[11px] font-extrabold uppercase tracking-[0.06em] text-white/50">{primaryEvent.label}</span>
                <strong className="mt-1 text-base font-black tracking-[-0.02em] text-white tabular-nums">
                  {days === 0 ? "Today" : `${days} day${days === 1 ? "" : "s"}`}
                </strong>
                <span className="mt-0.5 text-xs font-semibold text-[var(--lime)]">
                  {targetLabel} target
                </span>
              </button>
            );
          })()}
        </div>
      )}

      {!active && todayCompletedCount === 0 && completedSorted.length > 0 && (() => {
        const recent = completedSorted[0]!;
        const workingDone = recent.exercises.reduce(
          (sum, ex) => sum + ex.sets.filter((s) => s.completed && !s.warmup && !s.skipped).length,
          0,
        );
        const firstCardio = recent.cardio.find((c) => c.completed);
        const cardioSummary = firstCardio
          ? [
              firstCardio.actualDistanceKm !== null ? `${Number(firstCardio.actualDistanceKm.toFixed(1))} km` : "",
              firstCardio.actualDurationMin !== null ? `${Math.round(firstCardio.actualDurationMin)}m` : "",
            ].filter(Boolean).join(" · ")
          : "";
        const meta = [workingDone > 0 ? countLabel(workingDone, "set") : "", cardioSummary].filter(Boolean).join(" · ");
        const daysAgo = Math.round((Date.parse(`${today}T12:00:00Z`) - Date.parse(`${recent.date}T12:00:00Z`)) / 86400000);
        const ageLabel = daysAgo === 1 ? "Yesterday" : daysAgo > 1 ? `${daysAgo}d ago` : formatDate(recent.date);
        return (
          <button
            type="button"
            data-v161="today-recent-session"
            onClick={onHistory}
            className="flex min-h-11 w-full items-center justify-between gap-3 rounded-2xl border border-white/10 bg-[#171916] px-4 py-3 text-left transition hover:border-white/20"
          >
            <div className="min-w-0 flex-1">
              <span className="block text-[11px] font-extrabold uppercase tracking-[0.06em] text-white/50">Recent session</span>
              <strong className="mt-0.5 block truncate text-sm font-black tracking-[-0.02em] text-white">
                {workoutDisplayTitle(recent)}{meta ? ` · ${meta}` : ""}
              </strong>
            </div>
            <span className="shrink-0 text-xs font-semibold text-white/55 tabular-nums">{ageLabel}</span>
          </button>
        );
      })()}

      {!active && showsHyroxOnToday(state) && <button type="button" className="hyrox-entry" onClick={onHyrox}><Activity /><span><strong>HYROX simulation</strong><small>Choose a division · run + station timer</small></span><ChevronRight /></button>}

      {!active && templates.length > 0 && (
        <section className="template-library" aria-label="Templates">
          <div className="template-library-head">
            <span className="template-library-title"><Dumbbell className="size-4 text-[var(--lime)]" /><strong>Templates</strong></span>
            <div className="flex flex-wrap items-center gap-1.5">
              {templates.length > 0 && onUpdateSplitRotation && (
                <Button type="button" size="sm" variant="ghost" onClick={() => setSplitDialogOpen(true)} className="min-h-11 px-2.5 text-xs font-bold text-white/75 hover:bg-white/8 hover:text-white">
                  Split rotation
                </Button>
              )}
              {onImportTemplates && !demoActive && (
                <Button type="button" size="sm" variant="ghost" onClick={onImportTemplates} className="min-h-11 px-2.5 text-xs font-bold text-[var(--lime)] hover:bg-[var(--lime)]/10">
                  Import template
                </Button>
              )}
              {templates.length > 0 && <span className="text-xs font-semibold text-white/55">{templates.length} saved</span>}
            </div>
          </div>
          {templates.length > 0 ? (() => {
            const splitIds = activeSplitTemplates(state).map((item) => item.id);
            const moveTemplateInSplit = (index: number, delta: -1 | 1) => {
              if (!onUpdateSplitRotation) return;
              const target = index + delta;
              if (target < 0 || target >= splitIds.length) return;
              const copy = [...splitIds];
              const [moved] = copy.splice(index, 1);
              copy.splice(target, 0, moved!);
              onUpdateSplitRotation(copy);
            };
            return (
            <div className="template-library-list">
              {templates.map((template) => {
                const blockNames = [
                  ...template.exercises.map((item) => item.name),
                  ...template.cardio.map((item) => item.name),
                ].filter(Boolean);
                const exerciseSets = template.exercises.reduce((sum, item) => sum + item.sets.length, 0);
                const summary = blockNames.length
                  ? `${blockNames.slice(0, 3).join(" · ")}${blockNames.length > 3 ? ` +${blockNames.length - 3}` : ""}${exerciseSets ? ` · ${countLabel(exerciseSets, "set")}` : ""}`
                  : `${countLabel(template.exercises.length + template.cardio.length, "block")} · ${countLabel(exerciseSets, "set")}`;
                const splitIndex = splitIds.indexOf(template.id);
                const inSplit = splitIndex >= 0;
                return (
                  <div key={template.id} className="template-card">
                    <button
                      type="button"
                      disabled={committing}
                      onClick={() => onStartPlan(template.id)}
                      className="template-card-launch"
                    >
                      <span className="min-w-0 flex-1 text-left">
                        <strong className="block truncate text-sm font-extrabold text-white">{template.name}</strong>
                        <small className="mt-0.5 block truncate text-xs text-white/55">{summary}</small>
                      </span>
                      <span className="template-card-start">Start</span>
                    </button>
                    <div className="template-card-actions">
                      <Button
                        size="sm"
                        variant="ghost"
                        aria-label={`Preview template ${template.name}`}
                        onClick={() => setPreviewId(template.id)}
                        className="min-h-11 shrink-0 px-2.5 text-xs font-semibold text-white/70 hover:bg-white/8 hover:text-white"
                      >
                        Preview
                      </Button>
                      <div className="ml-auto flex shrink-0 items-center gap-0.5">
                        {onUpdateSplitRotation && (
                          <>
                            <Button
                              type="button"
                              size="sm"
                              variant="ghost"
                              aria-pressed={inSplit}
                              onClick={() => onUpdateSplitRotation(inSplit ? splitIds.filter((id) => id !== template.id) : [...splitIds, template.id])}
                              className={`min-h-11 px-2 text-xs font-semibold ${inSplit ? "bg-[var(--lime)]/12 text-[var(--lime)]" : "text-white/60 hover:bg-white/8 hover:text-white"}`}
                            >
                              {inSplit ? `In split · D${splitIndex + 1}` : "In split"}
                            </Button>
                            {inSplit && splitIds.length > 1 && (
                              <>
                                <Button type="button" size="icon-sm" variant="ghost" disabled={splitIndex === 0} aria-label={`Move ${template.name} up in split`} onClick={() => moveTemplateInSplit(splitIndex, -1)} className="min-h-11 min-w-9 text-white/65 hover:bg-white/8 hover:text-white"><ArrowUp className="size-3.5" /></Button>
                                <Button type="button" size="icon-sm" variant="ghost" disabled={splitIndex === splitIds.length - 1} aria-label={`Move ${template.name} down in split`} onClick={() => moveTemplateInSplit(splitIndex, 1)} className="min-h-11 min-w-9 text-white/65 hover:bg-white/8 hover:text-white"><ArrowDown className="size-3.5" /></Button>
                              </>
                            )}
                          </>
                        )}
                        {onDeleteTemplate && (
                          <Button
                            size="icon-sm"
                            variant="ghost"
                            aria-label={`Remove template ${template.name}`}
                            onClick={() => setPendingTemplateDelete({ id: template.id, name: template.name })}
                            className="template-card-remove text-white/55 hover:bg-white/8 hover:text-white"
                          >
                            <X className="size-3.5" />
                          </Button>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
            );
          })() : null}
          <AlertDialog open={Boolean(pendingTemplateDelete)} onOpenChange={(open) => { if (!open) setPendingTemplateDelete(null); }}>
            <AlertDialogContent className="border-white/10 bg-[#171916] text-white">
              <AlertDialogHeader>
                <AlertDialogTitle>Remove template “{pendingTemplateDelete?.name}”?</AlertDialogTitle>
                <AlertDialogDescription className="text-white/60">This removes the template from your library. Sessions already logged stay in History.</AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel className="border-white/10 bg-transparent text-white">Keep template</AlertDialogCancel>
                <AlertDialogAction variant="destructive" onClick={() => { if (pendingTemplateDelete && onDeleteTemplate) onDeleteTemplate(pendingTemplateDelete.id); setPendingTemplateDelete(null); }}>Remove template</AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        </section>
      )}

      {!active && templates.length === 0 && onImportTemplates && !demoActive && (
        <div className="flex justify-center">
          <Button
            type="button"
            size="sm"
            variant="ghost"
            onClick={onImportTemplates}
            className="min-h-11 gap-1.5 text-xs font-semibold text-white/55 hover:bg-white/6 hover:text-[var(--lime)]"
          >
            <Plus className="size-3.5" aria-hidden="true" /> Import template
          </Button>
        </div>
      )}

      {!active && onSaveContext && !welcomePending(state) && <TrainingContext entries={state.trainingContext} today={today} onSave={onSaveContext} />}

      {/* Without a plan still waiting today, the strip at the top already says this. */}
      {!active && todayScheduled && todayCompleted.length > 0 && <button type="button" className="today-logged" onClick={onHistory}><span className="truncate">Logged today: {todayCompleted.length <= 2 ? todayCompleted.map((workout) => workoutDisplayTitle(workout)).join(" · ") : `${todayCompleted.length} workouts (${workoutDisplayTitle(todayCompleted[0])} + ${todayCompleted.length - 1} more)`}</span><ChevronRight aria-hidden="true" /></button>}

    </div>
  );
}

function safeNudge() { try { return localStorage.getItem("coach-loop-bodyweight-nudge"); } catch { return null; } }
