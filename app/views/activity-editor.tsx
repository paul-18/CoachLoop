"use client";
/** One run, circuit, sport or mobility block inside a workout, with its interval and round controls. */

import { Check, ChevronDown, ChevronUp, Minus, MoreHorizontal, Pause, Pencil, Play, Plus, Trash2, X } from "lucide-react";
import { ExerciseThumb } from "./exercise-thumb";
import { useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { DropdownMenu, DropdownMenuTrigger, DropdownMenuContent, DropdownMenuItem } from "@/components/ui/dropdown-menu";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { Textarea } from "@/components/ui/textarea";
import { activityEffortSummary, activityLoggingStyle, completeActivityEffort, effortHasData, makeActivityEffort, sanitizeActivityForTypeChange } from "../domain/activity-logging";
import { roundConvertedWeight, performedDuration, performedDistance, formatMeasure, minutesText, displayedDistance } from "../domain/training-metrics";
import { uid, type CardioEntry, type Unit } from "../domain/training-types";
import type { ActivitySegment } from "../domain/training-types";
import { MobilityMoves, DecimalInput, countLabel, formatDuration } from "./shared";
import { activityStillOpen } from "../domain/completion";
import { unusualActivityWarning } from "../domain/activity-plausibility";
import { RunPlan } from "./run-plan";
import { IntervalRun, IntervalSetup, PlanBar, runWasStarted } from "./interval-run";
import { playRestChime, unlockRestAudio } from "../pwa/rest-chime";
import { addGroupIteration, completeActivity, completeSegmentGroup, completeSegmentGroupIteration, duplicateSegmentOrGroup, formatMmSs, moveSegmentBlock, moveUngroupedSegmentAcrossBlocks, parseMmSs, parsePlanTextToSegments, preserveUneditedDualMetric, preserveUneditedDualMetrics, removeLastUncompletedGroupIteration, resolveUnknownSegments, segmentCountLabel, segmentCounts, segmentGroupProgress, segmentHasTypedActual, segmentLabelError, segmentPhase, segmentPlanText, segmentUnits, summarizeSegmentsToPlanLine, updateGroupUncompletedPattern, type SegmentUnit } from "../domain/activity-segments";
import { CoachCue } from "./workout-badges";

type SegmentSummarySnapshot = {
  actualDurationMin: number | null;
  actualDistanceKm: number | null;
  completedAsPlanned: boolean;
};

type SegmentStepperUpdateOpts = {
  completed?: boolean;
  restoreSummary?: SegmentSummarySnapshot;
};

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

export function CardioEditor({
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
