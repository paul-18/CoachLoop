import { Suspense, lazy } from "react";
import { CoachDialog } from "../views/coach-dialog";
import { ImportWorkoutDialog } from "../views/import-workout-dialog";
import { SkipWorkoutDialog } from "../views/skip-workout-dialog";
import type { ShellModel } from "./use-shell-model";

const HyroxSetup = lazy(() => import("../views/hyrox-ui").then((m) => ({ default: m.HyroxSetup })));

export function AppDialogs({ model }: { model: ShellModel }) {
  const { displayedState, applyProjectedUpdate } = model.persistence;
  const { hyroxOpen, setHyroxOpen, startWorkout, savePlannedWorkout, savePlannedBatch, saveTemplatesBatch, activeWorkout, importOpen, setImportOpen, importMode, importDraft, setImportDraft, importListFirst, setImportListFirst, skipWorkout, setSkipWorkoutId, skipPlannedWorkout, coachOpen, setCoachOpen, coachPlanKind } = model.workouts;
  return <>
      {hyroxOpen && <Suspense fallback={null}><HyroxSetup open={hyroxOpen} onOpenChange={setHyroxOpen} onStart={startWorkout} onSave={savePlannedWorkout} active={Boolean(activeWorkout)} unit={displayedState.settings.defaultUnit} /></Suspense>}
      <ImportWorkoutDialog open={importOpen} initialMode={importMode} listFirst={importListFirst} demoActive={model.persistence.demoActive} onOpenChange={open => { setImportOpen(open); if (!open) setImportListFirst(false); }} text={importDraft} onTextChange={setImportDraft} state={displayedState} onStart={startWorkout} onSave={savePlannedWorkout} onSaveBatch={savePlannedBatch} onSaveTemplates={saveTemplatesBatch} onOpenExisting={workout => { if (workout.status === "active") model.workouts.resumeWorkout(workout.id); else { model.navigation.setExistingWorkoutRequest(workout.id); model.navigation.navigateTab(workout.status === "planned" ? "today" : "history"); } }} />
      <SkipWorkoutDialog workout={skipWorkout} open={Boolean(skipWorkout)} onOpenChange={(open) => { if (!open) setSkipWorkoutId(null); }} onSkip={skipPlannedWorkout} />
      <CoachDialog key={model.persistence.demoActive ? "demo" : "live"} open={coachOpen} initialPlanKind={coachPlanKind} onOpenChange={setCoachOpen} state={displayedState} draft={model.coachDraft} onDraftChange={model.updateCoachDraft} onClearDraft={model.resetCoachDraft} onRemember={(coachCheckIn) => applyProjectedUpdate((current) => ({ ...current, settings: { ...current.settings, coachCheckIn }, settingsUpdatedAt: new Date().toISOString() }))} onMarkSent={(stampedAt) => applyProjectedUpdate((current) => ({ ...current, settings: { ...current.settings, lastCoachBriefAt: stampedAt ?? new Date().toISOString() }, settingsUpdatedAt: new Date().toISOString() }))} />
  </>;
}
