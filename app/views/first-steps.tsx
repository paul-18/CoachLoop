import type { TrainingState } from "../domain/training-types";
import { exampleFitlog } from "../interchange/fitlog";
import { Button } from "@/components/ui/button";
import type { MainView } from "./shared";

export const sampleWorkout = exampleFitlog;

export function welcomePending(state: TrainingState) {
  return !state.settings.welcomeChoice && !state.workouts.length && !state.goals.some(goal => goal.trim()) && !state.coachProfile.trim();
}

function freshLog(state: TrainingState) {
  return welcomePending(state);
}

export function FirstSteps({ state, view, onBlank, onRestore, onDemo }: {
  state: TrainingState;
  view: MainView;
  onSetup?: (section: "coach-profile" | "training-goals" | "backup") => void;
  onCoach?: () => void;
  onSample?: () => void;
  onImport?: () => void;
  onStarter?: () => void;
  onBlank?: () => void;
  onRestore?: () => void;
  onDemo?: () => void;
}) {
  if (view === "settings" || state.workouts.some(workout => workout.status === "completed")) return null;
  if (!freshLog(state)) {
    if (view === "today" || view === "coach") return null;
    const note = view === "history"
      ? "Finished workouts are listed here. A plan stays on Today until you complete it."
      : "Charts use sets you mark complete.";
    return <p className="first-steps-elsewhere">{note}</p>;
  }
  if (view !== "today") return <p className="first-steps-elsewhere">Choose how to start on Today.</p>;
  return <section className="first-steps" aria-label="Welcome">
    <p className="text-xl font-black tracking-[-0.03em] text-white">Welcome to Coach Loop.</p>
    <p>Coach Loop is a private workout log stored on this device — no AI inside the app, no account. Log sessions on Today, or copy a brief into your AI chat and paste its FITLOG reply here. Nothing is saved until you finish.</p>
    <div className="first-steps-actions">
      <Button className="min-h-11" onClick={onBlank}>Start blank</Button>
      <Button variant="outline" className="min-h-11" onClick={onDemo}>Explore sample log</Button>
    </div>
    <Button variant="ghost" className="first-steps-restore min-h-11" onClick={onRestore}>Restore backup</Button>
  </section>;
}
