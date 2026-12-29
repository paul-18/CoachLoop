import { useState } from "react";
import { Check, Trash2 } from "lucide-react";
import { Input } from "@/components/ui/input";
import { OWN_ICONS, ownIconFor } from "../domain/activity-icons";
import { foldedName } from "../domain/exercise-identity";
import { uid, type CustomExerciseEntry } from "../domain/training-types";
import { ExerciseThumb } from "./exercise-thumb";

const KINDS = [
  { id: "time", label: "Time" },
  { id: "distance", label: "Time and distance" },
  { id: "tick", label: "Just tick it off" },
] as const;
type Kind = (typeof KINDS)[number]["id"];
const kindOf = (entry: CustomExerciseEntry | null): Kind => entry?.tickOnly ? "tick" : entry?.trackingType === "distance_time" ? "distance" : "time";

export const ownActivities = (entries: readonly CustomExerciseEntry[] | undefined) => (entries ?? []).filter((entry) => entry.category === "Activity" && !entry.deletedAt);
export const ownPicture = (entry: Pick<CustomExerciseEntry, "name" | "svgSlug">) => entry.svgSlug || ownIconFor(entry.name);

export function makeOwnActivity(name: string, existing: readonly CustomExerciseEntry[] = [], changes: Partial<CustomExerciseEntry> = {}): CustomExerciseEntry {
  const same = ownActivities(existing).find((entry) => foldedName(entry.name) === foldedName(name));
  return { id: uid("cex"), category: "Activity", trackingType: "time", ...same, svgSlug: same?.svgSlug || ownIconFor(name), name: same?.name ?? name.trim(), ...changes, updatedAt: new Date().toISOString() };
}

/** Pictures in the same line style as the built-in activities. */
export function PicturePicker({ value, iconStyle, onChange }: { value: string; iconStyle: "light" | "dark"; onChange: (slug: string) => void }) {
  return <div className="picture-grid" role="group" aria-label="Pictures">{OWN_ICONS.map((icon) => <button key={icon.slug} type="button" aria-label={icon.label} aria-pressed={value === icon.slug} onClick={() => onChange(icon.slug)}>
    <ExerciseThumb name={icon.label} svg={icon.slug} size={56} iconStyle={iconStyle} />
  </button>)}</div>;
}

/** One small form for an activity of your own: a name, a picture and what you write down. */
export function OwnActivityForm({ entry, entries, iconStyle, onSave, onRemove, onCancel }: {
  entry: CustomExerciseEntry | null; entries: readonly CustomExerciseEntry[]; iconStyle: "light" | "dark";
  onSave: (entry: CustomExerciseEntry) => void; onRemove?: (entry: CustomExerciseEntry) => void; onCancel: () => void;
}) {
  const [name, setName] = useState(entry?.name ?? "");
  // Until one is chosen by hand, the picture follows the name.
  const [picked, setPicked] = useState<string | null>(entry?.svgSlug ?? null);
  const [picking, setPicking] = useState(false);
  const [kind, setKind] = useState<Kind>(kindOf(entry));
  const picture = picked ?? ownIconFor(name);
  const typed = name.trim();
  const taken = Boolean(typed) && ownActivities(entries).some((item) => item.id !== entry?.id && foldedName(item.name) === foldedName(typed));
  const save = () => {
    if (!typed || taken) return;
    const { tickOnly: _was, ...kept } = entry ?? { id: uid("cex"), category: "Activity" };
    onSave({ ...kept, name: typed, trackingType: kind === "distance" ? "distance_time" : "time", svgSlug: picture, updatedAt: new Date().toISOString(), ...(kind === "tick" ? { tickOnly: true } : {}) });
  };
  return <form className="own-form" onSubmit={(event) => { event.preventDefault(); save(); }}>
    <div className="own-form-top">
      <button type="button" className="own-picture" aria-expanded={picking} aria-label="Change picture" onClick={() => setPicking((value) => !value)}>
        <ExerciseThumb name={typed || "Activity"} svg={picture} size={84} iconStyle={iconStyle} /><span>{picking ? "Close" : "Change"}</span>
      </button>
      <label className="field-label">Name<Input value={name} maxLength={60} autoComplete="off" enterKeyHint="done" placeholder="Tennis" onChange={(event) => setName(event.target.value)} className="mt-1.5 min-h-12 border-white/10 bg-black/25 text-base" /></label>
    </div>
    {taken && <p role="alert" className="own-form-note">You already have one with this name.</p>}
    {picking && <PicturePicker value={picture} iconStyle={iconStyle} onChange={(slug) => { setPicked(slug); setPicking(false); }} />}
    <h3 className="picker-heading">What do you write down?</h3>
    <div className="choice-chips" role="group" aria-label="What do you write down?">{KINDS.map((item) => <button key={item.id} type="button" aria-pressed={kind === item.id} onClick={() => setKind(item.id)}>{item.label}</button>)}</div>
    <button type="submit" className="own-form-save" disabled={!typed || taken}><Check aria-hidden="true" /> {typed ? `Save ${typed}` : "Save"}</button>
    <div className="own-form-more"><button type="button" onClick={onCancel}>Cancel</button>{entry && onRemove && <button type="button" className="is-remove" onClick={() => onRemove(entry)}><Trash2 aria-hidden="true" /> Remove</button>}</div>
  </form>;
}
