/* External persistence, timers, and controlled-dialog hydration intentionally update state in effects. */
/* eslint-disable react-hooks/set-state-in-effect */
"use client";

import { UNDO_MS } from "../domain/undo-time";
import { ActiveWorkoutCard } from "./active-workout-card";
import { useLocalDay } from "../pwa/use-local-day";
import { LogSomethingElse } from "./log-something-else";
import { QuietWeekCard } from "./quiet-week-card";
import { DoOneAgain, DoneToday, LastWeekCard } from "./today-recap";
import { lastWeekRecap } from "../domain/today-recap";
import { DEFAULT_PROGRESS_SECTIONS } from "../domain/display-preferences";
import { quietDays } from "../domain/quiet-week";
import { PlanList, planMeta } from "./plan-pictures";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { sortCompletedWorkoutsNewestFirst } from "../domain/workout-transitions";
import { Eye, MoreHorizontal, SkipForward, ArrowDown, ArrowUp, Bot, Check, ChevronRight, Clipboard, CloudOff, Dumbbell, Flame, Pause, Play, Snowflake, Plus, Trash2, X } from "lucide-react";
import { bodyweightTrendSeries, workoutDisplayTitle } from "../domain/progress-trends";
import { lazy, Suspense, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from "@/components/ui/alert-dialog";
import { type SyncStatus } from "../persistence/cloud-sync";
import { PlannedAccordion } from "./planned-accordion";
import { TrainingContext } from "./training-context";
import { StreakGoalDialog } from "./streak-goal-dialog";
import { StreakLine } from "./streak-line";
import type { AppSettings, StreakBreak, TrainingContextEntry } from "../domain/training-types";
import { selectedActiveWorkout } from "../domain/workout-transitions";
import { pendingRetests } from "../domain/benchmarks";
import { livePauses, streakDetails, withStreakGoal } from "../domain/training-streak";
import { activeSplitTemplates, nextSplitTemplate } from "../domain/split-rotation";
import { backupReminderState, isBackupNudgeSnoozed, nextBackupSnoozeDate } from "../domain/backup-reminder";
import { localDate, type CardioEntry, type CustomExerciseEntry, type QuickLogButton, type TrainingState, type WorkoutSession } from "../domain/training-types";
import { leftRunningCopy, nonSubstitutedWorkoutSets } from "../domain/completion";
import { welcomePending } from "./first-steps";
import { blankStartReversible, coachingPromptVisible, starterRemovable, starterRemovalDescription } from "./starter-plan";
import { countLabel, formatDate, syncCopy } from "./shared";
import { FirstWorkoutNote } from "./first-workout-note";
import { SavedPlanPreview } from "./plan-preview";

const MuscleWorkoutDialog = lazy(() => import("./muscle-workout-dialog").then((m) => ({ default: m.MuscleWorkoutDialog })));

function SplitRotationDialog({
  open,
  onOpenChange,
  templates,
  state,
  onSave,
  demoActive = false,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  templates: WorkoutSession[];
  state: TrainingState;
  onSave: (templateIds: string[], lastCompletedTemplateId?: string | null) => void;
  demoActive?: boolean;
}) {
  const demoActiveRef = useRef(demoActive);
  useEffect(() => { demoActiveRef.current = demoActive; }, [demoActive]);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const wasOpenRef = useRef(false);
  useEffect(() => {
    if (open && !wasOpenRef.current) {
      setSelectedIds(activeSplitTemplates(state).map((item) => item.id));
    }
    wasOpenRef.current = open;
  }, [open, state]);
  const templateById = useMemo(() => new Map(templates.map((item) => [item.id, item])), [templates]);
  const available = templates.filter((item) => !selectedIds.includes(item.id));
  const move = (index: number, delta: -1 | 1) => {
    const target = index + delta;
    if (target < 0 || target >= selectedIds.length) return;
    const copy = [...selectedIds];
    const [moved] = copy.splice(index, 1);
    copy.splice(target, 0, moved!);
    setSelectedIds(copy);
  };
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[85dvh] overflow-y-auto border-white/10 bg-[#151713] text-white sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Split rotation</DialogTitle>
          <DialogDescription className="text-white/60">
            Order your saved templates into a repeating split. Finishing a split workout automatically lines up the next day on Today.
          </DialogDescription>
        </DialogHeader>
        <div className="min-w-0 space-y-4">
          {selectedIds.length > 0 ? (
            <div className="min-w-0 space-y-2">
              {selectedIds.map((id, index) => {
                const tpl = templateById.get(id);
                if (!tpl) return null;
                return (
                  <div key={id} className="flex min-w-0 items-center justify-between gap-2 rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2">
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-bold text-white">Day {index + 1} · {tpl.name}</p>
                    </div>
                    <div className="flex shrink-0 items-center gap-1">
                      <Button type="button" size="icon" variant="ghost" disabled={index === 0} aria-label={`Move ${tpl.name} up`} onClick={() => move(index, -1)} className="min-h-11 min-w-11 text-white/70 hover:bg-white/8 hover:text-white"><ArrowUp className="size-4" /></Button>
                      <Button type="button" size="icon" variant="ghost" disabled={index === selectedIds.length - 1} aria-label={`Move ${tpl.name} down`} onClick={() => move(index, 1)} className="min-h-11 min-w-11 text-white/70 hover:bg-white/8 hover:text-white"><ArrowDown className="size-4" /></Button>
                      <Button type="button" size="icon" variant="ghost" aria-label={`Remove ${tpl.name} from split`} onClick={() => setSelectedIds((ids) => ids.filter((item) => item !== id))} className="min-h-11 min-w-11 text-white/70 hover:bg-destructive/15 hover:text-[var(--destructive-text)]"><X className="size-4" /></Button>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <p className="text-sm text-white/60">No templates in your split rotation yet. Add one below.</p>
          )}
          {available.length > 0 && (
            <div className="space-y-2">
              <p className="text-xs font-bold text-white/55">Add template to rotation</p>
              <div className="flex flex-wrap gap-2">
                {available.map((tpl) => (
                  <Button
                    key={tpl.id}
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => setSelectedIds((ids) => [...ids, tpl.id])}
                    className="min-h-11 max-w-full border-white/10 bg-white/[0.025] text-white hover:bg-white/8"
                  >
                    <Plus className="size-3.5" /> <span className="truncate">{tpl.name}</span>
                  </Button>
                ))}
              </div>
            </div>
          )}
        </div>
        <DialogFooter className="gap-2">
          {selectedIds.length > 0 && (
            <Button type="button" variant="ghost" onClick={() => {
              const wasDemo = demoActiveRef.current;
              const prevIds = state.settings.splitRotation?.templateIds ?? [];
              const prevLast = state.settings.splitRotation?.lastCompletedTemplateId ?? null;
              onSave([], null);
              onOpenChange(false);
              if (prevIds.length > 0) {
                const toastId = toast("Split rotation cleared", { duration: UNDO_MS, action: { label: "Undo", onClick: () => { toast.dismiss(toastId); if (demoActiveRef.current !== wasDemo) return; onSave(prevIds, prevLast); } } });
              }
            }} className="text-[var(--destructive-text)] hover:bg-destructive/10">
              Clear rotation
            </Button>
          )}
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
          <Button type="button" className="bg-[var(--lime)] font-black text-[#11140d]" onClick={() => { onSave(selectedIds); onOpenChange(false); }}>
            Save rotation
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function safeBackupSnooze() {
  try { return localStorage.getItem("coach-loop-backup-nudge-until"); } catch { return null; }
}

function TodayRow({ icon, title, note, onClick }: { icon: ReactNode; title: string; note: string; onClick: () => void }) {
  return <button type="button" className="today-row" onClick={onClick}><span className="settings-row-icon" aria-hidden="true">{icon}</span><span><strong>{title}</strong><small>{note}</small></span><ChevronRight aria-hidden="true" /></button>;
}

export function TodayView({
  existingWorkoutRequest,
  logRequested,
  onLogOpened,
  onExistingWorkoutOpened,
  state,
  onStartBlank,
  onStartMuscles,
  onQuickCardio,
  onQuickOwn,
  onSaveOwn,
  onRepeat,
  onHyrox,
  onImport,
  onImportTemplates,
  onCoach,
  onResume,
  onToggleQuickLog,
  onSaveContext,
  onSaveStreakBreaks,
  onUpdateSettings,
  onStartPlan,
  onSaveTemplate,
  onQueueTemplate,
  onUpdateSplitRotation,
  onSkipSplitDay,
  onDeleteTemplate,
  onDeletePlan,
  onReschedulePlan,
  onSkipPlan,
  onHistory,
  onOpenWorkout,
  onBodyweightLog,
  onTrainingCalendar,
  onOpenBackup,
  onSnoozeBackup,
  onRemoveStarter,
  onUndoBlank,
  onDismissCoachingPrompt,
  onOpenCoachingPreferences,
  onDismissFirstNote,
  syncStatus,
  updateReady = false,
  onOpenUpdate,
  demoActive = false,
  committing = false,
}: {
  existingWorkoutRequest?: string | null;
  /** Another page asked for the list of things to log. */
  logRequested?: boolean;
  onLogOpened?: () => void;
  onExistingWorkoutOpened?: () => void;
  state: TrainingState;
  onHyrox: () => void;
  onStartBlank: () => void;
  onStartMuscles?: (workout: WorkoutSession) => void;
  onQuickCardio: (type: CardioEntry["activityType"], crossfit?: boolean) => void;
  onQuickOwn?: (entry: CustomExerciseEntry) => void;
  onSaveOwn?: (entry: CustomExerciseEntry) => void;
  onRepeat?: (id: string) => void;
  onToggleQuickLog?: (type: QuickLogButton) => void;
  onSaveContext?: (entry: TrainingContextEntry) => void;
  onSaveStreakBreaks?: (entries: StreakBreak[]) => void;
  onUpdateSettings?: (update: (settings: AppSettings) => AppSettings) => void;
  onImport: () => void;
  onImportTemplates?: () => void;
  onCoach: () => void;
  onResume: () => void;
  onStartPlan: (id: string, options?: { preserveDate?: boolean }) => void;
  onSaveTemplate?: (id: string) => void;
  onQueueTemplate?: (id: string) => void;
  onUpdateSplitRotation?: (templateIds: string[], lastCompletedTemplateId?: string | null) => void;
  onSkipSplitDay?: () => void;
  onDeleteTemplate?: (id: string) => void;
  onDeletePlan?: (id: string) => void;
  onReschedulePlan: (id: string, date: string) => void;
  onSkipPlan: (id: string) => void;
  onHistory: () => void;
  onOpenWorkout?: (id: string) => void;
  onBodyweightLog: () => void;
  onTrainingCalendar: () => void;
  onEditGoals?: () => void;
  onOpenBackup?: () => void;
  onSnoozeBackup?: (until: string) => void;
  onRemoveStarter?: () => void;
  onUndoBlank?: () => void;
  onDismissCoachingPrompt?: () => void;
  onOpenCoachingPreferences?: () => void;
  onDismissFirstNote?: () => void;
  syncStatus: SyncStatus;
  updateReady?: boolean;
  onOpenUpdate?: () => void;
  demoActive?: boolean;
  committing?: boolean;
}) {
  const [previewId, setPreviewId] = useState<string | null>(null);
  const [splitDialogOpen, setSplitDialogOpen] = useState(false);
  const [pendingTemplateDelete, setPendingTemplateDelete] = useState<{ id: string; name: string } | null>(null);
  const [pendingPlanDelete, setPendingPlanDelete] = useState<{ id: string; name: string } | null>(null);
  const [overduePrompt, setOverduePrompt] = useState<WorkoutSession | null>(null);
  useEffect(() => {
    if (!existingWorkoutRequest || !state.workouts.some(workout => workout.id === existingWorkoutRequest && workout.status === "planned")) return;
    setPreviewId(existingWorkoutRequest);
    onExistingWorkoutOpened?.();
  }, [existingWorkoutRequest, onExistingWorkoutOpened, state.workouts]);
  const [dismissedNudge, setDismissedNudge] = useState<string | null>(() => typeof window === "undefined" ? null : safeNudge());
  const [localBackupSnoozedUntil, setLocalBackupSnoozedUntil] = useState<string | null>(() => typeof window === "undefined" ? null : safeBackupSnooze());
  const backupSnoozedUntil = state.settings.backupReminderSnoozedUntil ?? localBackupSnoozedUntil;
  const active = selectedActiveWorkout(state);
  const planned = [...state.workouts]
    .filter((workout) => workout.status === "planned" && !workout.isTemplate)
    .sort((a, b) => a.date.localeCompare(b.date) || a.createdAt.localeCompare(b.createdAt));
  const templates = [...state.workouts]
    .filter((workout) => workout.status === "planned" && workout.isTemplate === true)
    .sort((a, b) => (b.updatedAt ?? b.createdAt).localeCompare(a.updatedAt ?? a.createdAt));
  const nextSplit = useMemo(() => nextSplitTemplate(state), [state]);
  const today = useLocalDay();
  const backupReminder = useMemo(() => backupReminderState(state, today), [state, today]);
  const todayEntries = state.workouts.filter((workout) => workout.date === today && workout.status === "completed");
  const streak = useMemo(() => streakDetails(state, today), [state, today]);
  const [streakOpen, setStreakOpen] = useState<{ pauseWeek?: string } | null>(null);
  const streakWaits = streak.thisWeek === "pause" ? "paused" : streak.thisWeek === "freeze" ? "frozen" : null;
  const [contextOpen, setContextOpen] = useState(false);
  const [musclesOpen, setMusclesOpen] = useState(false);
  // [V152-1: TODAY-STATE] Explicit Today state derivation (active -> scheduled today -> post-workout -> idle/split)
  const todayScheduled = !active ? planned.find((w) => w.date === today) ?? null : null;
  // The split day that is already planned for today is that card; a second one would only repeat it.
  const splitIsPlanned = Boolean(nextSplit && todayScheduled?.templateId === nextSplit.template.id);
  const otherPlanned = todayScheduled ? planned.filter((w) => w.id !== todayScheduled.id) : planned;
  const todayCompleted = sortCompletedWorkoutsNewestFirst(todayEntries);
  const todayCompletedCount = todayCompleted.length;
  const leftRunning = active ? leftRunningCopy(active, today) : null;
  const activeProgress = useMemo(() => {
    if (!active) return null;
    if (active.hyrox) {
      const total = active.hyrox.segments.length;
      const done = active.hyrox.segments.filter((s) => s.splitMs !== null).length;
      return { done, total, percent: total > 0 ? Math.min(100, Math.round((done / total) * 100)) : 0 };
    }
    const workingSets = nonSubstitutedWorkoutSets(active).filter((s) => !s.warmup);
    const doneSets = workingSets.filter((s) => s.completed || s.skipped).length;
    const doneCardio = active.cardio.filter((c) => c.completed || c.skipped).length;
    const total = workingSets.length + active.cardio.length;
    const done = doneSets + doneCardio;
    return { done, total, percent: total > 0 ? Math.min(100, Math.round((done / total) * 100)) : 0 };
  }, [active]);
  const weekStartDate = (() => {
    const d = new Date(`${today}T12:00:00`);
    d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
    return localDate(d);
  })();
  const completedSorted = sortCompletedWorkoutsNewestFirst(state.workouts, today);
  const weekCompletedCount = completedSorted.filter((w) => w.date >= weekStartDate).length;
  const upcomingEvents = state.scheduleContext.events.filter((event) => !event.deletedAt && event.date >= today && event.label.trim()).sort((a, b) => a.date.localeCompare(b.date)).slice(0, 3);
  const upcomingRetests = pendingRetests(state.benchmarks ?? [], today).slice(0, 1);
  const visibleEvents = upcomingEvents.slice(0, upcomingRetests.length ? 2 : 3);
  const primaryEvent = !active && state.workouts.length > 0 ? (visibleEvents[0] ?? null) : null;
  const contextEvents = primaryEvent ? visibleEvents.slice(1) : visibleEvents;
  const unit = state.settings.defaultUnit;
  const bwTrend = useMemo(
    () => bodyweightTrendSeries(state.bodyweightEntries.filter((entry) => entry.date <= today), unit),
    [state.bodyweightEntries, today, unit],
  );
  const latestBwPoint = bwTrend.points.at(-1) ?? null;
  const latestWeightDate = state.bodyweightEntries.filter((entry) => entry.date <= today).map((entry) => entry.date).sort().at(-1);
  const weightAge = latestWeightDate ? Math.round((Date.parse(`${today}T12:00:00Z`) - Date.parse(`${latestWeightDate}T12:00:00Z`)) / 86400000) : Infinity;
  const nudgeKey = `${today}:${latestWeightDate ?? "none"}`;

  const daysQuiet = !active && !todayScheduled && todayCompletedCount === 0 && !welcomePending(state) ? quietDays(completedSorted, today) : null;
  // Someone who hid the muscle map does not want muscles here either.
  const showMuscles = (state.settings.progressSections ?? DEFAULT_PROGRESS_SECTIONS).includes("coverage");
  const lastWeek = useMemo(() => active || daysQuiet !== null ? null : lastWeekRecap(state, today), [state, today, active, daysQuiet]);
  const oneButton = !nextSplit && !todayScheduled && state.workouts.some((workout) => workout.status === "completed");
  const logSomethingElse = <LogSomethingElse requested={logRequested} onOpened={onLogOpened} main={oneButton && todayCompletedCount === 0} settings={state.settings} workouts={state.workouts} disabled={Boolean(active) || committing} onBlank={() => onStartBlank()} onMuscles={onStartMuscles ? () => setMusclesOpen(true) : undefined} onImport={onImport} onCoach={onCoach} onChoose={onQuickCardio} custom={state.customExercises} onChooseOwn={onQuickOwn} onSaveOwn={onSaveOwn} onTogglePin={onToggleQuickLog} onHyrox={onHyrox} onImportTemplates={demoActive ? undefined : onImportTemplates} onContext={onSaveContext ? () => setContextOpen(true) : undefined} />;

  return (
    <div className="page-stack today-stack">
      <SavedPlanPreview iconStyle={state.settings.exerciseIconStyle ?? "light"} workout={state.workouts.find((item) => item.id === previewId && item.status === "planned")} active={Boolean(active)} onClose={() => setPreviewId(null)} onStart={onStartPlan} onReschedule={onReschedulePlan} onSaveTemplate={onSaveTemplate} onQueueTemplate={onQueueTemplate} onDeletePlan={onDeletePlan ? (w) => setPendingPlanDelete({ id: w.id, name: w.name }) : undefined} />
      {onUpdateSplitRotation && <SplitRotationDialog open={splitDialogOpen} onOpenChange={setSplitDialogOpen} templates={templates} state={state} onSave={onUpdateSplitRotation} demoActive={demoActive} />}
      {onUpdateSettings && streakOpen && <StreakGoalDialog state={state} today={today} pauseWeek={streakOpen.pauseWeek} onClose={() => setStreakOpen(null)} onSaveBreaks={onSaveStreakBreaks} onChoose={(days) => onUpdateSettings((settings) => withStreakGoal(settings, days, today))} onOpenCalendar={() => { setStreakOpen(null); onTrainingCalendar?.(); }} />}
      {onStartMuscles && musclesOpen && !active && <Suspense fallback={null}><MuscleWorkoutDialog state={state} today={today} disabled={committing} onClose={() => setMusclesOpen(false)} onStart={(workout) => { setMusclesOpen(false); onStartMuscles(workout); }} /></Suspense>}
      <section className="topline">
        <div className="min-w-0">
          <p className="today-date">{new Intl.DateTimeFormat(undefined, { weekday: "long", month: "short", day: "numeric" }).format(new Date())}</p>
          <h1>Today</h1>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          {!active && state.workouts.length > 0 && (
            <button
              type="button"
              className="today-streak-link min-h-11 min-w-11"
              onClick={() => onUpdateSettings ? setStreakOpen({}) : onTrainingCalendar?.()}
              aria-haspopup={onUpdateSettings ? "dialog" : undefined}
              aria-label={`${streak.weeks}-week training streak, ${streak.daysThisWeek} of ${streak.targetDays} days this week (Mon–Sun)${streakWaits ? `, ${streakWaits}` : ""}. ${onUpdateSettings ? "Change weekly goal or open training calendar." : "Open training calendar."}`}
            >
              {streakWaits === "paused" ? <Pause className="is-pause" aria-hidden="true" /> : streakWaits ? <Snowflake className="is-freeze" aria-hidden="true" /> : streak.weeks >= 1 && <Flame className="size-3.5 text-amber-400" aria-hidden="true" />}
              {streak.weeks >= 1 && (
                <>
                  <span className="font-bold text-[var(--lime)] tabular-nums">{streak.weeks}w</span>
                  <span className="text-white/60">·</span>
                </>
              )}
              <span className="tabular-nums text-white/80">{streakWaits ?? <>{streak.daysThisWeek} of {streak.targetDays} days</>}</span>
            </button>
          )}
          {updateReady ? (
            <button
              type="button"
              onClick={onOpenUpdate}
              className="today-version-update"
              aria-label="New update — open Settings"
            >
              <span className="today-version-dot" aria-hidden="true" />
              <span>New update</span>
            </button>
          ) : null}
          {(syncStatus === "offline" || syncStatus === "error") && <span className="data-pill sync-exception"><CloudOff />{syncCopy[syncStatus]}</span>}
        </div>
      </section>

      {state.workouts.length > 0 && (() => {
        const completedDates = new Set(completedSorted.map((w) => w.date)), pauses = livePauses(state.streakBreaks);
        return (
          <button type="button" data-v157="weekly-summary-card" className="week-row" onClick={onTrainingCalendar} aria-label={`This week: ${streak.daysThisWeek} of ${streak.targetDays} days, ${countLabel(weekCompletedCount, "workout")}. Open training calendar.`}>
            {["M", "T", "W", "T", "F", "S", "S"].map((label, offset) => {
              const d = new Date(`${weekStartDate}T12:00:00`);
              d.setDate(d.getDate() + offset);
              const dateKey = localDate(d);
              const done = completedDates.has(dateKey);
              return <span key={dateKey} aria-hidden="true" className={`${done ? "is-done" : ""}${dateKey === today ? " is-today" : ""}${pauses.some((item) => item.start <= dateKey && item.end >= dateKey) ? " is-paused" : ""}`}><small>{label}</small><b>{done ? <Check /> : d.getDate()}</b></span>;
            })}
          </button>
        );
      })()}

      {!active && onUpdateSettings && onSaveStreakBreaks && state.workouts.length > 0 && <StreakLine state={state} today={today} details={streak} onSeen={(id) => onUpdateSettings((settings) => ({ ...settings, streakNoteSeen: id }))} onPauseWeek={(pauseWeek) => setStreakOpen({ pauseWeek })} onSaveBreaks={onSaveStreakBreaks} />}

      {blankStartReversible(state) && <section className="starter-guide" aria-label="Your first workout"><h2>Your first workout</h2><ol><li>Add an exercise, like Bench Press.</li><li>Type your weight and reps, then tap ✓.</li><li>Tap <strong>Finish workout</strong> when you’re done.</li></ol><div className="first-steps-actions"><Button type="button" disabled={committing} onClick={() => onStartBlank()}>Start my first workout</Button><Button type="button" variant="ghost" onClick={onUndoBlank}>Back</Button></div></section>}

      {!active && state.workouts.some(workout => workout.starterSeed && workout.status === "planned") && !state.workouts.some(workout => workout.status === "completed") && <section className="starter-guide"><p className="text-sm font-extrabold text-white">Sample plan</p><p>Preview, start, tap sets to log, and finish when done.</p></section>}

      {!demoActive && starterRemovable(state) && <section className="starter-guide"><p className="mb-2 text-sm text-white/60">Remove starter plan to start from blank.</p><AlertDialog><AlertDialogTrigger asChild><Button type="button" variant="ghost" className="starter-remove">Remove starter</Button></AlertDialogTrigger><AlertDialogContent className="border-white/10 bg-[#171916] text-white"><AlertDialogHeader><AlertDialogTitle>Remove starter setup?</AlertDialogTitle><AlertDialogDescription className="text-white/60">{starterRemovalDescription(state)}</AlertDialogDescription></AlertDialogHeader><AlertDialogFooter><AlertDialogCancel className="border-white/10 bg-transparent text-white">Keep starter</AlertDialogCancel><AlertDialogAction onClick={onRemoveStarter}>Remove starter</AlertDialogAction></AlertDialogFooter></AlertDialogContent></AlertDialog></section>}

      {!active && !blankStartReversible(state) && coachingPromptVisible(state) && <section className="starter-guide"><p>{state.settings.welcomeChoice === "blank" ? "Add coaching preferences in Settings to include them in the summary for your AI." : "Update your starter coach profile before asking an AI."}</p><div className="first-steps-actions"><Button type="button" variant="outline" onClick={onOpenCoachingPreferences}>Set coaching preferences</Button><Button type="button" variant="ghost" onClick={onDismissCoachingPrompt}>Not now</Button></div></section>}

      {state.settings.firstWorkoutNote === "show" && <FirstWorkoutNote onDismiss={onDismissFirstNote} />}

      {!active && state.workouts.length > 0 && (contextEvents.length > 0 || upcomingRetests.length > 0) && <div className="today-context-list">{contextEvents.map((event) => { const days = Math.round((Date.parse(`${event.date}T12:00:00Z`) - Date.parse(`${today}T12:00:00Z`)) / 86400000); return <p key={event.id} className="today-context-line">{days === 0 ? "Today" : `${days} day${days === 1 ? "" : "s"} until`} · {event.label}</p>; })}{upcomingRetests.map(({ item, due }) => { const days = Math.round((Date.parse(`${due}T12:00:00Z`) - Date.parse(`${today}T12:00:00Z`)) / 86400000); return <p key={item.id} className="today-context-line">{days <= 0 ? "Re-test due" : `${days} day${days === 1 ? "" : "s"} until re-test`} · {item.name}</p>; })}</div>}

      {daysQuiet !== null && <QuietWeekCard days={daysQuiet} newestFirst={completedSorted} settings={state.settings} custom={state.customExercises} disabled={committing} again={!nextSplit} onChoose={onQuickCardio} onChooseOwn={onQuickOwn} onRepeat={onRepeat} />}

      {/* [V152-1: TODAY-STATE] State 2: Scheduled Today hero card above Split Rotation */}
      {!active && todayScheduled && (() => {
        return (
          <section className="plan-card today-hero-card" data-v152="today-hero" aria-label="Scheduled workout for today">
            <div>
              <button type="button" className="today-hero-open" aria-label={`Preview ${todayScheduled.name}`} aria-describedby="today-plan-list" onClick={() => setPreviewId(todayScheduled.id)}>
                <span className="today-hero-label">Planned for today</span>
                <h2>{todayScheduled.name}</h2>
                <PlanList id="today-plan-list" workout={todayScheduled} iconStyle={state.settings.exerciseIconStyle ?? "light"} />
              </button>
              <DropdownMenu>
                <DropdownMenuTrigger asChild><Button type="button" size="icon" variant="ghost" aria-label={`More options for ${todayScheduled.name}`} className="today-hero-options size-11 text-white/75"><MoreHorizontal /></Button></DropdownMenuTrigger>
                <DropdownMenuContent align="end" sideOffset={6} collisionPadding={16} className="border-white/10 bg-[#20231e] text-white">
                  <DropdownMenuItem className="min-h-11" onSelect={() => setPreviewId(todayScheduled.id)}><Eye /> Preview or move</DropdownMenuItem>
                  <DropdownMenuItem className="min-h-11" onSelect={() => onSkipPlan(todayScheduled.id)}><SkipForward /> Skip</DropdownMenuItem>
                  {onDeletePlan && <DropdownMenuItem className="min-h-11" variant="destructive" onSelect={() => setPendingPlanDelete({ id: todayScheduled.id, name: todayScheduled.name })}><Trash2 /> Delete</DropdownMenuItem>}
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
            {nextSplit && todayScheduled.templateId !== nextSplit.template.id && (
              <p className="mt-2 text-sm text-white/65">This comes before your next split day ({nextSplit.template.name}).</p>
            )}
            <Button
              data-primary-start="true"
              disabled={committing}
              aria-label={`Start ${todayScheduled.name}`}
              onClick={() => onStartPlan(todayScheduled.id)}
              className="today-main-button"
            ><Play /> Start workout</Button>
          </section>
        );
      })()}

      {!active && todayScheduled && !welcomePending(state) && logSomethingElse}

      {/* [V152-1: TODAY-STATE] State 3: Post-workout Logged Today strip (keeps two-a-day options reachable) */}
      {!active && !todayScheduled && todayCompletedCount > 0 && (
        <DoneToday state={state} today={today} workouts={todayCompleted} onOpenWorkout={onOpenWorkout} muscles={showMuscles} rested={showMuscles && !nextSplit && otherPlanned.length === 0} onHistory={onHistory} />
      )}

      {!active && !todayScheduled && todayCompletedCount > 0 && (state.settings.welcomeChoice || state.workouts.length > 0 || state.goals.some(goal => goal.trim()) || state.coachProfile.trim()) && (
        <section className="today-two-a-day" data-v154="two-a-day-primary" aria-label="Log another session">
          {logSomethingElse}
        </section>
      )}

      {!active && nextSplit && !splitIsPlanned && (
        <section className={`split-next-card ${todayScheduled || todayCompletedCount > 0 ? "today-split-secondary" : "is-hero"}`} aria-label="Next workout in split rotation">
          <p className="eyebrow">Split rotation · Day {nextSplit.index + 1} of {nextSplit.total}</p>
          <div className="mt-1 flex items-start justify-between gap-2">
            <div className="min-w-0 flex-1">
              <h2 className="truncate text-base font-black tracking-[-0.03em] text-white sm:text-lg">{nextSplit.template.name}</h2>
              <p className="mt-0.5 text-xs text-white/60">
                {planMeta(nextSplit.template)}
              </p>
            </div>
            <div className="flex shrink-0 items-center gap-1">
              <Button type="button" size="sm" variant="ghost" onClick={() => setPreviewId(nextSplit.template.id)} className="min-h-11 px-2 text-xs font-semibold text-white/65 hover:bg-white/8 hover:text-white">
                Preview
              </Button>
              {onUpdateSplitRotation && (
                <Button type="button" size="sm" variant="ghost" onClick={() => setSplitDialogOpen(true)} className="min-h-11 px-2 text-xs font-semibold text-white/65 hover:bg-white/8 hover:text-white">
                  Edit
                </Button>
              )}
            </div>
          </div>
          <div className="split-next-actions">
            {(() => {
              const hasPrimaryAbove = Boolean(todayScheduled) || todayCompletedCount > 0;
              return (
                <Button
                  type="button"
                  size="sm"
                  variant={hasPrimaryAbove ? "outline" : "default"}
                  data-primary-start={hasPrimaryAbove ? undefined : "true"}
                  disabled={committing}
                  onClick={() => onStartPlan(nextSplit.template.id)}
                  className={hasPrimaryAbove
                    ? "min-h-11 flex-1 border-white/15 bg-white/[0.03] font-semibold text-white hover:bg-white/8 sm:flex-none"
                    : "min-h-11 flex-1 bg-[var(--lime)] font-black text-[#11140d] hover:bg-[var(--lime)]/90 sm:flex-none"}
                >
                  <Play /> Start
                </Button>
              );
            })()}
            {onSkipSplitDay && nextSplit.total > 1 && (
              <Button type="button" size="sm" variant="ghost" disabled={committing} onClick={onSkipSplitDay} className="min-h-11 text-white/70 hover:bg-white/8 hover:text-white">
                Next day
              </Button>
            )}
          </div>
        </section>
      )}

      {/* [V152-1: TODAY-STATE] State 1: Active workout with live progress bar */}
      {active && (
        <ActiveWorkoutCard workout={active} progress={activeProgress} leftRunning={leftRunning} demo={demoActive} onResume={onResume} />
      )}

      {!active && otherPlanned.length > 0 && (
        <section>
          <h2 className="today-heading">Coming up</h2>
          <PlannedAccordion workouts={otherPlanned} today={today} committing={committing} onStart={(workout) => workout.date < today ? setOverduePrompt(workout) : onStartPlan(workout.id)} onPreview={setPreviewId} onSkip={onSkipPlan} onDelete={onDeletePlan ? (workout) => setPendingPlanDelete({ id: workout.id, name: workout.name }) : undefined} />
        </section>
      )}

      {!active && planned.length > 0 && (
        <>
          <AlertDialog open={Boolean(overduePrompt)} onOpenChange={(open) => { if (!open) setOverduePrompt(null); }}>
            <AlertDialogContent className="border-white/10 bg-[#171916] text-white">
              <AlertDialogHeader>
                <AlertDialogTitle>Start overdue workout “{overduePrompt?.name}”?</AlertDialogTitle>
                <AlertDialogDescription className="text-white/60">
                  Choose whether to log it for its original planned date ({overduePrompt ? formatDate(overduePrompt.date) : ""}) or perform it today.
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter className="flex-wrap gap-2">
                <AlertDialogCancel className="min-h-11 border-white/10 bg-transparent text-white">Cancel</AlertDialogCancel>
                <Button type="button" variant="outline" onClick={() => { if (overduePrompt) onStartPlan(overduePrompt.id, { preserveDate: true }); setOverduePrompt(null); }} className="min-h-11 border-white/15 bg-white/[0.03] text-white">
                  Log for {overduePrompt ? formatDate(overduePrompt.date) : ""}
                </Button>
                <AlertDialogAction onClick={() => { if (overduePrompt) onStartPlan(overduePrompt.id, { preserveDate: false }); setOverduePrompt(null); }} className="min-h-11 bg-[var(--lime)] font-black text-[#11140d] hover:bg-[var(--lime)]/90">
                  Perform today
                </AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
          <AlertDialog open={Boolean(pendingPlanDelete)} onOpenChange={(open) => { if (!open) setPendingPlanDelete(null); }}>
            <AlertDialogContent className="border-white/10 bg-[#171916] text-white">
              <AlertDialogHeader>
                <AlertDialogTitle>Delete planned workout “{pendingPlanDelete?.name}”?</AlertDialogTitle>
                <AlertDialogDescription className="text-white/60">Remove from your planned queue. This does not add a skipped entry to History.</AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel className="border-white/10 bg-transparent text-white">Keep plan</AlertDialogCancel>
                <AlertDialogAction variant="destructive" className="min-h-11" onClick={() => { if (pendingPlanDelete && onDeletePlan) onDeletePlan(pendingPlanDelete.id); setPendingPlanDelete(null); }}>Delete plan</AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        </>
      )}

      {active ? null : !welcomePending(state) && !todayScheduled && todayCompletedCount === 0 ? <section className="today-start" aria-label="Start training">
        {!oneButton && !nextSplit && !blankStartReversible(state) && <button type="button" className="today-main-button" disabled={committing} onClick={() => onStartBlank()}><Plus aria-hidden="true" /> Blank workout</button>}
        {!oneButton && !nextSplit && otherPlanned.length === 0 && <div className="start-list">
          <TodayRow icon={<Clipboard />} title="Import workout" note="Paste a plan from a chat or a coach" onClick={onImport} />
          <TodayRow icon={<Bot />} title="Ask your AI chat" note="Copy a summary and get a plan back" onClick={onCoach} />
        </div>}
        {logSomethingElse}
      </section> : null}

      {oneButton && !active && otherPlanned.length === 0 && todayCompletedCount === 0 && daysQuiet === null && onRepeat && !welcomePending(state) && <DoOneAgain newestFirst={completedSorted} settings={state.settings} disabled={committing} onRepeat={onRepeat} />}
      {!active && lastWeek && <LastWeekCard week={lastWeek} />}

      {!active && !demoActive && backupReminder && !isBackupNudgeSnoozed(backupSnoozedUntil, today) && onOpenBackup ? (
        <div className="today-bodyweight-nudge today-backup-nudge">
          <button type="button" onClick={onOpenBackup}>
            {backupReminder.daysSinceBackup !== null
              ? `Last backup was ${backupReminder.daysSinceBackup} days ago (${countLabel(backupReminder.sessionsSinceBackup, "new session")}) — save a copy?`
              : `${countLabel(backupReminder.sessionsSinceBackup, "logged session")} without a backup yet — save a copy?`}
          </button>
          <button
            type="button"
            aria-label="Dismiss backup reminder"
            onClick={() => {
              const until = nextBackupSnoozeDate(today);
              try { localStorage.setItem("coach-loop-backup-nudge-until", until); } catch { /* Optional preference. */ }
              setLocalBackupSnoozedUntil(until);
              onSnoozeBackup?.(until);
            }}
          >
            <X size={16} />
          </button>
        </div>
      ) : !active && !demoActive && latestWeightDate && weightAge >= 7 && dismissedNudge !== nudgeKey ? (
        <div className="today-bodyweight-nudge">
          <button type="button" onClick={onBodyweightLog}>Haven’t logged bodyweight in a while — log now?</button>
          <button type="button" aria-label="Dismiss bodyweight reminder" onClick={() => { try { localStorage.setItem("coach-loop-bodyweight-nudge", nudgeKey); } catch { /* Optional preference. */ } setDismissedNudge(nudgeKey); }}><X size={16} /></button>
        </div>
      ) : null}

      {!active && state.workouts.length > 0 && (latestBwPoint || primaryEvent) && (
        <div
          data-v161="today-snapshot-grid"
          className={`grid gap-2.5 ${latestBwPoint && primaryEvent ? "grid-cols-2" : "grid-cols-1"}`}
        >
          {latestBwPoint && (
            <button
              type="button"
              onClick={onBodyweightLog}
              className="flex min-h-11 flex-col items-start rounded-2xl border border-white/10 bg-[#171916] px-4 py-3 text-left transition hover:border-white/20"
            >
              <span className="text-sm font-semibold text-white/60">Bodyweight</span>
              <strong className="mt-1 text-base font-black tracking-[-0.02em] text-white tabular-nums">
                {Number(latestBwPoint.raw.toFixed(1))} {unit}
              </strong>
              <span className={`mt-0.5 text-xs font-semibold tabular-nums ${bwTrend.delta7d !== null ? "text-[var(--lime)]" : "text-white/55"}`}>
                {bwTrend.delta7d !== null
                  ? `${bwTrend.delta7d > 0 ? "+" : ""}${bwTrend.delta7d} ${unit} · ${bwTrend.deltaDays}d`
                  : formatDate(latestBwPoint.date)}
              </span>
            </button>
          )}
          {primaryEvent && (() => {
            const days = Math.round((Date.parse(`${primaryEvent.date}T12:00:00Z`) - Date.parse(`${today}T12:00:00Z`)) / 86400000);
            const targetLabel = days <= 180
              ? new Intl.DateTimeFormat(undefined, { month: "short", day: "numeric" }).format(new Date(`${primaryEvent.date}T12:00:00`))
              : formatDate(primaryEvent.date);
            return (
              <button
                type="button"
                onClick={onTrainingCalendar}
                className="flex min-h-11 flex-col items-start rounded-2xl border border-white/10 bg-[#171916] px-4 py-3 text-left transition hover:border-white/20"
              >
                <span className="max-w-full truncate text-sm font-semibold text-white/60">{primaryEvent.label}</span>
                <strong className="mt-1 text-base font-black tracking-[-0.02em] text-white tabular-nums">
                  {days === 0 ? "Today" : `${days} day${days === 1 ? "" : "s"}`}
                </strong>
                <span className="mt-0.5 text-xs font-semibold text-[var(--lime)]">
                  {targetLabel} target
                </span>
              </button>
            );
          })()}
        </div>
      )}


      {!active && templates.length > 0 && (
        <details className="template-library" aria-label="Templates" open={(templates.length <= 3 && !todayScheduled && otherPlanned.length === 0 && !nextSplit) || undefined}>
          <summary className="template-library-summary"><Dumbbell aria-hidden="true" /><strong>Templates</strong><span>{templates.length} saved</span><ChevronRight aria-hidden="true" /></summary>
          <div className="template-library-head">
            <div className="flex flex-wrap items-center gap-1.5">
              {templates.length > 0 && onUpdateSplitRotation && (
                <Button type="button" size="sm" variant="ghost" onClick={() => setSplitDialogOpen(true)} className="min-h-11 px-2.5 text-sm font-bold text-white/75 hover:bg-white/8 hover:text-white">
                  Split rotation
                </Button>
              )}
              {onImportTemplates && !demoActive && (
                <Button type="button" size="sm" variant="ghost" onClick={onImportTemplates} className="min-h-11 px-2.5 text-sm font-bold text-[var(--lime)] hover:bg-[var(--lime)]/10">
                  Import template
                </Button>
              )}
            </div>
          </div>
          {templates.length > 0 ? (() => {
            const splitIds = activeSplitTemplates(state).map((item) => item.id);
            const moveTemplateInSplit = (index: number, delta: -1 | 1) => {
              if (!onUpdateSplitRotation) return;
              const target = index + delta;
              if (target < 0 || target >= splitIds.length) return;
              const copy = [...splitIds];
              const [moved] = copy.splice(index, 1);
              copy.splice(target, 0, moved!);
              onUpdateSplitRotation(copy);
            };
            return (
            <div className="template-library-list">
              {templates.map((template) => {
                const blockNames = [
                  ...template.exercises.map((item) => item.name),
                  ...template.cardio.map((item) => item.name),
                ].filter(Boolean);
                const exerciseSets = template.exercises.reduce((sum, item) => sum + item.sets.length, 0);
                const summary = blockNames.length
                  ? `${blockNames.slice(0, 3).join(" · ")}${blockNames.length > 3 ? ` +${blockNames.length - 3}` : ""}${exerciseSets ? ` · ${countLabel(exerciseSets, "set")}` : ""}`
                  : `${countLabel(template.exercises.length + template.cardio.length, "exercise")} · ${countLabel(exerciseSets, "set")}`;
                const splitIndex = splitIds.indexOf(template.id);
                const inSplit = splitIndex >= 0;
                return (
                  <div key={template.id} className="template-card">
                    <button
                      type="button"
                      disabled={committing}
                      onClick={() => onStartPlan(template.id)}
                      className="template-card-launch"
                    >
                      <span className="min-w-0 flex-1 text-left">
                        <strong className="block truncate text-base font-bold text-white">{template.name}</strong>
                        <small className="mt-0.5 block truncate text-sm text-white/60">{summary}</small>
                      </span>
                      <span className="template-card-start">Start</span>
                    </button>
                    <div className="template-card-actions">
                      <Button
                        size="sm"
                        variant="ghost"
                        aria-label={`Preview template ${template.name}`}
                        onClick={() => setPreviewId(template.id)}
                        className="min-h-11 shrink-0 px-2.5 text-sm font-semibold text-white/70 hover:bg-white/8 hover:text-white"
                      >
                        Preview
                      </Button>
                      <div className="ml-auto flex shrink-0 items-center gap-0.5">
                        {onUpdateSplitRotation && (
                          <>
                            <Button
                              type="button"
                              size="sm"
                              variant="ghost"
                              aria-pressed={inSplit}
                              onClick={() => onUpdateSplitRotation(inSplit ? splitIds.filter((id) => id !== template.id) : [...splitIds, template.id])}
                              className={`min-h-11 px-2 text-sm font-semibold ${inSplit ? "bg-[var(--lime)]/12 text-[var(--lime)]" : "text-white/60 hover:bg-white/8 hover:text-white"}`}
                            >
                              {inSplit ? `Split day ${splitIndex + 1}` : "Add to split"}
                            </Button>
                            {inSplit && splitIds.length > 1 && (
                              <>
                                <Button type="button" size="icon-sm" variant="ghost" disabled={splitIndex === 0} aria-label={`Move ${template.name} up in split`} onClick={() => moveTemplateInSplit(splitIndex, -1)} className="min-h-11 min-w-11 text-white/65 hover:bg-white/8 hover:text-white"><ArrowUp className="size-3.5" /></Button>
                                <Button type="button" size="icon-sm" variant="ghost" disabled={splitIndex === splitIds.length - 1} aria-label={`Move ${template.name} down in split`} onClick={() => moveTemplateInSplit(splitIndex, 1)} className="min-h-11 min-w-11 text-white/65 hover:bg-white/8 hover:text-white"><ArrowDown className="size-3.5" /></Button>
                              </>
                            )}
                          </>
                        )}
                        {onDeleteTemplate && (
                          <Button
                            size="icon-sm"
                            variant="ghost"
                            aria-label={`Remove template ${template.name}`}
                            onClick={() => setPendingTemplateDelete({ id: template.id, name: template.name })}
                            className="template-card-remove text-white/55 hover:bg-white/8 hover:text-white"
                          >
                            <X className="size-3.5" />
                          </Button>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
            );
          })() : null}
          <AlertDialog open={Boolean(pendingTemplateDelete)} onOpenChange={(open) => { if (!open) setPendingTemplateDelete(null); }}>
            <AlertDialogContent className="border-white/10 bg-[#171916] text-white">
              <AlertDialogHeader>
                <AlertDialogTitle>Remove template “{pendingTemplateDelete?.name}”?</AlertDialogTitle>
                <AlertDialogDescription className="text-white/60">This removes the template from your library. Sessions already logged stay in History.</AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel className="border-white/10 bg-transparent text-white">Keep template</AlertDialogCancel>
                <AlertDialogAction variant="destructive" onClick={() => { if (pendingTemplateDelete && onDeleteTemplate) onDeleteTemplate(pendingTemplateDelete.id); setPendingTemplateDelete(null); }}>Remove template</AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        </details>
      )}

      {!active && onSaveContext && !welcomePending(state) && <TrainingContext key={today} entries={state.trainingContext} today={today} open={contextOpen} onOpenChange={setContextOpen} onSave={onSaveContext} />}

      {/* Without a plan still waiting today, the strip at the top already says this. */}
      {!active && todayScheduled && todayCompleted.length > 0 && <button type="button" className="today-logged" onClick={onHistory}><span className="truncate">Logged today: {todayCompleted.length <= 2 ? todayCompleted.map((workout) => workoutDisplayTitle(workout)).join(" · ") : `${todayCompleted.length} workouts (${workoutDisplayTitle(todayCompleted[0])} + ${todayCompleted.length - 1} more)`}</span><ChevronRight aria-hidden="true" /></button>}

    </div>
  );
}

function safeNudge() { try { return localStorage.getItem("coach-loop-bodyweight-nudge"); } catch { return null; } }
