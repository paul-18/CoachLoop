import { useState } from "react";
import { Check, Plus, Timer } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { activityTypeSvg } from "../domain/exercise-catalog";
import { usualActivityTypes } from "../domain/exercise-suggestions";
import { QUICK_LOG_OPTIONS, type CardioEntry, type QuickLogActivityType, type WorkoutSession } from "../domain/training-types";
import { ExerciseThumb } from "./exercise-thumb";

type ActivityType = CardioEntry["activityType"];
const OPTIONS: { type: ActivityType; label: string }[] = [...QUICK_LOG_OPTIONS, { type: "other", label: "Other" }];

function Tiles({ options, iconStyle, disabled, pinned, onChoose }: {
  options: { type: ActivityType; label: string }[]; iconStyle: "light" | "dark"; disabled?: boolean;
  /** Set only while choosing shortcuts for Today. */
  pinned?: readonly QuickLogActivityType[]; onChoose: (type: ActivityType) => void;
}) {
  return <div className="activity-tiles">{options.map((option) => {
    const on = pinned?.includes(option.type as QuickLogActivityType) ?? false;
    return <button key={option.type} type="button" className={`activity-tile${on ? " is-on" : ""}`} disabled={disabled} onClick={() => onChoose(option.type)}
      aria-label={pinned ? `${on ? "Unpin" : "Pin"} ${option.label}` : undefined} aria-pressed={pinned ? on : undefined}>
      <ExerciseThumb name={option.label} svg={activityTypeSvg(option.type)} size={64} iconStyle={iconStyle} />
      <span>{option.label}</span>
      {on && <Check aria-hidden="true" className="activity-tile-check" />}
    </button>;
  })}</div>;
}

export function AddActivityGrid({ workouts, iconStyle = "light", disabled, onChoose }: { workouts: readonly WorkoutSession[]; iconStyle?: "light" | "dark"; disabled?: boolean; onChoose: (type: ActivityType) => void }) {
  const usual = usualActivityTypes(workouts);
  const yours = usual.flatMap((type) => OPTIONS.find((option) => option.type === type) ?? []);
  const rest = OPTIONS.filter((option) => !usual.includes(option.type));
  return <>
    {yours.length > 0 && <><h3 className="picker-heading">Yours</h3><Tiles options={yours} iconStyle={iconStyle} disabled={disabled} onChoose={onChoose} /><h3 className="picker-heading">Everything else</h3></>}
    <Tiles options={rest} iconStyle={iconStyle} disabled={disabled} onChoose={onChoose} />
  </>;
}

/** Every activity as a picture. Tapping one starts it; "Choose shortcuts" picks which ones sit on Today. */
export function AddActivityDialog({ open, onOpenChange, workouts, iconStyle = "light", disabled, onChoose, pinned, onTogglePin, onHyrox }: {
  open: boolean; onOpenChange: (open: boolean) => void; workouts: readonly WorkoutSession[]; iconStyle?: "light" | "dark"; disabled?: boolean;
  onChoose: (type: ActivityType) => void; pinned?: readonly QuickLogActivityType[]; onTogglePin?: (type: QuickLogActivityType) => void; onHyrox?: () => void;
}) {
  const [choosing, setChoosing] = useState(false);
  const close = (next: boolean) => { if (!next) setChoosing(false); onOpenChange(next); };
  return <Dialog open={open} onOpenChange={close}>
    <DialogContent className="picker-sheet flex flex-col gap-0 overflow-hidden border-white/10 bg-[#171916] p-0 text-white sm:max-w-lg">
      <DialogHeader className="shrink-0 px-4 pt-4 pb-2 text-left">
        <DialogTitle className="pr-8 text-xl font-extrabold">{choosing ? "Shortcuts on Today" : "Add activity"}</DialogTitle>
        <DialogDescription className="text-white/65">{choosing ? "Tap the ones you want on Today." : "Tap one to log it."}</DialogDescription>
      </DialogHeader>
      <div className="min-h-0 flex-1 overflow-y-auto px-4 pb-4">
        {choosing && pinned && onTogglePin
          ? <Tiles options={[...QUICK_LOG_OPTIONS]} iconStyle={iconStyle} pinned={pinned} onChoose={(type) => onTogglePin(type as QuickLogActivityType)} />
          : <><AddActivityGrid workouts={workouts} iconStyle={iconStyle} disabled={disabled} onChoose={(type) => { close(false); onChoose(type); }} />
            {onHyrox && <button type="button" className="start-second mt-3" disabled={disabled} onClick={() => { close(false); onHyrox(); }}><Timer aria-hidden="true" /> HYROX race or practice</button>}</>}
      </div>
      {pinned && onTogglePin && <div className="picker-footer"><button type="button" onClick={() => setChoosing((value) => !value)}>{choosing ? "Done" : "Choose shortcuts for Today"}</button></div>}
    </DialogContent>
  </Dialog>;
}

export function MoreActivitiesButton({ onClick }: { onClick: () => void }) {
  return <div className="picker-footer"><button type="button" onClick={onClick}><Plus aria-hidden="true" /> Search or create your own</button></div>;
}
