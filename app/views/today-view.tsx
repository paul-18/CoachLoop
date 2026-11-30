/* External persistence, timers, and controlled-dialog hydration intentionally update state in effects. */
/* eslint-disable react-hooks/set-state-in-effect */
"use client";
import { useLocalDay } from "../pwa/use-local-day";
import { QuickLogButtons } from "./quick-log-buttons";
import { APP_RELEASE } from "../app-release";

import { Activity, ArrowDown, ArrowUp, Bot, Check, ChevronRight, CirclePlus, Clipboard, ClipboardCheck, CloudOff, Copy, Dumbbell, Import, Play, Plus, Redo2, Save, Trash2, X } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from "@/components/ui/alert-dialog";
import { Input } from "@/components/ui/input";

import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";

import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";

import { buildCoachPrompt } from "../interchange/coach-export";

import { type SyncStatus } from "../persistence/cloud-sync";
import { exampleSafeImportFitlog, extractFitlogBlocks, parseFitlogBatchWithRecovery, parseFitlogWithRecovery, suggestFitlogFix } from "../interchange/fitlog";

import { validMeasurementDate } from "../domain/training-workflow";

import { formatLoad, formatMeasure } from "../domain/training-metrics";
import { previewSegmentRows } from "../domain/activity-segments";
import { selectedActiveWorkout } from "../domain/workout-transitions";
import { pendingRetests } from "../domain/benchmarks";
import { trainingWeekStreak } from "../domain/training-streak";
import { computeExerciseImportDiff, summarizeWorkoutImportDiff } from "../domain/import-diff";
import { activeSplitTemplates, nextSplitTemplate } from "../domain/split-rotation";
import { backupReminderState, isBackupNudgeSnoozed, nextBackupSnoozeDate } from "../domain/backup-reminder";

import { localDate, currentCoachCheckIn, STARTER_QUICK_LOG_ACTIVITIES, type CardioEntry, type CoachOptions, type TrainingState, type WorkoutSession } from "../domain/training-types";
import { nextOpenBlock, setDisplayNumbers, supersetLabels } from "../domain/completion";
import { goalsAreStarter } from "./goal-examples";
import { welcomePending } from "./first-steps";
import { blankStartReversible, coachingPromptVisible, starterRemovable, starterRemovalDescription } from "./starter-plan";

import { copyText, countLabel, formatDate, orderedWorkoutBlocks, syncCopy } from "./shared";
import { FirstWorkoutNote } from "./first-workout-note";

