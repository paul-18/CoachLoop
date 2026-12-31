/* External persistence, timers, and controlled-dialog hydration intentionally update state in effects. */
/* eslint-disable react-hooks/set-state-in-effect */
"use client";
/** A saved plan opened from Today, with start, move and queue. */

import { useLocalDay } from "../pwa/use-local-day";
import { CalendarDays, ChevronDown, Copy, MessageSquareText, MoreHorizontal, Play, Plus, Save, Trash2 } from "lucide-react";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { effortText } from "../domain/activity-logging";
import { previewSegmentRows } from "../domain/activity-segments";
import { activityPlanLine, exercisePlanLine, unbroken } from "../domain/plan-lines";
import { canSerializeFitlogV3 } from "../interchange/fitlog";
import { copyWorkoutFitlog } from "./copy-fitlog";
import { loadTimesReps } from "../domain/training-metrics";
import type { CardioEntry, WorkoutSession } from "../domain/training-types";
import { setDisplayNumbers, supersetGroupExercises, supersetLabels, setTypeText } from "../domain/completion";
import { restShown } from "../domain/superset-guide";
import { ExerciseThumb } from "./exercise-thumb";
import { planMeta, usePlanArt } from "./plan-pictures";
import { MobilityMoves, formatDate, formatDuration, orderedWorkoutBlocks } from "./shared";
import { CoachCue } from "./workout-badges";
import { RunPlan } from "./run-plan";

type IconStyle = "light" | "dark";

/** One row per exercise or activity. Tapping it opens the sets, rest, cue and notes underneath. */
function PreviewRow({ name, svg, line, iconStyle, badge, cue, children }: { name: string; svg: string; line: string; iconStyle: IconStyle; badge?: string; cue?: boolean; children?: ReactNode }) {
  const head = <><ExerciseThumb name={name} svg={svg} size={46} iconStyle={iconStyle} /><span className="preview-row-copy"><h3>{badge && <span className="superset-badge mr-1.5">{badge}</span>}{name}</h3>{line && <span>{unbroken(line)}</span>}</span>{cue && <span className="preview-row-cue"><MessageSquareText aria-hidden="true" /><span className="sr-only">Has a coach cue</span></span>}</>;
  if (!children) return <div className="preview-row"><div className="preview-row-head">{head}</div></div>;
  return <details className="preview-row"><summary className="preview-row-head">{head}<ChevronDown aria-hidden="true" /></summary><div className="plan-preview-block">{children}</div></details>;
}

export function PlanPreviewExercise({ exercise, supersetLabel, svg = "", iconStyle = "light", group }: { exercise: WorkoutSession["exercises"][number]; supersetLabel?: string; svg?: string; iconStyle?: IconStyle; group?: WorkoutSession["exercises"] }) {
  const rest = restShown(exercise, group);
  const numbers = setDisplayNumbers(exercise.sets);
  return <PreviewRow name={exercise.name} svg={svg} iconStyle={iconStyle} badge={supersetLabel} line={exercisePlanLine(exercise)} cue={Boolean(exercise.coachNotes)}>
    <ol>{exercise.sets.map((set, index) => <li key={set.id}><span>{numbers[index].label}</span><strong>{loadTimesReps(set, set.plannedWeight, set.plannedReps)}{set.plannedRpe ? ` · RPE ${set.plannedRpe}` : set.plannedRir ? ` · RIR ${set.plannedRir}` : ""}{setTypeText(set) && ` · ${setTypeText(set)}`}</strong></li>)}
      {rest && rest.seconds > 0 && <li><span>Rest</span><strong>{formatDuration(rest.seconds)}{rest.words === "rest" ? "" : ` ${rest.words}`}</strong></li>}</ol>
    {exercise.coachNotes && <CoachCue text={exercise.coachNotes} />}{exercise.notes && <p>{exercise.notes}</p>}
  </PreviewRow>;
}

