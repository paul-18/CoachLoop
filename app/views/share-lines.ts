import { effortLines } from "../domain/activity-logging";
import { hasCompletedActivityWork, isRecordedWorkingSet, hasTrainingEvidence } from "../domain/completion";
import { setsLine } from "../domain/copy-sets";
import { isCrossfit, wodHeading, wodOf } from "../domain/crossfit";
import { hyroxTime } from "../domain/hyrox";
import { workoutPersonalRecords } from "../domain/personal-records";
import type { TrainingState, WorkoutSession } from "../domain/training-types";
import { workoutDisplayTitle } from "../domain/progress-trends";
import { historyLine } from "./shared";

export type ShareLine = { name: string; detail: string; pr: boolean };
export type WholeWorkout = { title: string; date: string; summary: string; lines: ShareLine[] };

/** Everything that was done, in the order it was done. Skipped and unfinished work is left out. Null when nothing was. */
export function wholeWorkout(state: TrainingState, workout: WorkoutSession): WholeWorkout | null {
  if (workout.status !== "completed" || !hasTrainingEvidence(workout)) return null;
  const records = workoutPersonalRecords(state, workout);
  const lines: ShareLine[] = [];
  if (workout.hyrox) {
    for (const segment of workout.hyrox.segments) if (segment.splitMs !== null) lines.push({ name: segment.name, detail: hyroxTime(segment.splitMs), pr: false });
  } else for (const block of workout.blockOrder) {
    if (block.type === "exercise") {
      const exercise = workout.exercises.find((item) => item.id === block.id);
      const sets = exercise?.sets.filter(isRecordedWorkingSet) ?? [];
      if (exercise && sets.length) lines.push({ name: exercise.name, detail: setsLine(sets), pr: sets.some((set) => records.has(set.id)) });
    } else {
      const activity = workout.cardio.find((item) => item.id === block.id);
      if (!activity || activity.skipped || !hasCompletedActivityWork(activity)) continue;
      const wod = isCrossfit(activity) ? wodOf(activity) : null;
      const efforts = (activity.efforts ?? []).filter((effort) => effort.completed);
      const result = efforts.length ? effortLines(efforts, activity.effortLoadUnit ?? "lb").join(" · ") : historyLine({ ...workout, exercises: [], cardio: [activity] });
      lines.push({ name: activity.name, detail: result, pr: false });
      if (wod) lines.push({ name: wodHeading(wod), detail: wod.moves.join(" · "), pr: false });
    }
  }
  return lines.length ? { title: workoutDisplayTitle(workout), date: workout.date, summary: historyLine(workout), lines } : null;
}
