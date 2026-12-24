"use client";
import { useEffect, useRef, useState } from "react";
import { ArrowDown, ArrowUp, Plus, Trash2, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { uid, type TrainingState } from "../domain/training-types";
import { validMeasurementDate } from "../domain/training-workflow";
import { GoalList, movedGoal } from "./goal-list";
import { GoalExamples, goalsAreStarter } from "./goal-examples";
import type { SetTrainingState } from "./settings-parts";
import { formatDate } from "./shared";
import { TextEditorDialog } from "./text-editor-dialog";

export function SettingsGoals({ state, setState, today, demoActive, startAdding }: { state: TrainingState; setState: SetTrainingState; today: string; demoActive: boolean; startAdding: boolean }) {
  const [textEdit, setTextEdit] = useState<{ index?: number; value: string } | null>(() => startAdding ? { value: "" } : null);
  const demoActiveRef = useRef(demoActive);
  useEffect(() => { demoActiveRef.current = demoActive; }, [demoActive]);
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
  const updateGoals = (update: (goals: string[]) => string[]) =>
    setState((current) => ({ ...current, goals: update(current.goals), goalsUpdatedAt: new Date().toISOString() }));
  const removeGoal = (goal: string, index: number) => {
    updateGoals((goals) => goals.filter((item, position) => position !== index || item !== goal));
    const toastId = toast("Goal removed", { action: { label: "Undo", onClick: () => {
      toast.dismiss(toastId);
      updateGoals((goals) => goals.includes(goal) || goals.length >= 200 ? goals : [...goals.slice(0, index), goal, ...goals.slice(index)]);
    } } });
  };
  return <>
      <section id="training-goals" className="settings-panel">
        <h2 className="settings-page-title">Training goals</h2>
        {goalsAreStarter(state.goals, state.settings.defaultUnit) && <p className="mb-2 text-sm text-white/60">These are starter goals. Change them anytime.</p>}
        <p className="mb-3 text-sm leading-6 text-white/55">Most important first. Tap one to change it, or drag it to reorder.</p>
        <div className="space-y-2">
          <GoalList goals={state.goals} onOpen={(index) => setTextEdit({ index, value: state.goals[index]! })} onMove={(from, to) => updateGoals((goals) => movedGoal(goals, from, to))} />
          {!state.goals.length && <p className="text-sm text-white/60">No goals yet.</p>}
          <Button variant="outline" disabled={state.goals.length >= 200} onClick={() => setTextEdit({ value: "" })}><Plus /> Add goal</Button>
          {state.goals.length >= 200 && <p className="text-xs text-amber-200/80">Goal limit reached (200 max).</p>}
          <GoalExamples unit={state.settings.defaultUnit} onChoose={(value) => { if (state.goals.length >= 200) { toast.error("Goal limit reached (200 max)."); return; } setTextEdit({ value }); }} />
        </div>
      </section>
      <section className="settings-panel">
        <div className="space-y-6">
          <div className="min-w-0">
            <h2 className="settings-page-title">Upcoming events</h2>
            <div className="space-y-2">{upcomingEvents.map((entry) => <div key={entry.id} className="flex min-w-0 items-center justify-between gap-3 rounded-xl border border-white/8 bg-black/15 px-3 py-2"><p className="min-w-0 break-words text-sm text-white/75"><strong>{formatDate(entry.date)}</strong> · {entry.label}</p><Button variant="ghost" size="icon-sm" aria-label={`Remove ${entry.label}`} onClick={() => { const wasDemo = demoActiveRef.current; const deletedAt = new Date().toISOString(); setState((current) => ({ ...current, scheduleContext: { ...current.scheduleContext, events: current.scheduleContext.events.map((item) => item.id === entry.id ? { ...item, updatedAt: deletedAt, deletedAt } : item) } })); const toastId = toast(`Removed "${entry.label}"`, { action: { label: "Undo", onClick: () => { toast.dismiss(toastId); if (demoActiveRef.current !== wasDemo) return; setState((current) => ({ ...current, scheduleContext: { ...current.scheduleContext, events: current.scheduleContext.events.map((item) => item.id === entry.id ? { ...item, deletedAt: undefined, updatedAt: new Date().toISOString() } : item) } })); } } }); }}><X /></Button></div>)}
              {upcomingEvents.length === 0 && <p className="text-sm text-white/50">No upcoming events.</p>}
            </div>
            {archivedEvents.length > 0 && <details className="mt-3 rounded-xl border border-white/8 bg-black/10 p-3">
              <summary className="min-h-11 cursor-pointer text-sm font-semibold text-white/65">Past events · {archivedEvents.length}</summary>
              <div className="mt-2 space-y-2">{archivedEvents.map((entry) => <div key={entry.id} className="flex min-w-0 items-center justify-between gap-3 rounded-xl border border-white/8 bg-black/15 px-3 py-2"><p className="min-w-0 break-words text-sm text-white/55"><strong>{formatDate(entry.date)}</strong> · {entry.label}</p><Button variant="ghost" size="icon-sm" aria-label={`Remove ${entry.label}`} onClick={() => setState((current) => ({ ...current, scheduleContext: { ...current.scheduleContext, events: current.scheduleContext.events.map((item) => item.id === entry.id ? { ...item, updatedAt: new Date().toISOString(), deletedAt: new Date().toISOString() } : item) } }))}><X /></Button></div>)}</div>
            </details>}
            <div className="schedule-form-grid mt-2 grid gap-2 sm:grid-cols-[minmax(145px,0.7fr)_minmax(0,1fr)_auto]"><Input type="date" aria-label="Event date" value={scheduleDate} onChange={(event) => setScheduleDate(event.target.value)} className="border-white/8 bg-black/15" /><Input aria-label="Event name" value={scheduleLabel} onChange={(event) => setScheduleLabel(event.target.value)} placeholder="Morning ruck, race, FORCE test…" className="border-white/8 bg-black/15" /><Button onClick={() => { if (!scheduleLabel.trim() || !validMeasurementDate(scheduleDate)) { toast.error("Enter an event name and valid date"); return; } setState((current) => ({ ...current, scheduleContext: { ...current.scheduleContext, events: [...current.scheduleContext.events, { id: uid("event"), date: scheduleDate, label: scheduleLabel.trim(), updatedAt: new Date().toISOString() }].sort((a, b) => a.date.localeCompare(b.date)) } })); setScheduleLabel(""); }} className="bg-white/8 text-white"><Plus /> Add</Button></div>
          </div>
          <div className="min-w-0">
            <h2 className="settings-page-title">Trips, camps and time off</h2>
            <div className="space-y-2">{currentAndUpcomingPhases.map((phase) => <div key={phase.id} className="flex min-w-0 items-center justify-between gap-3 rounded-xl border border-white/8 bg-black/15 px-3 py-2"><p className="min-w-0 break-words text-sm text-white/75"><strong>{phase.label}</strong> · {formatDate(phase.start)} to {formatDate(phase.end)}</p><Button variant="ghost" size="icon-sm" aria-label={`Remove ${phase.label}`} onClick={() => { const wasDemo = demoActiveRef.current; const deletedAt = new Date().toISOString(); setState((current) => ({ ...current, scheduleContext: { ...current.scheduleContext, phases: current.scheduleContext.phases.map((item) => item.id === phase.id ? { ...item, updatedAt: deletedAt, deletedAt } : item) } })); const toastId = toast(`Removed "${phase.label}"`, { action: { label: "Undo", onClick: () => { toast.dismiss(toastId); if (demoActiveRef.current !== wasDemo) return; setState((current) => ({ ...current, scheduleContext: { ...current.scheduleContext, phases: current.scheduleContext.phases.map((item) => item.id === phase.id ? { ...item, deletedAt: undefined, updatedAt: new Date().toISOString() } : item) } })); } } }); }}><X /></Button></div>)}
              {currentAndUpcomingPhases.length === 0 && <p className="text-sm text-white/50">Nothing planned.</p>}
            </div>
            {archivedPhases.length > 0 && <details className="mt-3 rounded-xl border border-white/8 bg-black/10 p-3">
              <summary className="min-h-11 cursor-pointer text-sm font-semibold text-white/65">Past periods · {archivedPhases.length}</summary>
              <div className="mt-2 space-y-2">{archivedPhases.map((phase) => <div key={phase.id} className="flex min-w-0 items-center justify-between gap-3 rounded-xl border border-white/8 bg-black/15 px-3 py-2"><p className="min-w-0 break-words text-sm text-white/55"><strong>{phase.label}</strong> · {formatDate(phase.start)} to {formatDate(phase.end)}</p><Button variant="ghost" size="icon-sm" aria-label={`Remove ${phase.label}`} onClick={() => setState((current) => ({ ...current, scheduleContext: { ...current.scheduleContext, phases: current.scheduleContext.phases.map((item) => item.id === phase.id ? { ...item, updatedAt: new Date().toISOString(), deletedAt: new Date().toISOString() } : item) } }))}><X /></Button></div>)}</div>
            </details>}
            <div className="schedule-form-grid periods mt-2 grid gap-2 sm:grid-cols-[minmax(130px,0.7fr)_minmax(130px,0.7fr)_minmax(0,1fr)_auto]"><Input type="date" aria-label="Period start" value={phaseStart} onChange={(event) => setPhaseStart(event.target.value)} className="border-white/8 bg-black/15" /><Input type="date" aria-label="Period end" value={phaseEnd} onChange={(event) => setPhaseEnd(event.target.value)} className="border-white/8 bg-black/15" /><Input aria-label="Period name" value={phaseLabel} onChange={(event) => setPhaseLabel(event.target.value)} placeholder="Trip, field exercise, time off…" className="border-white/8 bg-black/15" /><Button onClick={() => { if (!phaseLabel.trim() || !validMeasurementDate(phaseStart) || !validMeasurementDate(phaseEnd) || phaseEnd < phaseStart) { toast.error("Enter a name and valid start and end dates"); return; } setState((current) => ({ ...current, scheduleContext: { ...current.scheduleContext, phases: [...current.scheduleContext.phases, { id: uid("phase"), start: phaseStart, end: phaseEnd, label: phaseLabel.trim(), updatedAt: new Date().toISOString() }].sort((a, b) => a.start.localeCompare(b.start)) } })); setPhaseLabel(""); }} className="bg-white/8 text-white"><Plus /> Add</Button></div>
          </div>
          <p className="text-xs leading-5 text-white/60">Events and active or upcoming periods appear on your Training calendar and in coach context through their end date.</p>
        </div>
      </section>
      {textEdit && <TextEditorDialog compact title={textEdit.index === undefined ? "Add training goal" : "Edit training goal"} description="One short goal, such as a lift, a race or a habit." value={textEdit.value} allowEmpty={false} onChange={(value) => setTextEdit((current) => current ? { ...current, value } : current)} onClose={() => setTextEdit(null)} extra={textEdit.index !== undefined && (() => {
        const index = textEdit.index!;
        const shift = (to: number) => { updateGoals((goals) => movedGoal(goals, index, to)); setTextEdit((current) => current ? { ...current, index: to } : current); };
        return <div className="goal-actions">
          <Button type="button" variant="outline" disabled={index === 0} aria-label={`Move goal ${index + 1} up`} onClick={() => shift(index - 1)}><ArrowUp /> Up</Button>
          <Button type="button" variant="outline" disabled={index === state.goals.length - 1} aria-label={`Move goal ${index + 1} down`} onClick={() => shift(index + 1)}><ArrowDown /> Down</Button>
          <Button type="button" variant="ghost" className="ml-auto text-red-300" aria-label={`Remove goal ${index + 1}`} onClick={() => { const goal = state.goals[index]; setTextEdit(null); if (goal !== undefined) removeGoal(goal, index); }}><Trash2 /> Remove</Button>
        </div>;
      })()} onSave={() => {
        const { index, value } = textEdit;
        if (index === undefined) updateGoals((goals) => [...goals, value.trim()]);
        else updateGoals((goals) => goals.map((goal, position) => position === index ? value.trim() : goal));
        setTextEdit(null);
      }} />}
  </>;
}
