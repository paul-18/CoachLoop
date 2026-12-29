import { UNDO_MS } from "../domain/undo-time";
import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { isUntouchedActivity, quickActivityId } from "../domain/workout-transitions";
import { validMeasurementDate } from "../domain/training-workflow";
import { plainPlanName, reschedulePlannedWorkout } from "../domain/plan-review";
import { canUndoFinish, rememberFinish, undoFinishState, type FinishUndo, selectedActiveWorkout, startWorkoutState, resumeWorkoutState, finishWorkoutState, finishSkippedWorkoutState, discardOrRestoreWorkoutState, reopenReturnedPlanState, skipPlannedWorkoutState } from "../domain/workout-transitions";
import { repeatWorkoutDraft, replanWorkoutDraft, templateWorkoutDraft } from "../domain/workout-copy";
import { advanceSplitRotation, nextSplitTemplate, removeTemplateFromRotation } from "../domain/split-rotation";
import { localDate, makeBlankWorkout, makeCardio, makeWorkout, type CardioEntry, type CoachOptions, type CustomExerciseEntry, type TrainingState, type WorkoutSession } from "../domain/training-types";
import { buildWorkoutItemFromCatalog, customEntryToCatalog } from "../domain/exercise-catalog";
import { runWasStarted } from "../views/interval-run";
import { DEFAULT_WOD, makeCrossfit } from "../domain/crossfit";
import { makeFirstWorkout, type FirstWorkout } from "../domain/first-workouts";
import { blankStartState, welcomePending } from "../views/starter-plan";
import { formatDate, type MainView } from "../views/shared";
import { emptyFinishMessage, hasSessionWork, isWorkoutFullySkipped } from "../domain/completion";
import { workoutPersonalRecords } from "../domain/personal-records";
import { trainingWeekStreak } from "../domain/training-streak";
import { resolveSessionReceipt, type SessionReceiptSummary } from "../views/session-receipt";
import type { useTrainingPersistence } from "../persistence/use-training-persistence";
import type { LeaveTodayInfo } from "./use-shell-navigation";

type NavigateTabFn = (value: MainView, options?: { preserveCalendar?: boolean; preserveScroll?: boolean; scrollTop?: number | null; skipLeaveToday?: boolean }) => void;

