"use client";
import { UNDO_MS } from "../domain/undo-time";
import { useMemo, useState } from "react";
import { ArrowDown, ArrowUp, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { goalHint, goalProgress } from "../domain/goal-progress";
import type { TrainingState } from "../domain/training-types";
import { GoalList, movedGoal } from "./goal-list";
import { GoalExamples, goalsAreStarter } from "./goal-examples";
import type { SetTrainingState } from "./settings-parts";
import { BenchmarkSettings } from "./benchmark-settings";
import { SettingsDates } from "./settings-dates";
import { TextEditorDialog } from "./text-editor-dialog";

export function SettingsGoals({ state, setState, today, demoActive, startAdding }: { state: TrainingState; setState: SetTrainingState; today: string; demoActive: boolean; startAdding: boolean }) {
  const [textEdit, setTextEdit] = useState<{ index?: number; value: string } | null>(() => startAdding ? { value: "" } : null);
  const progress = useMemo(() => state.goals.map((goal) => goalProgress(goal, state, today) ?? goalHint(goal, state, today)), [state, today]);
  const updateGoals = (update: (goals: string[]) => string[]) =>
    setState((current) => ({ ...current, goals: update(current.goals), goalsUpdatedAt: new Date().toISOString() }));
  const removeGoal = (goal: string, index: number) => {
    updateGoals((goals) => goals.filter((item, position) => position !== index || item !== goal));
    const toastId = toast("Goal removed", { duration: UNDO_MS, action: { label: "Undo", onClick: () => {
      toast.dismiss(toastId);
      updateGoals((goals) => goals.includes(goal) || goals.length >= 200 ? goals : [...goals.slice(0, index), goal, ...goals.slice(index)]);
    } } });
  };
  return <>
      <section id="training-goals" className="settings-panel">
        <h2 className="settings-page-title">Goals</h2>
        {goalsAreStarter(state.goals, state.settings.defaultUnit) && <p className="mb-2 text-sm text-white/60">These are starter goals. Change them anytime.</p>}
        <p className="mb-3 text-sm leading-6 text-white/55">Most important first. Tap one to change it, or drag it to reorder.</p>
        <div className="space-y-2">
          <GoalList goals={state.goals} progress={progress} onOpen={(index) => setTextEdit({ index, value: state.goals[index]! })} onMove={(from, to) => updateGoals((goals) => movedGoal(goals, from, to))} />
          {!state.goals.length && <p className="text-sm text-white/60">No goals yet.</p>}
          <Button variant="outline" className="plain-add w-full" disabled={state.goals.length >= 200} onClick={() => setTextEdit({ value: "" })}><Plus /> Add a goal</Button>
          {state.goals.length >= 200 && <p className="text-xs text-amber-200/80">Goal limit reached (200 max).</p>}
          {!state.goals.length && <GoalExamples unit={state.settings.defaultUnit} onChoose={(value) => { if (state.goals.length >= 200) { toast.error("Goal limit reached (200 max)."); return; } setTextEdit({ value }); }} />}
        </div>
      </section>
      <SettingsDates state={state} setState={setState} today={today} demoActive={demoActive} />
      <BenchmarkSettings state={state} setState={setState} demoActive={demoActive} />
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
