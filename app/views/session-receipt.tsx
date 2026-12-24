"use client";

import { Flame, Share, Trophy, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { hasTrainingEvidence, activityStillOpen, formatMeasure, minutesText, hasCompletedActivityWork, performedActivityMeasure } from "../domain/completion";
import { hyroxTime, hyroxTotal } from "../domain/hyrox";
import { workoutDisplayTitle } from "../domain/progress-trends";
import { trainingWeekStreak } from "../domain/training-streak";
import { workoutPersonalRecords } from "../domain/personal-records";
import { workoutLiftingVolume } from "../domain/training-metrics";
import { formatDate } from "./shared";
import { localDate, type TrainingState, type Unit, type WorkoutSession } from "../domain/training-types";

// [V152-3: SESSION-RECEIPT]
export interface SessionReceiptSummary {
  workout: WorkoutSession;
  unit: Unit;
  prCount: number;
  prLabels?: string[];
  streakWeeks: number;
}

export function resolveSessionReceipt(
  receipt: SessionReceiptSummary | null,
  state: TrainingState,
  today = localDate(),
): SessionReceiptSummary | null {
  if (!receipt) return null;
  const live = state.workouts.find((w) => w.id === receipt.workout.id && w.status === "completed");
  if (!live) return null;
  const prs = workoutPersonalRecords(state, live);
  const seenPr = new Set<string>();
  const prLabels: string[] = [];
  for (const pr of prs.values()) {
    const label = `${pr.exerciseName} · ${pr.kind}`;
    if (!seenPr.has(label)) {
      seenPr.add(label);
      prLabels.push(label);
    }
  }
  return {
    workout: live,
    unit: state.settings.defaultUnit,
    prCount: prs.size,
    prLabels,
    streakWeeks: trainingWeekStreak(state, today).weeks,
  };
}

/**
 * Inline dismissible post-workout receipt card shown at the top of Today
 * right after finishing a live workout (Wildcard 4). Never blocks navigation.
 */
export function SessionReceiptCard({
  receipt,
  onDismiss,
  onShare,
}: {
  receipt: SessionReceiptSummary;
  onDismiss: () => void;
  onShare?: () => void;
}) {
  const { workout, unit, prCount, prLabels = [], streakWeeks } = receipt;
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
        ? { label: "Distance", value: `${formatMeasure(cardioKm)} km` }
        : { label: "Activities", value: finishedCardio ? `${finishedCardio} done` : `${completedCardio.length} started` }
      : { label: "Sets", value: `${completedSets} done` };
  const mixedCardioSummary = [
    hasAnyDuration && cardioMin > 0 ? minutesText(cardioMin) : null,
    hasAnyDistance && cardioKm > 0 ? `${formatMeasure(cardioKm)} km` : null,
  ]
    .filter(Boolean)
    .join(" · ") || `${completedCardio.length} ${completedCardio.length === 1 ? "activity" : "activities"}`;

  return (
    <section
      data-v152="session-receipt"
      className="relative rounded-3xl border border-[var(--lime)]/35 bg-[radial-gradient(circle_at_top_right,rgba(var(--theme-accent-rgb),.14),#151713_68%)] p-4"
      aria-label="Session complete summary"
    >
      <Button
        type="button"
        variant="ghost"
        size="icon-sm"
        aria-label="Dismiss session summary"
        onClick={onDismiss}
        className="absolute top-2.5 right-2.5 min-h-11 min-w-11 text-white/60 hover:text-white"
      >
        <X className="size-4" />
      </Button>
      <div className="flex items-start justify-between gap-3 pr-11">
        <div className="min-w-0">
          <span className="inline-flex items-center rounded-full bg-[var(--lime)] px-2.5 py-0.5 text-xs font-black uppercase tracking-wider text-[#11140d]">
            ✓ Session saved
          </span>
          <h2 className="mt-1.5 truncate text-lg font-black tracking-[-0.025em] text-white">{workoutDisplayTitle(workout)}</h2>
          <p className="text-xs text-white/60">
            {formatDate(workout.date)}
            {workout.sessionRpe ? ` · Effort ${workout.sessionRpe}/10` : ""}
          </p>
        </div>
        <div className="shrink-0 text-right tabular-nums">
          <span className="block text-xs font-bold uppercase tracking-wider text-white/55">{tile1.label}</span>
          <strong className="text-lg font-black text-[var(--lime)]">{tile1.value}</strong>
        </div>
      </div>
      <div className="mt-3 grid grid-cols-2 gap-2 tabular-nums">
        <div className="rounded-xl border border-white/10 bg-black/25 px-3 py-2">
          <span className="block text-xs font-bold uppercase text-white/55">{tile2.label}</span>
          <strong className="text-sm font-black text-white">{tile2.value}</strong>
        </div>
        <div className="rounded-xl border border-white/10 bg-black/25 px-3 py-2">
          <span className="block text-xs font-bold uppercase text-white/55">Streak</span>
          <strong className="inline-flex items-center gap-1 text-sm font-black text-[var(--lime)]">
            <Flame className="size-3.5" /> {streakWeeks}w
          </strong>
        </div>
        {hasMixedCardio && (
          <div className="col-span-2 rounded-xl border border-white/10 bg-black/25 px-3 py-2">
            <span className="block text-xs font-bold uppercase text-white/55">Cardio</span>
            <strong className="text-sm font-black text-white">{mixedCardioSummary}</strong>
          </div>
        )}
      </div>
      {prLabels.length > 0 ? (
        <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
          {prLabels.slice(0, 3).map((label) => (
            <span key={label} className="inline-flex items-center gap-1 rounded-xl border border-amber-300/30 bg-amber-300/10 px-2.5 py-1 text-xs font-bold text-amber-100">
              <Trophy className="size-3.5 shrink-0 text-amber-300" />
              <span>{label}</span>
            </span>
          ))}
          {prLabels.length > 3 && (
            <span className="rounded-xl border border-amber-300/20 bg-amber-300/10 px-2 py-1 text-xs font-bold text-amber-200">
              +{prLabels.length - 3} more
            </span>
          )}
        </div>
      ) : prCount > 0 ? (
        <div className="mt-2.5 flex items-center gap-2 rounded-xl border border-amber-300/25 bg-amber-300/10 px-3 py-2 text-xs font-bold text-amber-100">
          <Trophy className="size-4 shrink-0 text-amber-300" />
          <span>{prCount} new personal {prCount === 1 ? "record" : "records"} logged!</span>
        </div>
      ) : null}
      {onShare && hasTrainingEvidence(workout) && <Button type="button" variant="outline" size="sm" onClick={onShare} className="mt-3 min-h-11 w-full border-white/12 bg-transparent text-white"><Share /> Share this workout</Button>}
    </section>
  );
}