import { CoachCue } from "./workout-editor";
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
  listFirst = false,
  initialMode = "single",
  demoActive = false,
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
  const [mode, setMode] = useState<ImportMode>(initialMode);
  const [preview, setPreview] = useState<WorkoutSession | null>(null);
  const [batchPreview, setBatchPreview] = useState<WorkoutSession[] | null>(null);
  const [batchSkipped, setBatchSkipped] = useState<Array<{ index: number; error: string }>>([]);
  const [addBatchToSplit, setAddBatchToSplit] = useState(false);
  const [detectedMultiCount, setDetectedMultiCount] = useState(0);
  const [error, setError] = useState("");
  const [warningsReviewed, setWarningsReviewed] = useState(false);
  const [keepImportedDate, setKeepImportedDate] = useState(true);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState("");
  const keepPreview = useRef(false);
  const listed = useRef(false);

  const runPreviewForMode = (targetMode: ImportMode) => {
    setWarningsReviewed(false);
    setDetectedMultiCount(0);
    setBatchSkipped([]);
    if (targetMode === "single") {
      try {
        setPreview(parseFitlogWithRecovery(text, state.settings.defaultUnit, state.exerciseAliases));
        setBatchPreview(null);
        setError("");
      } catch (cause) {
        setPreview(null);
        setBatchPreview(null);
        let multi = 0;
        try { multi = extractFitlogBlocks(text).length; } catch { multi = 0; }
        setDetectedMultiCount(multi > 1 ? multi : 0);
        setError(cause instanceof Error ? cause.message : "This workout could not be read.");
      }
      return;
    }
    try {
      const parsed = parseFitlogBatchWithRecovery(text, state.settings.defaultUnit, state.exerciseAliases);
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
  };

  useEffect(() => {
    if (open) {
      setMode(initialMode);
    } else {
      setPreview(null);
      setBatchPreview(null);
      setBatchSkipped([]);
      setAddBatchToSplit(false);
      setDetectedMultiCount(0);
      setError("");
      setWarningsReviewed(false);
      setKeepImportedDate(true);
      setSaving(false);
      setSaveError("");
      listed.current = false;
    }
  }, [open, initialMode]);
  useEffect(() => {
    if (preview) setKeepImportedDate(true);
  }, [preview]);
  useEffect(() => {
    if (keepPreview.current) {
      keepPreview.current = false;
      return;
    }
    setPreview(null);
    setBatchPreview(null);
    setBatchSkipped([]);
    setDetectedMultiCount(0);
    setError("");
    setWarningsReviewed(false);
  }, [text]);
  useEffect(() => {
    if (!open || !listFirst || listed.current || !text.trim()) return;
    listed.current = true;
    runPreviewForMode(initialMode);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, listFirst, initialMode, text, state.settings.defaultUnit, state.exerciseAliases]);

  const review = () => runPreviewForMode(mode);
  const selectModeTab = (nextMode: ImportMode) => {
    setMode(nextMode);
    setError("");
    setDetectedMultiCount(0);
    setWarningsReviewed(false);
    setPreview(null);
    setBatchPreview(null);
    setBatchSkipped([]);
  };
  const switchModeAndReview = (nextMode: ImportMode) => {
    setMode(nextMode);
    if (text.trim()) {
      runPreviewForMode(nextMode);
    }
  };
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
    () => (mode === "week" && batchPreview
      ? batchPreview.flatMap((workout) => workout.exercises.flatMap((ex) => {
        const diff = computeExerciseImportDiff(state, ex);
        return diff.hallucinationWarnings.map((w) => `${workout.name} · ${ex.name}: ${w}`);
      }))
      : []),
    [mode, batchPreview, state],
  );
  const batchWarnings = [
    ...batchSkipped.map((item) => `Skipped workout ${item.index}: ${item.error}`),
    ...(batchPreview ?? []).flatMap((workout, index) =>
      (workout.importWarnings ?? []).map((warning) => `${workout.name || `Workout ${index + 1}`}: ${warning}`),
    ),
    ...batchDiffWarnings,
  ];
  const invalidBatchDates = mode === "week" && Boolean(batchPreview?.some((item) => !validMeasurementDate(item.date)));
  const duplicateBatchDates = useMemo(() => {
    if (mode !== "week" || !batchPreview) return false;
    const validDates = batchPreview.map((item) => item.date).filter((d) => validMeasurementDate(d));
    return new Set(validDates).size < validDates.length;
  }, [mode, batchPreview]);
  const singleHasReviewables = Boolean(preview?.importWarnings?.length || singleDiffWarnings.length);
  const needsWarningReview = (singleHasReviewables || batchWarnings.length > 0) && !warningsReviewed;
  const fixHint = error ? suggestFitlogFix(error) : null;
  const apply = async (start: boolean) => {
    if (!preview || saving) return;
    const candidate = preview;
    const priorText = text;
    const preserveDate = start && candidate.date < localDate() && keepImportedDate;
    setSaving(true);
    setSaveError("");
    onOpenChange(false);
    onTextChange("");
    try {
      await (start ? onStart(candidate, preserveDate ? { preserveDate: true } : undefined) : onSave(candidate));
    } catch {
      onTextChange(priorText);
      toast.error("Could not save this import. Retry when storage is available.");
    } finally {
      setSaving(false);
    }
  };

  const applyBatch = async (targetMode: "week" | "template") => {
    if (!batchPreview?.length || saving) return;
    const candidates = batchPreview;
    const priorText = text;
    const shouldAddSplit = addBatchToSplit;
    setSaving(true);
    setSaveError("");
    onOpenChange(false);
    onTextChange("");
    try {
      if (targetMode === "week") {
        if (onSaveBatch) await onSaveBatch(candidates);
        else for (const workout of candidates) await onSave(workout);
      } else if (onSaveTemplates) {
        await onSaveTemplates(candidates, { addToSplit: shouldAddSplit });
      }
    } catch {
      onTextChange(priorText);
      toast.error("Could not save this import. Retry when storage is available.");
    } finally {
      setSaving(false);
    }
  };

  const modeDescription = mode === "week"
    ? "Paste 1–14 FITLOG blocks from your AI coach to review and schedule a whole week at once."
    : mode === "template"
      ? "Paste 1–14 FITLOG blocks to save reusable workouts directly into your Routine library."
      : "Paste your AI’s reply. Only the FITLOG block is read, and you review it before anything is saved.";

  const hasPreview = Boolean(preview || batchPreview);

  return (
    <Dialog open={open} onOpenChange={value => { if (!saving) onOpenChange(value); }}>
      <DialogContent onEscapeKeyDown={() => { if (!saving) onOpenChange(false); }} className="max-h-[88dvh] overflow-y-auto border-white/10 bg-[#151713] p-0 text-white sm:max-w-2xl">
        <DialogHeader className="border-b border-white/8 p-6 pb-5 text-left">
          <DialogTitle className="text-xl font-black tracking-[-0.035em]">
            Bring a workout in
          </DialogTitle>
          <DialogDescription className="leading-6 text-white/48">
            {modeDescription}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-5 p-6" inert={saving}>
          {saveError && <p role="alert" className="text-sm text-red-200">{saveError}</p>}
          {!hasPreview ? (
            <>
              <div className="import-mode-tabs" role="tablist" aria-label="Import mode">
                {([
                  { value: "single", label: "Single workout" },
                  { value: "week", label: "Week / multi-day" },
                  { value: "template", label: "Save as template" },
                ] as const).map((option) => (
                  <button
                    key={option.value}
                    type="button"
                    role="tab"
                    aria-selected={mode === option.value}
                    className={mode === option.value ? "active" : ""}
                    onClick={() => selectModeTab(option.value)}
                  >
                    {option.label}
                  </button>
                ))}
              </div>
              <Textarea
                value={text}
                onChange={(event) => onTextChange(event.target.value)}
                aria-label="FITLOG workout text"
                placeholder={mode === "week" ? "Paste multiple [FITLOG:3]...[/FITLOG] blocks for your training week…" : mode === "template" ? "Paste one or more [FITLOG:3]...[/FITLOG] blocks to save as templates…" : "Paste your AI chat’s reply here…"}
                className="min-h-56 resize-y border-white/10 bg-black/20 font-mono text-sm leading-6 text-white placeholder:text-white/25"
              />
              {error && (
                <div className="rounded-xl border border-red-400/20 bg-red-400/8 p-4 text-sm leading-6 text-red-100">
                  <p>{error} Use the Coach screen first so your AI chat receives the exact format.</p>
                  {fixHint && <p className="mt-2 font-semibold">Fix: {fixHint}</p>}
                  {mode === "single" && detectedMultiCount > 1 && (
                    <div className="mt-3 flex flex-wrap gap-2">
                      <Button type="button" size="sm" onClick={() => switchModeAndReview("week")} className="min-h-11 bg-[var(--lime)] font-black text-[#11140d]">
                        Switch to Week / multi-day ({detectedMultiCount} workouts)
                      </Button>
                      <Button type="button" size="sm" variant="outline" onClick={() => switchModeAndReview("template")} className="min-h-11 border-white/20 bg-transparent text-white">
                        Save all as templates
                      </Button>
                    </div>
                  )}
                </div>
              )}
              <div className="rounded-xl border border-white/10 bg-white/[0.03] p-4">
                <p className="text-sm font-semibold text-white">Safe example</p>
                <ul className="mt-2 list-disc space-y-1 pl-5 text-sm leading-6 text-white/70">
                  <li>Barbell Bench Press — one warm-up, then three working sets</li>
                  <li>Leg Press — three working sets with automatic plate math</li>
                  <li>Interval run — 4 x (3 min run / 1 min walk)</li>
                  <li>Easy mobility — hip flexor and doorway chest stretch</li>
                </ul>
                <button
                  type="button"
                  onClick={() => {
                    const sample = exampleSafeImportFitlog(state.settings.defaultUnit);
                    keepPreview.current = true;
                    onTextChange(sample);
                    setWarningsReviewed(false);
                    try {
                      setPreview(parseFitlogWithRecovery(sample, state.settings.defaultUnit, state.exerciseAliases));
                      setError("");
                    } catch (cause) {
                      setPreview(null);
                      setError(cause instanceof Error ? cause.message : "This workout could not be read.");
                    }
                  }}
                  className="mt-3 min-h-11 text-left text-sm font-semibold text-[var(--lime)]"
                >
                  Load a safe example
                </button>
                <p className="mt-1 text-sm leading-6 text-white/60">Puts that plan in the box and lists it for review. Change it if it does not fit you. It is not saved until you start or save it.</p>
              </div>
            </>
          ) : preview ? (
          <div className="space-y-4">
              <div className="rounded-2xl border border-[var(--lime)]/20 bg-[var(--lime)]/[0.055] p-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <p className="text-xs font-bold uppercase tracking-[0.13em] text-[var(--lime)]/70">
                      {preview.importWarnings?.length ? "Needs review" : "Ready to import"}
                    </p>
                    <h3 className="mt-2 text-xl font-black tracking-[-0.035em]">{preview.name}</h3>
                    {preview.name.startsWith("Example session") && <p className="mt-2 text-sm leading-6 text-white/60">Example only. Change the weights if they do not fit you. Go back to the text if you want a different plan.</p>}
                    <p className="mt-1 text-sm text-white/60">{formatDate(preview.date)}</p>
                  </div>
                  <Badge className={preview.importWarnings?.length ? "border-amber-300/20 bg-amber-300/10 text-amber-100" : "border-[var(--lime)]/20 bg-[var(--lime)]/10 text-[var(--lime)]"}>
                    {preview.importWarnings?.length ? "Review warnings" : "Valid FITLOG"}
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
                  <strong>Review before importing</strong>
                  <ul className="mt-1 list-disc space-y-1 pl-5">
                    {(preview.importWarnings ?? []).map((warning) => <li key={warning}>{warning}</li>)}
                    {singleDiffWarnings.map((warning) => <li key={warning}>{warning}</li>)}
                  </ul>
                  <label className="mt-3 flex min-h-11 items-center gap-3 text-sm"><Checkbox checked={warningsReviewed} onCheckedChange={(checked) => setWarningsReviewed(checked === true)} />I reviewed these warnings</label>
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
                        {formatLoad(set.loadType, set.plannedWeight, set.unit, set.weightMode)} × {set.plannedReps}{set.warmup ? " · Warm-up" : ""}{set.plannedRpe ? ` · target RPE ${set.plannedRpe}` : set.plannedRir ? ` · target RIR ${set.plannedRir}` : ""}
                      </span>
                    ))}
                  </div>
                  {block.exercise.coachNotes && <p className="coach-cue mt-3"><strong>Coach cue</strong>{block.exercise.coachNotes}</p>}
                </div>
              ) : (
                <div key={block.activity.id} className="rounded-xl border border-white/8 bg-white/[0.025] p-4">
                  <p className="min-w-0 font-bold">{block.activity.name}</p>
                  <label className="mt-2 block text-xs text-white/60">Category<span className="mt-1 block [&>[data-slot=native-select-wrapper]]:w-full"><NativeSelect aria-label={`Category for ${block.activity.name}`} value={block.activity.activityType} onChange={(event) => setPreview((current) => current ? { ...current, cardio: current.cardio.map((item) => item.id === block.activity.id ? { ...item, activityType: event.target.value as CardioEntry["activityType"], loggingStyle: undefined } : item) } : current)} className="h-11 w-full border-white/15 bg-[#20231e] text-white">{(["run", "ruck", "bike", "swim", "water_polo", "row", "walk", "hike", "mobility", "circuit", "force", "soccer", "grappling", "yoga", "other"] as const).map((type) => <NativeSelectOption key={type} value={type}>{type.replace("_", " ")}</NativeSelectOption>)}</NativeSelect></span></label>
                  <p className="mt-1 text-sm text-white/60">
                    {block.activity.plannedDurationMin ? `${formatMeasure(block.activity.plannedDurationMin)} min` : "Duration open"}
                    {block.activity.plannedDistanceKm ? ` · ${formatMeasure(block.activity.plannedDistanceKm)} km` : ""}
                    {block.activity.intensity ? ` · ${block.activity.intensity}` : ""}
                    {block.activity.ruckLoad !== null ? ` · Pack load ${block.activity.ruckLoad} ${block.activity.ruckLoadUnit}` : ""}
                    {(block.activity.effortRestSec ?? 0) > 0 ? ` · Effort rest ${block.activity.effortRestSec}s` : ""}
                  </p>
                  {block.activity.segments?.length ? <ul className="import-preview-lines mt-3 grid gap-1.5 text-xs text-white/80">{previewSegmentRows(block.activity.segments).map((row, index) => <li key={index} className={row.heading ? "preview-repeat-head" : `rounded-lg border border-white/7 bg-black/25 px-2.5 py-1.5${row.nested ? " preview-nested" : ""}`}>{row.text}</li>)}</ul> : null}
                  {block.activity.notes && ["yoga", "grappling", "soccer", "water_polo"].includes(block.activity.activityType) ? <p className="mt-1 text-sm text-white/60">Notes: {block.activity.notes.length > 100 ? `${block.activity.notes.slice(0, 100).trimEnd()}…` : block.activity.notes}</p> : null}
                  {block.activity.intervals && <RunPlan text={block.activity.intervals} />}
                  {!!block.activity.efforts?.length && <ol className="mt-3 flex flex-wrap gap-2 text-xs text-white/80">{block.activity.efforts.map((e, index) => <li key={e.id} className="rounded-lg border border-white/7 bg-black/25 px-2.5 py-1.5">{index + 1}. {[e.plannedDistanceM !== null ? `${e.plannedDistanceM} m` : "", e.plannedDurationSec !== null ? `${e.plannedDurationSec} sec` : "", e.plannedLoad !== null ? `${e.plannedLoad} ${block.activity.effortLoadUnit ?? "lb"}` : ""].filter(Boolean).join(" · ")}</li>)}</ol>}
                  {block.activity.mobilityMoves.length > 0 && <div className="mobility-list mt-3">{block.activity.mobilityMoves.map((move) => <div key={move.id}><span>{move.name}</span><strong>{move.prescription}</strong></div>)}</div>}
                  {block.activity.coachNotes && <p className="coach-cue mt-3"><strong>Coach cue</strong>{block.activity.coachNotes}</p>}
                </div>
              ))}
            </div>
          ) : batchPreview ? (
            <div className="space-y-4">
              <div className="rounded-2xl border border-[var(--lime)]/20 bg-[var(--lime)]/[0.055] p-5">
                <p className="text-xs font-bold uppercase tracking-[0.13em] text-[var(--lime)]/70">
                  {mode === "template" ? "Save reusable templates" : "Week / multi-day batch"}
                </p>
                <h3 className="mt-1 text-xl font-black tracking-[-0.035em]">
                  Found {countLabel(batchPreview.length, "workout")}
                </h3>
                {mode === "template" && (
                  <label className="mt-3 flex min-h-11 cursor-pointer items-center gap-3 text-sm text-white/85">
                    <Checkbox checked={addBatchToSplit} onCheckedChange={(checked) => setAddBatchToSplit(checked === true)} />
                    Also add to split rotation on Today
                  </label>
                )}
              </div>
              {duplicateBatchDates && (
                <p role="note" className="rounded-xl border border-amber-300/20 bg-amber-300/[0.06] p-3 text-xs leading-5 text-amber-100/85">
                  Multiple workouts in this batch are scheduled on the same date. Adjust dates below if you meant consecutive days.
                </p>
              )}
              {mode === "template" && demoActive && (
                <p role="note" className="rounded-xl border border-amber-300/20 bg-amber-300/[0.06] p-3 text-xs leading-5 text-amber-100/85">
                  Saving templates is disabled in Demo mode. Exit demo to save reusable templates.
                </p>
              )}
              {batchWarnings.length > 0 && (
                <div className="rounded-xl border border-amber-300/20 bg-amber-300/[0.06] p-3 text-sm text-amber-100/80">
                  <strong>Review before importing</strong>
                  <ul className="mt-1 list-disc space-y-1 pl-5">
                    {batchWarnings.map((warning, idx) => <li key={`${warning}-${idx}`}>{warning}</li>)}
                  </ul>
                  <label className="mt-3 flex min-h-11 items-center gap-3 text-sm"><Checkbox checked={warningsReviewed} onCheckedChange={(checked) => setWarningsReviewed(checked === true)} />I reviewed these warnings</label>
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
                        {mode === "template" ? (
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
                    {mode === "week" && (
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
                    {item.exercises.length > 0 && mode === "week" && (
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

        <DialogFooter className="border-t border-white/8 p-5">
          {preview ? (
            <>
              <Button disabled={saving} variant="ghost" onClick={() => setPreview(null)} className="text-white/65 hover:bg-white/6 hover:text-white">
                Back to text
              </Button>
              <Button
                onClick={() => void apply(false)}
                variant="outline"
                disabled={needsWarningReview || saving}
                className="border-white/10 bg-white/[0.025] font-bold text-white hover:bg-white/8"
              >
                <Save /> {saving ? "Saving…" : duplicate ? "Save another copy" : "Save for later"}
              </Button>
              <Button
                onClick={() => void apply(true)}
                disabled={Boolean(state.activeWorkoutId) || needsWarningReview || saving}
                className="bg-[var(--lime)] font-black text-[#11140d] hover:bg-[var(--lime)]/90"
              >
                <Play /> {duplicate ? "Start another copy" : "Start workout"}
              </Button>
            </>
          ) : batchPreview ? (
            <>
              <Button disabled={saving} variant="ghost" onClick={() => setBatchPreview(null)} className="text-white/65 hover:bg-white/6 hover:text-white">
                Back to text
              </Button>
              <Button
                onClick={() => void applyBatch(mode === "template" ? "template" : "week")}
                disabled={needsWarningReview || saving || batchPreview.length === 0 || invalidBatchDates || (mode === "template" && demoActive)}
                className="bg-[var(--lime)] font-black text-[#11140d] hover:bg-[var(--lime)]/90"
              >
                {mode === "template" ? <Save /> : <ClipboardCheck />}
                {mode === "template"
                  ? `Save ${countLabel(batchPreview.length, "template")}`
                  : `Schedule ${countLabel(batchPreview.length, "workout")}`}
              </Button>
            </>
          ) : (
            <Button
              onClick={review}
              disabled={!text.trim()}
              className="bg-[var(--lime)] font-black text-[#11140d] hover:bg-[var(--lime)]/90"
            >
              <ClipboardCheck /> Review import
            </Button>
          )}
        </DialogFooter>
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
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="border-white/10 bg-[#151713] text-white sm:max-w-lg">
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
  onRemember,
  onMarkSent,
  initialPlanKind = "single",
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  state: TrainingState;
  onRemember: (checkIn: TrainingState["settings"]["coachCheckIn"]) => void;
  onMarkSent: () => void;
  initialPlanKind?: "single" | "multi_day" | "templates";
}) {
  const [options, setOptions] = useState<CoachOptions>(initialCoachOptions);
  const wasOpen = useRef(false);
  const today = useLocalDay();
  const openedDay = useRef(today);

  const prompt = useMemo(() => buildCoachPrompt(state, options, today), [state, options, today]);

  useEffect(() => {
    if (!open) { wasOpen.current = false; return; }
    const nextKind = initialPlanKind ?? "single";
    if (wasOpen.current && openedDay.current === today) {
      setOptions((current) => ({ ...current, planKind: nextKind }));
      return;
    }
    wasOpen.current = true;
    openedDay.current = today;
    const saved = state.settings.coachCheckIn;
    const checkIn = currentCoachCheckIn(saved, today);
    setOptions({
      ...initialCoachOptions(),
      mode: nextKind === "templates" ? "new" : (state.settings.lastCoachBriefAt ? "continue" : "new"),
      planKind: nextKind,
      planCount: 3,
      includeRecentHistory: false,
      energy: checkIn.energy,
      sleep: checkIn.sleep,
      soreness: checkIn.soreness,
      restrictions: checkIn.restrictions,
      schedule: checkIn.schedule,
    });
  }, [open, today, initialPlanKind, state.settings.coachCheckIn, state.settings.lastCoachBriefAt]);

  const field = <K extends keyof CoachOptions>(key: K, value: CoachOptions[K]) =>
    setOptions((current) => ({ ...current, [key]: value }));

  const clearToday = () => {
    setOptions((current) => ({ ...current, energy: "", sleep: "", soreness: "", restrictions: "", schedule: "", timeAvailable: "", equipment: "", request: "", emphasis: "" }));
    onRemember({ date: today, energy: "", sleep: "", soreness: "", restrictions: "", schedule: "" });
    toast.success("Today’s fields cleared — profile, goals and history kept");
  };

  const planKind = options.planKind ?? "single";
  const isTemplates = planKind === "templates";

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto border-white/10 bg-[#151713] p-0 text-white sm:max-w-2xl">
        <DialogHeader className="border-b border-white/8 p-4 pr-12 pb-3 text-left">
          <DialogTitle className="text-lg font-black tracking-[-0.035em]">Build your coach brief</DialogTitle>
          <DialogDescription className="text-xs leading-5 text-white/75">
            {isTemplates
              ? "Tailored for reusable splits: focuses on goals, benchmarks, equipment, and schedule—no daily readiness noise."
              : "Choose whether your AI already knows your background. Recorded history and FITLOG instructions are added automatically."}
          </DialogDescription>
        </DialogHeader>
        <div className="grid min-w-0 grid-cols-2 gap-3 p-4">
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
                      mode: choice.value === "templates" ? "new" : (state.settings.lastCoachBriefAt ? "continue" : "new"),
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
                  onCheckedChange={(checked) => field("includeRecentHistory", Boolean(checked))}
                />
                <span>Include recent 14-day training log (optional)</span>
              </label>
            </>
          ) : (
            <>
              <div className="coach-mode-picker col-span-2" aria-label="Chat context">
                <button type="button" aria-pressed={options.mode === "continue"} className={options.mode === "continue" ? "active" : ""} onClick={() => field("mode", "continue")}>
                  <Redo2 />
                  <span><strong>Continue existing chat</strong><small>Recent log and today’s readiness</small></span>
                </button>
                <button type="button" aria-pressed={options.mode === "new"} className={options.mode === "new" ? "active" : ""} onClick={() => setOptions((current) => ({ ...current, mode: "new", days: current.days < 14 ? 14 : current.days }))}>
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
              <label className="field-label col-span-2">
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
                {state.settings.lastCoachBriefAt && <button type="button" onClick={() => setOptions((current) => ({ ...current, since: state.settings.lastCoachBriefAt ? localDate(new Date(state.settings.lastCoachBriefAt)) : null, sinceAt: state.settings.lastCoachBriefAt }))} className={options.since ? "mt-1.5 text-xs font-bold text-[var(--lime)]" : "mt-1.5 text-xs font-semibold text-white/75 hover:text-white"}>Use only sessions since your last brief ({formatDate(localDate(new Date(state.settings.lastCoachBriefAt)))})</button>}
              </label>
              <details className="col-span-2 rounded-xl border border-white/10 bg-black/15 p-3" open={planKind === "single"}>
                <summary className="flex min-h-11 cursor-pointer items-center justify-between text-xs font-bold text-white/85">
                  <span>Today’s readiness & context</span>
                </summary>
                <div className="mt-2 grid grid-cols-2 gap-3">
                  <div className="col-span-2 flex justify-end">
                    <Button type="button" variant="outline" size="sm" onClick={clearToday} className="h-7 px-2 text-xs text-white/80 hover:text-white">Clear today’s fields</Button>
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
              <label className="field-label min-w-0 col-span-2">
                Anything to emphasize?
                <Textarea value={options.emphasis ?? ""} onChange={(event) => field("emphasis", event.target.value)} placeholder="What matters for this request? Changes since your last chat, what you want to focus on…" className="mt-1.5 min-h-20 border-white/10 bg-black/20" />
                <span className="mt-1 block text-xs font-normal leading-4 text-white/75">Included in this brief only. Not remembered after closing or added to your profile.</span>
              </label>
              <details className="col-span-2 rounded-xl border border-white/8 bg-black/15 p-3">
                <summary className="flex min-h-11 cursor-pointer items-center text-xs font-bold text-white/85">Optional request details</summary>
                <div className="mt-3 grid gap-3 sm:grid-cols-2">
                  <label className="field-label">Time available<Input value={options.timeAvailable} onChange={(event) => field("timeAvailable", event.target.value)} placeholder="60 minutes" className="mt-1.5 border-white/10 bg-black/20" /></label>
                  <label className="field-label">Equipment<Input value={options.equipment} onChange={(event) => field("equipment", event.target.value)} placeholder="Full gym" className="mt-1.5 border-white/10 bg-black/20" /></label>
                  <label className="field-label sm:col-span-2">What should your AI do?<Textarea value={options.request} onChange={(event) => field("request", event.target.value)} placeholder="Recommend my next workout based on my recent training, recovery, and goals." className="mt-1.5 min-h-16 border-white/10 bg-black/20" /></label>
                </div>
              </details>
            </>
          )}
          <details className="col-span-2 rounded-xl border border-white/8 bg-black/15 p-3">
            <summary className="flex min-h-11 cursor-pointer items-center text-xs font-bold text-white/85">Preview copied text</summary>
            <pre className="mt-3 max-h-56 overflow-auto whitespace-pre-wrap text-xs leading-5 text-white/80">{prompt}</pre>
          </details>
        </div>
        <DialogFooter className="border-t border-white/8 p-5">
          <Button
            onClick={async () => {
              if (!isTemplates) {
                onRemember({ date: localDate(), energy: options.energy, sleep: options.sleep, soreness: options.soreness, restrictions: options.restrictions, schedule: options.schedule });
              }
              if (await copyText(prompt)) {
                toast.success("Coach brief copied — paste it into your AI chat");
                onOpenChange(false);
              } else {
                toast.error("Could not copy the brief. Use Preview copied text to select and copy it.");
              }
            }}
            className="bg-[var(--lime)] font-black text-[#11140d] hover:bg-[var(--lime)]/90"
          >
            <Copy /> {isTemplates ? "Copy template brief" : options.mode === "new" ? "Copy full context" : "Copy recent update"}
          </Button>
          {!isTemplates && (
            <Button
              type="button"
              variant="outline"
              onClick={() => { onRemember({ date: localDate(), energy: options.energy, sleep: options.sleep, soreness: options.soreness, restrictions: options.restrictions, schedule: options.schedule }); onMarkSent(); toast.success("Marked as sent — the next brief can use only newer sessions"); }}
              className="border-white/10 bg-transparent text-white hover:bg-white/8"
            >
              <Check /> Mark sent
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function PlanPreviewExercise({ exercise, supersetLabel }: { exercise: WorkoutSession["exercises"][number]; supersetLabel?: string }) {
  const numbers = setDisplayNumbers(exercise.sets);
  return <section className="plan-preview-block">
    <h3>{supersetLabel && <span className="superset-badge mr-1.5">{supersetLabel}</span>}{exercise.name}</h3><p className="text-sm text-white/60">{countLabel(exercise.sets.length, "set")} · {exercise.restSec}s rest</p>
    <ol>{exercise.sets.map((set, index) => <li key={set.id}><span>{numbers[index].label}</span><strong>{formatLoad(set.loadType, set.plannedWeight, set.unit, set.weightMode)} × {set.plannedReps || "—"}{set.plannedRpe ? ` · RPE ${set.plannedRpe}` : set.plannedRir ? ` · RIR ${set.plannedRir}` : ""}</strong></li>)}</ol>
    {exercise.coachNotes && <CoachCue text={exercise.coachNotes} />}{exercise.notes && <p>{exercise.notes}</p>}
  </section>;
}

function SavedPlanPreview({ workout, active, onClose, onStart, onReschedule, onSaveTemplate, onQueueTemplate, onDeletePlan }: { workout: WorkoutSession | undefined; active: boolean; onClose: () => void; onStart: (id: string) => void; onReschedule: (id: string, date: string) => void; onSaveTemplate?: (id: string) => void; onQueueTemplate?: (id: string) => void; onDeletePlan?: (workout: WorkoutSession) => void }) {
  const [date, setDate] = useState(workout?.date ?? "");
  const titleRef = useRef<HTMLHeadingElement>(null);
  useEffect(() => { setDate(workout?.date ?? ""); }, [workout?.id, workout?.date]);
  const supersets = useMemo(() => workout ? supersetLabels(workout) : new Map<string, string>(), [workout]);
  return <Dialog open={Boolean(workout)} onOpenChange={(open) => { if (!open) onClose(); }}><DialogContent onOpenAutoFocus={(event) => { event.preventDefault(); titleRef.current?.focus(); }} className="plan-preview-dialog border-white/10 bg-[#151713] text-white">
    <DialogHeader><DialogTitle ref={titleRef} tabIndex={-1}>{workout?.name}</DialogTitle><DialogDescription className="text-white/60">{workout?.isTemplate ? "Saved workout template · Starting this template opens a fresh session and keeps the template in your library." : `Saved plan · ${workout ? formatDate(workout.date) : ""}. Previewing does not start or log anything.`}</DialogDescription></DialogHeader>
    {workout && !workout.isTemplate && <div className="flex min-w-0 flex-wrap items-end gap-2"><label className="min-w-0 flex-1 text-xs font-bold text-white/60">Planned date<Input type="date" value={date} onChange={(event) => setDate(event.target.value)} className="mt-1 min-w-0 w-full border-white/10 bg-black/20 text-base" /></label>{date !== workout.date && <Button type="button" variant="outline" disabled={!date} onClick={() => onReschedule(workout.id, date)} className="border-white/10 bg-transparent text-white">Save date</Button>}</div>}
    {workout?.coachNotes && <p className="coach-cue"><strong>Session coach cue</strong>{workout.coachNotes}</p>}
    <div className="plan-preview-body">{workout?.hyrox ? <section className="plan-preview-block"><h3>HYROX simulation</h3><p className="text-sm text-white/65">{workout.hyrox.segments.length} segments</p><ol>{workout.hyrox.segments.map((segment, index) => <li key={segment.id}><span>{index + 1}</span><strong>{segment.name}{segment.distanceM ? ` · ${segment.distanceM} m` : ""}{segment.reps ? ` · ${segment.reps} reps` : ""}</strong></li>)}</ol></section> : null}{workout && orderedWorkoutBlocks(workout).map((block) => block.type === "exercise" ? <PlanPreviewExercise key={block.exercise.id} exercise={block.exercise} supersetLabel={supersets.get(block.exercise.id)} /> : <section key={block.activity.id} className="plan-preview-block"><h3>{block.activity.name}</h3><p className="text-sm text-white/65">{[block.activity.activityType, block.activity.plannedDurationMin !== null ? `${formatMeasure(block.activity.plannedDurationMin)} min` : "", block.activity.plannedDistanceKm !== null ? `${formatMeasure(block.activity.plannedDistanceKm)} km` : "", block.activity.ruckLoad !== null ? `${block.activity.ruckLoad} ${block.activity.ruckLoadUnit} pack` : "", block.activity.efforts?.length ? `${block.activity.efforts.length} efforts` : "", block.activity.intensity].filter(Boolean).join(" · ")}</p>
      {block.activity.intervals && (block.activity.activityType === "run" ? <RunPlan text={block.activity.intervals} /> : <p>{block.activity.intervals}</p>)}{block.activity.mobilityMoves.map((move) => <p key={move.id}>{move.name} · {move.prescription}</p>)}{block.activity.coachNotes && <CoachCue text={block.activity.coachNotes} />}{block.activity.notes && <p>{block.activity.notes}</p>}
    </section>)}{workout?.notes && <p className="text-sm text-white/65">{workout.notes}</p>}</div>
    <div className="plan-preview-actions"><Button variant="outline" onClick={onClose}>Close</Button>{workout && !workout.isTemplate && onDeletePlan && <Button variant="outline" className="border-white/10 text-[var(--destructive-text)] hover:bg-destructive/10 hover:text-[var(--destructive-text)]" onClick={() => { onClose(); onDeletePlan(workout); }}><Trash2 /> Delete</Button>}{workout && !workout.isTemplate && onSaveTemplate && <Button variant="outline" onClick={() => onSaveTemplate(workout.id)}><Save /> Save as template</Button>}{workout && workout.isTemplate && onQueueTemplate && <Button variant="outline" onClick={() => { onClose(); onQueueTemplate(workout.id); }}><Plus /> Queue for Today</Button>}<Button disabled={active} className="bg-[var(--lime)] text-[#11140d]" onClick={() => { if (workout) { onClose(); onStart(workout.id); } }}><Play /> Start workout</Button></div>{active && <p className="text-sm text-white/60">Finish your current workout before starting another.</p>}
  </DialogContent></Dialog>;
}

function SplitRotationDialog({
  open,
  onOpenChange,
  templates,
  state,
  onSave,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  templates: WorkoutSession[];
  state: TrainingState;
  onSave: (templateIds: string[], lastCompletedTemplateId?: string | null) => void;
}) {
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
            <Button type="button" variant="ghost" onClick={() => { onSave([], null); onOpenChange(false); }} className="text-[var(--destructive-text)] hover:bg-destructive/10">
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
  onEditGoals,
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
}: {
  existingWorkoutRequest?: string | null;
  onExistingWorkoutOpened?: () => void;
  state: TrainingState;
  onHyrox: () => void;
  onStartBlank: () => void;
  onQuickCardio: (type: CardioEntry["activityType"]) => void;
  onImport: () => void;
  onImportTemplates?: () => void;
  onCoach: () => void;
  onResume: () => void;
  onStartPlan: (id: string) => void;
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
}) {
  const [previewId, setPreviewId] = useState<string | null>(null);
  const [splitDialogOpen, setSplitDialogOpen] = useState(false);
  const [pendingTemplateDelete, setPendingTemplateDelete] = useState<{ id: string; name: string } | null>(null);
  const [pendingPlanDelete, setPendingPlanDelete] = useState<{ id: string; name: string } | null>(null);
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
  const upcomingEvents = state.scheduleContext.events.filter((event) => !event.deletedAt && event.date >= today && event.label.trim()).sort((a, b) => a.date.localeCompare(b.date)).slice(0, 3);
  const upcomingRetests = pendingRetests(state.benchmarks ?? [], today).slice(0, 1);
  const visibleEvents = upcomingEvents.slice(0, upcomingRetests.length ? 2 : 3);
  const latestWeightDate = state.bodyweightEntries.filter((entry) => entry.date <= today).map((entry) => entry.date).sort().at(-1);
  const weightAge = latestWeightDate ? Math.round((Date.parse(`${today}T12:00:00Z`) - Date.parse(`${latestWeightDate}T12:00:00Z`)) / 86400000) : Infinity;
  const nudgeKey = `${today}:${latestWeightDate ?? "none"}`;

  return (
    <div className="page-stack today-stack">
      <SavedPlanPreview workout={state.workouts.find((item) => item.id === previewId && item.status === "planned")} active={Boolean(active)} onClose={() => setPreviewId(null)} onStart={onStartPlan} onReschedule={onReschedulePlan} onSaveTemplate={onSaveTemplate} onQueueTemplate={onQueueTemplate} onDeletePlan={onDeletePlan ? (w) => setPendingPlanDelete({ id: w.id, name: w.name }) : undefined} />
      {onUpdateSplitRotation && <SplitRotationDialog open={splitDialogOpen} onOpenChange={setSplitDialogOpen} templates={templates} state={state} onSave={onUpdateSplitRotation} />}
      <section className="topline">
        <div>
          <h1 className="today-date">{new Intl.DateTimeFormat(undefined, { weekday: "long", month: "long", day: "numeric" }).format(new Date())}</h1>
        </div>
        {updateReady ? (
          <button
            type="button"
            onClick={onOpenUpdate}
            className="today-version-update"
            aria-label={`Published app version ${APP_RELEASE} — update available`}
            title="New update available — open Settings"
          >
            <span className="today-version-dot" aria-hidden="true" />
            <span>{APP_RELEASE}</span>
            <span className="today-version-tag">Update</span>
          </button>
        ) : (
          <span className="text-xs text-white/50" aria-label={`Published app version ${APP_RELEASE}`}>{APP_RELEASE}</span>
        )}
        {(syncStatus === "offline" || syncStatus === "error") && <span className="data-pill sync-exception"><CloudOff />{syncCopy[syncStatus]}</span>}
      </section>

      {blankStartReversible(state) && <section className="starter-guide"><p>Nothing is filled in yet. Back returns to the two ways to start.</p><Button type="button" variant="outline" onClick={onUndoBlank}>Back</Button></section>}

      {!active && state.workouts.some(workout => workout.starterSeed && workout.status === "planned") && !state.workouts.some(workout => workout.status === "completed") && <section className="starter-guide"><h2>How this sample plan works</h2><p>It is an example you added, not a finished workout. Preview it, then start it. Tick a set to accept the suggested load, or type your own. Finish the workout when you stop. Remove starter stays available until you change that plan.</p></section>}

      {!demoActive && starterRemovable(state) && <section className="starter-guide"><p className="mb-2 text-sm text-white/60">Remove the example plan and return to a blank Today screen. Your other workouts stay untouched.</p><AlertDialog><AlertDialogTrigger asChild><Button type="button" variant="ghost" className="starter-remove">Remove starter</Button></AlertDialogTrigger><AlertDialogContent className="border-white/10 bg-[#171916] text-white"><AlertDialogHeader><AlertDialogTitle>Remove starter setup?</AlertDialogTitle><AlertDialogDescription className="text-white/60">{starterRemovalDescription(state)}</AlertDialogDescription></AlertDialogHeader><AlertDialogFooter><AlertDialogCancel className="border-white/10 bg-transparent text-white">Keep starter</AlertDialogCancel><AlertDialogAction onClick={onRemoveStarter}>Remove starter</AlertDialogAction></AlertDialogFooter></AlertDialogContent></AlertDialog></section>}

      {!active && coachingPromptVisible(state) && <section className="starter-guide"><p>{state.settings.welcomeChoice === "blank" ? "Add coaching preferences if you want them included when you copy a brief for your own AI chat." : "The coach profile is still the starter text. Change it before you ask an AI for a plan."}</p><div className="first-steps-actions"><Button type="button" variant="outline" onClick={onOpenCoachingPreferences}>Set coaching preferences</Button><Button type="button" variant="ghost" onClick={onDismissCoachingPrompt}>Not now</Button></div></section>}

      {state.settings.firstWorkoutNote === "show" && <FirstWorkoutNote onDismiss={onDismissFirstNote} />}

      {!active && state.goals.some(goal => goal.trim()) && !state.workouts.some(workout => workout.status === "completed") && <section className="starter-goals">
        <div className="section-heading">
          <div><p className="eyebrow">Goals</p><h2>{goalsAreStarter(state.goals, state.settings.defaultUnit) ? "Starter goals" : "Your goals"}</h2></div>
          <Button type="button" variant="ghost" onClick={onEditGoals}>Edit</Button>
        </div>
        <ol>{state.goals.filter(goal => goal.trim()).map((goal, index) => <li key={`${index}:${goal}`}>{goal}</li>)}</ol>
      </section>}

      {!active && state.workouts.length > 0 && (visibleEvents.length > 0 || upcomingRetests.length > 0) && <div className="today-context-list">{visibleEvents.map((event) => { const days = Math.round((Date.parse(`${event.date}T12:00:00Z`) - Date.parse(`${today}T12:00:00Z`)) / 86400000); return <p key={event.id} className="today-context-line">{days === 0 ? "Today" : `${days} day${days === 1 ? "" : "s"} until`} · {event.label}</p>; })}{upcomingRetests.map(({ item, due }) => { const days = Math.round((Date.parse(`${due}T12:00:00Z`) - Date.parse(`${today}T12:00:00Z`)) / 86400000); return <p key={item.id} className="today-context-line">{days <= 0 ? "Re-test due" : `${days} day${days === 1 ? "" : "s"} until re-test`} · {item.name}</p>; })}</div>}
      {!active && state.workouts.length > 0 && <button type="button" className="today-context-line today-streak-link" onClick={onTrainingCalendar} title="A week counts when you complete training on five different days, Monday through Sunday. Rest days do not break it. Open training calendar."><span className="font-semibold text-[var(--lime)]">{streak.weeks > 0 ? `${streak.weeks}-week training streak` : "Build a training streak"}</span> · {streak.daysThisWeek}/{streak.targetDays} days this week <ChevronRight aria-hidden="true" size={15} /></button>}
      {!active && latestWeightDate && weightAge >= 7 && dismissedNudge !== nudgeKey && <div className="today-bodyweight-nudge"><button type="button" onClick={onBodyweightLog}>Haven’t logged bodyweight in a while — log now?</button><button type="button" aria-label="Dismiss bodyweight reminder" onClick={() => { try { localStorage.setItem("coach-loop-bodyweight-nudge", nudgeKey); } catch { /* Optional preference. */ } setDismissedNudge(nudgeKey); }}><X size={16} /></button></div>}
      {!active && !demoActive && backupReminder && !isBackupNudgeSnoozed(backupSnoozedUntil, today) && onOpenBackup && (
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
      )}

      {!active && nextSplit && (
        <section className="split-next-card" aria-label="Next workout in split rotation">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0 flex-1">
              <p className="eyebrow">Split rotation · Day {nextSplit.index + 1} of {nextSplit.total}</p>
              <h2 className="mt-1 truncate text-base font-black tracking-[-0.03em] text-white sm:text-lg">{nextSplit.template.name}</h2>
              <p className="mt-0.5 text-xs text-white/60">
                {countLabel(nextSplit.template.exercises.length + nextSplit.template.cardio.length, "block")} · {countLabel(nextSplit.template.exercises.reduce((sum, item) => sum + item.sets.length, 0), "set")}
              </p>
            </div>
            <div className="flex shrink-0 items-center gap-1">
              <Button type="button" size="sm" variant="ghost" onClick={() => setPreviewId(nextSplit.template.id)} className="min-h-11 px-2 text-xs font-semibold text-white/65 hover:bg-white/8 hover:text-white">
                Preview
              </Button>
              {onUpdateSplitRotation && !demoActive && (
                <Button type="button" size="sm" variant="ghost" onClick={() => setSplitDialogOpen(true)} className="min-h-11 px-2 text-xs font-semibold text-white/65 hover:bg-white/8 hover:text-white">
                  Edit
                </Button>
              )}
            </div>
          </div>
          <div className="split-next-actions">
            <Button type="button" size="sm" onClick={() => onStartPlan(nextSplit.template.id)} className="min-h-11 flex-1 bg-[var(--lime)] font-black text-[#11140d] hover:bg-[var(--lime)]/90 sm:flex-none">
              <Play /> Start
            </Button>
            {onQueueTemplate && (
              <Button type="button" size="sm" variant="outline" onClick={() => onQueueTemplate(nextSplit.template.id)} className="min-h-11 flex-1 border-white/10 bg-white/[0.025] text-white hover:bg-white/8 sm:flex-none">
                Queue
              </Button>
            )}
            {onSkipSplitDay && nextSplit.total > 1 && (
              <Button type="button" size="sm" variant="ghost" onClick={onSkipSplitDay} className="min-h-11 text-white/70 hover:bg-white/8 hover:text-white">
                Skip day
              </Button>
            )}
          </div>
        </section>
      )}

      {active && (
        <button type="button" onClick={onResume} className="active-workout-card group">
          <div className="flex items-start gap-4">
            <span className="pulse-dot mt-1.5" />
            <div className="text-left">
              <p className="text-xs font-bold uppercase tracking-[0.13em] text-[var(--lime)]/70">Workout in progress</p>
              <h2 className="mt-2 text-xl font-black tracking-[-0.035em] text-white">{active.name}</h2>
              <p className="mt-2 text-xs font-medium text-white/55">{nextActiveLabel ? `Next: ${nextActiveLabel}` : "All logged items complete"}</p>
            </div>
          </div>
          <span className="rounded-xl bg-[var(--lime)] px-4 py-2 text-sm font-black text-[#11140d] transition group-hover:scale-[1.02]">Resume</span>
        </button>
      )}

      {!active && planned.length > 0 && (
        <section>
          <div className="section-heading">
            <div>
              <p className="eyebrow">Saved for later</p>
              <h2>Planned workouts</h2>
            </div>
            <Badge variant="outline" className="border-white/10 text-white/60">{planned.length}</Badge>
          </div>
          <div className="space-y-2">
            {planned.map((workout) => {
              const exerciseSets = workout.exercises.reduce((sum, item) => sum + item.sets.length, 0);
              const timing = workout.date < localDate() ? "Overdue" : workout.date === localDate() ? "Today" : formatDate(workout.date);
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
                    <Button size="sm" onClick={() => setPreviewId(workout.id)} className="plan-card-preview min-h-10 bg-[var(--lime)] px-3.5 font-black text-[#11140d] hover:bg-[var(--lime)]/90">Preview</Button>
                    <Button size="icon-sm" variant="ghost" aria-label={`Skip ${workout.name}`} onClick={() => onSkipPlan(workout.id)} className="min-h-11 min-w-11 text-white/70 hover:bg-white/7 hover:text-white"><X /></Button>
                    {onDeletePlan && <Button size="icon-sm" variant="ghost" aria-label={`Delete ${workout.name}`} onClick={() => setPendingPlanDelete({ id: workout.id, name: workout.name })} className="min-h-11 min-w-11 text-white/70 hover:bg-destructive/15 hover:text-[var(--destructive-text)]"><Trash2 /></Button>}
                  </div>
                </article>
              );
            })}
          </div>
          <AlertDialog open={Boolean(pendingPlanDelete)} onOpenChange={(open) => { if (!open) setPendingPlanDelete(null); }}>
            <AlertDialogContent className="border-white/10 bg-[#171916] text-white">
              <AlertDialogHeader>
                <AlertDialogTitle>Delete planned workout “{pendingPlanDelete?.name}”?</AlertDialogTitle>
                <AlertDialogDescription className="text-white/60">Remove from your planned queue. This does not add a skipped entry to History.</AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel className="border-white/10 bg-transparent text-white">Keep plan</AlertDialogCancel>
                <AlertDialogAction variant="destructive" onClick={() => { if (pendingPlanDelete && onDeletePlan) onDeletePlan(pendingPlanDelete.id); setPendingPlanDelete(null); }}>Delete plan</AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        </section>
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
        <button type="button" className="secondary-action" onClick={onStartBlank}>
          <span className="action-icon"><Dumbbell /></span>
          <span>
            <strong>Blank workout</strong>
            <small>Build as you train</small>
          </span>
        </button>
      </section>}

      {!active && (state.settings.welcomeChoice || state.workouts.length > 0 || state.goals.some(goal => goal.trim()) || state.coachProfile.trim()) && <section>
        <div className="section-heading">
          <div>
            <h2>Quick log</h2>
          </div>
        </div>
        <QuickLogButtons settings={state.settings} disabled={Boolean(active)} onChoose={onQuickCardio} />
        {state.settings.quickLogActivities?.join() === STARTER_QUICK_LOG_ACTIVITIES.join() && <p className="mt-2 text-sm text-white/60">More activities are in Settings.</p>}
      </section>}

      {!active && (state.workouts.length > 0 || state.settings.welcomeChoice) && <button type="button" className="hyrox-entry" onClick={onHyrox}><Activity /><span><strong>HYROX simulation</strong><small>Choose a division · run + station timer</small></span><ChevronRight /></button>}

      {!active && (templates.length > 0 || onImportTemplates) && (
        <section className="template-library" aria-label="Routine library">
          <div className="template-library-head">
            <span className="template-library-title"><Dumbbell className="size-4 text-[var(--lime)]" /><strong>Routine library</strong></span>
            <div className="flex flex-wrap items-center gap-1.5">
              {templates.length > 0 && onUpdateSplitRotation && !demoActive && (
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
          {templates.length > 0 ? (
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
                return (
                  <div key={template.id} className="template-card">
                    <button
                      type="button"
                      onClick={() => onStartPlan(template.id)}
                      className="template-card-launch"
                    >
                      <span className="min-w-0 flex-1 text-left">
                        <strong className="block truncate text-sm font-extrabold text-white">{template.name}</strong>
                        <small className="mt-0.5 block truncate text-xs text-white/55">{summary}</small>
                      </span>
                      <span className="template-card-start">Start</span>
                    </button>
                    <Button
                      size="sm"
                      variant="ghost"
                      aria-label={`Preview template ${template.name}`}
                      onClick={() => setPreviewId(template.id)}
                      className="min-h-11 shrink-0 px-2.5 text-xs font-semibold text-white/65 hover:bg-white/8 hover:text-white"
                    >
                      Preview
                    </Button>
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
                );
              })}
            </div>
          ) : (
            <p className="text-xs text-white/55">Save reusable workouts from History or paste FITLOG templates to build a split rotation.</p>
          )}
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

      {!active && todayEntries.length > 0 && <button type="button" className="today-logged" onClick={onHistory}><span className="truncate">Logged today: {todayEntries.length <= 2 ? todayEntries.map((workout) => workout.name).join(" · ") : `${todayEntries.length} workouts (${todayEntries[0].name} + ${todayEntries.length - 1} more)`}</span><ChevronRight aria-hidden="true" /></button>}

    </div>
  );
}

function safeNudge() { try { return localStorage.getItem("coach-loop-bodyweight-nudge"); } catch { return null; } }
