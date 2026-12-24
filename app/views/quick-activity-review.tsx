"use client";

import { useEffect, useRef, useState } from "react";
import { ArrowLeft, Check, ChevronDown, SlidersHorizontal, Trash2 } from "lucide-react";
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

/** The three buttons save a number, so charts and the summary for your AI keep working the same way. */
const EFFORT_CHOICES = [
  { label: "Easy", value: "4", from: 1, to: 4.9 },
  { label: "Medium", value: "6", from: 5, to: 7.4 },
  { label: "Hard", value: "8", from: 7.5, to: 10 },
];
const PACE_TYPES = new Set<CardioEntry["activityType"]>(["run", "walk", "hike", "ruck"]);

export function paceLine(activity: Pick<CardioEntry, "activityType" | "actualDurationMin" | "actualDistanceKm">): string {
  const { actualDurationMin: minutes, actualDistanceKm: km } = activity;
  if (!minutes || !km || minutes <= 0 || km <= 0) return "";
  if (PACE_TYPES.has(activity.activityType)) {
    const seconds = Math.round((minutes * 60) / km);
    return seconds < 3600 ? `Pace ${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")} per km` : "";
  }
  if (activity.activityType === "bike") return `Speed ${(km / (minutes / 60)).toFixed(1)} km per hour`;
  if (METRE_TYPES.has(activity.activityType)) {
    const per = activity.activityType === "row" ? 500 : 100;
    const seconds = Math.round((minutes * 60) / (km * 1000 / per));
    return seconds < 3600 ? `Pace ${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")} per ${per} m` : "";
  }
  return "";
}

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
  isOffline = false,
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
  isOffline?: boolean;
  onUpdate: (workout: WorkoutSession) => void;
  onFinish: (workout: WorkoutSession) => Promise<boolean | void>;
  onDiscard?: () => void;
  onBack: () => void;
  onOpenFullEditor: () => void;
}) {
  const [saving, setSaving] = useState(false);
  const [discardOpen, setDiscardOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [extraOpen, setExtraOpen] = useState(() => Boolean(workout.cardio[0]?.notes.trim()));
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

  const pace = paceLine(activity);
  const effortNumber = /^\d+(\.\d+)?$/.test(activity.effort.trim()) ? Number(activity.effort) : null;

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
      setExtraOpen(true);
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
        <Button type="button" variant="ghost" size="sm" onClick={onBack} aria-label={backLabel} title={backLabel} className="min-h-11 min-w-11 shrink-0 gap-1.5 px-2 text-white/80 hover:text-white">
          <ArrowLeft className="size-4 shrink-0" />
          <span className="hidden text-xs font-bold sm:inline">{backLabel}</span>
        </Button>
        <div className="workout-header-title flex-1">
          <h1 className="text-base font-black text-white">{activity.name}</h1>
          <p className="text-xs text-white/55">
            {formatDate(workout.date)}
            {isOffline && <> · <span role="status" className="font-semibold text-amber-300">Offline · saved locally</span></>}
          </p>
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
        <section aria-label={`Log ${activity.name}`} className="rounded-2xl border border-white/10 bg-[#171916] p-4">
          {activity.activityType === "run" && <div className="choice-chips mb-4" role="group" aria-label="Kind of run">
            {["Run", "Treadmill run"].map((name) => <button key={name} type="button" aria-pressed={activity.name === name} onClick={() => patchActivity({ name })}>{name === "Run" ? "Outside" : "Treadmill"}</button>)}
            <button type="button" aria-pressed={false} onClick={onOpenFullEditor}>Intervals</button>
          </div>}
          <div className="activity-numbers grid grid-cols-2 gap-3">
            {showDistance && (
              <label className="field-label">
                Distance ({usesMetres ? "m" : "km"})
                <DecimalInput
                  min={0}
                  max={usesMetres ? 200000 : 500}
                  entryUnit={usesMetres ? "m" : "km"}
                  value={distanceValue}
                  placeholder={activity.plannedDistanceKm !== null ? String(usesMetres ? Math.round(activity.plannedDistanceKm * 1000) : activity.plannedDistanceKm) : "0"}
                  onValueChange={(val) => patchActivity({
                    actualDistanceKm: val === null ? null : (usesMetres ? Number((val / 1000).toFixed(4)) : val),
                  })}
                  className="mt-1.5 min-h-11 border-white/10 bg-black/25"
                />
              </label>
            )}
            <label className="field-label">
              Time (min)
              <DecimalInput
                min={0}
                max={1440}
                entryUnit="min"
                value={activity.actualDurationMin}
                placeholder={activity.plannedDurationMin !== null ? String(activity.plannedDurationMin) : "0"}
                onValueChange={(actualDurationMin) => patchActivity({ actualDurationMin })}
                className="mt-1.5 min-h-11 border-white/10 bg-black/25"
              />
            </label>
            {activity.activityType === "ruck" && (
              <label className="field-label">
                Pack weight ({activity.ruckLoadUnit || unit})
                <DecimalInput
                  min={0}
                  max={500}
                  entryUnit={activity.ruckLoadUnit}
                  value={activity.ruckLoad}
                  placeholder="0"
                  onValueChange={(ruckLoad) => patchActivity({ ruckLoad })}
                  className="mt-1.5 min-h-11 border-white/10 bg-black/25"
                />
              </label>
            )}
          </div>
          {pace && <p className="mt-2 text-sm text-white/70" role="status">{pace}, worked out for you</p>}

          <fieldset className="mt-5">
            <legend className="text-base font-bold text-white">How hard was it?</legend>
            <div className="choice-chips mt-2">
              {EFFORT_CHOICES.map((choice) => {
                const on = effortNumber !== null && effortNumber >= choice.from && effortNumber <= choice.to;
                return <button key={choice.label} type="button" aria-pressed={on} onClick={() => patchActivity({ effort: on ? "" : choice.value })}>{choice.label}</button>;
              })}
            </div>
          </fieldset>

          <details className="activity-extra mt-4" open={extraOpen} onToggle={(event) => setExtraOpen(event.currentTarget.open)}>
            <summary>Exact effort and notes<span>Optional</span><ChevronDown aria-hidden="true" /></summary>
            <label className="field-label mt-2 block">
              Effort (1–10)
              <Input
                value={activity.effort}
                inputMode="decimal"
                placeholder="7"
                onChange={(event) => patchActivity({ effort: event.target.value })}
                className="mt-1.5 min-h-11 border-white/10 bg-black/25 text-base"
              />
            </label>
            <label className="field-label mt-3 block">
              Notes
              <Textarea
                value={activity.notes}
                onChange={(event) => patchActivity({ notes: event.target.value })}
                placeholder="Route, weather, how it felt"
                className="mt-1.5 min-h-16 border-white/10 bg-black/25 text-base"
              />
            </label>
          </details>

          {error && (
            <p role="alert" className="mt-3 rounded-xl border border-red-400/35 bg-red-500/10 px-3 py-2 text-xs font-semibold text-red-200">
              {error}
            </p>
          )}

          <div className="mt-4 space-y-2">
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
              <SlidersHorizontal className="size-3.5" /> Open full editor to add lifting or more
            </Button>
          </div>
        </section>
      </div>
    </div>
  );
}
