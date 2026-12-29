import type { CardioEntry, TrainingState } from "../domain/training-types";
import { formatMeasure, hasCompletedActivityWork, performedActivityMeasure, roundsText, setDisplayNumbers } from "../domain/completion";
import { segmentCountLabel } from "../domain/activity-segments";
import { HYROX_DIVISIONS, hyroxTime, hyroxChanged, hyroxTotal } from "../domain/hyrox";
import { csvSetEffort, toCsv } from "./csv-export";
/** Every interval done is a finished activity, even if the activity itself was never ticked. */
const allSegmentsDone = (activity: CardioEntry) =>
  Boolean(activity.segments?.length) && activity.segments!.every((segment) => segment.status === "completed" || segment.status === "modified");

export function trainingCsvRows(state: TrainingState): string[][] {
  const rows = [["date", "workout", "record_status", "type", "exercise_or_activity", "set", "load_type", "weight_mode", "planned_weight", "actual_weight", "unit", "planned_reps", "actual_reps", "completed_as_planned", "rpe_or_effort", "duration_min", "distance_km", "ruck_load", "average_hr", "elevation_m", "pace", "notes", "skip_reason", "efforts", "warmup", "hyrox_division", "hyrox_total_time", "speed_kmh", "coach_cues", "set_tags"]];
  const row = (values: Record<string, string>) => rows.push(rows[0].map(key => values[key] ?? ""));
  for (const w of state.workouts) {
    if (w.status === "skipped") { row({ date: w.date, workout: w.name, record_status: "skipped", notes: w.notes, skip_reason: w.skipReason, coach_cues: w.coachNotes ?? "" }); }
    else if (w.status !== "completed") continue;
    const hyroxDivision = w.hyrox ? HYROX_DIVISIONS[w.hyrox.division] : "";
    // A skipped race was not done; its own "skipped" row above says so.
    if (w.hyrox && w.status === "completed") {
      const totalMs = hyroxTotal(w.hyrox);
      const hyroxMeta = [
        hyroxDivision,
        w.hyrox.setupLabel,
        w.hyrox.focused ? "Focused practice" : "",
        w.hyrox.paused ? "Pauses excluded" : "",
        hyroxChanged(w.hyrox) ? "Modified setup" : "",
        w.notes,
      ].filter(Boolean).join(" · ");
      row({
        date: w.date,
        workout: w.name,
        record_status: w.hyrox.endedEarly ? "partial" : "completed",
        type: "hyrox",
        exercise_or_activity: w.name,
        duration_min: "",
        notes: hyroxMeta,
        efforts: `${w.hyrox.segments.filter(s => s.splitMs !== null).length}/${w.hyrox.segments.length} segments`,
        hyrox_division: hyroxDivision,
        hyrox_total_time: hyroxTime(totalMs),
        coach_cues: w.coachNotes ?? "",
      });
    }
    w.exercises.forEach(e => { const numbers = setDisplayNumbers(e.sets); e.sets.forEach((s, i) => row({ date: w.date, workout: w.name, record_status: s.skipped || (w.status === "skipped" && !s.completed) ? "skipped" : s.completed ? "completed" : "incomplete", type: "strength", exercise_or_activity: e.name, set: numbers[i]?.short ?? String(i + 1), load_type: s.loadType, weight_mode: s.weightMode, planned_weight: s.plannedWeight?.toString() ?? "", actual_weight: s.actualWeight?.toString() ?? "", unit: s.unit, planned_reps: s.plannedReps, actual_reps: s.actualReps, completed_as_planned: String(s.completedAsPlanned), rpe_or_effort: csvSetEffort(s), notes: [w.notes, e.notes, s.notes].filter(Boolean).join(" · "), warmup: String(s.warmup), coach_cues: [w.coachNotes, e.coachNotes].filter(Boolean).join(" · "), set_tags: [s.failure ? "failure" : "", s.dropSet ? "drop" : ""].filter(Boolean).join("; "), skip_reason: w.status === "skipped" ? w.skipReason : "" })); });
    w.cardio.forEach(c => {
      const hasEvidence = hasCompletedActivityWork(c);
      const measure = hasEvidence ? performedActivityMeasure(c) : null;
      row({
        date: w.date, workout: w.name,
        record_status: c.skipped || (w.status === "skipped" && !hasEvidence) ? "skipped" : c.completed || allSegmentsDone(c) ? "completed" : hasEvidence ? "partial" : "incomplete",
        type: c.activityType, exercise_or_activity: c.name,
        completed_as_planned: String(c.completedAsPlanned && hasEvidence),
        rpe_or_effort: hasEvidence ? c.effort : "",
        duration_min: measure?.minutes !== null && measure?.minutes !== undefined ? formatMeasure(measure.minutes) : measure?.minutesIncomplete ? "Not fully recorded" : "",
        distance_km: measure?.distanceKm !== null && measure?.distanceKm !== undefined ? formatMeasure(measure.distanceKm) : measure?.distanceIncomplete ? "Not fully recorded" : "",
        ruck_load: hasEvidence && c.activityType === "ruck" && c.ruckLoad !== null ? `${c.ruckLoad} ${c.ruckLoadUnit}` : "",
        average_hr: hasEvidence ? c.averageHr?.toString() ?? "" : "",
        elevation_m: hasEvidence ? c.elevationM?.toString() ?? "" : "",
        pace: hasEvidence ? c.pace : "",
        speed_kmh: hasEvidence && c.speedKmh != null ? c.speedKmh.toString() : "",
        notes: [w.notes, c.notes].filter(Boolean).join(" · "),
        efforts: hasEvidence ? ((c.efforts ?? []).length ? (c.efforts ?? []).map((e, i) => `${i + 1}: ${e.completed ? "done" : "not done"}${e.completed && e.actualDistanceM !== null ? ` ${e.actualDistanceM} m` : ""}${e.completed && e.actualLoad !== null ? ` ${e.actualLoad} ${c.effortLoadUnit ?? "lb"}` : ""}${e.completed && e.actualLevel != null ? ` level ${e.actualLevel}` : ""}${e.completed && e.actualDurationSec !== null ? ` ${e.actualDurationSec} sec` : ""}`).join("; ") : c.segments?.length ? segmentCountLabel(c.segments) : roundsText(c)) : "",
        hyrox_division: hyroxDivision,
        skip_reason: w.status === "skipped" ? w.skipReason : "",
        coach_cues: [w.coachNotes, c.coachNotes].filter(Boolean).join(" · "),
      });
    });
  }
  return rows;
}
export const exportTrainingCsv = (state: TrainingState) => toCsv(trainingCsvRows(state));
