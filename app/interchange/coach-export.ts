import { exactEffort, outOfTen } from "../domain/effort-scale";
import { effortRecorded, effortTargetText, setsWithEffortTarget } from "../domain/effort-target";
import { startLineBrief } from "../domain/start-line";
import { hadPlan } from "../domain/plan-review";
import { trainingWeekStreak } from "../domain/training-streak";
import { contextBriefLines, contextInWindow } from "../domain/training-context";
import { performedDuration, performedDistance, performedWeight, performedActivityMeasure, formatMeasure, hasCompletedActivityWork, hasTrainingEvidence, setDisplayNumbers, supersetLabels } from "../domain/completion";
import { normalizedBlockOrder } from "../domain/block-order";
import { selectedActiveWorkout } from "../domain/workout-transitions";
import { formatSegmentMeasure, hasSegmentPrescription, segmentCountLabel, segmentGroupProgress, segmentMeasure, segmentMismatch } from "../domain/activity-segments";
import { hyroxExport } from "../domain/hyrox";
import { fitlogV3Instructions, fitlogV3Reminder, ONE_COPY_BOX } from "./fitlog";
import { usesLevel } from "../domain/activity-logging";
import { describePerformedSet, formatLoad, formatPerformedSet, strengthRecords } from "../domain/training-metrics";
import { benchmarkAttempts, benchmarkDueDate } from "../domain/benchmarks";
import { DEFAULT_COACH_BRIEF_SECTIONS, localDate, timestampMs } from "../domain/training-types";
import { localDateDaysEarlier } from "../domain/training-insights";
import type {
  ActivityEffort,
  CoachOptions,
  TrainingSet,
  TrainingState,
  WorkoutSession,
} from "../domain/training-types";

/** The format paragraph of the coach profile. Copying this (Coach view button) is how an existing stored profile picks up the v110 format rules; the app never rewrites a stored profile. */
export const NEW_COACH_PROFILE_PARAGRAPH = `Be direct: recommend the next useful session from recent history and explain your reasoning briefly. When I ask for a workout, return exactly one importable FITLOG block and nothing else. For mixed run/walk sessions, include an explicit TYPE line, normally TYPE|run. Use INTERVALS|6 x (3 min run / 1 min walk) for SUMMARY-mode runs; use MODE|segments with REPEAT for segmented runs. Write mobility as MOVE|name|prescription, with prescriptions such as N x .../side or N x ... sec. Prescribe circuits as REPEAT rounds with labeled stations and kind rest for rests, and swim as REPEAT sets with distances in m. Write CrossFit, or a photo of a workout board, as TYPE|crossfit with one WOD line, such as WOD|20 min AMRAP: 5 pull-ups, 10 push-ups. Yoga, grappling, soccer, and water polo are post-session only: MODE|summary with DURATION and NOTES, never SEGMENT lines.`;

export const DEFAULT_COACH_PROFILE = `Act as my long-term strength, physique, running, and conditioning coach. Each time I check in, recommend one next session — there is no fixed weekly plan; you program day by day from what I actually did.

Base everything on the completed training history, goals, bodyweight entries, and schedule in each brief. Never assume a planned workout was completed. Treat skipped sessions as skipped, and keep planned and completed work clearly separate.

Account for accumulated load, recovery, sleep, injuries, travel, and anything else in the brief. Keep training challenging and productive — no junk volume.

${NEW_COACH_PROFILE_PARAGRAPH}`;
const plannedTags = (set: TrainingSet) => {
  const tags = [
    set.plannedDropSet || (!set.completed && set.dropSet) ? "drop set" : "",
    set.plannedFailure || (!set.completed && set.failure) ? "to failure" : "",
  ].filter(Boolean);
  return tags.length ? ` (${tags.join(", ")})` : "";
};
const plannedSetLine = (set: TrainingSet) => {
  const load = formatLoad(set.loadType, set.plannedWeight, set.unit, set.weightMode);
  const effort = set.plannedRpe
    ? ` @ target RPE ${set.plannedRpe}`
    : set.plannedRir
      ? ` @ target RIR ${set.plannedRir}`
      : "";
  return `${load} × ${set.plannedReps || "reps not set"}${effort}${set.warmup ? " (warm-up)" : ""}${plannedTags(set)}`;
};

/** What was typed in a set that was never ticked off. */
const typedSetText = (set: TrainingSet) => {
  if (set.skipped || (!set.actualReps.trim() && set.actualWeight === null)) return "";
  const load = set.actualWeight !== null || set.loadType === "bodyweight" ? formatLoad(set.loadType, set.actualWeight, set.unit, set.weightMode) : "";
  return `; typed but not ticked: ${[load, set.actualReps.trim() || "reps not typed"].filter(Boolean).join(" × ")}`;
};
const effortMeasures = (effort: ActivityEffort, unit: string, which: "actual" | "planned") => {
  const [distance, load, level, seconds] = which === "actual"
    ? [effort.actualDistanceM, effort.actualLoad, effort.actualLevel, effort.actualDurationSec]
    : [effort.plannedDistanceM, effort.plannedLoad, effort.plannedLevel, effort.plannedDurationSec];
  return [distance !== null ? `${distance} m` : "", load !== null ? `${load} ${unit}` : "", level != null ? `level ${level}` : "", seconds !== null ? `${seconds} sec` : ""].filter(Boolean).join(" · ");
};
const typedEffortText = (effort: ActivityEffort, unit: string) => {
  const typed = effortMeasures(effort, unit, "actual");
  return typed ? `; typed but not ticked: ${typed}` : "";
};
const totalsText = (minutes: number | null, kilometres: number | null) =>
  [minutes !== null ? `${formatMeasure(minutes)} min` : "", kilometres !== null ? `${formatMeasure(kilometres)} km` : ""].filter(Boolean).join(" · ");

