import { useState, type ReactNode } from "react";
import { Check, Pencil, Plus, Timer } from "lucide-react";
import { toast } from "sonner";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { activityTypeSvg } from "../domain/exercise-catalog";
import { isCrossfit } from "../domain/crossfit";
import { usualActivityTypes } from "../domain/exercise-suggestions";
import { QUICK_LOG_OPTIONS, type CardioEntry, type CustomExerciseEntry, type QuickLogActivityType, type WorkoutSession } from "../domain/training-types";
import { ExerciseThumb } from "./exercise-thumb";
import { OwnActivityForm, ownActivities, ownPicture } from "./own-activity";

type ActivityType = CardioEntry["activityType"];
type Option = { type: ActivityType; label: string; crossfit?: boolean };
const OPTIONS: Option[] = [...QUICK_LOG_OPTIONS, { type: "other", label: "Other" }];
const CROSSFIT: Option = { type: "circuit", label: "CrossFit", crossfit: true };

function Tiles({ options, iconStyle, disabled, pinned, onChoose }: {
  options: Option[]; iconStyle: "light" | "dark"; disabled?: boolean;
  /** Set only while choosing which come first. */
  pinned?: readonly QuickLogActivityType[]; onChoose: (type: ActivityType, crossfit?: boolean) => void;
}) {
  return <div className="activity-tiles">{options.map((option) => {
    const on = pinned?.includes(option.type as QuickLogActivityType) ?? false;
    return <button key={option.label} type="button" className={`activity-tile${on ? " is-on" : ""}`} disabled={disabled} onClick={() => option.crossfit ? onChoose(option.type, true) : onChoose(option.type)}
      aria-label={pinned ? `${on ? "Unpin" : "Pin"} ${option.label}` : undefined} aria-pressed={pinned ? on : undefined}>
      <ExerciseThumb name={option.label} svg={option.crossfit ? "own-crossfit" : activityTypeSvg(option.type)} size={64} iconStyle={iconStyle} />
      <span>{option.label}</span>
      {on && <Check aria-hidden="true" className="activity-tile-check" />}
    </button>;
  })}</div>;
}

/** Activities you named yourself, with "+ New" last. */
function OwnTiles({ entries, iconStyle, disabled, editing, onChoose, onNew }: { entries: readonly CustomExerciseEntry[]; iconStyle: "light" | "dark"; disabled?: boolean; editing?: boolean; onChoose: (entry: CustomExerciseEntry) => void; onNew?: () => void }) {
  if (!entries.length && !onNew) return null;
  return <div className="activity-tiles own-tiles">
    {entries.map((entry) => <button key={entry.id} type="button" className="activity-tile" disabled={disabled} aria-label={editing ? `Change ${entry.name}` : undefined} onClick={() => onChoose(entry)}>
      <ExerciseThumb name={entry.name} svg={ownPicture(entry)} size={64} iconStyle={iconStyle} /><span>{entry.name}</span>
      {editing && <Pencil aria-hidden="true" className="activity-tile-check is-edit" />}
    </button>)}
    {onNew && <button type="button" className="activity-tile is-new" onClick={onNew}><i aria-hidden="true"><Plus /></i><span>New</span></button>}
  </div>;
}

export function AddActivityGrid({ own = [], onChooseOwn, onNew, workouts, first, iconStyle = "light", disabled, onChoose }: { own?: readonly CustomExerciseEntry[]; onChooseOwn?: (entry: CustomExerciseEntry) => void; onNew?: () => void; /** Chosen in Settings. Everything chosen means nothing was, so use decides instead. */ first?: readonly QuickLogActivityType[]; workouts: readonly WorkoutSession[]; iconStyle?: "light" | "dark"; disabled?: boolean; onChoose: (type: ActivityType, crossfit?: boolean) => void }) {
  const usual: readonly ActivityType[] = first?.length && first.length < QUICK_LOG_OPTIONS.length ? first : usualActivityTypes(workouts);
  const yours = usual.flatMap((type) => OPTIONS.find((option) => option.type === type) ?? []);
  const crossfitIsUsual = workouts.filter((workout) => workout.status === "completed" && workout.cardio.some(isCrossfit)).length > 1;
  if (crossfitIsUsual) yours.unshift(CROSSFIT);
  const rest = OPTIONS.filter((option) => !usual.includes(option.type)).flatMap((option) => option.type === "force" && !crossfitIsUsual ? [CROSSFIT, option] : [option]);
  if (!crossfitIsUsual && !rest.includes(CROSSFIT)) rest.splice(-1, 0, CROSSFIT);
  return <>
    {(yours.length > 0 || (onChooseOwn && (own.length > 0 || onNew))) && <><h3 className="picker-heading">Yours</h3><div className="yours-tiles">{onChooseOwn && <OwnTiles entries={own} iconStyle={iconStyle} disabled={disabled} onChoose={onChooseOwn} onNew={onNew} />}{yours.length > 0 && <Tiles options={yours} iconStyle={iconStyle} disabled={disabled} onChoose={onChoose} />}</div><h3 className="picker-heading">Everything else</h3></>}
    <Tiles options={rest} iconStyle={iconStyle} disabled={disabled} onChoose={onChoose} />
  </>;
}

