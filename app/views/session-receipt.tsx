"use client";

import { outOfTen } from "../domain/effort-scale";
import { Check, Share, Trophy, Undo2, X } from "lucide-react";
import { hasDoneWork, activityStillOpen, distanceText, inMetres, minutesText, hasCompletedActivityWork, performedActivityMeasure } from "../domain/completion";
import { hyroxTime, hyroxTotal } from "../domain/hyrox";
import { workoutDisplayTitle } from "../domain/progress-trends";
import { trainingWeekStreak } from "../domain/training-streak";
import { sinceLastTime, type SinceLine } from "../domain/since-last-time";
import { templateChanges, type TemplateChange } from "../domain/template-update";
import { recordTitle, topRecords, workoutPersonalRecords } from "../domain/personal-records";
import { workoutLiftingVolume } from "../domain/training-metrics";
import { countLabel, formatDate } from "./shared";
import { localDate, type TrainingState, type Unit, type WorkoutSession } from "../domain/training-types";

// [V152-3: SESSION-RECEIPT]
export interface SessionReceiptSummary {
  workout: WorkoutSession;
  unit: Unit;
  prCount: number;
  prLabels?: string[];
  streakWeeks: number;
  since?: SinceLine[];
  /** Heavier or extra sets the template does not have yet. */
  keep?: TemplateChange[];
  /** "Keep for next time?" was answered for this workout. */
  keepAnswered?: boolean;
}

/** "Dec 26", with the year when that is a different one. */
const shortDate = (date: string, from: string) => new Date(`${date}T12:00:00`).toLocaleDateString(undefined, { month: "short", day: "numeric", ...(date.slice(0, 4) === from.slice(0, 4) ? {} : { year: "numeric" }) });

export function resolveSessionReceipt(
  receipt: SessionReceiptSummary | null,
  state: TrainingState,
  today = localDate(),
): SessionReceiptSummary | null {
  if (!receipt) return null;
  const live = state.workouts.find((w) => w.id === receipt.workout.id && w.status === "completed");
  if (!live) return null;
  const records = topRecords(workoutPersonalRecords(state, live).values(), state.exerciseAliases);
  return {
    workout: live,
    unit: state.settings.defaultUnit,
    prCount: records.length,
    prLabels: records.map((record) => `${recordTitle(record)} · ${record.result}`),
    streakWeeks: trainingWeekStreak(state, today).weeks,
    since: sinceLastTime(state, live),
    keep: receipt.keepAnswered ? [] : templateChanges(state, live),
    keepAnswered: receipt.keepAnswered,
  };
}

/** More lines than this and the unchanged ones become one line. */
const SINCE_ROWS = 6;

/** What went up since the last time, then what stayed the same. Less than last time is simply not listed. */
function SinceLastTime({ lines, from }: { lines: readonly SinceLine[]; from: string }) {
  if (!lines.length) return null;
  const up = lines.filter((line) => line.up), same = lines.filter((line) => !line.up);
  const together = up.length > 0 && same.length > 1 && lines.length > SINCE_ROWS;
  const dates = new Set(lines.map((line) => line.date));
  return <section className="receipt-since" aria-labelledby="since-title">
    <h3 id="since-title">Since last time{dates.size === 1 ? ` (${shortDate(lines[0]!.date, from)})` : ""}</h3>
    <ul>
      {(together ? up : [...up, ...same]).map((line) => <li key={line.name}><span>{line.name}</span><b className={line.up ? "is-up" : ""}>{line.change}</b></li>)}
      {together && <li><span>{same.length} others</span><b>Same</b></li>}
    </ul>
  </section>;
}

/**
 * Inline dismissible post-workout receipt card shown at the top of Today
 * right after finishing a live workout (Wildcard 4). Never blocks navigation.
 */
