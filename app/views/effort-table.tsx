"use client";
/** Sled pushes, drags and carries, logged in the same table as a lift: weight, metres, done. */

import { useState, type ComponentProps } from "react";
import { Check, Plus, Trash2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { effortText, usesLevel } from "../domain/activity-logging";
import type { ActivityEffort } from "../domain/training-types";
import { DecimalInput } from "./shared";

type Field = "actualLoad" | "actualLevel" | "actualDistanceM" | "actualDurationSec";
const PLANNED = { actualLoad: "plannedLoad", actualLevel: "plannedLevel", actualDistanceM: "plannedDistanceM", actualDurationSec: "plannedDurationSec" } as const;

export function EffortTable({ efforts, unit, onChange, onToggle, onAdd, onRemove }: {
  efforts: ActivityEffort[];
  unit: "lb" | "kg";
  onChange: (id: string, changes: Partial<ActivityEffort>) => void;
  onToggle: (id: string) => void;
  onAdd: () => void;
  onRemove: (id: string) => void;
}) {
  const [timeShown, setTimeShown] = useState(false);
  const timed = timeShown || efforts.some((effort) => effort.plannedDurationSec !== null || effort.actualDurationSec !== null);
  // Only wheeled sleds such as a Tank M4 have levels, so the box stays away until a plan or a tap asks for it.
  const [levelShown, setLevelShown] = useState(false);
  const leveled = levelShown || usesLevel(efforts);
  const next = efforts.findIndex((effort) => !effort.completed);
  const columns: Array<{ field: Field; label: string; entry: ComponentProps<typeof DecimalInput>["entryUnit"]; max: number }> = [
    { field: "actualLoad", label: "weight", entry: unit, max: 5000 },
    ...(leveled ? [{ field: "actualLevel" as const, label: "level", entry: undefined, max: 100 }] : []),
    { field: "actualDistanceM", label: "metres", entry: "m", max: 1000000 },
    ...(timed ? [{ field: "actualDurationSec" as const, label: "seconds", entry: "s" as const, max: 86400 }] : []),
  ];
  return <div className="effort-table" data-boxes={columns.length}>
    <div className="set-table-heading" aria-hidden="true"><span>Set</span><span>{columns.length > 2 ? unit : `Weight (${unit})`}</span>{leveled && <span>Level</span>}<span>Metres</span>{timed && <span>{columns.length > 3 ? "Sec" : "Seconds"}</span>}<span>Done</span></div>
    {efforts.map((effort, index) => {
      const changed = columns.some(({ field }) => effort[PLANNED[field]] != null && effort[field] != null && effort[field] !== effort[PLANNED[field]]);
      return <div key={effort.id}>
        <div data-v152="set-card" className={`set-row compact-set-row ${effort.completed ? "is-complete" : ""} ${index === next ? "is-next" : ""}`}>
          <DropdownMenu>
            <DropdownMenuTrigger asChild><Button variant="ghost" className="set-number" aria-label={`Options for set ${index + 1}`}><span className="set-number-top">{index + 1}</span></Button></DropdownMenuTrigger>
            <DropdownMenuContent align="start" sideOffset={8} collisionPadding={16} className="border-white/10 bg-[#20231e] text-white">
              {!leveled && <DropdownMenuItem className="min-h-11" onSelect={() => setLevelShown(true)}><Plus /> Add level (Tank sled)</DropdownMenuItem>}
              {levelShown && !usesLevel(efforts) && <DropdownMenuItem className="min-h-11" onSelect={() => setLevelShown(false)}><X /> Hide level</DropdownMenuItem>}
              {!timed && <DropdownMenuItem className="min-h-11" onSelect={() => setTimeShown(true)}><Plus /> Add seconds</DropdownMenuItem>}
              <DropdownMenuItem className="min-h-11 text-red-300" onSelect={() => onRemove(effort.id)}><Trash2 /> Remove set</DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
          {columns.map(({ field, label, entry, max }) => <label key={field} className="set-input"><span>{label}</span>
            <DecimalInput aria-label={`Set ${index + 1}, ${label}`} entryUnit={entry} min={0} max={max} value={effort[field] ?? null} placeholder={effort[PLANNED[field]]?.toString() ?? "—"} className={effort[field] != null ? "has-actual" : "is-target"} onValueChange={(value) => onChange(effort.id, { [field]: value })} />
          </label>)}
          <Button type="button" size="icon" aria-pressed={effort.completed} aria-label={effort.completed ? `Mark set ${index + 1} not done` : `Complete set ${index + 1}`} className={effort.completed ? "set-check complete" : "set-check"} onClick={() => onToggle(effort.id)}><Check /></Button>
        </div>
        {changed && <p className="effort-plan-note">Plan was {effortText(effort, unit, "planned")}</p>}
      </div>;
    })}
    <Button type="button" variant="ghost" className="effort-add" onClick={onAdd}><Plus /> Add set</Button>
  </div>;
}
