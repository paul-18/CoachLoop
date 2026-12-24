"use client";

import { Activity, ArrowLeft, ArrowLeftRight, Calculator, Check, ChevronDown, ChevronUp, CopyPlus, Dumbbell, Minus, MoreHorizontal, Pause, Pencil, Play, Plus, Sun, Trash2, Volume2, VolumeX, X } from "lucide-react";
import { PlateKeypadSheet } from "./plate-keypad-sheet";
import { ExerciseActivityPicker, ExerciseThumbPreviewDialog } from "./exercise-picker";
import { ExerciseThumb } from "./exercise-thumb";
import { activityTypeSvg, buildWorkoutItemFromCatalog, findCatalogMatch, getCachedExerciseCatalog, loadExerciseCatalog, trackingShortLabel, type CatalogExercise, type PickerCategory } from "../domain/exercise-catalog";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";

import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from "@/components/ui/alert-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { DropdownMenu, DropdownMenuTrigger, DropdownMenuContent, DropdownMenuItem } from "@/components/ui/dropdown-menu";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";

import { Textarea } from "@/components/ui/textarea";

import { ExerciseSubstitution } from "./exercise-substitution";
import { moveBlock, moveBlockLater, substituteExercise, incrementKey, matchedPreviousSetValues, linkSupersetWithNext, unlinkSuperset } from "../domain/training-workflow";
import { workoutPersonalRecords, type SetPersonalRecord } from "../domain/personal-records";
import { activityEffortSummary, activityLoggingStyle, completeActivityEffort, effortHasData, makeActivityEffort, sanitizeActivityForTypeChange } from "../domain/activity-logging";

import { completedSetValues, convertWeight, roundConvertedWeight, exerciseIdentity, formatLoad, performedReps, performedWeight, performedDuration, performedDistance, formatMeasure, minutesText, displayedDistance } from "../domain/training-metrics";

import { makeBlankExercise, makeSet, uid, type CardioEntry, type CustomExerciseEntry, type ExerciseBlock, type LoadType, type TrainingSet, type TrainingState, type Unit, type WeightMode, type WorkoutSession } from "../domain/training-types";
import type { ActivitySegment } from "../domain/training-types";

import { MobilityMoves, DecimalInput, countLabel, formatDate, formatDuration, orderedWorkoutBlocks } from "./shared";
import { insertExerciseSet } from "../domain/exercise-sets";
import { asHoldResult, isTimedHold } from "../domain/rep-target";
import { editedSet, setEvidenceError } from "../domain/completion";
import { normalizedBlockOrder } from "../domain/block-order";
import { WorkoutDateDialog } from "./workout-date-dialog";
import { dropSetFollows, duplicateExerciseEntries, emptyFinishMessage, exerciseProgressCopy, hasSessionWork, markTypedActivitiesComplete, nextOpenBlock, nextRestTarget, setDisplayNumbers, shouldAutoStartRestForSet, shouldPromptForUnconfirmedActuals, supersetGroupExercises, supersetLabels, unconfirmedActualActivities, unconfirmedActualKey, workoutCompletionSummary, workoutProgressCopy, activityStillOpen, nonSubstitutedWorkoutSets, swappedOriginalExerciseMap } from "../domain/completion";
import { unusualActivityWarning, unusualSaveLabel, unusualWorkoutWarning } from "../domain/activity-plausibility";
import { planDifferences } from "../domain/plan-review";
import { RunPlan } from "./run-plan";
import { IntervalRun, IntervalSetup, PlanBar, runWasStarted } from "./interval-run";
import { useWakeLock } from "../pwa/use-wake-lock";
import { playRestChime, suspendRestChime, unlockRestAudio } from "../pwa/rest-chime";
import { exerciseMemory, type ExerciseMemory, type PriorEntry } from "../domain/exercise-memory";
import { ExerciseMemoryCard } from "./exercise-memory-card";
import { announceRestComplete, restDeadlineKey, restSourceKey } from "../pwa/rest-notice";
import { addGroupIteration, completeActivity, completeSegmentGroup, completeSegmentGroupIteration, duplicateSegmentOrGroup, formatMmSs, moveSegmentBlock, moveUngroupedSegmentAcrossBlocks, parseMmSs, parsePlanTextToSegments, preserveUneditedDualMetric, preserveUneditedDualMetrics, removeLastUncompletedGroupIteration, resolveUnknownSegments, segmentCountLabel, segmentCounts, segmentGroupProgress, segmentHasTypedActual, segmentLabelError, segmentMismatch, segmentPhase, segmentPlanText, segmentUnits, summarizeSegmentsToPlanLine, updateGroupUncompletedPattern, type SegmentUnit } from "../domain/activity-segments";

type SegmentSummarySnapshot = {
  actualDurationMin: number | null;
  actualDistanceKm: number | null;
  completedAsPlanned: boolean;
};

type SegmentStepperUpdateOpts = {
  completed?: boolean;
  restoreSummary?: SegmentSummarySnapshot;
};

const cardProgress = (text: string) => text.replace(/\bworking\b/g, "sets").replace(/\bwarm-up done\b/g, "warm-up");
/** The header leaves warm-ups out while there is something else to count; each exercise still shows its own. */
function headerProgress(text: string): string {
  const parts = cardProgress(text).split(" · ");
  const rest = parts.filter((part) => !part.endsWith("warm-up"));
  return (rest.length ? rest : parts).join(" · ");
}

function compactSetSummary(sets: TrainingSet[]) {
  const groups: Array<{ load: string; reps: string[] }> = [];
  for (const set of sets.filter((item) => item.completed && !item.warmup)) {
    const load = formatLoad(set.loadType, performedWeight(set), set.unit, set.weightMode);
    const last = groups.at(-1);
    if (last?.load === load) last.reps.push(performedReps(set) || "—");
    else groups.push({ load, reps: [performedReps(set) || "—"] });
  }
  return groups.map(({ load, reps }) => `${load.replace(/ total$/, "")} × ${reps.every((rep) => rep === reps[0]) ? `${reps[0]}${reps.length > 1 ? ` (${reps.length} sets)` : ""}` : reps.join("/")}`).join(" · ");
}

export function UnconfirmedActualsPrompt({ activities, onMarkAndFinish, onFinishIncomplete, onReturn, disableFinishIncomplete = false }: {
  activities: Array<{ id: string; name: string }>;
  onMarkAndFinish: () => void;
  onFinishIncomplete: () => void;
  onReturn: () => void;
  disableFinishIncomplete?: boolean;
}) {
  return <div className="grid gap-3">
    <p>These activities have results entered, but they are not marked complete. The numbers stay either way.</p>
    <ul className="list-disc pl-5 text-sm text-white/75">{activities.map((activity) => <li key={activity.id}>{activity.name}</li>)}</ul>
    <div className="grid gap-2">
      <Button type="button" onClick={onMarkAndFinish} className="bg-[var(--lime)] text-[#11140d]">Mark complete and finish</Button>
      <Button type="button" variant="outline" disabled={disableFinishIncomplete} onClick={onFinishIncomplete}>Finish and leave them incomplete</Button>
      <Button type="button" variant="ghost" onClick={onReturn}>Back to the workout</Button>
    </div>
  </div>;
}

import { CoachCue, WorkoutVolume } from "./workout-badges";
export { CoachCue, WorkoutVolume } from "./workout-badges";

function IntervalCountdownButton({ segmentId, durationSec, soundEnabled = true }: { segmentId: string; durationSec: number; soundEnabled?: boolean }) {
  const resetKey = `${segmentId}:${durationSec}`;
  const [prevResetKey, setPrevResetKey] = useState(resetKey);
  const [remaining, setRemaining] = useState(durationSec);
  const [running, setRunning] = useState(false);
  const deadlineRef = useRef<number | null>(null);
  const soundEnabledRef = useRef(soundEnabled);
  useEffect(() => {
    soundEnabledRef.current = soundEnabled;
  }, [soundEnabled]);
  if (resetKey !== prevResetKey) {
    setPrevResetKey(resetKey);
    setRemaining(durationSec);
    setRunning(false);
    deadlineRef.current = null;
  }
  useEffect(() => {
    if (!running) {
      deadlineRef.current = null;
      return;
    }
    if (deadlineRef.current === null) {
      deadlineRef.current = Date.now() + Math.max(1, remaining) * 1000;
    }
    const tick = () => {
      const deadline = deadlineRef.current;
      if (deadline === null) return;
      const secsLeft = Math.max(0, Math.ceil((deadline - Date.now()) / 1000));
      setRemaining(secsLeft);
      if (secsLeft <= 0) {
        deadlineRef.current = null;
        setRunning(false);
        if (soundEnabledRef.current) playRestChime();
        toast.success("Interval complete");
      }
    };
    const id = window.setInterval(tick, 250);
    return () => window.clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [running]);
  return (
    <Button
      type="button"
      variant="outline"
      size="sm"
      aria-label={running ? `Pause interval timer (${formatDuration(remaining)})` : `Start interval timer (${formatDuration(remaining)})`}
      onClick={() => {
        if (soundEnabled) unlockRestAudio();
        if (running) {
          deadlineRef.current = null;
          setRunning(false);
          return;
        }
        const startFrom = remaining <= 0 ? durationSec : remaining;
        if (remaining <= 0) setRemaining(durationSec);
        deadlineRef.current = Date.now() + Math.max(1, startFrom) * 1000;
        setRunning(true);
      }}
      className="min-h-10 shrink-0 gap-1.5 border-white/15 bg-black/25 px-2.5 text-xs font-bold tabular-nums text-white"
    >
      {running ? <Pause className="size-3.5 text-[var(--lime)]" /> : <Play className="size-3.5 text-[var(--lime)]" />}
      {formatDuration(remaining)}
    </Button>
  );
}

function RestTimer({
  nextLabel,
  restUntil,
  onChange,
  measureRef,
  soundEnabled = true,
  visualCueEnabled = true,
  onToggleSound,
}: {
  nextLabel: string;
  restUntil: number | null;
  onChange: (value: number | null) => void;
  measureRef?: React.RefObject<HTMLDivElement | null>;
  soundEnabled?: boolean;
  visualCueEnabled?: boolean;
  onToggleSound?: () => void;
}) {
  const [now, setNow] = useState(() => Date.now());
  const [flashing, setFlashing] = useState(false);
  const firedForDeadlineRef = useRef<number | null>(null);
  const flashTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [restTotalSec, setRestTotalSec] = useState(90);
  const lastRestDeadlineRef = useRef<number | null>(null);
  useEffect(() => {
    if (!restUntil) {
      lastRestDeadlineRef.current = null;
      return;
    }
    const rem = Math.max(1, Math.ceil((restUntil - Date.now()) / 1000));
    const isNewDeadline = lastRestDeadlineRef.current !== restUntil;
    lastRestDeadlineRef.current = restUntil;
    if (isNewDeadline) {
      setRestTotalSec(rem);
    }
  }, [restUntil]);
  useEffect(() => () => {
    if (flashTimerRef.current !== null) clearTimeout(flashTimerRef.current);
  }, []);
  // Unlock the shared AudioContext on real gestures (e.g. the "Complete set"
  // tap) so the expiry beep can play later from the timer, not a gesture.
  useEffect(() => {
    document.addEventListener("pointerdown", unlockRestAudio);
    document.addEventListener("keydown", unlockRestAudio);
    return () => {
      document.removeEventListener("pointerdown", unlockRestAudio);
      document.removeEventListener("keydown", unlockRestAudio);
    };
  }, []);
  useEffect(() => {
    if (!restUntil) return;
    const tick = () => {
      const time = Date.now();
      setNow(time);
      if (time >= restUntil && document.visibilityState === "visible") {
        if (firedForDeadlineRef.current !== restUntil) {
          firedForDeadlineRef.current = restUntil;
          announceRestComplete(restUntil, soundEnabled, time);
          if (!soundEnabled && visualCueEnabled) {
            if (typeof navigator !== "undefined" && typeof navigator.vibrate === "function") {
              try { navigator.vibrate([120, 80, 180]); } catch { /* Best-effort tactile cue. */ }
            }
            setFlashing(true);
            if (flashTimerRef.current !== null) clearTimeout(flashTimerRef.current);
            flashTimerRef.current = setTimeout(() => {
              setFlashing(false);
              flashTimerRef.current = null;
            }, 950);
          }
        }
        onChange(null);
      }
    };
    tick();
    const whenVisible = () => { if (document.visibilityState === "visible") tick(); };
    const timer = window.setInterval(tick, 250);
    document.addEventListener("visibilitychange", whenVisible);
    window.addEventListener("pageshow", whenVisible);
    window.addEventListener("focus", whenVisible);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", whenVisible);
      window.removeEventListener("pageshow", whenVisible);
      window.removeEventListener("focus", whenVisible);
    };
  }, [restUntil, onChange, soundEnabled, visualCueEnabled]);
  const seconds = restUntil ? Math.ceil((restUntil - now) / 1000) : 0;
  const showBar = Boolean(restUntil && seconds > 0);
  const pct = restTotalSec > 0 ? Math.max(0, Math.min(100, (seconds / restTotalSec) * 100)) : 0;
  if (!showBar && !flashing) return null;
  return (
    <>
      {flashing && <div className="rest-complete-flash" aria-hidden="true" />}
      {showBar && (
        <div className="rest-timer" ref={measureRef}>
          <div className="rest-timer-inner">
            <div className="rest-timer-copy">
              <p className="text-xs font-bold text-white/55">Rest <span className="font-mono text-xl font-black tabular-nums text-white" role="timer" aria-label="Rest remaining">{formatDuration(seconds)}</span></p>
              <p className="rest-next">{nextLabel ? `Next: ${nextLabel}` : "All work complete"}</p>
            </div>
            <div className="flex shrink-0 items-center gap-1">
              {onToggleSound && <Button type="button" variant="ghost" size="icon-sm" className="min-h-11 min-w-11 text-white/70 hover:bg-white/8 hover:text-white" aria-label={soundEnabled ? "Mute rest timer chime" : "Unmute rest timer chime"} onClick={() => { if (soundEnabled) suspendRestChime(); else unlockRestAudio(); onToggleSound(); }}>{soundEnabled ? <Volume2 className="size-4" /> : <VolumeX className="size-4" />}</Button>}
              <Button variant="ghost" size="sm" onClick={() => onChange(null)}>Skip</Button>
            </div>
          </div>
          <div className="rest-timer-progress" style={{ width: `${pct}%` }} aria-hidden="true" />
        </div>
      )}
    </>
  );
}

const isBarbellExercise = (name: string) => {
  const value = name.toLowerCase();
  if (/dumbbell|machine|smith|kettlebell|cable/.test(value)) return false;
  return /barbell|bench press|deadlift|back squat|front squat|overhead press|military press/.test(value);
};

const isLegPress = (name: string) => /leg press/i.test(name);

function formatGroupedPlates(plates: number[]): string {
  const counts = new Map<number, number>();
  for (const p of plates) counts.set(p, (counts.get(p) ?? 0) + 1);
  const parts: string[] = [];
  counts.forEach((count, plate) => {
    parts.push(count > 1 ? `${plate} × ${count}` : `${plate}`);
  });
  return parts.join(" + ");
}

const plateColors: Record<string, string> = {
  "45": "#4f83ff",
  "35": "#ffcf4a",
  "25": "#5bd58b",
  "20": "#4f83ff",
  "15": "#ffcf4a",
  "10": "#5bd58b",
  "5": "#f3f3ef",
  "2.5": "#ef5d63",
  "1.25": "#a9b0a3",
};

interface SupersetPlateSpec {
  exerciseId: string;
  setId: string;
  supersetLabel?: string;
  supersetGroup?: ExerciseBlock[];
  exerciseName: string;
  total: number | null;
  unit: Unit;
  barWeight: number;
  isLegPress: boolean;
}

function plateSpecForExercise(
  exercise: ExerciseBlock,
  barWeightLb: number,
  barWeightKg: number,
  supersetLabel?: string,
): SupersetPlateSpec | null {
  const openSet = exercise.sets.find((s) => !s.completed && !s.skipped);
  if (!openSet || openSet.loadType !== "weighted" || openSet.weightMode !== "total") return null;
  const legPress = isLegPress(exercise.name);
  if (!legPress && !isBarbellExercise(exercise.name)) return null;
  const total = openSet.completedAsPlanned ? openSet.plannedWeight : openSet.actualWeight ?? openSet.plannedWeight;
  const barWeight = legPress ? 0 : (openSet.unit === "lb" ? barWeightLb : barWeightKg);
  if (total === null || !Number.isFinite(total) || total > 5000 || total <= 0 || !Number.isFinite(barWeight) || barWeight < 0 || (!legPress && total < barWeight)) return null;
  return {
    exerciseId: exercise.id,
    setId: openSet.id,
    supersetLabel,
    exerciseName: exercise.name,
    total,
    unit: openSet.unit,
    barWeight,
    isLegPress: legPress,
  };
}

function PlateVisualizer({
  total,
  unit,
  barWeight,
  isLegPress = false,
  supersetLabel,
  exerciseName,
}: {
  total: number | null;
  unit: Unit;
  barWeight: number;
  isLegPress?: boolean;
  supersetLabel?: string;
  supersetGroup?: ExerciseBlock[];
  exerciseName?: string;
}) {
  if (total === null || !Number.isFinite(total) || total > 5000 || total <= 0 || !Number.isFinite(barWeight) || barWeight < 0 || (!isLegPress && total < barWeight)) return null;
  const available = unit === "lb" ? [45, 35, 25, 10, 5, 2.5, 1.25] : [25, 20, 15, 10, 5, 2.5, 1.25];
  const prefix = (supersetLabel || exerciseName) ? (
    <span className="inline-flex items-center gap-1.5 mr-1">
      {supersetLabel && <span className="superset-badge">{supersetLabel}</span>}
      {exerciseName && <span className="text-xs font-bold text-white/80">{exerciseName}</span>}
    </span>
  ) : null;

  if (isLegPress) {
    let remaining = total;
    const plateCounts: Array<{ plate: number; count: number }> = [];
    for (const plate of available) {
      const count = Math.floor((remaining + 0.001) / plate);
      if (count > 0) {
        plateCounts.push({ plate, count });
        remaining -= count * plate;
      }
    }

    return (
      <div className="plate-visualizer" aria-label={`${exerciseName ? `${exerciseName}: ` : ""}Leg press plate loading for ${total} ${unit}`}>
        {prefix}
        {plateCounts.map(({ plate, count }, idx) => (
          <span key={plate} className="inline-flex items-center gap-1.5">
            {idx > 0 && <span className="text-xs text-white/55">+</span>}
            <span
              className="plate-disc"
              style={{ backgroundColor: plateColors[String(plate)] ?? "#4f83ff" }}
            >
              {plate}
            </span>
            <span className="text-xs font-bold text-white/90">× {count}</span>
          </span>
        ))}
        <span className="plate-copy">
          {total} {unit} total
          {remaining > 0.01 ? ` · ${remaining.toFixed(2).replace(/\.00$/, "")} ${unit} unfilled` : ""}
        </span>
      </div>
    );
  }

  let remaining = Math.max(0, (total - barWeight) / 2);
  const plates: number[] = [];
  for (const plate of available) {
    const count = Math.min(24 - plates.length, Math.floor((remaining + 0.001) / plate));
    for (let i = 0; i < count; i++) plates.push(plate);
    remaining -= count * plate;
  }
  const grouped = formatGroupedPlates(plates);

  return (
    <div className="plate-visualizer" aria-label={`${exerciseName ? `${exerciseName}: ` : ""}Barbell loading for ${total} ${unit}`}>
      {prefix}
      <span className="plate-bar" />
      {plates.map((plate, index) => (
        <span
          key={`${plate}-${index}`}
          className="plate-disc"
          style={{ backgroundColor: plateColors[String(plate)] ?? "#888f82" }}
        >
          {plate}
        </span>
      ))}
      <span className="plate-copy">
        {plates.length ? `${grouped} ${unit} per side` : `Empty ${barWeight} ${unit} bar`}
        {remaining > 0.01 ? ` · ${remaining.toFixed(2).replace(/\.00$/, "")} ${unit} unfilled` : ""}
      </span>
    </div>
  );
}

function EffortInput({
  id,
  value,
  isRir,
  placeholder = "—",
  onCommit,
}: {
  id: string;
  value: string;
  isRir: boolean;
  placeholder?: string;
  onCommit: (next: string) => void;
}) {
  const [draft, setDraft] = useState(value);
  const focused = useRef(false);
  useEffect(() => {
    if (!focused.current) setDraft(value);
  }, [value]);
  const isValidEffort = (raw: string) => {
    const trimmed = raw.trim();
    if (!trimmed) return true;
    const min = isRir ? 0 : 1;
    return /^\d+(?:\.\d+)?$/.test(trimmed) && Number(trimmed) >= min && Number(trimmed) <= 10;
  };
  return (
    <Input
      id={id}
      inputMode="decimal"
      value={draft}
      placeholder={placeholder}
      aria-invalid={!isValidEffort(draft) || undefined}
      onFocus={() => { focused.current = true; }}
      onChange={(event) => {
        setDraft(event.target.value);
      }}
      onKeyDown={(event) => {
        if (event.key === "Enter") {
          event.currentTarget.blur();
        }
      }}
      onBlur={() => {
        focused.current = false;
        let normalized = draft.trim();
        if (/^\d+\.$/.test(normalized)) normalized = normalized.slice(0, -1);
        if (isValidEffort(normalized)) {
          setDraft(normalized);
          if (normalized !== value) onCommit(normalized);
        } else {
          setDraft(value);
          toast.error(isRir ? "Actual RIR must be a number from 0 to 10" : "Actual RPE must be a number from 1 to 10");
        }
      }}
    />
  );
}

function SetRow({
  exerciseName,
  isNext,
  numberLabel,
  numberShort,
  set,
  pr,
  barWeightLb,
  barWeightKg,
  onChange,
  onToggle,
  onMatchPrevious,
  onToggleWarmup,
  onInsert,
  increment,
  onSkip,
  onRemove,
  showMixedUnit = false,
  timed = false,
}: {
  /** A hold such as a plank: a plain 45 is saved as 45 sec. */
  timed?: boolean;
  exerciseName: string;
  isNext: boolean;
  numberLabel: string;
  numberShort: string;
  set: TrainingSet;
  pr?: SetPersonalRecord;
  barWeightLb: number;
  barWeightKg: number;
  onChange: (changes: Partial<TrainingSet>) => void;
  onToggle: () => void;
  onMatchPrevious?: () => void;
  onToggleWarmup: () => void;
  onInsert: (position: "before" | "after") => void;
  increment?: number;
  onSkip: () => void;
  onRemove: () => void;
  showMixedUnit?: boolean;
}) {
  const [noteOpen, setNoteOpen] = useState(false);
  const [keypadOpen, setKeypadOpen] = useState(false);
  const optionsTrigger = useRef<HTMLButtonElement>(null);
  const context = `${exerciseName || "Unnamed exercise"}, ${numberLabel}`;
  const evidenceError = (set.completed || set.actualReps.trim() || set.rpe.trim() || set.rir.trim()) ? setEvidenceError(set) : null;
  const errorId = `evidence-${set.id}`;
  const targetEffort = set.plannedRpe ? `RPE ${set.plannedRpe}` : set.plannedRir ? `RIR ${set.plannedRir}` : "";
  const isSpecialType = Boolean(set.warmup || set.failure || set.dropSet);
  const badgePrefix = set.warmup ? "" : `${set.dropSet ? "D" : ""}${set.failure ? "F" : ""}`;
  const badgeLabel = `${badgePrefix}${numberShort}${set.notes ? "•" : ""}`;
  const badgeTone = set.warmup ? "" : set.failure ? "text-amber-200" : set.dropSet ? "text-sky-200" : "";
  const isNormalType = !isSpecialType;
  return (
    <>
    {/* [V152-2: SET-CARD-GRID] */}
    <div data-v152="set-card" className={`set-row compact-set-row ${set.warmup ? "is-warmup" : ""} ${set.failure ? "is-failure" : ""} ${set.dropSet ? "is-drop-set" : ""} ${set.completed ? "is-complete" : set.skipped ? "is-skipped" : ""} ${isNext ? "is-next" : ""}`} role="group" aria-label={`${context}${isNext ? ", next unfinished set" : ""}`}>
      <DropdownMenu>
        <DropdownMenuTrigger asChild><Button ref={optionsTrigger} variant="ghost" className="set-number" aria-label={`Options for ${context}${pr ? `, ${pr.label}` : ""}${targetEffort ? `, target ${targetEffort}` : ""}${set.failure ? ", failure set" : ""}${set.dropSet ? ", drop set" : ""}${set.notes ? ", note recorded" : ""}`}><span className={`set-number-top ${badgeTone}`}>{badgeLabel}</span>{pr ? <span className="set-pr-badge" title={pr.summary}>PR</span> : !isSpecialType && targetEffort ? <small className="set-target-effort" title={`Target ${targetEffort}`}>{set.plannedRpe ? `@${set.plannedRpe}` : `R${set.plannedRir}`}</small> : null}</Button></DropdownMenuTrigger>
        <DropdownMenuContent side="top" align="start" sideOffset={8} collisionPadding={{ top: 132, bottom: 16 }} className="border-white/10 bg-[#20231e] text-white">
          <div className="mb-1 border-b border-white/10 px-1.5 pt-1 pb-2" role="group" aria-label="Set type">
            <span className="block px-1 pb-1.5 text-[11px] font-bold tracking-wider text-white/50 uppercase">Set type</span>
            <div className="grid grid-cols-4 gap-1">
              <button
                type="button"
                role="menuitemcheckbox"
                aria-checked={isNormalType}
                aria-label="Normal set"
                onClick={() => onChange({ warmup: false, failure: false, dropSet: false })}
                className={`min-h-11 rounded-lg border px-1.5 text-xs font-bold transition-colors ${isNormalType ? "border-white/30 bg-white/15 text-white" : "border-white/10 bg-black/25 text-white/65 hover:text-white"}`}
              >Norm</button>
              <button
                type="button"
                role="menuitemcheckbox"
                aria-checked={Boolean(set.warmup)}
                aria-label="Warm-up set"
                onClick={onToggleWarmup}
                className={`min-h-11 rounded-lg border px-1.5 text-xs font-bold transition-colors ${set.warmup ? "border-amber-300/40 bg-amber-300/20 text-amber-200" : "border-white/10 bg-black/25 text-white/65 hover:text-white"}`}
              >W</button>
              <button
                type="button"
                role="menuitemcheckbox"
                aria-checked={Boolean(set.failure)}
                aria-label="Failure set"
                onClick={() => onChange({ failure: !set.failure, ...(!set.failure ? { warmup: false } : {}) })}
                className={`min-h-11 rounded-lg border px-1.5 text-xs font-bold transition-colors ${set.failure ? "border-amber-400/50 bg-amber-400/25 text-amber-200" : "border-white/10 bg-black/25 text-white/65 hover:text-white"}`}
              >F</button>
              <button
                type="button"
                role="menuitemcheckbox"
                aria-checked={Boolean(set.dropSet)}
                aria-label="Drop set"
                onClick={() => onChange({ dropSet: !set.dropSet, ...(!set.dropSet ? { warmup: false } : {}) })}
                className={`min-h-11 rounded-lg border px-1.5 text-xs font-bold transition-colors ${set.dropSet ? "border-sky-400/50 bg-sky-400/25 text-sky-200" : "border-white/10 bg-black/25 text-white/65 hover:text-white"}`}
              >D</button>
            </div>
          </div>
          <DropdownMenuItem className="min-h-11" onSelect={() => onInsert("before")}><Plus /> Insert set before</DropdownMenuItem>
          <DropdownMenuItem className="min-h-11" onSelect={() => onInsert("after")}><Plus /> Insert set after</DropdownMenuItem>
          <DropdownMenuItem className="min-h-11" onSelect={onSkip}>{set.skipped ? "Unskip set" : "Skip this set"}</DropdownMenuItem>
          {!!increment && set.loadType !== "bodyweight" && <><DropdownMenuItem className="min-h-11" onSelect={() => onChange({actualWeight: Number(((set.actualWeight ?? set.plannedWeight ?? 0) + increment).toFixed(2)), loadType:"weighted"})}>+ {increment} {set.unit}</DropdownMenuItem><DropdownMenuItem className="min-h-11" onSelect={() => onChange({actualWeight: Number(Math.max(0,(set.actualWeight ?? set.plannedWeight ?? 0)-increment).toFixed(2)), loadType:"weighted"})}>− {increment} {set.unit}</DropdownMenuItem></>}
          {set.loadType === "weighted" && set.weightMode === "total" && <DropdownMenuItem className="min-h-11" onSelect={() => setKeypadOpen(true)}><Calculator /> Plate keypad</DropdownMenuItem>}
          {onMatchPrevious && <DropdownMenuItem className="min-h-11" onSelect={onMatchPrevious}><CopyPlus /> Match previous set</DropdownMenuItem>}
          <DropdownMenuItem className="min-h-11" onSelect={() => setNoteOpen(true)}>{set.notes ? "Edit set note" : "Add set note"}</DropdownMenuItem>
          {(set.completed || set.skipped) && <><DropdownMenuItem className="min-h-11" onSelect={() => { const unit: Unit = set.unit === "lb" ? "kg" : "lb"; const convert = (weight: number | null) => weight === null ? null : roundConvertedWeight(weight, set.unit, unit); onChange({ unit, actualWeight: convert(set.actualWeight), plannedWeight: convert(set.plannedWeight) }); }}>Switch unit to {set.unit === "lb" ? "kg" : "lb"}</DropdownMenuItem><DropdownMenuItem className="min-h-11" onSelect={() => { const unit: Unit = set.unit === "lb" ? "kg" : "lb"; onChange({ unit }); }}>Change unit label to {set.unit === "lb" ? "kg" : "lb"} (keep number)</DropdownMenuItem><DropdownMenuItem className="min-h-11" onSelect={() => onChange({ loadType: "bodyweight", actualWeight: null, plannedWeight: null })}>Switch to bodyweight</DropdownMenuItem><DropdownMenuItem className="min-h-11" onSelect={() => onChange({ loadType: "weighted", weightMode: "added" })}>Switch to added load</DropdownMenuItem></>}
          <DropdownMenuItem className="min-h-11 text-red-300" onSelect={onRemove}><Trash2 /> Remove set</DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      <label className="set-input">
        <span>Weight{showMixedUnit && set.loadType !== "bodyweight" ? ` (${set.unit})` : ""}{set.completed && set.completedAsPlanned ? " · Suggested" : ""}</span>
        <DecimalInput entryUnit={set.unit}
          min={0}
          max={5000}
          aria-label={`${context}, actual weight in ${set.unit === "lb" ? "pounds" : "kilograms"}${set.weightMode === "per_hand" ? " per hand" : set.weightMode === "added" ? " added" : " total"}${set.loadType === "bodyweight" ? ", bodyweight only" : ""}`}
          aria-describedby={evidenceError ? errorId : undefined}
          value={set.actualWeight}
          disabled={set.loadType === "bodyweight"}
          onValueChange={(actualWeight) => onChange({
            actualWeight,
            loadType: actualWeight === null ? set.loadType : "weighted",
          })}
          placeholder={set.loadType === "bodyweight" ? "BW" : set.plannedWeight === null ? "—" : String(set.plannedWeight)}
          className={set.actualWeight == null ? "is-target" : "has-actual"}
        />
      </label>
      <label className="set-input">
        <span>Reps</span>
        <Input
          id={`reps-${set.id}`}
          aria-label={`${context}, actual ${timed ? "time" : "reps"}`}
          aria-invalid={Boolean(evidenceError)}
          aria-describedby={evidenceError ? errorId : undefined}
          inputMode="numeric"
          pattern="[0-9]*"
          value={set.actualReps}
          onChange={(event) => onChange({ actualReps: event.target.value })}
          onBlur={() => { const trimmed = timed ? asHoldResult(set.actualReps, set.plannedReps) : set.actualReps.trim(); if (trimmed !== set.actualReps) onChange({ actualReps: trimmed }); }}
          placeholder={set.plannedReps || "—"}
          className={set.actualReps.trim() ? "has-actual" : "is-target"}
        />
      </label>
      <Button
        type="button"
        size="icon"
        onClick={onToggle}
        aria-label={set.completed ? `Mark ${context} incomplete` : set.skipped ? `Unskip ${context}` : `Complete ${context}`}
        aria-pressed={set.completed}
        className={set.completed ? "set-check complete" : set.skipped ? "set-check is-skipped" : "set-check"}
      >
        {set.skipped ? <span aria-label="Skipped">—</span> : <Check />}
      </Button>
    </div>
    <PlateKeypadSheet
      open={keypadOpen}
      onOpenChange={setKeypadOpen}
      exerciseName={exerciseName || "Barbell"}
      initialWeight={set.actualWeight ?? set.plannedWeight}
      unit={set.unit}
      barWeight={set.unit === "lb" ? barWeightLb : barWeightKg}
      onApply={(weight) => onChange({ actualWeight: weight, loadType: "weighted" })}
    />
    {evidenceError && <p id={errorId} className="px-3 text-xs text-amber-100" role="status" aria-live="polite">{context}: {set.completed ? "Older result needs review; its original text is preserved. " : "Incomplete draft: "}{evidenceError}</p>}
    <Dialog open={noteOpen} onOpenChange={setNoteOpen}><DialogContent onCloseAutoFocus={event => { event.preventDefault(); optionsTrigger.current?.focus(); }} className="border-white/10 bg-[#151713] text-white sm:max-w-sm"><DialogHeader><DialogTitle>{context} note</DialogTitle><DialogDescription className="text-white/50">Only for this set. Included in History and the summary for your AI.</DialogDescription></DialogHeader><Textarea aria-label={`Note for ${context}`} value={set.notes} onChange={(event) => onChange({ notes: event.target.value })} placeholder="Technique, pain, or what changed…" className="min-h-20 border-white/10 bg-black/20" /><Button type="button" onClick={() => setNoteOpen(false)} className="bg-[var(--lime)] text-[#11140d]">Done</Button></DialogContent></Dialog>
    </>
  );
}