export function SessionReceiptCard({
  receipt,
  onDismiss,
  onShare,
  onUndo,
}: {
  receipt: SessionReceiptSummary;
  onDismiss: () => void;
  onShare?: () => void;
  onUndo?: () => void;
}) {
  const { workout, unit, prCount, prLabels = [], streakWeeks, since = [] } = receipt;
  const volume = workoutLiftingVolume(workout, unit);
  const completedSets = workout.exercises.reduce((sum, ex) => sum + ex.sets.filter((s) => s.completed && !s.skipped && !s.warmup).length, 0);
  const isHyrox = Boolean(workout.hyrox);
  const completedCardio = workout.cardio.filter(hasCompletedActivityWork);
  // Same rule as History: a run with intervals left is started, not done.
  const finishedCardio = completedCardio.filter((activity) => !activityStillOpen(activity)).length;
  const showCardioSummary = !isHyrox && completedSets === 0 && completedCardio.length > 0;
  const hasMixedCardio = !isHyrox && completedSets > 0 && completedCardio.length > 0;
  const measures = completedCardio.map(performedActivityMeasure);
  const hasAnyDuration = measures.some((m) => m.minutes !== null);
  const hasAnyDistance = measures.some((m) => m.distanceKm !== null);
  const cardioMin = measures.reduce((sum, m) => sum + (m.minutes ?? 0), 0);
  const cardioKm = measures.reduce((sum, m) => sum + (m.distanceKm ?? 0), 0);
  const hyroxDone = workout.hyrox ? workout.hyrox.segments.filter((s) => s.splitMs !== null).length : 0;
  const bodyweightOnly = !isHyrox && completedSets > 0 && volume.volume === 0 && volume.excludedSets > 0;

  const tile1 = isHyrox
    ? { label: "Total", value: hyroxTime(hyroxTotal(workout.hyrox!)) }
    : showCardioSummary
      ? { label: "Duration", value: hasAnyDuration && cardioMin > 0 ? minutesText(cardioMin) : "Logged" }
      : bodyweightOnly
        ? { label: "Bodyweight", value: `${completedSets} ${completedSets === 1 ? "set" : "sets"}` }
        : { label: "Volume", value: `${Math.round(volume.volume).toLocaleString()} ${unit}` };
  const tile2 = isHyrox
    ? { label: "Segments", value: `${hyroxDone}/${workout.hyrox!.segments.length} done` }
    : showCardioSummary
      ? hasAnyDistance && cardioKm > 0
        ? { label: "Distance", value: distanceText(cardioKm, completedCardio.every((activity) => inMetres(activity.activityType))) }
        : { label: "Activities", value: finishedCardio ? `${finishedCardio} done` : `${completedCardio.length} started` }
      : { label: "Sets", value: `${completedSets} done` };
  // Next to lifting, each activity keeps its own numbers: yoga's minutes are not part of the run.
  const activityLines = hasMixedCardio ? completedCardio.map((activity, index) => {
    const { minutes, distanceKm } = measures[index]!;
    return { id: activity.id, name: activity.name, result: [distanceKm ? distanceText(distanceKm, inMetres(activity.activityType)) : "", minutes ? minutesText(minutes) : ""].filter(Boolean).join(" · ") || (activityStillOpen(activity) ? "Started" : "Done") };
  }) : [];

  return (
    <section
      data-v152="session-receipt"
      className="receipt"
      aria-label="Session complete summary"
    >
      <button type="button" aria-label="Dismiss session summary" onClick={onDismiss} className="receipt-close"><X aria-hidden="true" /></button>
      <p className="receipt-saved"><Check aria-hidden="true" /> Session saved</p>
      <h2>{workoutDisplayTitle(workout)}</h2>
      <p className="receipt-when">
        {formatDate(workout.date)}
        {workout.sessionRpe ? ` · Effort ${outOfTen(workout.sessionRpe)}` : ""}
      </p>
      <dl className="receipt-numbers">
        <div><dt>{tile1.label}</dt><dd>{tile1.value}</dd></div>
        <div><dt>{tile2.label}</dt><dd>{tile2.value}</dd></div>
        {streakWeeks > 0 && <div><dt>Streak</dt><dd>{countLabel(streakWeeks, "week")}</dd></div>}
      </dl>
      {activityLines.length > 0 && <ul className="receipt-activities">{activityLines.map((line) => <li key={line.id}><span>{line.name}</span><b>{line.result}</b></li>)}</ul>}
      {prLabels.length > 0 ? (
        <ul className="receipt-records">
          {prLabels.slice(0, 3).map((label) => <li key={label}><Trophy aria-hidden="true" /> <span>{label}</span></li>)}
          {prLabels.length > 3 && <li>+{prLabels.length - 3} more</li>}
        </ul>
      ) : prCount > 0 ? (
        <p className="receipt-records"><Trophy aria-hidden="true" /> {countLabel(prCount, "new personal record")}</p>
      ) : null}
      <SinceLastTime lines={since} from={workout.date} />
      {onShare && hasDoneWork(workout) && <button type="button" className="start-second" onClick={onShare}><Share aria-hidden="true" /> Share this workout</button>}
      {onUndo && <button type="button" className="receipt-undo" onClick={onUndo}><Undo2 aria-hidden="true" /> Undo and keep training</button>}
    </section>
  );
}
