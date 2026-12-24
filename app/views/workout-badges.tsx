"use client";

import { ChevronDown } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { workoutLiftingVolume } from "../domain/training-metrics";
import type { Unit, WorkoutSession } from "../domain/training-types";

export function CoachCue({ text, label = "Coach cue" }: { text: string; label?: string }) {
  const [expanded, setExpanded] = useState(false);
  const [fits, setFits] = useState(false);
  const textRef = useRef<HTMLSpanElement>(null);
  // Offer More only when some of the cue is hidden. Measured closed, because an open cue always fits.
  useEffect(() => {
    const element = textRef.current;
    if (!element || expanded || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(() => setFits(element.scrollWidth <= element.clientWidth && !element.textContent?.includes("\n")));
    observer.observe(element);
    return () => observer.disconnect();
  }, [expanded, text]);
  return <div className={`coach-cue compact-coach-cue ${expanded ? "expanded" : ""}`}>
    <strong>{label}</strong><span ref={textRef}>{text}</span>
    {(expanded || !fits) && <button type="button" aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>{expanded ? "Less" : "More"}</button>}
  </div>;
}

export function WorkoutVolume({ workout, unit }: { workout: WorkoutSession; unit: Unit }) {
  const totals = workoutLiftingVolume(workout, unit);
  if (!workout.exercises.length) return null;
  return <details className="workout-volume"><summary><span>Lifting volume </span><strong>{totals.volume.toLocaleString(undefined, { maximumFractionDigits: 1 })} {unit} × reps</strong><ChevronDown size={16} /></summary><p>Completed working sets: load × reps. Per-hand loads count both hands and per-side reps count both sides; weighted bodyweight exercises count added load only. Warm-ups and bodyweight-only sets are excluded. {totals.countedSets} sets counted{totals.excludedSets ? `; ${totals.excludedSets} other completed working sets excluded (bodyweight, timed, missing load, or unclear reps)` : ""}. Compare similar workouts, rather than treating this as an overall effort score.</p></details>;
}
