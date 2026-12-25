import { lazy, Suspense, useState } from "react";
import { SaveErrorBanner } from "../views/save-error-banner";
import { isSimpleQuickActivityWorkout, QuickActivityReview } from "../views/quick-activity-review";
import { ViewErrorBoundary } from "./view-error-boundary";
import { exportCurrentLog } from "./export-current-log";
import { useSteadySaveStatus } from "./use-steady-save-status";
import type { ShellModel } from "./use-shell-model";

const HyroxWorkout = lazy(() => import("../views/hyrox-ui").then((m) => ({ default: m.HyroxWorkout })));
const WorkoutEditor = lazy(() => import("../views/workout-editor").then((m) => ({ default: m.WorkoutEditor })));

export function WorkoutScreen({ model }: { model: ShellModel }) {
  const { displayedState, localSaveStatus, localSaveError, retrySave, failedAction, dismissFailedAction, latestStateRef, committing, demoActive } = model.persistence;
  const { displayedWorkout, editingWorkoutId, quickLogActivityId, putWorkout, finishEditor, discardWorkout, leaveEditor } = model.workouts;
  const { isOffline } = model.offline;
  const saveStatus = useSteadySaveStatus(localSaveStatus);
  const [fullEditorWorkoutId, setFullEditorWorkoutId] = useState<string | null>(null);

  // Decided when a workout opens: adding one activity to a blank workout must not swap the screen under you.
  const [opened, setOpened] = useState<{ id: string; quick: boolean } | null>(null);
  // The same workout opened again from History is a new visit.
  const visit = displayedWorkout ? `${displayedWorkout.id}:${editingWorkoutId ? "edit" : "log"}` : "";
  const simple = displayedWorkout !== null && displayedWorkout !== undefined && isSimpleQuickActivityWorkout(displayedWorkout, quickLogActivityId);
  if (displayedWorkout && opened?.id !== visit) setOpened({ id: visit, quick: simple });

  if (!displayedWorkout) return null;
  const retry = async () => {
    const openId = displayedWorkout.id;
    if (!await retrySave() || editingWorkoutId) return;
    // A retried Finish or Discard leaves nothing to edit; bring the tabs back.
    if (!latestStateRef.current.workouts.some((item) => item.id === openId && item.status === "active")) model.workouts.closeEditor({ skipHistoryRestore: true });
  };
  const forceFullEditor = fullEditorWorkoutId === visit;
  const showQuickReview = !forceFullEditor && simple && opened?.quick !== false;

  return <>
    {(localSaveStatus === "error" || failedAction) && <SaveErrorBanner message={localSaveError} actionFailed={failedAction} onRetry={() => void retry()} onExport={() => exportCurrentLog(latestStateRef.current)} onDismiss={dismissFailedAction} />}
    <div inert={committing} aria-busy={committing}>
    <ViewErrorBoundary onReload={model.restart} label="This workout" resetKey={displayedWorkout.id}>
      {showQuickReview ? (
        <QuickActivityReview
          key={visit}
          workout={displayedWorkout}
          editing={Boolean(editingWorkoutId)}
          unit={displayedState.settings.defaultUnit}
          backLabel={editingWorkoutId ? "Back to History" : "Back to today"}
          demoMode={demoActive}
          isOffline={isOffline}
          soundEnabled={displayedState.settings.restTimerSound !== false}
          history={displayedState.workouts}
          custom={displayedState.customExercises}
          iconStyle={displayedState.settings.exerciseIconStyle ?? "light"}
          onSaveOwn={model.progress.saveCustomExercise}
          onUpdate={putWorkout}
          onFinish={(workout) => finishEditor(workout)}
          onDiscard={editingWorkoutId ? undefined : discardWorkout}
          onBack={() => leaveEditor()}
          onOpenFullEditor={() => setFullEditorWorkoutId(visit)}
        />
      ) : (
        <Suspense fallback={<div className="page-stack" role="status" aria-label="Opening workout"><p className="text-sm text-white/60">Opening workout…</p></div>}>
          {displayedWorkout.hyrox
            ? <HyroxWorkout saveStatus={saveStatus} isOffline={isOffline} history={displayedState.workouts} key={displayedWorkout.id} workout={displayedWorkout} unit={displayedState.settings.defaultUnit} onUpdate={putWorkout} onFinish={finishEditor} onDiscard={editingWorkoutId ? undefined : discardWorkout} onBack={() => leaveEditor()} backLabel={editingWorkoutId ? "Back to History" : "Back to today"} demoMode={demoActive} />
            : <WorkoutEditor key={displayedWorkout.id} demoMode={demoActive} isOffline={isOffline} quickLogActivityId={quickLogActivityId} saveStatus={saveStatus} workout={displayedWorkout} state={displayedState} onIncrement={model.progress.updateLoadIncrement} onUpdateSettings={model.progress.updateSettings} onSaveCustomExercise={model.progress.saveCustomExercise} onUpdate={putWorkout} onSaveTemplate={model.workouts.saveAsTemplate} onFinish={(workout) => finishEditor(workout)} onDiscard={editingWorkoutId ? undefined : discardWorkout} onBack={() => leaveEditor()} backLabel={editingWorkoutId ? "Back to History" : "Back to today"} />}
        </Suspense>
      )}
    </ViewErrorBoundary>
    </div>
  </>;
}