/** One line for the exercise when some or all of its planned efforts are unknown. */
const effortLine = (sets: TrainingSet[]) => {
  const asked = setsWithEffortTarget(sets), known = asked.filter(effortRecorded).length;
  if (known === asked.length) return [];
  return [known ? `- Effort recorded on ${known} of ${asked.length} working sets` : `- Effort: NOT RECORDED (target ${effortTargetText(asked.at(-1)!)})`];
};
/** Said once above the training, so a missing effort is never read as a good one. */
const EFFORT_UNKNOWN = "Effort not recorded means unknown. Do not read it as on target, and do not raise a load because of it. Hold the load or ask me.";
const effortUnknownNote = (workouts: readonly WorkoutSession[]) =>
  workouts.some((workout) => workout.status !== "planned" && workout.exercises.some((exercise) => effortLine(exercise.sets).length)) ? EFFORT_UNKNOWN : "";

const compactSetLines = (sets: TrainingSet[], includePlanned: boolean, plannedWorkout: boolean, includeNotes: boolean, planWord: "planned" | "target") => {
  const numbers = setDisplayNumbers(sets);
  const entries = sets.map((set, index) => {
    let text: string;
    if (plannedWorkout) {
      text = `planned ${plannedSetLine(set)}`;
    } else if (!set.completed) {
      text = `${set.skipped ? "SKIPPED" : "NOT COMPLETED"} (${planWord} ${plannedSetLine(set)})${typedSetText(set)}`;
    } else {
      const effortTarget = set.warmup ? "" : effortTargetText(set);
      const performedBase = effortTarget ? describePerformedSet(set) : formatPerformedSet(set);
      const setModifiers = [set.dropSet ? "drop set" : "", set.failure ? "to failure" : ""].filter(Boolean);
      const performed = setModifiers.length ? `${performedBase} (${setModifiers.join(", ")})` : performedBase;
      const planned = plannedSetLine(set);
      const actualMatchesPlan = Boolean(set.failure) === Boolean(set.plannedFailure) && Boolean(set.dropSet) === Boolean(set.plannedDropSet) && (
        set.completedAsPlanned || (
          set.actualReps.trim() === set.plannedReps.trim()
          && set.actualWeight === set.plannedWeight
          && (!set.rpe || set.rpe === set.plannedRpe)
          && (!set.rir || set.rir === set.plannedRir)
        )
      );
      if (effortTarget) {
        // Ticking a set says the reps and the load were met. It says nothing about how hard it was.
        const loadKnown = set.loadType === "bodyweight" || set.loadType === "weighted" && performedWeight(set) !== null;
        const met = set.completedAsPlanned || (set.actualReps.trim() === set.plannedReps.trim() && set.actualWeight === set.plannedWeight);
        const sameWork = met && Boolean(set.failure) === Boolean(set.plannedFailure) && Boolean(set.dropSet) === Boolean(set.plannedDropSet);
        const effortTyped = Boolean(set.rpe.trim() || set.rir.trim());
        text = !sameWork && includePlanned ? `actual ${performed}; ${planWord} ${planned}`
          : effortTyped ? `${performed} (target ${effortTarget})`
            : sameWork ? `${performed} (${loadKnown ? "reps and load as planned" : "as planned"})` : performed;
      } else text = includePlanned && !actualMatchesPlan ? `actual ${performed}; ${planWord} ${planned}` : performed;
    }
    if (includeNotes && set.notes) text += `; note: ${set.notes}`;
    const displayNum = numbers[index]?.short ?? String(index + 1);
    return { index: displayNum, warmup: Boolean(set.warmup), text, groupable: !(includeNotes && set.notes) };
  });
  const lines: string[] = [];
  for (let index = 0; index < entries.length;) {
    let end = index;
    while (
      entries[index].groupable
      && entries[end + 1]?.groupable
      && entries[end + 1].warmup === entries[index].warmup
      && entries[end + 1].text === entries[index].text
    ) end += 1;
    const label = end > index ? `Sets ${entries[index].index}–${entries[end].index}` : `Set ${entries[index].index}`;
    lines.push(`- ${label}: ${entries[index].text}`);
    index = end + 1;
  }
  return plannedWorkout ? lines : [...lines, ...effortLine(sets)];
};