function PlanPreviewActivity({ activity, svg, iconStyle }: { activity: CardioEntry; svg: string; iconStyle: IconStyle }) {
  const unit = activity.effortLoadUnit ?? "lb", rest = activity.effortRestSec ?? 0;
  const moves = activity.mobilityMoves.some((move) => move.name.trim() || move.prescription.trim());
  const more = Boolean(activity.efforts?.length || activity.segments?.length || activity.intervals.trim() || moves || activity.coachNotes || activity.notes);
  return <PreviewRow name={activity.name} svg={svg} iconStyle={iconStyle} line={activityPlanLine(activity)} cue={Boolean(activity.coachNotes)}>{more && <>
    {!!activity.efforts?.length && <ol>{activity.efforts.map((effort, index) => <li key={effort.id}><span>Set {index + 1}</span><strong>{effortText(effort, unit, "planned") || "—"}</strong></li>)}{rest > 0 && <li><span>Rest</span><strong>{formatDuration(rest)}</strong></li>}</ol>}
    {!!activity.segments?.length && <ul className="preview-intervals">{previewSegmentRows(activity.segments).map((row, index) => <li key={index} className={row.heading ? "preview-repeat-head" : row.nested ? "preview-nested" : undefined}>{row.text}</li>)}</ul>}
    {activity.intervals.trim() && !activity.segments?.length && (activity.activityType === "run" ? <RunPlan text={activity.intervals} /> : <p>{activity.intervals}</p>)}
    <MobilityMoves moves={activity.mobilityMoves} className="my-2" />{activity.coachNotes && <CoachCue text={activity.coachNotes} />}{activity.notes && <p>{activity.notes}</p>}
  </>}</PreviewRow>;
}

/** Its own component, so the drawing list is only fetched once a preview is open. */
function PreviewRows({ workout, iconStyle }: { workout: WorkoutSession; iconStyle: IconStyle }) {
  const artFor = usePlanArt();
  const supersets = useMemo(() => supersetLabels(workout), [workout]);
  const blocks = orderedWorkoutBlocks(workout);
  if (!blocks.length) return null;
  return <div className="preview-rows">{blocks.map((block) => block.type === "exercise"
    ? <PlanPreviewExercise key={block.exercise.id} exercise={block.exercise} supersetLabel={supersets.get(block.exercise.id)} group={supersetGroupExercises(workout, block.exercise.supersetId)} svg={artFor(block)} iconStyle={iconStyle} />
    : <PlanPreviewActivity key={block.activity.id} activity={block.activity} svg={artFor(block)} iconStyle={iconStyle} />)}</div>;
}

const dayLabel = (date: string, today: string) => {
  const away = Math.round((Date.parse(`${date}T12:00:00Z`) - Date.parse(`${today}T12:00:00Z`)) / 86400000);
  return away === 0 ? "Today" : away === 1 ? "Tomorrow" : `${new Date(`${date}T12:00:00`).toLocaleDateString(undefined, { weekday: "short" })}, ${formatDate(date)}`;
};

