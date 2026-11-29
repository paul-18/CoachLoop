import { useCallback, useRef, useState } from "react";
import { toast } from "sonner";
import { validMeasurementDate } from "../domain/training-workflow";
import { reschedulePlannedWorkout } from "../domain/plan-review";
import { selectedActiveWorkout, startWorkoutState, resumeWorkoutState, finishWorkoutState, discardWorkoutState, skipPlannedWorkoutState } from "../domain/workout-transitions";
import { repeatWorkoutDraft, replanWorkoutDraft, templateWorkoutDraft } from "../domain/workout-copy";
import { makeCardio, makeWorkout, type CardioEntry, type WorkoutSession } from "../domain/training-types";
import { formatDate, type MainView } from "../views/shared";
import { hasSessionWork, isWorkoutFullySkipped } from "../domain/completion";
import type { useTrainingPersistence } from "../persistence/use-training-persistence";
import type { LeaveTodayInfo } from "./use-shell-navigation";

type NavigateTabFn = (value: MainView, options?: { preserveCalendar?: boolean; preserveScroll?: boolean; scrollTop?: number | null; skipLeaveToday?: boolean }) => void;

export function useWorkoutController(
  persistence: ReturnType<typeof useTrainingPersistence>,
  navigateTab: NavigateTabFn,
  pushEditorHistory?: () => void,
  queuePendingScroll?: (top: number | null) => void,
) {
  const { displayedState, applyProjectedUpdate, saveRecoveryCopy, commitState, liveStateRef, demoActive } = persistence;
  const [workoutOpen, setWorkoutOpen] = useState(false);
  const [editingWorkoutId, setEditingWorkoutId] = useState<string | null>(null);
  const editingWorkoutIdRef = useRef<string | null>(null);
  editingWorkoutIdRef.current = editingWorkoutId;
  const historyScrollRef = useRef<number | null>(null);
  const [importOpen, setImportOpen] = useState(false);
  const [importDraft, setImportDraft] = useState("");
  const [importListFirst, setImportListFirst] = useState(false);
  const [hyroxOpen, setHyroxOpen] = useState(false);
  const [coachOpen, setCoachOpen] = useState(false);
  const [lastImportId, setLastImportId] = useState<string | null>(null);
  const [skipWorkoutId, setSkipWorkoutId] = useState<string | null>(null);
  const [quickLogActivityId, setQuickLogActivityId] = useState<string | null>(null);
  const skipWorkout = displayedState.workouts.find((workout) => workout.id === skipWorkoutId) ?? null;
  const activeWorkout = selectedActiveWorkout(displayedState);
  const activeChoices = displayedState.workouts.filter((workout) => workout.status === "active");
  const editingWorkout = displayedState.workouts.find((workout) => workout.id === editingWorkoutId && workout.status === "completed") ?? null;
  const displayedWorkout = editingWorkout ?? activeWorkout;

  const closeEditor = useCallback(() => {
    editingWorkoutIdRef.current = null;
    setEditingWorkoutId(null);
    setWorkoutOpen(false);
    setQuickLogActivityId(null);
  }, []);

  const openActiveWorkout = useCallback(() => {
    setEditingWorkoutId(null);
    setWorkoutOpen(true);
    pushEditorHistory?.();
    if (typeof window !== "undefined") window.scrollTo({ top: 0, behavior: "instant" });
  }, [pushEditorHistory]);

  const putWorkout = (workout: WorkoutSession) =>
    applyProjectedUpdate((current) => ({ ...current, workouts: current.workouts.map((item) => item.id === workout.id ? { ...workout, updatedAt: new Date().toISOString() } : item) }));

  const startWorkout = async (workout: WorkoutSession, options?: { preserveDate?: boolean }) => {
    const before = liveStateRef.current;
    setEditingWorkoutId(null);
    await commitState(current => startWorkoutState(current, workout, undefined, undefined, undefined, options));
    navigateTab("today");
    setWorkoutOpen(true);
    pushEditorHistory?.();
    if (typeof window !== "undefined") window.scrollTo({ top: 0, behavior: "instant" });
    saveRecoveryCopy(before, "before-start");
  };

  const savePlannedWorkout = async (workout: WorkoutSession) => {
    if (liveStateRef.current.workouts.some(w => w.id === workout.id)) return;
    const planned: WorkoutSession = {
      ...workout,
      status: "planned",
      startedAt: null,
      completedAt: null,
      skippedAt: null,
      skipReason: "",
      updatedAt: new Date().toISOString(),
    };
    await commitState((current) => ({ ...current, workouts: [planned, ...current.workouts] }));
    if (workout.source === "fitlog") setLastImportId(workout.id);
    toast.success("Workout saved for later");
  };

  const startPlannedWorkout = (id: string) => {
    const workout = liveStateRef.current.workouts.find((item) => item.id === id && item.status === "planned");
    if (!workout) return;
    if (workout.isTemplate) {
      if (liveStateRef.current.activeWorkoutId) {
        toast.error("Finish the active workout first");
        return;
      }
      const copy = repeatWorkoutDraft(workout);
      void startWorkout(copy).catch(saveFailure);
      return;
    }
    void startWorkout(workout).catch(saveFailure);
  };

  const saveAsTemplate = (idOrWorkout: string | WorkoutSession) => {
    if (demoActive) { toast.error("Exit demo before saving a template"); return; }
    const source = typeof idOrWorkout === "string"
      ? liveStateRef.current.workouts.find((item) => item.id === idOrWorkout)
      : idOrWorkout;
    if (!source) return;
    const template = templateWorkoutDraft(source);
    void commitState((current) => ({ ...current, workouts: [template, ...current.workouts] }))
      .then(() => toast.success("Saved to workout templates"))
      .catch(saveFailure);
  };

  const reschedulePlan = (id: string, date: string) => {
    if (!validMeasurementDate(date)) return toast.error("Choose a valid plan date");
    void commitState((current) => ({ ...current, workouts: current.workouts.map((item) => item.id === id && item.status === "planned" ? reschedulePlannedWorkout(item, date, new Date().toISOString()) : item) }))
      .then(() => toast.success(`Plan moved to ${formatDate(date)}`))
      .catch(saveFailure);
  };

  const skipPlannedWorkout = async (id: string, reason: string, importReplacement: boolean): Promise<boolean> => {
    const skippedAt = new Date().toISOString();
    const beforeSkip = liveStateRef.current;
    if (!beforeSkip.workouts.some((workout) => workout.id === id && workout.status === "planned")) return false;
    saveRecoveryCopy(beforeSkip, "before-skip");
    let didSkip = false;
    try {
      await commitState((current) => {
        const next = skipPlannedWorkoutState(current, id, reason, skippedAt);
        if (next === current) return current;
        didSkip = true;
        return next;
      });
      if (!didSkip) return false;
      toast.success("Workout marked skipped");
      if (importReplacement) window.setTimeout(() => setImportOpen(true), 0);
      return true;
    } catch (error) {
      saveFailure(error);
      return false;
    }
  };

  const saveFailure = (error: unknown) => toast.error(`${error instanceof Error ? error.message : "Could not save"}. Your draft is retained; retry when storage is available.`);
  const startBlank = () => { setQuickLogActivityId(null); const current = liveStateRef.current; void startWorkout(makeWorkout(current.settings.defaultUnit, current.settings.defaultRestSec)).catch(saveFailure); };
  const quickCardio = (type: CardioEntry["activityType"]) => {
    const current = liveStateRef.current;
    const workout = makeWorkout(current.settings.defaultUnit, current.settings.defaultRestSec, `${makeCardio(type).name} session`);
    const activity = makeCardio(type);
    workout.exercises = [];
    workout.cardio = [activity];
    workout.blockOrder = [{ type: "activity", id: activity.id }];
    setQuickLogActivityId(activity.id);
    void startWorkout(workout).catch(saveFailure);
  };

  const finishWorkout = async (updatedWorkout?: WorkoutSession): Promise<boolean> => {
    const finishingWorkout = updatedWorkout ?? selectedActiveWorkout(liveStateRef.current);
    if (!finishingWorkout) return false;
    if (!hasSessionWork(finishingWorkout)) {
      toast.error("Nothing is marked complete yet — complete at least one set or activity, or discard this workout.");
      return false;
    }
    const next = await commitState(current => finishWorkoutState(current, finishingWorkout));
    saveRecoveryCopy(next, "workout-complete");
    setWorkoutOpen(false);
    setEditingWorkoutId(null);
    setQuickLogActivityId(null);
    navigateTab("history");
    toast.success(finishingWorkout.completedAt ? "History edit saved" : "Workout saved");
    return true;
  };

  const discardWorkout = () => {
    // Resolve the target inside the updater so a stale render-closure id can
    // never discard the wrong session; leaveEditor() clears workoutOpen,
    // editingWorkoutId and quickLogActivityId (a quick-log id left behind
    // would leak into the next opened workout).
    void commitState(current => {
      const target = selectedActiveWorkout(current);
      if (!target) throw new Error("Only an unfinished workout can be discarded");
      return discardWorkoutState(current, target.id);
    }).then(() => {
      leaveEditor();
      toast.success("Workout discarded");
    }).catch(saveFailure);
  };

  const editWorkout = (id: string) => {
    if (!liveStateRef.current.workouts.some((item) => item.id === id && item.status === "completed")) return;
    historyScrollRef.current = window.scrollY;
    setEditingWorkoutId(id);
    setWorkoutOpen(true);
    navigateTab("today");
    if (typeof window !== "undefined") window.scrollTo({ top: 0, behavior: "instant" });
  };
  const leaveEditor = useCallback((info?: LeaveTodayInfo) => {
    const returningToHistory = Boolean(editingWorkoutIdRef.current);
    const savedHistoryScroll = historyScrollRef.current;
    historyScrollRef.current = null;
    closeEditor();
    const fromPopState = Boolean(info && info.fromPopState);
    if (fromPopState) {
      if (returningToHistory && info?.targetView === "history") {
        queuePendingScroll?.(savedHistoryScroll);
      }
      return;
    }
    if (typeof window !== "undefined" && (window.history.state as { editor?: boolean } | null)?.editor) {
      try {
        window.history.replaceState({ view: "today" }, "", window.location.href);
      } catch { /* Ignore history state errors in restricted test contexts. */ }
    }
    if (returningToHistory) {
      navigateTab("history", { scrollTop: savedHistoryScroll, skipLeaveToday: true });
    }
  }, [closeEditor, navigateTab, queuePendingScroll]);
  const finishEditor = async (updated?: WorkoutSession): Promise<boolean> => {
    if (editingWorkoutId) {
      const candidate = updated ?? displayedWorkout ?? undefined;
      if (!candidate || !liveStateRef.current.workouts.some((item) => item.id === candidate.id && item.status === "completed")) {
        leaveEditor();
        toast.error("This workout is no longer in history");
        return false;
      }
      if (!hasSessionWork(candidate, { allowFullySkipped: true })) {
        toast.error("Nothing is marked complete yet — this edit would leave an empty session. Complete at least one set or activity, or delete the workout from History.");
        return false;
      }
      await commitState(current => ({ ...current, workouts: current.workouts.map(item => item.id === candidate.id ? { ...candidate, updatedAt: new Date().toISOString() } : item) }));
      leaveEditor();
      toast.success("History edit saved");
      return true;
    }
    return await finishWorkout(updated);
  };

  const repeatWorkout = (id: string) => {
    if (liveStateRef.current.activeWorkoutId) return toast.error("Finish the active workout first");
    const original = liveStateRef.current.workouts.find((workout) => workout.id === id);
    if (!original) return;
    const repeated = repeatWorkoutDraft(original);
    void startWorkout(repeated).catch(saveFailure);
  };

  const replan = async (id: string) => {
    const original = liveStateRef.current.workouts.find(
      (workout) => workout.id === id && (workout.status === "skipped" || (workout.status === "completed" && isWorkoutFullySkipped(workout))),
    );
    if (!original) return;
    const replanned = replanWorkoutDraft(original);
    await commitState((current) => ({ ...current, workouts: [replanned, ...current.workouts] }));
    navigateTab("today");
    toast.success("Workout returned to your planned queue");
  };

  const replanWorkout = (id: string) => { void replan(id).catch(saveFailure); };

  const deleteWorkout = async (id: string, options?: { showUndo?: boolean }): Promise<boolean> => {
    if (demoActive) { toast.error("Exit demo before deleting a workout"); return false; }
    const existingIndex = liveStateRef.current.workouts.findIndex((workout) => workout.id === id);
    const deleted = existingIndex >= 0 ? liveStateRef.current.workouts[existingIndex] : undefined;
    try {
      await commitState((current) => ({
        ...current,
        workouts: current.workouts.filter((workout) => workout.id !== id),
        deletedWorkoutIds: [...new Set([...current.deletedWorkoutIds, id])],
        activeWorkoutId: current.activeWorkoutId === id ? null : current.activeWorkoutId,
      }));
      if (options?.showUndo !== false && deleted) {
        toast(`Deleted “${deleted.name}”`, {
          action: {
            label: "Undo",
            onClick: () => {
              void commitState((current) => {
                if (current.workouts.some((workout) => workout.id === deleted.id)) {
                  return {
                    ...current,
                    deletedWorkoutIds: current.deletedWorkoutIds.filter((deletedId) => deletedId !== deleted.id),
                  };
                }
                const restored = { ...deleted, updatedAt: new Date().toISOString() };
                const nextWorkouts = [...current.workouts];
                nextWorkouts.splice(Math.min(existingIndex, nextWorkouts.length), 0, restored);
                return {
                  ...current,
                  workouts: nextWorkouts,
                  deletedWorkoutIds: current.deletedWorkoutIds.filter((deletedId) => deletedId !== deleted.id),
                  activeWorkoutId: restored.status === "active" && !current.activeWorkoutId ? restored.id : current.activeWorkoutId,
                };
              }).then(() => toast.success(`Restored “${deleted.name}”`)).catch(saveFailure);
            },
          },
        });
      }
      return true;
    } catch (error) {
      saveFailure(error);
      return false;
    }
  };

  const resumeWorkout = (id: string) => {
    setEditingWorkoutId(null);
    void commitState(current => resumeWorkoutState(current, id)).then(() => {
      navigateTab("today");
      setWorkoutOpen(true);
      if (typeof window !== "undefined") window.scrollTo({ top: 0, behavior: "instant" });
    }).catch(saveFailure);
  };
  return { workoutOpen, setWorkoutOpen, openActiveWorkout, closeEditor, editingWorkoutId, quickLogActivityId, importOpen, setImportOpen, importDraft, setImportDraft, importListFirst, setImportListFirst, hyroxOpen, setHyroxOpen, coachOpen, setCoachOpen, lastImportId, setLastImportId, skipWorkout, setSkipWorkoutId, activeWorkout, activeChoices, displayedWorkout, putWorkout, startWorkout, savePlannedWorkout, startPlannedWorkout, saveAsTemplate, reschedulePlan, skipPlannedWorkout, startBlank, quickCardio, finishEditor, discardWorkout, editWorkout, leaveEditor, repeatWorkout, replanWorkout, deleteWorkout, resumeWorkout };
}