export const workoutToText = (workout: WorkoutSession, includePlanned = true, { includeNotes = true, includeCoachCues = false }: { includeNotes?: boolean; includeCoachCues?: boolean } = {}) => {
  const lines = [`${workout.date} — ${workout.name}`];
  const planWord = hadPlan(workout) ? "planned" : "target";
  if (includeCoachCues && workout.coachNotes?.trim()) lines.push(`Session coach cue: ${workout.coachNotes.trim()}`);
  if (workout.status === "completed" && !hasTrainingEvidence(workout)) lines.push("Saved session · no completed working training evidence recorded (excluded from training-day counts).");
  if (workout.hyrox) return [
    ...lines,
    ...hyroxExport(workout, true),
    ...workout.exercises.flatMap((exercise) => [
      `\n${exercise.name}:`,
      ...compactSetLines(exercise.sets, includePlanned, workout.status === "planned", includeNotes, planWord),
      ...(includeNotes && exercise.notes ? [`  Your notes: ${exercise.notes}`] : []),
    ]),
    ...(workout.sessionRpe ? [`Session effort: ${outOfTen(workout.sessionRpe)}`] : []),
    ...(includeNotes && workout.notes ? [`Your notes: ${workout.notes}`] : []),
  ].join("\n");
  const supersets = supersetLabels(workout);
  const exerciseById = new Map(workout.exercises.map((item) => [item.id, item]));
  const activityById = new Map(workout.cardio.map((item) => [item.id, item]));
  const order = normalizedBlockOrder(workout);
  order.forEach((block) => {
    if (block.type === "exercise") {
      const exercise = exerciseById.get(block.id);
      if (!exercise) return;
      const supersetLabel = supersets.get(exercise.id);
      const subSuffix = exercise.substitutedFor
        ? exercise.substitutionReason === "gym_busy"
          ? ` (substituted for ${exercise.substitutedFor} — temporary gym swap, keep original in plan)`
          : ` (substituted for ${exercise.substitutedFor})`
        : "";
      lines.push(`\n${supersetLabel ? `[${supersetLabel}] ` : ""}${exercise.name}${subSuffix}:`);
      lines.push(...compactSetLines(exercise.sets, includePlanned, workout.status === "planned", includeNotes, planWord));
      if (includeCoachCues && exercise.coachNotes.trim()) lines.push(`  Coach cue: ${exercise.coachNotes.trim()}`);
      if (includeNotes && exercise.notes) lines.push(`  Your notes: ${exercise.notes}`);
      return;
    }
    const activity = activityById.get(block.id);
    if (!activity) return;
    lines.push(`\n${activity.name}:`);
    if (activity.skipped) {
      lines.push("- SKIPPED");
      if (includeNotes && activity.notes) lines.push(`- Your notes: ${activity.notes}`);
      return;
    }
    const activityDone = hasCompletedActivityWork(activity);
    const effortUnit = activity.effortLoadUnit ?? "lb";
    const plannedTotals = totalsText(activity.plannedDurationMin, activity.plannedDistanceKm);
    // Only a planned number that was not met counts; also writing down a distance nobody planned does not.
    const missed = (planned: number | null, done: number | null) => Boolean(planned) && (done === null || formatMeasure(done) !== formatMeasure(planned!));
    const missedPlan = missed(activity.plannedDurationMin, performedDuration(activity)) || missed(activity.plannedDistanceKm, performedDistance(activity));
    if (activity.segments?.length) {
      if (activityDone && activity.completedAsPlanned && hasSegmentPrescription(activity)) lines.push("- Completed as prescribed");
      lines.push(`- Segments: ${segmentCountLabel(activity.segments)}`);
      if (activityDone) {
        const measure = performedActivityMeasure(activity);
        const duration = segmentMeasure(activity, "duration");
        const distance = segmentMeasure(activity, "distance");
        if (activity.actualDurationMin !== null) {
          lines.push(`- Total duration: ${formatMeasure(activity.actualDurationMin)} min`);
          if (duration?.fullyRecorded && duration.value !== null) {
            lines.push(`- Segment duration breakdown: ${formatSegmentMeasure(duration, "duration")}`);
          } else if (activity.completedAsPlanned && activity.plannedDurationMin !== null && activity.actualDurationMin === activity.plannedDurationMin) {
            lines.push(`- Session duration: ${formatMeasure(activity.plannedDurationMin)} min as prescribed`);
          }
        } else {
          lines.push(`- Total duration: ${measure.minutesIncomplete ? "Not fully recorded" : formatSegmentMeasure(duration, "duration")}`);
          if (!duration?.fullyRecorded && activity.plannedDurationMin !== null) {
            lines.push(`- Session duration: ${formatMeasure(activity.plannedDurationMin)} min as prescribed`);
          }
        }
        if (activity.actualDistanceKm !== null) {
          lines.push(`- Total distance: ${formatMeasure(activity.actualDistanceKm)} km`);
          if (distance?.fullyRecorded && distance.value !== null) {
            lines.push(`- Segment distance breakdown: ${formatSegmentMeasure(distance, "distance")}`);
          }
        } else {
          lines.push(`- Total distance: ${measure.distanceIncomplete ? "Not fully recorded" : formatSegmentMeasure(distance, "distance")}`);
        }
        const hasSegEvidence = (m: ReturnType<typeof segmentMeasure>) => Boolean(m && (m.value !== null || (!m.fullyRecorded && m.done > 0)));
        if (activity.activityType === "run") {
          if (activity.segments.some((segment) => segment.kind === "run")) {
            const rDur = segmentMeasure(activity, "duration", "run");
            const rDist = segmentMeasure(activity, "distance", "run");
            const parts = [hasSegEvidence(rDur) ? formatSegmentMeasure(rDur, "duration") : "", hasSegEvidence(rDist) ? formatSegmentMeasure(rDist, "distance") : ""].filter(Boolean);
            if (parts.length) lines.push(`- Running only: ${parts.join(" · ")}`);
          }
          if (activity.segments.some((segment) => segment.kind === "walk")) {
            const wDur = segmentMeasure(activity, "duration", "walk");
            const wDist = segmentMeasure(activity, "distance", "walk");
            const parts = [hasSegEvidence(wDur) ? formatSegmentMeasure(wDur, "duration") : "", hasSegEvidence(wDist) ? formatSegmentMeasure(wDist, "distance") : ""].filter(Boolean);
            if (parts.length) lines.push(`- Walking only: ${parts.join(" · ")}`);
          }
          if (activity.effort) lines.push(`- RPE: ${outOfTen(activity.effort)}`);
        }
      }
      const segmentLine = (segment: NonNullable<typeof activity.segments>[number]) => {
        const values = segment.status === "completed"
          ? [segment.plannedDurationSec != null ? `${formatMeasure(segment.plannedDurationSec / 60)} min as prescribed` : "", segment.kind !== "rest" && segment.plannedDistanceM != null ? `${formatMeasure(segment.plannedDistanceM / 1000)} km as prescribed` : ""]
          : segment.status === "modified" ? [segment.actualDurationSec != null ? `${formatMeasure(segment.actualDurationSec / 60)} min measured` : "", segment.kind !== "rest" && segment.actualDistanceM != null ? `${formatMeasure(segment.actualDistanceM / 1000)} km measured` : ""]
            : [];
        const typed = segment.status === "unknown" && workout.status !== "planned"
          ? [segment.actualDurationSec != null ? `${formatMeasure(segment.actualDurationSec / 60)} min` : "", segment.kind !== "rest" && segment.actualDistanceM != null ? `${formatMeasure(segment.actualDistanceM / 1000)} km` : ""].filter(Boolean).join(" · ") : "";
        if (typed) values.push(`typed but not ticked: ${typed}`);
        return `- ${segment.label?.trim() ? `${segment.label.trim()} · ` : ""}${segment.kind.toUpperCase()} · ${segment.status.toUpperCase()}${values.filter(Boolean).length ? ` · ${values.filter(Boolean).join(" · ")}` : ""}`;
      };
      const segmentGroups = new Map<string, NonNullable<typeof activity.segments>>();
      for (const segment of activity.segments) {
        const key = segment.groupId ?? segment.id;
        segmentGroups.set(key, [...(segmentGroups.get(key) ?? []), segment]);
      }
      for (const parts of segmentGroups.values()) {
        if (parts[0]?.groupId) {
          const progress = segmentGroupProgress(parts);
          const groupWord = activity.activityType === "circuit" ? "rounds" : activity.activityType === "swim" ? "sets" : "repeats";
          lines.push(`- Repeat group · ${progress.roundsDone} of ${progress.roundsTotal} ${groupWord} done · ${progress.done} of ${progress.total} intervals done`);
        }
        for (const segment of parts) lines.push(segmentLine(segment));
      }
      const mismatch = segmentMismatch(activity);
      if (mismatch) lines.push(`- Warning: ${mismatch.message}`);
      if (activityDone) {
        if (activity.intensity) lines.push(`- Target intensity (not reported effort): ${activity.intensity}`);
        if (activity.speedKmh != null) lines.push(`- Speed: ${formatMeasure(activity.speedKmh)} km/h`);
        if (activity.pace) lines.push(`- Pace: ${activity.pace}`);
        if (activity.averageHr !== null) lines.push(`- Average HR: ${activity.averageHr} bpm`);
        if (activity.elevationM !== null) lines.push(`- Elevation: ${activity.elevationM} m`);
        if (activity.activityType === "ruck" && activity.ruckLoad !== null) lines.push(`- Ruck load: ${activity.ruckLoad} ${activity.ruckLoadUnit}`);
        if (activity.mobilityMoves?.length) lines.push(`- Movements: ${activity.mobilityMoves.map((move) => `${move.name}${move.prescription ? ` ${move.prescription}` : ""}`).join("; ")}`);
        if (activity.intervals) lines.push(`- Intervals: ${activity.intervals}`);
        if (activity.activityType !== "run" && activity.effort) lines.push(`- RPE: ${outOfTen(activity.effort)}`);
        if (includeNotes && activity.notes) lines.push(`- Notes: ${activity.notes}`);
      }
    }
    if (activity.completed && activity.efforts?.some((effort) => effort.completed)) lines.push(`- Efforts: ${activity.efforts.map((effort) => effort.completed ? effortMeasures(effort, effortUnit, "actual") || "done" : `not completed${typedEffortText(effort, effortUnit)}`).join("; ")}`);
    if (workout.status !== "planned" && !activity.completed && !activity.segments?.length && activity.efforts?.length) {
      lines.push(...activity.efforts.map((effort, index) => `- Effort ${index + 1}: ${effort.completed ? effortMeasures(effort, effortUnit, "actual") || "completed; measures unrecorded" : `NOT COMPLETED${typedEffortText(effort, effortUnit)}`}`));
    }
    if (!activityDone) {
      const planned = [plannedTotals, activity.intensity].filter(Boolean).join(" · ");
      const typed = workout.status === "planned" ? "" : totalsText(activity.actualDurationMin, activity.actualDistanceKm);
      if (typed) lines.push(`- PARTLY DONE, not marked complete: ${typed}${activity.effort ? ` · effort ${outOfTen(activity.effort)}` : ""}${planned ? `; ${planWord} ${planned}` : ""}`);
      else lines.push(`- ${workout.status === "planned" ? "PLANNED" : "NOT COMPLETED"}${planned ? `: ${planned}` : ""}`);
      if (includeNotes && activity.notes) lines.push(`- Your notes: ${activity.notes}`);
      if (activity.mobilityMoves?.length) lines.push(`- Movements: ${activity.mobilityMoves.map((move) => `${move.name}${move.prescription ? ` ${move.prescription}` : ""}`).join("; ")}`);
      if (activity.efforts?.length) lines.push(`- Prescribed efforts: ${activity.efforts.map((effort) => effortMeasures(effort, effortUnit, "planned")).join("; ")}`);
    } else if (!activity.segments?.length) {
      const duration = performedDuration(activity);
      const distance = performedDistance(activity);
      const hasPrescription = activity.plannedDurationMin !== null || activity.plannedDistanceKm !== null || Boolean(activity.intervals || activity.mobilityMoves?.some(move => move.prescription) || activity.efforts?.some(effort => effort.plannedDistanceM !== null || effort.plannedDurationSec !== null || effort.plannedLoad !== null));
      if (activity.completedAsPlanned && hasPrescription) lines.push("- Completed as prescribed");
      if (!(activity.completedAsPlanned && hasPrescription) && activity.completed && !(activity.roundsDone || activity.extraReps) && duration === null && distance === null && !activity.efforts?.some((effort) => effort.completed)) lines.push("- Completed");
      if ((activity.roundsDone ?? 0) > 0 || (activity.extraReps ?? 0) > 0) lines.push(`- Rounds completed: ${activity.roundsDone ?? 0}${activity.extraReps ? ` + ${activity.extraReps} reps` : ""}${activity.roundMinutes ? ` of ${formatMeasure(activity.roundMinutes)} min` : ""}`);
      if (duration !== null) lines.push(`- Duration: ${formatMeasure(duration)} min`);
      if (distance !== null) lines.push(`- Distance: ${formatMeasure(distance)} km`);
      if (activity.intensity) lines.push(`- Target intensity (not reported effort): ${activity.intensity}`);
      if (activity.speedKmh != null) lines.push(`- Speed: ${formatMeasure(activity.speedKmh)} km/h`);
      if (activity.pace) lines.push(`- Pace: ${activity.pace}`);
      if (activity.averageHr !== null) lines.push(`- Average HR: ${activity.averageHr} bpm`);
      if (activity.elevationM !== null) lines.push(`- Elevation: ${activity.elevationM} m`);
      if (activity.activityType === "ruck" && activity.ruckLoad !== null) lines.push(`- Ruck load: ${activity.ruckLoad} ${activity.ruckLoadUnit}`);
      if (activity.mobilityMoves?.length) lines.push(`- Movements: ${activity.mobilityMoves.map((move) => `${move.name}${move.prescription ? ` ${move.prescription}` : ""}`).join("; ")}`);
      if (activity.intervals) lines.push(`- Intervals: ${activity.intervals}`);
      if (activity.effort) lines.push(`- Effort: ${outOfTen(activity.effort)}`);
      if (includeNotes && activity.notes) lines.push(`- Your notes: ${activity.notes}`);
    }
    if (includePlanned && workout.status !== "planned" && activityDone && missedPlan) lines.push(`- ${planWord === "planned" ? "Planned" : "Target"}: ${plannedTotals}`);
    if (includeCoachCues && activity.coachNotes.trim()) lines.push(`- Coach cue: ${activity.coachNotes.trim()}`);
  });
  if (workout.sessionRpe) lines.push(`\nSession effort: ${outOfTen(workout.sessionRpe)}`);
  if (includeNotes && workout.notes) lines.push(`Session notes: ${workout.notes}`);
  return lines.join("\n");
};