export function SavedPlanPreview({ workout, active, onClose, onStart, onReschedule, onSaveTemplate, onQueueTemplate, onDeletePlan, iconStyle = "light" }: { iconStyle?: IconStyle; workout: WorkoutSession | undefined; active: boolean; onClose: () => void; onStart: (id: string, options?: { preserveDate?: boolean }) => void; onReschedule: (id: string, date: string) => void; onSaveTemplate?: (id: string) => void; onQueueTemplate?: (id: string) => void; onDeletePlan?: (workout: WorkoutSession) => void }) {
  const today = useLocalDay();
  const [date, setDate] = useState(workout?.date ?? "");
  const [confirmTemplateOpen, setConfirmTemplateOpen] = useState(false);
  const titleRef = useRef<HTMLHeadingElement>(null);
  useEffect(() => { setDate(workout?.date ?? ""); }, [workout?.id, workout?.date]);
  const isFuture = Boolean(workout && !workout.isTemplate && workout.date > today);
  const isOverdue = Boolean(workout && !workout.isTemplate && workout.date < today);
  return <><Dialog open={Boolean(workout)} onOpenChange={(open) => { if (!open) onClose(); }}><DialogContent onOpenAutoFocus={(event) => { event.preventDefault(); titleRef.current?.focus(); }} className="plan-preview-dialog border-white/10 bg-[#151713] text-white">
    <DialogHeader className="plan-preview-header">
      <DialogTitle ref={titleRef} tabIndex={-1} className="plan-preview-title">{workout?.name}</DialogTitle>
      <div className="plan-preview-when">
        {workout && !workout.isTemplate && <label className={isOverdue ? "plan-date is-overdue" : "plan-date"}><CalendarDays aria-hidden="true" /><span aria-hidden="true">{isOverdue && date === workout.date ? "Overdue · " : ""}{date ? dayLabel(date, today) : "Pick a day"}</span>
          <Input type="date" aria-label="Planned date" value={date} onChange={(event) => setDate(event.target.value)} onClick={(event) => { try { event.currentTarget.showPicker?.(); } catch (error) { console.debug("The date picker opens by itself here", error); } }} />
        </label>}
        <DialogDescription className="text-left text-white/60">{workout?.isTemplate ? "Saved workout · " : ""}{workout ? workout.hyrox ? "HYROX simulation" : planMeta(workout) : ""}</DialogDescription>
      </div>
      {workout && <DropdownMenu>
        <DropdownMenuTrigger asChild><Button type="button" size="icon" variant="ghost" aria-label="Plan options" className="plan-preview-options size-11 text-white/75"><MoreHorizontal /></Button></DropdownMenuTrigger>
        <DropdownMenuContent align="end" sideOffset={6} collisionPadding={16} className="border-white/10 bg-[#20231e] text-white">
          {canSerializeFitlogV3(workout) && <DropdownMenuItem className="min-h-11" onSelect={() => void copyWorkoutFitlog(workout)}><Copy /> Copy FITLOG</DropdownMenuItem>}
          {!workout.isTemplate && onSaveTemplate && <DropdownMenuItem className="min-h-11" onSelect={() => setConfirmTemplateOpen(true)}><Save /> Save as template</DropdownMenuItem>}
          {!workout.isTemplate && onDeletePlan && <DropdownMenuItem className="min-h-11" variant="destructive" onSelect={() => { onClose(); onDeletePlan(workout); }}><Trash2 /> Delete</DropdownMenuItem>}
        </DropdownMenuContent>
      </DropdownMenu>}
    </DialogHeader>
    {workout && !workout.isTemplate && date !== workout.date && <Button type="button" variant="outline" disabled={!date} onClick={() => onReschedule(workout.id, date)} className="min-h-11 border-white/10 bg-transparent text-white">{date ? `Move to ${dayLabel(date, today)}` : "Pick a day"}</Button>}
    <div className="plan-preview-body">{workout?.coachNotes && <p className="coach-cue"><strong>Session coach cue</strong>{workout.coachNotes}</p>}{workout?.hyrox ? <section className="plan-preview-block"><h3>HYROX simulation</h3><p className="text-sm text-white/65">{workout.hyrox.segments.length} segments</p><ol>{workout.hyrox.segments.map((segment, index) => <li key={segment.id}><span>{index + 1}</span><strong>{segment.name}{segment.distanceM ? ` · ${segment.distanceM} m` : ""}{segment.reps ? ` · ${segment.reps} reps` : ""}</strong></li>)}</ol></section> : null}{workout && <PreviewRows workout={workout} iconStyle={iconStyle} />}{workout?.notes && <p className="text-sm text-white/65">{workout.notes}</p>}</div>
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
      {workout?.isTemplate && onQueueTemplate && <Button variant="outline" aria-label="Queue for Today" onClick={() => { onClose(); onQueueTemplate(workout.id); }}><Plus /> Add to Today</Button>}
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
