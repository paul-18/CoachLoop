"use client";
import { useEffect, useState } from "react";
import { Play } from "lucide-react";
import { nextOpenBlock } from "../domain/completion";
import { setTargetText } from "../domain/plan-lines";
import type { WorkoutSession } from "../domain/training-types";
import { readRestDeadline } from "../pwa/rest-notice";
import { setDisplayNumbers } from "../domain/completion";

/** Counts down a rest that is still running. Reads the clock, so it is right again after the phone was locked. */
function RestLeft({ workoutId }: { workoutId: string }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);
  const deadline = readRestDeadline(workoutId);
  const left = deadline ? Math.ceil((deadline - now) / 1000) : 0;
  if (left <= 0) return null;
  return <span className="active-next-line"><span>Rest</span><b>{Math.floor(left / 60)}:{String(left % 60).padStart(2, "0")}</b></span>;
}

export function ActiveWorkoutCard({ workout, progress, leftRunning, demo, onResume }: {
  workout: WorkoutSession;
  progress: { done: number; total: number; percent: number } | null;
  leftRunning: string | null;
  demo: boolean;
  onResume: () => void;
}) {
  const block = nextOpenBlock(workout);
  const sets = block?.type === "exercise" ? block.exercise.sets : [];
  const at = sets.findIndex((set) => !set.completed && !set.skipped);
  const set = sets[at];
  const working = sets.filter((item) => !item.warmup).length;
  const setLabel = set ? set.warmup ? "Warm-up" : `${setDisplayNumbers(sets)[at]?.label ?? `Set ${at + 1}`} of ${working}` : "";
  const name = block?.type === "exercise" ? block.exercise.name : block?.activity.name;
  return (
    <button type="button" onClick={onResume} className="active-workout-card">
      <span className="today-hero-label"><span className="pulse-dot" aria-hidden="true" />{leftRunning ? "Still going?" : "Workout in progress"}</span>
      <h2>{workout.name}</h2>
      <span className="today-hero-meta">{[leftRunning, progress && progress.total > 0 ? `${progress.done}/${progress.total} done` : "", name ? "" : "All logged items complete"].filter(Boolean).join(" · ")}</span>
      {name && <span className="active-next">
        <span className="active-next-line"><span>Next</span><b>{name}</b></span>
        {set && <span className="active-next-line"><span>{setLabel}</span><b>{setTargetText(set)}</b></span>}
        {!demo && !leftRunning && <RestLeft workoutId={workout.id} />}
      </span>}
      {progress && progress.total > 0 && <span className="active-progress-track" aria-hidden="true"><span className="active-progress-fill" style={{ width: `${progress.percent}%` }} /></span>}
      <span className="today-main-button"><Play aria-hidden="true" /> {leftRunning ? "Open to finish or discard" : "Resume"}</span>
    </button>
  );
}
