import { effortLines } from "../domain/activity-logging";
import { hasCompletedActivityWork, formatMeasure, hasDoneWork, minutesText, performedDistance, performedDuration, performedReps, roundsScore } from "../domain/completion";
import { setsLine } from "../domain/copy-sets";
import { isCrossfit, wodHeading, wodOf } from "../domain/crossfit";
import { hyroxTime, hyroxShownSplits } from "../domain/hyrox";
import { workoutPersonalRecords } from "../domain/personal-records";
import type { TrainingState, WorkoutSession } from "../domain/training-types";
import { workoutDisplayTitle } from "../domain/progress-trends";
import { historyLine } from "./shared";

export type ShareLine = { name: string; detail: string; pr: boolean; /** Belongs to the line above, so it has no number of its own. */ part?: boolean };
export type WholeWorkout = { title: string; date: string; summary: string; lines: ShareLine[]; /** Big numbers for a workout that is one activity. */ stats: Array<{ label: string; value: string }> };

/** Everything that was done, in the order it was done. Skipped and unfinished work is left out. Null when nothing was. */
export function wholeWorkout(state: TrainingState, workout: WorkoutSession): WholeWorkout | null {
  if (workout.status !== "completed" || !hasDoneWork(workout)) return null;
  const records = workoutPersonalRecords(state, workout);
  const lines: ShareLine[] = [];
  if (workout.hyrox) {
    const shown = hyroxShownSplits(workout.hyrox);
    workout.hyrox.segments.forEach((segment, index) => { const time = shown[index]; if (time !== null) lines.push({ name: segment.name, detail: hyroxTime(time), pr: false }); });
  } else for (const block of workout.blockOrder) {
    if (block.type === "exercise") {
      const exercise = workout.exercises.find((item) => item.id === block.id);
      const sets = exercise?.sets.filter((set) => set.completed && !set.skipped && !set.warmup && performedReps(set).trim()) ?? [];
      if (exercise && sets.length) lines.push({ name: exercise.name, detail: setsLine(sets), pr: sets.some((set) => records.has(set.id)) });
    } else {
      const activity = workout.cardio.find((item) => item.id === block.id);
      if (!activity || activity.skipped || !hasCompletedActivityWork(activity)) continue;
      const wod = isCrossfit(activity) ? wodOf(activity) : null;
      const efforts = (activity.efforts ?? []).filter((effort) => effort.completed);
      const result = efforts.length ? effortLines(efforts, activity.effortLoadUnit ?? "lb").join(" · ") : activity.tickOnly ? "Done" : historyLine({ ...workout, exercises: [], cardio: [activity] });
      lines.push({ name: activity.name, detail: result, pr: false });
      if (wod) lines.push({ name: wodHeading(wod), detail: wod.moves.join(" · "), pr: false, part: true });
    }
  }
  const only = !workout.hyrox && lines.length <= 2 && workout.cardio.length === 1 && !workout.exercises.some((exercise) => exercise.sets.some((set) => set.completed && !set.skipped)) ? workout.cardio[0]! : null;
  const km = only ? performedDistance(only) ?? 0 : 0, minutes = only ? performedDuration(only) ?? 0 : 0, score = only && !only.segments?.length ? roundsScore(only) : "";
  const stats = [
    ...(km > 0 ? [{ label: "Distance", value: km < 1 ? `${Math.round(km * 1000)} m` : `${formatMeasure(km)} km` }] : []),
    ...(score ? [{ label: "Score", value: score }] : []),
    ...(minutes > 0 ? [{ label: "Time", value: minutesText(minutes) }] : []),
  ];
  return lines.length ? { title: workoutDisplayTitle(workout), date: workout.date, summary: historyLine(workout), lines, stats } : null;
}
