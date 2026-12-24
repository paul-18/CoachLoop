/* External persistence, timers, and controlled-dialog hydration intentionally update state in effects. */
/* eslint-disable react-hooks/set-state-in-effect */
"use client";
/** A saved plan opened from Today, with start, move and queue. */

import { useLocalDay } from "../pwa/use-local-day";
import { Copy, Play, Plus, Save, Trash2 } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { Input } from "@/components/ui/input";
import { canSerializeFitlogV3 } from "../interchange/fitlog";
import { copyWorkoutFitlog } from "./copy-fitlog";
import { formatLoad, formatMeasure } from "../domain/training-metrics";
import { type WorkoutSession } from "../domain/training-types";
import { setDisplayNumbers, supersetLabels, setTypeText } from "../domain/completion";
import { MobilityMoves, countLabel, formatDate, orderedWorkoutBlocks } from "./shared";
import { CoachCue } from "./workout-badges";
import { RunPlan } from "./run-plan";

export function PlanPreviewExercise({ exercise, supersetLabel }: { exercise: WorkoutSession["exercises"][number]; supersetLabel?: string }) {
  const numbers = setDisplayNumbers(exercise.sets);
  return <section className="plan-preview-block">
    <h3>{supersetLabel && <span className="superset-badge mr-1.5">{supersetLabel}</span>}{exercise.name}</h3><p className="text-sm text-white/60">{countLabel(exercise.sets.length, "set")} · {exercise.restSec}s rest</p>
    <ol>{exercise.sets.map((set, index) => <li key={set.id}><span>{numbers[index].label}</span><strong>{formatLoad(set.loadType, set.plannedWeight, set.unit, set.weightMode)} × {set.plannedReps || "—"}{set.plannedRpe ? ` · RPE ${set.plannedRpe}` : set.plannedRir ? ` · RIR ${set.plannedRir}` : ""}{setTypeText(set) && ` · ${setTypeText(set)}`}</strong></li>)}</ol>
    {exercise.coachNotes && <CoachCue text={exercise.coachNotes} />}{exercise.notes && <p>{exercise.notes}</p>}
  </section>;
}

export function SavedPlanPreview({ workout, active, onClose, onStart, onReschedule, onSaveTemplate, onQueueTemplate, onDeletePlan }: { workout: WorkoutSession | undefined; active: boolean; onClose: () => void; onStart: (id: string, options?: { preserveDate?: boolean }) => void; onReschedule: (id: string, date: string) => void; onSaveTemplate?: (id: string) => void; onQueueTemplate?: (id: string) => void; onDeletePlan?: (workout: WorkoutSession) => void }) {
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