function ExerciseEditor({
  nextSetId,
  exercise,
  previous,
  recentHistory,
  defaultUnit,
  barWeightLb,
  barWeightKg,
  defaultWeightStepLb = 5,
  defaultWeightStepKg = 2.5,
  collapsed = false,
  onToggleCollapse,
  onCollapseOthers,
  onChange,
  onCompleteSet,
  onRemove,
  onLater,
  onMoveUp,
  onMoveDown,
  canMoveUp,
  canMoveDown,
  onSubstitute,
  increment,
  personalRecords,
  supersetLabel,
  supersetGroup,
  supersetPlates,
  nextExerciseName,
  onLinkSuperset,
  onUnlinkSuperset,
  onNameBlur,
  swappedTo,
  suggestedNames = [],
  catalogSvg,
  catalogSubtitle,
  timedHold = false,
  iconStyle = "light",
  onPreviewThumb,
}: {
  exercise: ExerciseBlock;
  nextSetId?: string;
  previous: string | null;
  recentHistory: ExerciseMemory;
  defaultUnit: Unit;
  barWeightLb: number;
  barWeightKg: number;
  defaultWeightStepLb?: number;
  defaultWeightStepKg?: number;
  collapsed?: boolean;
  onToggleCollapse?: () => void;
  onCollapseOthers?: () => void;
  onChange: (exercise: ExerciseBlock) => void;
  onCompleteSet: (setId: string, seconds: number) => void;
  onRemove: () => void;
  onLater: () => void;
  onMoveUp: () => void;
  onMoveDown: () => void;
  canMoveUp: boolean;
  canMoveDown: boolean;
  onSubstitute: (anchor: HTMLButtonElement | null) => void;
  increment: number;
  onIncrement?: (value: number) => void;
  personalRecords?: Map<string, SetPersonalRecord>;
  supersetLabel?: string;
  supersetGroup?: ExerciseBlock[];
  supersetPlates?: SupersetPlateSpec[];
  isActiveSuperset?: boolean;
  nextExerciseName?: string;
  onLinkSuperset?: () => void;
  onUnlinkSuperset?: () => void;
  onNameBlur?: () => void;
  swappedTo?: string;
  suggestedNames?: string[];
  catalogSvg?: string | null;
  catalogSubtitle?: string;
  timedHold?: boolean;
  iconStyle?: "light" | "dark";
  onPreviewThumb?: (item: { name: string; svg?: string | null; subtitle?: string }) => void;
}) {
  const [historyOpen, setHistoryOpen] = useState(false);
  const [loadUnitOpen, setLoadUnitOpen] = useState(false);
  const exerciseOptionsRef = useRef<HTMLButtonElement>(null);
  const [showCompleted, setShowCompleted] = useState(false);
  const latestExercise = useRef(exercise);
  useLayoutEffect(() => { latestExercise.current = exercise; }, [exercise]);
  const handleNameChange = (name: string) => {
    const updatedAt = new Date().toISOString();
    const next = { ...latestExercise.current, name, updatedAt };
    latestExercise.current = next;
    onChange(next);
  };
  const handleNameBlur = () => {
    onChange({ ...latestExercise.current, updatedAt: new Date().toISOString() });
    onNameBlur?.();
  };
  const updateSet = (setId: string, changes: Partial<TrainingSet>) => {
    const updatedAt = new Date().toISOString();
    const current = latestExercise.current;
    const next = {
      ...current,
      updatedAt,
      sets: current.sets.map((set) => set.id === setId ? editedSet(set, changes, updatedAt) : set),
    };
    latestExercise.current = next;
    const before = current.sets.find(s => s.id === setId), after = next.sets.find(s => s.id === setId);
    if (before?.completed && after && !after.completed && setEvidenceError(after)) toast.info("This set is now incomplete. Correct its actual values and mark it complete again.");
    onChange(next);
  };
  const removeSet = (setId: string) => {
    const current = latestExercise.current;
    const removed = current.sets.find((set) => set.id === setId);
    if (!removed) return;
    const index = current.sets.findIndex((set) => set.id === setId);
    const next = { ...current, updatedAt: new Date().toISOString(), deletedSetIds: [...(current.deletedSetIds ?? []), setId], sets: current.sets.filter((set) => set.id !== setId) };
    latestExercise.current = next;
    onChange(next);
    const toastId = toast("Set removed", {
      action: { label: "Undo", onClick: () => {
        toast.dismiss(toastId);
        const latest = latestExercise.current;
        if (latest.sets.some((item) => item.id === removed.id)) return;
        const sets = [...latest.sets];
        sets.splice(Math.min(index, sets.length), 0, { ...removed, updatedAt: new Date().toISOString() });
        const restored = { ...latest, deletedSetIds: (latest.deletedSetIds ?? []).filter((id) => id !== removed.id), sets, updatedAt: new Date().toISOString() };
        latestExercise.current = restored;
        onChange(restored);
      } },
    });
  };
  const setNumbers = setDisplayNumbers(exercise.sets);
  const hasMixedUnits = new Set(exercise.sets.map((s) => s.unit)).size > 1;
  const quickPickNames = (() => {
    const q = exercise.name === "New exercise" ? "" : exercise.name.trim().toLowerCase();
    return suggestedNames
      .filter((n) => n.trim().toLowerCase() !== "new exercise" && n.toLowerCase() !== exercise.name.trim().toLowerCase() && (!q || n.toLowerCase().includes(q)))
      .slice(0, 6);
  })();
  const refSet = exercise.sets.find((set) => !set.completed && !set.skipped) ?? exercise.sets[0];
  const timed = isTimedHold(exercise.sets, timedHold);
  const setupRef = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    const onPointerDown = (event: PointerEvent) => {
      if (setupRef.current?.open && !setupRef.current.contains(event.target as Node)) {
        setupRef.current.open = false;
      }
    };
    document.addEventListener("pointerdown", onPointerDown);
    return () => document.removeEventListener("pointerdown", onPointerDown);
  }, []);
  const allDone = exercise.sets.length > 0 && exercise.sets.every((set) => set.completed || set.skipped);
  const completedBlockRef = useRef<HTMLButtonElement>(null);
  const wasAllDoneRef = useRef(allDone);
  useEffect(() => {
    // Finishing the last set removes the button that had focus; keep keyboard and VoiceOver users on this exercise.
    if (allDone && !wasAllDoneRef.current && (!document.activeElement || document.activeElement === document.body)) completedBlockRef.current?.focus({ preventScroll: true });
    wasAllDoneRef.current = allDone;
  }, [allDone]);
  const isSupersetPartner = Boolean(supersetGroup && supersetGroup.length > 1);
  const [expandSupersetSets, setExpandSupersetSets] = useState(false);
  const activeSupersetSet = isSupersetPartner && !allDone
    ? (exercise.sets.find((s) => !s.completed && !s.skipped) ?? exercise.sets[0])
    : undefined;
  const compactSuperset = Boolean(isSupersetPartner && !expandSupersetSets && !allDone && exercise.sets.length > 1 && activeSupersetSet);
  const visibleSetEntries = compactSuperset
    ? exercise.sets.map((set, index) => ({ set, index })).filter(({ set }) => set.id === activeSupersetSet!.id || Boolean(personalRecords?.has(set.id)))
    : exercise.sets.map((set, index) => ({ set, index }));
  const hasExercisePr = exercise.sets.some((set) => personalRecords?.has(set.id));
  if (allDone && !showCompleted) {
    const completedSets = exercise.sets.filter((set) => set.completed);
    const summary = compactSetSummary(exercise.sets);
    const progressLabel = swappedTo
      ? (completedSets.length > 0 ? `${exerciseProgressCopy(completedSets)} · Swapped to ${swappedTo}` : `Swapped to ${swappedTo}`)
      : `${exerciseProgressCopy(exercise.sets)}${summary ? ` · ${summary}` : ""}`;
    return <button ref={completedBlockRef} type="button" className="completed-block" onClick={() => setShowCompleted(true)} aria-label={`Review ${exercise.name}`}><span className="completed-block-icon">{exercise.sets.every(s=>s.completed) ? <Check /> : <span>—</span>}</span><span className="completed-block-copy"><strong>{supersetLabel && <span className="superset-badge mr-1.5">{supersetLabel}</span>}{exercise.name}{hasExercisePr && <span className="set-pr-badge ml-1.5">PR</span>}</strong><small className="exercise-card-progress">{progressLabel}</small></span><span className="completed-block-edit">Edit <ChevronDown /></span></button>;
  }
  if (collapsed && !allDone) {
    return <button type="button" className="completed-block activity-summary" onClick={onToggleCollapse} aria-label={`Expand ${exercise.name}`}><span className="completed-block-copy"><strong>{supersetLabel && <span className="superset-badge mr-1.5">{supersetLabel}</span>}{exercise.name}</strong><small className="exercise-card-progress">{exerciseProgressCopy(exercise.sets)}{previous ? ` · Last: ${previous}` : ""}</small></span><span className="completed-block-edit">Open <ChevronDown /></span></button>;
  }
  return (
    <Card className={`exercise-card gap-0 border-white/8 bg-[#171916] py-0 shadow-none ${allDone ? "is-complete" : ""} ${supersetLabel ? "is-superset-linked" : ""}`}>
      <CardHeader className={`gap-3 border-b border-white/7 px-4 ${compactSuperset ? "py-2.5" : "py-4"} sm:px-5`}>
          <div className="exercise-title-line">{supersetLabel && <span className="superset-badge" title={`Superset ${supersetLabel}`}>{supersetLabel}</span>}<Input
            value={exercise.name}
            onChange={(event) => handleNameChange(event.target.value)}
            onBlur={handleNameBlur}
            onKeyDown={(event) => { if (event.key === "Enter") { event.preventDefault(); event.currentTarget.blur(); } }}
            aria-label="Exercise name"
            data-long={exercise.name.length > 30 || undefined}
            className="exercise-name-input h-auto min-h-11 border-0 bg-transparent px-0 py-0 text-base font-black tracking-[-0.035em] shadow-none focus-visible:ring-2 sm:text-lg"
          /></div>
          <div className="exercise-control-line">
            {catalogSvg && (
              <button
                type="button"
                aria-label={`Preview illustration for ${exercise.name}`}
                onClick={() => onPreviewThumb?.({ name: exercise.name, svg: catalogSvg, subtitle: catalogSubtitle })}
                className="shrink-0 rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--lime)]"
              >
                <ExerciseThumb name={exercise.name} svg={catalogSvg} size={48} iconStyle={iconStyle} className="rounded-xl" />
              </button>
            )}
          <details ref={setupRef} className="exercise-setup"><summary aria-label={`Rest interval; ${exercise.restSec} seconds`}><strong>{exercise.restSec}s</strong><small>rest</small><ChevronDown /></summary><div className="exercise-options-row rest-only-popover">
            <div className="col-span-2 flex flex-wrap items-center gap-1.5">
              {[30, 60, 90, 120, 180].map((sec) => (
                <button
                  key={sec}
                  type="button"
                  aria-pressed={exercise.restSec === sec}
                  onClick={() => {
                    const next = { ...latestExercise.current, restSec: sec, updatedAt: new Date().toISOString() };
                    latestExercise.current = next;
                    onChange(next);
                  }}
                  className={exercise.restSec === sec ? "min-h-11 min-w-11 rounded-lg border border-[var(--lime)]/40 bg-[var(--lime)]/15 px-2.5 text-xs font-extrabold text-[var(--lime)]" : "min-h-11 min-w-11 rounded-lg border border-white/10 bg-black/25 px-2.5 text-xs font-bold text-white/75 hover:text-white"}
                >{sec}s</button>
              ))}
            </div>
            <div className="col-span-2 flex items-center gap-1.5">
              <Button type="button" size="sm" variant="outline" aria-label="Decrease rest 15 seconds" onClick={() => { const cur = latestExercise.current; const next = { ...cur, restSec: Math.max(0, cur.restSec - 15), updatedAt: new Date().toISOString() }; latestExercise.current = next; onChange(next); }} className="min-h-11 min-w-11 border-white/10 px-2.5 text-xs text-white">−15s</Button>
              <DecimalInput entryUnit="s"
                min={0}
                max={3600}
                aria-label="Custom rest seconds"
                value={exercise.restSec}
                onValueChange={(restSec) => { if (restSec !== null) { const next = { ...latestExercise.current, restSec, updatedAt: new Date().toISOString() }; latestExercise.current = next; onChange(next); } }}
                className="min-h-11 min-w-[44px] flex-1 border-white/10 bg-black/25 px-2 text-center text-base font-bold"
              />
              <Button type="button" size="sm" variant="outline" aria-label="Increase rest 15 seconds" onClick={() => { const cur = latestExercise.current; const next = { ...cur, restSec: Math.min(3600, cur.restSec + 15), updatedAt: new Date().toISOString() }; latestExercise.current = next; onChange(next); }} className="min-h-11 min-w-11 border-white/10 px-2.5 text-xs text-white">+15s</Button>
            </div>
            <p className="col-span-2 text-xs text-white/60">Applies to the next completed set.</p>
          </div></details>
        <div className="exercise-header-actions flex items-center gap-0">
          {exercise.sets.some((set) => !set.completed && !set.skipped) && (
            <Button type="button" variant="ghost" size="icon" className="swap-exercise-btn min-h-11 min-w-11 text-white/70 hover:bg-white/8 hover:text-white" aria-label={`Swap ${exercise.name}`} title={`Swap ${exercise.name}`} onClick={(event) => onSubstitute(event.currentTarget)}><ArrowLeftRight className="size-4" /></Button>
          )}
          <Button type="button" variant="ghost" size="icon" className="min-h-11 min-w-11 text-white/65 hover:bg-white/8 hover:text-white" aria-label={`Collapse ${exercise.name}`} onClick={() => { if (allDone) setShowCompleted(false); else onToggleCollapse?.(); }}><ChevronUp /></Button>
          <DropdownMenu><DropdownMenuTrigger asChild><Button ref={exerciseOptionsRef} variant="ghost" size="icon" className="min-h-11 min-w-11" aria-label={`Options for ${exercise.name}`}><MoreHorizontal /></Button></DropdownMenuTrigger><DropdownMenuContent align="end" sideOffset={6} collisionPadding={16} className="border-white/10 bg-[#20231e] text-white">{onCollapseOthers && <DropdownMenuItem className="min-h-11" onSelect={onCollapseOthers}>Close the others</DropdownMenuItem>}<DropdownMenuItem className="min-h-11" onSelect={() => setLoadUnitOpen(true)}>Load &amp; units for remaining sets</DropdownMenuItem>{onLinkSuperset && nextExerciseName && <DropdownMenuItem className="min-h-11" onSelect={onLinkSuperset}>Link superset with {nextExerciseName}</DropdownMenuItem>}{supersetLabel && onUnlinkSuperset && <DropdownMenuItem className="min-h-11" onSelect={onUnlinkSuperset}>Unlink superset ({supersetLabel})</DropdownMenuItem>}<DropdownMenuItem className="min-h-11" disabled={!canMoveUp} onSelect={onMoveUp}>Move up</DropdownMenuItem><DropdownMenuItem className="min-h-11" disabled={!canMoveDown} onSelect={onMoveDown}>Move down</DropdownMenuItem><DropdownMenuItem className="min-h-11" onSelect={onLater}>Do later · move to bottom</DropdownMenuItem><DropdownMenuItem className="min-h-11" disabled={!exercise.sets.some(s=>!s.completed&&!s.skipped)} onSelect={() => onSubstitute(exerciseOptionsRef.current)}>Substitute remaining sets</DropdownMenuItem><DropdownMenuItem className="min-h-11" onSelect={()=>{ const cur = latestExercise.current; const now = new Date().toISOString(); const next = {...cur,updatedAt:now,sets:cur.sets.map(s=>s.completed?s:{...s,skipped:true,updatedAt:now})}; latestExercise.current = next; onChange(next); }}>Finish exercise · skip remaining</DropdownMenuItem><DropdownMenuItem className="min-h-11 text-red-300" onSelect={onRemove}>Remove exercise</DropdownMenuItem></DropdownMenuContent></DropdownMenu>
          <Dialog open={loadUnitOpen} onOpenChange={setLoadUnitOpen}>
            <DialogContent onCloseAutoFocus={(event) => { event.preventDefault(); exerciseOptionsRef.current?.focus(); }} className="border-white/10 bg-[#151713] text-white sm:max-w-sm">
              <DialogHeader><DialogTitle>{exercise.name} · Load &amp; units</DialogTitle><DialogDescription className="text-white/65">Updates apply to remaining unfinished sets only.</DialogDescription></DialogHeader>
              {(() => {
                const hasRemaining = exercise.sets.some((set) => !set.completed && !set.skipped);
                const currentUnit = exercise.sets.find((set) => !set.completed && !set.skipped)?.unit ?? exercise.sets[0]?.unit ?? defaultUnit;
                const targetUnit: Unit = currentUnit === "lb" ? "kg" : "lb";
                return (
                  <div className="space-y-3">
                    {!hasRemaining && (
                      <p role="status" className="rounded-lg border border-amber-300/25 bg-amber-300/8 p-2.5 text-xs text-amber-100/90">
                        All sets are finished — edit individual sets via the set menu.
                      </p>
                    )}
                    <label className="field-label">Load for remaining sets
                      <NativeSelect
                        disabled={!hasRemaining}
                        value={(() => { const remaining = exercise.sets.find((set) => !set.completed && !set.skipped) ?? exercise.sets[0]; return remaining?.loadType === "weighted" ? remaining.weightMode : remaining?.loadType ?? "unrecorded"; })()}
                        onChange={(event) => {
                          const value = event.target.value as LoadType | WeightMode;
                          const updatedAt = new Date().toISOString();
                          const loadType: LoadType = value === "bodyweight" || value === "unrecorded" ? value : "weighted";
                          const weightMode: WeightMode = value === "total" || value === "per_hand" || value === "added" ? value : "total";
                          onChange({
                            ...exercise,
                            updatedAt,
                            sets: exercise.sets.map((item) => item.completed || item.skipped ? item : ({ ...item, loadType, weightMode, actualWeight: loadType === "bodyweight" || loadType === "unrecorded" ? null : item.actualWeight, plannedWeight: loadType === "bodyweight" || loadType === "unrecorded" ? null : item.plannedWeight, updatedAt })),
                          });
                        }}
                        className="mt-1.5 w-full border-white/10 bg-black/20"
                      >
                        <NativeSelectOption value="total">Total load</NativeSelectOption>
                        <NativeSelectOption value="per_hand">Per hand</NativeSelectOption>
                        <NativeSelectOption value="added">Added weight</NativeSelectOption>
                        <NativeSelectOption value="bodyweight">Bodyweight</NativeSelectOption>
                        <NativeSelectOption value="unrecorded">Load not recorded</NativeSelectOption>
                      </NativeSelect>
                    </label>
                    <label className="field-label">Units for remaining sets (converts weights)
                      <NativeSelect
                        disabled={!hasRemaining}
                        value={currentUnit}
                        onChange={(event) => {
                          const updatedAt = new Date().toISOString();
                          const unit = event.target.value as Unit;
                          onChange({
                            ...exercise,
                            updatedAt,
                            sets: exercise.sets.map((set) => {
                              if (set.completed || set.skipped) return set;
                              const convert = (weight: number | null) => weight === null ? null : roundConvertedWeight(weight, set.unit, unit);
                              return { ...set, unit, plannedWeight: convert(set.plannedWeight), actualWeight: convert(set.actualWeight), updatedAt };
                            }),
                          });
                        }}
                        className="mt-1.5 w-full border-white/10 bg-black/20"
                      >
                        <NativeSelectOption value="lb">lb</NativeSelectOption>
                        <NativeSelectOption value="kg">kg</NativeSelectOption>
                      </NativeSelect>
                    </label>
                    <Button
                      type="button"
                      variant="outline"
                      disabled={!hasRemaining}
                      onClick={() => {
                        const updatedAt = new Date().toISOString();
                        onChange({
                          ...exercise,
                          updatedAt,
                          sets: exercise.sets.map((set) =>
                            set.completed || set.skipped ? set : { ...set, unit: targetUnit, updatedAt },
                          ),
                        });
                        toast.success(`Changed remaining unit label to ${targetUnit} (kept weight numbers)`);
                      }}
                      className="w-full min-h-10 border-white/15 bg-black/20 text-xs font-bold text-white hover:bg-white/10"
                    >
                      Change unit label to {targetUnit} (keep number)
                    </Button>
                    <Button type="button" onClick={() => setLoadUnitOpen(false)} className="w-full bg-[var(--lime)] font-black text-[#11140d]">Done</Button>
                  </div>
                );
              })()}
            </DialogContent>
          </Dialog>
        </div>
          </div>
          {(exercise.name === "New exercise" || !exercise.name.trim()) && quickPickNames.length > 0 && (
            <div className="mt-1.5 flex flex-wrap gap-1.5" role="group" aria-label="Exercise quick picks">
              {quickPickNames.map((pick) => (
                <button
                  key={pick}
                  type="button"
                  onPointerDown={(e) => e.preventDefault()}
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => { handleNameChange(pick); onNameBlur?.(); }}
                  className="min-h-11 rounded-full border border-white/12 bg-white/[0.04] px-3 text-xs font-semibold text-white/80 hover:border-[var(--lime)]/40 hover:text-[var(--lime)]"
                >
                  {pick}
                </button>
              ))}
            </div>
          )}
          <div className="mt-1 flex items-center justify-between gap-3">
            <div className="flex min-w-0 flex-wrap items-center gap-1.5">
              <span className="exercise-card-progress rounded-md bg-white/6 px-2 py-0.5 text-xs font-semibold text-white/80" title={exerciseProgressCopy(exercise.sets)}>{cardProgress(exerciseProgressCopy(exercise.sets))}</span>
              {exercise.substitutedFor && <span className="rounded-md border border-sky-300/20 bg-sky-300/10 px-2 py-0.5 text-xs font-semibold text-sky-200/90">{exercise.substitutionReason === "gym_busy" ? `Gym swap for ${exercise.substitutedFor}` : `Swapped for ${exercise.substitutedFor}`}</span>}
              {recentHistory.rows.length > 0 ? (
                <button
                  type="button"
                  onClick={() => setHistoryOpen((open) => !open)}
                  aria-expanded={historyOpen}
                  aria-controls={historyOpen ? `memory-${exercise.id}` : undefined}
                  aria-label={recentHistory.rows.length === 1 ? "Last session" : `Last ${recentHistory.rows.length} sessions`}
                  className="relative inline-flex min-h-8 before:absolute before:-inset-x-1 before:-inset-y-1.5 min-w-0 max-w-full items-center gap-1 rounded-2xl border border-[var(--lime)]/25 bg-[var(--lime)]/10 px-2.5 py-1 text-left !text-[13px] leading-tight font-bold text-[var(--lime)] hover:bg-[var(--lime)]/15"
                >
                  <span>{previous ? `Last: ${previous}` : recentHistory.rows.length === 1 ? "Last session" : `Last ${recentHistory.rows.length} sessions`}</span>
                  <span aria-hidden="true">{historyOpen ? "▾" : "▸"}</span>
                </button>
              ) : previous ? (
                <p className="previous-result text-xs text-white/55">Last: {previous}</p>
              ) : (
                <p className="previous-result text-xs text-white/55">No previous result</p>
              )}
            </div>
          </div>
      </CardHeader>
      {historyOpen && recentHistory.rows.length > 0 && <ExerciseMemoryCard id={`memory-${exercise.id}`} name={exercise.name} memory={recentHistory} />}
      <CardContent className={`space-y-2.5 px-3 ${compactSuperset ? "py-2" : "py-3"} sm:px-4`}>
        {exercise.coachNotes && <CoachCue text={exercise.coachNotes} />}
        {/* [V152-2: SET-CARD-GRID] */}
        <div className="set-table-heading" aria-hidden="true"><span>Set</span><span>Weight{hasMixedUnits ? "" : ` (${refSet?.unit ?? defaultUnit})`}</span><span>{!timed ? "Reps" : exercise.sets.some((set) => /\d\s*m/i.test(set.plannedReps)) ? "Time" : "Seconds"}</span><span>Done</span></div>
        {visibleSetEntries.map(({ set, index }) => (
          <div key={set.id}>
            <SetRow
              exerciseName={exercise.name}
              isNext={set.id === nextSetId}
              numberLabel={setNumbers[index].label}
              numberShort={setNumbers[index].short}
              set={set}
              showMixedUnit={hasMixedUnits}
              timed={timed}
              pr={personalRecords?.get(set.id)}
              barWeightLb={barWeightLb}
              barWeightKg={barWeightKg}
              increment={set.unit === (refSet?.unit ?? defaultUnit) && set.weightMode === (refSet?.weightMode ?? "total") ? increment : 0}
              onSkip={() => updateSet(set.id, {skipped:!set.skipped,completed:false,completedAsPlanned:false})}
              onChange={(changes) => updateSet(set.id, changes)}
              onToggleWarmup={() => updateSet(set.id, { warmup: !set.warmup, ...(!set.warmup ? { failure: false, dropSet: false } : {}) })}
              onInsert={position => {
                const current = latestExercise.current;
                const anchor = current.sets.find(item => item.id === set.id);
                const next = insertExerciseSet(current, set.id, position);
                latestExercise.current = next;
                onChange(next);
                toast.success(`${anchor?.warmup ? "Warm-up" : "Set"} inserted ${position} ${setNumbers[index].label}`);
              }}
              onMatchPrevious={index > 0 ? () => {
                const current = latestExercise.current;
                const previousSet = current.sets[index - 1];
                const target = current.sets.find((item) => item.id === set.id) ?? set;
                updateSet(set.id, matchedPreviousSetValues(previousSet, target));
              } : undefined}
              onToggle={() => {
                // A focused weight field commits on blur just before this click.
                // Read its committed value, even when React has not rendered yet.
                const currentSet = latestExercise.current.sets.find((item) => item.id === set.id) ?? set;
                if (currentSet.skipped) {
                  updateSet(set.id, { skipped: false, completed: false, completedAsPlanned: false });
                  return;
                }
                const completing = !currentSet.completed;
                if (completing && !currentSet.actualReps.trim() && !currentSet.plannedReps.trim()) {
                  toast.error("Enter reps before completing this set");
                  return;
                }
                let values: ReturnType<typeof completedSetValues> | null = null;
                try { values = completing ? completedSetValues(currentSet) : null; }
                catch (error) {
                  const message = error instanceof Error ? error.message : "Enter the reps you performed";
                  toast.error(message);
                  if (/RIR/i.test(message)) {
                    const effortEl = document.getElementById(`rir-${set.id}`);
                    effortEl?.closest("details")?.setAttribute("open", "");
                    effortEl?.focus();
                  } else if (/RPE/i.test(message)) {
                    const effortEl = document.getElementById(`rpe-${set.id}`);
                    effortEl?.closest("details")?.setAttribute("open", "");
                    effortEl?.focus();
                  } else {
                    document.getElementById(`reps-${set.id}`)?.focus();
                  }
                  return;
                }
                const clearingAcceptedPlan = !completing && currentSet.completedAsPlanned;
                updateSet(set.id, {
                  completed: completing,
                  skipped: false,
                  completedAsPlanned: values?.completedAsPlanned ?? false,
                  actualReps: values?.actualReps ?? (clearingAcceptedPlan ? "" : currentSet.actualReps),
                  actualWeight: values ? values.actualWeight : clearingAcceptedPlan ? null : currentSet.actualWeight,
                });
                if (completing && shouldAutoStartRestForSet({ ...latestExercise.current, restSec: exercise.restSec }, set.id, supersetGroup)) {
                  onCompleteSet(set.id, exercise.restSec);
                } else if (completing && dropSetFollows(latestExercise.current, set.id)) {
                  onCompleteSet(set.id, 0);
                }
                if (completing) {
                  // Do not move focus to the next set: on mobile this opens the keyboard
                  // after every Done tap. Only validation errors focus the current reps field.
                  setShowCompleted(false);
                }
              }}
              onRemove={() => removeSet(set.id)}
            />
            {set.id === nextSetId && supersetPlates && supersetPlates.length > 0 ? (
              <div className="superset-plate-visualizers space-y-1.5">
                {supersetPlates.map((spec) => (
                  <PlateVisualizer
                    key={spec.exerciseId}
                    total={spec.total}
                    unit={spec.unit}
                    barWeight={spec.barWeight}
                    isLegPress={spec.isLegPress}
                    supersetLabel={spec.supersetLabel}
                    exerciseName={supersetPlates.length > 1 || spec.exerciseId !== exercise.id ? spec.exerciseName : undefined}
                  />
                ))}
              </div>
            ) : set.id === nextSetId && set.loadType === "weighted" && set.weightMode === "total" && (isBarbellExercise(exercise.name) || isLegPress(exercise.name)) ? (
              <PlateVisualizer
                total={set.completedAsPlanned ? set.plannedWeight : set.actualWeight ?? set.plannedWeight}
                unit={set.unit}
                barWeight={isLegPress(exercise.name) ? 0 : (set.unit === "lb" ? barWeightLb : barWeightKg)}
                isLegPress={isLegPress(exercise.name)}
                supersetLabel={supersetLabel}
              />
            ) : null}
          </div>
        ))}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
          <div className="flex flex-wrap items-center gap-1.5">
            <Button
              variant="ghost"
              size="sm"
              onClick={() => {
                const current = latestExercise.current;
                const last = current.sets.at(-1);
                onChange({
                  ...current,
                  sets: [...current.sets, makeSet(last?.unit ?? defaultUnit, last ? {
                    plannedReps: last.plannedReps,
                    plannedWeight: last.plannedWeight,
                    loadType: last.loadType,
                    weightMode: last.weightMode,
                  } : { plannedReps: "" })],
                  updatedAt: new Date().toISOString(),
                });
              }}
              className="text-[var(--lime)] hover:bg-[var(--lime)]/8 hover:text-[var(--lime)]"
            >
              <Plus /> Add set
            </Button>
            {(() => {
              const working = exercise.sets.filter((s) => !s.warmup);
              const sourceSet = working.find((s) => (s.actualWeight ?? s.plannedWeight) != null || (s.actualReps || s.plannedReps).trim()) ?? working[0];
              const remaining = working.filter((s) => s.id !== sourceSet?.id && !s.completed && !s.skipped);
              if (!sourceSet || !remaining.length) return null;
              const copyWeight = sourceSet.actualWeight ?? sourceSet.plannedWeight;
              const copyReps = (sourceSet.actualReps || sourceSet.plannedReps).trim();
              if (copyWeight == null && !copyReps) return null;
              const activeUnit = sourceSet.unit;
              const step = sourceSet.unit === (refSet?.unit ?? defaultUnit) && sourceSet.weightMode === (refSet?.weightMode ?? "total") && increment > 0
                ? increment
                : (activeUnit === "kg" ? defaultWeightStepKg : defaultWeightStepLb);
              const weightedRemaining = remaining.filter((s) => s.loadType !== "bodyweight" && s.unit === activeUnit && s.weightMode === sourceSet.weightMode);
              if (step <= 0 || weightedRemaining.length === 0 || sourceSet.loadType === "bodyweight") return null;
              return (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    const current = latestExercise.current;
                    const updatedAt = new Date().toISOString();
                    const ids = new Set(weightedRemaining.map((s) => s.id));
                    onChange({
                      ...current,
                      updatedAt,
                      sets: current.sets.map((s) => {
                        if (!ids.has(s.id)) return s;
                        const base = s.plannedWeight ?? copyWeight ?? 0;
                        return s.actualWeight != null
                          ? { ...s, actualWeight: Number((s.actualWeight + step).toFixed(2)), loadType: "weighted", updatedAt }
                          : { ...s, plannedWeight: Number((base + step).toFixed(2)), loadType: "weighted", updatedAt };
                      }),
                    });
                  }}
                  className="min-h-9 border-white/10 bg-black/20 px-2.5 text-xs font-bold text-[var(--lime)]"
                >
                  +{step} {activeUnit}
                </Button>
              );
            })()}
            {exercise.restSec > 0 && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="min-h-11 text-white/70 hover:text-white"
                onClick={() => {
                  const targetId = nextSetId ?? exercise.sets.find((s) => !s.completed && !s.skipped)?.id ?? exercise.sets[0]?.id ?? "";
                  if (targetId) onCompleteSet(targetId, exercise.restSec);
                }}
              >
                Start rest
              </Button>
            )}
            {isSupersetPartner && !allDone && exercise.sets.length > 1 && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => setExpandSupersetSets((prev) => !prev)}
                className="min-h-11 text-xs font-semibold text-white/65 hover:text-white"
              >
                {expandSupersetSets ? "Show active set only" : `Show all ${exercise.sets.length} sets`}
              </Button>
            )}
          </div>
        </div>
        <div className="exercise-footer-disclosures">
          <details className="log-notes optional-effort"><summary>Effort · optional{exercise.sets.some((set) => set.rpe || set.rir) ? " · recorded" : ""}</summary><div className="optional-effort-sets">{exercise.sets.map((set, index) => { const rir = Boolean(set.rir) || (!set.rpe && !set.plannedRpe && Boolean(set.plannedRir)); return <label key={set.id} className="field-label">{setNumbers[index].label} · {rir ? "RIR" : "RPE"}<EffortInput id={rir ? `rir-${set.id}` : `rpe-${set.id}`} value={rir ? set.rir : set.rpe} isRir={rir} placeholder="—" onCommit={(next) => updateSet(set.id, rir ? { rir: next, rpe: "" } : { rpe: next, rir: "" })} /></label>; })}</div></details>
          <details className="log-notes"><summary>{exercise.notes.trim() ? `Your note · ${exercise.notes.trim().slice(0, 36)}${exercise.notes.trim().length > 36 ? "…" : ""}` : "Add your note"}</summary><Textarea
            value={exercise.notes}
            onChange={(event) => {
              const next = { ...latestExercise.current, notes: event.target.value, updatedAt: new Date().toISOString() };
              latestExercise.current = next;
              onChange(next);
            }}
            placeholder="Your personal note — what you changed or how it felt…"
            aria-label="Your exercise notes"
            className="border-white/7 bg-black/15 text-base"
          /></details>
        </div>
      </CardContent>
    </Card>
  );
}

