import { useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, ClipboardList, Plus } from "lucide-react";
import type { CardioEntry, CustomExerciseEntry, TrainingState } from "../domain/training-types";
import { FIRST_WORKOUTS, type FirstWorkout } from "../domain/first-workouts";
import { exampleFitlog } from "../interchange/fitlog";
import { AddActivityDialog } from "./add-activity";
import { ExerciseThumb } from "./exercise-thumb";
import type { MainView } from "./shared";
import { welcomePending } from "./starter-plan";

export const sampleWorkout = exampleFitlog;

export { welcomePending };

function freshLog(state: TrainingState) {
  return welcomePending(state);
}

export function FirstSteps({ state, view, onBlank, onRestore, onDemo, onImport, onStartWorkout, onOwnWorkout, onActivity, onHyrox, onOwn, onSaveOwn }: {
  onOwn?: (entry: CustomExerciseEntry) => void;
  onSaveOwn?: (entry: CustomExerciseEntry) => void;
  state: TrainingState;
  view: MainView;
  onBlank?: () => void;
  onRestore?: () => void;
  onDemo?: () => void;
  onImport?: () => void;
  onStartWorkout?: (plan: FirstWorkout) => void;
  onOwnWorkout?: () => void;
  onActivity?: (type: CardioEntry["activityType"], crossfit?: boolean) => void;
  onHyrox?: () => void;
}) {
  const [lifting, setLifting] = useState(false);
  const [activityOpen, setActivityOpen] = useState(false);
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => { if (lifting) heading.current?.focus(); }, [lifting]);
  if (view === "settings" || state.workouts.some(workout => workout.status === "completed")) return null;
  if (!freshLog(state)) {
    if (view === "today" || view === "coach") return null;
    const note = view === "history"
      ? "Finished workouts are listed here. A plan stays on Today until you complete it."
      : "Charts use sets you mark complete.";
    return <p className="first-steps-elsewhere">{note}</p>;
  }
  if (view !== "today") return <p className="first-steps-elsewhere">Choose how to start on Today.</p>;
  const iconStyle = state.settings.exerciseIconStyle ?? "light";
  if (lifting) {
    const [first, ...others] = FIRST_WORKOUTS;
    return <section className="start-screen" aria-label="Pick a first workout">
      <button type="button" className="settings-back" onClick={() => setLifting(false)}><ChevronLeft aria-hidden="true" />Back</button>
      <h1 ref={heading} tabIndex={-1}>Pick a first workout</h1>
      <p>Each has three exercises. You can swap any of them.</p>
      <div className="start-card">
        <h2>{first!.name}</h2><p>{first!.note}</p>
        <div className="start-thumbs">{first!.exercises.map(item => <ExerciseThumb key={item.slug} name={item.name} svg={item.slug} size={64} iconStyle={iconStyle} />)}</div>
        <button type="button" className="start-main" aria-label={`Start ${first!.name}`} onClick={() => onStartWorkout?.(first!)}>Start</button>
      </div>
      <div className="start-list">{others.map(plan => <StartRow key={plan.id} art={plan.exercises[0]!.slug} iconStyle={iconStyle} title={plan.name} note={plan.note} onClick={() => onStartWorkout?.(plan)} />)}</div>
      <button type="button" className="start-second" onClick={onOwnWorkout}><Plus aria-hidden="true" /> Choose my own</button>
    </section>;
  }
  return <section className="start-screen" aria-label="Welcome">
    <h1>What are you doing today?</h1>
    <p>Pick one. You can change everything later.</p>
    <div className="start-list">
      <StartRow art="bench-press" iconStyle={iconStyle} title="Lifting" note="Pick exercises, type weight and reps" onClick={() => setLifting(true)} />
      <StartRow art="running" iconStyle={iconStyle} title="Run, bike or sport" note="Just time and distance" onClick={() => setActivityOpen(true)} />
      <StartRow title="I have a plan" note="Paste one from a chat or a coach" onClick={onImport} />
    </div>
    <button type="button" className="start-second" onClick={onDemo}>See an example log</button>
    <div className="start-links">
      <button type="button" onClick={onRestore}>Restore a backup</button>
      <button type="button" onClick={onBlank}>Skip for now</button>
    </div>
    <p className="start-foot">No account. Everything stays on this device.</p>
    <AddActivityDialog open={activityOpen} onOpenChange={setActivityOpen} workouts={state.workouts} iconStyle={iconStyle} onChoose={(type, crossfit) => onActivity?.(type, crossfit)} custom={state.customExercises} onChooseOwn={onOwn} onSaveOwn={onSaveOwn} onHyrox={onHyrox} />
  </section>;
}

function StartRow({ art, iconStyle, title, note, onClick }: { art?: string; iconStyle?: "light" | "dark"; title: string; note: string; onClick?: () => void }) {
  return <button type="button" className="start-row" onClick={onClick}>
    {art ? <ExerciseThumb name={title} svg={art} size={56} iconStyle={iconStyle} /> : <span className="start-row-icon" aria-hidden="true"><ClipboardList /></span>}
    <span><strong>{title}</strong><small>{note}</small></span>
    <ChevronRight aria-hidden="true" />
  </button>;
}