export function useWorkoutController(
  persistence: ReturnType<typeof useTrainingPersistence>,
  navigateTab: NavigateTabFn,
  pushEditorHistory?: (viewContext?: MainView) => void,
  _queuePendingScroll?: (top: number | null) => void,
) {
  const { displayedState, applyProjectedUpdate, saveRecoveryCopy, commitState, liveStateRef, demoActive } = persistence;
  const demoActiveRef = useRef(demoActive);
  demoActiveRef.current = demoActive;
  const [workoutOpen, setWorkoutOpen] = useState(false);
  const workoutOpenRef = useRef(false);
  useEffect(() => { workoutOpenRef.current = workoutOpen; }, [workoutOpen]);
  const [editingWorkoutId, setEditingWorkoutId] = useState<string | null>(null);
  const editingWorkoutIdRef = useRef<string | null>(null);
  editingWorkoutIdRef.current = editingWorkoutId;
  const editedWorkoutSnapshotRef = useRef<WorkoutSession | null>(null);
  const historyScrollRef = useRef<number | null>(null);
  const [importOpen, setImportOpen] = useState(false);
  const [importMode, setImportMode] = useState<"single" | "week" | "template">("single");
  const openImport = useCallback((mode: "single" | "week" | "template" = "single") => {
    setImportMode(mode);
    setImportOpen(true);
  }, []);
  const [importDraft, setImportDraft] = useState("");
  const [importListFirst, setImportListFirst] = useState(false);
  const [hyroxOpen, setHyroxOpen] = useState(false);
  const [coachOpen, setCoachOpen] = useState(false);
  const [coachPlanKind, setCoachPlanKind] = useState<NonNullable<CoachOptions["planKind"]>>("single");
  const openCoach = (kind: NonNullable<CoachOptions["planKind"]> = "single") => {
    setCoachPlanKind(kind);
    setCoachOpen(true);
  };
  const [lastImportId, setLastImportId] = useState<string | null>(null);
  const [lastSessionReceipt, setLastSessionReceipt] = useState<SessionReceiptSummary | null>(null);
  const [finishUndo, setFinishUndo] = useState<FinishUndo | null>(null);
  const finishingRef = useRef(false);
  const startingRef = useRef(false);
  const [skipWorkoutId, setSkipWorkoutId] = useState<string | null>(null);
  const [quickLogActivityId, setQuickLogActivityId] = useState<string | null>(null);
  const skipWorkout = displayedState.workouts.find((workout) => workout.id === skipWorkoutId) ?? null;
  const activeWorkout = selectedActiveWorkout(displayedState);
  const activeChoices = displayedState.workouts.filter((workout) => workout.status === "active");
  const editingWorkout = displayedState.workouts.find((workout) => workout.id === editingWorkoutId && workout.status === "completed") ?? null;
  const displayedWorkout = editingWorkout ?? activeWorkout;

  const closeEditor = useCallback((options?: { skipHistoryRestore?: boolean }) => {
    // The editor's own messages go with it. This runs before the next one appears, so "Workout discarded · Undo" stays.
    // Changing tabs comes through here too, with no editor open: messages such as "Deleted · Undo" are left alone then.
    if (workoutOpenRef.current) toast.dismiss?.();
    const editingId = editingWorkoutIdRef.current;
    const preEditSnapshot = editedWorkoutSnapshotRef.current;
    editedWorkoutSnapshotRef.current = null;
    editingWorkoutIdRef.current = null;
    if (!options?.skipHistoryRestore && editingId && preEditSnapshot) {
      const latest = liveStateRef.current.workouts.find((item) => item.id === editingId);
      if (latest && !hasSessionWork(latest, { allowFullySkipped: true })) {
        applyProjectedUpdate((current) => ({
          ...current,
          workouts: current.workouts.map((item) => item.id === editingId ? {
            ...preEditSnapshot,
            name: item.name.trim() ? item.name : preEditSnapshot.name,
            date: item.date || preEditSnapshot.date,
            notes: item.notes,
            updatedAt: new Date().toISOString(),
          } : item),
        }));
        toast.info("Restored original workout work while keeping your notes/details");
      }
    }
    // A run opened by mistake is not a workout in progress.
    const active = !options?.skipHistoryRestore && !editingId && workoutOpenRef.current ? selectedActiveWorkout(liveStateRef.current) : null;
    if (active && isUntouchedActivity(active) && !runWasStarted(active.cardio[0]!.id)) {
      applyProjectedUpdate((current) => {
        const latest = current.workouts.find((item) => item.id === active.id);
        return latest && isUntouchedActivity(latest) ? discardOrRestoreWorkoutState(current, latest.id).state : current;
      });
    }
    setEditingWorkoutId(null);
    setWorkoutOpen(false);
    setQuickLogActivityId(null);
  }, [applyProjectedUpdate, liveStateRef]);

  const openActiveWorkout = useCallback(() => {
    setEditingWorkoutId(null);
    setQuickLogActivityId(quickActivityId(selectedActiveWorkout(liveStateRef.current)));
    setWorkoutOpen(true);
    pushEditorHistory?.();
    if (typeof window !== "undefined") window.scrollTo({ top: 0, behavior: "instant" });
  }, [pushEditorHistory, liveStateRef]);

  const putWorkout = (workout: WorkoutSession) =>
    applyProjectedUpdate((current) => ({ ...current, workouts: current.workouts.map((item) => item.id === workout.id && item.status === workout.status ? { ...workout, updatedAt: new Date().toISOString() } : item) }));

  const startWorkout = async (workout: WorkoutSession, options?: { preserveDate?: boolean; quickLogActivityId?: string | null }) => {
    const before = liveStateRef.current;
    setEditingWorkoutId(null);
    await commitState(current => startWorkoutState(welcomePending(current) ? blankStartState(current) : current, workout, undefined, undefined, undefined, options));
    setQuickLogActivityId(options?.quickLogActivityId ?? null);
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
  };

  const startPlannedWorkout = (id: string, options?: { preserveDate?: boolean }) => {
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
    const preserveDate = options?.preserveDate ?? (workout.date < localDate());
    void startWorkout(workout, preserveDate ? { preserveDate: true } : undefined).catch(saveFailure);
  };

  const saveAsTemplate = (idOrWorkout: string | WorkoutSession) => {
    const source = typeof idOrWorkout === "string"
      ? liveStateRef.current.workouts.find((item) => item.id === idOrWorkout)
      : idOrWorkout;
    if (!source) return;
    const template = templateWorkoutDraft(source);
    void commitState((current) => ({ ...current, workouts: [template, ...current.workouts] }))
      .then(() => toast.success("Saved to workout templates"))
      .catch(saveFailure);
  };

  const savePlannedBatch = async (workouts: WorkoutSession[]) => {
    if (!workouts.length) return;
    for (const workout of workouts) {
      if (!validMeasurementDate(workout.date)) {
        throw new Error("Choose a valid date for each scheduled workout.");
      }
    }
    const now = new Date().toISOString();
    let scheduledCount = 0;
    let firstFitlogId: string | null = null;
    await commitState((current) => {
      const existingIds = new Set(current.workouts.map((item) => item.id));
      const fresh = workouts.filter((workout) => !existingIds.has(workout.id));
      if (!fresh.length) return current;
      const planned = fresh.map((workout): WorkoutSession => ({
        ...workout,
        status: "planned",
        startedAt: null,
        completedAt: null,
        skippedAt: null,
        skipReason: "",
        isTemplate: undefined,
        updatedAt: now,
      }));
      scheduledCount = planned.length;
      if (planned.length === 1 && planned[0]!.source === "fitlog") firstFitlogId = planned[0]!.id;
      return { ...current, workouts: [...planned, ...current.workouts] };
    });
    if (!scheduledCount) return;
    if (firstFitlogId) setLastImportId(firstFitlogId);
    toast.success(`Scheduled ${scheduledCount} ${scheduledCount === 1 ? "workout" : "workouts"}`);
  };

  const saveTemplatesBatch = async (workouts: WorkoutSession[], options?: { addToSplit?: boolean }) => {

    if (!workouts.length) return;
    const now = new Date().toISOString();
    const templates = workouts.map((workout, index) => ({
      ...templateWorkoutDraft(workout),
      name: workout.name.trim() || `Template ${index + 1}`,
      updatedAt: now,
    }));
    await commitState((current) => {
      const existingSplit = current.settings.splitRotation?.templateIds ?? [];
      const nextTemplateIds = options?.addToSplit
        ? [...new Set([...existingSplit, ...templates.map((template) => template.id)])]
        : existingSplit;
      return {
        ...current,
        workouts: [...templates, ...current.workouts],
        ...(options?.addToSplit ? {
          settings: {
            ...current.settings,
            splitRotation: {
              templateIds: nextTemplateIds,
              lastCompletedTemplateId: current.settings.splitRotation?.lastCompletedTemplateId ?? null,
              updatedAt: now,
            },
          },
          settingsUpdatedAt: now,
        } : {}),
      };
    });
  };

  const queueTemplateForLater = (templateId: string, date = localDate()) => {

    if (!validMeasurementDate(date)) { toast.error("Choose a valid date"); return; }
    const snapshot = liveStateRef.current;
    const template = snapshot.workouts.find((item) => item.id === templateId && item.status === "planned" && item.isTemplate);
    if (!template) return;
    if (snapshot.workouts.some((item) => item.status === "planned" && !item.isTemplate && item.templateId === template.id && item.date === date)) {
      toast.info(`“${template.name}” is already queued for ${formatDate(date)}`);
      return;
    }
    const queued: WorkoutSession = {
      ...replanWorkoutDraft(template),
      date,
      templateId: template.id,
    };
    void commitState((current) => {
      if (current.workouts.some((item) => item.status === "planned" && !item.isTemplate && item.templateId === template.id && item.date === date)) {
        return current;
      }
      return { ...current, workouts: [queued, ...current.workouts] };
    })
      .then(() => toast.success(`Added “${template.name}” to Planned workouts`))
      .catch(saveFailure);
  };

  const updateSplitRotation = (templateIds: string[], lastCompletedTemplateId?: string | null) => {

    const now = new Date().toISOString();
    const uniqueIds = [...new Set(templateIds)];
    void commitState((current) => ({
      ...current,
      settings: {
        ...current.settings,
        splitRotation: {
          templateIds: uniqueIds,
          lastCompletedTemplateId: lastCompletedTemplateId !== undefined
            ? (lastCompletedTemplateId && uniqueIds.includes(lastCompletedTemplateId) ? lastCompletedTemplateId : null)
            : (current.settings.splitRotation?.lastCompletedTemplateId && uniqueIds.includes(current.settings.splitRotation.lastCompletedTemplateId)
              ? current.settings.splitRotation.lastCompletedTemplateId
              : null),
          updatedAt: now,
        },
      },
      settingsUpdatedAt: now,
    })).catch(saveFailure);
  };

  const skipNextSplitDay = () => {

    const next = nextSplitTemplate(liveStateRef.current);
    if (!next) return;
    const now = new Date().toISOString();
    void commitState((current) => ({
      ...current,
      settings: advanceSplitRotation(current.settings, next.template.id, now),
      settingsUpdatedAt: now,
    })).catch(saveFailure);
  };

  const reschedulePlan = (id: string, date: string) => {
    if (!validMeasurementDate(date)) return toast.error("Choose a valid plan date");
    void commitState((current) => ({ ...current, workouts: current.workouts.map((item) => item.id === id && item.status === "planned" ? reschedulePlannedWorkout(item, date, new Date().toISOString()) : item) }))
      .then(() => toast.success("Planned date updated"))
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
      const original = beforeSkip.workouts.find((workout) => workout.id === id)!;
      const wasDemo = demoActiveRef.current;
      const epoch = persistence.logEpochRef?.current ?? 0;
      const toastId = toast.success("Workout marked skipped", { duration: UNDO_MS, action: { label: "Undo", onClick: () => {
        toast.dismiss(toastId);
        if (demoActiveRef.current !== wasDemo || (persistence.logEpochRef?.current ?? 0) !== epoch) {
          toast.info("Log changed — Undo is no longer available");
          return;
        }
        let restored = false;
        void commitState((current) => {
          // Only the skip made here: a later replan, edit or delete is newer than this Undo.
          restored = current.workouts.some((workout) => workout.id === id && workout.status === "skipped" && workout.updatedAt === skippedAt);
          return restored ? { ...current, workouts: current.workouts.map((workout) => workout.id === id ? { ...original, updatedAt: new Date().toISOString() } : workout) } : current;
        }).then(() => {
          // The paste window was opened for a replacement, which is no longer needed.
          if (restored && importReplacement) setImportOpen(false);
          if (restored) toast.success(`“${original.name}” is planned again`);
          else toast.info("This workout changed since — Undo is no longer available");
        }).catch(saveFailure);
      } } });
      if (importReplacement) window.setTimeout(() => setImportOpen(true), 0);
      return true;
    } catch (error) {
      saveFailure(error);
      return false;
    }
  };

  const saveFailure = (error: unknown) => toast.error(`${error instanceof Error ? error.message : "Could not save"}. Your draft is retained; retry when storage is available.`);
  const startBlank = (date?: string) => {
    if (startingRef.current) return;
    startingRef.current = true;
    const current = liveStateRef.current;
    const draft = makeBlankWorkout(current.settings.defaultUnit, current.settings.defaultRestSec);
    const useDate = Boolean(date && validMeasurementDate(date) && date <= localDate());
    if (useDate && date) {
      draft.date = date;
      draft.name = `${formatDate(date)} session`;
    }
    void startWorkout(draft, { ...(useDate ? { preserveDate: true } : {}), quickLogActivityId: null })
      .catch(saveFailure)
      .finally(() => { startingRef.current = false; });
  };
  const startBuiltWorkout = (workout: WorkoutSession) => {
    if (startingRef.current) return;
    if (liveStateRef.current.activeWorkoutId) { toast.error("Finish the active workout first"); return; }
    startingRef.current = true;
    void startWorkout(workout).catch(saveFailure).finally(() => { startingRef.current = false; });
  };
  const startFirstWorkout = (plan: FirstWorkout) => {
    if (startingRef.current) return;
    startingRef.current = true;
    const { defaultUnit, defaultRestSec } = liveStateRef.current.settings;
    void startWorkout(makeFirstWorkout(plan, defaultUnit, defaultRestSec))
      .catch(saveFailure)
      .finally(() => { startingRef.current = false; });
  };
  const planWorkoutOnDate = (date: string) => {
    if (!validMeasurementDate(date) || date <= localDate() || startingRef.current) return;
    startingRef.current = true;
    const current = liveStateRef.current;
    const planned = {
      ...makeBlankWorkout(current.settings.defaultUnit, current.settings.defaultRestSec),
      date,
      name: plainPlanName(date),
      status: "planned" as const,
      startedAt: null,
    };
    void commitState((latest) => ({
      ...latest,
      workouts: [planned, ...latest.workouts],
    }))
      .then(() => { toast.success(`Planned workout added for ${formatDate(date)}`); })
      .catch(saveFailure)
      .finally(() => { startingRef.current = false; });
  };
  const quickCardio = (type: CardioEntry["activityType"], crossfit = false, own?: CustomExerciseEntry) => {
    if (startingRef.current) return;
    startingRef.current = true;
    const current = liveStateRef.current;
    const base = own ? buildWorkoutItemFromCatalog(customEntryToCatalog(own), current.settings.defaultUnit, current.settings.defaultRestSec) : null;
    const activity = base?.kind === "activity" ? base.activity : { ...(crossfit ? makeCrossfit(DEFAULT_WOD) : makeCardio(type)), ruckLoadUnit: current.settings.defaultUnit, effortLoadUnit: current.settings.defaultUnit };
    const workout = makeWorkout(current.settings.defaultUnit, current.settings.defaultRestSec, `${activity.name} session`);
    workout.exercises = [];
    workout.cardio = [activity];
    workout.blockOrder = [{ type: "activity", id: activity.id }];
    void startWorkout(workout, { quickLogActivityId: activity.id })
      .catch(saveFailure)
      .finally(() => { startingRef.current = false; });
  };

  const finishWorkout = async (updatedWorkout?: WorkoutSession): Promise<boolean> => {
    const finishingWorkout = updatedWorkout ?? selectedActiveWorkout(liveStateRef.current);
    if (!finishingWorkout) return false;
    const allSkipped = !hasSessionWork(finishingWorkout) && isWorkoutFullySkipped(finishingWorkout);
    if (!hasSessionWork(finishingWorkout) && !allSkipped) {
      toast.error(emptyFinishMessage(finishingWorkout));
      return false;
    }
    if (finishingRef.current) return false;
    finishingRef.current = true;
    try {
      const now = new Date().toISOString();
      let before: TrainingState = liveStateRef.current;
      const next = await commitState((current) => {
        before = current;
        if (allSkipped) return finishSkippedWorkoutState(current, finishingWorkout, now);
        const finishedState = finishWorkoutState(current, finishingWorkout);
        const nextSettings = advanceSplitRotation(finishedState.settings, finishingWorkout.templateId, now);
        return nextSettings !== finishedState.settings
          ? { ...finishedState, settings: nextSettings, settingsUpdatedAt: now }
          : finishedState;
      });
      const undo = rememberFinish(before, next, finishingWorkout.id);
      setFinishUndo(undo);
      saveRecoveryCopy(next, "workout-complete");
      if (!demoActiveRef.current && !allSkipped && !finishingWorkout.completedAt) {
        const saved = next.workouts.find((w) => w.id === finishingWorkout.id) ?? finishingWorkout;
        const prs = workoutPersonalRecords(next, saved);
        const streak = trainingWeekStreak(next);
        setLastSessionReceipt({ workout: saved, unit: next.settings.defaultUnit, prCount: prs.size, streakWeeks: streak.weeks });
      }
      closeEditor({ skipHistoryRestore: true });
      navigateTab("history");
      if (typeof window !== "undefined") {
        window.requestAnimationFrame(() => window.scrollTo({ top: 0, behavior: "instant" }));
      }
      // The "Session saved" summary says it for a finished workout; a pop-up would only cover it.
      if (allSkipped || finishingWorkout.completedAt || demoActiveRef.current) {
        const toastId = toast.success(allSkipped ? "Workout marked skipped" : finishingWorkout.completedAt ? "History edit saved" : "Workout saved", undo ? { duration: UNDO_MS, action: { label: "Undo", onClick: () => { toast.dismiss(toastId); void undoFinish(undo); } } } : undefined);
      }
      return true;
    } finally {
      finishingRef.current = false;
    }
  };

  const undoFinish = async (undo: FinishUndo) => {
    if (finishingRef.current) return;
    finishingRef.current = true;
    let reopened = false;
    try {
      await commitState((current) => {
        reopened = canUndoFinish(current, undo);
        return undoFinishState(current, undo);
      });
      setFinishUndo(null);
      if (!reopened) { toast.info("This workout changed since — Undo is no longer available"); return; }
      setLastSessionReceipt(null);
      navigateTab("today");
      openActiveWorkout();
    } catch (error) {
      saveFailure(error);
    } finally {
      finishingRef.current = false;
    }
  };

  const discardWorkout = () => {
    // Resolve the target inside the updater so a stale render-closure id can
    // never discard the wrong session; leaveEditor() clears workoutOpen,
    // editingWorkoutId and quickLogActivityId (a quick-log id left behind
    // would leak into the next opened workout).
    let outcome: { restoredPlan: boolean; discarded?: WorkoutSession; index: number } = { restoredPlan: false, index: -1 };
    void commitState(current => {
      const idx = current.workouts.findIndex(w => w.id === (selectedActiveWorkout(current)?.id ?? ""));
      const target = idx >= 0 ? current.workouts[idx]! : selectedActiveWorkout(current);
      if (!target) throw new Error("Only an unfinished workout can be discarded");
      const res = discardOrRestoreWorkoutState(current, target.id);
      outcome = { restoredPlan: res.restoredPlan, discarded: target, index: idx };
      return res.state;
    }).then(() => {
      leaveEditor();
      if (outcome.discarded) {
        const snapshot = outcome.discarded;
        const insertAt = outcome.index;
        const wasDemo = demoActiveRef.current;
        const epoch = persistence.logEpochRef?.current ?? 0;
        const { restoredPlan } = outcome;
        const toastId = toast(restoredPlan ? "Returned to planned workouts" : "Workout discarded", {
          duration: UNDO_MS, action: {
            label: "Undo",
            onClick: () => {
              toast.dismiss(toastId);
              if (demoActiveRef.current !== wasDemo) {
                toast.info("Demo session changed — Undo is no longer available");
                return;
              }
              if ((persistence.logEpochRef?.current ?? 0) !== epoch) {
                toast.info("Log was reset or replaced — Undo is no longer available");
                return;
              }
              void commitState((current) => {
                const hasActive = Boolean(selectedActiveWorkout(current));
                if (restoredPlan) return reopenReturnedPlanState(current, snapshot);
                if (current.workouts.some(w => w.id === snapshot.id)) return current;
                const restored = hasActive
                  ? { ...snapshot, status: "planned" as const, startedAt: null, completedAt: null, updatedAt: new Date().toISOString() }
                  : { ...snapshot, updatedAt: new Date().toISOString() };
                const list = [...current.workouts];
                list.splice(Math.min(Math.max(0, insertAt), list.length), 0, restored);
                return {
                  ...current,
                  workouts: list,
                  deletedWorkoutIds: current.deletedWorkoutIds.filter(did => did !== snapshot.id),
                  activeWorkoutId: current.activeWorkoutId ?? (hasActive ? null : snapshot.id),
                };
              }).then((saved) => {
                const open = selectedActiveWorkout(saved);
                if (open && open.id !== snapshot.id && saved.workouts.some((w) => w.id === snapshot.id && w.status === "planned")) toast.info(`“${open.name}” is open, so “${snapshot.name}” is kept in your plan`);
              }).catch(saveFailure);
            },
          },
        });
      }
    }).catch(saveFailure);
  };

  const editWorkout = (id: string) => {
    if (selectedActiveWorkout(liveStateRef.current)) {
      toast.error("Finish or discard the active workout first");
      return;
    }
    const target = liveStateRef.current.workouts.find((item) => item.id === id && item.status === "completed");
    if (!target) return;
    editedWorkoutSnapshotRef.current = structuredClone(target);
    historyScrollRef.current = window.scrollY;
    setEditingWorkoutId(id);
    setWorkoutOpen(true);
    pushEditorHistory?.("history");
    if (typeof window !== "undefined") window.scrollTo({ top: 0, behavior: "instant" });
  };
  const leaveEditor = useCallback((info?: LeaveTodayInfo) => {
    const returningToHistory = Boolean(editingWorkoutIdRef.current);
    const savedHistoryScroll = historyScrollRef.current;
    historyScrollRef.current = null;
    closeEditor();
    const fromPopState = Boolean(info && info.fromPopState);
    if (fromPopState) {
      if (returningToHistory && info?.targetView === "history" && savedHistoryScroll !== null && typeof window !== "undefined") {
        window.requestAnimationFrame(() => {
          window.scrollTo({ top: savedHistoryScroll, behavior: "instant" });
        });
      }
      return;
    }
    if (typeof window !== "undefined" && (window.history.state as { editor?: boolean } | null)?.editor) {
      try {
        window.history.replaceState({ view: returningToHistory ? "history" : "today" }, "", window.location.href);
      } catch { /* Ignore history state errors in restricted test contexts. */ }
    }
    if (returningToHistory && typeof window !== "undefined") {
      if (savedHistoryScroll !== null) {
        window.requestAnimationFrame(() => {
          window.scrollTo({ top: savedHistoryScroll, behavior: "instant" });
        });
      }
    }
  }, [closeEditor]);
  const finishEditor = async (updated?: WorkoutSession): Promise<boolean> => {
    if (editingWorkoutId) {
      const candidate = updated ?? displayedWorkout ?? undefined;
      if (!candidate || !liveStateRef.current.workouts.some((item) => item.id === candidate.id && item.status === "completed")) {
        leaveEditor();
        toast.error("This workout is no longer in history");
        return false;
      }
      if (!hasSessionWork(candidate, { allowFullySkipped: true })) {
        toast.error(emptyFinishMessage(candidate, { isEditingHistory: true, context: "live" }));
        return false;
      }
      if (finishingRef.current) return false;
      finishingRef.current = true;
      try {
        const next = await commitState(current => ({ ...current, workouts: current.workouts.map(item => item.id === candidate.id ? { ...candidate, updatedAt: new Date().toISOString() } : item) }));
        setLastSessionReceipt((prev) => resolveSessionReceipt(prev, next));
        editedWorkoutSnapshotRef.current = null;
        leaveEditor();
        toast.success("History edit saved");
        return true;
      } finally {
        finishingRef.current = false;
      }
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

    const snapshot = liveStateRef.current;
    const existingIndex = snapshot.workouts.findIndex((workout) => workout.id === id);
    const deleted = existingIndex >= 0 ? snapshot.workouts[existingIndex] : undefined;
    const preDeleteRotation = snapshot.settings.splitRotation ? structuredClone(snapshot.settings.splitRotation) : undefined;
    const rotationPos = preDeleteRotation ? preDeleteRotation.templateIds.indexOf(id) : -1;
    const wasLastInRotation = preDeleteRotation?.lastCompletedTemplateId === id;
    try {
      const now = new Date().toISOString();
      await commitState((current) => {
        const nextSettings = removeTemplateFromRotation(current.settings, id, now);
        return {
          ...current,
          workouts: current.workouts.filter((workout) => workout.id !== id),
          deletedWorkoutIds: [...new Set([...current.deletedWorkoutIds, id])],
          activeWorkoutId: current.activeWorkoutId === id ? null : current.activeWorkoutId,
          ...(nextSettings !== current.settings ? { settings: nextSettings, settingsUpdatedAt: now } : {}),
        };
      });
      setLastSessionReceipt((prev) => (prev?.workout.id === id ? null : prev));
      if (options?.showUndo !== false && deleted) {
        const wasDemo = demoActiveRef.current;
        const epoch = persistence.logEpochRef?.current ?? 0;
        const toastId = toast(`Deleted “${deleted.name}”`, {
          duration: UNDO_MS, action: {
            label: "Undo",
            onClick: () => {
              toast.dismiss(toastId);
              if (demoActiveRef.current !== wasDemo) {
                toast.info("Demo session changed — Undo is no longer available");
                return;
              }
              if ((persistence.logEpochRef?.current ?? 0) !== epoch) {
                toast.info("Log was reset or replaced — Undo is no longer available");
                return;
              }
              void commitState((current) => {
                const undoNow = new Date().toISOString();
                let nextSettings = current.settings;
                let restoreSettingsUpdatedAt = false;
                if (deleted.isTemplate && (rotationPos >= 0 || wasLastInRotation)) {
                  const existingIds = [...(current.settings.splitRotation?.templateIds ?? [])].filter((tid) => tid !== deleted.id);
                  if (rotationPos >= 0) {
                    existingIds.splice(Math.min(rotationPos, existingIds.length), 0, deleted.id);
                  }
                  nextSettings = {
                    ...current.settings,
                    splitRotation: {
                      templateIds: existingIds,
                      lastCompletedTemplateId: wasLastInRotation
                        ? deleted.id
                        : current.settings.splitRotation?.lastCompletedTemplateId ?? null,
                      updatedAt: undoNow,
                    },
                  };
                  restoreSettingsUpdatedAt = true;
                }
                if (current.workouts.some((workout) => workout.id === deleted.id)) {
                  return {
                    ...current,
                    deletedWorkoutIds: current.deletedWorkoutIds.filter((deletedId) => deletedId !== deleted.id),
                    ...(restoreSettingsUpdatedAt ? { settings: nextSettings, settingsUpdatedAt: undoNow } : {}),
                  };
                }
                const otherActiveExists = deleted.status === "active"
                  && current.workouts.some((workout) => !workout.isTemplate && workout.status === "active" && workout.id !== deleted.id);
                const restored = otherActiveExists
                  ? { ...deleted, status: "planned" as const, updatedAt: undoNow }
                  : { ...deleted, updatedAt: undoNow };
                const nextWorkouts = [...current.workouts];
                nextWorkouts.splice(Math.min(existingIndex, nextWorkouts.length), 0, restored);
                return {
                  ...current,
                  workouts: nextWorkouts,
                  deletedWorkoutIds: current.deletedWorkoutIds.filter((deletedId) => deletedId !== deleted.id),
                  activeWorkoutId: restored.status === "active" && !current.activeWorkoutId ? restored.id : current.activeWorkoutId,
                  ...(restoreSettingsUpdatedAt ? { settings: nextSettings, settingsUpdatedAt: undoNow } : {}),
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
    void commitState(current => resumeWorkoutState(current, id)).then((next) => {
      setQuickLogActivityId(quickActivityId(selectedActiveWorkout(next)));
      navigateTab("today");
      setWorkoutOpen(true);
      pushEditorHistory?.();
      if (typeof window !== "undefined") window.scrollTo({ top: 0, behavior: "instant" });
    }).catch(saveFailure);
  };
  return { workoutOpen, setWorkoutOpen, openActiveWorkout, closeEditor, editingWorkoutId, quickLogActivityId, importOpen, setImportOpen, importMode, setImportMode, openImport, importDraft, setImportDraft, importListFirst, setImportListFirst, hyroxOpen, setHyroxOpen, coachOpen, setCoachOpen, coachPlanKind, openCoach, lastImportId, setLastImportId, lastSessionReceipt, setLastSessionReceipt, finishUndo, undoFinish, skipWorkout, setSkipWorkoutId, activeWorkout, activeChoices, displayedWorkout, committing: persistence.committing, putWorkout, startWorkout, savePlannedWorkout, savePlannedBatch, saveTemplatesBatch, queueTemplateForLater, updateSplitRotation, skipNextSplitDay, startPlannedWorkout, saveAsTemplate, reschedulePlan, skipPlannedWorkout, startBlank, startBuiltWorkout, startFirstWorkout, planWorkoutOnDate, quickCardio, finishEditor, discardWorkout, editWorkout, leaveEditor, repeatWorkout, replanWorkout, deleteWorkout, resumeWorkout };
}
