"use client";
import { Check, ChevronDown, Plus } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import type { CardioEntry } from "../domain/training-types";

export type PickItem = { value: string; label: string; note?: string };
export type PickGroup = { title?: string; items: PickItem[] };
/** More rows than this are only found by typing. */
const MOST_ROWS = 80;

/** A button that opens a list to choose from. For choices too long to show as chips. */
export function ListPicker({ label, value, groups, placeholder = "Choose", disabled = false, hideLabel = false, look = "field", onChange }: {
  label: string; value: string; groups: PickGroup[]; placeholder?: string; disabled?: boolean; hideLabel?: boolean; look?: "field" | "small" | "add"; onChange: (value: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const all = groups.flatMap((group) => group.items);
  const current = all.find((item) => item.value === value)?.label;
  const words = search.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const found = groups.map((group) => ({ ...group, items: group.items.filter((item) => words.every((word) => item.label.toLowerCase().includes(word))) })).filter((group) => group.items.length);
  let left = MOST_ROWS;
  const shown = found.map((group) => { const items = group.items.slice(0, left); left -= items.length; return { ...group, items }; }).filter((group) => group.items.length);
  const hidden = found.reduce((sum, group) => sum + group.items.length, 0) > MOST_ROWS;
  return <>
    {look === "add" ? <Button type="button" variant="outline" className="plain-add mt-3 w-full" disabled={disabled} onClick={() => { setSearch(""); setOpen(true); }}><Plus /> {placeholder}</Button> : <div className={look === "small" ? "pick-small" : "pick-field"}>
      {!hideLabel && <p className="field-label" aria-hidden="true">{label}</p>}
      <button type="button" disabled={disabled} aria-haspopup="dialog" aria-label={current ? `${label}: ${current}` : label} onClick={() => { setSearch(""); setOpen(true); }}><span>{look === "small" ? placeholder : current ?? placeholder}</span><ChevronDown aria-hidden="true" /></button>
    </div>}
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent onOpenAutoFocus={(event) => event.preventDefault()} className="pick-dialog border-white/10 bg-[#151713] text-white sm:max-w-md">
        <DialogHeader className="text-left"><DialogTitle>{label}</DialogTitle><DialogDescription className="sr-only">Tap one to choose it.</DialogDescription></DialogHeader>
        {all.length > 9 && <Input value={search} onChange={(event) => setSearch(event.target.value)} aria-label="Search this list" placeholder="Search" className="h-12 border-0 bg-white/[0.07] text-base" />}
        <div className="pick-rows">
          {shown.map((group, index) => <section key={group.title ?? index} aria-label={group.title ?? label}>
            {group.title && <h3>{group.title}</h3>}
            {group.items.map((item) => <button key={item.value} type="button" aria-pressed={item.value === value} onClick={() => { onChange(item.value); setOpen(false); }}><span>{item.label}{item.note && <small>{item.note}</small>}</span>{item.value === value && <Check aria-hidden="true" />}</button>)}
          </section>)}
          {!shown.length && <p>{words.length ? "Nothing with that name." : "Nothing to choose from yet."}</p>}
          {hidden && <p>Type a name to find the rest.</p>}
        </div>
      </DialogContent>
    </Dialog>
  </>;
}

type ActivityType = CardioEntry["activityType"];
const TYPES: ReadonlyArray<readonly [ActivityType, string]> = [["run", "Run"], ["walk", "Walk"], ["hike", "Hike"], ["ruck", "Ruck"], ["bike", "Bike"], ["swim", "Swim"], ["row", "Row"], ["circuit", "Circuit"], ["mobility", "Mobility"], ["yoga", "Yoga"], ["soccer", "Soccer"], ["grappling", "Grappling"], ["water_polo", "Water polo"], ["force", "Sled"], ["other", "Something else"]];
const TYPE_GROUPS: PickGroup[] = [{ items: TYPES.map(([value, label]) => ({ value, label })) }];

export function ActivityTypePicker({ label = "Activity type", value, onChange }: { label?: string; value: ActivityType; onChange: (type: ActivityType) => void }) {
  return <ListPicker label={label} value={value} groups={TYPE_GROUPS} onChange={(next) => { const type = TYPES.find(([id]) => id === next)?.[0]; if (type) onChange(type); }} />;
}
