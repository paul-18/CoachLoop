"use client";

import { useEffect, useRef, useState } from "react";
import { Check, ChevronDown, Minus, Play, Plus, SlidersHorizontal, X } from "lucide-react";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import type { ActivitySegment, CardioEntry, CustomExerciseEntry, Unit, WorkoutSession } from "../domain/training-types";
import { unusualActivityWarning } from "../domain/activity-plausibility";
import { ownIconFor } from "../domain/activity-icons";
import { isCrossfit, wodOf } from "../domain/crossfit";
import { ROUND_TYPES } from "../domain/activity-logging";
import { minutesText, roundedMeasure, roundsText } from "../domain/completion";
import { foldedName } from "../domain/exercise-identity";
import { completeActivity } from "../domain/activity-segments";
import { INTERVAL_TYPES, comparableLaps, lapHeadline, recipeFor, type RunRecipe } from "../domain/interval-run";
import { IntervalRun, IntervalSetup, PlanBar, forgetRunClock, runWasStarted } from "./interval-run";
import { CrossfitCard } from "./crossfit-card";
import { EffortChips, ExactEffortInput } from "./effort-chips";
import { ExerciseThumb } from "./exercise-thumb";
import { PicturePicker, makeOwnActivity, ownActivities, ownPicture } from "./own-activity";
import { ActivityNumbers, DISTANCE_TYPES, METRE_TYPES, lastPace, paceLine } from "./activity-numbers";
import { DecimalInput, formatDate } from "./shared";
import { CoachCue } from "./workout-badges";
import { WorkoutDateDialog } from "./workout-date-dialog";
import { activityTypeSvg } from "../domain/exercise-catalog";
import { useLocalDay } from "../pwa/use-local-day";

export { paceLine };

const HEART_TYPES = new Set<CardioEntry["activityType"]>(["run", "ruck", "hike", "walk", "bike", "swim", "row"]);
const HILL_TYPES = new Set<CardioEntry["activityType"]>(["run", "ruck", "hike", "walk", "bike"]);
const RUN_PLACES = ["Run", "Treadmill run"];
const INTERVAL_RUN = "Interval run";
const NO_HISTORY: readonly WorkoutSession[] = [];
const NO_CUSTOM: readonly CustomExerciseEntry[] = [];
const UNNAMED = "Custom activity";
const NOTE_IDEAS: Partial<Record<CardioEntry["activityType"], string>> = { circuit: "Stations, weights, how it felt", force: "Sleds, carries, how it felt", mobility: "Hips, shoulders, foam rolling", grappling: "Drills, sparring, how it felt", water_polo: "Match, practice, drills", swim: "Strokes, drills, how it felt", yoga: "Style, how it felt", soccer: "Match, practice, how it felt" };
const EDITOR_EXTRAS: Partial<Record<CardioEntry["activityType"], string>> = { circuit: "stations", force: "sleds or carries", mobility: "each drill" };

/** Started from a planned day, or straight from a pasted plan. */
const cameFromPlan = (workout: WorkoutSession) => workout.startedFromPlan === true || workout.source === "fitlog";

/** Logged with a time, a distance or rounds. Stations, sleds and drills need the workout editor. */
const SMALL_TYPES = new Set<CardioEntry["activityType"]>(["run", "walk", "hike", "ruck", "bike", "swim", "row", "yoga", "soccer", "grappling", "water_polo"]);

/** One activity opens on one small screen, whether it was started with a tap, planned, or opened again from History. */
export function isSimpleQuickActivityWorkout(
  workout: WorkoutSession,
  quickLogActivityId: string | null | undefined,
): boolean {
  if (workout.hyrox || workout.exercises.length > 0 || workout.cardio.length !== 1) return false;
  const activity = workout.cardio[0];
  if (!activity || activity.skipped) return false;
  const finished = workout.status === "completed";
  // Notes and effort for the whole workout have no place here.
  if (finished && (workout.notes.trim() || workout.sessionRpe.trim())) return false;
  // CrossFit has its own screen however it was started: from the button, a paste or a plan.
  if (isCrossfit(activity)) return true;
  if (activity.efforts?.length || activity.mobilityMoves?.length) return false;
  if (quickLogActivityId && activity.id === quickLogActivityId) return !(activity.segments?.length && !INTERVAL_TYPES.has(activity.activityType));
  if (activity.segments?.length || activity.intervals.trim() || !(SMALL_TYPES.has(activity.activityType) || (finished && activity.activityType === "other"))) return false;
  return finished || cameFromPlan(workout);
}

