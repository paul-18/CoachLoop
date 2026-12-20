import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { clearCoachDraft, COACH_DRAFT_STORAGE_KEY, defaultCoachDraft, loadCoachDraft, normalizeCoachDraftForDay, saveCoachDraft, type CoachDraft } from "../domain/coach-draft";
import { localDate } from "../domain/training-types";
import { useTrainingPersistence } from "../persistence/use-training-persistence";
import { useOfflineStatus } from "../pwa/use-offline-status";
import { useShellNavigation, VIEW_TITLES } from "./use-shell-navigation";
import { useWorkoutController } from "./use-workout-controller";
import { useProgressActions } from "./use-progress-actions";

/** Single owner for the durable log; controllers only use its existing write boundary. */
export function useShellModel() {
  const persistence = useTrainingPersistence();
  const navigation = useShellNavigation();
  const workouts = useWorkoutController(persistence, navigation.navigateTab, navigation.pushEditorHistory, navigation.queuePendingScroll);
  const { leaveEditor } = workouts;
  const { setOnLeaveToday } = navigation;
  useEffect(() => {
    setOnLeaveToday(leaveEditor);
    return () => setOnLeaveToday(null);
  }, [setOnLeaveToday, leaveEditor]);
  const progress = useProgressActions(persistence);
  const offline = useOfflineStatus();
  const [updating, setUpdating] = useState(false);
  const { ready, displayedState, flushLatest, demoActive } = persistence;
  const [coachDraft, setCoachDraft] = useState<CoachDraft>(() => loadCoachDraft());
  const prevDemoForDraft = useRef(demoActive);
  useEffect(() => {
    if (prevDemoForDraft.current === demoActive) return;
    prevDemoForDraft.current = demoActive;
    setCoachDraft(demoActive ? defaultCoachDraft() : loadCoachDraft());
  }, [demoActive]);
  useEffect(() => {
    if (typeof window === "undefined") return;
    const expireDraftIfNewDay = () => {
      const today = localDate();
      setCoachDraft((current) => {
        const normalized = normalizeCoachDraftForDay(current, today);
        if (normalized !== current && !demoActive) saveCoachDraft(normalized, today);
        return normalized;
      });
    };
    const onVisible = () => { if (document.visibilityState === "visible") expireDraftIfNewDay(); };
    window.addEventListener("focus", expireDraftIfNewDay);
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      window.removeEventListener("focus", expireDraftIfNewDay);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [demoActive]);
  const updateCoachDraft = useCallback((update: CoachDraft | ((current: CoachDraft) => CoachDraft)) => {
    setCoachDraft((current) => {
      const today = localDate();
      const normalized = normalizeCoachDraftForDay(current, today);
      const next = typeof update === "function" ? update(normalized) : update;
      const stamped = { ...next, date: today };
      if (!demoActive) saveCoachDraft(stamped, today);
      return stamped;
    });
  }, [demoActive]);
  const resetCoachDraft = useCallback(() => {
    const today = localDate();
    setCoachDraft((current) => demoActive
      ? { ...defaultCoachDraft(today), energy: null, sleep: null, soreness: null, restrictions: null, schedule: null }
      : clearCoachDraft(today, undefined, current));
  }, [demoActive]);
  const purgeCoachDraft = useCallback(() => {
    const today = localDate();
    try { localStorage.removeItem(COACH_DRAFT_STORAGE_KEY); } catch { /* Ignore storage errors. */ }
    setCoachDraft(defaultCoachDraft(today));
  }, []);
  const canRestart = useRef<() => boolean>(() => false);
  useLayoutEffect(() => {
    canRestart.current = () => !persistence.busy && !persistence.committing && !workouts.workoutOpen && !persistence.latestStateRef.current.workouts.some(w => w.status === "active") && !workouts.importOpen && !workouts.hyroxOpen && !workouts.coachOpen && !workouts.skipWorkout && !document.querySelector('[role="dialog"], [role="alertdialog"]') && !document.activeElement?.matches('input, textarea, select, [contenteditable="true"]');
  });
  useEffect(() => {
    if (!ready) return;
    // Read the displayed state so a Demo accent pick recolors the nav, icon
    // and Exit demo button too; leaving Demo reverts to the durable theme.
    document.documentElement.dataset.coachTheme = displayedState.settings.colorTheme ?? "lime";
    return () => { delete document.documentElement.dataset.coachTheme; };
  }, [ready, displayedState.settings.colorTheme]);
  useEffect(() => {
    if (typeof document === "undefined") return;
    if (workouts.workoutOpen && workouts.displayedWorkout) {
      document.title = `${workouts.displayedWorkout.name} · Coach Loop`;
    } else {
      document.title = VIEW_TITLES[navigation.view] ?? "Coach Loop";
    }
  }, [workouts.workoutOpen, workouts.displayedWorkout, navigation.view]);
  const restart = async () => { await flushLatest(); window.location.reload(); };
  const onApplyUpdate = async () => {
    setUpdating(true);
    try { await offline.applyUpdate(flushLatest, () => canRestart.current()); }
    catch (error) { setUpdating(false); throw error; }
  };
  return { persistence, navigation, workouts, progress, offline, updating, restart, onApplyUpdate, coachDraft, updateCoachDraft, resetCoachDraft, purgeCoachDraft };
}
export type ShellModel = ReturnType<typeof useShellModel>;
