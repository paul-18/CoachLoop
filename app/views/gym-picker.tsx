"use client";
import { UNDO_MS } from "../domain/undo-time";
import { useRef, useState } from "react";
import { Pencil, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { activeGym, equipmentList, GYM_EQUIPMENT, GYM_GROUPS, uniqueEquipment, gymText, removeGym, saveGym, toggleEquipment } from "../domain/gyms";
import { uid, type AppSettings, type SavedGym } from "../domain/training-types";

const isKnown = (item: string) => GYM_EQUIPMENT.some((name) => name.toLowerCase() === item.toLowerCase());

/** Where you train today. Picking a place fills in its equipment for the summary. */
export function GymPicker({ settings, compact = false, typed, onChange }: { settings: AppSettings; /** Equipment that goes into this summary. When it is not the gym's, no gym is shown as picked. */ typed?: string; /** One line with a short title. */ compact?: boolean; /** Receives the changed settings; the caller clears any equipment typed for one summary. */ onChange: (update: (settings: AppSettings) => AppSettings) => void }) {
  const [editing, setEditing] = useState<SavedGym | null>(null);
  // Typed equipment stays apart from the buttons, so "Bike rack" never presses Bike on the way.
  const [extra, setExtra] = useState("");
  const open = (gym: SavedGym) => { setExtra(equipmentList(gym.equipment).filter((item) => !isKnown(item)).join(", ")); setEditing({ ...gym, equipment: equipmentList(gym.equipment).filter(isKnown).join(", ") }); };
  const heading = useRef<HTMLHeadingElement>(null);
  const gyms = settings.gyms ?? [], own = activeGym(settings), active = own && typed !== undefined && typed.trim() !== gymText(own).trim() ? null : own;
  const isNew = editing !== null && !gyms.some((gym) => gym.id === editing.id);
  const use = (current: AppSettings, gym: SavedGym | null): AppSettings => ({ ...current, activeGymId: gym?.id ?? null, coachCheckIn: { ...current.coachCheckIn, equipment: gym ? gymText(gym) : "" } });
  const save = () => {
    if (!editing) return;
    const { notes, ...rest } = editing, ownNotes = notes?.trim();
    const gym: SavedGym = { ...rest, name: editing.name.trim(), equipment: uniqueEquipment(`${editing.equipment},${extra}`), ...(ownNotes ? { notes: ownNotes } : {}) };
    if (!gym.name) return;
    onChange((current) => {
      return use(saveGym(current, gym), gym);
    });
    setEditing(null);
  };
  const remove = (gym: SavedGym) => {
    const index = gyms.findIndex((item) => item.id === gym.id), wasActive = active?.id === gym.id;
    setEditing(null);
    onChange((current) => { const next = removeGym(current, gym.id); return wasActive ? use(next, null) : next; });
    const toastId = toast(`${gym.name} removed`, { duration: UNDO_MS, action: { label: "Undo", onClick: () => {
      toast.dismiss(toastId);
      onChange((current) => {
        if (current.gyms?.some((item) => item.id === gym.id)) return current;
        const next = saveGym(current, gym, undefined, index);
        return wasActive && !current.activeGymId && !current.coachCheckIn.equipment ? use(next, gym) : next;
      });
    } } });
  };
  const picked = editing ? equipmentList(editing.equipment) : [];
  const has = (item: string) => picked.some((entry) => entry.toLowerCase() === item.toLowerCase());
  return <div className={`gym-picker${compact ? " is-compact" : ""}`}>
    <div className={compact ? "gym-line" : "contents"}>
    <p className="gym-title">{compact ? "Gym" : "Where are you training?"}</p>
    <div className="choice-chips" role="group" aria-label="Where are you training?">
      {gyms.map((gym) => <button key={gym.id} type="button" aria-pressed={active?.id === gym.id} onClick={() => onChange((current) => use(current, active?.id === gym.id ? null : gym))}>{gym.name}</button>)}
      <button type="button" className="gym-add" aria-label="Add a gym" disabled={gyms.length >= 50} onClick={() => open({ id: uid("gym"), name: "", equipment: "" })}><Plus aria-hidden="true" />{gyms.length ? "" : " Add a gym"}</button>
    </div>
    </div>
    {active && <button type="button" className="gym-has" aria-label={`Change ${active.name}`} onClick={() => open(active)}><span>{active.equipment || active.notes || "Add what it has"}</span><Pencil aria-hidden="true" /></button>}
    {!active && typed?.trim() && <p className="gym-has"><span>{typed.trim()}</span></p>}
    <Dialog open={editing !== null} onOpenChange={(open) => { if (!open) setEditing(null); }}>
      {editing && <DialogContent onOpenAutoFocus={(event) => { event.preventDefault(); heading.current?.focus(); }} className="coach-sheet max-h-[calc(100dvh-32px)] overflow-y-auto border-white/10 bg-[#171916] text-white sm:max-w-md">
        <DialogHeader><DialogTitle ref={heading} tabIndex={-1}>{isNew ? "Add a gym" : "Change gym"}</DialogTitle><DialogDescription className="text-white/65">Your AI will plan with what this place has.</DialogDescription></DialogHeader>
        <label className="field-label">Name<Input value={editing.name} maxLength={60} onChange={(event) => setEditing({ ...editing, name: event.target.value })} placeholder="Home, Hotel, Base gym" className="mt-1.5" /></label>
        <div>
          <p className="field-label">What does it have?</p>
          {GYM_GROUPS.map(([group, items]) => <div key={group} className="gym-group"><p aria-hidden="true">{group}</p>
            <div className="choice-chips gym-equipment" role="group" aria-label={group}>{items.map((item) => <button key={item} type="button" aria-pressed={has(item)} onClick={() => setEditing({ ...editing, equipment: toggleEquipment(editing.equipment, item) })}>{item}</button>)}</div></div>)}
        </div>
        <label className="field-label">Anything else?<Input value={extra} maxLength={500} onChange={(event) => setExtra(event.target.value)} placeholder="Sandbag, dumbbells up to 50 lb" className="mt-1.5" /></label>
        <label className="field-label">Your own notes<Textarea value={editing.notes ?? ""} maxLength={500} rows={2} onChange={(event) => setEditing({ ...editing, notes: event.target.value })} placeholder="Busy after 5 pm, no dropping weights" className="mt-1.5 text-base md:text-base" /></label>
        <div className="flex items-center gap-2">
          {!isNew && <Button type="button" variant="ghost" className="min-h-11 text-red-300" onClick={() => remove(gyms.find((gym) => gym.id === editing.id) ?? editing)}><Trash2 /> Remove</Button>}
          <Button type="button" disabled={!editing.name.trim()} onClick={save} className="ml-auto min-h-12 flex-1 bg-[var(--lime)] font-bold text-[#11140d]">Save gym</Button>
        </div>
      </DialogContent>}
    </Dialog>
  </div>;
}
