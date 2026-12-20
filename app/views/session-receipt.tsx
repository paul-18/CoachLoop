"use client";

import { Flame, Trophy, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { formatMeasure, performedDistance, performedDuration } from "../domain/completion";
import { hyroxTime, hyroxTotal } from "../domain/hyrox";
import { workoutDisplayTitle } from "../domain/progress-trends";
import { trainingWeekStreak } from "../domain/training-streak";
import { workoutPersonalRecords } from "../domain/personal-records";
import { workoutLiftingVolume } from "../domain/training-metrics";
import { formatDate } from "./shared";
import { localDate, type TrainingState, type Unit, type WorkoutSession } from "../domain/training-types";

export interface SessionReceiptSummary {
  workout: WorkoutSession;
  unit: Unit;
  prCount: number;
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
  return {
    workout: live,
    unit: state.settings.defaultUnit,
    prCount: workoutPersonalRecords(state, live).size,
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
}: {
  receipt: SessionReceiptSummary;
  onDismiss: () => void;
}) {
  const { workout, unit, prCount, streakWeeks } = receipt;
  const volume = workoutLiftingVolume(workout, unit);
  const completedSets = workout.exercises.reduce((sum, ex) => sum + ex.sets.filter((s) => s.completed && !s.skipped && !s.warmup).length, 0);
  const isHyrox = Boolean(workout.hyrox);
  const isCardioOnly = !isHyrox && workout.exercises.length === 0 && workout.cardio.length > 0;
  const completedCardio = workout.cardio.filter((c) => c.completed && !c.skipped);
  const cardioMin = completedCardio.reduce((sum, c) => sum + (performedDuration(c) ?? 0), 0);
  const cardioKm = completedCardio.reduce((sum, c) => sum + (performedDistance(c) ?? 0), 0);
  const hyroxDone = workout.hyrox ? workout.hyrox.segments.filter((s) => s.splitMs !== null).length : 0;

  const tile1 = isHyrox
    ? { label: "Total", value: hyroxTime(hyroxTotal(workout.hyrox!)) }
    : isCardioOnly
      ? { label: "Duration", value: cardioMin > 0 ? `${formatMeasure(cardioMin)} min` : "Logged" }
      : { label: "Volume", value: `${Math.round(volume.volume).toLocaleString()} ${unit}` };
  const tile2 = isHyrox
    ? { label: "Segments", value: `${hyroxDone}/${workout.hyrox!.segments.length} done` }
    : isCardioOnly
      ? cardioKm > 0
        ? { label: "Distance", value: `${formatMeasure(cardioKm)} km` }
        : { label: "Activities", value: `${completedCardio.length} done` }
      : { label: "Sets", value: `${completedSets} done` };

  return (
    <section
      className="relative rounded-2xl border border-[var(--lime)]/30 bg-gradient-to-b from-[var(--lime)]/10 to-[#171916] p-4"
      aria-label="Session complete summary"
    >
      <Button
        type="button"
        variant="ghost"
        size="icon-sm"
        aria-label="Dismiss session summary"
        onClick={onDismiss}
        className="absolute top-2 right-2 min-h-11 min-w-11 text-white/60 hover:text-white"
      >
        <X className="size-4" />
      </Button>
      <div className="pr-10">
        <p className="text-xs font-extrabold uppercase tracking-wider text-[var(--lime)]">Session saved</p>
        <h2 className="mt-0.5 text-lg font-black text-white">{workoutDisplayTitle(workout)}</h2>
        <p className="text-xs text-white/60">
          {formatDate(workout.date)}
          {workout.sessionRpe ? ` · Effort ${workout.sessionRpe}/10` : ""}
        </p>
      </div>
      <div className="mt-3 grid grid-cols-3 gap-2 tabular-nums">
        <div className="rounded-xl border border-white/8 bg-black/25 p-2.5">
          <span className="block text-[10px] font-bold uppercase text-white/55">{tile1.label}</span>
          <strong className="text-sm font-black text-white">{tile1.value}</strong>
        </div>
        <div className="rounded-xl border border-white/8 bg-black/25 p-2.5">
          <span className="block text-[10px] font-bold uppercase text-white/55">{tile2.label}</span>
          <strong className="text-sm font-black text-white">{tile2.value}</strong>
        </div>
        <div className="rounded-xl border border-white/8 bg-black/25 p-2.5">
          <span className="block text-[10px] font-bold uppercase text-white/55">Streak</span>
          <strong className="inline-flex items-center gap-1 text-sm font-black text-[var(--lime)]">
            <Flame className="size-3.5" /> {streakWeeks}w
          </strong>
        </div>
      </div>
      {prCount > 0 && (
        <div className="mt-2.5 flex items-center gap-2 rounded-xl border border-amber-300/25 bg-amber-300/10 px-3 py-2 text-xs font-bold text-amber-100">
          <Trophy className="size-4 shrink-0 text-amber-300" />
          <span>{prCount} new personal {prCount === 1 ? "record" : "records"} logged!</span>
        </div>
      )}
    </section>
  );
}
