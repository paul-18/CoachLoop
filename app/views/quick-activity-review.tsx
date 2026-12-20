"use client";

import { useEffect, useRef, useState } from "react";
import { ArrowLeft, Check, SlidersHorizontal, Trash2 } from "lucide-react";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import type { CardioEntry, Unit, WorkoutSession } from "../domain/training-types";
import { DecimalInput, formatDate } from "./shared";

const DISTANCE_TYPES = new Set<CardioEntry["activityType"]>(["run", "walk", "hike", "ruck", "bike", "swim", "row"]);
const METRE_TYPES = new Set<CardioEntry["activityType"]>(["swim", "row"]);
const COMPLEX_TYPES = new Set<CardioEntry["activityType"]>(["mobility", "force", "circuit"]);

export function isSimpleQuickActivityWorkout(
  workout: WorkoutSession,
  quickLogActivityId: string | null | undefined,
): boolean {
  if (!quickLogActivityId) return false;
  if (workout.hyrox || workout.exercises.length > 0 || workout.cardio.length !== 1) return false;
  const activity = workout.cardio[0];
  if (!activity || activity.id !== quickLogActivityId) return false;
  if (activity.segments?.length || activity.efforts?.length) return false;
  return !COMPLEX_TYPES.has(activity.activityType);
}

