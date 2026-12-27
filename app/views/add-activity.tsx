import { UNDO_MS } from "../domain/undo-time";
import { useState, type ReactNode } from "react";
import { Check, Pencil, Plus, Timer } from "lucide-react";
import { toast } from "sonner";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { activityTypeSvg } from "../domain/exercise-catalog";
import { ACTIVITY_BUTTONS, buttonOrder, pinnedButtons } from "../domain/quick-log-order";
import type { AppSettings, CardioEntry, CustomExerciseEntry, QuickLogButton, WorkoutSession } from "../domain/training-types";
import { ExerciseThumb } from "./exercise-thumb";
import { OwnActivityForm, ownActivities, ownPicture } from "./own-activity";

type ActivityType = CardioEntry["activityType"];
type Option = { type: ActivityType; label: string; crossfit?: boolean };
const OPTIONS = new Map<QuickLogButton, Option>(ACTIVITY_BUTTONS.map(({ type, label }) => [type, type === "crossfit" ? { type: "circuit", label, crossfit: true } : { type, label }]));
const buttonOf = (option: Option): QuickLogButton => option.crossfit ? "crossfit" : option.type as QuickLogButton;
const tilesFor = (types: readonly QuickLogButton[]) => types.flatMap((type) => OPTIONS.get(type) ?? []);
export const buttonPicture = (type: QuickLogButton) => type === "crossfit" ? "own-crossfit" : activityTypeSvg(type);

function Tiles({ options, iconStyle, disabled, pinned, onChoose }: {
  options: Option[]; iconStyle: "light" | "dark"; disabled?: boolean;
  /** Set only while choosing which come first. */
  pinned?: readonly QuickLogButton[]; onChoose: (type: ActivityType, crossfit?: boolean) => void;
}) {
  return <div className="activity-tiles">{options.map((option) => {
    const on = pinned?.includes(buttonOf(option)) ?? false;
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

export function AddActivityGrid({ own = [], onChooseOwn, onNew, workouts, settings = {}, iconStyle = "light", disabled, onChoose }: { own?: readonly CustomExerciseEntry[]; onChooseOwn?: (entry: CustomExerciseEntry) => void; onNew?: () => void; /** What is pinned and hidden. */ settings?: Pick<AppSettings, "quickLogActivities" | "hiddenActivities">; workouts: readonly WorkoutSession[]; iconStyle?: "light" | "dark"; disabled?: boolean; onChoose: (type: ActivityType, crossfit?: boolean) => void }) {
  const [showHidden, setShowHidden] = useState(false);
  const order = buttonOrder(settings, workouts);
  const yours = tilesFor(order.first);
  const rest: Option[] = [...tilesFor(order.rest), ...(showHidden ? tilesFor(order.hidden) : []), { type: "other", label: "Other" }];
  return <>
    {(yours.length > 0 || (onChooseOwn && (own.length > 0 || onNew))) && <><h3 className="picker-heading">Yours</h3><div className="yours-tiles">{onChooseOwn && <OwnTiles entries={own} iconStyle={iconStyle} disabled={disabled} onChoose={onChooseOwn} onNew={onNew} />}{yours.length > 0 && <Tiles options={yours} iconStyle={iconStyle} disabled={disabled} onChoose={onChoose} />}</div><h3 className="picker-heading">Everything else</h3></>}
    <Tiles options={rest} iconStyle={iconStyle} disabled={disabled} onChoose={onChoose} />
    {order.hidden.length > 0 && !showHidden && <button type="button" className="start-second mt-3" onClick={() => setShowHidden(true)}>Show hidden ({order.hidden.length})</button>}
  </>;
}

/** Every activity as a picture. Tapping one starts it; "Choose which come first" picks the ones at the top. */
export function AddActivityDialog({ custom, onChooseOwn, onSaveOwn, open, onOpenChange, workouts, iconStyle = "light", disabled, onChoose, settings, onTogglePin, onHyrox, title = "Add activity", before, after }: {
  /** Everything of your own; only the activities show here. */
  custom?: readonly CustomExerciseEntry[]; onChooseOwn?: (entry: CustomExerciseEntry) => void; onSaveOwn?: (entry: CustomExerciseEntry) => void;
  open: boolean; onOpenChange: (open: boolean) => void; workouts: readonly WorkoutSession[]; iconStyle?: "light" | "dark"; disabled?: boolean;
  onChoose: (type: ActivityType, crossfit?: boolean) => void; settings?: Pick<AppSettings, "quickLogActivities" | "hiddenActivities">; onTogglePin?: (type: QuickLogButton) => void; onHyrox?: () => void; title?: string; before?: ReactNode; after?: ReactNode;
}) {
  const [choosing, setChoosing] = useState(false);
  const [form, setForm] = useState<{ entry: CustomExerciseEntry | null } | null>(null);
  const own = ownActivities(custom);
  const close = (next: boolean) => { if (!next) { setChoosing(false); setForm(null); } onOpenChange(next); };
  const remove = (entry: CustomExerciseEntry) => {
    const now = new Date().toISOString();
    onSaveOwn?.({ ...entry, updatedAt: now, deletedAt: now });
    setForm(null);
    const toastId = toast(`${entry.name} removed`, { description: "Workouts you logged stay.", duration: UNDO_MS, action: { label: "Undo", onClick: () => { toast.dismiss(toastId); onSaveOwn?.({ ...entry, updatedAt: new Date().toISOString() }); } } });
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
          : choosing && settings && onTogglePin
          ? <>{onSaveOwn && own.length > 0 && <OwnTiles entries={own} iconStyle={iconStyle} editing onChoose={(entry) => setForm({ entry })} />}<Tiles options={[...OPTIONS.values()]} iconStyle={iconStyle} pinned={pinnedButtons(settings)} onChoose={(type, crossfit) => onTogglePin(crossfit ? "crossfit" : type as QuickLogButton)} /></>
          : <>{before}<AddActivityGrid own={own} onChooseOwn={onChooseOwn && ((entry) => { close(false); onChooseOwn(entry); })} onNew={onSaveOwn && (() => setForm({ entry: null }))} workouts={workouts} settings={settings} iconStyle={iconStyle} disabled={disabled} onChoose={(type, crossfit) => { close(false); if (crossfit) onChoose(type, true); else onChoose(type); }} />
            {onHyrox && <button type="button" className="start-second mt-3" disabled={disabled} onClick={() => { close(false); onHyrox(); }}><Timer aria-hidden="true" /> HYROX race or practice</button>}{after}</>}
      </div>
      {!form && settings && onTogglePin && <div className="picker-footer"><button type="button" onClick={() => setChoosing((value) => !value)}>{choosing ? "Done" : "Choose which come first"}</button></div>}
    </DialogContent>
  </Dialog>;
}

export function MoreActivitiesButton({ onClick }: { onClick: () => void }) {
  return <div className="picker-footer"><button type="button" onClick={onClick}><Plus aria-hidden="true" /> Search or create your own</button></div>;
}
