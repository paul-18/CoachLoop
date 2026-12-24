import { useState } from "react";
import { Bot, Clipboard, Dumbbell, Plus } from "lucide-react";
import { DEFAULT_QUICK_LOG_ACTIVITIES, type AppSettings, type CardioEntry, type QuickLogActivityType, type WorkoutSession } from "../domain/training-types";
import { AddActivityDialog } from "./add-activity";

/** The one button on Today for anything that is not the plan: a blank workout, a pasted plan, or any activity. */
export function LogSomethingElse({ settings, workouts = [], disabled, onBlank, onImport, onCoach, onChoose, onTogglePin, onHyrox }: {
  settings: AppSettings;
  workouts?: readonly WorkoutSession[];
  disabled: boolean;
  onBlank?: () => void;
  onImport?: () => void;
  onCoach?: () => void;
  onChoose: (type: CardioEntry["activityType"]) => void;
  onTogglePin?: (type: QuickLogActivityType) => void;
  onHyrox?: () => void;
}) {
  const [open, setOpen] = useState(false);
  const pinned = settings.quickLogActivities ?? DEFAULT_QUICK_LOG_ACTIVITIES;
  const run = (action?: () => void) => () => { setOpen(false); action?.(); };
  return <>
    <button type="button" className="start-second log-something-else" disabled={disabled} onClick={() => setOpen(true)}><Plus aria-hidden="true" /> Log something else</button>
    <AddActivityDialog
      open={open}
      onOpenChange={setOpen}
      title="Log something else"
      workouts={workouts}
      iconStyle={settings.exerciseIconStyle ?? "light"}
      disabled={disabled}
      onChoose={onChoose}
      pinned={pinned}
      onTogglePin={onTogglePin}
      onHyrox={onHyrox}
      before={<div className="log-choices">
        {onBlank && <button type="button" disabled={disabled} onClick={run(onBlank)}><Dumbbell aria-hidden="true" />Blank workout</button>}
        {onImport && <button type="button" onClick={run(onImport)}><Clipboard aria-hidden="true" />Import workout</button>}
        {onCoach && <button type="button" onClick={run(onCoach)}><Bot aria-hidden="true" />Ask your AI chat</button>}
      </div>}
    />
  </>;
}