/** Every activity as a picture. Tapping one starts it; "Choose which come first" picks the ones at the top. */
export function AddActivityDialog({ custom, onChooseOwn, onSaveOwn, open, onOpenChange, workouts, iconStyle = "light", disabled, onChoose, pinned, onTogglePin, onHyrox, title = "Add activity", before, after }: {
  /** Everything of your own; only the activities show here. */
  custom?: readonly CustomExerciseEntry[]; onChooseOwn?: (entry: CustomExerciseEntry) => void; onSaveOwn?: (entry: CustomExerciseEntry) => void;
  open: boolean; onOpenChange: (open: boolean) => void; workouts: readonly WorkoutSession[]; iconStyle?: "light" | "dark"; disabled?: boolean;
  onChoose: (type: ActivityType, crossfit?: boolean) => void; pinned?: readonly QuickLogActivityType[]; onTogglePin?: (type: QuickLogActivityType) => void; onHyrox?: () => void; title?: string; before?: ReactNode; after?: ReactNode;
}) {
  const [choosing, setChoosing] = useState(false);
  const [form, setForm] = useState<{ entry: CustomExerciseEntry | null } | null>(null);
  const own = ownActivities(custom);
  const close = (next: boolean) => { if (!next) { setChoosing(false); setForm(null); } onOpenChange(next); };
  const remove = (entry: CustomExerciseEntry) => {
    const now = new Date().toISOString();
    onSaveOwn?.({ ...entry, updatedAt: now, deletedAt: now });
    setForm(null);
    const toastId = toast(`${entry.name} removed`, { description: "Workouts you logged stay.", action: { label: "Undo", onClick: () => { toast.dismiss(toastId); onSaveOwn?.({ ...entry, updatedAt: new Date().toISOString() }); } } });
  };
  return <Dialog open={open} onOpenChange={close}>
    <DialogContent className="picker-sheet flex flex-col gap-0 overflow-hidden border-white/10 bg-[#171916] p-0 text-white sm:max-w-lg">
      <DialogHeader className="shrink-0 px-4 pt-4 pb-2 text-left">
        <DialogTitle className="pr-8 text-xl font-extrabold">{form ? form.entry ? `Change ${form.entry.name}` : "New activity" : choosing ? "Which come first?" : title}</DialogTitle>
        <DialogDescription className="text-white/65">{form ? "It gets its own button here." : choosing ? own.length ? "Tap the ones you want at the top. Tap your own to change it." : "Tap the activities you want at the top." : "Tap one to log it."}</DialogDescription>
      </DialogHeader>
      <div className="min-h-0 flex-1 overflow-y-auto px-4 pb-4">
        {form && onSaveOwn
          ? <OwnActivityForm key={form.entry?.id ?? "new"} entry={form.entry} entries={own} iconStyle={iconStyle} onCancel={() => setForm(null)} onRemove={remove} onSave={(entry) => { onSaveOwn(entry); setForm(null); }} />
          : choosing && pinned && onTogglePin
          ? <>{onSaveOwn && own.length > 0 && <OwnTiles entries={own} iconStyle={iconStyle} editing onChoose={(entry) => setForm({ entry })} />}<Tiles options={[...QUICK_LOG_OPTIONS]} iconStyle={iconStyle} pinned={pinned} onChoose={(type) => onTogglePin(type as QuickLogActivityType)} /></>
          : <>{before}<AddActivityGrid own={own} onChooseOwn={onChooseOwn && ((entry) => { close(false); onChooseOwn(entry); })} onNew={onSaveOwn && (() => setForm({ entry: null }))} workouts={workouts} first={pinned} iconStyle={iconStyle} disabled={disabled} onChoose={(type, crossfit) => { close(false); if (crossfit) onChoose(type, true); else onChoose(type); }} />
            {onHyrox && <button type="button" className="start-second mt-3" disabled={disabled} onClick={() => { close(false); onHyrox(); }}><Timer aria-hidden="true" /> HYROX race or practice</button>}{after}</>}
      </div>
      {!form && pinned && onTogglePin && <div className="picker-footer"><button type="button" onClick={() => setChoosing((value) => !value)}>{choosing ? "Done" : "Choose which come first"}</button></div>}
    </DialogContent>
  </Dialog>;
}

export function MoreActivitiesButton({ onClick }: { onClick: () => void }) {
  return <div className="picker-footer"><button type="button" onClick={onClick}><Plus aria-hidden="true" /> Search or create your own</button></div>;
}
