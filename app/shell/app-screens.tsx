import { keyboardHeight } from "../pwa/keyboard-height";
import { toast } from "sonner";
import { lazy, Suspense, useCallback, useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { AppMark, navItems, type MainView } from "../views/shared";
import { TodayView } from "../views/today-view";
import { HistoryView } from "../views/history-view";
import { CoachView } from "../views/coach-view";
import { ProgressView } from "../views/progress-view";
import { SettingsView } from "../views/settings-view";
import { FirstSteps } from "../views/first-steps";
import { DemoBar } from "../views/demo-bar";
import { OfflineStatusPill, ReliabilityBar } from "../views/reliability-bar";
import { resolveSessionReceipt, SessionReceiptCard } from "../views/session-receipt";
import { TemplateKeepCard } from "../views/template-keep-card";
import { guideTopic, type GuideTopicId } from "../domain/guide";
import { GuidePointer } from "../views/guide-pointer";
import { keepInTemplate, templateOf, undoKeep } from "../domain/template-update";
import { UNDO_MS } from "../domain/undo-time";
import type { WorkoutSession } from "../domain/training-types";
import { SampleWorkoutPreview } from "../views/sample-workout";
import { welcomePending, addSamplePlan, blankStartState, dismissCoachingPrompt, removeStarterState, undoBlankStart } from "../views/starter-plan";
import { ViewErrorBoundary } from "./view-error-boundary";
import { WorkoutScreen } from "./workout-screen";
import { withPinToggled } from "../domain/quick-log-order";
import { canUndoFinish } from "../domain/workout-transitions";
import { isEmptyLog } from "../domain/backup-reminder";
import { InstallCard } from "../views/install-card";
import { useBackgroundRest } from "./use-background-rest";
import { useSteadyKeyboard } from "./use-steady-keyboard";
import type { ShellModel } from "./use-shell-model";

const ShareCardDialog = lazy(() => import("../views/share-card-dialog").then((m) => ({ default: m.ShareCardDialog })));

/** Eager screens retain offline navigation and the established tab/DOM layout. */
export function AppScreens({ model }: { model: ShellModel }) {
  const { persistence, navigation, workouts, progress, offline, restart, onApplyUpdate, coachDraft, updateCoachDraft, resetCoachDraft } = model;
  const { state, displayedState, applyProjectedUpdate, resolveConflict, restoreBackup, resetAll, busy, syncStatus, localSaveStatus, localSaveError, retrySave, failedAction, dismissFailedAction, demoActive, enterDemo, exitDemo } = persistence;
  const { view, navigateTab, returnTabToTop, openSettingsSection, openTrainingCalendar, calendarRequest, consumeCalendarRequest, bodyweightPromptOpen, setBodyweightPromptOpen, settingsSection, consumeSettingsSection } = navigation;
  const [sharingReceipt, setSharingReceipt] = useState(false);
  const { lastImportId, setLastImportId, lastSessionReceipt, setLastSessionReceipt, finishUndo, undoFinish, deleteWorkout, openCoach, openImport, setCoachOpen, setImportOpen, setImportDraft, activeChoices, resumeWorkout, openActiveWorkout, closeEditor, workoutOpen, editingWorkoutId, displayedWorkout, activeWorkout, committing, setHyroxOpen, startBlank, startBuiltWorkout, startFirstWorkout, quickCardio, startPlannedWorkout, saveAsTemplate, queueTemplateForLater, updateSplitRotation, skipNextSplitDay, reschedulePlan, setSkipWorkoutId, editWorkout, repeatWorkout, replanWorkout } = workouts;
  const [sampleOpen, setSampleOpen] = useState(false);
  const [logRequested, setLogRequested] = useState(false);
  const consumeShareParams = useCallback(() => {
    if (typeof window === "undefined") return;
    const url = new URL(window.location.href);
    const hasShareParams = url.searchParams.has("title") || url.searchParams.has("text") || url.searchParams.has("url");
    if (!hasShareParams) return;
    const sharedText = url.searchParams.get("text") || url.searchParams.get("url");
    if (sharedText && /\[FITLOG:/i.test(sharedText)) {
      setImportDraft(sharedText);
      openImport("single");
    } else if (sharedText?.trim() || url.searchParams.get("title")?.trim()) {
      toast.info("Shared item didn't contain a FITLOG workout plan");
    }
    url.searchParams.delete("title");
    url.searchParams.delete("text");
    url.searchParams.delete("url");
    window.history.replaceState(window.history.state, "", url.toString());
  }, [openImport, setImportDraft]);

  useEffect(() => {
    consumeShareParams();
    if (typeof window === "undefined") return;
    const onResume = () => consumeShareParams();
    window.addEventListener("focus", onResume);
    window.addEventListener("pageshow", onResume);
    window.addEventListener("popstate", onResume);
    document.addEventListener("visibilitychange", onResume);
    return () => {
      window.removeEventListener("focus", onResume);
      window.removeEventListener("pageshow", onResume);
      window.removeEventListener("popstate", onResume);
      document.removeEventListener("visibilitychange", onResume);
    };
  }, [consumeShareParams]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const queue = (window as Window & { launchQueue?: { setConsumer: (cb: (params: { files?: Array<{ getFile: () => Promise<File> }> }) => void) => void } }).launchQueue;
    if (!queue?.setConsumer) return;
    queue.setConsumer((launchParams) => {
      const handle = launchParams?.files?.[0];
      if (!handle) return;
      void handle.getFile().then(async (file) => {
        if (file.size > 2 * 1024 * 1024) {
          toast.error("Opened file is too large to import as a FITLOG plan");
          return;
        }
        const text = (await file.text()).trim();
        if (!text) {
          toast.error("Opened file was empty");
          return;
        }
        if (!/\[FITLOG(?::\d+)?\]/i.test(text)) {
          toast.error("Opened file does not contain a [FITLOG] workout block");
          return;
        }
        setImportDraft(text);
        openImport("single");
      }).catch(() => {
        toast.error("Could not read the opened file");
      });
    });
  }, [openImport, setImportDraft]);
  const startDemo = () => {
    toast.dismiss();
    closeEditor({ skipHistoryRestore: true });
    enterDemo();
    setHyroxOpen(false);
    setSampleOpen(false);
    navigateTab("today");
  };
  const leaveDemo = () => {
    toast.dismiss();
    closeEditor({ skipHistoryRestore: true });
    exitDemo();
    setLastSessionReceipt(null);
    setHyroxOpen(false);
    setSampleOpen(false);
  };
  // The guide's hands-on tours. Practice runs on the sample log; the rest points at the real screens.
  const [guideTour, setGuideTour] = useState<GuideTopicId | null>(null);
  const [guideReturn, setGuideReturn] = useState<GuideTopicId | null>(null);
  const showMe = (id: GuideTopicId) => {
    const { tour } = guideTopic(id);
    if (!tour) return;
    if (tour.sample) startDemo();
    setGuideTour(id);
    if (tour.view === "settings") {
      // Its own places in the browser history: back leads to the topic, and finishing takes them away again.
      window.history.pushState({ view: "settings", guideSteps: 1 }, "");
      openSettingsSection("home");
    }
    else navigateTab(tour.view);
  };
  const closeGuideTour = useCallback(() => setGuideTour(null), []);
  // Coach's own windows belong to no tab, so they would stay open on top of the guide.
  const closeCoachWindows = () => { setCoachOpen(false); setImportOpen(false); };
  const backToGuide = () => {
    if (!guideTour) return;
    closeCoachWindows();
    if (guideTopic(guideTour).tour?.sample) leaveDemo();
    setGuideReturn(guideTour);
    setGuideTour(null);
    const steps = (window.history.state as { guideSteps?: number } | null)?.guideSteps;
    if (steps) { window.history.go(-steps); return; }
    openSettingsSection("guide");
  };
  // Going back to the guide by hand ends the tour too.
  const guideOpened = () => {
    if (!guideTour) return;
    closeCoachWindows();
    if (guideTopic(guideTour).tour?.sample) leaveDemo();
    setGuideTour(null);
  };
  const latestBackToGuide = useRef(backToGuide);
  useEffect(() => { latestBackToGuide.current = backToGuide; });
  const finishGuideTour = useCallback(() => latestBackToGuide.current(), []);
  const answerKeep = (workoutId: string, keepAnswered: boolean) => setLastSessionReceipt((receipt) => receipt?.workout.id === workoutId ? { ...receipt, keepAnswered } : receipt);
  const keepForNextTime = (workout: WorkoutSession, exerciseIds: string[]) => {
    const before = templateOf(state, workout), keptAt = new Date().toISOString();
    if (!before) return;
    applyProjectedUpdate((current) => keepInTemplate(current, workout.id, exerciseIds, keptAt));
    answerKeep(workout.id, true);
    const toastId = toast.success(`“${before.name}” updated for next time`, { duration: UNDO_MS, action: { label: "Undo", onClick: () => {
      toast.dismiss(toastId);
      applyProjectedUpdate((current) => undoKeep(current, before, keptAt));
      answerKeep(workout.id, false);
    } } });
  };
  const dismissFirstNote = () => applyProjectedUpdate(current => ({ ...current, settings: { ...current.settings, firstWorkoutNote: "dismissed" as const }, settingsUpdatedAt: new Date().toISOString() }));
  const [modifyProgress, setModifyProgress] = useState(false);
  const consumeModifyProgress = useCallback(() => setModifyProgress(false), []);
  const { offlineReady, updateReady, release, checkUpdates } = offline;
  const { logBodyweight, deleteBodyweight, updateSettings, removeStartLine, changeActivityType, saveWaist, saveMuscleMapping, saveTrainingContext, saveStreakBreaks, saveCustomExercise } = progress;
  const handleTabChange = (targetView: MainView) => {
    closeEditor();
    navigateTab(targetView);
  };
  useEffect(() => {
    const expectedView = editingWorkoutId ? "history" : "today";
    if (view !== expectedView && workoutOpen) closeEditor();
  }, [view, workoutOpen, editingWorkoutId, closeEditor]);
  useEffect(() => {
    let raf1 = 0;
    let raf2 = 0;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let blurTimer: ReturnType<typeof setTimeout> | undefined;
    let lastVvTop = window.visualViewport?.offsetTop ?? 0;
    const hasFocusedField = () => Boolean(document.activeElement?.matches("input, textarea, select, [contenteditable='true']"));
    const syncKeyboardState = () => {
      const vv = window.visualViewport;
      const keyboardUp = Boolean(hasFocusedField() && vv && window.innerHeight > 0 && (vv.height < window.innerHeight * 0.76 || (window.innerHeight <= 500 && keyboardHeight(window, vv) >= 120)));
      if (keyboardUp) document.documentElement.dataset.keyboardOpen = "true";
      else delete document.documentElement.dataset.keyboardOpen;
    };
    const clearInlineTransforms = () => {
      document.querySelectorAll<HTMLElement>(".mobile-nav, .workout-header, .rest-timer, .hyrox-controls")
        .forEach((node) => node.style.removeProperty("transform"));
    };
    const reanchorFixedChrome = () => {
      syncKeyboardState();
      if (hasFocusedField()) return;
      cancelAnimationFrame(raf1);
      cancelAnimationFrame(raf2);
      raf1 = requestAnimationFrame(() => {
        if (hasFocusedField()) return;
        const nodes = document.querySelectorAll<HTMLElement>(".mobile-nav, .workout-header, .rest-timer, .hyrox-controls");
        // Depth only: iOS puts the bars back in place without the half-pixel hop you could see.
        nodes.forEach((node) => { node.style.transform = "translate3d(0, 0, 0.5px)"; });
        if (nodes[0]) void nodes[0].offsetHeight;
        raf2 = requestAnimationFrame(() => {
          nodes.forEach((node) => node.style.removeProperty("transform"));
        });
      });
    };
    const onVisualViewportScroll = () => {
      const top = window.visualViewport?.offsetTop ?? 0;
      if (top === 0 && lastVvTop === 0) return;
      lastVvTop = top;
      if (!hasFocusedField()) reanchorFixedChrome();
    };
    const onFocusIn = () => {
      clearTimeout(blurTimer);
      clearTimeout(timer);
      syncKeyboardState();
    };
    const onFocusOut = () => {
      clearTimeout(blurTimer);
      blurTimer = setTimeout(() => {
        syncKeyboardState();
        if (!hasFocusedField()) reanchorFixedChrome();
      }, 20);
      clearTimeout(timer);
      timer = setTimeout(() => {
        if (!hasFocusedField()) reanchorFixedChrome();
      }, 120);
    };
    const onVisibility = () => {
      if (document.visibilityState === "visible") reanchorFixedChrome();
    };
    reanchorFixedChrome();
    window.addEventListener("pageshow", reanchorFixedChrome);
    window.addEventListener("focus", reanchorFixedChrome);
    window.addEventListener("orientationchange", reanchorFixedChrome);
    document.addEventListener("visibilitychange", onVisibility);
    document.addEventListener("focusin", onFocusIn);
    document.addEventListener("focusout", onFocusOut);
    const vv = window.visualViewport;
    vv?.addEventListener("resize", reanchorFixedChrome);
    vv?.addEventListener("scroll", onVisualViewportScroll);
    return () => {
      cancelAnimationFrame(raf1);
      cancelAnimationFrame(raf2);
      clearTimeout(timer);
      clearTimeout(blurTimer);
      clearInlineTransforms();
      delete document.documentElement.dataset.keyboardOpen;
      window.removeEventListener("pageshow", reanchorFixedChrome);
      window.removeEventListener("focus", reanchorFixedChrome);
      window.removeEventListener("orientationchange", reanchorFixedChrome);
      document.removeEventListener("visibilitychange", onVisibility);
      document.removeEventListener("focusin", onFocusIn);
      document.removeEventListener("focusout", onFocusOut);
      vv?.removeEventListener("resize", reanchorFixedChrome);
      vv?.removeEventListener("scroll", onVisualViewportScroll);
    };
  }, [workoutOpen, view]);
  useSteadyKeyboard();
  useBackgroundRest(!demoActive && !workoutOpen ? activeWorkout?.id ?? null : null, state.settings.restTimerSound !== false);
  const showingWorkoutScreen = Boolean(
    workoutOpen && displayedWorkout && (
      (view === "today" && !editingWorkoutId && !sampleOpen) ||
      (view === "history" && Boolean(editingWorkoutId))
    ),
  );
  // Manual tabs: a closing message hands focus back to the last tab used, and focus alone must not switch to it.
  return (
      <Tabs activationMode="manual" value={view} onValueChange={(value) => handleTabChange(value as MainView)} className="app-shell min-h-dvh w-full max-w-full min-w-0 bg-[#10120f] text-white">
        <a href="#main-content" className="skip-link">Skip to main content</a>
        <aside className="desktop-rail">
          <div className="rail-brand"><AppMark /></div>
          <nav aria-label="Primary">
            <TabsList className="rail-nav h-auto w-full flex-col gap-1 bg-transparent p-0">
              {navItems.map(({ value, label, icon: Icon }) => <TabsTrigger key={value} id={`desktop-tab-${value}`} aria-controls={`panel-${value}`} value={value} data-active={view === value ? "true" : undefined} aria-current={view === value ? "page" : undefined} onClick={() => { closeEditor(); returnTabToTop(value); }} className="rail-tab min-h-11 flex-none"><Icon />{label}</TabsTrigger>)}
            </TabsList>
          </nav>
        </aside>

        <main id="main-content" tabIndex={-1} className={`app-main${showingWorkoutScreen ? " workout-open" : ""}`}>
          {demoActive && <DemoBar onExit={() => { setGuideTour(null); leaveDemo(); }} />}
          {offline.isOffline && !workoutOpen && <OfflineStatusPill />}
          {!demoActive && !workoutOpen && lastImportId && displayedState.workouts.some(w => w.id === lastImportId && w.status === "planned" && !w.exercises.some(e => e.sets.some(set => set.completed)) && !w.cardio.some(c => c.completed || c.efforts?.some(e => e.completed))) && <ReliabilityBar onDismiss={() => setLastImportId(null)} onUndo={() => { void deleteWorkout(lastImportId, { showUndo: false }).then((ok) => { if (ok) { setLastImportId(null); toast("Unstarted import undone"); } }); }} />}


          {view === "today" && !demoActive && !sampleOpen && !workoutOpen && !displayedState.activeWorkoutId && <InstallCard hasLog={!isEmptyLog(displayedState)} onBackup={() => openSettingsSection("backup")} />}
          {!sampleOpen && !workoutOpen && !displayedState.activeWorkoutId && <FirstSteps state={displayedState} view={view} onBlank={() => applyProjectedUpdate(blankStartState)} onRestore={() => openSettingsSection("backup")} onDemo={startDemo} onImport={() => openImport("single")} onStartWorkout={startFirstWorkout} onOwnWorkout={() => startBlank()} onActivity={quickCardio} onOwn={(entry) => quickCardio("other", false, entry)} onSaveOwn={saveCustomExercise} onHyrox={() => setHyroxOpen(true)} />}
          
          {!workoutOpen && (activeChoices.length > 1 || (activeChoices.length > 0 && !displayedState.activeWorkoutId)) && <div role="status" className="m-3 rounded-xl border border-amber-300/25 p-3 text-sm"><p className="font-bold">Choose the workout to resume</p><div className="mt-2 flex flex-wrap gap-2">{activeChoices.map((choice) => <Button key={choice.id} size="sm" variant="outline" onClick={() => { resumeWorkout(choice.id); }}>{choice.name} · {choice.date}</Button>)}</div></div>}
          {(localSaveStatus === "error" || failedAction) && !workoutOpen && <div role="alert" className="m-3 rounded-xl border border-red-300/30 bg-red-950/30 p-3 text-sm">{failedAction ? "Your last action was not saved, so it did not happen." : "Latest changes are not saved on this device."}{localSaveError ? ` ${localSaveError}` : ""} <Button className="min-h-11" size="sm" onClick={() => void retrySave()}>{failedAction ? "Retry action" : "Retry save"}</Button>{failedAction && <Button className="ml-2 min-h-11" size="sm" variant="ghost" onClick={dismissFailedAction}>Dismiss</Button>}</div>}
          <TabsContent id="panel-today" aria-label="Today" value="today"><ViewErrorBoundary onReload={restart} label="Today" resetKey={view}>{sampleOpen ? <SampleWorkoutPreview unit={displayedState.settings.defaultUnit} onClose={() => setSampleOpen(false)} onAdd={demoActive ? undefined : () => { applyProjectedUpdate(addSamplePlan); setSampleOpen(false); }} /> : workoutOpen && !editingWorkoutId && displayedWorkout ? <WorkoutScreen model={model} /> : welcomePending(displayedState) && !displayedState.activeWorkoutId ? null : <TodayView onRepeat={repeatWorkout} onSaveContext={saveTrainingContext} onSaveStreakBreaks={saveStreakBreaks} onUpdateSettings={updateSettings} demoActive={demoActive} committing={committing} existingWorkoutRequest={navigation.existingWorkoutRequest} onExistingWorkoutOpened={navigation.consumeExistingWorkoutRequest} logRequested={logRequested} onLogOpened={() => setLogRequested(false)} state={displayedState} onHyrox={() => setHyroxOpen(true)} onStartBlank={startBlank} onStartMuscles={startBuiltWorkout} onQuickCardio={quickCardio} onQuickOwn={(entry) => quickCardio("other", false, entry)} onSaveOwn={saveCustomExercise} onToggleQuickLog={(type) => updateSettings((settings) => withPinToggled(settings, type))} onImport={() => openImport("single")} onImportTemplates={() => openImport("template")} onCoach={() => openCoach("single")} onResume={openActiveWorkout} onStartPlan={startPlannedWorkout} onSaveTemplate={saveAsTemplate} onQueueTemplate={queueTemplateForLater} onUpdateSplitRotation={updateSplitRotation} onSkipSplitDay={skipNextSplitDay} onDeleteTemplate={deleteWorkout} onDeletePlan={deleteWorkout} onReschedulePlan={reschedulePlan} onSkipPlan={setSkipWorkoutId} onHistory={() => navigateTab("history")} onOpenWorkout={(id) => { navigation.setExistingWorkoutRequest(id); navigateTab("history"); }} onTrainingCalendar={openTrainingCalendar} onBodyweightLog={() => { setBodyweightPromptOpen(true); navigateTab("progress"); }} onEditGoals={() => openSettingsSection("training-goals")} onOpenBackup={() => openSettingsSection("backup")} onSnoozeBackup={(until) => updateSettings((settings) => ({ ...settings, backupReminderSnoozedUntil: until }))} onRemoveStarter={() => applyProjectedUpdate(removeStarterState)} onUndoBlank={() => applyProjectedUpdate(undoBlankStart)} onDismissCoachingPrompt={() => applyProjectedUpdate(dismissCoachingPrompt)} onOpenCoachingPreferences={() => openSettingsSection("coach-profile")} onDismissFirstNote={dismissFirstNote} syncStatus={syncStatus} updateReady={updateReady} onOpenUpdate={() => openSettingsSection("about")} />}</ViewErrorBoundary></TabsContent>
          <TabsContent id="panel-history" aria-label="History" value="history"><ViewErrorBoundary onReload={restart} label="History" resetKey={view}>{workoutOpen && Boolean(editingWorkoutId) && Boolean(displayedWorkout) ? <WorkoutScreen model={model} /> : <>{(() => { const resolvedReceipt = !demoActive ? resolveSessionReceipt(lastSessionReceipt, displayedState) : null; return resolvedReceipt ? <div className="mx-auto max-w-4xl px-3 pt-4 sm:px-6"><SessionReceiptCard receipt={resolvedReceipt} onDismiss={() => setLastSessionReceipt(null)} onShare={() => setSharingReceipt(true)} onUndo={finishUndo && finishUndo.after.id === resolvedReceipt.workout.id && canUndoFinish(displayedState, finishUndo) ? () => void undoFinish(finishUndo) : undefined} />{Boolean(resolvedReceipt.keep?.length) && <TemplateKeepCard key={resolvedReceipt.workout.id} changes={resolvedReceipt.keep!} onKeep={(ids) => keepForNextTime(resolvedReceipt.workout, ids)} onSkip={() => answerKeep(resolvedReceipt.workout.id, true)} />}{sharingReceipt && <Suspense fallback={null}><ShareCardDialog state={displayedState} workout={resolvedReceipt.workout} onClose={() => setSharingReceipt(false)} /></Suspense>}</div> : null; })()}<HistoryView existingWorkoutRequest={navigation.existingWorkoutRequest} onExistingWorkoutOpened={navigation.consumeExistingWorkoutRequest} state={displayedState} demoActive={demoActive} committing={committing} onDismissFirstNote={dismissFirstNote} onEdit={editWorkout} onRepeat={repeatWorkout} onReplan={replanWorkout} onSaveTemplate={saveAsTemplate} onDelete={deleteWorkout} onUpdateWorkout={workouts.putWorkout} /></>}</ViewErrorBoundary></TabsContent>
          <TabsContent id="panel-coach" aria-label="Coach" value="coach"><ViewErrorBoundary onReload={restart} label="Coach" resetKey={view}><CoachView key={demoActive ? "demo" : "live"} demoActive={demoActive} state={displayedState} draft={coachDraft} onDraftChange={updateCoachDraft} onClearDraft={resetCoachDraft} onEditGoals={() => openSettingsSection("training-goals")} onEditProfile={() => openSettingsSection("coach-profile")} onBuild={(kind) => openCoach(kind ?? "single")} onImport={() => openImport("single")} onGymChange={(update) => applyProjectedUpdate((current) => ({ ...current, settings: update(current.settings), settingsUpdatedAt: new Date().toISOString() }))} onRememberCheckIn={(coachCheckIn) => applyProjectedUpdate((current) => ({ ...current, settings: { ...current.settings, coachCheckIn }, settingsUpdatedAt: new Date().toISOString() }))} onMarkSent={(stampedAt) => applyProjectedUpdate((current) => ({ ...current, settings: { ...current.settings, lastCoachBriefAt: stampedAt ?? new Date().toISOString() }, settingsUpdatedAt: new Date().toISOString() }))} /></ViewErrorBoundary></TabsContent>
          <TabsContent id="panel-progress" aria-label="Progress" value="progress"><ViewErrorBoundary onReload={restart} label="Progress" resetKey={view}><ProgressView onLogActivity={activeWorkout || welcomePending(displayedState) ? undefined : () => { setSampleOpen(false); setLogRequested(true); navigateTab("today"); }} startCustomizing={modifyProgress} onCustomizingOpened={consumeModifyProgress} demoActive={demoActive} committing={committing} activeWorkoutId={activeWorkout?.id ?? null} onResumeActive={(id) => { if (id && id !== activeWorkout?.id) resumeWorkout(id); else { navigateTab("today"); openActiveWorkout(); } }} onOpenPlanOnToday={(id) => { navigation.setExistingWorkoutRequest(id); navigateTab("today"); }} onStartWorkoutOnDate={(date) => { navigateTab("today"); startBlank(date); }} onPlanWorkoutOnDate={workouts.planWorkoutOnDate} onUpdateSettings={updateSettings} onSaveMuscleMapping={saveMuscleMapping} state={displayedState} calendarRequest={calendarRequest} onCalendarOpened={consumeCalendarRequest} onChangeActivityType={changeActivityType} onLogBodyweight={logBodyweight} onDeleteBodyweight={deleteBodyweight} onRemoveStartLine={removeStartLine} bodyweightPromptOpen={bodyweightPromptOpen} onBodyweightPromptChange={setBodyweightPromptOpen} onSaveWaist={saveWaist} onOpenWorkoutInHistory={(id) => { navigation.setExistingWorkoutRequest(id); navigation.navigateTab("history"); }} /></ViewErrorBoundary></TabsContent>
          <TabsContent id="panel-settings" aria-label="Settings" value="settings"><ViewErrorBoundary onReload={restart} label="Settings" resetKey={view}><SettingsView openTopic={guideReturn} onShowMe={showMe} onGuideOpened={guideTour ? guideOpened : undefined} onEquipmentChange={() => updateCoachDraft((current) => current.equipment === undefined ? current : { ...current, equipment: undefined })} openSection={settingsSection} onSectionOpened={consumeSettingsSection} onModifyProgress={() => { setModifyProgress(true); navigateTab("progress"); }} state={displayedState} canonicalState={state} demoActive={demoActive} onEnterDemo={startDemo} setState={applyProjectedUpdate} onResolveConflict={resolveConflict} onRestoreBackup={async (...args) => { setLastSessionReceipt(null); await restoreBackup(...args); if (args[2] === "replace") model.purgeCoachDraft(); }} onReset={async () => { setLastSessionReceipt(null); const ok = await resetAll(); if (ok) model.purgeCoachDraft(); }} offlineReady={offlineReady} updateReady={updateReady} updateStatus={offline.updateStatus} release={release} localSaveStatus={localSaveStatus} updateBlocked={demoActive || busy || !!activeWorkout || workoutOpen || localSaveStatus !== "saved"} onCheckUpdates={demoActive ? undefined : checkUpdates} onApplyUpdate={onApplyUpdate} /></ViewErrorBoundary></TabsContent>
        </main>

        {/* No bottom bar during a live workout: the workout header's Back
            button is the way out (the workout stays active and resumable
            from Today). Tapping a tab used to close the workout mid-set. */}
        {!showingWorkoutScreen && (
        <TabsList className="mobile-nav" aria-label="Primary">
          {navItems.map(({ value, label, icon: Icon }) => <TabsTrigger key={value} id={`mobile-tab-${value}`} aria-controls={`panel-${value}`} value={value} data-active={view === value ? "true" : undefined} aria-current={view === value ? "page" : undefined} onClick={() => { closeEditor(); returnTabToTop(value); }} className="mobile-tab"><Icon /><span>{label}</span></TabsTrigger>)}
        </TabsList>
        )}
        {guideTour && <GuidePointer key={guideTour} tour={guideTopic(guideTour).tour!} onDone={finishGuideTour} onClose={closeGuideTour} />}
      </Tabs>
  );
}
