/* External persistence, timers, and controlled-dialog hydration intentionally update state in effects. */
/* eslint-disable react-hooks/set-state-in-effect */
"use client";
/** Paste FITLOG text, check what was found, then start it, save it or keep it as a template. */

import { Camera, Clipboard, ClipboardCheck, Copy, Play, Save, X } from "lucide-react";
import { useDeferredValue, useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { SwitchRow } from "./settings-parts";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { ActivityTypePicker } from "./list-picker";
import { Textarea } from "@/components/ui/textarea";
import { withRememberedLogAs } from "../domain/log-as";
import { exampleSafeImportFitlog, countFitlogStarts, extractFitlogBlocks, fitlogRequest, isPlainPlan, isReadingNote, parseFitlogBatchWithRecovery, parseFitlogWithRecovery, plainImportWarning, suggestFitlogFix } from "../interchange/fitlog";
import { MovesList } from "./crossfit-card";
import { isCrossfit, wodHeading, wodOf, workoutFromWod } from "../domain/crossfit";
import { validMeasurementDate } from "../domain/training-workflow";
import { loadTimesReps, minutesText } from "../domain/training-metrics";
import { sanitizeActivityForTypeChange } from "../domain/activity-logging";
import { previewSegmentRows } from "../domain/activity-segments";
import { activityPlanLine } from "../domain/plan-lines";
import { selectedActiveWorkout } from "../domain/workout-transitions";
import { computeExerciseImportDiff, summarizeWorkoutImportDiff } from "../domain/import-diff";
import { localDate, type TrainingState, type WorkoutSession } from "../domain/training-types";
import { distanceText, inMetres, setTypeText, supersetGroupExercises, supersetLabels } from "../domain/completion";
import { restShown } from "../domain/superset-guide";
import { MobilityMoves, copyText, countLabel, formatDate, orderedWorkoutBlocks } from "./shared";
import { RunPlan } from "./run-plan";

type ImportMode = "single" | "week" | "template";

/** " · 60s rest", or for a superset one shared rest on its last exercise. */
const restText = (workout: WorkoutSession, exercise: WorkoutSession["exercises"][number]) => {
  const rest = restShown(exercise, supersetGroupExercises(workout, exercise.supersetId));
  return rest ? ` · ${rest.seconds}s ${rest.words === "rest" ? "rest" : `rest ${rest.words}`}` : "";
};
const supersetCount = (workout: WorkoutSession) => new Set([...supersetLabels(workout).values()].map((label) => label.replace(/\d+$/, ""))).size;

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
  const [batchSkipped, setBatchSkipped] = useState<Array<{ index: number; name: string; error: string }>>([]);
  const [addBatchToSplit, setAddBatchToSplit] = useState(false);
  const [error, setError] = useState("");
  const [keepImportedDate, setKeepImportedDate] = useState(true);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState("");
  /** Shown only when this device blocks copying. */
  const [manualRequest, setManualRequest] = useState("");

  const deferredText = useDeferredValue(text);
  /** Names already in use keep a number in front, such as "1. My own lift". */
  const knownNames = useMemo(() => [...new Set([...state.customExercises ?? [], ...state.workouts.flatMap((workout) => workout.exercises)].map((item) => item.name.trim().toLowerCase()))].sort().join("\n"), [state.customExercises, state.workouts]);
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
      setManualRequest("");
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
    // Compared as text, so saving something else does not read the paste again and undo changed dates.
    const known = new Set(knownNames.split("\n"));
    if (deferredText.length > 500_000) {
      setPreview(null);
      setBatchPreview(null);
      setBatchSkipped([]);
      setError("Import text is too large (over 500 KB). Paste one workout or week at a time.");
      return;
    }
    let blockCount = 0;
    // One cut-off day in a week is left out by name; the others can still be saved.
    try { blockCount = extractFitlogBlocks(deferredText).length; } catch { blockCount = countFitlogStarts(deferredText); }
    if (destination === "template" || blockCount > 1) {
      try {
        const parsed = parseFitlogBatchWithRecovery(deferredText, state.settings.defaultUnit, state.exerciseAliases, known);
        setBatchPreview(parsed.workouts.map((workout) => withRememberedLogAs(workout, state.customExercises)));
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
    // "20 min AMRAP: 5 pull-ups, 10 push-ups" straight from a gym's board or a chat.
    const board = blockCount === 0 && !/\[FITLOG/i.test(deferredText) ? workoutFromWod(deferredText, state.settings.defaultUnit, state.settings.defaultRestSec) : null;
    if (board) {
      setPreview(board);
      setBatchPreview(null);
      setBatchSkipped([]);
      setError("");
      return;
    }
    try {
      setPreview(withRememberedLogAs(parseFitlogWithRecovery(deferredText, state.settings.defaultUnit, state.exerciseAliases, known), state.customExercises));
      setBatchPreview(null);
      setBatchSkipped([]);
      setError("");
    } catch (cause) {
      setPreview(null);
      setBatchPreview(null);
      setBatchSkipped([]);
      setError(cause instanceof Error ? cause.message : "This workout could not be read.");
    }
  }, [open, deferredText, destination, state.settings.defaultUnit, state.settings.defaultRestSec, state.exerciseAliases, knownNames, state.customExercises]);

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
    ...batchSkipped.map((item) => /is cut off/.test(item.error)
      ? `${item.error.replace(/: missing closing.*$/, "")}, so it was left out. Ask your AI to send it again.`
      : `Workout ${item.index}${item.name ? ` (${item.name})` : ""} was left out. ${item.error}`),
    ...(batchPreview ?? []).flatMap((workout, index) =>
      (workout.importWarnings ?? []).map((warning) => `${workout.name || `Workout ${index + 1}`}: ${plainImportWarning(warning)}`),
    ),
    ...batchDiffWarnings,
  ];
  const invalidBatchDates = resolvedMode === "week" && Boolean(batchPreview?.some((item) => !validMeasurementDate(item.date)));
  const duplicateBatchDates = useMemo(() => {
    if (resolvedMode !== "week" || !batchPreview) return false;
    const validDates = batchPreview.map((item) => item.date).filter((d) => validMeasurementDate(d));
    return new Set(validDates).size < validDates.length;
  }, [resolvedMode, batchPreview]);
  const singleWarnings = (preview?.importWarnings ?? []).map(plainImportWarning), notes = singleWarnings.filter(isReadingNote), missing = singleWarnings.filter((warning) => !isReadingNote(warning));
  const singleHasReviewables = Boolean(missing.length || singleDiffWarnings.length);
  const plain = Boolean(error) && isPlainPlan(text);
  const copyRequest = async (plan: string) => {
    const request = fitlogRequest(plan);
    if (await copyText(request)) { setManualRequest(""); toast.success(plan ? "Copied. Paste it into your AI chat" : "Copied. Send it with your photo"); }
    else setManualRequest(request);
  };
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
            Paste your plan
          </DialogTitle>
          <DialogDescription className="text-sm text-white/55">
            Copy the whole FITLOG reply. You check it before anything is saved.
          </DialogDescription>
        </DialogHeader>

        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-5" inert={saving}>
          <div className="choice-chips" role="group" aria-label="Save destination">
            <button type="button" aria-pressed={destination === "workout"} className={destination === "workout" ? "active" : ""} onClick={() => setDestination("workout")}>
              Workout or week
            </button>
            <button type="button" aria-pressed={destination === "template"} className={destination === "template" ? "active" : ""} onClick={() => setDestination("template")}>
              Template
            </button>
          </div>
          {saveError && <p role="alert" className="text-sm text-red-200">{saveError}</p>}
          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="field-label">Your AI’s whole reply</span>
              <div className="flex items-center gap-2">
                <Button type="button" size="sm" variant="outline" onClick={() => void handlePasteFromClipboard()} disabled={saving} className="min-h-11 gap-1.5 border-white/15 bg-white/[0.04] px-2.5 text-xs font-bold text-white hover:bg-white/10">
                  <Clipboard className="size-3.5" /> Paste
                </Button>
                {!text.trim() && (
                  <Button type="button" size="sm" variant="ghost" onClick={() => onTextChange(exampleSafeImportFitlog(state.settings.defaultUnit))} className="min-h-11 px-2 text-xs font-semibold text-[var(--lime)]">
                    Try an example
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
              placeholder={"Paste the whole reply here. It has [FITLOG:3] in it.\n\nA CrossFit workout works too:\n20 min AMRAP: 5 pull-ups, 10 push-ups"}
              className={`${hasPreview ? "min-h-24" : "min-h-44"} resize-y border-white/10 bg-black/20 font-mono text-base leading-6 text-white placeholder:text-white/25`}
            />
          </div>
          {plain && (
            <div className="plain-plan" role="group" aria-label="Help with a plan in normal words">
              <strong>This is written in normal words</strong>
              <p>Any AI chat can turn it into something the app reads. Copy this, send it there, then paste the answer here.</p>
              <Button type="button" onClick={() => void copyRequest(text)} className="today-main-button"><Copy /> Copy it for my AI chat</Button>
            </div>
          )}
          {!text.trim() && <button type="button" className="photo-help" onClick={() => void copyRequest("")}><Camera aria-hidden="true" /><span><strong>Got a photo of a workout?</strong><small>Copy a request for your AI chat, send it with the photo, then paste the answer here.</small></span><Copy aria-hidden="true" /></button>}
          {manualRequest && <label className="field-label block">Select all of this and copy it<Textarea readOnly value={manualRequest} onFocus={(event) => event.target.select()} className="mt-1.5 max-h-40 border-white/10 bg-black/25 text-base" /></label>}
          {error && !plain && (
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
                    <p className="text-sm font-bold text-[var(--lime)]">
                      {missing.length ? "Check before saving" : "Ready to import"}
                    </p>
                    <h3 className="mt-2 text-xl font-black tracking-[-0.035em]">{preview.name}</h3>
                    {preview.name.startsWith("Example session") && <p className="mt-2 text-sm leading-6 text-white/60">Example only. Edit loads after starting if needed.</p>}
                    <p className="mt-1 text-sm text-white/60">{formatDate(preview.date)}</p>
                  </div>
                  <Badge className={missing.length ? "border-amber-300/20 bg-amber-300/10 text-amber-100" : "border-[var(--lime)]/20 bg-[var(--lime)]/10 text-[var(--lime)]"}>
                    {missing.length ? "Warnings" : preview.importFingerprint ? "Valid FITLOG" : "CrossFit"}
                  </Badge>
                </div>
                {preview.coachNotes && <p className="coach-cue mt-3"><strong>Session coach cue</strong>{preview.coachNotes}</p>}
                {preview.date < localDate() && (
                  <div className="mt-3 rounded-xl border border-amber-300/25 bg-amber-300/[0.08] p-3 text-sm text-amber-100">
                    <p>This plan is dated in the past ({formatDate(preview.date)}).</p>
                    <SwitchRow label={`Keep ${formatDate(preview.date)} when starting`} checked={keepImportedDate} onChange={setKeepImportedDate} />
                  </div>
                )}
              </div>
              {notes.length > 0 && (
                <div className="rounded-xl border border-white/10 bg-white/[0.035] p-3 text-sm text-white/75">
                  <strong className="text-white/90">How it was read</strong>
                  <ul className="mt-1 list-disc space-y-1 pl-5">{notes.map((note) => <li key={note}>{note}</li>)}</ul>
                </div>
              )}
              {singleHasReviewables ? (
                <div className="rounded-xl border border-amber-300/20 bg-amber-300/[0.06] p-3 text-sm text-amber-100/85">
                  <strong>Heads up</strong>
                  <ul className="mt-1 list-disc space-y-1 pl-5">
                    {missing.map((warning) => <li key={warning}>{warning}</li>)}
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
                  <p className="font-bold">{supersetLabels(preview).has(block.exercise.id) && <span className="superset-badge mr-1.5">{supersetLabels(preview).get(block.exercise.id)}</span>}{block.exercise.name}</p>
                  <p className="mt-1 text-sm text-white/60">
                    {countLabel(block.exercise.sets.length, "set")}{restText(preview, block.exercise)}
                  </p>
                  <ExerciseDiffBlock state={state} exercise={block.exercise} />
                  <div className="mt-3 flex flex-wrap gap-2">
                    {block.exercise.sets.map((set) => (
                      <span key={set.id} className="rounded-lg bg-black/25 px-2.5 py-1.5 text-xs text-white/65">
                        {loadTimesReps(set, set.plannedWeight, set.plannedReps, "")}{set.warmup ? " · Warm-up" : ""}{setTypeText(set) && ` · ${setTypeText(set)}`}{set.plannedRpe ? ` · target RPE ${set.plannedRpe}` : set.plannedRir ? ` · target RIR ${set.plannedRir}` : ""}
                      </span>
                    ))}
                  </div>
                  {block.exercise.coachNotes && <p className="coach-cue mt-3"><strong>Coach cue</strong>{block.exercise.coachNotes}</p>}
                </div>
              ) : (
                <div key={block.activity.id} className="rounded-xl border border-white/8 bg-white/[0.025] p-4">
                  <p className="min-w-0 font-bold">{block.activity.name}</p>
                  <div className="mt-2"><ActivityTypePicker label={`Category for ${block.activity.name}`} value={block.activity.activityType} onChange={(type) => setPreview((current) => current ? { ...current, cardio: current.cardio.map((item) => item.id === block.activity.id ? sanitizeActivityForTypeChange(item, type) : item) } : current)} /></div>
                  <p className="mt-1 text-sm text-white/60">
                    {block.activity.plannedDurationMin ? minutesText(block.activity.plannedDurationMin) : block.activity.segments?.length ? `${block.activity.segments.length} intervals` : "No set time"}
                    {block.activity.plannedDistanceKm ? ` · ${distanceText(block.activity.plannedDistanceKm, inMetres(block.activity.activityType))}` : ""}
                    {block.activity.intensity ? ` · ${block.activity.intensity}` : ""}
                    {block.activity.ruckLoad !== null ? ` · Pack load ${block.activity.ruckLoad} ${block.activity.ruckLoadUnit}` : ""}
                    {(block.activity.effortRestSec ?? 0) > 0 ? ` · Rest ${block.activity.effortRestSec}s` : ""}
                  </p>
                  {block.activity.segments?.length ? <ul className="import-preview-lines mt-3 grid gap-1.5 text-xs text-white/80">{previewSegmentRows(block.activity.segments).map((row, index) => <li key={index} className={row.heading ? "preview-repeat-head" : `rounded-lg border border-white/7 bg-black/25 px-2.5 py-1.5${row.nested ? " preview-nested" : ""}`}>{row.text}</li>)}</ul> : null}
                  {block.activity.notes && ["yoga", "grappling", "soccer", "water_polo"].includes(block.activity.activityType) ? <p className="mt-1 text-sm text-white/60">Notes: {block.activity.notes.length > 100 ? `${block.activity.notes.slice(0, 100).trimEnd()}…` : block.activity.notes}</p> : null}
                  {isCrossfit(block.activity) ? <div className="mt-3"><p className="mb-2 text-sm font-bold">{wodHeading(wodOf(block.activity))}</p><MovesList wod={wodOf(block.activity)} /></div> : block.activity.intervals && <RunPlan text={block.activity.intervals} />}
                  {!!block.activity.efforts?.length && <ol className="mt-3 flex flex-wrap gap-2 text-xs text-white/80">{block.activity.efforts.map((e, index) => <li key={e.id} className="rounded-lg border border-white/7 bg-black/25 px-2.5 py-1.5">{index + 1}. {[e.plannedDistanceM !== null ? `${e.plannedDistanceM} m` : "", e.plannedDurationSec !== null ? `${e.plannedDurationSec} sec` : "", e.plannedLoad !== null ? `${e.plannedLoad} ${block.activity.effortLoadUnit ?? "lb"}` : "", e.plannedLevel != null ? `level ${e.plannedLevel}` : ""].filter(Boolean).join(" · ")}</li>)}</ol>}
                  <MobilityMoves moves={block.activity.mobilityMoves} className="mt-3" />
                  {block.activity.coachNotes && <p className="coach-cue mt-3"><strong>Coach cue</strong>{block.activity.coachNotes}</p>}
                </div>
              ))}
            </div>
          ) : batchPreview ? (
            <div className="space-y-4">
              <div className="rounded-2xl border border-[var(--lime)]/20 bg-[var(--lime)]/[0.055] p-5">
                <p className="text-sm font-bold text-[var(--lime)]">
                  {resolvedMode === "template" ? "Save as templates" : "Multi-day schedule"}
                </p>
                <h3 className="mt-1 text-xl font-black tracking-[-0.035em]">
                  {batchSkipped.length ? `Found ${batchPreview.length} of ${countLabel(batchPreview.length + batchSkipped.length, "workout")}` : `Found ${countLabel(batchPreview.length, "workout")}`}
                </h3>
                {resolvedMode === "template" && (
                  <SwitchRow label="Also add to split rotation on Today" checked={addBatchToSplit} onChange={setAddBatchToSplit} />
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
                          {[item.exercises.length ? `${countLabel(item.exercises.length, "exercise")} · ${countLabel(setsCount, "set")}` : "", supersetCount(item) ? countLabel(supersetCount(item), "superset") : "", item.cardio.length ? countLabel(item.cardio.length, "activity", "activities") : ""].filter(Boolean).join(" · ")}
                          {dup ? " · Already imported before" : ""}
                        </p>
                        {item.cardio.map((activity) => {
                          const line = activityPlanLine(activity);
                          return <p key={activity.id} className="mt-1 text-sm text-white/80">{activity.name}{line ? ` · ${line}` : ""}</p>;
                        })}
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
                        {diffSummary.upCount > 0 && <span className="import-diff-badge import-diff-badge--up">{diffSummary.upCount} progressed</span>}
                        {diffSummary.downCount > 0 && <span className="import-diff-badge import-diff-badge--down">{diffSummary.downCount} lower</span>}
                        {diffSummary.changedCount > diffSummary.upCount + diffSummary.downCount && <span className="import-diff-badge">{diffSummary.changedCount - diffSummary.upCount - diffSummary.downCount} changed</span>}
                        {diffSummary.warningCount > 0 && <span className="import-diff-badge import-diff-badge--warn">{diffSummary.warningCount} big change{diffSummary.warningCount === 1 ? "" : "s"}</span>}
                      </div>
                    )}
                    {item.exercises.length > 0 && (
                      <details className="coverage-method">
                        <summary>Exercises ({item.exercises.length})</summary>
                        <div className="mt-2 space-y-2">
                          {item.exercises.map((ex) => (
                            <div key={ex.id} className="rounded-lg border border-white/8 bg-black/20 p-2.5 text-xs">
                              <p className="font-bold text-white/90">{supersetLabels(item).has(ex.id) && <span className="superset-badge mr-1.5">{supersetLabels(item).get(ex.id)}</span>}{ex.name} · {countLabel(ex.sets.length, "set")}</p>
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
