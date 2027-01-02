"use client";

import { UNDO_MS } from "../domain/undo-time";
import { foldedName } from "../domain/exercise-identity";
import { ownActivities } from "./own-activity";
import { Activity, ArrowLeft, Check, ChevronDown, Dumbbell, MoreHorizontal, Sun, Trash2, Volume2, VolumeX } from "lucide-react";
import { ExerciseActivityPicker, ExerciseThumbPreviewDialog } from "./exercise-picker";
import { isUntouchedWorkout, setsToCopy, withCopiedSets } from "../domain/copy-sets";
import { activityTypeSvg, buildWorkoutItemFromCatalog, findCatalogMatch, getCachedExerciseCatalog, loadExerciseCatalog, trackingShortLabel, type CatalogExercise, type PickerCategory } from "../domain/exercise-catalog";
import { loggedNameFor } from "../domain/exercise-suggestions";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { toast } from "sonner";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { DropdownMenu, DropdownMenuTrigger, DropdownMenuContent, DropdownMenuItem } from "@/components/ui/dropdown-menu";
import { Textarea } from "@/components/ui/textarea";
import { ExerciseSubstitution } from "./exercise-substitution";
import { isUnnamedExercise, moveBlock, moveBlockLater, substituteExercise, undoSubstitution, incrementKey, linkSuperset, supersetChoices, undoLinkSuperset, unlinkSuperset } from "../domain/training-workflow";
import { recordTitle, topRecords, workoutPersonalRecords } from "../domain/personal-records";
import { convertWeight, hasAssist, isHelpUnknown, exerciseIdentity, performedReps, performedWeight } from "../domain/training-metrics";
import { FinishCounts } from "./finish-counts";
import { makeBlankExercise, type CardioEntry, type CustomExerciseEntry, type ExerciseBlock, type TrainingSet, type TrainingState, type WorkoutSession } from "../domain/training-types";
import { formatDate, formatDuration, orderedWorkoutBlocks } from "./shared";
import { normalizedBlockOrder } from "../domain/block-order";
import { EffortChips, ExactEffortInput, SetEffortQuestion } from "./effort-chips";
import { WorkoutDateDialog } from "./workout-date-dialog";
import { duplicateExerciseEntries, editedSet, emptyFinishMessage, hasSessionWork, markTypedActivitiesComplete, nextOpenBlock, nextOpenSet, nextRestTarget, roundsBeforeSwap, setDisplayNumbers, shouldPromptForUnconfirmedActuals, supersetGroupExercises, supersetLabels, unconfirmedActualActivities, unconfirmedActualKey, workoutCompletionSummary, workoutProgressCopy, activityStillOpen, nonSubstitutedWorkoutSets, swappedOriginalExerciseMap } from "../domain/completion";
import { moreWeightHint } from "../domain/ready-for-more";
import { setMissingEffort, workingSetsFinished } from "../domain/effort-target";
import { supersetCue } from "../domain/superset-guide";
import { heaviestSoFar, oddWeights, oddWeightText, withFixedWeight } from "../domain/weight-check";
import { unusualSaveLabel, unusualWorkoutWarning } from "../domain/activity-plausibility";
import { hadPlan, planDifferences } from "../domain/plan-review";
import { useWakeLock } from "../pwa/use-wake-lock";
import { suspendRestChime, unlockRestAudio } from "../pwa/rest-chime";
import { exerciseMemory, type PriorEntry } from "../domain/exercise-memory";
import { announceRestComplete, restDeadlineKey, restSourceKey } from "../pwa/rest-notice";
import { segmentMismatch } from "../domain/activity-segments";
import { CoachCue, WorkoutVolume } from "./workout-badges";
import { CardioEditor } from "./activity-editor";
import { TickItem } from "./tick-item";
import { LogAsDialog } from "./log-as-dialog";
import { LOG_AS, activityLogAs, exerciseLogAs, isHoldName, rememberLogAs, withLogAs, type LogAs } from "../domain/log-as";
import { isTimedHold } from "../domain/rep-target";
import { ExerciseEditor, cardProgress, compactSetSummary, plateSpecForExercise } from "./exercise-editor";

const FIRST_QUESTION = "What are you doing first?";

/** The header leaves warm-ups out while there is something else to count; each exercise still shows its own. */
function headerProgress(text: string): string {
  const parts = cardProgress(text).split(" · ");
  const rest = parts.filter((part) => !part.endsWith("warm-up"));
  // Sets and activities together ("3/17 done", as on Today): both in full pushed the bar onto three lines.
  const counts = rest.map((part) => /^(\d+)\/(\d+) /.exec(part));
  if (rest.length > 1 && counts.every(Boolean)) return `${counts.reduce((sum, m) => sum + Number(m![1]), 0)}/${counts.reduce((sum, m) => sum + Number(m![2]), 0)} done`;
  return (rest.length ? rest : parts).join(" · ");
}

export function UnconfirmedActualsPrompt({ activities, onMarkAndFinish, onFinishIncomplete, onReturn, disableFinishIncomplete = false }: {
  activities: Array<{ id: string; name: string }>;
  onMarkAndFinish: () => void;
  onFinishIncomplete: () => void;
  onReturn: () => void;
  disableFinishIncomplete?: boolean;
}) {
  return <div className="grid gap-3">
    <p>These activities have results entered, but they are not marked complete. The numbers stay either way.</p>
    <ul className="list-disc pl-5 text-sm text-white/75">{activities.map((activity) => <li key={activity.id}>{activity.name}</li>)}</ul>
    <div className="grid gap-2">
      <Button type="button" onClick={onMarkAndFinish} className="bg-[var(--lime)] text-[#11140d]">Mark complete and finish</Button>
      <Button type="button" variant="outline" disabled={disableFinishIncomplete} onClick={onFinishIncomplete}>Finish and leave them incomplete</Button>
      <Button type="button" variant="ghost" onClick={onReturn}>Back to the workout</Button>
    </div>
  </div>;
}

export { CoachCue, WorkoutVolume } from "./workout-badges";

type RestNext = { name: string; detail?: string };

function RestTimer({
  next,
  restUntil,
  onChange,
  measureRef,
  soundEnabled = true,
  visualCueEnabled = true,
  onToggleSound,
}: {
  /** The name gives way first, so the set and its numbers stay readable. */
  next: RestNext;
  restUntil: number | null;
  onChange: (value: number | null) => void;
  measureRef?: React.RefObject<HTMLDivElement | null>;
  soundEnabled?: boolean;
  visualCueEnabled?: boolean;
  onToggleSound?: () => void;
}) {
  const [now, setNow] = useState(() => Date.now());
  const [flashing, setFlashing] = useState(false);
  const firedForDeadlineRef = useRef<number | null>(null);
  const flashTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [restTotalSec, setRestTotalSec] = useState(90);
  const lastRestDeadlineRef = useRef<number | null>(null);
  useEffect(() => {
    if (!restUntil) {
      lastRestDeadlineRef.current = null;
      return;
    }
    const rem = Math.max(1, Math.ceil((restUntil - Date.now()) / 1000));
    const isNewDeadline = lastRestDeadlineRef.current !== restUntil;
    lastRestDeadlineRef.current = restUntil;
    if (isNewDeadline) {
      setRestTotalSec(rem);
    }
  }, [restUntil]);
  useEffect(() => () => {
    if (flashTimerRef.current !== null) clearTimeout(flashTimerRef.current);
  }, []);
  // Unlock the shared AudioContext on real gestures (e.g. the "Complete set"
  // tap) so the expiry beep can play later from the timer, not a gesture.
  // With the sound off, the phone's audio is left alone.
  useEffect(() => {
    if (!soundEnabled) return;
    document.addEventListener("pointerdown", unlockRestAudio);
    document.addEventListener("keydown", unlockRestAudio);
    return () => {
      document.removeEventListener("pointerdown", unlockRestAudio);
      document.removeEventListener("keydown", unlockRestAudio);
    };
  }, [soundEnabled]);
  useEffect(() => {
    if (!restUntil) return;
    const tick = () => {
      const time = Date.now();
      setNow(time);
      if (time >= restUntil && document.visibilityState === "visible") {
        if (firedForDeadlineRef.current !== restUntil) {
          firedForDeadlineRef.current = restUntil;
          announceRestComplete(restUntil, soundEnabled, time);
          if (!soundEnabled && visualCueEnabled) {
            if (typeof navigator !== "undefined" && typeof navigator.vibrate === "function") {
              try { navigator.vibrate([120, 80, 180]); } catch { /* Best-effort tactile cue. */ }
            }
            setFlashing(true);
            if (flashTimerRef.current !== null) clearTimeout(flashTimerRef.current);
            flashTimerRef.current = setTimeout(() => {
              setFlashing(false);
              flashTimerRef.current = null;
            }, 950);
          }
        }
        onChange(null);
      }
    };
    tick();
    const whenVisible = () => { if (document.visibilityState === "visible") tick(); };
    const timer = window.setInterval(tick, 250);
    document.addEventListener("visibilitychange", whenVisible);
    window.addEventListener("pageshow", whenVisible);
    window.addEventListener("focus", whenVisible);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", whenVisible);
      window.removeEventListener("pageshow", whenVisible);
      window.removeEventListener("focus", whenVisible);
    };
  }, [restUntil, onChange, soundEnabled, visualCueEnabled]);
  const seconds = restUntil ? Math.ceil((restUntil - now) / 1000) : 0;
  const showBar = Boolean(restUntil && seconds > 0);
  const pct = restTotalSec > 0 ? Math.max(0, Math.min(100, (seconds / restTotalSec) * 100)) : 0;
  if (!showBar && !flashing) return null;
  return (
    <>
      {flashing && <div className="rest-complete-flash" aria-hidden="true" />}
      {showBar && (
        <div className="rest-timer" ref={measureRef}>
          <div className="rest-timer-inner">
            <div className="rest-timer-copy">
              <p className="text-xs font-bold text-white/55">Rest <span className="font-mono text-xl font-black tabular-nums text-white" role="timer" aria-label="Rest remaining">{formatDuration(seconds)}</span></p>
              <p className="rest-next">{next.name ? <><span>Next: {next.name}</span>{next.detail && <span> · {next.detail}</span>}</> : "All work complete"}</p>
            </div>
            <div className="flex shrink-0 items-center gap-1">
              {onToggleSound && <Button type="button" variant="ghost" size="icon-sm" className="min-h-11 min-w-11 text-white/70 hover:bg-white/8 hover:text-white" aria-label={soundEnabled ? "Mute rest timer chime" : "Unmute rest timer chime"} onClick={() => { if (soundEnabled) suspendRestChime(); else unlockRestAudio(); onToggleSound(); }}>{soundEnabled ? <Volume2 className="size-4" /> : <VolumeX className="size-4" />}</Button>}
              <Button variant="ghost" size="sm" onClick={() => onChange(null)}>Skip</Button>
            </div>
          </div>
          <div className="rest-timer-progress" style={{ width: `${pct}%` }} aria-hidden="true" />
        </div>
      )}
    </>
  );
}