export function QuickActivityReview({
  workout,
  unit,
  backLabel = "Back to today",
  demoMode = false,
  onUpdate,
  onFinish,
  onDiscard,
  onBack,
  onOpenFullEditor,
}: {
  workout: WorkoutSession;
  unit: Unit;
  backLabel?: string;
  demoMode?: boolean;
  onUpdate: (workout: WorkoutSession) => void;
  onFinish: (workout: WorkoutSession) => Promise<boolean | void>;
  onDiscard?: () => void;
  onBack: () => void;
  onOpenFullEditor: () => void;
}) {
  const [saving, setSaving] = useState(false);
  const [discardOpen, setDiscardOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const shellRef = useRef<HTMLDivElement>(null);
  const headerRef = useRef<HTMLElement>(null);
  const activity = workout.cardio[0];

  useEffect(() => {
    const shell = shellRef.current;
    const header = headerRef.current;
    if (!shell || !header) return;
    const syncHeaderOffset = () => {
      const h = Math.ceil(header.getBoundingClientRect().height);
      if (h > 0) shell.style.setProperty("--measured-header-height", `${h}px`);
    };
    syncHeaderOffset();
    const observer = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(syncHeaderOffset);
    observer?.observe(header);
    window.addEventListener("resize", syncHeaderOffset);
    return () => {
      observer?.disconnect();
      window.removeEventListener("resize", syncHeaderOffset);
    };
  }, []);
  if (!activity) return null;

  const showDistance = DISTANCE_TYPES.has(activity.activityType);
  const usesMetres = METRE_TYPES.has(activity.activityType);
  const distanceValue = activity.actualDistanceKm !== null
    ? (usesMetres ? Math.round(activity.actualDistanceKm * 1000) : activity.actualDistanceKm)
    : null;

  const patchActivity = (changes: Partial<CardioEntry>) => {
    setError(null);
    const now = new Date().toISOString();
    onUpdate({
      ...workout,
      updatedAt: now,
      cardio: workout.cardio.map((c, idx) =>
        idx === 0 ? { ...c, ...changes, completedAsPlanned: false, updatedAt: now } : c,
      ),
    });
  };

  const handleSave = async () => {
    if (saving) return;
    const effortTrimmed = activity.effort.trim();
    if (effortTrimmed && !/^(?:10(?:\.0)?|[1-9](?:\.[0-9])?)$/.test(effortTrimmed)) {
      setError("Effort must be between 1 and 10.");
      return;
    }
    const hasAnyInput =
      activity.actualDurationMin !== null
      || activity.actualDistanceKm !== null
      || activity.ruckLoad !== null
      || Boolean(activity.notes.trim())
      || Boolean(effortTrimmed);
    if (!hasAnyInput) {
      setError("Enter a duration, distance, or note before saving.");
      return;
    }
    setError(null);
    setSaving(true);
    try {
      const now = new Date().toISOString();
      const finished: WorkoutSession = {
        ...workout,
        updatedAt: now,
        cardio: workout.cardio.map((c, idx) =>
          idx === 0 ? { ...c, effort: effortTrimmed, completed: true, skipped: false, completedAsPlanned: false, updatedAt: now } : c,
        ),
      };
      await onFinish(finished);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save. Your session is retained — retry when storage is available.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div ref={shellRef} className={`workout-shell${demoMode ? " in-demo" : ""}`} data-v156="quick-activity-review">
      <header ref={headerRef} className="workout-header">
        <Button type="button" variant="ghost" size="sm" onClick={onBack} aria-label={backLabel} title={backLabel} className="min-h-11 shrink-0 gap-1.5 px-2 text-white/80 hover:text-white">
          <ArrowLeft className="size-4 shrink-0" />
          <span className="text-xs font-bold sm:hidden">{backLabel === "Back to History" ? "History" : "Back"}</span>
          <span className="hidden text-xs font-bold sm:inline">{backLabel}</span>
        </Button>
        <div className="workout-header-title flex-1">
          <h1 className="text-base font-black text-white">{activity.name}</h1>
          <p className="text-xs text-white/55">{formatDate(workout.date)}</p>
        </div>
        <div className="workout-header-actions flex items-center gap-1.5">
          {onDiscard && (
            <AlertDialog open={discardOpen} onOpenChange={setDiscardOpen}>
              <AlertDialogTrigger asChild>
                <Button type="button" variant="ghost" size="sm" className="min-h-11 text-red-200 hover:bg-red-400/10 hover:text-red-100">
                  <Trash2 className="size-4" /> Discard
                </Button>
              </AlertDialogTrigger>
              <AlertDialogContent className="border-white/10 bg-[#171916] text-white">
                <AlertDialogHeader>
                  <AlertDialogTitle>Discard this workout?</AlertDialogTitle>
                  <AlertDialogDescription className="text-white/60">
                    The active session will be removed. You can undo right after discarding.
                  </AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                  <AlertDialogCancel className="min-h-11 border-white/10 bg-transparent text-white">Keep workout</AlertDialogCancel>
                  <AlertDialogAction variant="destructive" className="min-h-11" onClick={() => { setDiscardOpen(false); onDiscard(); }}>
                    Discard
                  </AlertDialogAction>
                </AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>
          )}
        </div>
      </header>

      <div className="workout-main mx-auto w-full max-w-2xl px-3 sm:px-4">
        <section className="rounded-2xl border border-white/10 bg-[#171916] p-4 sm:p-5">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-lg font-black tracking-[-0.02em] text-white">Log {activity.name}</h2>
            <span className="rounded-full border border-[var(--lime)]/30 bg-[var(--lime)]/10 px-2.5 py-0.5 text-xs font-bold text-[var(--lime)]">
              {formatDate(workout.date)}
            </span>
          </div>

          <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
            <label className="field-label">
              Duration (min)
              <DecimalInput
                min={0}
                max={1440}
                value={activity.actualDurationMin}
                placeholder={activity.plannedDurationMin !== null ? String(activity.plannedDurationMin) : "30"}
                onValueChange={(actualDurationMin) => patchActivity({ actualDurationMin })}
                className="mt-1.5 min-h-11 border-white/10 bg-black/25 text-base"
              />
            </label>

            {showDistance && (
              <label className="field-label">
                Distance ({usesMetres ? "m" : "km"})
                <DecimalInput
                  min={0}
                  max={usesMetres ? 200000 : 500}
                  value={distanceValue}
                  placeholder={activity.plannedDistanceKm !== null ? String(usesMetres ? Math.round(activity.plannedDistanceKm * 1000) : activity.plannedDistanceKm) : "0"}
                  onValueChange={(val) => patchActivity({
                    actualDistanceKm: val === null ? null : (usesMetres ? Number((val / 1000).toFixed(4)) : val),
                  })}
                  className="mt-1.5 min-h-11 border-white/10 bg-black/25 text-base"
                />
              </label>
            )}

            {activity.activityType === "ruck" && (
              <label className="field-label">
                Pack load ({activity.ruckLoadUnit || unit})
                <DecimalInput
                  min={0}
                  max={500}
                  value={activity.ruckLoad}
                  placeholder="35"
                  onValueChange={(ruckLoad) => patchActivity({ ruckLoad })}
                  className="mt-1.5 min-h-11 border-white/10 bg-black/25 text-base"
                />
              </label>
            )}

            <label className="field-label">
              Effort (1–10)
              <Input
                value={activity.effort}
                inputMode="decimal"
                placeholder="7"
                onChange={(event) => patchActivity({ effort: event.target.value })}
                className="mt-1.5 min-h-11 border-white/10 bg-black/25 text-base"
              />
            </label>
          </div>

          <label className="field-label mt-3 block">
            Notes (optional)
            <Textarea
              value={activity.notes}
              onChange={(event) => patchActivity({ notes: event.target.value })}
              placeholder="How it felt, route, weather, or splits…"
              className="mt-1.5 min-h-20 border-white/10 bg-black/25 text-base"
            />
          </label>

          {error && (
            <p role="alert" className="mt-3 rounded-xl border border-red-400/35 bg-red-500/10 px-3 py-2 text-xs font-semibold text-red-200">
              {error}
            </p>
          )}

          <div className="mt-5 space-y-2.5">
            <Button
              type="button"
              disabled={saving}
              onClick={() => void handleSave()}
              className="min-h-12 w-full bg-[var(--lime)] font-black text-[#11140d] hover:bg-[var(--lime)]/90"
            >
              <Check /> {saving ? "Saving…" : `Save ${activity.name.toLowerCase()}`}
            </Button>
            <Button
              type="button"
              variant="ghost"
              onClick={onOpenFullEditor}
              className="min-h-11 w-full text-xs font-semibold text-white/70 hover:text-white"
            >
              <SlidersHorizontal className="size-3.5" /> Open full editor (add lifting or intervals)
            </Button>
          </div>
        </section>
      </div>
    </div>
  );
}