export type QuickTrainingRange = "last" | "today" | "two-days" | "seven-days" | "fourteen-days" | "thirty-days" | "sixty-days";

/** A factual chat update without profile, goals, schedule, or a new workout request. */
export const buildQuickTrainingExtract = (
  state: TrainingState,
  range: QuickTrainingRange,
  today = localDate(),
) => {
  const completed = state.workouts
    .filter((workout) => workout.status === "completed" && workout.date <= today)
    .sort((a, b) => a.date.localeCompare(b.date) || timestampMs(a.completedAt ?? a.createdAt) - timestampMs(b.completedAt ?? b.createdAt));
  const daysAgo = range === "today" ? 0
    : range === "two-days" ? 1
    : range === "seven-days" ? 6
    : range === "fourteen-days" ? 13
    : range === "thirty-days" ? 29
    : range === "sixty-days" ? 59
    : null;
  const workouts = range === "last"
    ? completed.slice(-1)
    : completed.filter((workout) => workout.date >= (daysAgo === 0 ? today : localDateDaysEarlier(daysAgo!, today)));
  const heading = range === "last"
    ? "MOST RECENT COMPLETED WORKOUT"
    : range === "today"
      ? `COMPLETED WORKOUTS — ${today}`
      : `COMPLETED WORKOUTS — ${localDateDaysEarlier(daysAgo!, today)} TO ${today}`;
  const unknown = effortUnknownNote(workouts);
  return `${unknown ? `${unknown}\n\n` : ""}${heading}\n${workouts.length ? workouts.map((workout) => workoutToText(workout, false)).join("\n\n") : "No completed workouts recorded in this period."}`;
};

