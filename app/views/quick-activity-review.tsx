"use client";

import { useEffect, useRef, useState } from "react";
import { ArrowLeft, Check, ChevronDown, Minus, Play, Plus, SlidersHorizontal, Trash2 } from "lucide-react";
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
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import type { ActivitySegment, CardioEntry, CustomExerciseEntry, Unit, WorkoutSession } from "../domain/training-types";
import { ownIconFor } from "../domain/activity-icons";
import { isCrossfit } from "../domain/crossfit";
import { ROUND_TYPES } from "../domain/activity-logging";
import { minutesText, roundedMeasure, roundsText } from "../domain/completion";
import { completeActivity } from "../domain/activity-segments";
import { INTERVAL_TYPES, comparableLaps, lapHeadline, recipeFor, type RunRecipe } from "../domain/interval-run";
import { IntervalRun, IntervalSetup, PlanBar, forgetRunClock, runWasStarted } from "./interval-run";
import { CrossfitCard } from "./crossfit-card";
import { EffortChips } from "./effort-chips";
import { ExerciseThumb } from "./exercise-thumb";
import { PicturePicker, makeOwnActivity, ownActivities } from "./own-activity";
import { DecimalInput, formatDate } from "./shared";

const DISTANCE_TYPES = new Set<CardioEntry["activityType"]>(["run", "walk", "hike", "ruck", "bike", "swim", "row"]);
const METRE_TYPES = new Set<CardioEntry["activityType"]>(["swim", "row"]);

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

/** 27.3 is 27 min 18 sec, not 27:30. Saying it shows a slip at once. */
const clockWords = (minutes: number) => { const seconds = Math.round(minutes * 60), whole = Math.floor(seconds / 60); return `${whole ? `${whole} min ` : ""}${seconds % 60} sec`; };

const RUN_PLACES = ["Run", "Treadmill run"];
const INTERVAL_RUN = "Interval run";
const NO_HISTORY: readonly WorkoutSession[] = [];
const NO_CUSTOM: readonly CustomExerciseEntry[] = [];
const UNNAMED = "Custom activity";
const NOTE_IDEAS: Partial<Record<CardioEntry["activityType"], string>> = { circuit: "Stations, weights, how it felt", force: "Sleds, carries, how it felt", mobility: "Hips, shoulders, foam rolling", grappling: "Drills, sparring, how it felt", water_polo: "Match, practice, drills", swim: "Strokes, drills, how it felt" };
const EDITOR_EXTRAS: Partial<Record<CardioEntry["activityType"], string>> = { circuit: "stations", force: "sleds or carries", mobility: "each drill" };

export function isSimpleQuickActivityWorkout(
  workout: WorkoutSession,
  quickLogActivityId: string | null | undefined,
): boolean {
  if (workout.hyrox || workout.exercises.length > 0 || workout.cardio.length !== 1) return false;
  const activity = workout.cardio[0];
  // CrossFit has its own screen however it was started: from the button, a paste or a plan.
  if (activity && isCrossfit(activity)) return true;
  if (!quickLogActivityId || !activity || activity.id !== quickLogActivityId) return false;
  return !(activity.segments?.length && !INTERVAL_TYPES.has(activity.activityType)) && !activity.efforts?.length && !activity.mobilityMoves?.length;
}