/** v109 grouped stepper for circuit/swim WITH segments: one REPEAT iteration = one round (circuit) / one set (swim), in stored order; ungrouped segments are single-segment units. It mirrors ActivityStepper (tap-to-expand editing, Add/Repeat, group footers, Undo toasts). Circuit is prescription-and-completion only: no station-result fields exist, differences go in notes. */
/** v109 grouped stepper for circuit/swim WITH segments: one REPEAT iteration = one round (circuit) / one set (swim), in stored order; ungrouped segments are single-segment units. v111: circuit stations are always visible (no Show-all hiding), one "Done round" action per current round, a rounds-done counter, unlimited rounds via "Add another round", and reaching the prescribed round count completes a circuit activity. Swim keeps its set-card flow; only its row spacing changed (v111). Circuit is prescription-and-completion only: no station-result fields exist, differences go in notes. */
function GroupedActivityStepper({ activity, onChange, soundEnabled = true }: { activity: CardioEntry; onChange: (segments: ActivitySegment[], opts?: SegmentStepperUpdateOpts) => void; soundEnabled?: boolean }) {
  const isCircuit = activity.activityType === "circuit";
  const unitWord = isCircuit ? "Round" : "Set";
  const unitWordPlural = isCircuit ? "rounds" : "sets";
  const [showAll, setShowAll] = useState(() => !activity.segments?.length);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [expandedUnits, setExpandedUnits] = useState<string[]>([]);
  const [labelError, setLabelError] = useState<string | null>(null);
  const segments = useMemo(() => activity.segments ?? [], [activity.segments]);
  const segmentsRef = useRef(segments);
  segmentsRef.current = segments;
  const activityRefStatus = useRef(activity.completed);
  activityRefStatus.current = activity.completed;
  const activitySummaryRef = useRef<SegmentSummarySnapshot>({
    actualDurationMin: activity.actualDurationMin,
    actualDistanceKm: activity.actualDistanceKm,
    completedAsPlanned: Boolean(activity.completedAsPlanned),
  });
  activitySummaryRef.current = {
    actualDurationMin: activity.actualDurationMin,
    actualDistanceKm: activity.actualDistanceKm,
    completedAsPlanned: Boolean(activity.completedAsPlanned),
  };
  const units = segmentUnits(segments);
  const groupedUnits = units.filter(unit => unit.groupId);
  const counts = segmentCounts(segments);
  const groups = [...new Set(segments.flatMap(segment => segment.groupId ? [segment.groupId] : []))];
  const unitNumber = (unit: SegmentUnit) => groupedUnits.indexOf(unit) + 1;
  const unitTitle = (unit: SegmentUnit) => unit.groupId ? `${unitWord} ${unitNumber(unit)} of ${groupedUnits.length}` : segmentPlanText(unit.segments[0]!);
  const unitPosition = (unit: SegmentUnit, index: number) => unit.groupId ? unitTitle(unit) : isCircuit ? segmentPlanText(unit.segments[0]!) : `Interval ${index + 1} of ${units.length}`;
  const resolvedWord = isCircuit ? "rounds" : groupedUnits.length ? "sets" : "intervals";
  const currentUnitIndex = units.findIndex(unit => unit.segments.some(segment => segment.status === "unknown"));
  const currentUnit = currentUnitIndex >= 0 ? units[currentUnitIndex] : null;
  const doneUnits = units.filter(unit => {
    const count = segmentCounts(unit.segments);
    return count.total > 0 && count.unknown === 0 && count.done > 0;
  }).length;
  const statusText = (segment: ActivitySegment) => segment.status === "unknown" ? "Not confirmed" : segment.status === "modified" ? "Measured" : segment.status === "skipped" ? "Skipped" : "As prescribed";
  const unitStatusText = (unit: SegmentUnit) => {
    const count = segmentCounts(unit.segments);
    if (count.total && count.done === count.total) return "Done";
    if (count.total && count.skipped === count.total) return "Skipped";
    if (count.done > 0) return "In progress";
    return "Not confirmed";
  };
  const update = (next: ActivitySegment[], opts?: SegmentStepperUpdateOpts) => onChange(next, opts);
  const restoredFrom = (previous: ActivitySegment[]) => segmentsRef.current.map(segment => {
    const before = previous.find(item => item.id === segment.id);
    return before ? { ...segment, status: before.status } : segment;
  });
  const restoreStatuses = (previous: ActivitySegment[]) => update(restoredFrom(previous));
  // Auto-complete circuit and swim when every unit resolves; Undo restores statuses AND reopens when any segment reverts to unknown.
  const finishDone = (previous: ActivitySegment[], next: ActivitySegment[], message: string) => {
    const prevSummary = activitySummaryRef.current;
    const completes = next.length > 0 && next.every(segment => segment.status !== "unknown") && next.some(s => (s.status === "completed" || s.status === "modified") && s.kind !== "rest");
    if (completes) {
      const wasComplete = activityRefStatus.current && previous.length > 0 && previous.every(segment => segment.status !== "unknown");
      update(next, { completed: true });
      const toastId = toast(message, { action: { label: "Undo", onClick: () => { toast.dismiss(toastId); update(restoredFrom(previous), { completed: wasComplete, restoreSummary: prevSummary }); } } });
    } else {
      update(next);
      const toastId = toast(message, { action: { label: "Undo", onClick: () => { toast.dismiss(toastId); restoreStatuses(previous); } } });
    }
  };
  const segmentDisplayText = (segment: ActivitySegment) => {
    const text = segmentPlanText(segment);
    return isCircuit && text === "Interval" ? "Station" : text;
  };
  const doneOne = (segment: ActivitySegment) => {
    const previous = segmentsRef.current;
    const next = previous.map(item => {
      if (item.id !== segment.id) return item;
      const hasTyped = item.actualDurationSec != null || item.actualDistanceM != null;
      return hasTyped
        ? preserveUneditedDualMetric({ ...item, status: "modified" as const })
        : { ...item, status: "completed" as const };
    });
    finishDone(previous, next, `Done: ${segmentDisplayText(segment)}`);
  };
  const doneUnit = (unit: SegmentUnit) => {
    if (!unit.groupId) { doneOne(unit.segments[0]!); return; }
    const previous = segmentsRef.current;
    const next = preserveUneditedDualMetrics(completeSegmentGroupIteration(previous, unit.groupId, unit.iteration));
    finishDone(previous, next, `Done: ${unitTitle(unit)}`);
  };
  const doneLabel = (unit: SegmentUnit) => unit.groupId ? (isCircuit ? "Done round" : `Done: ${unitWord} ${unitNumber(unit)}`) : `Done: ${segmentDisplayText(unit.segments[0]!)}`;
  const completeAll = () => {
    const previous = segmentsRef.current;
    const next = preserveUneditedDualMetrics(resolveUnknownSegments(previous));
    finishDone(previous, next, `All remaining ${resolvedWord} done`);
  };
  const completeAllLabel = isCircuit ? "Done: all rounds" : groupedUnits.length ? "Done: all sets" : "Done: all intervals";
  const add = () => {
    const previous = segmentsRef.current;
    if (previous.length >= 100) {
      toast.error("Maximum 100 intervals per activity");
      return;
    }
    const wasCompleted = activityRefStatus.current;
    const prevSummary = activitySummaryRef.current;
    const addedId = uid("segment");
    update([...previous, { id: addedId, kind: "other", plannedDurationSec: null, actualDurationSec: null, plannedDistanceM: null, actualDistanceM: null, status: "unknown" }]);
    const toastId = toast(`${isCircuit ? "Station" : "Set"} added`, {
      action: {
        label: "Undo",
        onClick: () => {
          toast.dismiss(toastId);
          const next = segmentsRef.current.filter(item => item.id !== addedId);
          update(next, { completed: wasCompleted && (next.length === 0 || next.every(item => item.status !== "unknown")), restoreSummary: prevSummary });
        },
      },
    });
  };
  const addLabel = isCircuit ? "Add station" : "Add set";
  const undoGroupAddition = (addedIds: Set<string>, wasCompleteBeforeAdd: boolean, prevSummary: SegmentSummarySnapshot) => {
    const next = segmentsRef.current.filter(item => !addedIds.has(item.id));
    const canRestoreComplete = wasCompleteBeforeAdd && next.length > 0 && next.every(item => item.status !== "unknown");
    update(next, { completed: canRestoreComplete, restoreSummary: prevSummary });
  };
  const repeatGroup = (groupId: string) => {
    const previous = segmentsRef.current;
    const wasCompleteBeforeAdd = activityRefStatus.current && previous.length > 0 && previous.every(item => item.status !== "unknown");
    const prevSummary = activitySummaryRef.current;
    try {
      const next = addGroupIteration(previous, groupId);
      const addedIds = new Set(next.filter(item => !previous.some(prev => prev.id === item.id)).map(item => item.id));
      update(next);
      toast(`${unitWord} added`, { action: { label: "Undo", onClick: () => undoGroupAddition(addedIds, wasCompleteBeforeAdd, prevSummary) } });
    } catch (error) { toast.error(error instanceof Error ? error.message : "Repeat could not be added"); }
  };
  const addAnotherRound = () => {
    const groupId = groupedUnits.at(-1)?.groupId;
    if (!groupId) return;
    const previous = segmentsRef.current;
    const wasCompleteBeforeAdd = activityRefStatus.current && previous.length > 0 && previous.every(item => item.status !== "unknown");
    const prevSummary = activitySummaryRef.current;
    try {
      const next = addGroupIteration(previous, groupId);
      const addedIds = new Set(next.filter(item => !previous.some(prev => prev.id === item.id)).map(item => item.id));
      update(next);
      const toastId = toast("Round added", { action: { label: "Undo", onClick: () => { toast.dismiss(toastId); undoGroupAddition(addedIds, wasCompleteBeforeAdd, prevSummary); } } });
    } catch (error) { toast.error(error instanceof Error ? error.message : "Round could not be added"); }
  };
  const updateOne = (id: string, change: Partial<ActivitySegment>, opts?: SegmentStepperUpdateOpts) => {
    const nextSegments = segmentsRef.current.map(segment => {
      if (segment.id !== id) return segment;
      let next: ActivitySegment = { ...segment, ...change };
      if (next.kind === "rest") {
        next.plannedDistanceM = null;
        next.actualDistanceM = null;
      }
      if ((segment.status === "completed" || segment.status === "modified") && !("status" in change)) {
        if ("actualDurationSec" in change || "actualDistanceM" in change) {
          next.status = next.actualDurationSec == null && next.actualDistanceM == null ? "completed" : "modified";
        }
      }
      if (next.status === "modified") {
        next = preserveUneditedDualMetric(next);
      }
      return next;
    });
    const hasDone = nextSegments.some(item => item.status === "completed" || item.status === "modified");
    const allResolved = nextSegments.length > 0 && nextSegments.every(item => item.status !== "unknown");
    const reopen = change.status === "unknown" || (change.status === "skipped" && !hasDone);
    const shouldAutoComplete = change.status === "skipped" && allResolved && hasDone;
    update(nextSegments, opts ?? (reopen ? { completed: false } : shouldAutoComplete ? { completed: true } : undefined));
  };
  const parsedPlanSegments = useMemo(
    () => (segments.length === 0 && activity.intervals ? parsePlanTextToSegments(activity.intervals) : null),
    [segments.length, activity.intervals],
  );
  const buildFromPlan = () => {
    if (!parsedPlanSegments) return;
    const prevIds = new Set(segmentsRef.current.map((item) => item.id));
    const addedIds = new Set(parsedPlanSegments.filter((item) => !prevIds.has(item.id)).map((item) => item.id));
    const builtUnits = segmentUnits(parsedPlanSegments).length;
    update(parsedPlanSegments);
    const toastId = toast(`Built ${builtUnits} ${builtUnits === 1 ? unitWord.toLowerCase() : unitWordPlural} from plan`, {
      action: { label: "Undo", onClick: () => { toast.dismiss(toastId); update(segmentsRef.current.filter((item) => !addedIds.has(item.id))); } },
    });
  };
  const expandedPart = (segment: ActivitySegment, index: number, word: string) => {
    const isCompleted = segment.status === "completed" || segment.status === "modified";
    return <div className="activity-stepper-expanded">
    <div className="stepper-plan-fields">
      <label className="field-label">Kind<NativeSelect aria-label={`${word} ${index + 1} kind`} value={segment.kind} onChange={event => updateOne(segment.id, { kind: event.target.value as ActivitySegment["kind"] })}><NativeSelectOption value="run">Run</NativeSelectOption><NativeSelectOption value="walk">Walk</NativeSelectOption><NativeSelectOption value="rest">Rest</NativeSelectOption><NativeSelectOption value="other">Other</NativeSelectOption></NativeSelect></label>
      <label className="field-label">Plan m:ss<IntervalTimeInput ariaLabel={`${word} ${index + 1} plan time`} valueSec={segment.plannedDurationSec} onCommit={(sec) => updateOne(segment.id, { plannedDurationSec: sec })} /></label>
      {segment.kind !== "rest" && <label className="field-label">Plan m<DecimalInput entryUnit="m" min={0} max={1000000} value={segment.plannedDistanceM ?? null} onValueChange={plannedDistanceM => updateOne(segment.id, { plannedDistanceM })} /></label>}
      <label className="field-label">Label · optional<Input aria-label={`${word} ${index + 1} label`} value={segment.label ?? ""} placeholder="Tempo, Freestyle…" onChange={event => {
        const value = event.target.value;
        const error = segmentLabelError(value);
        if (error) { setLabelError(error); return; }
        setLabelError(null);
        updateOne(segment.id, { label: value.trim() ? value : undefined });
      }} /></label>
      {labelError && <p role="alert" className="text-xs text-amber-100">{labelError}</p>}
    </div>
    <div className="stepper-actual-fields">
      <label className="field-label">Actual m:ss<IntervalTimeInput ariaLabel={`${word} ${index + 1} actual time`} valueSec={segment.actualDurationSec ?? segment.plannedDurationSec} placeholder={formatMmSs(segment.plannedDurationSec) || "—"} onCommit={(sec) => {
        if (sec === null) {
          updateOne(segment.id, {
            actualDurationSec: null,
            ...(isCompleted && segment.actualDistanceM == null ? { status: "completed" as const } : {}),
          });
          return;
        }
        if (sec === segment.plannedDurationSec && segment.actualDurationSec == null && segment.actualDistanceM == null) return;
        updateOne(segment.id, {
          actualDurationSec: sec,
          ...(isCompleted ? { status: "modified" as const } : {}),
        });
      }} /></label>
      {segment.kind !== "rest" && <label className="field-label">Actual m<DecimalInput entryUnit="m" min={0} max={1000000} value={segment.actualDistanceM ?? null} onValueChange={actualDistanceM => updateOne(segment.id, {
        actualDistanceM,
        ...(isCompleted ? { status: actualDistanceM == null && segment.actualDurationSec == null ? ("completed" as const) : ("modified" as const) } : {}),
      })} /></label>}
    </div>
    <span className="segment-status">{statusText(segment)}</span>
    <div className="segment-row-actions">
      <Button type="button" variant="outline" onClick={() => doneOne(segment)}>{segment.actualDurationSec != null || segment.actualDistanceM != null ? "Mark actual" : segment.plannedDurationSec != null || segment.plannedDistanceM != null ? "Complete as prescribed" : "Mark complete"}</Button>
      <Button type="button" variant="ghost" onClick={() => updateOne(segment.id, { status: "skipped" })}>Skip</Button>
      {segment.status !== "unknown" && <Button type="button" variant="ghost" onClick={() => updateOne(segment.id, { status: "unknown" })}>Undo confirmation</Button>}
      {!segment.groupId && (() => {
        const unitIdx = units.findIndex(u => !u.groupId && u.segments[0]?.id === segment.id);
        const unitKey = unitIdx >= 0 ? units[unitIdx]!.key : null;
        const blockIds: string[] = [];
        const seenGroups = new Set<string>();
        for (const item of segments) {
          if (!item.groupId) blockIds.push(item.id);
          else if (!seenGroups.has(item.groupId)) { seenGroups.add(item.groupId); blockIds.push(item.groupId); }
        }
        const blockIdx = blockIds.indexOf(segment.id);
        return (
          <>
            <Button type="button" variant="ghost" size="sm" onClick={() => {
              if (!unitKey) return;
              const previous = segmentsRef.current;
              const wasCompleted = activityRefStatus.current;
              const prevSummary = activitySummaryRef.current;
              const next = duplicateSegmentOrGroup(previous, unitKey);
              if (next.length === previous.length) { toast.error("Maximum 100 intervals per activity"); return; }
              const prevIds = new Set(previous.map((item) => item.id));
              const addedIds = new Set(next.filter((item) => !prevIds.has(item.id)).map((item) => item.id));
              update(next);
              const toastId = toast("Interval duplicated", { action: { label: "Undo", onClick: () => { toast.dismiss(toastId); const filtered = segmentsRef.current.filter((item) => !addedIds.has(item.id)); update(filtered, { completed: wasCompleted && filtered.length > 0 && filtered.every(item => item.status !== "unknown"), restoreSummary: prevSummary }); } } });
            }}>Duplicate</Button>
            <Button type="button" variant="ghost" size="sm" disabled={blockIdx <= 0} onClick={() => { update(moveUngroupedSegmentAcrossBlocks(segmentsRef.current, segment.id, -1)); }}>Move up</Button>
            <Button type="button" variant="ghost" size="sm" disabled={blockIdx < 0 || blockIdx >= blockIds.length - 1} onClick={() => { update(moveUngroupedSegmentAcrossBlocks(segmentsRef.current, segment.id, 1)); }}>Move down</Button>
          </>
        );
      })()}
      {!segment.groupId && segment.status === "unknown" && !segmentHasTypedActual(segment) && (
        <Button type="button" variant="ghost" aria-label={`Remove ${word.toLowerCase()} ${index + 1}`} onClick={() => {
          const removed = segment;
          const previous = segmentsRef.current;
          const at = previous.indexOf(segment);
          const next = previous.filter(item => item.id !== segment.id);
          const autoComplete = next.length > 0 && next.every(item => item.status !== "unknown") && next.some(item => item.status === "completed" || item.status === "modified");
          const wasCompleted = activityRefStatus.current;
          const prevSummary = activitySummaryRef.current;
          update(next, autoComplete ? { completed: true } : undefined);
          if (expandedId === segment.id) setExpandedId(null);
          const toastId = toast(`${word} ${index + 1} removed`, { action: { label: "Undo", onClick: () => { toast.dismiss(toastId); const currentSegments = segmentsRef.current; const restored = [...currentSegments]; restored.splice(Math.min(at, currentSegments.length), 0, removed); update(restored, { completed: wasCompleted, restoreSummary: prevSummary }); } } });
        }}><Trash2 /></Button>
      )}
    </div>
  </div>;
  };
  const partCard = (segment: ActivitySegment, index: number, word: string, showInlineDone = true) => <div key={segment.id} className={`activity-stepper-part interval-rail-${segmentPhase(segment, segments)} ${segment.status === "completed" ? "is-done" : segment.status === "modified" ? "is-measured" : segment.status === "skipped" ? "is-skipped" : ""}`}>
    <button type="button" className="stepper-part-text" aria-expanded={expandedId === segment.id} aria-label={`${word} ${index + 1}: ${segmentDisplayText(segment)}, ${statusText(segment)}`} onClick={() => { setLabelError(null); setExpandedId(value => value === segment.id ? null : segment.id); }}>
      <span className="stepper-part-index">{index + 1}</span>
      <span className="stepper-part-plan">{segmentDisplayText(segment)}</span>
      <span className="stepper-part-status">{statusText(segment)}</span>
    </button>
    {showInlineDone && segment.status === "unknown" && <Button type="button" variant="outline" className="stepper-done" onClick={() => doneOne(segment)}>Done: {segmentDisplayText(segment)}</Button>}
    {expandedId === segment.id && expandedPart(segment, index, word)}
  </div>;
  const lastDoneRound = [...groupedUnits].reverse().find(unit => segmentCounts(unit.segments).done > 0);
  const undoRound = () => {
    if (!lastDoneRound) return;
    const ids = new Set(lastDoneRound.segments.map(segment => segment.id));
    const next = segmentsRef.current.map(segment => ids.has(segment.id) && (segment.status === "completed" || segment.status === "modified") ? { ...segment, status: "unknown" as const } : segment);
    update(next, { completed: false, restoreSummary: { actualDurationMin: null, actualDistanceKm: null, completedAsPlanned: false } });
  };
  const unitDotClass = (unit: SegmentUnit) => {
    const count = segmentCounts(unit.segments);
    if (count.modified) return "is-measured";
    if (count.total && count.done === count.total) return "is-done";
    if (count.total && count.skipped === count.total) return "is-skipped";
    if (count.total && count.unknown === 0 && count.done > 0) return "is-done";
    return "";
  };
  const groupFooter = (groupId: string) => {
    const group = segments.filter(segment => segment.groupId === groupId);
    const count = segmentCounts(group);
    const progress = segmentGroupProgress(group);
    const iterations = [...new Set(group.map(segment => segment.iteration ?? 1))].length;
    const multiSegment = iterations > 0 && group.length / iterations > 1;
    const canShrink = removeLastUncompletedGroupIteration(segments, groupId).removed;
    const firstUnitKey = units.find(unit => unit.groupId === groupId)?.key ?? null;
    const blockOrder: string[] = [];
    const seenGroups = new Set<string>();
    for (const s of segments) {
      if (!s.groupId) blockOrder.push(s.id);
      else if (!seenGroups.has(s.groupId)) { seenGroups.add(s.groupId); blockOrder.push(s.groupId); }
    }
    const groupPos = blockOrder.indexOf(groupId);
    return <div className="activity-segment-group" key={groupId}>
      <span>Repeat group · {progress.roundsDone} of {progress.roundsTotal} {unitWordPlural} done{multiSegment ? ` · ${count.done} of ${count.total} intervals done` : ""}</span>
      <div className="flex flex-wrap items-center gap-1.5">
        <span className="px-1 text-xs font-black text-[var(--lime)]">×{iterations}</span>
        <Button type="button" variant="outline" size="icon-sm" aria-disabled={!canShrink} aria-label={`Decrease repeat group ${unitWordPlural}`} onClick={() => {
          const previous = segmentsRef.current;
          const wasCompleted = activityRefStatus.current;
          const prevSummary = activitySummaryRef.current;
          const res = removeLastUncompletedGroupIteration(previous, groupId);
          if (!res.removed) { toast.info(res.reason ?? "Logged rounds stay preserved."); return; }
          const removedSegs = previous.filter(seg => !res.segments.some(nextSeg => nextSeg.id === seg.id));
          const autoComplete = res.segments.length > 0 && res.segments.every(item => item.status !== "unknown") && res.segments.some(item => item.status === "completed" || item.status === "modified");
          update(res.segments, autoComplete ? { completed: true } : undefined);
          const toastId = toast(`Trailing ${unitWord.toLowerCase()} removed`, { action: { label: "Undo", onClick: () => {
            toast.dismiss(toastId);
            const current = segmentsRef.current;
            const toRestore = removedSegs.filter(seg => !current.some(existing => existing.id === seg.id));
            if (!toRestore.length) return;
            const lastGroupIdx = current.map((s, idx) => s.groupId === groupId ? idx : -1).filter(i => i >= 0).at(-1);
            const restored = [...current];
            if (lastGroupIdx !== undefined) restored.splice(lastGroupIdx + 1, 0, ...toRestore);
            else restored.push(...toRestore);
            update(restored, { completed: wasCompleted, restoreSummary: prevSummary });
          } } });
        }} className={`h-8 w-8 border-white/15 bg-black/25 text-white${!canShrink ? " opacity-45" : ""}`}><Minus className="size-3.5" /></Button>
        <Button type="button" variant="outline" size="icon-sm" aria-label={`Increase repeat group ${unitWordPlural}`} onClick={() => {
          const previous = segmentsRef.current;
          const wasCompleteBeforeAdd = activityRefStatus.current && previous.length > 0 && previous.every(item => item.status !== "unknown");
          const prevSummary = activitySummaryRef.current;
          try {
            const next = addGroupIteration(previous, groupId);
            const addedIds = new Set(next.filter(item => !previous.some(prev => prev.id === item.id)).map(item => item.id));
            update(next);
            const toastId = toast(`${unitWord} added`, { action: { label: "Undo", onClick: () => { toast.dismiss(toastId); undoGroupAddition(addedIds, wasCompleteBeforeAdd, prevSummary); } } });
          } catch (error) { toast.error(error instanceof Error ? error.message : "Repeat could not be added"); }
        }} className="h-8 w-8 border-white/15 bg-black/25 text-white"><Plus className="size-3.5" /></Button>
        {blockOrder.length > 1 && (
          <>
            <Button type="button" variant="outline" size="icon-sm" disabled={groupPos <= 0} aria-label={`Move repeat group up`} onClick={() => update(moveSegmentBlock(segmentsRef.current, groupId, -1))} className="h-8 w-8 border-white/15 bg-black/25 text-white"><ChevronUp className="size-3.5" /></Button>
            <Button type="button" variant="outline" size="icon-sm" disabled={groupPos < 0 || groupPos >= blockOrder.length - 1} aria-label={`Move repeat group down`} onClick={() => update(moveSegmentBlock(segmentsRef.current, groupId, 1))} className="h-8 w-8 border-white/15 bg-black/25 text-white"><ChevronDown className="size-3.5" /></Button>
          </>
        )}
        {firstUnitKey && <Button type="button" variant="outline" size="sm" onClick={() => {
          const previous = segmentsRef.current;
          const wasCompleted = activityRefStatus.current;
          const prevSummary = activitySummaryRef.current;
          const next = duplicateSegmentOrGroup(previous, firstUnitKey);
          if (next.length === previous.length) { toast.error("Maximum 100 intervals per activity"); return; }
          const prevIds = new Set(previous.map((item) => item.id));
          const addedIds = new Set(next.filter((item) => !prevIds.has(item.id)).map((item) => item.id));
          update(next);
          const toastId = toast("Copied as loose intervals", { action: { label: "Undo", onClick: () => { toast.dismiss(toastId); const filtered = segmentsRef.current.filter((item) => !addedIds.has(item.id)); update(filtered, { completed: wasCompleted && filtered.length > 0 && filtered.every(item => item.status !== "unknown"), restoreSummary: prevSummary }); } } });
        }}>Copy loose</Button>}
        <Button type="button" variant="outline" disabled={!count.unknown} onClick={() => { const previous = segmentsRef.current; const next = preserveUneditedDualMetrics(completeSegmentGroup(previous, groupId)); finishDone(previous, next, `Done: rest of these ${unitWordPlural}`); }}>Done: rest of these {unitWordPlural}</Button>
        <Button type="button" variant="outline" onClick={() => repeatGroup(groupId)}>Repeat this {unitWord.toLowerCase()}</Button>
      </div>
    </div>;
  };
  return <section className="activity-stepper grouped-activity-stepper" aria-label={`${unitWord}s for ${activity.name}`}>
    {parsedPlanSegments && segments.length === 0 && (
      <div className="rounded-xl border border-[var(--lime)]/25 bg-[var(--lime)]/6 p-3">
        <p className="text-xs font-bold uppercase tracking-[0.06em] text-[var(--lime)]">Plan ready</p>
        <p className="mt-1 text-sm font-semibold text-white">{summarizeSegmentsToPlanLine(parsedPlanSegments)}</p>
        <Button type="button" size="sm" onClick={buildFromPlan} className="mt-2.5 min-h-11 bg-[var(--lime)] px-3.5 font-black text-[#11140d] hover:bg-[var(--lime)]/90">
          Build intervals
        </Button>
      </div>
    )}
    <div className="stepper-progress" aria-label={`${unitWord} progress`}>
      <span className="stepper-position">{currentUnit ? unitPosition(currentUnit, currentUnitIndex) : units.length ? `All ${units.length} ${resolvedWord} resolved · ${counts.done} done${counts.skipped ? ` · ${counts.skipped} skipped` : ""}` : "Nothing added yet"}</span>
      <span className="stepper-dots" role="img" aria-label={`${doneUnits} of ${units.length} ${resolvedWord} done`}>{units.map((unit, index) => <span key={unit.key} className={`stepper-dot ${unitDotClass(unit)} ${index === currentUnitIndex ? "is-current" : ""}`} title={`${unitTitle(unit)}: ${unit.segments.map(segmentPlanText).join(" · ")}`} />)}</span>
    </div>
    {isCircuit && <div className="stepper-rounds-bar">
      <div className="flex flex-col sm:flex-row sm:items-baseline sm:gap-2">
        <p className="stepper-rounds-count">{doneUnits} {doneUnits === 1 ? "round" : "rounds"} done</p>
        <span className="stepper-rounds-helper text-xs text-white/60">{Boolean(activity.completed) && !activityStillOpen(activity) ? "Complete" : `${doneUnits} ${doneUnits === 1 ? "round" : "rounds"} logged · Tap Mark activity complete when finished`}</span>
      </div>
      {lastDoneRound && <Button type="button" variant="outline" size="icon" className="rounds-step" aria-label="Undo round" onClick={undoRound}><Minus /><span className="sr-only">Undo round</span></Button>}
    </div>}
    {currentUnit && <div className="activity-stepper-current">
      {currentUnit.groupId ? <>
        <div className="stepper-current-text" aria-label={`Current ${unitTitle(currentUnit)}`}>
          <span className="stepper-part-plan sr-only">{unitTitle(currentUnit)}</span>
          {activity.intensity ? <span className="stepper-part-intensity">{activity.intensity}</span> : null}
          <div className="stepper-unit-stations">{currentUnit.segments.map((segment, index) => <div key={segment.id} className="stepper-unit-station-row"><span className="stepper-part-index">{index + 1}</span><span className="stepper-unit-station-name">{segmentDisplayText(segment)}</span><span className="stepper-part-status">{statusText(segment)}</span></div>)}</div>
        </div>
      </> : <>
        <button type="button" className="stepper-current-text" aria-expanded={expandedId === currentUnit.segments[0]!.id} aria-label={`Current ${unitPosition(currentUnit, currentUnitIndex)}: ${segmentDisplayText(currentUnit.segments[0]!)}`} onClick={() => { setLabelError(null); setExpandedId(value => value === currentUnit.segments[0]!.id ? null : currentUnit.segments[0]!.id); }}>
          <span className="stepper-part-plan">{segmentDisplayText(currentUnit.segments[0]!)}</span>
          {activity.intensity ? <span className="stepper-part-intensity">{activity.intensity}</span> : null}
        </button>
        {expandedId === currentUnit.segments[0]!.id && expandedPart(currentUnit.segments[0]!, segments.indexOf(currentUnit.segments[0]!), isCircuit ? "Station" : "Interval")}
      </>}
      {!currentUnit.groupId && currentUnit.segments[0]?.plannedDurationSec ? (
        <IntervalCountdownButton segmentId={currentUnit.segments[0].id} durationSec={currentUnit.segments[0].plannedDurationSec} soundEnabled={soundEnabled} />
      ) : null}
      <Button type="button" className="stepper-done-current bg-[var(--lime)] text-[#11140d]" onClick={() => doneUnit(currentUnit)}>{doneLabel(currentUnit)}</Button>
    </div>}
    {isCircuit && <div className="stepper-round-actions">
      <Button type="button" variant="outline" disabled={!counts.unknown} onClick={completeAll}>{completeAllLabel}</Button>
      {groupedUnits.length > 0 && <Button type="button" variant="outline" onClick={addAnotherRound}><Plus /> Add another round</Button>}
      <Button type="button" variant="outline" onClick={add}><Plus /> {addLabel}</Button>
    </div>}
    {isCircuit ? <details className="activity-details activity-stepper-units">
      <summary>Rounds &amp; stations ({countLabel(units.length, unitWord.toLowerCase())})</summary>
      <div className="mt-2 grid gap-2">
        {units.map((unit) => unit.groupId ? <div key={unit.key} className="activity-stepper-unit">
          <div className="stepper-unit-head">
            <span className="stepper-unit-title">{unitTitle(unit)}</span>
            <span className="stepper-unit-status">{unitStatusText(unit)}</span>
          </div>
          <div className="activity-stepper-unit-stations">{unit.segments.map((segment, index) => partCard(segment, index, "Station", false))}</div>
        </div> : <div key={unit.key} className="activity-stepper-unit">{partCard(unit.segments[0]!, segments.indexOf(unit.segments[0]!), "Station")}</div>)}
        {groups.map(groupFooter)}
        <Button type="button" variant="outline" onClick={add}><Plus /> Add station</Button>
      </div>
    </details> : <>
      <Button type="button" variant="ghost" aria-expanded={showAll} onClick={() => setShowAll(value => !value)}>{showAll ? "Hide sets" : units.length === 1 ? `Show 1 ${unitWord.toLowerCase()}` : `Show ${units.length} ${unitWordPlural}`}</Button>
      {showAll && <div className="activity-stepper-list">
        {units.map((unit) => unit.groupId ? <div key={unit.key} className="activity-stepper-unit">
          <div className="stepper-unit-row">
            <button type="button" className="stepper-unit-text" aria-expanded={expandedUnits.includes(unit.key)} aria-label={`${unitTitle(unit)}: ${unit.segments.map(segmentPlanText).join(" · ")}`} onClick={() => setExpandedUnits(current => current.includes(unit.key) ? current.filter(key => key !== unit.key) : [...current, unit.key])}>
              <span className="stepper-unit-title">{unitTitle(unit)}</span>
              <span className="stepper-unit-summary">{unit.segments.map(segmentPlanText).join(" + ")}</span>
              <span className="stepper-unit-status">{unitStatusText(unit)}</span>
            </button>
            {segmentCounts(unit.segments).unknown > 0 && <Button type="button" variant="outline" className="stepper-done" onClick={() => doneUnit(unit)}>{doneLabel(unit)}</Button>}
          </div>
          {expandedUnits.includes(unit.key) && <div className="activity-stepper-unit-stations">{unit.segments.map(segment => partCard(segment, segments.indexOf(segment), "Interval"))}</div>}
        </div> : <div key={unit.key}>{partCard(unit.segments[0]!, segments.indexOf(unit.segments[0]!), "Interval")}</div>)}
        {groups.map(groupFooter)}
        <Button type="button" variant="outline" onClick={add}><Plus /> {addLabel}</Button>
        <Button type="button" variant="outline" disabled={!counts.unknown} onClick={completeAll}>{completeAllLabel}</Button>
      </div>}
    </>}
  </section>;
}