const personalRecords = (state: TrainingState, today = localDate()) =>
  [...strengthRecords(state, state.settings.defaultUnit, undefined, today).entries()]
    .sort((a, b) => b[1].e1rm - a[1].e1rm)
    .slice(0, 8)
    .map(([name, record]) => `- ${name}: ${record.display} (estimated 1RM ${Math.round(record.e1rm)} ${state.settings.defaultUnit})`);

const coachRequestText = (options: CoachOptions): string => {
  if (options.planKind === "multi_day") {
    const count = Math.min(5, Math.max(2, Math.round(options.planCount ?? 3)));
    const base = options.request?.trim() || `Recommend my next ${count} workouts based on my recent training, recovery, and goals.`;
    const scheduleNote = options.planSchedule?.trim() ? `\n- Target schedule / days: ${options.planSchedule.trim()}` : "";
    return `${base}${scheduleNote}`;
  }
  if (options.planKind === "templates") {
    const count = Math.min(5, Math.max(1, Math.round(options.planCount ?? 3)));
    const base = options.request?.trim() || `Design ${count} reusable workout template${count === 1 ? "" : "s"} tailored to my training goals, available equipment, and recent performance.`;
    const style = options.templateStyle?.trim() ? `\n- Template split / style: ${options.templateStyle.trim()}` : "";
    const duration = options.templateDuration?.trim() ? `\n- Target length per template: ${options.templateDuration.trim()}` : "";
    return `${base}${style}${duration}`;
  }
  return options.request?.trim() || "Recommend my next workout based on my recent training, recovery, and goals.";
};

/** The starter profile repeats format rules that the FITLOG section below states in full. Only that exact text is skipped, and only when the rules are included. */
const PROFILE_FORMAT_RULES = NEW_COACH_PROFILE_PARAGRAPH.slice(NEW_COACH_PROFILE_PARAGRAPH.indexOf(" For mixed run/walk"));
const withoutRepeatedRules = (text: string, options: CoachOptions) =>
  options.includeFitlogRules === false ? text : text.replace(PROFILE_FORMAT_RULES, "");

const requestedBlockCount = (options: CoachOptions): number => {
  if (options.planKind === "multi_day") return Math.min(5, Math.max(2, Math.round(options.planCount ?? 3)));
  if (options.planKind === "templates") return Math.min(5, Math.max(1, Math.round(options.planCount ?? 3)));
  return 1;
};

