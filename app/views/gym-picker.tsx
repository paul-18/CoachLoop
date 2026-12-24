"use client";
import { useRef, useState } from "react";
import { Pencil, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { activeGym, equipmentList, GYM_EQUIPMENT, gymText, toggleEquipment } from "../domain/gyms";
import { uid, type AppSettings, type SavedGym } from "../domain/training-types";

/** Where you train today. Picking a place fills in its equipment for the summary. */
export function GymPicker({ settings, onChange }: { settings: AppSettings; /** Receives the changed settings; the caller clears any equipment typed for one summary. */ onChange: (update: (settings: AppSettings) => AppSettings) => void }) {
  const [editing, setEditing] = useState<SavedGym | null>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const gyms = settings.gyms ?? [], active = activeGym(settings);
  const isNew = editing !== null && !gyms.some((gym) => gym.id === editing.id);
  const use = (current: AppSettings, gym: SavedGym | null, list = current.gyms ?? []): AppSettings => ({ ...current, gyms: list, activeGymId: gym?.id ?? null, coachCheckIn: { ...current.coachCheckIn, equipment: gym ? gymText(gym) : "" } });
  const save = () => {
    if (!editing) return;
    const gym = { ...editing, name: editing.name.trim(), equipment: equipmentList(editing.equipment).join(", ") };
    if (!gym.name) return;
    onChange((current) => {
      const list = current.gyms ?? [];
      return use(current, gym, list.some((item) => item.id === gym.id) ? list.map((item) => item.id === gym.id ? gym : item) : [...list, gym]);
    });
    setEditing(null);
  };
  const remove = (gym: SavedGym) => {
    const index = gyms.findIndex((item) => item.id === gym.id), wasActive = active?.id === gym.id;
    setEditing(null);
    onChange((current) => { const list = (current.gyms ?? []).filter((item) => item.id !== gym.id); return wasActive ? use(current, null, list) : { ...current, gyms: list }; });
    const toastId = toast(`${gym.name} removed`, { action: { label: "Undo", onClick: () => {
      toast.dismiss(toastId);
      onChange((current) => {
        const list = current.gyms ?? [];
        if (list.some((item) => item.id === gym.id)) return current;
        const next = [...list.slice(0, index), gym, ...list.slice(index)];
        return wasActive && !current.activeGymId && !current.coachCheckIn.equipment ? use(current, gym, next) : { ...current, gyms: next };
      });
    } } });
  };
  const known = GYM_EQUIPMENT as readonly string[];
  const picked = editing ? equipmentList(editing.equipment) : [];
  const has = (item: string) => picked.some((entry) => entry.toLowerCase() === item.toLowerCase());
  return <div className="gym-picker">
    <p className="gym-title">Where are you training?</p>
    <div className="choice-chips" role="group" aria-label="Where are you training?">
      {gyms.map((gym) => <button key={gym.id} type="button" aria-pressed={active?.id === gym.id} onClick={() => onChange((current) => use(current, active?.id === gym.id ? null : gym))}>{gym.name}</button>)}
      <button type="button" className="gym-add" aria-label="Add a gym" disabled={gyms.length >= 50} onClick={() => setEditing({ id: uid("gym"), name: "", equipment: "" })}><Plus aria-hidden="true" />{gyms.length ? "" : " Add a gym"}</button>
    </div>
    {active && <button type="button" className="gym-has" aria-label={`Change ${active.name}`} onClick={() => setEditing(active)}><span>{active.equipment || "Add what it has"}</span><Pencil aria-hidden="true" /></button>}
    <Dialog open={editing !== null} onOpenChange={(open) => { if (!open) setEditing(null); }}>
      {editing && <DialogContent onOpenAutoFocus={(event) => { event.preventDefault(); heading.current?.focus(); }} className="coach-sheet max-h-[calc(100dvh-32px)] overflow-y-auto border-white/10 bg-[#171916] text-white sm:max-w-md">
        <DialogHeader><DialogTitle ref={heading} tabIndex={-1}>{isNew ? "Add a gym" : "Change gym"}</DialogTitle><DialogDescription className="text-white/65">Your AI will plan with what this place has.</DialogDescription></DialogHeader>
        <label className="field-label">Name<Input value={editing.name} maxLength={60} onChange={(event) => setEditing({ ...editing, name: event.target.value })} placeholder="Home, Hotel, Base gym" className="mt-1.5" /></label>
        <div>
          <p className="field-label">What does it have?</p>
          <div className="choice-chips gym-equipment mt-2" role="group" aria-label="What does it have?">{GYM_EQUIPMENT.map((item) => <button key={item} type="button" aria-pressed={has(item)} onClick={() => setEditing({ ...editing, equipment: toggleEquipment(editing.equipment, item) })}>{item}</button>)}</div>
        </div>
        <GymExtra key={editing.id} value={picked.filter((item) => !known.some((name) => name.toLowerCase() === item.toLowerCase())).join(", ")} onChange={(text) => setEditing((current) => current && { ...current, equipment: [...equipmentList(current.equipment).filter((item) => known.some((name) => name.toLowerCase() === item.toLowerCase())), ...equipmentList(text)].join(", ") })} />
        <div className="flex items-center gap-2">
          {!isNew && <Button type="button" variant="ghost" className="min-h-11 text-red-300" onClick={() => remove(editing)}><Trash2 /> Remove</Button>}
          <Button type="button" disabled={!editing.name.trim()} onClick={save} className="ml-auto min-h-12 flex-1 bg-[var(--lime)] font-bold text-[#11140d]">Save gym</Button>
        </div>
      </DialogContent>}
    </Dialog>
  </div>;
}

/** Keeps what is being typed as typed, so a comma or space is not eaten while writing. */
function GymExtra({ value, onChange }: { value: string; onChange: (text: string) => void }) {
  const [text, setText] = useState(value);
  return <label className="field-label">Anything else?<Input value={text} maxLength={500} onChange={(event) => { setText(event.target.value); onChange(event.target.value); }} placeholder="Dumbbells up to 50 lb" className="mt-1.5" /></label>;
}