function IntervalTimeInput({
  valueSec,
  placeholder,
  ariaLabel,
  onCommit,
}: {
  valueSec: number | null | undefined;
  placeholder?: string;
  ariaLabel: string;
  onCommit: (sec: number | null) => void;
}) {
  const [draft, setDraft] = useState(() => formatMmSs(valueSec));
  const focusedRef = useRef(false);
  const committedOnKeyRef = useRef(false);
  useEffect(() => {
    if (!focusedRef.current) setDraft(formatMmSs(valueSec));
  }, [valueSec]);
  const commit = (raw = draft) => {
    const trimmed = raw.trim();
    if (!trimmed) { onCommit(null); return; }
    const sec = parseMmSs(trimmed);
    if (sec !== null && sec > 0) { onCommit(sec); setDraft(formatMmSs(sec)); }
    else {
      if (sec === 0) toast.error("Duration must be greater than 0 seconds");
      setDraft(formatMmSs(valueSec));
    }
  };
  return (
    <Input
      aria-label={ariaLabel}
      value={draft}
      placeholder={placeholder ?? "3:00"}
      onFocus={() => { focusedRef.current = true; committedOnKeyRef.current = false; }}
      onChange={(event) => {
        const val = event.target.value;
        setDraft(val);
        const trimmed = val.trim();
        if (!trimmed) { onCommit(null); return; }
        if (/^\d{1,3}:\d{2}$/.test(trimmed)) {
          const sec = parseMmSs(trimmed);
          if (sec !== null && sec > 0) onCommit(sec);
        }
      }}
      onBlur={(event) => {
        focusedRef.current = false;
        if (!committedOnKeyRef.current) commit(event.currentTarget.value);
        committedOnKeyRef.current = false;
      }}
      onKeyDown={(event) => {
        if (event.key === "Enter") {
          event.preventDefault();
          committedOnKeyRef.current = true;
          commit(event.currentTarget.value);
          event.currentTarget.blur();
        }
      }}
      className="mt-1 h-10 border-white/10 bg-black/25 font-mono text-sm"
    />
  );
}