export function QuickActivityReview({
  workout,
  unit,
  backLabel = "Back to today",
  demoMode = false,
  isOffline = false,
  soundEnabled = true,
  history = NO_HISTORY,
  custom = NO_CUSTOM,
  iconStyle = "light",
  onSaveOwn,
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
  soundEnabled?: boolean;
  /** Earlier workouts, to show what the same CrossFit workout went like last time. */
  history?: readonly WorkoutSession[];
  /** Your own exercises and activities, to know whether this one has a button yet. */
  custom?: readonly CustomExerciseEntry[];
  iconStyle?: "light" | "dark";
  onSaveOwn?: (entry: CustomExerciseEntry) => void;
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
  const [intervalsOpen, setIntervalsOpen] = useState(() => workout.cardio[0]?.name === INTERVAL_RUN);
  const [following, setFollowing] = useState(false);
  const [recipe, setRecipe] = useState<RunRecipe>(() => recipeFor(workout.cardio[0]?.activityType ?? "run"));
  // Rounds ticked in one go were never timed, so the plan can still be changed without losing a result.
  const [loggedByHand, setLoggedByHand] = useState(false);
  // An activity without a button is named here; one with a button already has its name.
  const [naming] = useState(() => workout.cardio[0]?.activityType === "other" && !ownActivities(custom).some((entry) => entry.name === workout.cardio[0]?.name));
  const [keepButton, setKeepButton] = useState(true);
  const [ownSlug, setOwnSlug] = useState<string | null>(null);
  const [wodResult, setWodResult] = useState(() => workout.cardio[0] !== undefined && workout.cardio[0].actualDurationMin !== null);
  const [picking, setPicking] = useState(false);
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
      // Pop-up messages live outside the screen, so they read the bar height from the page.
      if (h > 0) document.documentElement.style.setProperty("--top-bar-height", `${h}px`);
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

  const typedName = activity.name === UNNAMED ? "" : activity.name;
  const own = ownActivities(custom).find((entry) => entry.name === activity.name);
  const showDistance = DISTANCE_TYPES.has(activity.activityType) || own?.trackingType === "distance_time" || (activity.activityType === "other" && activity.actualDistanceKm !== null);
  const crossfit = isCrossfit(activity), setup = crossfit && !wodResult;
  const inRounds = !crossfit && ROUND_TYPES.has(activity.activityType) && !activity.segments?.length;
  const rounds = activity.roundsDone ?? 0;
  const roundsTotal = rounds > 0 && activity.roundMinutes ? roundedMeasure(rounds * activity.roundMinutes) : null;
  const usesMetres = METRE_TYPES.has(activity.activityType);
  const distanceValue = activity.actualDistanceKm !== null
    ? (usesMetres ? Math.round(activity.actualDistanceKm * 1000) : activity.actualDistanceKm)
    : null;

  const segments = activity.segments ?? [];
  const intervals = INTERVAL_TYPES.has(activity.activityType) && (intervalsOpen || segments.length > 0);
  const resolved = segments.filter((segment) => segment.status !== "unknown").length;
  const finishedIntervals = segments.length > 0 && resolved === segments.length;
  const canChangePlan = resolved === 0 || loggedByHand;
  const pace = intervals ? "" : paceLine(activity);

  const patchActivity = (changes: Partial<CardioEntry>, workoutName?: string) => {
    setError(null);
    const now = new Date().toISOString();
    onUpdate({
      ...workout,
      ...(workoutName ? { name: workoutName } : {}),
      updatedAt: now,
      cardio: workout.cardio.map((c, idx) =>
        idx === 0 ? { ...c, ...changes, completedAsPlanned: false, updatedAt: now } : c,
      ),
    });
  };

  const buildIntervals = (built: ActivitySegment[], byHand: boolean) => {
    forgetRunClock(activity.id);
    setLoggedByHand(byHand);
    setFollowing(!byHand);
    patchActivity({
      segments: byHand ? built.map((segment) => ({ ...segment, status: "completed" as const })) : built,
      actualDurationMin: null,
      actualDistanceKm: null,
    });
  };
  const changePlan = () => {
    forgetRunClock(activity.id);
    setLoggedByHand(false);
    setFollowing(false);
    setIntervalsOpen(true);
    patchActivity({ segments: [] });
  };
  const chooseKind = (name: string) => {
    if (segments.length) forgetRunClock(activity.id);
    setIntervalsOpen(false);
    setLoggedByHand(false);
    patchActivity({ name, ...(segments.length ? { segments: [] } : {}) });
  };
  const rename = (value: string) => {
    setError(null);
    const now = new Date().toISOString(), name = value.trim() ? value : UNNAMED;
    onUpdate({ ...workout, name: `${name.trim()} session`, updatedAt: now, cardio: workout.cardio.map((c, idx) => idx === 0 ? { ...c, name, updatedAt: now } : c) });
  };

  const chooseIntervals = () => {
    setIntervalsOpen(true);
    if (RUN_PLACES.includes(activity.name)) patchActivity({ name: INTERVAL_RUN });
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
      || rounds > 0
      || Boolean(activity.extraReps)
      || Boolean(activity.tickOnly)
      || Boolean(activity.notes.trim())
      || resolved > 0
      || Boolean(effortTrimmed);
    if (naming && !typedName.trim()) {
      setError("Give it a name first, like Tennis.");
      return;
    }
    if (!hasAnyInput) {
      setError("Enter a duration, distance, or note before saving.");
      return;
    }
    if (segments.length && !segments.some((segment) => segment.kind !== "rest" && (segment.status === "completed" || segment.status === "modified"))) {
      setError("Finish at least one interval before saving.");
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
          idx !== 0 ? c : c.segments?.length
            // Rounds that were not reached are saved as skipped, never as done.
            ? completeActivity({ ...c, effort: effortTrimmed, skipped: false, segments: c.segments.map((segment) => segment.status === "unknown" ? { ...segment, status: "skipped" as const, updatedAt: now } : segment) }, now)
            : { ...c, name: c.name.trim(), effort: effortTrimmed, ...(roundsTotal !== null && c.actualDurationMin === null ? { actualDurationMin: roundsTotal } : {}), completed: true, skipped: false, completedAsPlanned: false, updatedAt: now },
        ),
      };
      const saved = await onFinish(finished) !== false;
      if (saved && crossfit) forgetRunClock(activity.id);
      if (saved && naming && keepButton) onSaveOwn?.(makeOwnActivity(typedName, custom, ownSlug ? { svgSlug: ownSlug } : {}));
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
          <h1 className="text-base font-black text-white">{(crossfit && !/ session$/.test(workout.name) ? workout.name : typedName) || "Something else"}</h1>
          <p className="text-xs text-white/55">
            {formatDate(workout.date)}
            {isOffline && <> · <span role="status">Offline</span></>}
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
        <section aria-label={`Log ${activity.name}`} className="quick-review-card">
          {activity.activityType === "run" && canChangePlan && <div className="choice-chips mb-4" role="group" aria-label="Kind of run">
            {RUN_PLACES.map((name) => <button key={name} type="button" aria-pressed={!intervals && activity.name === name} onClick={() => chooseKind(name)}>{name === "Run" ? "Outside" : "Treadmill"}</button>)}
            <button type="button" aria-pressed={intervals} onClick={chooseIntervals}>Intervals</button>
          </div>}
          {activity.activityType !== "run" && INTERVAL_TYPES.has(activity.activityType) && canChangePlan && <div className="choice-chips mb-4" role="group" aria-label="Kind of session">
            <button type="button" aria-pressed={!intervals} onClick={() => chooseKind(activity.name)}>Steady</button>
            <button type="button" aria-pressed={intervals} onClick={chooseIntervals}>Intervals</button>
          </div>}
          {naming && <div className="own-form-top mb-4">
            <button type="button" className="own-picture" aria-expanded={picking} aria-label="Change picture" onClick={() => setPicking((value) => !value)}>
              <ExerciseThumb name={typedName || "Activity"} svg={ownSlug ?? ownIconFor(typedName)} size={72} iconStyle={iconStyle} /><span>{picking ? "Close" : "Change"}</span>
            </button>
            <label className="field-label">What did you do?<Input value={typedName} maxLength={60} autoComplete="off" enterKeyHint="done" placeholder="Tennis" onChange={(event) => rename(event.target.value)} className="mt-1.5 border-white/10 bg-black/25 text-base" /></label>
          </div>}
          {naming && picking && <PicturePicker value={ownSlug ?? ownIconFor(typedName)} iconStyle={iconStyle} onChange={(slug) => { setOwnSlug(slug); setPicking(false); }} />}
          {crossfit && <CrossfitCard activity={activity} history={history} soundEnabled={soundEnabled} showResult={wodResult} onShowResult={(show) => { setError(null); setWodResult(show); window.scrollTo(0, 0); }} onPatch={patchActivity} />}
          {activity.tickOnly && <p className="text-base font-bold text-white">Nothing to fill in. Save it to tick it off.</p>}
          {inRounds && <div className="round-row" role="group" aria-label="Rounds">
            <span>Rounds</span>
            <Button type="button" variant="ghost" size="icon" aria-label="One round less" disabled={rounds === 0} onClick={() => patchActivity({ roundsDone: rounds - 1 })}><Minus /></Button>
            <output aria-label="Rounds done">{rounds}</output>
            <Button type="button" variant="ghost" size="icon" aria-label="One round more" disabled={rounds >= 100} onClick={() => patchActivity({ roundsDone: rounds + 1 })}><Plus /></Button>
          </div>}
          {intervals && !segments.length && (
            <IntervalSetup kind={activity.activityType === "run" ? "run" : "other"} recipe={recipe} onRecipe={setRecipe} metreStep={activity.activityType === "swim" ? 25 : 100} doneLabel={activity.activityType === "run" ? undefined : "I already did this"} buildLabel={activity.activityType === "run" ? "Start run" : "Start"} onBuild={(built) => buildIntervals(built, false)} onLogDone={(built) => buildIntervals(built, true)} />
          )}
          {segments.length > 0 && (
            <div className="run-intervals">
              <p className="text-base font-bold text-white" role="status">{finishedIntervals
                ? lapHeadline(comparableLaps(segments), segments.filter((segment) => segment.status !== "skipped").length, segments.length)
                : resolved ? `Stopped at interval ${resolved + 1} of ${segments.length}` : "Your plan is ready"}</p>
              <PlanBar segments={segments} captions />
              {!finishedIntervals && <Button type="button" className="min-h-12 w-full bg-[var(--lime)] font-black text-[#11140d] hover:bg-[var(--lime)]/90" onClick={() => setFollowing(true)}><Play /> {resolved || runWasStarted(activity.id) ? `Continue${activity.activityType === "run" ? " run" : ""}` : activity.activityType === "run" ? "Start run" : "Start"}</Button>}
              {canChangePlan && <Button type="button" variant="ghost" className="min-h-11 w-full text-sm font-bold text-white/75" onClick={changePlan}>Change intervals</Button>}
            </div>
          )}
          {!activity.tickOnly && !crossfit && (!intervals || finishedIntervals) && <div className={`activity-numbers grid grid-cols-2 gap-3${intervals ? " mt-4" : ""}`}>
            {showDistance && (
              <label className="field-label">
                {intervals ? "Total distance" : "Distance"} ({usesMetres ? "m" : "km"})
                <DecimalInput
                  min={0}
                  max={usesMetres ? 200000 : 500}
                  entryUnit={usesMetres ? "m" : "km"}
                  value={distanceValue}
                  placeholder={activity.plannedDistanceKm !== null ? String(usesMetres ? Math.round(activity.plannedDistanceKm * 1000) : activity.plannedDistanceKm) : intervals ? "Optional" : "0"}
                  onValueChange={(val) => patchActivity({
                    actualDistanceKm: val === null ? null : (usesMetres ? Number((val / 1000).toFixed(4)) : val),
                  })}
                  className="mt-1.5 min-h-11 border-white/10 bg-black/25"
                />
              </label>
            )}
            {(activity.activityType === "grappling" || activity.activityType === "water_polo") && (
              <label className="field-label">
                Each round (min)
                <DecimalInput min={0} max={600} entryUnit="min" value={activity.roundMinutes ?? null} placeholder="Optional" onValueChange={(value) => patchActivity({ roundMinutes: value ?? undefined })} className="mt-1.5 min-h-11 border-white/10 bg-black/25" />
              </label>
            )}
            <label className="field-label">
              {intervals || inRounds ? "Total time" : "Time"} (min)
              <DecimalInput
                min={0}
                max={1440}
                entryUnit="min"
                value={activity.actualDurationMin}
                placeholder={activity.plannedDurationMin !== null ? String(activity.plannedDurationMin) : roundsTotal !== null ? String(roundsTotal) : intervals ? "Optional" : "0"}
                onValueChange={(actualDurationMin) => patchActivity({ actualDurationMin })}
                className="mt-1.5 min-h-11 border-white/10 bg-black/25"
              />
              {activity.actualDurationMin !== null && Math.round(activity.actualDurationMin * 60) % 60 !== 0 && <span className="time-in-words">{clockWords(activity.actualDurationMin)}</span>}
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
          </div>}
          {pace && <p className="mt-2 text-sm text-white/70" role="status">{pace}, worked out for you</p>}

          {roundsTotal !== null && activity.actualDurationMin === null && <p className="mt-2 text-sm text-white/70" role="status">{roundsText(activity)} is {minutesText(roundsTotal)}, saved as the total time</p>}

          {!setup && (!intervals || resolved > 0) && <>{!activity.tickOnly && <EffortChips effort={activity.effort} onEffort={(effort) => patchActivity({ effort })} />}
          {naming && onSaveOwn && <label className="keep-button"><Checkbox checked={keepButton} onCheckedChange={(value) => setKeepButton(value === true)} /> Give it its own button for next time</label>}

          <details className="activity-extra mt-4" open={extraOpen} onToggle={(event) => setExtraOpen(event.currentTarget.open)}>
            <summary>{activity.tickOnly ? "Notes" : "Exact effort and notes"}<span>Optional</span><ChevronDown aria-hidden="true" /></summary>
            {!activity.tickOnly && <label className="field-label mt-2 block">
              Effort (1–10)
              <Input
                value={activity.effort}
                inputMode="decimal"
                placeholder="7"
                onChange={(event) => patchActivity({ effort: event.target.value })}
                className="mt-1.5 min-h-11 border-white/10 bg-black/25 text-base"
              />
            </label>}
            <label className="field-label mt-3 block">
              Notes
              <Textarea
                value={activity.notes}
                onChange={(event) => patchActivity({ notes: event.target.value })}
                placeholder={NOTE_IDEAS[activity.activityType] ?? (activity.activityType === "other" ? "How it felt" : "Route, weather, how it felt")}
                className="mt-1.5 min-h-16 border-white/10 bg-black/25 text-base"
              />
            </label>
          </details></>}

          {error && (
            <p role="alert" className="mt-3 rounded-xl border border-red-400/35 bg-red-500/10 px-3 py-2 text-xs font-semibold text-red-200">
              {error}
            </p>
          )}

          <div className="mt-4 space-y-2">
            {!setup && (!intervals || resolved > 0) && <Button
              type="button"
              disabled={saving}
              onClick={() => void handleSave()}
              className="min-h-12 w-full bg-[var(--lime)] font-black text-[#11140d] hover:bg-[var(--lime)]/90"
            >
              <Check /> {saving ? "Saving…" : segments.length && !finishedIntervals ? "Save what I did" : `Save ${activity.name === INTERVAL_RUN ? "run" : crossfit ? "CrossFit" : (typedName || "activity").toLowerCase()}`}
            </Button>}
            <Button
              type="button"
              variant="ghost"
              onClick={onOpenFullEditor}
              className="min-h-11 w-full text-xs font-semibold text-white/70 hover:text-white"
            >
              <SlidersHorizontal className="size-3.5" /> Open full editor to add {(!crossfit && EDITOR_EXTRAS[activity.activityType]) || "lifting or more"}
            </Button>
          </div>
        </section>
      </div>
      {following && segments.length > 0 && (
        <IntervalRun
          activity={activity}
          soundEnabled={soundEnabled}
          onProgress={(next) => patchActivity({ segments: next })}
          onFinish={(next) => { setFollowing(false); patchActivity({ segments: next }); }}
          onEdit={() => { if (canChangePlan) changePlan(); else { setFollowing(false); onOpenFullEditor(); } }}
          onClose={() => setFollowing(false)}
        />
      )}
    </div>
  );
}
