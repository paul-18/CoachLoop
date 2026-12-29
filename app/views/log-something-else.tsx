import { useState } from "react";
import { Bot, CalendarClock, ChevronRight, Clipboard, Dumbbell, Files, PersonStanding, Plus } from "lucide-react";
import type { AppSettings, CardioEntry, CustomExerciseEntry, QuickLogButton, WorkoutSession } from "../domain/training-types";
import { AddActivityDialog } from "./add-activity";

/** The one button on Today for anything that is not the plan: a blank workout, a pasted plan, or any activity. */
export function LogSomethingElse({ settings, workouts = [], disabled, onBlank, onMuscles, onImport, onCoach, onChoose, onTogglePin, onHyrox, onImportTemplates, onContext, custom, onChooseOwn, onSaveOwn, main = false, requested = false, onOpened }: {
  /** The only button there is, when nothing is planned. */
  main?: boolean;
  /** Opens the list from another page. */
  requested?: boolean;
  onOpened?: () => void;
  custom?: readonly CustomExerciseEntry[];
  onChooseOwn?: (entry: CustomExerciseEntry) => void;
  onSaveOwn?: (entry: CustomExerciseEntry) => void;
  settings: AppSettings;
  workouts?: readonly WorkoutSession[];
  disabled: boolean;
  onBlank?: () => void;
  onMuscles?: () => void;
  onImport?: () => void;
  onCoach?: () => void;
  onChoose: (type: CardioEntry["activityType"], crossfit?: boolean) => void;
  onTogglePin?: (type: QuickLogButton) => void;
  onHyrox?: () => void;
  onImportTemplates?: () => void;
  onContext?: () => void;
}) {
  const [open, setOpenHere] = useState(false);
  const setOpen = (next: boolean) => { setOpenHere(next); if (!next && requested) onOpened?.(); };
  const label = main ? "Log something" : "Log something else";
  const run = (action?: () => void) => () => { setOpen(false); action?.(); };
  return <>
    <button type="button" className={main ? "today-main-button log-something-else" : "start-second log-something-else"} disabled={disabled} onClick={() => setOpen(true)}><Plus aria-hidden="true" /> {label}</button>
    <AddActivityDialog
      open={open || (requested && !disabled)}
      onOpenChange={setOpen}
      title={label}
      workouts={workouts}
      iconStyle={settings.exerciseIconStyle ?? "light"}
      disabled={disabled}
      onChoose={onChoose}
      settings={settings}
      onTogglePin={onTogglePin}
      onHyrox={onHyrox}
      custom={custom}
      onChooseOwn={onChooseOwn}
      onSaveOwn={onSaveOwn}
      before={<div className={onMuscles ? "log-choices is-four" : "log-choices"}>
        {onBlank && <button type="button" disabled={disabled} onClick={run(onBlank)}><Dumbbell aria-hidden="true" />Blank workout</button>}
        {onMuscles && <button type="button" disabled={disabled} onClick={run(onMuscles)}><PersonStanding aria-hidden="true" />Pick muscles</button>}
        {onImport && <button type="button" onClick={run(onImport)}><Clipboard aria-hidden="true" />Import workout</button>}
        {onCoach && <button type="button" onClick={run(onCoach)}><Bot aria-hidden="true" />Ask your AI chat</button>}
      </div>}
      after={(onImportTemplates || onContext) && <div className="log-more">
        {onImportTemplates && <button type="button" onClick={run(onImportTemplates)}><Files aria-hidden="true" /><span><strong>Import template</strong><small>Save a workout to use again</small></span><ChevronRight aria-hidden="true" /></button>}
        {onContext && <button type="button" onClick={run(onContext)}><CalendarClock aria-hidden="true" /><span><strong>Travel, sleep or hard work</strong><small>Tell your AI. Not a workout.</small></span><ChevronRight aria-hidden="true" /></button>}
      </div>}
    />
  </>;
}