const profileForBlockCount = (
  rawProfile: string,
  blockCount: number,
  planKind: CoachOptions["planKind"] = "single",
): string => {
  const base = rawProfile.trim() || DEFAULT_COACH_PROFILE;
  if (blockCount <= 1 && planKind !== "templates") return base;
  let updated = base;
  if (planKind === "templates") {
    updated = updated
      .replace(
        "Each time I check in, recommend one next session — there is no fixed weekly plan; you program day by day from what I actually did.",
        `Each time I check in, design ${blockCount} reusable workout template${blockCount === 1 ? "" : "s"} — you program from what I actually did.`,
      )
      .replace(
        "recommend the next useful session from recent history",
        `design ${blockCount} reusable workout template${blockCount === 1 ? "" : "s"} from recent history`,
      );
  } else {
    updated = updated
      .replace(
        "Each time I check in, recommend one next session — there is no fixed weekly plan; you program day by day from what I actually did.",
        `Each time I check in, recommend the next ${blockCount} sessions — there is no fixed weekly plan; you program day by day from what I actually did.`,
      )
      .replace(
        "recommend the next useful session from recent history",
        `recommend the next ${blockCount} useful sessions from recent history`,
      );
  }
  if (blockCount > 1) {
    updated = updated
      .replace(/\brecommend\s+(?:one|1)\s+next\s+session\b/i, `recommend the next ${blockCount} sessions`)
      .replace(
        /\breturn\s+(?:exactly\s+)?(?:one|1)\s+(?:importable\s+)?FITLOG\s+block(?:\s+and\s+nothing\s+else)?\.?/i,
        `return all ${blockCount} requested importable FITLOG blocks (each with its own [FITLOG:3] and [/FITLOG] tags, all in one code block) and nothing else.`,
      );
  }
  return updated;
};

/** The short version, for a chat that already has the FITLOG rules. */
const sameFormatReminder = (count: number): string => count === 1
  ? "Return one [FITLOG:3]...[/FITLOG] block in a fenced ```text code block (same FITLOG v3 format as earlier in this chat)."
  : `Return all ${count} [FITLOG:3]...[/FITLOG] blocks (same FITLOG v3 format as earlier in this chat), ${ONE_COPY_BOX}`;

const coachOutputDirective = (options: CoachOptions): string => {
  if (options.planKind === "multi_day") {
    const count = Math.min(5, Math.max(2, Math.round(options.planCount ?? 3)));
    return `Briefly explain the reasoning, then provide exactly ${count} separate importable workouts (each with its own [FITLOG:3] and [/FITLOG] tags and sequential YYYY-MM-DD dates, all in one code block ready for one import) using this format:`;
  }
  if (options.planKind === "templates") {
    const count = Math.min(5, Math.max(1, Math.round(options.planCount ?? 3)));
    return `Briefly explain the reasoning, then provide exactly ${count} reusable workout template${count === 1 ? "" : "s"} (each with its own [FITLOG:3] and [/FITLOG] tags and a clean reusable title${count === 1 ? "" : ", all in one code block"}, ready for Save as template / Split rotation) using this format:`;
  }
  return "Briefly explain the reasoning, then provide exactly one importable workout using this format:";
};

/** Only people who log a wheeled sled with levels ever get this line. */
const levelNote = (state: TrainingState) => state.workouts.some((workout) => workout.cardio.some((activity) => usesLevel(activity.efforts)))
  ? "\nWheeled sleds with resistance levels (such as a Tank M4) add the level as a 4th column: EFFORT|16 m|38 lb||level 3. Leave it out for an ordinary sled." : "";