export function WorkoutEditor({
  saveStatus,
  workout,
  state,
  onUpdate,
  onUpdateSettings,
  onSaveTemplate,
  onSaveCustomExercise,
  onFinish,
  onDiscard,
  onBack,
  onIncrement,
  demoMode = false,
  isOffline = false,
  quickLogActivityId = null,
  backLabel = "Back to today",
}: {
  workout: WorkoutSession;
  state: TrainingState;
  onUpdate: (workout: WorkoutSession) => void;
  onUpdateSettings?: (update: (settings: TrainingState["settings"]) => TrainingState["settings"]) => void;
  onSaveTemplate?: (workout: WorkoutSession) => void;
  onSaveCustomExercise?: (entry: CustomExerciseEntry) => void;
  saveStatus?: "saving" | "saved" | "error";
  onFinish: (updated?: WorkoutSession) => Promise<boolean | void>;
  onDiscard?: () => void;
  onBack: () => void;
  onIncrement: (key: string, value: number) => void;
  demoMode?: boolean;
  isOffline?: boolean;
  quickLogActivityId?: string | null;
  backLabel?: string;
}) {
  const [substitutionId, setSubstitutionId] = useState<string|null>(null);
  const iconStyle = state.settings.exerciseIconStyle ?? "light";
  const substitutionAnchor = useRef<HTMLButtonElement | null>(null);
  const finishFromMenu = useRef(false);
  const [finishOpen, setFinishOpen] = useState(false);
  const [actualsPromptOpen, setActualsPromptOpen] = useState(false);
  const [finishCandidate, setFinishCandidate] = useState<WorkoutSession | null>(null);
  const acknowledgedActuals = useRef<string | null>(null);
  const finishingRef = useRef(false);
  const renameBeforeEditRef = useRef(workout.name);
  const [finishing, setFinishing] = useState(false);
  const [finishError, setFinishError] = useState("");
  const [renaming, setRenaming] = useState(false);
  const [pendingTemplateSave, setPendingTemplateSave] = useState<WorkoutSession | null>(null);
  const [dateOpen, setDateOpen] = useState(false);
  const [returnToFinishAfterDate, setReturnToFinishAfterDate] = useState(false);
  const [returnToFinishAfterTemplate, setReturnToFinishAfterTemplate] = useState(false);
  const [pickerState, setPickerState] = useState<{ open: boolean; tab: PickerCategory; title: string }>(() => isUntouchedWorkout(workout) ? { open: true, tab: "Recent", title: FIRST_QUESTION } : { open: false, tab: "Recent", title: "Add exercise" });
  const [thumbPreview, setThumbPreview] = useState<{ name: string; svg?: string | null; subtitle?: string } | null>(null);
  const [catalog, setCatalog] = useState<CatalogExercise[]>(() => getCachedExerciseCatalog() ?? []);
  useEffect(() => {
    if (getCachedExerciseCatalog()) return;
    let active = true;
    void loadExerciseCatalog().then((items) => { if (active) setCatalog(items); });
    return () => { active = false; };
  }, []);
  const [collapsedBlockIds, setCollapsedBlockIds] = useState<string[]>([]);
  const [openActivityIds, setOpenActivityIds] = useState<string[]>(() => quickLogActivityId ? [quickLogActivityId] : []);
  const [focusMode, setFocusMode] = useState(false);
  const workoutOptionsRef = useRef<HTMLButtonElement>(null);
  const isEditingHistory = Boolean(workout.completedAt);
  const finishLabel = isEditingHistory ? "Finish editing" : "Finish workout";
  const restStorageKey = restDeadlineKey(workout.id);
  const restFromKey = restSourceKey(workout.id);
  const [restUntil, updateRestUntil] = useState<number | null>(() => {
    if (demoMode) return null;
    try {
      const deadline = Number(localStorage.getItem(restStorageKey));
      if (Number.isFinite(deadline) && deadline > Date.now()) return deadline;
      localStorage.removeItem(restStorageKey);
      localStorage.removeItem(restFromKey);
      return null;
    } catch { return null; }
  });
  const [restFrom, setRestFrom] = useState<{ blockId: string; setId?: string } | null>(() => {
    if (demoMode) return null;
    try {
      const saved = JSON.parse(localStorage.getItem(restFromKey) ?? "null") as { blockId?: string; setId?: string } | null;
      return saved?.blockId ? { blockId: saved.blockId, setId: saved.setId } : null;
    } catch { return null; }
  });
  const [restMuted, setRestMuted] = useState(() => state.settings.restTimerSound === false);
  const soundEnabled = onUpdateSettings ? state.settings.restTimerSound !== false : !restMuted;
  const toggleRestSound = () => {
    if (onUpdateSettings) {
      onUpdateSettings((settings) => ({ ...settings, restTimerSound: settings.restTimerSound === false }));
    } else {
      setRestMuted((muted) => !muted);
    }
  };
  const [discardOpen, setDiscardOpen] = useState(false);
  const setRestUntil = useCallback((deadline: number | null, from?: { blockId: string; setId?: string } | null) => {
    updateRestUntil(deadline);
    if (deadline === null || from !== undefined) setRestFrom(deadline === null ? null : from ?? null);
    if (demoMode) return;
    try {
      if (deadline === null) localStorage.removeItem(restStorageKey);
      else localStorage.setItem(restStorageKey, String(deadline));
      if (deadline === null) localStorage.removeItem(restFromKey);
      else if (from !== undefined) {
        if (from) localStorage.setItem(restFromKey, JSON.stringify(from));
        else localStorage.removeItem(restFromKey);
      }
    } catch { /* The live timer still works if browser storage is unavailable. */ }
  }, [demoMode, restStorageKey, restFromKey]);
  const latestWorkout = useRef(workout);
  const openedWorkoutRef = useRef(workout);
  const dirtyRef = useRef(false);
  useLayoutEffect(() => { latestWorkout.current = workout; }, [workout]);
  useEffect(() => {
    openedWorkoutRef.current = latestWorkout.current;
    dirtyRef.current = false;
  }, [workout.id]);
  const commitUpdate = useCallback((next: WorkoutSession) => {
    dirtyRef.current = true;
    latestWorkout.current = next;
    onUpdate(next);
  }, [onUpdate]);
  const { keepAwakeRequested, setKeepAwakeRequested, wakeLockHeld } = useWakeLock();
  const shellRef = useRef<HTMLDivElement>(null);
  const headerRef = useRef<HTMLElement>(null);
  const restTimerRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const key = `coach-loop-position-${workout.id}`;
    const frame = requestAnimationFrame(() => {
      if (document.activeElement?.matches("input, textarea, select, [contenteditable=true]")) return;
      let saved = 0;
      try { saved = Number(sessionStorage.getItem(key)); } catch { /* Position memory is optional. */ }
      if (Number.isFinite(saved) && saved > 0) window.scrollTo({ top: saved, behavior: "instant" });
    });
    let pending = 0;
    const remember = () => {
      if (document.activeElement?.matches("input, textarea, select, [contenteditable=true]") ||
          (window.visualViewport && window.visualViewport.height < window.innerHeight * 0.75)) return;
      if (pending) return;
      pending = requestAnimationFrame(() => {
        pending = 0;
        if (document.activeElement?.matches("input, textarea, select, [contenteditable=true]") ||
            (window.visualViewport && window.visualViewport.height < window.innerHeight * 0.75)) return;
        try { sessionStorage.setItem(key, String(window.scrollY)); } catch { /* Scrolling still works without storage. */ }
      });
    };
    window.addEventListener("scroll", remember, { passive: true });
    return () => {
      cancelAnimationFrame(frame);
      cancelAnimationFrame(pending);
      window.removeEventListener("scroll", remember);
      if (!document.activeElement?.matches("input, textarea, select, [contenteditable=true]") &&
          (!window.visualViewport || window.visualViewport.height >= window.innerHeight * 0.75)) {
        try { sessionStorage.setItem(key, String(window.scrollY)); } catch { /* Optional position memory. */ }
      }
    };
  // Restore once per opened workout; changes to its sets must not move the screen.
  }, [workout.id]);
  useEffect(() => {
    const shell = shellRef.current;
    const header = headerRef.current;
    if (!shell || !header) return;
    let raf = 0;
    const updateOffsets = () => {
      // Measure content offsets, never the CSS variable sizing the header itself.
      // Otherwise the first orientation's pixel height freezes its safe-area sizing.
      const headerHeight = Math.ceil(header.getBoundingClientRect().height), restHeight = Math.ceil(restTimerRef.current?.getBoundingClientRect().height ?? 0);
      shell.style.setProperty("--measured-header-height", `${headerHeight}px`);
      // Pop-up messages live outside the screen, so they read the bar height from the page.
      document.documentElement.style.setProperty("--top-bar-height", `${headerHeight}px`);
      shell.style.setProperty("--live-rest-height", `${restHeight}px`);
      // The save warning sits outside this screen and has to clear both bars, however tall larger text makes them.
      document.documentElement.style.setProperty("--workout-bars-height", `${headerHeight + restHeight}px`);
    };
    const scheduleOffsets = () => {
      if (raf) return;
      raf = requestAnimationFrame(() => {
        raf = 0;
        updateOffsets();
      });
    };
    updateOffsets();
    const observer = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(scheduleOffsets);
    observer?.observe(header);
    if (restTimerRef.current) observer?.observe(restTimerRef.current);
    window.addEventListener("resize", scheduleOffsets);
    return () => {
      if (raf) cancelAnimationFrame(raf);
      observer?.disconnect();
      window.removeEventListener("resize", scheduleOffsets);
      document.documentElement.style.removeProperty("--workout-bars-height");
    };
  }, [restUntil]);
  const priorWorkouts = useMemo(() => {
    const currentStartedAt = workout.startedAt ?? workout.createdAt;
    return [...state.workouts]
      .filter((item) => {
        if (item.status !== "completed" || item.id === workout.id) return false;
        const itemFinishedAt = item.completedAt ?? item.updatedAt ?? item.createdAt;
        return item.date < workout.date || (item.date === workout.date && itemFinishedAt <= currentStartedAt);
      })
      .sort((a, b) => b.date.localeCompare(a.date) || (b.completedAt ?? b.updatedAt ?? b.createdAt).localeCompare(a.completedAt ?? a.updatedAt ?? a.createdAt));
  }, [state.workouts, workout.id, workout.date, workout.startedAt, workout.createdAt]);
  const priorByExercise = useMemo(() => {
    const historyMap = new Map<string, PriorEntry[]>();
    for (const item of priorWorkouts) {
      for (const exercise of item.exercises) {
        const key = exerciseIdentity(exercise.name, state.exerciseAliases);
        const list = historyMap.get(key) ?? [];
        list.push({ date: item.date, sets: exercise.sets, notes: exercise.notes });
        historyMap.set(key, list);
      }
    }
    return historyMap;
  }, [priorWorkouts, state.exerciseAliases]);
  const previousFor = (name: string) => {
    const identity = exerciseIdentity(name, state.exerciseAliases);
    const prior = priorByExercise.get(identity)?.[0];
    if (!prior) return null;
    const target = workout.exercises.find(e => exerciseIdentity(e.name, state.exerciseAliases) === identity)?.sets.find(s => !s.warmup);
    const work = prior.sets.filter(set => set.completed && !set.warmup && (!target || target.loadType === "unrecorded" || (set.loadType === target.loadType && set.weightMode === target.weightMode)));
    const heaviness = (set: TrainingSet) => convertWeight(performedWeight(set) ?? 0, set.unit, state.settings.defaultUnit) * (hasAssist(set, performedWeight(set)) ? -1 : 1);
    const best = [...work].sort((a, b) => heaviness(b) - heaviness(a) || (Number(performedReps(b)) || 0) - (Number(performedReps(a)) || 0))[0];
    return best ? compactSetSummary([best]) : null;
  };
  const recentHistoryFor = (name: string) => {
    const identity = exerciseIdentity(name, state.exerciseAliases);
    return exerciseMemory(priorByExercise.get(identity) ?? [], state.settings.defaultUnit);
  };

  const collapseOthers = (keepId: string) => {
    const otherExerciseIds = latestWorkout.current.exercises.filter((item) => item.id !== keepId).map((item) => item.id);
    setFocusMode(true);
    setCollapsedBlockIds(otherExerciseIds);
    setOpenActivityIds(latestWorkout.current.cardio.some((item) => item.id === keepId) ? [keepId] : []);
  };

  /** Waits for the finished set to redraw, so the page glides to where the next one really is. */
  const showSet = (id: string) => requestAnimationFrame(() => requestAnimationFrame(() => {
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    document.querySelector(`[data-set-id="${CSS.escape(id)}"]`)?.scrollIntoView({ block: "center", behavior: calm ? "instant" : "smooth" });
  }));

  /** Exercises still to ask about, one at a time. */
  const [effortAsks, setEffortAsks] = useState<Array<{ exerciseId: string; setId: string }>>([]);
  const closeEffort = (exerciseId: string) => setEffortAsks((asks) => asks.some((ask) => ask.exerciseId === exerciseId) ? asks.filter((ask) => ask.exerciseId !== exerciseId) : asks);
  const effortQuestionFor = (exercise: ExerciseBlock, group: ExerciseBlock[]) => {
    if (isEditingHistory || !(group.length ? group : [exercise]).every(workingSetsFinished)) return null;
    // While it is being answered the set already has an effort, and the answer can still be changed.
    // The second half of a superset waits for its turn. Once the question has left, nothing stays behind.
    const ask = effortAsks[0]?.exerciseId === exercise.id ? effortAsks[0] : undefined;
    const set = ask && exercise.sets.find((item) => item.id === ask.setId);
    if (!set) return null;
    return <SetEffortQuestion set={set}
      onClose={() => closeEffort(exercise.id)}
      onEffort={(effort) => {
        const live = latestWorkout.current.exercises.find((item) => item.id === exercise.id);
        if (!live) return;
        const updatedAt = new Date().toISOString();
        dirtyRef.current = true;
        updateExercise({ ...live, updatedAt, sets: live.sets.map((item) => item.id === set.id ? editedSet(item, effort, updatedAt) : item) });
      }} />;
  };

  const [logAsId, setLogAsId] = useState<string | null>(null);
  const logAsExercise = workout.exercises.find((item) => item.id === logAsId), logAsActivity = workout.cardio.find((item) => item.id === logAsId);
  const logAsBlock = logAsExercise ?? logAsActivity;
  const logAsMatch = logAsBlock ? findCatalogMatch(logAsBlock.name, catalog, state.customExercises, state.exerciseAliases) : null;
  const logAsNow = logAsActivity ? activityLogAs(logAsActivity, logAsMatch?.trackingType) : logAsExercise
    ? exerciseLogAs(logAsExercise, isTimedHold(logAsExercise.sets, logAsMatch?.trackingType === "bodyweight_optional_load_time" || (!logAsMatch?.isCustom && isHoldName(logAsExercise.name)))) : null;
  const chooseLogAs = (to: LogAs) => {
    const next = logAsBlock && withLogAs(latestWorkout.current, logAsBlock.id, to);
    setLogAsId(null);
    if (!next) return;
    dirtyRef.current = true;
    commitUpdate(next);
    onSaveCustomExercise?.(rememberLogAs(logAsBlock.name, to, state.customExercises, logAsMatch));
    toast.success(`${logAsBlock.name}: ${LOG_AS.find((choice) => choice.value === to)!.label.toLowerCase()} from now on`);
  };

  const updateExercise = (exercise: ExerciseBlock) => {
    const current = latestWorkout.current;
    const prevExercise = current.exercises.find((item) => item.id === exercise.id);
    const wasDone = Boolean(prevExercise && prevExercise.sets.length > 0 && prevExercise.sets.every((set) => set.completed || set.skipped));
    const isNowDone = exercise.sets.length > 0 && exercise.sets.every((set) => set.completed || set.skipped);
    const next = { ...current, exercises: current.exercises.map((item) => item.id === exercise.id ? exercise : item) };
    latestWorkout.current = next;
    onUpdate(next);
    // In a superset, a finished set sends you to the partner: bring that set on screen.
    const justDone = !isEditingHistory && exercise.sets.some((set) => set.completed && prevExercise?.sets.some((before) => before.id === set.id && !before.completed));
    if (justDone) {
      const group = supersetGroupExercises(next, exercise.supersetId);
      // Only the superset counts here: an exercise left open above it must not hold the page back.
      // A partner with only a skipped warm-up left does not pull the page away from the effort question.
      const partner = group.length > 1 ? nextOpenBlock({ ...next, exercises: group, cardio: [] }, roundsBeforeSwap(next)) : undefined;
      const upNext = partner?.type === "exercise" && partner.exercise.id !== exercise.id && !workingSetsFinished(partner.exercise) ? nextOpenSet(partner.exercise.sets) : undefined;
      if (upNext && partner?.type === "exercise") {
        const partnerId = partner.exercise.id;
        setCollapsedBlockIds((ids) => ids.includes(partnerId) ? ids.filter((id) => id !== partnerId) : ids);
        showSet(upNext.id);
      }
    }
    const doneNow = exercise.sets.some((set) => !set.warmup && set.completed && prevExercise?.sets.some((before) => before.id === set.id && !before.completed));
    if (!workingSetsFinished(exercise)) closeEffort(exercise.id);
    if (!isEditingHistory && doneNow) {
      // A superset asks when the whole pair is done: A1 first, then A2.
      const together = supersetGroupExercises(next, exercise.supersetId), group = together.length ? together : [exercise];
      if (group.every(workingSetsFinished)) setEffortAsks(group.flatMap((item) => { const set = setMissingEffort(item); return set ? [{ exerciseId: item.id, setId: set.id }] : []; }));
    }
    const prevName = prevExercise?.name.trim() ?? "";
    const newName = exercise.name.trim();
    if (newName && exerciseIdentity(newName, state.exerciseAliases) !== exerciseIdentity(prevName, state.exerciseAliases)
      && exerciseIdentity(newName, state.exerciseAliases) !== "new exercise"
      && next.exercises.some((item) => item.id !== exercise.id && exerciseIdentity(item.name, state.exerciseAliases) === exerciseIdentity(newName, state.exerciseAliases))) {
      toast(`“${newName}” is already in this workout — the sets stay separate.`);
    }
    if (restFrom?.blockId === exercise.id) {
      // "Start rest" also works before the set is ticked, so only un-ticking or removing the set ends the rest.
      const activeSet = exercise.sets.find((s) => s.id === restFrom.setId);
      const wasTicked = prevExercise?.sets.some((s) => s.id === restFrom.setId && s.completed);
      if (!activeSet || (wasTicked && !activeSet.completed)) {
        setRestUntil(null);
        setRestFrom(null);
      }
    }
    if (wasDone && !isNowDone) {
      setCollapsedBlockIds((ids) => ids.filter((id) => id !== exercise.id));
      if (restUntil && !nextOpenBlock(next)) {
        setRestUntil(null);
      }
    }
    if (!wasDone && isNowDone) {
      const upcoming = nextOpenBlock(next);
      setCollapsedBlockIds((ids) => [...ids.filter((id) => !(upcoming?.type === "exercise" && id === upcoming.exercise.id) && id !== exercise.id), exercise.id]);
      if (upcoming?.type === "activity") setOpenActivityIds((ids) => ids.includes(upcoming.activity.id) ? ids : [...ids, upcoming.activity.id]);
      if (restUntil && (!upcoming || restFrom?.blockId === exercise.id)) {
        setRestUntil(null);
        setRestFrom(null);
      }
    }
  };
  const updateCardio = (activity: CardioEntry) => {
    const current = latestWorkout.current;
    const prevActivity = current.cardio.find((item) => item.id === activity.id);
    const wasCompleted = Boolean(prevActivity && prevActivity.completed && !prevActivity.skipped && !activityStillOpen(prevActivity));
    const isNowComplete = Boolean(activity.completed && !activity.skipped && !activityStillOpen(activity));
    const stampedActivity = { ...activity, updatedAt: new Date().toISOString() };
    const next = { ...current, cardio: current.cardio.map(item => item.id === activity.id ? stampedActivity : item) };
    latestWorkout.current = next;
    onUpdate(next);
    if (restFrom?.blockId === activity.id) {
      const isTicked = (item?: CardioEntry) => Boolean(item?.efforts?.some((effort) => effort.id === restFrom.setId && effort.completed));
      const isThere = Boolean(activity.efforts?.some((effort) => effort.id === restFrom.setId));
      if (!isNowComplete && (!isThere || (isTicked(prevActivity) && !isTicked(activity)))) {
        setRestUntil(null);
        setRestFrom(null);
      }
    }
    if (wasCompleted && !isNowComplete) {
      if (restUntil && !nextOpenBlock(next)) {
        setRestUntil(null);
      }
    }
    if (!wasCompleted && isNowComplete && (focusMode || current.exercises.length > 0 || collapsedBlockIds.length > 0)) {
      const upcoming = nextOpenBlock(next);
      if (upcoming?.type === "exercise") {
        setCollapsedBlockIds((ids) => ids.filter((id) => id !== upcoming.exercise.id));
      } else if (upcoming?.type === "activity") {
        setOpenActivityIds((ids) => ids.includes(upcoming.activity.id) ? ids : [...ids, upcoming.activity.id]);
      }
    }
  };

  const moveFor = (id: string) => {
    const hidden = swappedOriginalExerciseMap(workout), order = normalizedBlockOrder(workout).filter(block => !hidden.has(block.id));
    const index = order.findIndex(block => block.id === id);
    const move = (direction: "up" | "down") => {
      const current = latestWorkout.current;
      const next = moveBlock(current, id, direction);
      if (next !== current) commitUpdate(next);
    };
    return { canMoveUp: index > 0, canMoveDown: index >= 0 && index < order.length - 1, onMoveUp: () => move("up"), onMoveDown: () => move("down") };
  };

  const removeExercise = (id: string) => {
    const currentWorkout = latestWorkout.current;
    const removed = currentWorkout.exercises.find((item) => item.id === id);
    const index = currentWorkout.exercises.findIndex((item) => item.id === id);
    if (!removed) return;
    const blockIndex = normalizedBlockOrder(currentWorkout).findIndex((block) => block.id === id);
    commitUpdate({ ...currentWorkout, deletedExerciseIds: [...(currentWorkout.deletedExerciseIds ?? []), id], exercises: currentWorkout.exercises.filter((item) => item.id !== id), blockOrder: currentWorkout.blockOrder.filter((block) => block.id !== id) });
    const toastId = toast(`${removed.name} removed`, {
      duration: UNDO_MS, action: {
        label: "Undo",
        onClick: () => {
          toast.dismiss(toastId);
          const current = latestWorkout.current;
          if (current.exercises.some((item) => item.id === removed.id)) return;
          const restored = { ...removed, updatedAt: new Date().toISOString() };
          const exercises = [...current.exercises];
          exercises.splice(Math.min(index, exercises.length), 0, restored);
          const blockOrder = [...normalizedBlockOrder(current)];
          blockOrder.splice(Math.max(0, blockIndex), 0, { type: "exercise", id: restored.id });
          commitUpdate({ ...current, deletedExerciseIds: (current.deletedExerciseIds ?? []).filter((item) => item !== removed.id), exercises, blockOrder });
        },
      },
    });
  };

  const swapExercise = (id: string, name: string, opts: Parameters<typeof substituteExercise>[4]) => {
    const before = latestWorkout.current;
    const next = substituteExercise(before, id, name, state.settings.defaultUnit, opts);
    if (next === before) return;
    commitUpdate(next);
    warnDuplicateName(next, name);
    if (next.exercises.length === before.exercises.length) return;
    const toastId = toast.success(`Swapped to ${name.trim()}${opts?.reason === "gym_busy" ? " for today" : ""}`, { duration: UNDO_MS, action: { label: "Undo", onClick: () => {
      toast.dismiss(toastId);
      const undone = undoSubstitution(latestWorkout.current, before, next);
      if (undone) commitUpdate(undone);
      else toast.info(`${name.trim()} was used or swapped since, so nothing was changed.`);
    } } });
  };

  /** Reorders cards while the one being used stays where it is on the screen. */
  const reorderAround = (exerciseId: string, next: WorkoutSession) => {
    const top = () => [...document.querySelectorAll<HTMLElement>("[data-exercise-id]")].find((card) => card.dataset.exerciseId === exerciseId)?.getBoundingClientRect().top;
    const before = top();
    flushSync(() => commitUpdate(next));
    const after = top();
    if (before !== undefined && after !== undefined) window.scrollBy({ top: after - before, behavior: "instant" });
  };

  const pairExercises = (exerciseId: string, partnerId: string) => {
    const before = latestWorkout.current, linked = linkSuperset(before, exerciseId, partnerId);
    if (linked === before) return;
    reorderAround(exerciseId, linked);
    const group = supersetGroupExercises(linked, linked.exercises.find((item) => item.id === exerciseId)?.supersetId);
    const toastId = toast.success(group.some((item) => item.restSec) ? "Paired. One set of each, then rest." : "Paired. One set of each, in turn.", { duration: UNDO_MS, action: { label: "Undo", onClick: () => {
      toast.dismiss(toastId);
      reorderAround(exerciseId, undoLinkSuperset(latestWorkout.current, before, linked));
    } } });
  };

  const swapRounds = roundsBeforeSwap(workout), nextBlock = nextOpenBlock(workout, swapRounds);
  const nextSet = nextBlock?.type === "exercise" ? nextOpenSet(nextBlock.exercise.sets) : undefined;
  const restTarget = restFrom ? nextRestTarget(workout, restFrom.blockId, restFrom.setId) : undefined;
  const restLabelFor = (name: string, sets: TrainingSet[], setId: string): RestNext => {
    const numbers = setDisplayNumbers(sets);
    const at = sets.findIndex((set) => set.id === setId);
    const targetSet = at >= 0 ? sets[at] : undefined;
    const base = numbers[at]?.label ?? "";
    if (!targetSet) return { name, detail: base };
    const repsText = (targetSet.actualReps || targetSet.plannedReps).trim();
    const weight = targetSet.actualWeight ?? targetSet.plannedWeight;
    const weightText = hasAssist(targetSet, weight) ? `${weight} ${targetSet.unit} assisted` : isHelpUnknown(targetSet, weight) ? "" : targetSet.loadType === "weighted" && weight !== null
      ? `${weight} ${targetSet.unit}${targetSet.weightMode === "per_hand" ? " each" : targetSet.weightMode === "added" ? " added" : ""}`
      : targetSet.loadType === "bodyweight"
        ? (targetSet.weightMode === "added" && weight !== null ? `BW + ${weight} ${targetSet.unit}` : "BW")
        : "";
    const detail = weightText && repsText
      ? `${weightText} × ${repsText}`
      : repsText
        // "45 sec" and "8/side" already say what they are.
        ? /[a-z]/i.test(repsText) ? repsText : `${repsText} ${repsText === "1" ? "rep" : "reps"}`
        : weightText;
    return { name, detail: detail ? `${base} · ${detail}` : base };
  };
  const fallbackTarget: RestNext = nextBlock ? (nextBlock.type === "exercise" && nextSet ? restLabelFor(nextBlock.exercise.name, nextBlock.exercise.sets, nextSet.id) : nextBlock.type === "activity" ? { name: nextBlock.activity.name } : { name: "" }) : { name: "" };
  // "Start rest" before the first set: the set you are resting for is that very one.
  const restingFor = restFrom ? workout.exercises.find((item) => item.id === restFrom.blockId) : undefined;
  const stillOpen = restingFor?.sets.some((set) => set.id === restFrom?.setId && !set.completed && !set.skipped);
  const restNext: RestNext = !restUntil ? { name: "" } : restFrom?.setId && restingFor && !restingFor.supersetId && stillOpen ? restLabelFor(restingFor.name, restingFor.sets, restFrom.setId) : restFrom
    ? !restTarget ? fallbackTarget : restTarget.type === "activity" ? { name: restTarget.activity.name } : restLabelFor(restTarget.exercise.name, restTarget.exercise.sets, restTarget.set.id)
    : fallbackTarget;

  const progress = workoutProgressCopy(workout);
  const headerTotalItems = nonSubstitutedWorkoutSets(workout).filter((s) => !s.warmup).length + workout.cardio.length;
  const headerDoneItems = nonSubstitutedWorkoutSets(workout).filter((s) => !s.warmup && (s.completed || s.skipped)).length + workout.cardio.filter((c) => c.completed || c.skipped).length;
  const headerCompletionPct = headerTotalItems > 0 ? Math.min(100, Math.round((headerDoneItems / headerTotalItems) * 100)) : 0;
  const reviewWorkout = finishCandidate ?? workout;
  const warnDuplicateName = (targetWorkout: WorkoutSession, changedName?: string) => {
    const entries = duplicateExerciseEntries(targetWorkout, state.exerciseAliases);
    if (!entries.length) return;
    const matched = changedName
      ? entries.find(entry => exerciseIdentity(entry.name, state.exerciseAliases) === exerciseIdentity(changedName, state.exerciseAliases))
      : entries[0];
    if (matched) {
      toast.info(`${matched.count === 2 ? `“${matched.name}” appears twice` : `“${matched.name}” appears ${matched.count} times`} in this workout — sets stay separate.`);
    }
  };
  const personalRecords = useMemo(() => workoutPersonalRecords(state, reviewWorkout), [state, reviewWorkout]);
  const supersets = useMemo(() => supersetLabels(workout), [workout]);
  const swappedMap = useMemo(() => swappedOriginalExerciseMap(workout), [workout]);
  const heaviest = useMemo(() => heaviestSoFar(priorWorkouts, state.exerciseAliases), [priorWorkouts, state.exerciseAliases]);
  const [fineWeights, setFineWeights] = useState<ReadonlySet<string>>(new Set());
  const askWeights = useMemo(() => oddWeights(reviewWorkout.exercises, heaviest, state.exerciseAliases, fineWeights), [reviewWorkout.exercises, heaviest, state.exerciseAliases, fineWeights]);
  // A weight still in question is not celebrated yet.
  const newBests = useMemo(() => topRecords([...personalRecords.values()].filter((record) => !askWeights.some((odd) => odd.exerciseId === record.exerciseId)), state.exerciseAliases), [personalRecords, askWeights, state.exerciseAliases]);
  const unusual = [unusualWorkoutWarning(reviewWorkout), ...askWeights.map(oddWeightText)].filter(Boolean).join(" ") || null;
  const skippedSets = nonSubstitutedWorkoutSets(reviewWorkout).filter((s) => s.skipped && !s.completed).length;
  // Same count as the bar at the top: a warm-up you left out is not unfinished work.
  const unfinishedSets = reviewWorkout.exercises.reduce((sum, exercise) => sum + exercise.sets.filter((set) => !set.warmup && !set.completed && !set.skipped).length, 0);
  const unfinishedActivities = reviewWorkout.cardio.filter((activity) => activityStillOpen(activity)).length;
  const differences = useMemo(() => finishOpen && hadPlan(reviewWorkout) ? planDifferences(reviewWorkout) : [], [finishOpen, reviewWorkout]);
  const pendingActuals = unconfirmedActualActivities(workout);
  const updateReviewWorkout = (update: Partial<WorkoutSession>) => {
    const updatedAt = new Date().toISOString();
    commitUpdate({ ...latestWorkout.current, ...update, updatedAt });
    if (finishCandidate) setFinishCandidate({ ...finishCandidate, ...update, updatedAt });
  };
  const openFinish = (fromMenu: boolean) => {
    const current = latestWorkout.current;
    finishFromMenu.current = fromMenu;
    setFinishCandidate(null);
    if (shouldPromptForUnconfirmedActuals(current, acknowledgedActuals.current)) {
      setActualsPromptOpen(true);
      return;
    }
    if (!hasSessionWork(current, { allowFullySkipped: true })) {
      toast.error(emptyFinishMessage(current, { isEditingHistory, context: "live" }));
      return;
    }
    setFinishOpen(true);
  };
  const finishFromActualsPrompt = (markComplete: boolean) => {
    const current = latestWorkout.current;
    const next = markComplete ? markTypedActivitiesComplete(current, unconfirmedActualActivities(current).map((activity) => activity.id)) : current;
    if (!hasSessionWork(next, { allowFullySkipped: true })) {
      toast.error(emptyFinishMessage(next, { context: markComplete ? "mark_failed" : "unconfirmed" }));
      return;
    }
    acknowledgedActuals.current = markComplete ? null : unconfirmedActualKey(current);
    setFinishCandidate(next);
    setActualsPromptOpen(false);
    setFinishError("");
    setFinishOpen(true);
  };

  return (
    <div ref={shellRef} className={`workout-shell ${restUntil ? "has-rest-timer" : ""} ${demoMode ? "in-demo" : ""}`}>
      <header ref={headerRef} className="workout-header">
        <Button variant="ghost" size="sm" onClick={() => { if (dirtyRef.current && latestWorkout.current !== openedWorkoutRef.current) onUpdate(latestWorkout.current); onBack(); }} className="workout-back-btn min-h-11 min-w-11 shrink-0 gap-1 px-2 text-white/80 hover:bg-white/8 hover:text-white" aria-label={backLabel} title={backLabel}><ArrowLeft className="size-4 shrink-0" /><span className="hidden text-xs font-bold sm:inline">{backLabel}</span></Button>
        <div className="workout-header-title min-w-0 flex-1 overflow-hidden">
          {renaming ? <Input autoFocus value={workout.name} onChange={(event) => commitUpdate({ ...latestWorkout.current, name: event.target.value })} onBlur={() => { if (!latestWorkout.current.name.trim()) commitUpdate({ ...latestWorkout.current, name: renameBeforeEditRef.current || "Workout" }); setRenaming(false); }} onKeyDown={(event) => { if (event.key === "Escape") { commitUpdate({ ...latestWorkout.current, name: renameBeforeEditRef.current }); setRenaming(false); } else if (event.key === "Enter") { if (!latestWorkout.current.name.trim()) commitUpdate({ ...latestWorkout.current, name: renameBeforeEditRef.current || "Workout" }); setRenaming(false); } }} aria-label="Workout name" className="h-auto border-0 bg-transparent px-0 py-0 text-[0.95rem] font-black tracking-[-0.03em] shadow-none focus-visible:ring-2 sm:text-lg" /> : <h1 className="truncate text-[0.95rem] font-black leading-tight tracking-[-0.03em] sm:text-lg">{workout.name}</h1>}
          <p className="workout-header-progress mt-1 text-xs text-white/55" title={progress}>
            {headerProgress(progress) || "Nothing to log"}
            {!demoMode && (saveStatus === "error" || saveStatus === "saving")
              ? <> · <span role={saveStatus === "error" ? "alert" : "status"} aria-live="polite">{saveStatus === "error" ? "Not saved · retry" : "Saving…"}</span></>
              : isOffline
                ? <> · <span role="status" aria-live="polite">Offline</span></>
                : null}
          </p>
        </div>
        <div className="workout-header-actions flex shrink-0 items-center gap-0.5"><Button variant="ghost" size="sm" onClick={() => setKeepAwakeRequested((value) => !value)} className={keepAwakeRequested ? "min-h-11 gap-1 px-1.5 bg-[var(--lime)]/10 text-[var(--lime)]" : "min-h-11 gap-1 px-1.5 text-white/60 hover:bg-white/8 hover:text-white"} aria-label={keepAwakeRequested ? "Turn screen wake lock off" : "Keep screen awake"} aria-pressed={keepAwakeRequested} title={keepAwakeRequested && !wakeLockHeld ? "Keep-awake requested; temporarily unavailable" : undefined}><Sun className="size-4" /><span className="hidden text-xs font-bold sm:inline">Awake</span></Button><DropdownMenu><DropdownMenuTrigger asChild><Button ref={workoutOptionsRef} variant="ghost" size="icon-sm" className="min-h-11 min-w-11" aria-label="Workout options"><MoreHorizontal /></Button></DropdownMenuTrigger><DropdownMenuContent align="end" sideOffset={6} collisionPadding={{ top: demoMode ? 120 : 16, bottom: 16 }} className="border-white/10 bg-[#20231e] text-white">{nextBlock && <DropdownMenuItem onSelect={() => collapseOthers(nextBlock.type === "exercise" ? nextBlock.exercise.id : nextBlock.activity.id)}>Show only the current exercise</DropdownMenuItem>}{collapsedBlockIds.length > 0 && <DropdownMenuItem onSelect={() => setCollapsedBlockIds([])}>Open all exercises</DropdownMenuItem>}<DropdownMenuItem onSelect={() => { renameBeforeEditRef.current = latestWorkout.current.name; setRenaming(true); }}>Rename workout</DropdownMenuItem><DropdownMenuItem onSelect={() => setDateOpen(true)}>Change workout date</DropdownMenuItem>{onSaveTemplate && <DropdownMenuItem onSelect={() => setPendingTemplateSave(latestWorkout.current)}>Save as template</DropdownMenuItem>}{onDiscard && <DropdownMenuItem className="text-red-300" onSelect={() => setDiscardOpen(true)}>Discard workout</DropdownMenuItem>}</DropdownMenuContent></DropdownMenu><Button type="button" size="sm" onClick={() => openFinish(false)} className="min-h-11 whitespace-nowrap bg-[var(--lime)] px-2.5 text-center text-xs font-bold text-[#11140d] sm:px-3 sm:text-sm">Review</Button></div>
        <div className="workout-header-progress-bar" style={{ width: `${headerCompletionPct}%` }} aria-hidden="true" />
      </header>

      <ExerciseSubstitution returnFocus={substitutionAnchor} exercise={workout.exercises.find(e=>e.id===substitutionId)??null} state={state} onClose={()=>setSubstitutionId(null)} onSelect={(name, opts)=>{swapExercise(substitutionId!, name, opts);setSubstitutionId(null);}} />
      <RestTimer restUntil={restUntil} onChange={setRestUntil} next={restNext} measureRef={restTimerRef} soundEnabled={soundEnabled} visualCueEnabled={state.settings.restTimerVisualCue === true} onToggleSound={toggleRestSound} />

      <div className="workout-main mx-auto w-full max-w-4xl space-y-4 px-3 pb-40 sm:px-6">
        {workout.coachNotes?.trim() && <CoachCue text={workout.coachNotes} label="Session coach cue" />}
        <details className="log-notes session-personal-notes">
          <summary>{workout.notes.trim() ? `Note · ${workout.notes.trim().slice(0, 42)}${workout.notes.trim().length > 42 ? "…" : ""}` : "Note"}</summary>
          <Textarea
            value={workout.notes}
            onChange={(event) => commitUpdate({ ...latestWorkout.current, notes: event.target.value, updatedAt: new Date().toISOString() })}
            placeholder="Your personal workout notes — kept separate from Coach cues and included when you share a log…"
            aria-label="Your session notes"
            className="border-white/7 bg-black/15 text-base"
          />
        </details>
        {(() => {
          const orderedBlocks = orderedWorkoutBlocks(workout);
          return orderedBlocks.map((block) => {
            if (block.type === "exercise") {
              const refSet = block.exercise.sets.find((s) => !s.completed && !s.skipped) ?? block.exercise.sets[0];
              const supersetGroup = supersetGroupExercises(workout, block.exercise.supersetId);
              const isSuperset = supersetGroup.length > 1;
              const supersetPlates = isSuperset
                ? supersetGroup.flatMap(ex => {
                    const spec = plateSpecForExercise(ex, state.settings.barWeightLb, state.settings.barWeightKg, supersets.get(ex.id));
                    return spec ? [spec] : [];
                  })
                : undefined;
              return (
                <ExerciseEditor
                  key={block.exercise.id}
                  exercise={block.exercise}
                  nextSetId={nextSet?.id}
                  notice={askWeights.filter((odd) => odd.exerciseId === block.exercise.id).map((odd) => (
                  <div key={odd.key} className="odd-weight" role="status">
                    <p><strong>{odd.weight} {odd.unit}?</strong> Your best is {odd.best} {odd.unit}.</p>
                    <div>
                      {odd.fix !== null && <button type="button" className="is-main" onClick={() => { const live = latestWorkout.current.exercises.find((item) => item.id === odd.exerciseId); if (live) { dirtyRef.current = true; updateExercise(withFixedWeight(live, odd)); } }}>Use {odd.fix} {odd.unit}</button>}
                      <button type="button" onClick={() => setFineWeights((fine) => new Set(fine).add(odd.key))}>It’s right</button>
                    </div>
                  </div>
                ))}
                  tipFor={demoMode || workout.completedAt ? undefined : workout.id}
                  previous={previousFor(block.exercise.name)}
                  moreHint={isEditingHistory ? null : moreWeightHint(block.exercise.sets, priorByExercise.get(exerciseIdentity(block.exercise.name, state.exerciseAliases))?.[0]?.sets)}
                  effortQuestion={effortQuestionFor(block.exercise, supersetGroup)}
                  onReview={() => closeEffort(block.exercise.id)}
                  copyChoices={setsToCopy(state, workout, block.exercise)}
                  recentHistory={recentHistoryFor(block.exercise.name)}
                  defaultUnit={state.settings.defaultUnit}
                  barWeightLb={state.settings.barWeightLb}
                  barWeightKg={state.settings.barWeightKg}
                  defaultWeightStepLb={state.settings.defaultWeightStepLb}
                  defaultWeightStepKg={state.settings.defaultWeightStepKg}
                  collapsed={collapsedBlockIds.includes(block.exercise.id)}
                  onToggleCollapse={() => setCollapsedBlockIds((ids) => ids.includes(block.exercise.id) ? ids.filter((id) => id !== block.exercise.id) : [...ids, block.exercise.id])}
                  onCollapseOthers={workout.exercises.length + workout.cardio.length > 1 ? () => collapseOthers(block.exercise.id) : undefined}
                  increment={state.loadIncrements?.[incrementKey(block.exercise.name, refSet?.unit ?? state.settings.defaultUnit, refSet?.weightMode ?? "total", state.exerciseAliases)]?.value ?? 0}
                  onIncrement={value => onIncrement(incrementKey(block.exercise.name, refSet?.unit ?? state.settings.defaultUnit, refSet?.weightMode ?? "total", state.exerciseAliases), value)}
                  onLater={() => { commitUpdate(moveBlockLater(latestWorkout.current, block.exercise.id)); toast.success(supersetGroup.length > 1 ? "Superset moved to the end of this workout" : "Moved to the end of this workout"); }}
                  {...moveFor(block.exercise.id)}
                  onSubstitute={(anchor) => { substitutionAnchor.current = anchor; setSubstitutionId(block.exercise.id); }}
                  onChange={(nextExercise) => { dirtyRef.current = true; updateExercise(nextExercise); }}
                  canRest={!isEditingHistory}
                  onNameBlur={() => warnDuplicateName(latestWorkout.current, block.exercise.name)}
                  onCompleteSet={(setId, seconds) => { if (isEditingHistory) return; if (seconds <= 0) { setRestUntil(null); return; } if (soundEnabled) unlockRestAudio(); setRestUntil(Date.now() + seconds * 1000, { blockId: block.exercise.id, setId }); }}
                  onRemove={() => removeExercise(block.exercise.id)}
                  personalRecords={personalRecords}
                  soundEnabled={soundEnabled}
                  supersetLabel={supersets.get(block.exercise.id)}
                  swapRounds={swapRounds}
                  supersetGroup={isSuperset ? supersetGroup : undefined}
                  supersetCue={isSuperset && !isEditingHistory && nextSet && nextBlock?.type === "exercise" && nextBlock.exercise.id === block.exercise.id ? supersetCue(workout, supersetGroup, block.exercise.id, nextSet.id) : ""}
                  onSupersetRest={isSuperset ? (restSec) => {
                    const current = latestWorkout.current, ids = new Set(supersetGroup.map((item) => item.id)), updatedAt = new Date().toISOString();
                    commitUpdate({ ...current, exercises: current.exercises.map((item) => ids.has(item.id) ? { ...item, restSec, updatedAt } : item) });
                  } : undefined}
                  supersetPlates={supersetPlates}
                  supersetChoices={supersetChoices(workout, block.exercise.id)}
                  onLinkSuperset={(partnerId) => pairExercises(block.exercise.id, partnerId)}
                  onUnlinkSuperset={block.exercise.supersetId ? () => { commitUpdate(unlinkSuperset(latestWorkout.current, block.exercise.id)); toast.success("Superset unlinked"); } : undefined}
                  swappedTo={swappedMap.get(block.exercise.id)}
                  iconStyle={iconStyle}
                  {...(() => {
                    const match = findCatalogMatch(block.exercise.name, catalog, state.customExercises, state.exerciseAliases);
                    return match ? {
                      catalogSvg: match.svg,
                      timedHold: match.trackingType === "bodyweight_optional_load_time" || (!match.isCustom && isHoldName(block.exercise.name)),
                      catalogSubtitle: `${match.category} · ${trackingShortLabel(match.trackingType)}`,
                      onPreviewThumb: setThumbPreview,
                    } : { timedHold: isHoldName(block.exercise.name) };
                  })()}
                  onLogAs={isEditingHistory || isUnnamedExercise(block.exercise.name) ? undefined : () => setLogAsId(block.exercise.id)}
                  suggestedNames={[...new Set([
                    ...state.workouts.flatMap((w) => w.exercises.map((e) => e.name.trim())),
                    "Barbell Bench Press", "Barbell Squat", "Deadlift", "Overhead Press", "Barbell Row", "Pull-ups", "Romanian Deadlift", "Dumbbell Row",
                  ].filter((n) => Boolean(n) && n.toLowerCase() !== "new exercise"))]}
                />
              );
            }
          const removeActivity = () => {
            const current = latestWorkout.current;
            const removed = current.cardio.find((item) => item.id === block.activity.id) ?? block.activity;
            const index = normalizedBlockOrder(current).findIndex((item) => item.id === removed.id);
            commitUpdate({ ...current, deletedActivityIds: [...(current.deletedActivityIds ?? []), removed.id], cardio: current.cardio.filter((item) => item.id !== removed.id), blockOrder: current.blockOrder.filter((item) => item.id !== removed.id) });
            const toastId = toast(`${removed.name} removed`, { duration: UNDO_MS, action: { label: "Undo", onClick: () => {
              toast.dismiss(toastId);
              const latest = latestWorkout.current;
              if (latest.cardio.some((item) => item.id === removed.id)) return;
              const restored = { ...removed, updatedAt: new Date().toISOString() };
              const blockOrder = [...normalizedBlockOrder(latest)];
              blockOrder.splice(Math.max(0, index), 0, { type: "activity", id: restored.id });
              commitUpdate({ ...latest, deletedActivityIds: (latest.deletedActivityIds ?? []).filter((item) => item !== removed.id), cardio: [...latest.cardio, restored], blockOrder });
            } } });
          };
          if (block.activity.tickOnly) return (
            <TickItem
              key={block.activity.id}
              activity={block.activity}
              svg={findCatalogMatch(block.activity.name, catalog, state.customExercises, state.exerciseAliases)?.svg}
              iconStyle={iconStyle}
              isNext={nextBlock?.type === "activity" && nextBlock.activity.id === block.activity.id}
              onChange={(next) => { dirtyRef.current = true; updateCardio(next); }}
              {...moveFor(block.activity.id)}
              onLogAs={isEditingHistory ? undefined : () => setLogAsId(block.activity.id)}
              onRemove={removeActivity}
            />
          );
          return (
            <CardioEditor
              key={block.activity.id}
              demoMode={demoMode}
              soundEnabled={soundEnabled}
              iconStyle={iconStyle}
              activity={block.activity}
              history={state.workouts}
              {...(() => {
                const match = findCatalogMatch(block.activity.name, catalog, state.customExercises, state.exerciseAliases);
                return {
                  catalogSvg: match?.svg || activityTypeSvg(block.activity.activityType),
                  timeOnly: block.activity.activityType === "other" && match?.trackingType === "time" && ownActivities(state.customExercises).some((entry) => foldedName(entry.name) === foldedName(match.name)),
                  catalogSubtitle: match ? `${match.category} · ${trackingShortLabel(match.trackingType)}` : "Activity",
                  onPreviewThumb: setThumbPreview,
                };
              })()}
              isQuickLog={quickLogActivityId === block.activity.id}
              initiallyOpen={quickLogActivityId === block.activity.id}
              askEffort={!isEditingHistory}
              openOverride={openActivityIds.includes(block.activity.id)}
              onOpenChange={(open) => setOpenActivityIds((ids) => open ? (ids.includes(block.activity.id) ? ids : [...ids, block.activity.id]) : ids.filter((id) => id !== block.activity.id))}
              onCollapseOthers={workout.exercises.length + workout.cardio.length > 1 ? () => collapseOthers(block.activity.id) : undefined}
              isNext={nextBlock?.type === "activity" && nextBlock.activity.id === block.activity.id}
              onChange={(nextCardio) => { dirtyRef.current = true; updateCardio(nextCardio); }}
              onCompleteEffort={(seconds, setId) => { if (isEditingHistory) return; if (soundEnabled) unlockRestAudio(); setRestUntil(Date.now() + seconds * 1000, { blockId: block.activity.id, setId }); }}
              onLater={() => { commitUpdate(moveBlockLater(latestWorkout.current, block.activity.id)); toast.success("Moved to the end of this workout"); }}
              {...moveFor(block.activity.id)}
              onLogAs={isEditingHistory || !["other", "force"].includes(block.activity.activityType) || Boolean(block.activity.segments?.length) ? undefined : () => setLogAsId(block.activity.id)}
              onRemove={removeActivity}
            />
          );
          });
        })()}

        <div className="grid grid-cols-2 gap-3">
          <Button
            variant="outline"
            onClick={() => setPickerState({ open: true, tab: "Recent", title: "Add exercise" })}
            className="h-12 border-white/10 bg-white/[0.025] text-white hover:bg-white/6"
          ><Dumbbell /> Add exercise</Button>
          <Button
            variant="outline"
            onClick={() => setPickerState({ open: true, tab: "Activity", title: "Add activity" })}
            className="h-12 border-white/10 bg-white/[0.025] text-white hover:bg-white/6"
          ><Activity /> Add activity</Button>
        </div>

        <ExerciseActivityPicker
          open={pickerState.open}
          onOpenChange={(open) => setPickerState((prev) => ({ ...prev, open }))}
          initialTab={pickerState.tab}
          title={pickerState.title}
          hint={pickerState.title === FIRST_QUESTION ? state.workouts.some((item) => item.status === "completed" && item.exercises.length) ? "Tap one. Your last weights come with it." : "Tap one to start." : undefined}
          state={state}
          workout={workout}
          onAddBlankExercise={() => {
            const cur = latestWorkout.current;
            const exercise = makeBlankExercise(state.settings.defaultUnit, state.settings.defaultRestSec);
            commitUpdate({ ...cur, exercises: [...cur.exercises, exercise], blockOrder: [...cur.blockOrder, { type: "exercise", id: exercise.id }] });
          }}
          onSaveCustomExercise={(entry) => onSaveCustomExercise?.(entry)}
          onAddItems={(items) => {
            if (!items.length) return;
            let cur = latestWorkout.current;
            const built = items.map((item) => {
              const made = buildWorkoutItemFromCatalog(item, state.settings.defaultUnit, state.settings.defaultRestSec);
              return made.kind === "exercise" ? { ...made, exercise: { ...made.exercise, name: loggedNameFor(state, catalog, item) } } : made;
            });
            const isUntouchedPlaceholder = isUntouchedWorkout(cur);
            const placeholderId = cur.exercises[0]?.id;
            let nextExercises = isUntouchedPlaceholder ? [] : [...cur.exercises];
            let nextCardio = [...cur.cardio];
            let nextOrder = isUntouchedPlaceholder
              ? cur.blockOrder.filter((b) => !(b.type === "exercise" && b.id === placeholderId))
              : [...cur.blockOrder];
            const addedActivityIds: string[] = [];
            for (const entry of built) {
              if (entry.kind === "exercise") {
                // The first ones you pick bring your last sets along, in grey until you do them.
                const last = isUntouchedPlaceholder ? setsToCopy(state, cur, entry.exercise).find((choice) => choice.from === "Last time") : undefined;
                nextExercises = [...nextExercises, last ? withCopiedSets(entry.exercise, last, state.settings.defaultUnit) : entry.exercise];
                nextOrder = [...nextOrder, { type: "exercise", id: entry.exercise.id }];
              } else {
                nextCardio = [...nextCardio, entry.activity];
                nextOrder = [...nextOrder, { type: "activity", id: entry.activity.id }];
                addedActivityIds.push(entry.activity.id);
              }
            }
            cur = { ...cur, exercises: nextExercises, cardio: nextCardio, blockOrder: nextOrder };
            commitUpdate(cur);
            if (addedActivityIds.length) {
              setOpenActivityIds((ids) => [...new Set([...ids, ...addedActivityIds])]);
            }
          }}
        />
        {logAsBlock && <LogAsDialog name={logAsBlock.name} now={logAsNow} possible={(to) => withLogAs(workout, logAsBlock.id, to) !== null} onChoose={chooseLogAs} onClose={() => setLogAsId(null)} />}
        <ExerciseThumbPreviewDialog item={thumbPreview} iconStyle={iconStyle} onOpenChange={(open) => { if (!open) setThumbPreview(null); }} />

        <div className="finish-row">
          {onDiscard && <AlertDialog open={discardOpen} onOpenChange={setDiscardOpen}>
            <AlertDialogTrigger asChild>
              <Button variant="ghost" className="min-h-11 min-w-11 text-red-200 hover:bg-red-400/10 hover:text-red-100"><Trash2 /> Discard</Button>
            </AlertDialogTrigger>
            <AlertDialogContent className="border-white/10 bg-[#171916] text-white">
              <AlertDialogHeader><AlertDialogTitle>{workout.startedFromPlan ? "Return this workout to your planned queue?" : "Discard this workout?"}</AlertDialogTitle><AlertDialogDescription className="text-white/60">{workout.startedFromPlan ? "Your progress in this session will be cleared and the planned workout will return to Today." : "The active session will be removed. You can undo right after discarding."}</AlertDialogDescription></AlertDialogHeader>
              <AlertDialogFooter><AlertDialogCancel className="border-white/10 bg-transparent text-white">Keep workout</AlertDialogCancel><AlertDialogAction variant="destructive" onClick={() => { setRestUntil(null); setDiscardOpen(false); onDiscard(); }}>{workout.startedFromPlan ? "Return to planned" : "Discard"}</AlertDialogAction></AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>}
          <AlertDialog open={actualsPromptOpen} onOpenChange={(open) => { if (!finishing) setActualsPromptOpen(open); }}>
            <AlertDialogContent className="border-white/10 bg-[#171916] text-white">
              <AlertDialogHeader><AlertDialogTitle>Results are not marked complete</AlertDialogTitle><AlertDialogDescription className="text-white/60">Choose what to do with the activities below. Nothing is discarded.</AlertDialogDescription></AlertDialogHeader>
              <UnconfirmedActualsPrompt activities={pendingActuals.map((activity) => ({ id: activity.id, name: activity.name }))} disableFinishIncomplete={!hasSessionWork(latestWorkout.current, { allowFullySkipped: isEditingHistory })} onMarkAndFinish={() => { void finishFromActualsPrompt(true); }} onFinishIncomplete={() => { void finishFromActualsPrompt(false); }} onReturn={() => setActualsPromptOpen(false)} />
            </AlertDialogContent>
          </AlertDialog>
          <AlertDialog open={finishOpen} onOpenChange={open => { if (!finishing) setFinishOpen(open); if (!open) { setFinishCandidate(null); acknowledgedActuals.current = null; } if (!open && finishFromMenu.current) queueMicrotask(() => { workoutOptionsRef.current?.focus(); finishFromMenu.current = false; }); }}>
            <Button onClick={() => openFinish(false)} className="h-12 bg-[var(--lime)] px-6 font-black text-[#11140d] hover:bg-[var(--lime)]/90"><Check /> {finishLabel}</Button>
            <AlertDialogContent onEscapeKeyDown={(event) => { if (finishing) event.preventDefault(); }} onCloseAutoFocus={(event) => { if (!finishFromMenu.current) return; event.preventDefault(); workoutOptionsRef.current?.focus(); }} className="max-h-[85dvh] overflow-y-auto border-white/10 bg-[#171916] p-4 text-white sm:p-6">
              <AlertDialogHeader><AlertDialogTitle>{finishLabel}</AlertDialogTitle><AlertDialogDescription className="sr-only">{workoutCompletionSummary(reviewWorkout)}{(() => {
                const remainingParts = [
                  unfinishedSets > 0 ? `${unfinishedSets} unfinished ${unfinishedSets === 1 ? "set" : "sets"}` : "",
                  unfinishedActivities > 0 ? `${unfinishedActivities} unfinished ${unfinishedActivities === 1 ? "activity" : "activities"}` : "",
                ].filter(Boolean);
                if (remainingParts.length > 0) return ` ${remainingParts.join(" and ")} will stay incomplete in history.`;
                return skippedSets ? ` ${skippedSets} ${skippedSets === 1 ? "set" : "sets"} skipped.` : " Everything is complete.";
              })()}</AlertDialogDescription></AlertDialogHeader>
              <FinishCounts workout={reviewWorkout} unfinished={unfinishedSets + unfinishedActivities} />
              {unusual && <p role="status" className="activity-warning">{unusual}</p>}
              {reviewWorkout.cardio.flatMap(activity => { const mismatch = segmentMismatch(activity); return mismatch ? [{ activity, mismatch }] : []; }).map(({ activity, mismatch }) => <p key={activity.id} role="note" className="activity-warning">{activity.name}: {mismatch.message}</p>)}
              <div className="finish-review">
                {newBests.length > 0 && (
                  <div className="finish-pr-banner" role="status">
                    <p className="finish-pr-title">New personal {newBests.length === 1 ? "record" : `records (${newBests.length})`}</p>
                    <ul className="finish-pr-list">
                      {newBests.map((record) => <li key={record.setId}><strong>{recordTitle(record)}</strong> · {record.result}</li>)}
                    </ul>
                  </div>
                )}
                <div className="finish-fields">
                  <EffortChips className="finish-effort-card" effort={reviewWorkout.sessionRpe} onEffort={(sessionRpe) => updateReviewWorkout({ sessionRpe })} />
                  <label className="field-label">Notes · optional<Textarea value={reviewWorkout.notes} onChange={(event) => updateReviewWorkout({ notes: event.target.value })} placeholder="How it felt, anything changed…" className="mt-2 min-h-[5.25rem] border-white/8 bg-black/20" /></label>
                </div>
                {differences.length > 0 && <details className="log-notes"><summary>Changed from plan · {differences.length}</summary><ul className="space-y-1.5 py-2 text-sm text-white/70">{differences.map((change, index) => <li key={index} className="break-words">{change}</li>)}</ul></details>}
                <details className="finish-more">
                  <summary><span>More</span><small>{formatDate(reviewWorkout.date)}</small><ChevronDown aria-hidden="true" /></summary>
                  <div>
                    <label className="field-label">Exact effort, such as 7.5
                    <ExactEffortInput
                      label="Session effort out of 10"
                      effort={reviewWorkout.sessionRpe}
                      placeholder="1–10"
                      onEffort={(sessionRpe) => updateReviewWorkout({ sessionRpe })}
                      className="border-white/10 bg-black/25"
                    />
                    </label>
                <WorkoutVolume workout={reviewWorkout} unit={state.settings.defaultUnit} />
                <Button type="button" variant="outline" onClick={() => { setReturnToFinishAfterDate(true); setFinishOpen(false); setDateOpen(true); }}>Workout date: {formatDate(reviewWorkout.date)} · Change</Button>
                {onSaveTemplate && (
                  <Button type="button" variant="ghost" size="sm" disabled={finishing} onClick={() => { setReturnToFinishAfterTemplate(true); setFinishOpen(false); setPendingTemplateSave(finishCandidate ?? latestWorkout.current); }} className="min-h-11 self-start px-2 text-xs font-semibold text-white/65 underline-offset-4 hover:bg-white/6 hover:text-white hover:underline">
                    Save as template
                  </Button>
                )}
                  </div>
                </details>
              </div>
              {finishError && <p role="alert" className="text-sm text-red-200">{finishError}</p>}
              <AlertDialogFooter><AlertDialogCancel disabled={finishing} className="min-h-11 border-white/10 bg-transparent text-white">{isEditingHistory ? "Keep editing" : "Keep training"}</AlertDialogCancel><AlertDialogAction disabled={finishing} onClick={async event => { event.preventDefault(); if (finishingRef.current) return; finishingRef.current = true; setFinishing(true); setFinishError(""); try { const committed = await onFinish(finishCandidate ?? latestWorkout.current); if (committed !== false) { setRestUntil(null); setFinishOpen(false); setFinishCandidate(null); } } catch { setFinishError("Could not save. Your editable workout is retained. Retry, or keep training and export a backup from Settings."); } finally { finishingRef.current = false; setFinishing(false); } }} className="min-h-11 bg-[var(--lime)] text-[#11140d] hover:bg-[var(--lime)]/90">{unusualSaveLabel(unusual, finishing, !isEditingHistory && !hasSessionWork(reviewWorkout) && hasSessionWork(reviewWorkout, { allowFullySkipped: true }) ? "Finish as skipped" : finishLabel)}</AlertDialogAction></AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        </div>
      </div>
      {pendingTemplateSave && onSaveTemplate && (
        <AlertDialog open={Boolean(pendingTemplateSave)} onOpenChange={(nextOpen) => { if (!nextOpen) { setPendingTemplateSave(null); if (returnToFinishAfterTemplate) { setReturnToFinishAfterTemplate(false); setFinishOpen(true); } } }}>
          <AlertDialogContent className="border-white/10 bg-[#191b18] text-white">
            <AlertDialogHeader>
              <AlertDialogTitle>Save as template?</AlertDialogTitle>
              <AlertDialogDescription className="text-white/65">
                Creates a reusable workout template from “{pendingTemplateSave.name}” without affecting this session.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel className="border-white/10 bg-transparent text-white">Cancel</AlertDialogCancel>
              <AlertDialogAction onClick={() => { onSaveTemplate(pendingTemplateSave); setPendingTemplateSave(null); if (returnToFinishAfterTemplate) { setReturnToFinishAfterTemplate(false); setFinishOpen(true); } }} className="bg-[var(--lime)] font-black text-[#11140d] hover:bg-[var(--lime)]/90">
                Save template
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      )}
      {dateOpen && <WorkoutDateDialog workout={reviewWorkout} open={dateOpen} onOpenChange={(nextOpen) => { setDateOpen(nextOpen); if (!nextOpen && returnToFinishAfterDate) { setReturnToFinishAfterDate(false); setFinishOpen(true); } }} onUpdate={(updated) => updateReviewWorkout({ date: updated.date })} returnFocus={returnToFinishAfterDate ? undefined : workoutOptionsRef} />}
    </div>
  );
}