export function QuickActivityReview({
  workout: stored,
  editing = false,
  unit,
  backLabel = "Back to today",
  demoMode = false,
  isOffline = false,
  soundEnabled = true,
  history = NO_HISTORY,
  custom = NO_CUSTOM,
  iconStyle = "light",
  onSaveOwn,
  onUpdate: store,
  onFinish,
  onDiscard,
  onBack,
  onOpenFullEditor,
}: {
  workout: WorkoutSession;
  /** A finished one, opened from History. Changes wait here until Save. */
  editing?: boolean;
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
  const [draft, setDraft] = useState<WorkoutSession | null>(null);
  const workout = draft ?? stored;
  const onUpdate = editing ? setDraft : store;
  const [saving, setSaving] = useState(false);
  const [checkedUnusual, setCheckedUnusual] = useState<string | null>(null);
  const [dateOpen, setDateOpen] = useState(false);
  const dateButton = useRef<HTMLButtonElement>(null);
  const [discardOpen, setDiscardOpen] = useState(false);
  const [pendingChange, setPendingChange] = useState<{ change: () => void; title: string; label: string } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [extraOpen, setExtraOpen] = useState(() => Boolean(stored.cardio[0]?.notes.trim()));
  const [intervalsOpen, setIntervalsOpen] = useState(() => workout.cardio[0]?.name === INTERVAL_RUN);
  const [following, setFollowing] = useState(false);
  const [recipe, setRecipe] = useState<RunRecipe>(() => recipeFor(workout.cardio[0]?.activityType ?? "run"));
  // Rounds ticked in one go were never timed, so the plan can still be changed without losing a result.
  const [loggedByHand, setLoggedByHand] = useState(false);
  // An activity without a button is named here; one with a button already has its name.
  const [naming] = useState(() => workout.cardio[0]?.activityType === "other" && !ownActivities(custom).some((entry) => entry.name === workout.cardio[0]?.name));
  // Changing an old one must not add a button nobody asked for.
  const [keepButton, setKeepButton] = useState(!editing);
  const [ownSlug, setOwnSlug] = useState<string | null>(null);
  const [wodResult, setWodResult] = useState(() => editing || (workout.cardio[0] !== undefined && workout.cardio[0].actualDurationMin !== null));
  const [picking, setPicking] = useState(false);
  const shellRef = useRef<HTMLDivElement>(null);
  const headerRef = useRef<HTMLElement>(null);
  const activity = workout.cardio[0];
  const today = useLocalDay();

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
  // "kayaking" typed by hand is the Kayaking button, whatever its capitals.
  const own = activity.activityType === "other" ? ownActivities(custom).find((entry) => foldedName(entry.name) === foldedName(activity.name)) : undefined;
  const showDistance = DISTANCE_TYPES.has(activity.activityType) || own?.trackingType === "distance_time" || (activity.activityType === "other" && activity.actualDistanceKm !== null);
  const crossfit = isCrossfit(activity), setup = crossfit && !wodResult;
  const inRounds = !crossfit && ROUND_TYPES.has(activity.activityType) && !activity.segments?.length;
  const rounds = activity.roundsDone ?? 0;
  const roundsTotal = rounds > 0 && activity.roundMinutes ? roundedMeasure(rounds * activity.roundMinutes) : null;
  const usesMetres = METRE_TYPES.has(activity.activityType);

  const segments = activity.segments ?? [];
  const intervals = INTERVAL_TYPES.has(activity.activityType) && (intervalsOpen || segments.length > 0);
  const resolved = segments.filter((segment) => segment.status !== "unknown").length;
  const finishedIntervals = segments.length > 0 && resolved === segments.length;
  const canChangePlan = resolved === 0 || loggedByHand;
  const planned = [activity.plannedDurationMin !== null ? minutesText(activity.plannedDurationMin) : "", activity.plannedDistanceKm !== null ? usesMetres ? `${Math.round(activity.plannedDistanceKm * 1000)} m` : `${roundedMeasure(activity.plannedDistanceKm)} km` : "", activity.intensity].filter(Boolean).join(" · ");
  const fromPlan = cameFromPlan(workout);
  const hasPlan = !editing && !crossfit && fromPlan && (activity.plannedDurationMin !== null || activity.plannedDistanceKm !== null);
  const picture = own ? ownPicture(own) : crossfit ? "own-crossfit" : activity.activityType === "other" ? ownSlug ?? ownIconFor(typedName) : activityTypeSvg(activity.activityType);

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
  /** The clock and the time so far cannot be brought back, so a run that was started asks first. */
  const askIfRunning = (change: () => void, title = "Change the intervals?", label = "Change intervals") => { if (runWasStarted(activity.id)) setPendingChange({ change, title, label }); else change(); };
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

  const typedSomething = activity.actualDurationMin !== null || activity.actualDistanceKm !== null || rounds > 0 || Boolean(activity.extraReps)
    || Boolean(activity.notes.trim()) || resolved > 0 || Boolean(activity.effort.trim()) || activity.averageHr !== null || activity.elevationM !== null || activity.speedKmh != null;
  const hasAnyInput = typedSomething || Boolean(activity.tickOnly) || (!fromPlan && activity.ruckLoad !== null);
  const asPlanned = hasPlan && !hasAnyInput;
  const started = typedSomething || segments.length > 0 || (!fromPlan && activity.ruckLoad !== null) || (crossfit && (wodOf(activity).moves.length > 0 || runWasStarted(activity.id)));
  const leave = () => { if (editing ? draft !== null : started && Boolean(onDiscard)) setDiscardOpen(true); else onBack(); };

  // Intervals are timed by the app, and a short sprint can be that fast. Only typed totals are asked about.
  const unusual = activity.segments?.length ? null : unusualActivityWarning(activity);
  const askUnusual = unusual !== null && unusual === checkedUnusual;

  const handleSave = async () => {
    if (saving) return;
    const effortTrimmed = activity.effort.trim();
    if (effortTrimmed && !/^(?:10(?:\.0)?|[1-9](?:\.[0-9])?)$/.test(effortTrimmed)) {
      setExtraOpen(true);
      setError("Effort must be between 1 and 10.");
      return;
    }
    if (naming && !typedName.trim()) {
      setError("Give it a name first, like Tennis.");
      return;
    }
    if (!hasAnyInput && !asPlanned && !editing) {
      setError("Enter a duration, distance, or note before saving.");
      return;
    }
    if (segments.length && !segments.some((segment) => segment.kind !== "rest" && (segment.status === "completed" || segment.status === "modified"))) {
      setError("Finish at least one interval before saving.");
      return;
    }
    // Asked once per result: the same numbers save on the next tap.
    if (unusual && unusual !== checkedUnusual) {
      setCheckedUnusual(unusual);
      setError(null);
      return;
    }
    setError(null);
    setSaving(true);
    try {
      const now = new Date().toISOString();
      const finished: WorkoutSession = {
        ...workout,
        ...(naming && own ? { name: `${own.name} session` } : {}),
        updatedAt: now,
        cardio: workout.cardio.map((c, idx) =>
          idx !== 0 ? c : asPlanned ? completeActivity({ ...c, skipped: false }, now) : c.segments?.length
            // Rounds that were not reached are saved as skipped, never as done.
            ? completeActivity({ ...c, effort: effortTrimmed, skipped: false, segments: c.segments.map((segment) => segment.status === "unknown" ? { ...segment, status: "skipped" as const, updatedAt: now } : segment) }, now)
            : { ...c, name: naming && own ? own.name : c.name.trim(), effort: effortTrimmed, ...(roundsTotal !== null && c.actualDurationMin === null ? { actualDurationMin: roundsTotal } : {}), completed: true, skipped: false, completedAsPlanned: editing && c.completedAsPlanned, updatedAt: now },
        ),
      };
      const saved = await onFinish(finished) !== false;
      if (saved && crossfit) forgetRunClock(activity.id);
      if (saved && naming && keepButton && (!own || ownSlug)) onSaveOwn?.(makeOwnActivity(typedName, custom, ownSlug ? { svgSlug: ownSlug } : {}));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save. Your session is retained — retry when storage is available.");
    } finally {
      setSaving(false);
    }
  };

  const fullEditor = <Button type="button" variant="ghost" onClick={() => { if (draft) store(draft); onOpenFullEditor(); }} className="mt-2 min-h-11 w-full text-sm font-semibold text-white/75 hover:text-white">
    <SlidersHorizontal className="size-4" /> Open full editor to add {(!crossfit && EDITOR_EXTRAS[activity.activityType]) || "lifting or more"}
  </Button>;

  return (
    <div ref={shellRef} className={`workout-shell${demoMode ? " in-demo" : ""}`} data-v156="quick-activity-review">
      <header ref={headerRef} className="workout-header">
        <ExerciseThumb key={picture ?? "none"} name={typedName || "Activity"} svg={picture} size={48} iconStyle={iconStyle} />
        <div className="workout-header-title flex-1">
          <h1 className="text-base font-black text-white">{(crossfit && !/ session$/.test(workout.name) ? workout.name : typedName) || "Something else"}</h1>
          <button ref={dateButton} type="button" className="activity-date" onClick={() => setDateOpen(true)}>{workout.date === today ? "Today, " : ""}{formatDate(workout.date)} · Change</button>
          {isOffline && <span role="status" className="activity-offline">Offline</span>}
        </div>
        <Button type="button" variant="ghost" size="icon" onClick={leave} aria-label={backLabel} title={backLabel} className="min-h-11 min-w-11 shrink-0 text-white/85 hover:text-white"><X className="size-5" /></Button>
        <AlertDialog open={discardOpen} onOpenChange={setDiscardOpen}>
          <AlertDialogContent className="border-white/10 bg-[#171916] text-white">
            <AlertDialogHeader>
              <AlertDialogTitle>{editing ? "Leave without saving?" : "Not saved yet"}</AlertDialogTitle>
              <AlertDialogDescription className="text-white/70">{editing ? "Your changes will be lost. What was saved before stays." : "Keep it to finish later, or discard it."}</AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel className="min-h-11 border-white/10 bg-transparent text-white">Go back to it</AlertDialogCancel>
              {editing ? <AlertDialogAction variant="destructive" className="min-h-11" onClick={onBack}>Leave</AlertDialogAction> : <>
                <AlertDialogAction className="min-h-11 bg-white/10 text-white hover:bg-white/15" onClick={onBack}>Keep for later</AlertDialogAction>
                <AlertDialogAction variant="destructive" className="min-h-11" onClick={() => { setDiscardOpen(false); onDiscard?.(); }}>Discard</AlertDialogAction></>}
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
        <AlertDialog open={pendingChange !== null} onOpenChange={(open) => { if (!open) setPendingChange(null); }}>
          <AlertDialogContent className="border-white/10 bg-[#171916] text-white">
            <AlertDialogHeader>
              <AlertDialogTitle>{pendingChange?.title}</AlertDialogTitle>
              <AlertDialogDescription className="text-white/70">{activity.activityType === "run" ? "Your run" : "Your session"} is still going. Its clock stops and the time so far is lost.</AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel className="min-h-11 border-white/10 bg-transparent text-white">Keep {activity.activityType === "run" ? "running" : "going"}</AlertDialogCancel>
              <AlertDialogAction variant="destructive" className="min-h-11" onClick={() => { pendingChange?.change(); setPendingChange(null); }}>{pendingChange?.label}</AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </header>

      {dateOpen && <WorkoutDateDialog workout={workout} open onOpenChange={setDateOpen} onUpdate={(next) => onUpdate({ ...workout, name: next.name, date: next.date })} returnFocus={dateButton} />}
      <div className="workout-main mx-auto w-full max-w-2xl px-3 sm:px-4">
        <section aria-label={`Log ${activity.name}`} className="quick-review-card">
          {!crossfit && activity.coachNotes && <CoachCue text={activity.coachNotes} />}
          {hasPlan && <p className="activity-plan">Plan: {planned}</p>}
          {activity.activityType === "run" && canChangePlan && !editing && !hasPlan && <div className="choice-chips mb-4" role="group" aria-label="Kind of run">
            {RUN_PLACES.map((name) => <button key={name} type="button" aria-pressed={!intervals && activity.name === name} onClick={() => askIfRunning(() => chooseKind(name), `Switch to ${name === "Run" ? "an outside run" : "the treadmill"}?`, "Switch")}>{name === "Run" ? "Outside" : "Treadmill"}</button>)}
            <button type="button" aria-pressed={intervals} onClick={chooseIntervals}>Intervals</button>
          </div>}
          {activity.activityType !== "run" && INTERVAL_TYPES.has(activity.activityType) && canChangePlan && !editing && !hasPlan && <div className="choice-chips mb-4" role="group" aria-label="Kind of session">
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
                : resolved ? `Stopped at interval ${resolved + 1} of ${segments.length}` : runWasStarted(activity.id) ? "Already started" : "Your plan is ready"}</p>
              <PlanBar segments={segments} captions />
              {!finishedIntervals && <Button type="button" className="min-h-12 w-full bg-[var(--lime)] font-black text-[#11140d] hover:bg-[var(--lime)]/90" onClick={() => setFollowing(true)}><Play /> {resolved || runWasStarted(activity.id) ? `Continue${activity.activityType === "run" ? " run" : ""}` : activity.activityType === "run" ? "Start run" : "Start"}</Button>}
              {canChangePlan && <Button type="button" variant="ghost" className="min-h-11 w-full text-sm font-bold text-white/75" onClick={() => askIfRunning(changePlan)}>Change intervals</Button>}
            </div>
          )}
          {!activity.tickOnly && !crossfit && (!intervals || finishedIntervals) && <ActivityNumbers activity={activity} unit={unit} showDistance={showDistance} metres={usesMetres} total={intervals || inRounds} timePlan={roundsTotal} last={lastPace(activity, workout, history)} onPatch={patchActivity} />}

          {roundsTotal !== null && activity.actualDurationMin === null && <p className="mt-2 text-sm text-white/70" role="status">{roundsText(activity)} is {minutesText(roundsTotal)}, saved as the total time</p>}

          {!setup && (!intervals || resolved > 0) && <>{!activity.tickOnly && <EffortChips effort={activity.effort} onEffort={(effort) => patchActivity({ effort })} />}
          {naming && !own && onSaveOwn && <label className="keep-button"><Checkbox checked={keepButton} onCheckedChange={(value) => setKeepButton(value === true)} /> Give it its own button for next time</label>}

          <details className="activity-extra mt-4" open={extraOpen} onToggle={(event) => setExtraOpen(event.currentTarget.open)}>
            <summary>More<span>{activity.tickOnly ? "Notes" : HEART_TYPES.has(activity.activityType) ? "Notes, heart rate" : "Notes"}</span><ChevronDown aria-hidden="true" /></summary>
            <label className="field-label mt-2 block">
              Notes
              <Textarea
                value={activity.notes}
                onChange={(event) => patchActivity({ notes: event.target.value })}
                placeholder={NOTE_IDEAS[activity.activityType] ?? (activity.activityType === "other" ? "How it felt" : "Route, weather, how it felt")}
                className="mt-1.5 min-h-16 border-white/10 bg-black/25 text-base"
              />
            </label>
            {!activity.tickOnly && <div className="activity-extra-grid">
              <label className="field-label">Exact effort (1–10)<ExactEffortInput effort={activity.effort} placeholder="7.5" onEffort={(effort) => patchActivity({ effort })} className="mt-1.5 border-white/10 bg-black/25 text-base" /></label>
              {HEART_TYPES.has(activity.activityType) && <label className="field-label">Average heart rate<DecimalInput min={0} max={300} value={activity.averageHr} placeholder="bpm" onValueChange={(averageHr) => patchActivity({ averageHr })} className="mt-1.5 border-white/10 bg-black/25" /></label>}
              {HILL_TYPES.has(activity.activityType) && <label className="field-label">Climb (m)<DecimalInput min={0} max={10000} entryUnit="m" value={activity.elevationM} placeholder="0" onValueChange={(elevationM) => patchActivity({ elevationM })} className="mt-1.5 border-white/10 bg-black/25" /></label>}
            </div>}
            {fullEditor}
          </details></>}

          {error && (
            <p role="alert" className="mt-3 rounded-xl border border-red-400/35 bg-red-500/10 px-3 py-2 text-xs font-semibold text-red-200">
              {error}
            </p>
          )}

          {askUnusual && <p role="alert" className="activity-warning">{unusual}</p>}

          <div className="mt-4 space-y-2">
            {!setup && (!intervals || resolved > 0) && <Button
              type="button"
              disabled={saving}
              onClick={() => void handleSave()}
              className="min-h-12 w-full bg-[var(--lime)] font-black text-[#11140d] hover:bg-[var(--lime)]/90"
            >
              <Check /> {saving ? "Saving…" : askUnusual ? "Save unusual entry" : asPlanned ? "Done as planned" : editing ? "Save changes" : segments.length && !finishedIntervals ? "Save what I did" : `Save ${activity.name === INTERVAL_RUN ? "run" : crossfit ? "CrossFit" : (typedName || "activity").toLowerCase()}`}
            </Button>}
            {(setup || (intervals && resolved === 0)) && fullEditor}
          </div>
          <p className="save-promise">{editing ? "Your changes are saved when you tap Save." : "Nothing is saved until you tap Save."}</p>
        </section>
      </div>
      {following && segments.length > 0 && (
        <IntervalRun
          activity={activity}
          soundEnabled={soundEnabled}
          onProgress={(next) => patchActivity({ segments: next })}
          onFinish={(next) => { setFollowing(false); patchActivity({ segments: next }); }}
          onEdit={() => { if (canChangePlan) askIfRunning(changePlan); else { setFollowing(false); onOpenFullEditor(); } }}
          onClose={() => setFollowing(false)}
        />
      )}
    </div>
  );
}