export const buildCoachPrompt = (
  state: TrainingState,
  options: CoachOptions,
  today = localDate(),
) => {
  const effectiveDays = options.planKind === "templates" ? Math.max(14, options.days || 14) : options.days;
  const cutoff = new Date(`${today}T12:00:00`);
  cutoff.setDate(cutoff.getDate() - Math.max(0, effectiveDays - 1));
  const cutoffDate = options.since ?? localDate(cutoff);
  const sinceAtMs = options.sinceAt ? timestampMs(options.sinceAt) : null;
  const completed = state.workouts
    .filter((workout) => workout.status === "completed" && workout.date <= today)
    .sort((a, b) => a.date.localeCompare(b.date) || timestampMs(a.completedAt) - timestampMs(b.completedAt));
  const sinceInstantMs = sinceAtMs !== null && sinceAtMs > 0 ? sinceAtMs : null;
  const workouts = options.since
    ? completed.filter((workout) => sinceInstantMs !== null
      ? Math.max(timestampMs(workout.updatedAt), timestampMs(workout.completedAt), timestampMs(workout.createdAt)) > sinceInstantMs
      : workout.date > cutoffDate)
    : effectiveDays === 0
    ? completed.slice(-1)
    : completed.filter((workout) => workout.date >= cutoffDate);
  const skipped = state.workouts
    .filter(
      (workout) =>
        (Boolean(options.since) || options.days !== 0)
        && workout.status === "skipped"
        && workout.date <= today
        && (options.since
          ? (sinceInstantMs !== null
            ? Math.max(timestampMs(workout.updatedAt), timestampMs(workout.skippedAt), timestampMs(workout.createdAt)) > sinceInstantMs
            : workout.date > cutoffDate)
          : workout.date >= cutoffDate),
    )
    .sort((a, b) => a.date.localeCompare(b.date));
  const planned = state.workouts
    .filter((workout) => workout.status === "planned" && !workout.isTemplate)
    .sort((a, b) => a.date.localeCompare(b.date));
  const selectedActive = selectedActiveWorkout(state);
  const active = selectedActive && selectedActive.date <= today ? selectedActive : undefined;

  const records = personalRecords(state, today);
  const bodyweight = [...state.bodyweightEntries].filter((entry) => entry.date <= today).sort((a, b) => b.date.localeCompare(a.date) || timestampMs(b.updatedAt) - timestampMs(a.updatedAt))[0];
  const waist = [...(state.waistEntries ?? [])].filter(e => !e.deletedAt && e.date <= today).sort((a, b) => b.date.localeCompare(a.date) || timestampMs(b.updatedAt) - timestampMs(a.updatedAt))[0];
  const schedule = [
    ...state.scheduleContext.events.filter((entry) => !entry.deletedAt && entry.date >= today).sort((a, b) => a.date.localeCompare(b.date)).map((entry) => `- ${entry.date}: ${entry.label}`),
    ...state.scheduleContext.phases.filter((phase) => !phase.deletedAt && phase.end >= today).sort((a, b) => a.start.localeCompare(b.start)).map((phase) => `- ${phase.start} to ${phase.end}: ${phase.label}`),
  ];
  const recentTestCutoff = new Date(`${today}T12:00:00Z`);
  recentTestCutoff.setUTCDate(recentTestCutoff.getUTCDate() - 28);
  const recentCutoffStr = recentTestCutoff.toISOString().slice(0, 10);
  const nearTestHorizon = new Date(`${today}T12:00:00Z`);
  nearTestHorizon.setUTCDate(nearTestHorizon.getUTCDate() + 14);
  const nearHorizonStr = nearTestHorizon.toISOString().slice(0, 10);
  const benchmarks = (state.benchmarks ?? []).filter((item) => !item.deletedAt).flatMap((item) => {
    const asOfAttempt = benchmarkAttempts(item).find((attempt) => attempt.date <= today);
    if (!asOfAttempt) return [];
    const asOfItem = { ...item, testedOn: asOfAttempt.date, result: asOfAttempt.result, protocol: asOfAttempt.protocol };
    const due = benchmarkDueDate(asOfItem);
    if (!(due && due <= nearHorizonStr) && !(asOfAttempt.date >= recentCutoffStr && asOfAttempt.date <= today)) return [];
    return [`- ${item.name}${asOfAttempt.protocol ? ` (${asOfAttempt.protocol})` : ""}: ${asOfAttempt.result ? `${asOfAttempt.result} on ${asOfAttempt.date}` : "no result"}${due ? `; re-test ${due}` : ""}`];
  });
  const sections = { ...DEFAULT_COACH_BRIEF_SECTIONS, ...options.includeSections };
  const anySectionEnabled = Object.values(sections).some(Boolean);
  const visiblePlanned = sections.futureSchedule ? planned : planned.filter((workout) => workout.date <= today);
  const blockCount = requestedBlockCount(options);
  const opening = options.mode === "new"
    ? (sections.profileAndPrs
      ? `This is a new coaching chat. Use the full athlete context below as durable background, then use the recent training log as the authoritative update.

${withoutRepeatedRules(profileForBlockCount(state.coachProfile, blockCount, options.planKind ?? "single"), options)}`
      : "This is a new coaching chat. Use the selected context and training log below.")
    : "You are continuing to help me plan my training. Use the recent history below as the latest update instead of assuming what I completed. Preserve the long-term goals and context already established in this chat.";

  const since = sections.goals ? startLineBrief(state, today, { bodyweight: sections.bodyweight, waist: sections.waist }) : "";
  const goalsSection = sections.goals
    ? `\n\nGOALS — RANKED IN PRIORITY ORDER\n${state.goals.filter(goal => goal.trim()).map((goal, index) => `${index + 1}. ${goal}`).join("\n") || "- No goals recorded"}${state.settings.streakGoals?.length ? `\n- Weekly training goal: ${trainingWeekStreak(state, today).targetDays} days (Mon–Sun)` : ""}${since && `\n\n${since}`}`
    : "";
  const recordsSection = sections.profileAndPrs
    ? `\n\nRECORDED STRENGTH BENCHMARKS — ALL TIME\n${records.length ? records.join("\n") : "- No estimated 1RM yet (needs a completed barbell-style squat, bench, deadlift or overhead press set of 1–10 reps). Other lifts are in the training log."}`
    : "";
  const bodyweightSection = sections.bodyweight
    ? `\n\nLATEST BODYWEIGHT\n${bodyweight ? `- ${bodyweight.date}: ${bodyweight.weight} ${bodyweight.unit} (use this dated measurement over older profile estimates)` : "- Not logged"}`
    : "";
  const waistSection = sections.waist && waist
    ? `\n\nLATEST WAIST\n- ${waist.date}: ${Number(waist.cm.toFixed(2))} cm`
    : "";

  if (options.planKind === "templates") {
    const count = blockCount;
    const existingTemplates = state.workouts
      .filter((workout) => workout.status === "planned" && workout.isTemplate === true)
      .map((workout) => `- ${workout.name}`);
    const templateOpening = options.mode === "new"
      ? (sections.profileAndPrs
        ? `Design ${count} reusable workout template${count === 1 ? "" : "s"} for my long-term routine. Focus on weekly balance, exercise selection, and progression structure rather than today's short-term fatigue.\n\nATHLETE PROFILE\n${withoutRepeatedRules(profileForBlockCount(state.coachProfile, count, "templates"), options)}`
        : `Design ${count} reusable workout template${count === 1 ? "" : "s"} for my long-term routine. Focus on weekly balance, exercise selection, and progression structure rather than today's short-term fatigue.`)
      : `You are continuing to help build my reusable workout templates. Preserve my goals and preferences below, and ignore short-term daily readiness so these templates stay reusable week to week.`;
    const historyBlock = sections.recentTraining && options.includeRecentHistory
      ? `${effortUnknownNote(workouts) && `\n\n${EFFORT_UNKNOWN}`}\n\nRECENT TRAINING REFERENCE — LAST ${effectiveDays} DAYS\n${workouts.length ? workouts.map((workout) => workoutToText(workout, true, { includeNotes: sections.workoutNotes, includeCoachCues: sections.coachCues })).join("\n\n") : "No completed workouts recorded in this period."}`
      : "";
    return `${templateOpening}

CURRENT DATE
${today}${goalsSection}${recordsSection}${bodyweightSection}${waistSection}${anySectionEnabled ? `\n\nEXISTING SAVED TEMPLATES\n${existingTemplates.length ? existingTemplates.join("\n") : "- None saved"}` : ""}

TEMPLATE REQUIREMENTS
- Number of templates: ${count}
- Split / routine style: ${options.templateStyle?.trim() || "Not specified — choose the cleanest split for my goals"}
- Target session length: ${options.templateDuration?.trim() || options.timeAvailable || "Not specified"}
- Equipment available: ${options.equipment || "See athlete profile"}${sections.restrictions ? `\n- Injuries, avoidances, or constraints: ${options.restrictions || "None provided"}` : ""}${options.emphasis?.trim() ? `\n- Focus & priorities: ${options.emphasis.trim()}` : ""}${historyBlock}

REQUEST
${coachRequestText(options)}

${coachOutputDirective(options)}

${options.includeFitlogRules === false ? sameFormatReminder(count) : fitlogV3Instructions(count)}${levelNote(state)}`;
  }

  const scheduleSection = sections.futureSchedule
    ? `\n\nSAVED UPCOMING SCHEDULE — PLANNED, NOT COMPLETED\n${schedule.length ? schedule.join("\n") : "- None saved"}`
    : "";
  const benchmarksSection = sections.profileAndPrs && benchmarks.length
    ? `\n\nPINNED BENCHMARKS — RECENT OR DUE (not prescribed training)\n${benchmarks.join("\n")}`
    : "";
  const recentTrainingSection = sections.recentTraining
    ? `\n\n${options.since ? `TRAINING — SINCE ${options.since}` : options.days === 0 ? "MOST RECENT COMPLETED SESSION" : `TRAINING — LAST ${options.days} DAY${options.days === 1 ? "" : "S"}`}\n${workouts.length ? workouts.map((workout) => workoutToText(workout, true, { includeNotes: sections.workoutNotes, includeCoachCues: sections.coachCues })).join("\n\n") : "No completed workouts recorded in this period."}\n\n${options.since ? `SKIPPED OR CHANGED PLANS — SINCE ${options.since}` : options.days === 0 ? "SKIPPED OR CHANGED PLANS" : `SKIPPED OR CHANGED PLANS — LAST ${options.days} DAY${options.days === 1 ? "" : "S"}`}\n${skipped.length ? skipped.map((workout) => `- ${workout.date} — ${workout.name}: ${workout.skipReason || "Reason not recorded"}`).join("\n") : !options.since && options.days === 0 ? "- Not included when only the most recent session is shared" : "- None recorded"}`
    : "";
  const validEnergy = exactEffort(options.energy ?? "");
  const todayLines = [
    `- Energy: ${validEnergy ? `${validEnergy}/10` : "Not provided"}`,
    `- Sleep: ${options.sleep || "Not provided"}`,
    `- Soreness: ${options.soreness || "Not provided"}`,
    `- Time available: ${options.timeAvailable || "Not provided"}`,
    `- Equipment: ${options.equipment || "Not provided"}`,
    ...(sections.restrictions ? [`- Restrictions: ${options.restrictions || "None provided"}`] : []),
    ...(sections.futureSchedule ? [`- Other PT / schedule in the next 48 hours: ${options.schedule || "Not provided"}`] : []),
  ].join("\n");

  const contextFrom = options.since ?? (options.days === 0 ? workouts[0]?.date ?? today : cutoffDate);
  const context = sections.recentTraining ? contextInWindow(state.trainingContext, contextFrom, today) : [];
  const contextSection = context.length
    ? `\n\nADDITIONAL PHYSICAL WORKLOAD — NOT WORKOUTS\n${contextBriefLines(context)}\nUse this for fatigue and recovery only. It is not logged training: do not count sets, volume or distance from it.`
    : "";

  // Only the workouts this summary really prints count.
  const unknownEffort = effortUnknownNote([...(sections.recentTraining ? workouts : []), ...(active && (sections.recentTraining || sections.futureSchedule) ? [active] : [])]);

  return `${opening}

CURRENT DATE
${today}${goalsSection}${recordsSection}${bodyweightSection}${waistSection}${scheduleSection}${benchmarksSection}${unknownEffort && `\n\n${unknownEffort}`}${recentTrainingSection}${contextSection}${sections.futureSchedule || (sections.recentTraining && visiblePlanned.length > 0) ? `\n\nSAVED PLANS — NOT YET COMPLETED\n${visiblePlanned.length ? visiblePlanned.map((workout) => workoutToText(workout, true, { includeNotes: sections.workoutNotes, includeCoachCues: sections.coachCues })).join("\n\n") : "- None saved"}` : ""}${sections.recentTraining || sections.futureSchedule ? `\n\nACTIVE SESSION — IN PROGRESS, NOT YET COMPLETED\n${active ? workoutToText(active, true, { includeNotes: sections.workoutNotes, includeCoachCues: sections.coachCues }) : "- None"}` : ""}${anySectionEnabled ? `\n\nTODAY\n${todayLines}` : ""}

REQUEST
${coachRequestText(options)}

${options.emphasis?.trim() ? `ATHLETE NOTE — FOR THIS BRIEF ONLY\n${options.emphasis.trim()}\nTreat this as current context, not a permanent profile change. Keep the FITLOG output rules below.\n` : ""}

${coachOutputDirective(options)}

${options.includeFitlogRules === false ? sameFormatReminder(blockCount) : options.mode === "new" ? fitlogV3Instructions(blockCount) : fitlogV3Reminder(blockCount)}${levelNote(state)}`;
};