/** Merged Interval Redesign (§§3.1–3.8): plan-to-intervals builder, always-visible 1-line color-coded rows, inline m:ss editor with steppers/presets, repeat group ×N +/− with floor guard, unified quick-add, auto-complete on resolve, and editable completed rows. */
function ActivityStepper({
  activity,
  onChange,
  soundEnabled = true,
}: {
  activity: CardioEntry;
  onChange: (segments: ActivitySegment[], opts?: SegmentStepperUpdateOpts) => void;
  soundEnabled?: boolean;
}) {
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [expandedGroupId, setExpandedGroupId] = useState<string | null>(null);
  const [shownGroups, setShownGroups] = useState<Record<string, boolean>>({});
  const [labelEditingId, setLabelEditingId] = useState<string | null>(null);
  const [labelError, setLabelError] = useState<string | null>(null);
  const [quickKind, setQuickKind] = useState<ActivitySegment["kind"]>(activity.activityType === "run" ? "run" : activity.activityType === "walk" ? "walk" : "other");
  const [quickTime, setQuickTime] = useState("");
  const [quickDistM, setQuickDistM] = useState("");
  // Following the plan is the everyday view; building it is one tap away. Reopening a finished activity means changing it.
  const [editOpen, setEditOpen] = useState(Boolean(activity.completed));
  const [following, setFollowing] = useState(false);

  const segments = useMemo(() => activity.segments ?? [], [activity.segments]);
  const segmentsRef = useRef(segments);
  segmentsRef.current = segments;
  const activityCompletedRef = useRef(activity.completed);
  activityCompletedRef.current = activity.completed;
  const activitySummaryRef = useRef<SegmentSummarySnapshot>({
    actualDurationMin: activity.actualDurationMin,
    actualDistanceKm: activity.actualDistanceKm,
    completedAsPlanned: Boolean(activity.completedAsPlanned),
  });
  activitySummaryRef.current = {
    actualDurationMin: activity.actualDurationMin,
    actualDistanceKm: activity.actualDistanceKm,
    completedAsPlanned: Boolean(activity.completedAsPlanned),
  };

  const counts = segmentCounts(segments);
  const currentIndex = segments.findIndex(segment => segment.status === "unknown");
  const current = currentIndex >= 0 ? segments[currentIndex] : null;
  const editing = editOpen || segments.length === 0;
  const statusText = (segment: ActivitySegment) =>
    segment.status === "unknown" ? "Not confirmed" : segment.status === "modified" ? "Measured" : segment.status === "skipped" ? "Skipped" : "As prescribed";

  const parsedPlanSegments = useMemo(
    () => (segments.length === 0 && activity.intervals ? parsePlanTextToSegments(activity.intervals) : null),
    [segments.length, activity.intervals],
  );
  const liveSummary = useMemo(
    () => (segments.length > 0 ? summarizeSegmentsToPlanLine(segments) : ""),
    [segments],
  );

  const update = (next: ActivitySegment[], opts?: SegmentStepperUpdateOpts) => onChange(next, opts);
  const restoredFrom = (previous: ActivitySegment[]) => segmentsRef.current.map(segment => {
    const before = previous.find(item => item.id === segment.id);
    return before ? { ...segment, status: before.status } : segment;
  });

  // §3.6: auto-complete activity when the last interval resolves; Undo restores statuses & reopens if previous had unknown segments.
  const commitResolution = (previous: ActivitySegment[], next: ActivitySegment[], message: string) => {
    const prevSummary = activitySummaryRef.current;
    const allResolved = next.length > 0 && next.every(segment => segment.status !== "unknown");
    const hasDone = next.some(segment => (segment.status === "completed" || segment.status === "modified") && segment.kind !== "rest");
    const hadUnknown = previous.some(segment => segment.status === "unknown");
    if (allResolved && hasDone && (!activityCompletedRef.current || hadUnknown)) {
      const wasComplete = activityCompletedRef.current && !hadUnknown;
      update(next, { completed: true });
      const toastId = toast(message, { action: { label: "Undo", onClick: () => { toast.dismiss(toastId); update(restoredFrom(previous), { completed: wasComplete, restoreSummary: prevSummary }); } } });
    } else {
      update(next);
      const toastId = toast(message, { action: { label: "Undo", onClick: () => { toast.dismiss(toastId); update(restoredFrom(previous)); } } });
    }
  };

  const updateOne = (id: string, change: Partial<ActivitySegment>, opts?: SegmentStepperUpdateOpts) => {
    const nextSegments = segmentsRef.current.map(segment => {
      if (segment.id !== id) return segment;
      let next: ActivitySegment = { ...segment, ...change };
      if (next.kind === "rest") {
        next.plannedDistanceM = null;
        next.actualDistanceM = null;
      }
      if ((segment.status === "completed" || segment.status === "modified") && !("status" in change)) {
        if ("actualDurationSec" in change || "actualDistanceM" in change) {
          next.status = next.actualDurationSec == null && next.actualDistanceM == null ? "completed" : "modified";
        }
      }
      if (next.status === "modified") {
        next = preserveUneditedDualMetric(next);
      }
      return next;
    });
    const hasDone = nextSegments.some(item => item.status === "completed" || item.status === "modified");
    const allResolved = nextSegments.length > 0 && nextSegments.every(item => item.status !== "unknown");
    const reopen = change.status === "unknown" || (change.status === "skipped" && !hasDone);
    const shouldAutoComplete = change.status === "skipped" && allResolved && hasDone;
    update(nextSegments, opts ?? (reopen ? { completed: false } : shouldAutoComplete ? { completed: true } : undefined));
  };

  const doneOne = (segment: ActivitySegment) => {
    const previous = segmentsRef.current;
    const hasTyped = segment.actualDurationSec != null || segment.actualDistanceM != null;
    const next = previous.map(item => {
      if (item.id !== segment.id) return item;
      return hasTyped
        ? preserveUneditedDualMetric({ ...item, status: "modified" as const })
        : { ...item, status: "completed" as const };
    });
    if (expandedId === segment.id) setExpandedId(null);
    commitResolution(previous, next, `Done: ${segmentPlanText(segment)}`);
  };

  const completeAll = () => {
    const previous = segmentsRef.current;
    commitResolution(previous, preserveUneditedDualMetrics(resolveUnknownSegments(previous)), "All remaining intervals done");
  };

  const parsedQuickSec = quickTime.trim() ? parseMmSs(quickTime) : null;
  const quickTimeValid = !quickTime.trim() || (parsedQuickSec !== null && parsedQuickSec > 0);
  const parsedQuickM = quickKind !== "rest" && quickDistM.trim() ? Number(quickDistM) : null;
  const quickDistValid = parsedQuickM === null || (Number.isFinite(parsedQuickM) && parsedQuickM > 0 && parsedQuickM <= 1_000_000);
  const quickValid = quickTimeValid && ((parsedQuickSec !== null && parsedQuickSec > 0) || (parsedQuickM !== null && Number.isFinite(parsedQuickM) && parsedQuickM > 0));
  const quickAdd = () => {
    if (!quickValid || !quickDistValid) return;
    const previous = segmentsRef.current;
    if (previous.length >= 100) {
      toast.error("Maximum 100 intervals per activity");
      return;
    }
    const wasCompleted = activityCompletedRef.current;
    const prevSummary = activitySummaryRef.current;
    const addedId = uid("segment");
    update([...previous, {
      id: addedId,
      kind: quickKind,
      plannedDurationSec: parsedQuickSec,
      actualDurationSec: null,
      plannedDistanceM: parsedQuickM,
      actualDistanceM: null,
      status: "unknown",
    }]);
    setEditOpen(true);
    setQuickTime("");
    setQuickDistM("");
    const toastId = toast("Interval added", {
      action: {
        label: "Undo",
        onClick: () => {
          toast.dismiss(toastId);
          const next = segmentsRef.current.filter(item => item.id !== addedId);
          update(next, { completed: wasCompleted && (next.length === 0 || next.every(item => item.status !== "unknown")), restoreSummary: prevSummary });
        },
      },
    });
  };

  const buildFromPlan = () => {
    if (!parsedPlanSegments) return;
    const prevIds = new Set(segmentsRef.current.map((item) => item.id));
    const addedIds = new Set(parsedPlanSegments.filter((item) => !prevIds.has(item.id)).map((item) => item.id));
    update(parsedPlanSegments);
    const toastId = toast(`Built ${parsedPlanSegments.length} intervals from plan`, {
      action: { label: "Undo", onClick: () => { toast.dismiss(toastId); update(segmentsRef.current.filter((item) => !addedIds.has(item.id))); } },
    });
  };

  const adjustGroupCount = (groupId: string, delta: 1 | -1) => {
    const previous = segmentsRef.current;
    const wasCompleted = activityCompletedRef.current;
    const prevSummary = activitySummaryRef.current;
    const wasAllResolved = previous.length > 0 && previous.every(item => item.status !== "unknown");
    if (delta === 1) {
      try {
        const next = addGroupIteration(previous, groupId);
        const addedIds = new Set(next.filter(item => !previous.some(prev => prev.id === item.id)).map(item => item.id));
        update(next);
        const toastId = toast("Round added", { action: { label: "Undo", onClick: () => {
          toast.dismiss(toastId);
          const current = segmentsRef.current.filter(item => !addedIds.has(item.id));
          const canRestoreComplete = wasCompleted && wasAllResolved && current.length > 0 && current.every(item => item.status !== "unknown");
          update(current, { completed: canRestoreComplete, restoreSummary: prevSummary });
        } } });
      } catch (error) {
        toast.error(error instanceof Error ? error.message : "Could not add round");
      }
      return;
    }
    const res = removeLastUncompletedGroupIteration(previous, groupId);
    if (!res.removed) {
      toast.info(res.reason ?? "Cannot remove a logged round");
      return;
    }
    const removedSegs = previous.filter(seg => !res.segments.some(nextSeg => nextSeg.id === seg.id));
    const autoComplete = res.segments.length > 0 && res.segments.every(item => item.status !== "unknown") && res.segments.some(item => item.status === "completed" || item.status === "modified");
    update(res.segments, autoComplete ? { completed: true } : undefined);
    const toastId = toast("Trailing round removed", { action: { label: "Undo", onClick: () => {
      toast.dismiss(toastId);
      const current = segmentsRef.current;
      const lastGroupIdx = current.map((s, idx) => s.groupId === groupId ? idx : -1).filter(i => i >= 0).at(-1);
      const restored = [...current];
      if (lastGroupIdx !== undefined) restored.splice(lastGroupIdx + 1, 0, ...removedSegs);
      else restored.push(...removedSegs);
      update(restored, { completed: wasCompleted, restoreSummary: prevSummary });
    } } });
  };

  const expandedPart = (segment: ActivitySegment, index: number) => {
    const isCompleted = segment.status === "completed" || segment.status === "modified";
    const actualSummary = segment.status === "modified"
      ? [formatMmSs(segment.actualDurationSec), segment.kind !== "rest" && segment.actualDistanceM != null ? `${segment.actualDistanceM} m` : ""].filter(Boolean).join(" · ")
      : "";
    return (
      <div className="activity-stepper-expanded">
        <div className="stepper-quick-chips" role="group" aria-label={`Interval ${index + 1} kind`}>
          {(["run", "walk", "rest", "other"] as const).map(kind => (
            <button key={kind} type="button" aria-pressed={segment.kind === kind} onClick={() => updateOne(segment.id, { kind })}>
              {kind === "other" ? "Other" : kind[0]!.toUpperCase() + kind.slice(1)}
            </button>
          ))}
        </div>

        <div className="stepper-plan-fields">
          <label className="field-label">
            Plan (m:ss)
            <IntervalTimeInput
              ariaLabel={`Interval ${index + 1} plan time`}
              valueSec={segment.plannedDurationSec}
              onCommit={(sec) => updateOne(segment.id, { plannedDurationSec: sec })}
            />
          </label>
          {segment.kind !== "rest" && (
            <label className="field-label">
              Plan (m)
              <DecimalInput entryUnit="m"
                aria-label={`Interval ${index + 1} plan metres`}
                min={0}
                max={1000000}
                value={segment.plannedDistanceM ?? null}
                onValueChange={plannedDistanceM => updateOne(segment.id, { plannedDistanceM })}
                placeholder="—"
                className="mt-1 h-10 border-white/10 bg-black/25"
              />
            </label>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <Button type="button" size="sm" variant="outline" onClick={() => updateOne(segment.id, { plannedDurationSec: Math.max(15, (segment.plannedDurationSec ?? 0) - 15) })} className="min-h-9 border-white/10 px-2.5 text-xs text-white">−15s</Button>
          <Button type="button" size="sm" variant="outline" onClick={() => updateOne(segment.id, { plannedDurationSec: Math.min(86400, (segment.plannedDurationSec ?? 0) + 15) })} className="min-h-9 border-white/10 px-2.5 text-xs text-white">+15s</Button>
          {([
            { label: "1:00", sec: 60, m: null },
            { label: "2:00", sec: 120, m: null },
            { label: "3:00", sec: 180, m: null },
            ...(segment.kind !== "rest" ? [{ label: "400m", sec: null, m: 400 }, { label: "1km", sec: null, m: 1000 }] : []),
          ] as const).map((preset) => (
            <button
              key={preset.label}
              type="button"
              onClick={() => updateOne(segment.id, preset.sec !== null ? { plannedDurationSec: preset.sec } : { plannedDistanceM: preset.m })}
              className="min-h-9 rounded-lg border border-white/10 bg-black/25 px-2.5 text-xs font-bold text-white/80 hover:border-white/25 hover:text-white"
            >
              {preset.label}
            </button>
          ))}
        </div>

        <div className="stepper-actual-fields">
          <label className="field-label">
            Did different? (m:ss)
            <IntervalTimeInput
              ariaLabel={`Interval ${index + 1} actual time`}
              valueSec={segment.actualDurationSec ?? segment.plannedDurationSec}
              placeholder={formatMmSs(segment.plannedDurationSec) || "—"}
              onCommit={(sec) => {
                if (sec === null) {
                  updateOne(segment.id, {
                    actualDurationSec: null,
                    ...(isCompleted && segment.actualDistanceM == null ? { status: "completed" as const } : {}),
                  });
                  return;
                }
                if (sec === segment.plannedDurationSec && segment.actualDurationSec == null && segment.actualDistanceM == null) return;
                updateOne(segment.id, {
                  actualDurationSec: sec,
                  ...(isCompleted ? { status: "modified" as const } : {}),
                });
              }}
            />
          </label>
          {segment.kind !== "rest" && (
            <label className="field-label">
              Actual (m)
              <DecimalInput entryUnit="m"
                aria-label={`Interval ${index + 1} actual metres`}
                min={0}
                max={1000000}
                value={segment.actualDistanceM ?? null}
                placeholder={segment.plannedDistanceM != null ? String(segment.plannedDistanceM) : "—"}
                onValueChange={actualDistanceM => updateOne(segment.id, {
                  actualDistanceM,
                  ...(isCompleted
                    ? { status: actualDistanceM == null && segment.actualDurationSec == null ? ("completed" as const) : ("modified" as const) }
                    : {}),
                })}
                className="mt-1 h-10 border-white/10 bg-black/25"
              />
            </label>
          )}
        </div>

        {(labelEditingId === segment.id || Boolean(segment.label)) && (
          <label className="field-label block">
            Label · optional
            <Input
              aria-label={`Interval ${index + 1} label`}
              value={segment.label ?? ""}
              placeholder="Warm-up, Tempo, Strides…"
              onChange={event => {
                const value = event.target.value;
                const error = segmentLabelError(value);
                if (error) { setLabelError(error); return; }
                setLabelError(null);
                updateOne(segment.id, { label: value.trim() ? value : undefined });
              }}
              className="mt-1 h-9 border-white/10 bg-black/25"
            />
            {labelError && <p role="alert" className="mt-1 text-xs text-amber-100">{labelError}</p>}
          </label>
        )}

        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="segment-status">{statusText(segment)}{actualSummary ? ` · did ${actualSummary}` : ""}</span>
          <div className="segment-row-actions">
            <Button type="button" variant="outline" onClick={() => doneOne(segment)}>{segment.actualDurationSec != null || segment.actualDistanceM != null ? "Mark actual" : "Done"}</Button>
            <Button type="button" variant="ghost" onClick={() => { updateOne(segment.id, { status: "skipped" }); setExpandedId(null); }}>Skip</Button>
            {segment.status !== "unknown" && <Button type="button" variant="ghost" onClick={() => updateOne(segment.id, { status: "unknown" }, { completed: false })}>Undo</Button>}
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button type="button" variant="ghost" size="icon-sm" aria-label={`More actions for interval ${index + 1}`} className="min-h-11 min-w-11"><MoreHorizontal className="size-4" /></Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="border-white/10 bg-[#20231e] text-white">
                {!segment.groupId && (() => {
                  const units = segmentUnits(segments);
                  const unitIdx = units.findIndex(u => !u.groupId && u.segments[0]?.id === segment.id);
                  const unitKey = unitIdx >= 0 ? units[unitIdx]!.key : null;
                  const blockIdx = renderedBlocks.findIndex(block => block.kind === "single" && block.segment.id === segment.id);
                  return (
                    <>
                      <DropdownMenuItem className="min-h-11" onSelect={() => {
                        if (!unitKey) return;
                        const previous = segmentsRef.current;
                        const wasCompleted = activityCompletedRef.current;
                        const prevSummary = activitySummaryRef.current;
                        const next = duplicateSegmentOrGroup(previous, unitKey);
                        if (next.length === previous.length) { toast.error("Maximum 100 intervals per activity"); return; }
                        const prevIds = new Set(previous.map((item) => item.id));
                        const addedIds = new Set(next.filter((item) => !prevIds.has(item.id)).map((item) => item.id));
                        update(next);
                        const toastId = toast("Interval duplicated", { action: { label: "Undo", onClick: () => { toast.dismiss(toastId); const filtered = segmentsRef.current.filter((item) => !addedIds.has(item.id)); update(filtered, { completed: wasCompleted && filtered.length > 0 && filtered.every(item => item.status !== "unknown"), restoreSummary: prevSummary }); } } });
                      }}>Duplicate interval</DropdownMenuItem>
                      <DropdownMenuItem className="min-h-11" disabled={blockIdx <= 0} onSelect={() => {
                        update(moveUngroupedSegmentAcrossBlocks(segmentsRef.current, segment.id, -1));
                      }}>Move up</DropdownMenuItem>
                      <DropdownMenuItem className="min-h-11" disabled={blockIdx < 0 || blockIdx >= renderedBlocks.length - 1} onSelect={() => {
                        update(moveUngroupedSegmentAcrossBlocks(segmentsRef.current, segment.id, 1));
                      }}>Move down</DropdownMenuItem>
                    </>
                  );
                })()}
                <DropdownMenuItem className="min-h-11" onSelect={() => setLabelEditingId(id => id === segment.id ? null : segment.id)}>{segment.label ? "Edit label" : "Add label"}</DropdownMenuItem>
                {!segment.groupId && segment.status === "unknown" && !segmentHasTypedActual(segment) && (
                <DropdownMenuItem className="min-h-11 text-red-300" onSelect={() => {
                  const removed = segment;
                  const at = index;
                  const wasCompleted = activityCompletedRef.current;
                  const prevSummary = activitySummaryRef.current;
                  const next = segmentsRef.current.filter(item => item.id !== segment.id);
                  const autoComplete = next.length > 0 && next.every(item => item.status !== "unknown") && next.some(item => item.status === "completed" || item.status === "modified");
                  update(next, autoComplete ? { completed: true } : undefined);
                  if (expandedId === segment.id) setExpandedId(null);
                  const toastId = toast(`Interval ${index + 1} removed`, {
                    action: {
                      label: "Undo",
                      onClick: () => {
                        toast.dismiss(toastId);
                        const list = [...segmentsRef.current];
                        list.splice(Math.min(at, list.length), 0, removed);
                        update(list, { completed: wasCompleted, restoreSummary: prevSummary });
                      },
                    },
                  });
                }}>Remove</DropdownMenuItem>
                )}
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </div>
      </div>
    );
  };

  const partRow = (segment: ActivitySegment, index: number) => {
    const actualDiff = segment.status === "modified"
      ? [segment.actualDurationSec != null ? formatMmSs(segment.actualDurationSec) : "", segment.kind !== "rest" && segment.actualDistanceM != null ? `${segment.actualDistanceM} m` : ""].filter(Boolean).join(" · ")
      : "";
    return (
      <div key={segment.id} className={`activity-stepper-part interval-rail-${segmentPhase(segment, segments)} ${segment.status === "completed" ? "is-done" : segment.status === "modified" ? "is-measured" : segment.status === "skipped" ? "is-skipped" : ""} ${index === currentIndex ? "is-current-row" : ""}`}>
        <button type="button" className="stepper-part-text" aria-expanded={expandedId === segment.id} aria-label={`Interval ${index + 1}: ${segmentPlanText(segment)}, ${statusText(segment)}`} onClick={() => { setLabelError(null); setExpandedId(value => value === segment.id ? null : segment.id); }}>
          <span className="stepper-part-index">{index + 1}</span>
          <span className="stepper-part-copy">
            <span className="stepper-part-plan">{segmentPlanText(segment)}{actualDiff ? <em className="not-italic text-[var(--lime)]"> → did {actualDiff}</em> : null}</span>
            {index === currentIndex && activity.intensity ? <span className="stepper-part-intensity">{activity.intensity}</span> : null}
          </span>
          {(editing || segment.status !== "unknown") && <span className="stepper-part-status">{statusText(segment)}</span>}
        </button>
        {segment.status === "unknown" && (editing || expandedId === segment.id || index === currentIndex) && <Button type="button" variant="outline" className={`stepper-done ${index === currentIndex ? "stepper-done-current" : ""}`} onClick={() => doneOne(segment)}>Done: {segmentPlanText(segment)}</Button>}
        {expandedId === segment.id && expandedPart(segment, index)}
      </div>
    );
  };

  const renderedBlocks = useMemo(() => {
    const items: Array<{ kind: "single"; segment: ActivitySegment; index: number } | { kind: "group"; groupId: string; segments: Array<{ segment: ActivitySegment; index: number }> }> = [];
    const seenGroups = new Map<string, { kind: "group"; groupId: string; segments: Array<{ segment: ActivitySegment; index: number }> }>();
    segments.forEach((segment, index) => {
      if (!segment.groupId) {
        items.push({ kind: "single", segment, index });
        return;
      }
      let entry = seenGroups.get(segment.groupId);
      if (!entry) {
        entry = { kind: "group", groupId: segment.groupId, segments: [] };
        seenGroups.set(segment.groupId, entry);
        items.push(entry);
      }
      entry.segments.push({ segment, index });
    });
    return items;
  }, [segments]);

  return (
    <section className={`activity-stepper ${editing ? "" : "is-following"}`} aria-label={`Intervals for ${activity.name}`}>
      {parsedPlanSegments && segments.length === 0 && (
        <div className="rounded-xl border border-[var(--lime)]/25 bg-[var(--lime)]/6 p-3">
          <p className="text-xs font-bold uppercase tracking-[0.06em] text-[var(--lime)]">Plan ready</p>
          <p className="mt-1 text-sm font-semibold text-white">{summarizeSegmentsToPlanLine(parsedPlanSegments)}</p>
          <Button type="button" size="sm" onClick={buildFromPlan} className="mt-2.5 min-h-11 bg-[var(--lime)] px-3.5 font-black text-[#11140d] hover:bg-[var(--lime)]/90">
            Build intervals
          </Button>
        </div>
      )}

      {liveSummary && (editing || (activity.intervals && activity.intervals.trim() !== liveSummary.trim())) && (
        <div className="space-y-0.5">
          {editing && <p className="text-xs font-semibold text-white/75">{liveSummary}</p>}
          {activity.intervals && activity.intervals.trim() !== liveSummary.trim() && (
            <p className="text-[11px] text-white/50">Plan: {activity.intervals}</p>
          )}
        </div>
      )}

      {segments.length > 0 && (
        <>
          <div className="stepper-progress" aria-label="Interval progress">
            <span className="stepper-position">{current ? `Interval ${currentIndex + 1} of ${segments.length}` : `All ${segments.length} intervals resolved · ${counts.done} done${counts.skipped ? ` · ${counts.skipped} skipped` : ""}`}</span>
          </div>
          <PlanBar segments={segments} />
          {current && !editing && (
            <Button type="button" onClick={() => { if (soundEnabled) unlockRestAudio(); setFollowing(true); }} className="min-h-14 w-full bg-[var(--lime)] text-base font-black text-[#11140d]"><Play className="size-5" />{counts.done || runWasStarted(activity.id) ? "Continue" : "Start"} {activity.activityType === "run" ? "run" : "intervals"}</Button>
          )}

          <div className="activity-stepper-list">
            {renderedBlocks.map((block) => {
              if (block.kind === "single") {
                return partRow(block.segment, block.index);
              }
              const groupSegs = block.segments.map(s => s.segment);
              const iterations = [...new Set(groupSegs.map(s => s.iteration ?? 1))].sort((a, b) => a - b);
              const editableIter = iterations.find(iter => groupSegs.some(s => (s.iteration ?? 1) === iter && s.status === "unknown" && !segmentHasTypedActual(s)));
              const firstEditableIter = editableIter ?? iterations[0] ?? 1;
              const noEditableRounds = editableIter === undefined;
              const pattern = groupSegs.filter(s => (s.iteration ?? 1) === firstEditableIter);
              const patternSummary = pattern.map(segmentPlanText).join(" + ");
              const showGroupAll = Boolean(shownGroups[block.groupId]) || block.segments.some(({ segment }) => segment.id === expandedId);
              const openRound = groupSegs.find(s => s.status === "unknown")?.iteration ?? iterations[iterations.length - 1] ?? 1;
              const visibleRows = showGroupAll ? block.segments : editing ? block.segments.slice(0, 2) : block.segments.filter(({ segment }) => (segment.iteration ?? 1) === openRound);
              const hiddenCount = block.segments.length - visibleRows.length;
              const canShrink = removeLastUncompletedGroupIteration(segments, block.groupId).removed;
              const groupBlockIdx = renderedBlocks.findIndex(item => item.kind === "group" && item.groupId === block.groupId);

              return (
                <div key={block.groupId} className="interval-group-card">
                  {!editing ? (
                    <p className="interval-round-title"><strong>{showGroupAll ? `${iterations.length} rounds` : `Round ${iterations.indexOf(openRound) + 1} of ${iterations.length}`}</strong></p>
                  ) : (
                  <div className="interval-group-header">
                    <button
                      type="button"
                      className="min-w-0 flex-1 text-left text-xs font-extrabold text-white/90"
                      onClick={() => setExpandedGroupId(id => id === block.groupId ? null : block.groupId)}
                    >
                      <span>{patternSummary}</span>
                    </button>
                    <div className="flex shrink-0 items-center gap-1">
                      <span className="px-1 text-xs font-black text-[var(--lime)]">×{iterations.length}</span>
                      <Button type="button" variant="outline" size="icon-sm" aria-disabled={!canShrink} aria-label={`Decrease rounds for ${patternSummary}`} onClick={() => adjustGroupCount(block.groupId, -1)} className={`h-8 w-8 border-white/15 bg-black/25 text-white${!canShrink ? " opacity-45" : ""}`}><Minus className="size-3.5" /></Button>
                      <Button type="button" variant="outline" size="icon-sm" aria-label={`Increase rounds for ${patternSummary}`} onClick={() => adjustGroupCount(block.groupId, 1)} className="h-8 w-8 border-white/15 bg-black/25 text-white"><Plus className="size-3.5" /></Button>
                      {renderedBlocks.length > 1 && (
                        <>
                          <Button type="button" variant="outline" size="icon-sm" disabled={groupBlockIdx <= 0} aria-label={`Move ${patternSummary} up`} onClick={() => update(moveSegmentBlock(segmentsRef.current, block.groupId, -1))} className="h-8 w-8 border-white/15 bg-black/25 text-white"><ChevronUp className="size-3.5" /></Button>
                          <Button type="button" variant="outline" size="icon-sm" disabled={groupBlockIdx < 0 || groupBlockIdx >= renderedBlocks.length - 1} aria-label={`Move ${patternSummary} down`} onClick={() => update(moveSegmentBlock(segmentsRef.current, block.groupId, 1))} className="h-8 w-8 border-white/15 bg-black/25 text-white"><ChevronDown className="size-3.5" /></Button>
                        </>
                      )}
                    </div>
                  </div>
                  )}
                  {editing && expandedGroupId === block.groupId && (
                    <div className="space-y-2 border-b border-white/8 bg-black/25 p-2.5">
                      {noEditableRounds ? (
                        <p className="text-[11px] font-bold text-white/70">All rounds in this group are logged. Edit individual rows below or add a round with +.</p>
                      ) : (
                      <>
                      <p className="text-[11px] font-bold text-white/70">Edits remaining uncompleted rounds only (completed rounds stay locked):</p>
                      {pattern.map((slot, slotIdx) => (
                        <div key={slot.id} className="space-y-1.5 border-t border-white/6 pt-1.5 first:border-t-0 first:pt-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-xs font-bold text-white/80">{slotIdx + 1}. {slot.kind}</span>
                            <div className="stepper-quick-chips" role="group" aria-label={`Group step ${slotIdx + 1} kind`}>
                              {(["run", "walk", "rest", "other"] as const).map(kind => (
                                <button key={kind} type="button" aria-pressed={slot.kind === kind} onClick={() => update(updateGroupUncompletedPattern(segmentsRef.current, block.groupId, slotIdx, { kind }))}>
                                  {kind === "other" ? "Other" : kind[0]!.toUpperCase() + kind.slice(1)}
                                </button>
                              ))}
                            </div>
                            <div className="w-24">
                              <IntervalTimeInput
                                ariaLabel={`Group step ${slotIdx + 1} duration`}
                                valueSec={slot.plannedDurationSec}
                                onCommit={(sec) => update(updateGroupUncompletedPattern(segmentsRef.current, block.groupId, slotIdx, { plannedDurationSec: sec }))}
                              />
                            </div>
                            {slot.kind !== "rest" && (
                              <div className="w-24">
                                <DecimalInput entryUnit="m"
                                  aria-label={`Group step ${slotIdx + 1} distance metres`}
                                  min={0}
                                  max={1000000}
                                  value={slot.plannedDistanceM ?? null}
                                  placeholder="m"
                                  onValueChange={(m) => update(updateGroupUncompletedPattern(segmentsRef.current, block.groupId, slotIdx, { plannedDistanceM: m }))}
                                  className="mt-1 h-10 border-white/10 bg-black/25"
                                />
                              </div>
                            )}
                          </div>
                          <div className="flex flex-wrap items-center gap-1">
                            <Button type="button" size="sm" variant="outline" onClick={() => update(updateGroupUncompletedPattern(segmentsRef.current, block.groupId, slotIdx, { plannedDurationSec: Math.max(15, (slot.plannedDurationSec ?? 0) - 15) }))} className="min-h-8 border-white/10 px-2 text-[11px] text-white">−15s</Button>
                            <Button type="button" size="sm" variant="outline" onClick={() => update(updateGroupUncompletedPattern(segmentsRef.current, block.groupId, slotIdx, { plannedDurationSec: Math.min(86400, (slot.plannedDurationSec ?? 0) + 15) }))} className="min-h-8 border-white/10 px-2 text-[11px] text-white">+15s</Button>
                            {([
                              { label: "1:00", sec: 60, m: null },
                              { label: "2:00", sec: 120, m: null },
                              { label: "3:00", sec: 180, m: null },
                              ...(slot.kind !== "rest" ? [{ label: "400m", sec: null, m: 400 }, { label: "1km", sec: null, m: 1000 }] : []),
                            ] as const).map((preset) => (
                              <button
                                key={preset.label}
                                type="button"
                                onClick={() => update(updateGroupUncompletedPattern(segmentsRef.current, block.groupId, slotIdx, preset.sec !== null ? { plannedDurationSec: preset.sec } : { plannedDistanceM: preset.m }))}
                                className="min-h-8 rounded-md border border-white/10 bg-black/25 px-2 text-[11px] font-bold text-white/80 hover:border-white/25 hover:text-white"
                              >
                                {preset.label}
                              </button>
                            ))}
                          </div>
                        </div>
                      ))}
                      </>
                      )}
                    </div>
                  )}
                  <div className="space-y-1.5 p-2">
                    {visibleRows.map(({ segment, index }) => partRow(segment, index))}
                    {hiddenCount > 0 && (
                      <Button type="button" variant="ghost" size="sm" onClick={() => setShownGroups(g => ({ ...g, [block.groupId]: true }))} className="w-full text-xs text-white/75 hover:text-white">
                        {editing ? `… ${hiddenCount} more (tap to show)` : `Show all ${iterations.length} rounds`}
                      </Button>
                    )}
                    {showGroupAll && iterations.length > 1 && block.segments.length > 2 && (
                      <Button type="button" variant="ghost" size="sm" onClick={() => { if (block.segments.some(({ segment }) => segment.id === expandedId)) setExpandedId(null); setShownGroups(g => ({ ...g, [block.groupId]: false })); }} className="w-full text-xs text-white/65 hover:text-white">
                        {editing ? "Show fewer" : "Show one round"}
                      </Button>
                    )}
                  </div>
                </div>
              );
            })}
            {counts.unknown > 0 && (
              <Button type="button" variant="outline" onClick={completeAll} className="w-full border-white/12 text-white">Complete all remaining</Button>
            )}
            <Button type="button" variant="ghost" aria-pressed={editOpen} onClick={() => { setExpandedGroupId(null); setEditOpen(value => !value); }} className="w-full text-sm font-bold text-white/75">{editOpen ? "Done editing" : "Edit intervals"}</Button>
          </div>
        </>
      )}

      {following && (
        <IntervalRun
          activity={activity}
          soundEnabled={soundEnabled}
          onProgress={(next) => update(next)}
          onFinish={(next) => { setFollowing(false); commitResolution(segmentsRef.current, next, activity.activityType === "run" ? "Run saved" : "Intervals saved"); }}
          onEdit={() => { setFollowing(false); setEditOpen(true); }}
          onClose={() => setFollowing(false)}
        />
      )}
      {segments.length === 0 && !parsedPlanSegments && ["run", "walk", "bike", "row"].includes(activity.activityType) && (
        <>
          <IntervalSetup kind={activity.activityType === "run" ? "run" : activity.activityType === "walk" ? "walk" : "other"} onBuild={(built) => { setEditOpen(false); update(built); }} />
          <p className="m-0 text-sm font-bold text-white/70">Or add them one by one</p>
        </>
      )}
      {editing && <div className="stepper-quick-add">
        <div className="stepper-quick-chips" role="group" aria-label="Quick-add kind">
          {(["run", "walk", "rest", "other"] as const).map(kind => (
            <button key={kind} type="button" aria-pressed={quickKind === kind} onClick={() => setQuickKind(kind)}>
              {kind === "other" ? "Other" : kind[0]!.toUpperCase() + kind.slice(1)}
            </button>
          ))}
        </div>
        <div className="stepper-quick-row">
          <label className="field-label">
            Time (m:ss)
            <Input
              aria-label="Quick-add time (m:ss)"
              value={quickTime}
              placeholder="3:00"
              className="mt-1 h-11 border-white/10 bg-black/20 font-mono"
              onChange={event => setQuickTime(event.target.value)}
              onKeyDown={event => { if (event.key === "Enter") { event.preventDefault(); quickAdd(); } }}
            />
          </label>
          {quickKind !== "rest" && (
            <label className="field-label">
              Metres
              <Input
                inputMode="numeric"
                aria-label="Quick-add metres"
                value={quickDistM}
                placeholder="400"
                className="mt-1 h-11 border-white/10 bg-black/20"
                onChange={event => setQuickDistM(event.target.value)}
                onKeyDown={event => { if (event.key === "Enter") { event.preventDefault(); quickAdd(); } }}
              />
            </label>
          )}
          <Button type="button" disabled={!quickValid || !quickDistValid} onClick={quickAdd} className="self-end bg-white/10 font-bold text-white hover:bg-white/16">+ Add</Button>
        </div>
      </div>}
    </section>
  );
}

/** Splits "12 min AMRAP: 10 burpees, 15 swings (24 kg), 200 m run" into a heading and one row per exercise; null when it does not look like a list. */
function amrapParts(text: string): { head: string; items: string[] } | null {
  const match = /^([^:\n]{1,60}):\s*([\s\S]+)$/.exec(text.trim());
  if (!match) return null;
  const items = match[2]!.split(/,\s*(?![^()]*\))|\n+/).map(item => item.trim()).filter(Boolean);
  return items.length >= 2 ? { head: match[1]!.trim(), items } : null;
}

/** Content of an activity without its edit stamps, to tell whether anything changed since.
 * Keys are sorted because saving rebuilds the object in the order of the schema. */
const activitySignature = (activity: CardioEntry) => JSON.stringify(activity, (key, value: unknown) =>
  key === "updatedAt" ? undefined
    : value && typeof value === "object" && !Array.isArray(value) ? Object.fromEntries(Object.entries(value).sort(([a], [b]) => a < b ? -1 : 1))
    : value);

function CardioEditor({
  isNext,
  isQuickLog: _isQuickLog = false,
  initiallyOpen = false,
  openOverride,
  onOpenChange,
  onCollapseOthers,
  soundEnabled = true,
  activity,
  onChange,
  onCompleteEffort,
  onLater,
  onMoveUp,
  onMoveDown,
  canMoveUp,
  canMoveDown,
  onRemove,
  demoMode = false,
  catalogSvg,
  catalogSubtitle,
  iconStyle = "light",
  onPreviewThumb,
}: {
  isNext: boolean;
  isQuickLog?: boolean;
  initiallyOpen?: boolean;
  openOverride?: boolean;
  onOpenChange?: (open: boolean) => void;
  onCollapseOthers?: () => void;
  activity: CardioEntry;
  onChange: (activity: CardioEntry) => void;
  onCompleteEffort: (seconds: number, effortId?: string) => void;
  onLater: () => void;
  onMoveUp: () => void;
  onMoveDown: () => void;
  canMoveUp: boolean;
  canMoveDown: boolean;
  onRemove: () => void;
  demoMode?: boolean;
  soundEnabled?: boolean;
  catalogSvg?: string | null;
  catalogSubtitle?: string;
  iconStyle?: "light" | "dark";
  onPreviewThumb?: (item: { name: string; svg?: string | null; subtitle?: string }) => void;
}) {
  const [showCompleted, setShowCompleted] = useState(false);
  const [open, setOpen] = useState(initiallyOpen);
  const isOpen = openOverride !== undefined ? openOverride : open;
  const setCardOpen = (nextOpen: boolean) => { setOpen(nextOpen); onOpenChange?.(nextOpen); };
  const [intervalsOpen, setIntervalsOpen] = useState(false);
  // A run is followed interval by interval, so its totals come after the list. Decided once: moving them mid-edit would close the open details.
  const [totalsLast] = useState(() => Boolean(activity.segments?.length) && activity.activityType !== "circuit" && activity.activityType !== "swim");
  const [expandedEffortId, setExpandedEffortId] = useState<string | null>(null);
  const [editingMoves, setEditingMoves] = useState(() => activity.mobilityMoves.some((move) => !move.name.trim()));
  const style = activityLoggingStyle(activity);
  const efforts = activity.efforts ?? [];
  const distanceUnit = activity.activityType === "swim" || activity.activityType === "row" || (activity.activityType === "other" && (style === "efforts" || Boolean(activity.segments?.length))) ? "m" : "km";
  const distanceValue = (value: number | null) => value === null ? null : displayedDistance(value, distanceUnit);
  const readDistance = (value: number | null) => value === null ? null : distanceUnit === "m" ? value / 1000 : value;
  const showDistance = (style === "single" || Boolean(activity.segments?.length)) && !["mobility", "circuit", "force", "yoga", "soccer", "grappling", "water_polo"].includes(activity.activityType);
  const showPerformanceDetails = ["run", "ruck", "hike", "walk", "bike", "swim", "row"].includes(activity.activityType);
  const activityRef = useRef(activity);
  activityRef.current = activity;
  const stampNestedList = <T extends { id: string; updatedAt?: string }>(
    prev: T[] | undefined,
    next: T[] | undefined,
    now: string,
  ): T[] | undefined => {
    if (next === undefined) return undefined;
    const prevById = new Map((prev ?? []).map((item) => [item.id, item]));
    return next.map((item) => {
      const before = prevById.get(item.id);
      if (!before) return { ...item, updatedAt: item.updatedAt ?? now };
      const keys = new Set([...Object.keys(before), ...Object.keys(item)]);
      let changed = false;
      for (const k of keys) {
        if (k === "updatedAt") continue;
        if ((before as Record<string, unknown>)[k] !== (item as Record<string, unknown>)[k]) {
          changed = true;
          break;
        }
      }
      return changed ? { ...item, updatedAt: now } : item;
    });
  };
  const trackDeletedIds = <T extends { id: string }>(
    prev: T[] | undefined,
    next: T[] | undefined,
    existingDeleted: string[] | undefined,
  ): string[] | undefined => {
    if (next === undefined) return existingDeleted;
    const nextIds = new Set(next.map((item) => item.id));
    const removedIds = (prev ?? []).map((item) => item.id).filter((id) => !nextIds.has(id));
    const combined = [...new Set([...(existingDeleted ?? []).filter((id) => !nextIds.has(id)), ...removedIds])];
    return combined.length ? combined : undefined;
  };
  const update = (changes: Partial<CardioEntry>, changesActual = false) => {
    const now = new Date().toISOString();
    const stamped: Partial<CardioEntry> = { ...changes };
    if ("segments" in changes) {
      stamped.segments = stampNestedList(activityRef.current.segments, changes.segments, now);
      stamped.deletedSegmentIds = trackDeletedIds(activityRef.current.segments, stamped.segments, activityRef.current.deletedSegmentIds);
    }
    if ("efforts" in changes) {
      stamped.efforts = stampNestedList(activityRef.current.efforts, changes.efforts, now);
      stamped.deletedEffortIds = trackDeletedIds(activityRef.current.efforts, stamped.efforts, activityRef.current.deletedEffortIds);
    }
    if ("mobilityMoves" in changes) {
      stamped.mobilityMoves = stampNestedList(activityRef.current.mobilityMoves, changes.mobilityMoves, now) ?? [];
      stamped.deletedMobilityMoveIds = trackDeletedIds(activityRef.current.mobilityMoves, stamped.mobilityMoves, activityRef.current.deletedMobilityMoveIds);
    }
    return onChange({
      ...activityRef.current,
      ...stamped,
      completedAsPlanned: "completedAsPlanned" in changes ? Boolean(changes.completedAsPlanned) : changesActual ? false : activityRef.current.completedAsPlanned,
      updatedAt: now,
    });
  };
  const postSessionNoSegments = ["yoga", "grappling", "soccer", "water_polo"].includes(activity.activityType) && !activity.segments?.length;
  const mobilitySessionCard = activity.activityType === "mobility" && style === "routine";
  const canAddIntervals = ["run", "walk", "hike", "ruck", "bike", "row", "swim", "circuit", "other"].includes(activity.activityType) && style !== "efforts";
  const hasParseablePlan = useMemo(() => Boolean(activity.intervals && parsePlanTextToSegments(activity.intervals)), [activity.intervals]);
  const isActivityComplete = !activity.skipped && (activity.segments?.length ? (Boolean(activity.completed) && !activityStillOpen(activity)) : Boolean(activity.completed));
  if (!isOpen && !isActivityComplete) {
    const summary = [activity.skipped ? "Skipped" : null, activity.activityType === "other" ? "Custom activity" : activity.activityType.replace(/_/g, " "), activity.segments?.length ? segmentCountLabel(activity.segments) : activity.plannedDurationMin !== null ? `${formatMeasure(activity.plannedDurationMin)} min` : "", activity.intensity].filter(Boolean).join(" · ");
    const warning = unusualActivityWarning(activity);
    const openLabel = activity.segments?.some((segment) => segment.status !== "unknown") ? "Edit" : "Log";
    const planLine = activity.segments?.length && !activity.skipped ? summarizeSegmentsToPlanLine(activity.segments) : "";
    return <div className="activity-summary-wrap">
      <button type="button" className="completed-block activity-summary" onClick={() => setCardOpen(true)} aria-label={`${openLabel} ${activity.name}`}><span className="completed-block-copy"><strong>{activity.name}</strong><small>{summary}</small>{planLine && <small className="activity-plan-line">{planLine}</small>}</span><span className="completed-block-edit">{openLabel} <ChevronDown /></span></button>
      {mobilitySessionCard && !activity.skipped && <MobilityMoves moves={activity.mobilityMoves} className="is-attached" />}
      {warning && <p role="status" className="activity-warning">{warning}</p>}
    </div>;
  }
  if (isActivityComplete && !showCompleted) {
    const facts = [activityEffortSummary(activity), !activity.segments?.length && (activity.roundsDone ?? 0) > 0 ? `${activity.roundsDone} ${activity.roundsDone === 1 ? "round" : "rounds"} done` : null, performedDuration(activity) !== null ? minutesText(performedDuration(activity)!) : null, showDistance && performedDistance(activity) !== null ? `${formatMeasure(distanceValue(performedDistance(activity)!)!)} ${distanceUnit}` : null, activity.speedKmh != null ? `${formatMeasure(activity.speedKmh)} km/h` : null, activity.effort ? `Effort ${activity.effort}/10` : null].filter(Boolean).join(" · ");
    const warning = unusualActivityWarning(activity);
    return <>
      <button type="button" className="completed-block" onClick={() => setShowCompleted(true)} aria-label={`Edit completed ${activity.name}`}><span className="completed-block-icon"><Check /></span><span className="completed-block-copy"><strong>{activity.name}</strong><small>Complete{facts ? ` · ${facts}` : ""}</small></span><span className="completed-block-edit">Edit <ChevronDown /></span></button>
      {warning && <p role="status" className="activity-warning">{warning}</p>}
    </>;
  }
  const hasIntervalsVisible = style !== "efforts" && (Boolean(activity.segments?.length) || intervalsOpen || hasParseablePlan);
  const totals = (
        <div className="activity-basics-row">
        {style !== "efforts" && <div className="activity-basics">
          <label className="field-label">Minutes<DecimalInput entryUnit="min" min={0} max={1440} value={activity.actualDurationMin} onValueChange={(actualDurationMin) => update({ actualDurationMin }, true)} placeholder={activity.plannedDurationMin === null ? "—" : formatMeasure(activity.plannedDurationMin)} className={`mt-1 h-9 border-white/8 bg-black/20 ${activity.actualDurationMin == null ? "is-target" : "has-actual"}`} /></label>
          {showDistance && <label className="field-label">Distance {distanceUnit}<DecimalInput entryUnit={distanceUnit} min={0} max={distanceUnit === "m" ? 1000000 : 1000} value={distanceValue(activity.actualDistanceKm)} onValueChange={(value) => update({ actualDistanceKm: readDistance(value) }, true)} placeholder={distanceValue(activity.plannedDistanceKm) === null ? "—" : formatMeasure(distanceValue(activity.plannedDistanceKm)!)} className="mt-1 h-9 border-white/8 bg-black/20" /></label>}
          {activity.activityType === "bike" && <label className="field-label">Speed (km/h)<DecimalInput min={0} max={150} value={activity.speedKmh ?? null} onValueChange={(speedKmh) => update({ speedKmh }, true)} placeholder="—" className="mt-1 h-9 border-white/8 bg-black/20" /></label>}
          {activity.activityType === "ruck" && style === "single" && (
            <label className="field-label">
              Pack load
              <div className="mt-1 flex items-center gap-1.5">
                <DecimalInput entryUnit={activity.ruckLoadUnit} min={0} max={1000} value={activity.ruckLoad} onValueChange={(ruckLoad) => update({ ruckLoad }, true)} placeholder="—" className="h-9 flex-1 border-white/8 bg-black/20" />
                <button
                  type="button"
                  aria-label="Toggle ruck pack unit"
                  onClick={() => {
                    const nextUnit: Unit = activity.ruckLoadUnit === "lb" ? "kg" : "lb";
                    update({ ruckLoadUnit: nextUnit, ruckLoad: activity.ruckLoad === null ? null : roundConvertedWeight(activity.ruckLoad, activity.ruckLoadUnit, nextUnit) }, true);
                  }}
                  className="h-9 rounded-md border border-white/12 bg-black/25 px-2.5 text-xs font-bold text-white/85 hover:text-white"
                >
                  {activity.ruckLoadUnit}
                </button>
              </div>
            </label>
          )}
        </div>}
        <details className="activity-details"><summary>{activity.activityType === "mobility" ? "Activity options" : "More details"}{activity.intensity ? ` · ${activity.intensity}` : ""}</summary>
          <div className="activity-option-grid"><label className="field-label">Activity effort / 10<Input inputMode="decimal" value={activity.effort} placeholder="—" onChange={(event) => update({ effort: event.target.value }, true)} /></label>
            <label className="field-label">Type<NativeSelect value={activity.activityType} onChange={(event) => {
              const nextType = event.target.value as CardioEntry["activityType"];
              const before = activityRef.current;
              if (nextType === before.activityType) return;
              const after = sanitizeActivityForTypeChange(before, nextType);
              onChange(after);
              const cleared = [
                before.segments?.length && !after.segments?.length ? "intervals" : "",
                before.efforts?.length && !after.efforts?.length ? "efforts" : "",
                before.mobilityMoves.length && !after.mobilityMoves.length ? "moves" : "",
                before.intervals && !after.intervals ? "plan text" : "",
              ].filter(Boolean);
              const signature = activitySignature(after);
              const toastId = toast("Activity type changed", {
                description: cleared.length ? `Removed ${cleared.join(", ")} that do not fit the new type.` : undefined,
                duration: 8000,
                action: { label: "Undo", onClick: () => {
                  toast.dismiss(toastId);
                  if (activitySignature(activityRef.current) !== signature) { toast.info("This activity changed since — Undo is no longer available"); return; }
                  onChange({ ...before, updatedAt: new Date().toISOString() });
                } },
              });
            }} aria-label="Activity type" className="mt-1 w-full border-white/8 bg-black/20">{(["run", "swim", "water_polo", "bike", "row", "walk", "hike", "ruck", "mobility", "circuit", "force", "soccer", "grappling", "yoga", "other"] as const).map((type) => <NativeSelectOption key={type} value={type}>{type === "other" ? "Custom activity" : type === "force" ? "Sled / FORCE" : type === "water_polo" ? "Water Polo" : type.charAt(0).toUpperCase() + type.slice(1)}</NativeSelectOption>)}</NativeSelect></label>
            {style === "efforts" && <><label className="field-label">Effort load unit<NativeSelect value={activity.effortLoadUnit ?? "lb"} onChange={(event) => {
              const from = activityRef.current.effortLoadUnit ?? "lb";
              const to = event.target.value as Unit;
              const convert = (value: number | null) => value === null ? null : roundConvertedWeight(value, from, to);
              update({ effortLoadUnit: to, efforts: (activityRef.current.efforts ?? []).map((item) => ({ ...item, plannedLoad: convert(item.plannedLoad), actualLoad: convert(item.actualLoad) })) });
            }} className="mt-1 w-full border-white/8 bg-black/20"><NativeSelectOption value="lb">lb</NativeSelectOption><NativeSelectOption value="kg">kg</NativeSelectOption></NativeSelect></label><label className="field-label">Rest · seconds<DecimalInput min={0} max={3600} entryUnit="s" value={activity.effortRestSec ?? 0} onValueChange={(effortRestSec) => { if (effortRestSec !== null) update({ effortRestSec }); }} /></label></>}
            {style === "single" && <label className="field-label">Intensity<Input value={activity.intensity} onChange={(event) => update({ intensity: event.target.value }, true)} placeholder="e.g. Easy" className="mt-1 border-white/8 bg-black/20" /></label>}
            {showPerformanceDetails && <>
              {activity.activityType !== "bike" && <label className="field-label">Pace<Input value={activity.pace} onChange={(event) => update({ pace: event.target.value }, true)} placeholder={activity.activityType === "swim" ? "e.g. 2:00/100 m" : activity.activityType === "row" ? "e.g. 2:00/500 m" : "e.g. 5:30/km"} className="mt-1 border-white/8 bg-black/20" /></label>}
              <label className="field-label">Average HR<DecimalInput min={0} max={300} value={activity.averageHr} onValueChange={(averageHr) => update({ averageHr }, true)} placeholder="bpm" className="mt-1 border-white/8 bg-black/20" /></label>
              {["run", "ruck", "hike", "walk", "bike"].includes(activity.activityType) && <label className="field-label">Total ascent (m)<DecimalInput entryUnit="m" min={0} max={10000} value={activity.elevationM} onValueChange={(elevationM) => update({ elevationM }, true)} placeholder="Elevation gained" className="mt-1 border-white/8 bg-black/20" /></label>}
            </>}
            {activity.activityType !== "mobility" && <label className="field-label col-span-2">Plan / intervals<Textarea value={activity.intervals} onChange={(event) => update({ intervals: event.target.value })} placeholder="4 × (3 min run / 1 min walk) or optional instructions…" className="mt-1 min-h-14 border-white/8 bg-black/20" /></label>}
          </div>
        </details>
        {Boolean(activity.segments?.length) && <p className="text-xs text-white/65">Session total, including rest between intervals.</p>}
        </div>
  );
  return (
    <Card className={`exercise-card activity-card gap-0 py-0 shadow-none ${isNext ? "is-next-activity" : ""} ${isActivityComplete ? "is-complete" : "border-white/8 bg-[#171916]"}`}>
      <CardHeader className="border-b border-white/7 px-4 py-4 sm:px-5">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            {catalogSvg && (
              <button
                type="button"
                aria-label={`Preview illustration for ${activity.name}`}
                onClick={() => onPreviewThumb?.({ name: activity.name, svg: catalogSvg, subtitle: catalogSubtitle })}
                className="shrink-0 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--lime)]"
              >
                <ExerciseThumb name={activity.name} svg={catalogSvg} size={32} iconStyle={iconStyle} className="rounded-lg" />
              </button>
            )}
            <Input
              value={activity.name}
              onChange={(event) => update({ name: event.target.value })}
              onKeyDown={(event) => { if (event.key === "Enter") { event.preventDefault(); event.currentTarget.blur(); } }}
              aria-label="Activity name"
              className="activity-title-input h-auto min-w-0 flex-1 border-0 bg-transparent px-0 py-0 text-lg font-black tracking-[-0.035em] shadow-none focus-visible:ring-2"
            />
          </div>
          <div className="mt-1 flex flex-wrap items-center gap-1.5">
            <p className="text-xs capitalize text-white/65">{activity.activityType === "other" ? "Custom activity" : activity.activityType.replace("_", " ")}</p>
            {activity.skipped && <Badge variant="outline" className="border-amber-300/25 text-amber-200/85">Skipped</Badge>}
          </div>
        </div>
        <div className="exercise-header-actions flex items-center gap-0">
          {activity.skipped && <Button type="button" variant="ghost" size="sm" onClick={() => update({ skipped: false })} className="min-h-11 px-2 text-xs text-amber-200/90 hover:bg-amber-300/10">Restore</Button>}
          {isActivityComplete && <Badge className="activity-complete-badge"><Check /> Complete</Badge>}
          <Button type="button" variant="ghost" size="icon" className="min-h-11 min-w-11 text-white/65 hover:bg-white/8 hover:text-white" aria-label={`Collapse ${activity.name}`} onClick={() => { if (isActivityComplete) setShowCompleted(false); else setCardOpen(false); }}><ChevronUp /><span className="sr-only">{isActivityComplete ? "Complete · Collapse" : "Collapse"}</span></Button>
          <DropdownMenu><DropdownMenuTrigger asChild><Button variant="ghost" size="icon" className="min-h-11 min-w-11" aria-label={`Options for ${activity.name}`}><MoreHorizontal /></Button></DropdownMenuTrigger><DropdownMenuContent align="end" sideOffset={6} collisionPadding={{ top: demoMode ? 120 : 16, bottom: 16 }} className="border-white/10 bg-[#20231e] text-white">{onCollapseOthers && <DropdownMenuItem className="min-h-11" onSelect={onCollapseOthers}>Close the others</DropdownMenuItem>}<DropdownMenuItem className="min-h-11" disabled={!canMoveUp} onSelect={onMoveUp}>Move up</DropdownMenuItem><DropdownMenuItem className="min-h-11" disabled={!canMoveDown} onSelect={onMoveDown}>Move down</DropdownMenuItem><DropdownMenuItem className="min-h-11" onSelect={onLater}>Do later · move to bottom</DropdownMenuItem><DropdownMenuItem className="min-h-11" onSelect={() => update({ skipped: !activity.skipped, completed: false, completedAsPlanned: false })}>{activity.skipped ? "Restore activity" : "Skip activity"}</DropdownMenuItem><DropdownMenuItem className="min-h-11 text-red-300" onSelect={onRemove}>Remove activity</DropdownMenuItem></DropdownMenuContent></DropdownMenu>
        </div>
      </CardHeader>
      <CardContent className="activity-editor px-4 py-3 sm:px-5">
        {activity.coachNotes && <CoachCue text={activity.coachNotes} />}
        {activity.intervals && !activity.segments?.length && (activity.activityType === "run" ? <RunPlan text={activity.intervals} /> : amrapParts(activity.intervals) && activity.activityType === "circuit" ? <div className="amrap-plan"><strong className="amrap-plan-head">{amrapParts(activity.intervals)!.head}</strong><ol>{amrapParts(activity.intervals)!.items.map((item, index) => <li key={index}><span>{index + 1}</span>{item}</li>)}</ol></div> : activity.intervals.length > 105 ? <details className="activity-instructions"><summary>{activity.intervals.slice(0, 100).trimEnd()}… · More</summary><p>{activity.intervals}</p></details> : <p className="activity-instructions">{activity.intervals}</p>)}
        {activity.activityType === "other" && (
          <div className="stepper-quick-chips" role="group" aria-label="Custom activity logging style">
            {([
              { id: "single", label: "Single" },
              { id: "intervals", label: "Intervals" },
              { id: "efforts", label: "Efforts" },
            ] as const).map((opt) => {
              const active = opt.id === "intervals"
                ? (style !== "efforts" && (Boolean(activity.segments?.length) || intervalsOpen))
                : opt.id === "efforts"
                  ? style === "efforts"
                  : (style === "single" && !activity.segments?.length && !intervalsOpen);
              const hasLoggedSegments = Boolean(activity.segments?.some(s => s.status !== "unknown" || segmentHasTypedActual(s)));
              const hasLoggedEfforts = Boolean(activity.efforts?.some(effortHasData));
              return (
                <button
                  key={opt.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => {
                    if (opt.id === "intervals") {
                      if (style === "efforts" && hasLoggedEfforts) {
                        toast.info("Remove or uncheck logged efforts before changing style");
                        return;
                      }
                      setIntervalsOpen(true);
                      update({
                        loggingStyle: "single",
                        ...(activity.efforts?.length ? { efforts: undefined } : {}),
                      });
                    } else if (opt.id === "efforts") {
                      if (hasLoggedSegments) {
                        toast.info("Clear or uncheck logged intervals before changing style");
                        return;
                      }
                      setIntervalsOpen(false);
                      update({
                        loggingStyle: "efforts",
                        ...(activity.segments?.length ? { segments: undefined } : {}),
                        efforts: activity.efforts?.length ? activity.efforts : [makeActivityEffort()],
                      });
                    } else {
                      if (style === "efforts" && hasLoggedEfforts) {
                        toast.info("Remove or uncheck logged efforts before changing style");
                        return;
                      }
                      setIntervalsOpen(false);
                      update({
                        loggingStyle: "single",
                        ...(activity.efforts?.length ? { efforts: undefined } : {}),
                        ...(!hasLoggedSegments && activity.segments?.length ? { segments: undefined } : {}),
                      });
                    }
                  }}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        )}
        {!totalsLast && totals}
        {unusualActivityWarning(activity) && <p role="status" className="activity-warning">{unusualActivityWarning(activity)}</p>}
        {(Boolean(activity.segments?.length) || (hasIntervalsVisible && canAddIntervals)) ? (() => {
          const handleStepperChange = (segments: ActivitySegment[], opts?: SegmentStepperUpdateOpts) => {
            const currentActivity = activityRef.current;
            if (opts && opts.completed !== undefined) {
              if (opts.completed) {
                const done = completeActivity({ ...currentActivity, segments });
                update({ segments: done.segments, completed: true, skipped: false, completedAsPlanned: done.completedAsPlanned, actualDurationMin: done.actualDurationMin, actualDistanceKm: done.actualDistanceKm }, true);
              } else if (opts.restoreSummary) {
                update({
                  segments,
                  completed: false,
                  actualDurationMin: opts.restoreSummary.actualDurationMin,
                  actualDistanceKm: opts.restoreSummary.actualDistanceKm,
                  completedAsPlanned: opts.restoreSummary.completedAsPlanned,
                }, true);
              } else {
                update({
                  segments,
                  completed: false,
                  completedAsPlanned: false,
                  ...(currentActivity.completedAsPlanned ? { actualDurationMin: null, actualDistanceKm: null } : {}),
                }, true);
              }
            } else {
              const clearingPlanCopy = currentActivity.completedAsPlanned && segments.some((s) => s.status === "unknown");
              update(clearingPlanCopy ? { segments, completedAsPlanned: false, actualDurationMin: null, actualDistanceKm: null } : { segments }, true);
            }
          };
          const canCollapseCircuit = activity.activityType === "circuit" && (!activity.segments?.length || activity.segments.every((s) => s.status === "unknown" && !segmentHasTypedActual(s)));
          const stepper = (activity.activityType === "circuit" || activity.activityType === "swim")
            ? <GroupedActivityStepper activity={activity} onChange={handleStepperChange} soundEnabled={soundEnabled} />
            : <ActivityStepper activity={activity} onChange={handleStepperChange} soundEnabled={soundEnabled} />;
          return canCollapseCircuit ? (
            <div className="space-y-2">
              <div className="flex items-center justify-end">
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  onClick={() => {
                    setIntervalsOpen(false);
                    if (activity.segments?.length) update({ segments: [] }, true);
                  }}
                  className="min-h-11 px-2.5 text-xs font-semibold text-white/65 hover:text-white"
                >
                  Back to simple
                </Button>
              </div>
              {stepper}
            </div>
          ) : stepper;
        })() : !postSessionNoSegments && canAddIntervals ? <Button type="button" variant="outline" onClick={() => setIntervalsOpen(true)}><Plus /> {activity.activityType === "swim" ? "Add swim sets" : activity.activityType === "circuit" ? "Build circuit stations" : "Add intervals"}</Button> : null}
        {activity.activityType === "force" && style !== "efforts" && <Button type="button" variant="outline" onClick={() => update({ loggingStyle: "efforts", efforts: [makeActivityEffort()] })}><Plus /> Add effort</Button>}
        {totalsLast && totals}
        {style === "efforts" && <div className="activity-efforts">
          {efforts.map((effort, index) => {
            const changeEffort = (changes: Partial<typeof effort>) => update({ efforts: (activityRef.current.efforts ?? []).map((item) => item.id === effort.id ? { ...item, ...changes } : item) }, true);
            const unitLabel = activity.effortLoadUnit ?? "lb";
            const planText = [effort.plannedDistanceM !== null ? `${effort.plannedDistanceM} m` : "", effort.plannedDurationSec !== null ? `${effort.plannedDurationSec} sec` : "", effort.plannedLoad !== null ? `${effort.plannedLoad} ${unitLabel}` : ""].filter(Boolean).join(" · ") || "Effort";
            const shownDistanceM = effort.actualDistanceM ?? effort.plannedDistanceM;
            const shownDurationSec = effort.actualDurationSec ?? effort.plannedDurationSec;
            const shownLoad = effort.actualLoad ?? effort.plannedLoad;
            const shownText = [shownDistanceM !== null ? `${shownDistanceM} m` : "", shownDurationSec !== null ? `${shownDurationSec} sec` : "", shownLoad !== null ? `${shownLoad} ${unitLabel}` : ""].filter(Boolean).join(" · ") || "Effort";
            const hasDifferentActual = (effort.actualDistanceM !== null && effort.actualDistanceM !== effort.plannedDistanceM) || (effort.actualDurationSec !== null && effort.actualDurationSec !== effort.plannedDurationSec) || (effort.actualLoad !== null && effort.actualLoad !== effort.plannedLoad);
            return <div key={effort.id} className={`activity-effort ${effort.completed ? "is-done" : ""}`}>
              <span className="activity-effort-state" aria-hidden>{effort.completed ? <Check /> : index + 1}</span>
              <span className="activity-effort-plan-text">{shownText}{hasDifferentActual ? <small className="activity-effort-prescribed"> · prescribed {planText}</small> : null}</span>
              <div className="activity-effort-actions">
                <Button type="button" variant={effort.completed ? "default" : "outline"} className="activity-effort-check" aria-label={`${effort.completed ? "Undo" : "Complete"} effort ${index + 1}: ${shownText}`} onClick={() => {
                  const currentEfforts = activityRef.current.efforts ?? [];
                  const target = currentEfforts.find((item) => item.id === effort.id) ?? effort;
                  const targetHasDiff = (target.actualDistanceM !== null && target.actualDistanceM !== target.plannedDistanceM) || (target.actualDurationSec !== null && target.actualDurationSec !== target.plannedDurationSec) || (target.actualLoad !== null && target.actualLoad !== target.plannedLoad);
                  const next = currentEfforts.map((item) => item.id === effort.id ? target.completed ? { ...item, completed: false, ...(!targetHasDiff ? { actualDistanceM: null, actualDurationSec: null, actualLoad: null } : {}) } : completeActivityEffort(item) : item);
                  const allComplete = next.length > 0 && next.every((item) => item.completed);
                  update({ efforts: next, completed: allComplete, ...(!target.completed ? { skipped: false } : {}), completedAsPlanned: false }, true);
                  if (!target.completed && next.some((item) => !item.completed) && (activityRef.current.effortRestSec ?? 0) > 0) onCompleteEffort(activityRef.current.effortRestSec!, effort.id);
                  if (!target.completed && next.every((item) => item.completed)) setShowCompleted(false);
                }}><Check /><span className="sr-only">Done</span></Button>
                <Button type="button" variant="ghost" className="activity-effort-edit" onClick={() => setExpandedEffortId(value => value === effort.id ? null : effort.id)} aria-expanded={expandedEffortId === effort.id}><Pencil /><span className="sr-only">Did different</span></Button>
              </div>
              {expandedEffortId === effort.id && <div className="activity-effort-actuals">
                <label className="field-label">Metres<DecimalInput entryUnit="m" min={0} max={1000000} value={effort.actualDistanceM} onValueChange={(actualDistanceM) => changeEffort({ actualDistanceM })} placeholder={effort.plannedDistanceM?.toString() ?? "—"} /></label>
                <label className="field-label">Load <span className="text-white/60">{activity.effortLoadUnit ?? "lb"}</span><DecimalInput entryUnit={activity.effortLoadUnit ?? "lb"} min={0} max={5000} value={effort.actualLoad} onValueChange={(actualLoad) => changeEffort({ actualLoad })} placeholder={effort.plannedLoad?.toString() ?? "—"} /></label>
                <label className="field-label">Seconds<DecimalInput entryUnit="s" min={0} max={86400} value={effort.actualDurationSec} onValueChange={(actualDurationSec) => changeEffort({ actualDurationSec })} placeholder={effort.plannedDurationSec?.toString() ?? "—"} /></label>
                <span className="text-xs text-white/50">Enter what differed, then tap ✓.</span>
              </div>}
            </div>;
          })}
          <div className="activity-effort-actions"><Button type="button" variant="ghost" onClick={() => { const currentEfforts = activityRef.current.efforts ?? []; const nextEfforts = [...currentEfforts, makeActivityEffort()]; update({ efforts: nextEfforts, completed: false, completedAsPlanned: false }, true); }}><Plus /> Add effort</Button><span>{efforts.filter((item) => item.completed).length}/{efforts.length} done</span></div>
          {efforts.length > 0 && <details className="activity-effort-plan"><summary>Edit prescription</summary><div>{efforts.map((effort, index) => <div key={effort.id} className="activity-effort-plan-row"><span>{index + 1}</span><label className="field-label">Metres<DecimalInput entryUnit="m" min={0} max={1000000} value={effort.plannedDistanceM} onValueChange={(plannedDistanceM) => update({ efforts: (activityRef.current.efforts ?? []).map((item) => item.id === effort.id ? { ...item, plannedDistanceM } : item) })} /></label><label className="field-label">Load<DecimalInput entryUnit={activity.effortLoadUnit ?? "lb"} min={0} max={5000} value={effort.plannedLoad} onValueChange={(plannedLoad) => update({ efforts: (activityRef.current.efforts ?? []).map((item) => item.id === effort.id ? { ...item, plannedLoad } : item) })} /></label><label className="field-label">Seconds<DecimalInput entryUnit="s" min={0} max={86400} value={effort.plannedDurationSec} onValueChange={(plannedDurationSec) => update({ efforts: (activityRef.current.efforts ?? []).map((item) => item.id === effort.id ? { ...item, plannedDurationSec } : item) })} /></label><Button type="button" variant="ghost" aria-label={`Remove effort ${index + 1}`} onClick={() => { const previous = activityRef.current; const prevEfforts = previous.efforts ?? []; const removedEffort = prevEfforts.find((item) => item.id === effort.id); const nextEfforts = prevEfforts.filter((item) => item.id !== effort.id); update({ efforts: nextEfforts, completed: nextEfforts.length > 0 && nextEfforts.every(item => item.completed) }, true); if (removedEffort) { const toastId = toast(`Effort ${index + 1} removed`, { action: { label: "Undo", onClick: () => { toast.dismiss(toastId); const current = activityRef.current; const currentEfforts = current.efforts ?? []; if (currentEfforts.some(item => item.id === removedEffort.id)) return; const restored = [...currentEfforts]; restored.splice(Math.min(index, restored.length), 0, removedEffort); update({ efforts: restored, completed: restored.length > 0 && restored.every(item => item.completed) }, true); } } }); } else { toast(`Effort ${index + 1} removed`); } }}><X /></Button></div>)}</div></details>}
        </div>}
        {style === "routine" && activity.activityType !== "mobility" && <>
          {activity.activityType === "circuit" && !hasIntervalsVisible && <div className="routine-rounds-bar space-y-1">
            <div className="routine-rounds">
              <Button type="button" variant="outline" size="icon" className="rounds-step" aria-label="Remove one round" disabled={(activity.roundsDone ?? 0) === 0} onClick={() => update({ roundsDone: Math.max(0, (activityRef.current.roundsDone ?? 0) - 1) }, true)}><Minus /><span className="sr-only">Undo round</span></Button>
              <span className="routine-rounds-count">{activity.roundsDone ?? 0} {(activity.roundsDone ?? 0) === 1 ? "round" : "rounds"} done</span>
              <Button type="button" variant="outline" size="icon" className="rounds-step rounds-add" aria-label="Done round" onClick={() => { const before = activityRef.current.roundsDone ?? 0; update({ roundsDone: before + 1 }, true); const toastId = toast((before + 1) === 1 ? "1 round done" : `${before + 1} rounds done`, { action: { label: "Undo", onClick: () => { toast.dismiss(toastId); update({ roundsDone: Math.max(0, (activityRef.current.roundsDone ?? 0) - 1) }, true); } } }); }}><Check /><span className="sr-only">Done round</span></Button>
            </div>
            <span className="routine-rounds-helper block text-xs text-white/60">{activity.completed ? "Complete" : `${activity.roundsDone ?? 0} ${(activity.roundsDone ?? 0) === 1 ? "round" : "rounds"} logged · Tap Mark activity complete when finished`}</span>
          </div>}
          <label className="field-label block">{["water_polo", "soccer", "grappling", "yoga"].includes(activity.activityType) ? "What I did" : "What I did / rounds"}<Textarea value={activity.notes} onChange={(event) => update({ notes: event.target.value }, true)} placeholder={activity.activityType === "water_polo" ? "Match, practice, drills, minutes played…" : activity.activityType === "soccer" ? "Match, practice, minutes played…" : activity.activityType === "grappling" ? "Drills, rolling, rounds…" : activity.activityType === "yoga" ? "Flow, class, poses…" : "Rounds, stations, changes…"} className="mt-1 min-h-14 border-white/8 bg-black/20" /></label>
        </>}
        {postSessionNoSegments && style !== "routine" && <label className="field-label block">What I did<Textarea value={activity.notes} onChange={(event) => update({ notes: event.target.value }, true)} placeholder={activity.activityType === "water_polo" ? "Match, practice, drills, minutes played…" : activity.activityType === "soccer" ? "Match, practice, minutes played…" : activity.activityType === "grappling" ? "Drills, rolling, rounds…" : "Flow, class, poses…"} className="mt-1 min-h-14 border-white/8 bg-black/20" /></label>}

        {activity.activityType === "mobility" && style === "routine" ? (
          <div className="space-y-2 sm:col-span-2">
            <div className="flex items-center justify-between gap-2">
              <p className="field-label">Movement routine</p>
              <div className="flex items-center gap-1">
                {activity.mobilityMoves.length > 0 && <Button type="button" size="sm" variant="ghost" aria-pressed={editingMoves} onClick={() => setEditingMoves((value) => !value)} className="text-xs font-bold text-white/75">{editingMoves ? "Done editing" : "Edit moves"}</Button>}
                {(editingMoves || !activity.mobilityMoves.length) && <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  onClick={() => { setEditingMoves(true); update({ mobilityMoves: [...activityRef.current.mobilityMoves, { id: uid("move"), name: "", prescription: "" }] }); }}
                  className="text-xs font-bold text-[var(--lime)]"
                >
                  <Plus className="size-3.5" /> Add move
                </Button>}
              </div>
            </div>
            {activity.mobilityMoves.length && !editingMoves ? <MobilityMoves moves={activity.mobilityMoves} /> : activity.mobilityMoves.length ? (
              <div className="mobility-editor-list divide-y divide-white/8 overflow-hidden rounded-lg border border-white/8 bg-black/15">
                {activity.mobilityMoves.map((move, index) => (
                  <div key={move.id} className="mobility-move-row grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-1 px-2 py-0.5">
                    <Input
                      name={`mobility-drill-${index}`}
                      autoComplete="off"
                      aria-label={`Mobility drill ${index + 1}`}
                      value={move.name}
                      placeholder="Stretch / drill"
                      onChange={(e) => update({ mobilityMoves: activityRef.current.mobilityMoves.map((m) => m.id === move.id ? { ...m, name: e.target.value } : m) })}
                      className="min-h-11 border-0 bg-transparent px-1 py-1 text-base shadow-none"
                    />
                    <Input
                      name={`mobility-dose-${index}`}
                      autoComplete="off"
                      aria-label={`Move ${index + 1} prescription`}
                      value={move.prescription}
                      placeholder="2 × 30s"
                      onChange={(e) => update({ mobilityMoves: activityRef.current.mobilityMoves.map((m) => m.id === move.id ? { ...m, prescription: e.target.value } : m) })}
                      className="min-h-11 border-0 bg-transparent order-1 px-1 py-1 text-base font-semibold text-[var(--lime)] shadow-none"
                    />
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-sm"
                      aria-label={`Remove move ${index + 1}`}
                      onClick={() => {
                        const prevMoves = activityRef.current.mobilityMoves;
                        const removedMove = prevMoves.find((m) => m.id === move.id);
                        update({ mobilityMoves: prevMoves.filter((m) => m.id !== move.id) });
                        if (removedMove) {
                          const toastId = toast(`Move ${index + 1} removed`, {
                            action: {
                              label: "Undo",
                              onClick: () => {
                                toast.dismiss(toastId);
                                const currentMoves = activityRef.current.mobilityMoves;
                                if (currentMoves.some((m) => m.id === removedMove.id)) return;
                                const restored = [...currentMoves];
                                restored.splice(Math.min(index, restored.length), 0, removedMove);
                                update({ mobilityMoves: restored });
                              },
                            },
                          });
                        } else {
                          toast(`Move ${index + 1} removed`);
                        }
                      }}
                      className="h-8 w-8 text-white/55 hover:text-red-300"
                    >
                      <X className="size-3.5" />
                    </Button>
                  </div>
                ))}
              </div>
            ) : <p className="text-xs text-white/65">Tap + Add move to build a mobility sequence.</p>}
          </div>
        ) : null}
        {mobilitySessionCard && <label className="field-label block">Your notes<Textarea aria-label="Your activity notes" value={activity.notes} onChange={(event) => update({ notes: event.target.value }, true)} placeholder="Feel, pain, terrain — anything useful" className="mt-1 min-h-12 border-white/8 bg-black/20" /></label>}
        {(style !== "routine" || activity.activityType === "mobility") && !mobilitySessionCard && !postSessionNoSegments && <details className="log-notes"><summary>{activity.notes ? "Your notes" : "Add your notes"}</summary><Textarea aria-label="Your activity notes" value={activity.notes} onChange={(event) => update({ notes: event.target.value }, true)} placeholder="Feel, pain, terrain — anything useful" className="mt-1 min-h-12 border-white/8 bg-black/20" /></details>}
        {style !== "efforts" && <Button
          type="button"
          variant="outline"
          onClick={() => {
            const completing = !isActivityComplete;
            const completed = completing ? completeActivity(activity) : null;
            const clearingAcceptedPlan = !completing && activity.completedAsPlanned;
            const reopenedSegments = !completing && activity.segments?.length
              ? activity.segments.map((seg) => (seg.status === "completed" || seg.status === "modified") ? { ...seg, status: "unknown" as const } : seg)
              : activity.segments;
            update({
              completed: completing,
              skipped: completing ? false : activity.skipped,
              completedAsPlanned: completed?.completedAsPlanned ?? false,
              segments: completed?.segments ?? reopenedSegments,
              actualDurationMin: completed ? completed.actualDurationMin : clearingAcceptedPlan ? null : activity.actualDurationMin,
              actualDistanceKm: completed ? completed.actualDistanceKm : clearingAcceptedPlan ? null : activity.actualDistanceKm,
            });
            setShowCompleted(false);
          }}
          className={isActivityComplete ? "border-[var(--lime)]/25 bg-[var(--lime)]/8 text-[var(--lime)]" : "border-white/10 bg-white/[0.025] text-white"}
        >
          <Check />{isActivityComplete ? " Activity complete" : <> Mark activity complete<span className="sr-only">: {activity.name}</span>{!activity.segments?.length && (activity.plannedDurationMin !== null || (showDistance && activity.plannedDistanceKm !== null)) ? <span className="done-meta">{`${activity.plannedDurationMin !== null ? ` ${formatMeasure(activity.plannedDurationMin)} min` : ""}${showDistance && activity.plannedDistanceKm !== null ? ` ${formatMeasure(distanceValue(activity.plannedDistanceKm)!)} ${distanceUnit}` : ""}`}</span> : null}</>}
        </Button>}
        {style === "efforts" && <p className="text-xs text-white/60">Complete each effort above. Unfinished efforts stay incomplete when you finish.</p>}
      </CardContent>
    </Card>
  );
}



export function WorkoutEditor({
  saveStatus,
  workout,
  state,
  onUpdate,
  onUpdateSettings,
  onSaveTemplate,
  onSaveCustomExercise,
  onFinish,
  onDiscard,
  onBack,
  onIncrement,
  demoMode = false,
  isOffline = false,
  quickLogActivityId = null,
  backLabel = "Back to today",
}: {
  workout: WorkoutSession;
  state: TrainingState;
  onUpdate: (workout: WorkoutSession) => void;
  onUpdateSettings?: (update: (settings: TrainingState["settings"]) => TrainingState["settings"]) => void;
  onSaveTemplate?: (workout: WorkoutSession) => void;
  onSaveCustomExercise?: (entry: CustomExerciseEntry) => void;
  saveStatus?: "saving" | "saved" | "error";
  onFinish: (updated?: WorkoutSession) => Promise<boolean | void>;
  onDiscard?: () => void;
  onBack: () => void;
  onIncrement: (key: string, value: number) => void;
  demoMode?: boolean;
  isOffline?: boolean;
  quickLogActivityId?: string | null;
  backLabel?: string;
}) {
  const [substitutionId, setSubstitutionId] = useState<string|null>(null);
  const iconStyle = state.settings.exerciseIconStyle ?? "light";
  const substitutionAnchor = useRef<HTMLButtonElement | null>(null);
  const finishFromMenu = useRef(false);
  const [finishOpen, setFinishOpen] = useState(false);
  const [actualsPromptOpen, setActualsPromptOpen] = useState(false);
  const [finishCandidate, setFinishCandidate] = useState<WorkoutSession | null>(null);
  const acknowledgedActuals = useRef<string | null>(null);
  const finishingRef = useRef(false);
  const renameBeforeEditRef = useRef(workout.name);
  const [finishing, setFinishing] = useState(false);
  const [finishError, setFinishError] = useState("");
  const [renaming, setRenaming] = useState(false);
  const [pendingTemplateSave, setPendingTemplateSave] = useState<WorkoutSession | null>(null);
  const [dateOpen, setDateOpen] = useState(false);
  const [returnToFinishAfterDate, setReturnToFinishAfterDate] = useState(false);
  const [returnToFinishAfterTemplate, setReturnToFinishAfterTemplate] = useState(false);
  const [pickerState, setPickerState] = useState<{ open: boolean; tab: PickerCategory; title: string }>({ open: false, tab: "Recent", title: "Add exercise" });
  const [thumbPreview, setThumbPreview] = useState<{ name: string; svg?: string | null; subtitle?: string } | null>(null);
  const [catalog, setCatalog] = useState<CatalogExercise[]>(() => getCachedExerciseCatalog() ?? []);
  useEffect(() => {
    if (getCachedExerciseCatalog()) return;
    let active = true;
    void loadExerciseCatalog().then((items) => { if (active) setCatalog(items); });
    return () => { active = false; };
  }, []);
  const [collapsedBlockIds, setCollapsedBlockIds] = useState<string[]>([]);
  const [openActivityIds, setOpenActivityIds] = useState<string[]>(() => quickLogActivityId ? [quickLogActivityId] : []);
  const [focusMode, setFocusMode] = useState(false);
  const workoutOptionsRef = useRef<HTMLButtonElement>(null);
  const isEditingHistory = Boolean(workout.completedAt);
  useEffect(() => () => { toast.dismiss?.(); }, []);
  const finishLabel = isEditingHistory ? "Finish editing" : "Finish workout";
  const restStorageKey = restDeadlineKey(workout.id);
  const restFromKey = restSourceKey(workout.id);
  const [restUntil, updateRestUntil] = useState<number | null>(() => {
    if (demoMode) return null;
    try {
      const deadline = Number(localStorage.getItem(restStorageKey));
      if (Number.isFinite(deadline) && deadline > Date.now()) return deadline;
      localStorage.removeItem(restStorageKey);
      localStorage.removeItem(restFromKey);
      return null;
    } catch { return null; }
  });
  const [restFrom, setRestFrom] = useState<{ blockId: string; setId?: string } | null>(() => {
    if (demoMode) return null;
    try {
      const saved = JSON.parse(localStorage.getItem(restFromKey) ?? "null") as { blockId?: string; setId?: string } | null;
      return saved?.blockId ? { blockId: saved.blockId, setId: saved.setId } : null;
    } catch { return null; }
  });
  const [restMuted, setRestMuted] = useState(() => state.settings.restTimerSound === false);
  const soundEnabled = onUpdateSettings ? state.settings.restTimerSound !== false : !restMuted;
  const toggleRestSound = () => {
    if (onUpdateSettings) {
      onUpdateSettings((settings) => ({ ...settings, restTimerSound: settings.restTimerSound === false }));
    } else {
      setRestMuted((muted) => !muted);
    }
  };
  const [discardOpen, setDiscardOpen] = useState(false);
  const setRestUntil = useCallback((deadline: number | null, from?: { blockId: string; setId?: string } | null) => {
    updateRestUntil(deadline);
    if (deadline === null || from !== undefined) setRestFrom(deadline === null ? null : from ?? null);
    if (demoMode) return;
    try {
      if (deadline === null) localStorage.removeItem(restStorageKey);
      else localStorage.setItem(restStorageKey, String(deadline));
      if (deadline === null) localStorage.removeItem(restFromKey);
      else if (from !== undefined) {
        if (from) localStorage.setItem(restFromKey, JSON.stringify(from));
        else localStorage.removeItem(restFromKey);
      }
    } catch { /* The live timer still works if browser storage is unavailable. */ }
  }, [demoMode, restStorageKey, restFromKey]);
  const latestWorkout = useRef(workout);
  const openedWorkoutRef = useRef(workout);
  const dirtyRef = useRef(false);
  useLayoutEffect(() => { latestWorkout.current = workout; }, [workout]);
  useEffect(() => {
    openedWorkoutRef.current = latestWorkout.current;
    dirtyRef.current = false;
  }, [workout.id]);
  const commitUpdate = useCallback((next: WorkoutSession) => {
    dirtyRef.current = true;
    latestWorkout.current = next;
    onUpdate(next);
  }, [onUpdate]);
  const { keepAwakeRequested, setKeepAwakeRequested, wakeLockHeld } = useWakeLock();
  const shellRef = useRef<HTMLDivElement>(null);
  const headerRef = useRef<HTMLElement>(null);
  const restTimerRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const key = `coach-loop-position-${workout.id}`;
    const frame = requestAnimationFrame(() => {
      if (document.activeElement?.matches("input, textarea, select, [contenteditable=true]")) return;
      let saved = 0;
      try { saved = Number(sessionStorage.getItem(key)); } catch { /* Position memory is optional. */ }
      if (Number.isFinite(saved) && saved > 0) window.scrollTo({ top: saved, behavior: "instant" });
    });
    let pending = 0;
    const remember = () => {
      if (document.activeElement?.matches("input, textarea, select, [contenteditable=true]") ||
          (window.visualViewport && window.visualViewport.height < window.innerHeight * 0.75)) return;
      if (pending) return;
      pending = requestAnimationFrame(() => {
        pending = 0;
        if (document.activeElement?.matches("input, textarea, select, [contenteditable=true]") ||
            (window.visualViewport && window.visualViewport.height < window.innerHeight * 0.75)) return;
        try { sessionStorage.setItem(key, String(window.scrollY)); } catch { /* Scrolling still works without storage. */ }
      });
    };
    window.addEventListener("scroll", remember, { passive: true });
    return () => {
      cancelAnimationFrame(frame);
      cancelAnimationFrame(pending);
      window.removeEventListener("scroll", remember);
      if (!document.activeElement?.matches("input, textarea, select, [contenteditable=true]") &&
          (!window.visualViewport || window.visualViewport.height >= window.innerHeight * 0.75)) {
        try { sessionStorage.setItem(key, String(window.scrollY)); } catch { /* Optional position memory. */ }
      }
    };
  // Restore once per opened workout; changes to its sets must not move the screen.
  }, [workout.id]);
  useEffect(() => {
    const shell = shellRef.current;
    const header = headerRef.current;
    if (!shell || !header) return;
    let raf = 0;
    const updateOffsets = () => {
      // Measure content offsets, never the CSS variable sizing the header itself.
      // Otherwise the first orientation's pixel height freezes its safe-area sizing.
      const headerHeight = Math.ceil(header.getBoundingClientRect().height), restHeight = Math.ceil(restTimerRef.current?.getBoundingClientRect().height ?? 0);
      shell.style.setProperty("--measured-header-height", `${headerHeight}px`);
      shell.style.setProperty("--live-rest-height", `${restHeight}px`);
      // The save warning sits outside this screen and has to clear both bars, however tall larger text makes them.
      document.documentElement.style.setProperty("--workout-bars-height", `${headerHeight + restHeight}px`);
    };
    const scheduleOffsets = () => {
      if (raf) return;
      raf = requestAnimationFrame(() => {
        raf = 0;
        updateOffsets();
      });
    };
    updateOffsets();
    const observer = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(scheduleOffsets);
    observer?.observe(header);
    if (restTimerRef.current) observer?.observe(restTimerRef.current);
    window.addEventListener("resize", scheduleOffsets);
    return () => {
      if (raf) cancelAnimationFrame(raf);
      observer?.disconnect();
      window.removeEventListener("resize", scheduleOffsets);
      document.documentElement.style.removeProperty("--workout-bars-height");
    };
  }, [restUntil]);
  const priorWorkouts = useMemo(() => {
    const currentStartedAt = workout.startedAt ?? workout.createdAt;
    return [...state.workouts]
      .filter((item) => {
        if (item.status !== "completed" || item.id === workout.id) return false;
        const itemFinishedAt = item.completedAt ?? item.updatedAt ?? item.createdAt;
        return item.date < workout.date || (item.date === workout.date && itemFinishedAt <= currentStartedAt);
      })
      .sort((a, b) => b.date.localeCompare(a.date) || (b.completedAt ?? b.updatedAt ?? b.createdAt).localeCompare(a.completedAt ?? a.updatedAt ?? a.createdAt));
  }, [state.workouts, workout.id, workout.date, workout.startedAt, workout.createdAt]);
  const priorByExercise = useMemo(() => {
    const historyMap = new Map<string, PriorEntry[]>();
    for (const item of priorWorkouts) {
      for (const exercise of item.exercises) {
        const key = exerciseIdentity(exercise.name, state.exerciseAliases);
        const list = historyMap.get(key) ?? [];
        list.push({ date: item.date, sets: exercise.sets, notes: exercise.notes });
        historyMap.set(key, list);
      }
    }
    return historyMap;
  }, [priorWorkouts, state.exerciseAliases]);
  const previousFor = (name: string) => {
    const identity = exerciseIdentity(name, state.exerciseAliases);
    const prior = priorByExercise.get(identity)?.[0];
    if (!prior) return null;
    const target = workout.exercises.find(e => exerciseIdentity(e.name, state.exerciseAliases) === identity)?.sets.find(s => !s.warmup);
    const work = prior.sets.filter(set => set.completed && !set.warmup && (!target || target.loadType === "unrecorded" || (set.loadType === target.loadType && set.weightMode === target.weightMode)));
    const best = [...work].sort((a, b) => convertWeight(performedWeight(b) ?? 0, b.unit, state.settings.defaultUnit) - convertWeight(performedWeight(a) ?? 0, a.unit, state.settings.defaultUnit) || (Number(performedReps(b)) || 0) - (Number(performedReps(a)) || 0))[0];
    return best ? compactSetSummary([best]) : null;
  };
  const recentHistoryFor = (name: string) => {
    const identity = exerciseIdentity(name, state.exerciseAliases);
    return exerciseMemory(priorByExercise.get(identity) ?? [], state.settings.defaultUnit);
  };

  const collapseOthers = (keepId: string) => {
    const otherExerciseIds = latestWorkout.current.exercises.filter((item) => item.id !== keepId).map((item) => item.id);
    setFocusMode(true);
    setCollapsedBlockIds(otherExerciseIds);
    setOpenActivityIds(latestWorkout.current.cardio.some((item) => item.id === keepId) ? [keepId] : []);
  };

  const updateExercise = (exercise: ExerciseBlock) => {
    const current = latestWorkout.current;
    const prevExercise = current.exercises.find((item) => item.id === exercise.id);
    const wasDone = Boolean(prevExercise && prevExercise.sets.length > 0 && prevExercise.sets.every((set) => set.completed || set.skipped));
    const isNowDone = exercise.sets.length > 0 && exercise.sets.every((set) => set.completed || set.skipped);
    const next = { ...current, exercises: current.exercises.map((item) => item.id === exercise.id ? exercise : item) };
    latestWorkout.current = next;
    onUpdate(next);
    const prevName = prevExercise?.name.trim() ?? "";
    const newName = exercise.name.trim();
    if (newName && exerciseIdentity(newName, state.exerciseAliases) !== exerciseIdentity(prevName, state.exerciseAliases)
      && exerciseIdentity(newName, state.exerciseAliases) !== "new exercise"
      && next.exercises.some((item) => item.id !== exercise.id && exerciseIdentity(item.name, state.exerciseAliases) === exerciseIdentity(newName, state.exerciseAliases))) {
      toast(`“${newName}” is already in this workout — the sets stay separate.`);
    }
    if (restFrom?.blockId === exercise.id) {
      const activeSet = exercise.sets.find((s) => s.id === restFrom.setId);
      if (!activeSet || !activeSet.completed) {
        setRestUntil(null);
        setRestFrom(null);
      }
    }
    if (wasDone && !isNowDone) {
      setCollapsedBlockIds((ids) => ids.filter((id) => id !== exercise.id));
      if (restUntil && !nextOpenBlock(next)) {
        setRestUntil(null);
      }
    }
    if (!wasDone && isNowDone) {
      const upcoming = nextOpenBlock(next);
      setCollapsedBlockIds((ids) => [...ids.filter((id) => !(upcoming?.type === "exercise" && id === upcoming.exercise.id) && id !== exercise.id), exercise.id]);
      if (upcoming?.type === "activity") setOpenActivityIds((ids) => ids.includes(upcoming.activity.id) ? ids : [...ids, upcoming.activity.id]);
      if (restUntil && (!upcoming || restFrom?.blockId === exercise.id)) {
        setRestUntil(null);
        setRestFrom(null);
      }
    }
  };
  const updateCardio = (activity: CardioEntry) => {
    const current = latestWorkout.current;
    const prevActivity = current.cardio.find((item) => item.id === activity.id);
    const wasCompleted = Boolean(prevActivity && prevActivity.completed && !prevActivity.skipped && !activityStillOpen(prevActivity));
    const isNowComplete = Boolean(activity.completed && !activity.skipped && !activityStillOpen(activity));
    const stampedActivity = { ...activity, updatedAt: new Date().toISOString() };
    const next = { ...current, cardio: current.cardio.map(item => item.id === activity.id ? stampedActivity : item) };
    latestWorkout.current = next;
    onUpdate(next);
    if (restFrom?.blockId === activity.id) {
      if (!isNowComplete && (!activity.efforts || !activity.efforts.some(e => e.id === restFrom.setId && e.completed))) {
        setRestUntil(null);
        setRestFrom(null);
      }
    }
    if (wasCompleted && !isNowComplete) {
      if (restUntil && !nextOpenBlock(next)) {
        setRestUntil(null);
      }
    }
    if (!wasCompleted && isNowComplete && (focusMode || current.exercises.length > 0 || collapsedBlockIds.length > 0)) {
      const upcoming = nextOpenBlock(next);
      if (upcoming?.type === "exercise") {
        setCollapsedBlockIds((ids) => ids.filter((id) => id !== upcoming.exercise.id));
      } else if (upcoming?.type === "activity") {
        setOpenActivityIds((ids) => ids.includes(upcoming.activity.id) ? ids : [...ids, upcoming.activity.id]);
      }
    }
  };

  const moveFor = (id: string) => {
    const order = normalizedBlockOrder(workout);
    const index = order.findIndex(block => block.id === id);
    const move = (direction: "up" | "down") => {
      const current = latestWorkout.current;
      const next = moveBlock(current, id, direction);
      if (next !== current) commitUpdate(next);
    };
    return { canMoveUp: index > 0, canMoveDown: index >= 0 && index < order.length - 1, onMoveUp: () => move("up"), onMoveDown: () => move("down") };
  };

  const removeExercise = (id: string) => {
    const currentWorkout = latestWorkout.current;
    const removed = currentWorkout.exercises.find((item) => item.id === id);
    const index = currentWorkout.exercises.findIndex((item) => item.id === id);
    if (!removed) return;
    const blockIndex = normalizedBlockOrder(currentWorkout).findIndex((block) => block.id === id);
    commitUpdate({ ...currentWorkout, deletedExerciseIds: [...(currentWorkout.deletedExerciseIds ?? []), id], exercises: currentWorkout.exercises.filter((item) => item.id !== id), blockOrder: currentWorkout.blockOrder.filter((block) => block.id !== id) });
    const toastId = toast(`${removed.name} removed`, {
      action: {
        label: "Undo",
        onClick: () => {
          toast.dismiss(toastId);
          const current = latestWorkout.current;
          if (current.exercises.some((item) => item.id === removed.id)) return;
          const restored = { ...removed, updatedAt: new Date().toISOString() };
          const exercises = [...current.exercises];
          exercises.splice(Math.min(index, exercises.length), 0, restored);
          const blockOrder = [...normalizedBlockOrder(current)];
          blockOrder.splice(Math.max(0, blockIndex), 0, { type: "exercise", id: restored.id });
          commitUpdate({ ...current, deletedExerciseIds: (current.deletedExerciseIds ?? []).filter((item) => item !== removed.id), exercises, blockOrder });
        },
      },
    });
  };

  const nextBlock = nextOpenBlock(workout);
  const nextSet = nextBlock?.type === "exercise" ? nextBlock.exercise.sets.find((set) => !set.completed && !set.skipped) : undefined;
  const restTarget = restFrom ? nextRestTarget(workout, restFrom.blockId, restFrom.setId) : undefined;
  const restLabelFor = (exerciseName: string, sets: TrainingSet[], setId: string) => {
    const numbers = setDisplayNumbers(sets);
    const at = sets.findIndex((set) => set.id === setId);
    const targetSet = at >= 0 ? sets[at] : undefined;
    const base = `${exerciseName} · ${numbers[at]?.label ?? ""}`;
    if (!targetSet) return base;
    const repsText = (targetSet.actualReps || targetSet.plannedReps).trim();
    const weight = targetSet.actualWeight ?? targetSet.plannedWeight;
    const weightText = targetSet.loadType === "weighted" && weight !== null
      ? `${weight} ${targetSet.unit}${targetSet.weightMode === "per_hand" ? " each" : targetSet.weightMode === "added" ? " added" : ""}`
      : targetSet.loadType === "bodyweight"
        ? (targetSet.weightMode === "added" && weight !== null ? `BW + ${weight} ${targetSet.unit}` : "BW")
        : "";
    const detail = weightText && repsText
      ? `${weightText} × ${repsText}`
      : repsText
        ? `${repsText} reps`
        : weightText;
    return detail ? `${base} · ${detail}` : base;
  };
  const fallbackTarget = nextBlock ? (nextBlock.type === "exercise" && nextSet ? restLabelFor(nextBlock.exercise.name, nextBlock.exercise.sets, nextSet.id) : nextBlock.type === "activity" ? nextBlock.activity.name : "") : "";
  const nextLabel = !restUntil ? "" : restFrom
    ? !restTarget ? fallbackTarget : restTarget.type === "activity" ? restTarget.activity.name : restLabelFor(restTarget.exercise.name, restTarget.exercise.sets, restTarget.set.id)
    : fallbackTarget;

  const progress = workoutProgressCopy(workout);
  const headerTotalItems = nonSubstitutedWorkoutSets(workout).filter((s) => !s.warmup).length + workout.cardio.length;
  const headerDoneItems = nonSubstitutedWorkoutSets(workout).filter((s) => !s.warmup && (s.completed || s.skipped)).length + workout.cardio.filter((c) => c.completed || c.skipped).length;
  const headerCompletionPct = headerTotalItems > 0 ? Math.min(100, Math.round((headerDoneItems / headerTotalItems) * 100)) : 0;
  const reviewWorkout = finishCandidate ?? workout;
  const warnDuplicateName = (targetWorkout: WorkoutSession, changedName?: string) => {
    const entries = duplicateExerciseEntries(targetWorkout, state.exerciseAliases);
    if (!entries.length) return;
    const matched = changedName
      ? entries.find(entry => exerciseIdentity(entry.name, state.exerciseAliases) === exerciseIdentity(changedName, state.exerciseAliases))
      : entries[0];
    if (matched) {
      toast.info(`${matched.count === 2 ? `“${matched.name}” appears twice` : `“${matched.name}” appears ${matched.count} times`} in this workout — sets stay separate.`);
    }
  };
  const personalRecords = useMemo(() => workoutPersonalRecords(state, reviewWorkout), [state, reviewWorkout]);
  const supersets = useMemo(() => supersetLabels(workout), [workout]);
  const swappedMap = useMemo(() => swappedOriginalExerciseMap(workout), [workout]);
  const unusual = unusualWorkoutWarning(reviewWorkout);
  const skippedSets = nonSubstitutedWorkoutSets(reviewWorkout).filter((s) => s.skipped && !s.completed).length;
  const unfinishedSets = reviewWorkout.exercises.reduce((sum, exercise) => sum + exercise.sets.filter((set) => !set.completed && !set.skipped).length, 0);
  const unfinishedActivities = reviewWorkout.cardio.filter((activity) => activityStillOpen(activity)).length;
  const differences = useMemo(() => finishOpen ? planDifferences(reviewWorkout) : [], [finishOpen, reviewWorkout]);
  const pendingActuals = unconfirmedActualActivities(workout);
  const updateReviewWorkout = (update: Partial<WorkoutSession>) => {
    const updatedAt = new Date().toISOString();
    commitUpdate({ ...latestWorkout.current, ...update, updatedAt });
    if (finishCandidate) setFinishCandidate({ ...finishCandidate, ...update, updatedAt });
  };
  const openFinish = (fromMenu: boolean) => {
    const current = latestWorkout.current;
    finishFromMenu.current = fromMenu;
    setFinishCandidate(null);
    if (shouldPromptForUnconfirmedActuals(current, acknowledgedActuals.current)) {
      setActualsPromptOpen(true);
      return;
    }
    if (!hasSessionWork(current, { allowFullySkipped: true })) {
      toast.error(emptyFinishMessage(current, { isEditingHistory, context: "live" }));
      return;
    }
    setFinishOpen(true);
  };
  const finishFromActualsPrompt = (markComplete: boolean) => {
    const current = latestWorkout.current;
    const next = markComplete ? markTypedActivitiesComplete(current, unconfirmedActualActivities(current).map((activity) => activity.id)) : current;
    if (!hasSessionWork(next, { allowFullySkipped: true })) {
      toast.error(emptyFinishMessage(next, { context: markComplete ? "mark_failed" : "unconfirmed" }));
      return;
    }
    acknowledgedActuals.current = markComplete ? null : unconfirmedActualKey(current);
    setFinishCandidate(next);
    setActualsPromptOpen(false);
    setFinishError("");
    setFinishOpen(true);
  };

  return (
    <div ref={shellRef} className={`workout-shell ${restUntil ? "has-rest-timer" : ""} ${demoMode ? "in-demo" : ""}`}>
      <header ref={headerRef} className="workout-header">
        <Button variant="ghost" size="sm" onClick={() => { if (dirtyRef.current && latestWorkout.current !== openedWorkoutRef.current) onUpdate(latestWorkout.current); onBack(); }} className="workout-back-btn min-h-11 min-w-11 shrink-0 gap-1 px-2 text-white/80 hover:bg-white/8 hover:text-white" aria-label={backLabel} title={backLabel}><ArrowLeft className="size-4 shrink-0" /><span className="hidden text-xs font-bold sm:inline">{backLabel}</span></Button>
        <div className="workout-header-title min-w-0 flex-1 overflow-hidden">
          {renaming ? <Input autoFocus value={workout.name} onChange={(event) => commitUpdate({ ...latestWorkout.current, name: event.target.value })} onBlur={() => { if (!latestWorkout.current.name.trim()) commitUpdate({ ...latestWorkout.current, name: renameBeforeEditRef.current || "Workout" }); setRenaming(false); }} onKeyDown={(event) => { if (event.key === "Escape") { commitUpdate({ ...latestWorkout.current, name: renameBeforeEditRef.current }); setRenaming(false); } else if (event.key === "Enter") { if (!latestWorkout.current.name.trim()) commitUpdate({ ...latestWorkout.current, name: renameBeforeEditRef.current || "Workout" }); setRenaming(false); } }} aria-label="Workout name" className="h-auto border-0 bg-transparent px-0 py-0 text-[0.95rem] font-black tracking-[-0.03em] shadow-none focus-visible:ring-2 sm:text-lg" /> : <h1 className="truncate text-[0.95rem] font-black leading-tight tracking-[-0.03em] sm:text-lg">{workout.name}</h1>}
          <p className="workout-header-progress mt-1 text-xs text-white/55" title={progress}>
            {headerProgress(progress) || "Nothing to log"}
            {(demoMode || saveStatus === "error" || saveStatus === "saving")
              ? <> · <span role={saveStatus === "error" ? "alert" : "status"} aria-live="polite">{demoMode ? "Demo · not saved" : saveStatus === "error" ? "Not saved · retry" : "Saving…"}</span></>
              : isOffline
                ? <> · <span role="status" aria-live="polite" className="font-semibold text-amber-300">Offline · saved locally</span></>
                : null}
          </p>
        </div>
        <div className="workout-header-actions flex shrink-0 items-center gap-0.5"><Button variant="ghost" size="sm" onClick={() => setKeepAwakeRequested((value) => !value)} className={keepAwakeRequested ? "min-h-11 gap-1 px-1.5 bg-[var(--lime)]/10 text-[var(--lime)]" : "min-h-11 gap-1 px-1.5 text-white/60 hover:bg-white/8 hover:text-white"} aria-label={keepAwakeRequested ? "Turn screen wake lock off" : "Keep screen awake"} aria-pressed={keepAwakeRequested} title={keepAwakeRequested && !wakeLockHeld ? "Keep-awake requested; temporarily unavailable" : undefined}><Sun className="size-4" /><span className="hidden text-[11px] font-bold sm:inline">Awake</span></Button><DropdownMenu><DropdownMenuTrigger asChild><Button ref={workoutOptionsRef} variant="ghost" size="icon-sm" className="min-h-11 min-w-11" aria-label="Workout options"><MoreHorizontal /></Button></DropdownMenuTrigger><DropdownMenuContent align="end" sideOffset={6} collisionPadding={{ top: demoMode ? 120 : 16, bottom: 16 }} className="border-white/10 bg-[#20231e] text-white">{nextBlock && <DropdownMenuItem onSelect={() => collapseOthers(nextBlock.type === "exercise" ? nextBlock.exercise.id : nextBlock.activity.id)}>Focus current block · collapse others</DropdownMenuItem>}{collapsedBlockIds.length > 0 && <DropdownMenuItem onSelect={() => setCollapsedBlockIds([])}>Expand all exercises</DropdownMenuItem>}<DropdownMenuItem onSelect={() => { renameBeforeEditRef.current = latestWorkout.current.name; setRenaming(true); }}>Rename workout</DropdownMenuItem><DropdownMenuItem onSelect={() => setDateOpen(true)}>Change workout date</DropdownMenuItem>{onSaveTemplate && <DropdownMenuItem onSelect={() => setPendingTemplateSave(latestWorkout.current)}>Save as template</DropdownMenuItem>}{onDiscard && <DropdownMenuItem className="text-red-300" onSelect={() => setDiscardOpen(true)}>Discard workout</DropdownMenuItem>}</DropdownMenuContent></DropdownMenu><Button type="button" size="sm" onClick={() => openFinish(false)} className="min-h-11 whitespace-nowrap bg-[var(--lime)] px-2.5 text-center text-xs font-bold text-[#11140d] sm:px-3 sm:text-sm">Review</Button></div>
        <div className="workout-header-progress-bar" style={{ width: `${headerCompletionPct}%` }} aria-hidden="true" />
      </header>

      <ExerciseSubstitution returnFocus={substitutionAnchor} exercise={workout.exercises.find(e=>e.id===substitutionId)??null} state={state} onClose={()=>setSubstitutionId(null)} onSelect={(name, opts)=>{const next=substituteExercise(latestWorkout.current,substitutionId!,name,state.settings.defaultUnit,opts);commitUpdate(next);warnDuplicateName(next,name);setSubstitutionId(null);toast.success(opts.reason === "gym_busy" ? "Swapped for busy gym; original kept in Coach plan" : "Replacement added; previous sets preserved");}} />
      <RestTimer restUntil={restUntil} onChange={setRestUntil} nextLabel={nextLabel} measureRef={restTimerRef} soundEnabled={soundEnabled} visualCueEnabled={state.settings.restTimerVisualCue === true} onToggleSound={toggleRestSound} />

      <div className="workout-main mx-auto w-full max-w-4xl space-y-4 px-3 pb-40 sm:px-6">
        {workout.coachNotes?.trim() && <CoachCue text={workout.coachNotes} label="Session coach cue" />}
        <details className="log-notes session-personal-notes">
          <summary>{workout.notes.trim() ? `Note · ${workout.notes.trim().slice(0, 42)}${workout.notes.trim().length > 42 ? "…" : ""}` : "Note"}</summary>
          <Textarea
            value={workout.notes}
            onChange={(event) => commitUpdate({ ...latestWorkout.current, notes: event.target.value, updatedAt: new Date().toISOString() })}
            placeholder="Your personal workout notes — kept separate from Coach cues and included when you share a log…"
            aria-label="Your session notes"
            className="border-white/7 bg-black/15 text-base"
          />
        </details>
        {(() => {
          const orderedBlocks = orderedWorkoutBlocks(workout);
          const orderedExercises = orderedBlocks.flatMap(b => b.type === "exercise" ? [b.exercise] : []);
          return orderedBlocks.map((block) => {
            if (block.type === "exercise") {
              const refSet = block.exercise.sets.find((s) => !s.completed && !s.skipped) ?? block.exercise.sets[0];
              const exIdx = orderedExercises.findIndex(e => e.id === block.exercise.id);
              const nextExercise = exIdx >= 0 ? orderedExercises[exIdx + 1] : undefined;
              const canLinkNext = Boolean(nextExercise && (!block.exercise.supersetId || block.exercise.supersetId !== nextExercise.supersetId));
              const supersetGroup = supersetGroupExercises(workout, block.exercise.supersetId);
              const isSuperset = supersetGroup.length > 1;
              const supersetPlates = isSuperset
                ? supersetGroup.flatMap(ex => {
                    const spec = plateSpecForExercise(ex, state.settings.barWeightLb, state.settings.barWeightKg, supersets.get(ex.id));
                    return spec ? [spec] : [];
                  })
                : undefined;
              return (
                <ExerciseEditor
                  key={block.exercise.id}
                  exercise={block.exercise}
                  nextSetId={nextSet?.id}
                  previous={previousFor(block.exercise.name)}
                  recentHistory={recentHistoryFor(block.exercise.name)}
                  defaultUnit={state.settings.defaultUnit}
                  barWeightLb={state.settings.barWeightLb}
                  barWeightKg={state.settings.barWeightKg}
                  defaultWeightStepLb={state.settings.defaultWeightStepLb}
                  defaultWeightStepKg={state.settings.defaultWeightStepKg}
                  collapsed={collapsedBlockIds.includes(block.exercise.id)}
                  onToggleCollapse={() => setCollapsedBlockIds((ids) => ids.includes(block.exercise.id) ? ids.filter((id) => id !== block.exercise.id) : [...ids, block.exercise.id])}
                  onCollapseOthers={workout.exercises.length + workout.cardio.length > 1 ? () => collapseOthers(block.exercise.id) : undefined}
                  increment={state.loadIncrements?.[incrementKey(block.exercise.name, refSet?.unit ?? state.settings.defaultUnit, refSet?.weightMode ?? "total", state.exerciseAliases)]?.value ?? 0}
                  onIncrement={value => onIncrement(incrementKey(block.exercise.name, refSet?.unit ?? state.settings.defaultUnit, refSet?.weightMode ?? "total", state.exerciseAliases), value)}
                  onLater={() => { commitUpdate(moveBlockLater(latestWorkout.current, block.exercise.id)); toast.success("Moved to the end of this workout"); }}
                  {...moveFor(block.exercise.id)}
                  onSubstitute={(anchor) => { substitutionAnchor.current = anchor; setSubstitutionId(block.exercise.id); }}
                  onChange={(nextExercise) => { dirtyRef.current = true; updateExercise(nextExercise); }}
                  onNameBlur={() => warnDuplicateName(latestWorkout.current, block.exercise.name)}
                  onCompleteSet={(setId, seconds) => { if (seconds <= 0) { setRestUntil(null); return; } if (soundEnabled) unlockRestAudio(); setRestUntil(Date.now() + seconds * 1000, { blockId: block.exercise.id, setId }); }}
                  onRemove={() => removeExercise(block.exercise.id)}
                  personalRecords={personalRecords}
                  supersetLabel={supersets.get(block.exercise.id)}
                  supersetGroup={isSuperset ? supersetGroup : undefined}
                  supersetPlates={supersetPlates}
                  nextExerciseName={canLinkNext ? nextExercise?.name : undefined}
                  onLinkSuperset={canLinkNext && nextExercise ? () => { commitUpdate(linkSupersetWithNext(latestWorkout.current, block.exercise.id)); toast.success(`Linked superset with ${nextExercise.name}`); } : undefined}
                  onUnlinkSuperset={block.exercise.supersetId ? () => { commitUpdate(unlinkSuperset(latestWorkout.current, block.exercise.id)); toast.success("Superset unlinked"); } : undefined}
                  swappedTo={swappedMap.get(block.exercise.id)}
                  iconStyle={iconStyle}
                  {...(() => {
                    const match = findCatalogMatch(block.exercise.name, catalog, state.customExercises, state.exerciseAliases);
                    return match ? {
                      catalogSvg: match.svg,
                      timedHold: match.trackingType === "bodyweight_optional_load_time",
                      catalogSubtitle: `${match.category} · ${trackingShortLabel(match.trackingType)}`,
                      onPreviewThumb: setThumbPreview,
                    } : {};
                  })()}
                  suggestedNames={[...new Set([
                    ...state.workouts.flatMap((w) => w.exercises.map((e) => e.name.trim())),
                    "Barbell Bench Press", "Barbell Squat", "Deadlift", "Overhead Press", "Barbell Row", "Pull-ups", "Romanian Deadlift", "Dumbbell Row",
                  ].filter((n) => Boolean(n) && n.toLowerCase() !== "new exercise"))]}
                />
              );
            }
          return (
            <CardioEditor
              key={block.activity.id}
              demoMode={demoMode}
              soundEnabled={soundEnabled}
              iconStyle={iconStyle}
              activity={block.activity}
              {...(() => {
                const match = findCatalogMatch(block.activity.name, catalog, state.customExercises, state.exerciseAliases);
                return {
                  catalogSvg: match?.svg || activityTypeSvg(block.activity.activityType),
                  catalogSubtitle: match ? `${match.category} · ${trackingShortLabel(match.trackingType)}` : "Activity",
                  onPreviewThumb: setThumbPreview,
                };
              })()}
              isQuickLog={quickLogActivityId === block.activity.id}
              initiallyOpen={quickLogActivityId === block.activity.id}
              openOverride={openActivityIds.includes(block.activity.id)}
              onOpenChange={(open) => setOpenActivityIds((ids) => open ? (ids.includes(block.activity.id) ? ids : [...ids, block.activity.id]) : ids.filter((id) => id !== block.activity.id))}
              onCollapseOthers={workout.exercises.length + workout.cardio.length > 1 ? () => collapseOthers(block.activity.id) : undefined}
              isNext={nextBlock?.type === "activity" && nextBlock.activity.id === block.activity.id}
              onChange={(nextCardio) => { dirtyRef.current = true; updateCardio(nextCardio); }}
              onCompleteEffort={(seconds, setId) => { if (soundEnabled) unlockRestAudio(); setRestUntil(Date.now() + seconds * 1000, { blockId: block.activity.id, setId }); }}
              onLater={() => { commitUpdate(moveBlockLater(latestWorkout.current, block.activity.id)); toast.success("Moved to the end of this workout"); }}
              {...moveFor(block.activity.id)}
              onRemove={() => {
                const current = latestWorkout.current;
                const removed = current.cardio.find((item) => item.id === block.activity.id) ?? block.activity;
                const index = normalizedBlockOrder(current).findIndex((item) => item.id === removed.id);
                commitUpdate({ ...current, deletedActivityIds: [...(current.deletedActivityIds ?? []), removed.id], cardio: current.cardio.filter((item) => item.id !== removed.id), blockOrder: current.blockOrder.filter((item) => item.id !== removed.id) });
                const toastId = toast(`${removed.name} removed`, { action: { label: "Undo", onClick: () => {
                  toast.dismiss(toastId);
                  const latest = latestWorkout.current;
                  if (latest.cardio.some((item) => item.id === removed.id)) return;
                  const restored = { ...removed, updatedAt: new Date().toISOString() };
                  const blockOrder = [...normalizedBlockOrder(latest)];
                  blockOrder.splice(Math.max(0, index), 0, { type: "activity", id: restored.id });
                  commitUpdate({ ...latest, deletedActivityIds: (latest.deletedActivityIds ?? []).filter((item) => item !== removed.id), cardio: [...latest.cardio, restored], blockOrder });
                } } });
              }}
            />
          );
          });
        })()}

        <div className="grid grid-cols-2 gap-3">
          <Button
            variant="outline"
            onClick={() => setPickerState({ open: true, tab: "Recent", title: "Add exercise" })}
            className="h-12 border-white/10 bg-white/[0.025] text-white hover:bg-white/6"
          ><Dumbbell /> Add exercise</Button>
          <Button
            variant="outline"
            onClick={() => setPickerState({ open: true, tab: "Activity", title: "Add activity" })}
            className="h-12 border-white/10 bg-white/[0.025] text-white hover:bg-white/6"
          ><Activity /> Add activity</Button>
        </div>

        <ExerciseActivityPicker
          open={pickerState.open}
          onOpenChange={(open) => setPickerState((prev) => ({ ...prev, open }))}
          initialTab={pickerState.tab}
          title={pickerState.title}
          state={state}
          workout={workout}
          onAddBlankExercise={() => {
            const cur = latestWorkout.current;
            const exercise = makeBlankExercise(state.settings.defaultUnit, state.settings.defaultRestSec);
            commitUpdate({ ...cur, exercises: [...cur.exercises, exercise], blockOrder: [...cur.blockOrder, { type: "exercise", id: exercise.id }] });
          }}
          onSaveCustomExercise={(entry) => onSaveCustomExercise?.(entry)}
          onAddItems={(items) => {
            if (!items.length) return;
            let cur = latestWorkout.current;
            const built = items.map((item) => buildWorkoutItemFromCatalog(item, state.settings.defaultUnit, state.settings.defaultRestSec));
            const singleEx = cur.cardio.length === 0 && cur.exercises.length === 1 ? cur.exercises[0] : null;
            const isUntouchedPlaceholder = Boolean(
              singleEx &&
              (singleEx.name.trim() === "" || singleEx.name === "New exercise") &&
              !singleEx.notes.trim() &&
              !singleEx.coachNotes.trim() &&
              singleEx.sets.every((s) => !s.completed && !s.skipped && !s.actualReps.trim() && s.actualWeight === null && !s.plannedReps.trim() && s.plannedWeight === null),
            );
            let nextExercises = isUntouchedPlaceholder ? [] : [...cur.exercises];
            let nextCardio = [...cur.cardio];
            let nextOrder = isUntouchedPlaceholder
              ? cur.blockOrder.filter((b) => !(b.type === "exercise" && b.id === singleEx!.id))
              : [...cur.blockOrder];
            const addedActivityIds: string[] = [];
            for (const entry of built) {
              if (entry.kind === "exercise") {
                nextExercises = [...nextExercises, entry.exercise];
                nextOrder = [...nextOrder, { type: "exercise", id: entry.exercise.id }];
              } else {
                nextCardio = [...nextCardio, entry.activity];
                nextOrder = [...nextOrder, { type: "activity", id: entry.activity.id }];
                addedActivityIds.push(entry.activity.id);
              }
            }
            cur = { ...cur, exercises: nextExercises, cardio: nextCardio, blockOrder: nextOrder };
            commitUpdate(cur);
            if (addedActivityIds.length) {
              setOpenActivityIds((ids) => [...new Set([...ids, ...addedActivityIds])]);
            }
          }}
        />
        <ExerciseThumbPreviewDialog item={thumbPreview} iconStyle={iconStyle} onOpenChange={(open) => { if (!open) setThumbPreview(null); }} />

        <div className="finish-row">
          {onDiscard && <AlertDialog open={discardOpen} onOpenChange={setDiscardOpen}>
            <AlertDialogTrigger asChild>
              <Button variant="ghost" className="min-h-11 min-w-11 text-red-200 hover:bg-red-400/10 hover:text-red-100"><Trash2 /> Discard</Button>
            </AlertDialogTrigger>
            <AlertDialogContent className="border-white/10 bg-[#171916] text-white">
              <AlertDialogHeader><AlertDialogTitle>{workout.startedFromPlan ? "Return this workout to your planned queue?" : "Discard this workout?"}</AlertDialogTitle><AlertDialogDescription className="text-white/60">{workout.startedFromPlan ? "Your progress in this session will be cleared and the planned workout will return to Today." : "The active session will be removed. You can undo right after discarding."}</AlertDialogDescription></AlertDialogHeader>
              <AlertDialogFooter><AlertDialogCancel className="border-white/10 bg-transparent text-white">Keep workout</AlertDialogCancel><AlertDialogAction variant="destructive" onClick={() => { setRestUntil(null); setDiscardOpen(false); onDiscard(); }}>{workout.startedFromPlan ? "Return to planned" : "Discard"}</AlertDialogAction></AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>}
          <AlertDialog open={actualsPromptOpen} onOpenChange={(open) => { if (!finishing) setActualsPromptOpen(open); }}>
            <AlertDialogContent className="border-white/10 bg-[#171916] text-white">
              <AlertDialogHeader><AlertDialogTitle>Results are not marked complete</AlertDialogTitle><AlertDialogDescription className="text-white/60">Choose what to do with the activities below. Nothing is discarded.</AlertDialogDescription></AlertDialogHeader>
              <UnconfirmedActualsPrompt activities={pendingActuals.map((activity) => ({ id: activity.id, name: activity.name }))} disableFinishIncomplete={!hasSessionWork(latestWorkout.current, { allowFullySkipped: isEditingHistory })} onMarkAndFinish={() => { void finishFromActualsPrompt(true); }} onFinishIncomplete={() => { void finishFromActualsPrompt(false); }} onReturn={() => setActualsPromptOpen(false)} />
            </AlertDialogContent>
          </AlertDialog>
          <AlertDialog open={finishOpen} onOpenChange={open => { if (!finishing) setFinishOpen(open); if (!open) { setFinishCandidate(null); acknowledgedActuals.current = null; } if (!open && finishFromMenu.current) queueMicrotask(() => { workoutOptionsRef.current?.focus(); finishFromMenu.current = false; }); }}>
            <Button onClick={() => openFinish(false)} className="h-12 bg-[var(--lime)] px-6 font-black text-[#11140d] hover:bg-[var(--lime)]/90"><Check /> {finishLabel}</Button>
            <AlertDialogContent onEscapeKeyDown={(event) => { if (finishing) event.preventDefault(); }} onCloseAutoFocus={(event) => { if (!finishFromMenu.current) return; event.preventDefault(); workoutOptionsRef.current?.focus(); }} className="max-h-[85dvh] overflow-y-auto border-white/10 bg-[#171916] p-4 text-white sm:p-6">
              <AlertDialogHeader><AlertDialogTitle>{finishLabel}</AlertDialogTitle><AlertDialogDescription className="text-white/60">{workoutCompletionSummary(reviewWorkout)}{(() => {
                const remainingParts = [
                  unfinishedSets > 0 ? `${unfinishedSets} unfinished ${unfinishedSets === 1 ? "set" : "sets"}` : "",
                  unfinishedActivities > 0 ? `${unfinishedActivities} unfinished ${unfinishedActivities === 1 ? "activity" : "activities"}` : "",
                ].filter(Boolean);
                if (remainingParts.length > 0) return ` ${remainingParts.join(" and ")} will stay incomplete in history.`;
                return skippedSets ? ` ${skippedSets} ${skippedSets === 1 ? "set" : "sets"} skipped.` : " Everything is complete.";
              })()}</AlertDialogDescription></AlertDialogHeader>
              {unusual && <p role="status" className="activity-warning">{unusual}</p>}
              {reviewWorkout.cardio.flatMap(activity => { const mismatch = segmentMismatch(activity); return mismatch ? [{ activity, mismatch }] : []; }).map(({ activity, mismatch }) => <p key={activity.id} role="note" className="activity-warning">{activity.name}: {mismatch.message}</p>)}
              <div className="finish-review">
                {personalRecords.size > 0 && (
                  <div className="finish-pr-banner" role="status">
                    <p className="finish-pr-title">New personal {personalRecords.size === 1 ? "record" : "records"} ({personalRecords.size})</p>
                    <ul className="finish-pr-list">
                      {[...personalRecords.values()].map((pr) => (
                        <li key={pr.setId}><strong>{pr.exerciseName}</strong> · {pr.summary.startsWith(`${pr.exerciseName}: `) ? pr.summary.slice(pr.exerciseName.length + 2) : pr.summary} <span className="set-pr-badge">{pr.label}</span></li>
                      ))}
                    </ul>
                  </div>
                )}
                <div className="finish-fields">
                  <div className="finish-effort-card">
                    <div className="finish-effort-header">
                      <div>
                        <p className="finish-effort-title">Session effort</p>
                        <p className="finish-effort-subtitle">How hard was this session? (1–10 RPE)</p>
                      </div>
                      {reviewWorkout.sessionRpe.trim() && <span className="finish-effort-badge">RPE {reviewWorkout.sessionRpe.trim()}/10</span>}
                    </div>
                    <div className="finish-effort-chips" role="group" aria-label="Quick session effort">
                      {([
                        { value: "6", label: "6", sub: "Easy" },
                        { value: "7", label: "7", sub: "Moderate" },
                        { value: "8", label: "8", sub: "Hard" },
                        { value: "9", label: "9", sub: "V. hard" },
                        { value: "10", label: "10", sub: "Max" },
                      ] as const).map((chip) => {
                        const active = reviewWorkout.sessionRpe.trim() === chip.value;
                        return (
                          <button
                            key={chip.value}
                            type="button"
                            aria-pressed={active}
                            onClick={() => updateReviewWorkout({ sessionRpe: active ? "" : chip.value })}
                            className={`finish-effort-chip ${active ? "is-active" : ""}`}
                          >
                            <strong>{chip.label}</strong>
                            <small>{chip.sub}</small>
                          </button>
                        );
                      })}
                    </div>
                    <Input
                      aria-label="Session effort out of 10"
                      inputMode="decimal"
                      value={reviewWorkout.sessionRpe}
                      placeholder="Or type 1–10 (e.g. 7.5)"
                      onChange={(event) => updateReviewWorkout({ sessionRpe: event.target.value })}
                      className="border-white/10 bg-black/25"
                    />
                  </div>
                  <label className="field-label">Notes · optional<Textarea value={reviewWorkout.notes} onChange={(event) => updateReviewWorkout({ notes: event.target.value })} placeholder="How it felt, anything changed…" className="mt-2 min-h-[5.25rem] border-white/8 bg-black/20" /></label>
                </div>
                <WorkoutVolume workout={reviewWorkout} unit={state.settings.defaultUnit} />
                <Button type="button" variant="outline" onClick={() => { setReturnToFinishAfterDate(true); setFinishOpen(false); setDateOpen(true); }}>Workout date: {formatDate(reviewWorkout.date)} · Change</Button>
                {differences.length > 0 && <details className="log-notes"><summary>Changed from plan · {differences.length}</summary><ul className="space-y-1.5 py-2 text-sm text-white/70">{differences.map((change, index) => <li key={index} className="break-words">{change}</li>)}</ul></details>}
                {onSaveTemplate && (
                  <Button type="button" variant="ghost" size="sm" disabled={finishing} onClick={() => { setReturnToFinishAfterTemplate(true); setFinishOpen(false); setPendingTemplateSave(finishCandidate ?? latestWorkout.current); }} className="h-9 self-start px-2 text-xs font-semibold text-white/65 underline-offset-4 hover:bg-white/6 hover:text-white hover:underline">
                    Save as template
                  </Button>
                )}
              </div>
              {finishError && <p role="alert" className="text-sm text-red-200">{finishError}</p>}
              <AlertDialogFooter><AlertDialogCancel disabled={finishing} className="min-h-11 border-white/10 bg-transparent text-white">{isEditingHistory ? "Keep editing" : "Keep training"}</AlertDialogCancel><AlertDialogAction disabled={finishing} onClick={async event => { event.preventDefault(); if (finishingRef.current) return; finishingRef.current = true; setFinishing(true); setFinishError(""); try { const committed = await onFinish(finishCandidate ?? latestWorkout.current); if (committed !== false) { setRestUntil(null); setFinishOpen(false); setFinishCandidate(null); } } catch { setFinishError("Could not save. Your editable workout is retained. Retry, or keep training and export a backup from Settings."); } finally { finishingRef.current = false; setFinishing(false); } }} className="min-h-11 bg-[var(--lime)] text-[#11140d] hover:bg-[var(--lime)]/90">{unusualSaveLabel(unusual, finishing, !isEditingHistory && !hasSessionWork(reviewWorkout) && hasSessionWork(reviewWorkout, { allowFullySkipped: true }) ? "Finish as skipped" : finishLabel)}</AlertDialogAction></AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        </div>
      </div>
      {pendingTemplateSave && onSaveTemplate && (
        <AlertDialog open={Boolean(pendingTemplateSave)} onOpenChange={(nextOpen) => { if (!nextOpen) { setPendingTemplateSave(null); if (returnToFinishAfterTemplate) { setReturnToFinishAfterTemplate(false); setFinishOpen(true); } } }}>
          <AlertDialogContent className="border-white/10 bg-[#191b18] text-white">
            <AlertDialogHeader>
              <AlertDialogTitle>Save as template?</AlertDialogTitle>
              <AlertDialogDescription className="text-white/65">
                Creates a reusable workout template from “{pendingTemplateSave.name}” without affecting this session.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel className="border-white/10 bg-transparent text-white">Cancel</AlertDialogCancel>
              <AlertDialogAction onClick={() => { onSaveTemplate(pendingTemplateSave); setPendingTemplateSave(null); if (returnToFinishAfterTemplate) { setReturnToFinishAfterTemplate(false); setFinishOpen(true); } }} className="bg-[var(--lime)] font-black text-[#11140d] hover:bg-[var(--lime)]/90">
                Save template
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      )}
      {dateOpen && <WorkoutDateDialog workout={reviewWorkout} open={dateOpen} onOpenChange={(nextOpen) => { setDateOpen(nextOpen); if (!nextOpen && returnToFinishAfterDate) { setReturnToFinishAfterDate(false); setFinishOpen(true); } }} onUpdate={(updated) => updateReviewWorkout({ date: updated.date })} returnFocus={returnToFinishAfterDate ? undefined : workoutOptionsRef} />}
    </div>
  );
}
