"use client";
import { Check, ChevronDown, ChevronUp, CircleHelp, MoreHorizontal, SlidersHorizontal, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import type { CardioEntry } from "../domain/training-types";
import { ExerciseThumb } from "./exercise-thumb";

/** Something you only tick off, such as a cold plunge or foam rolling. */
export function TickItem({ activity, svg, iconStyle, isNext, canMoveUp, canMoveDown, onMoveUp, onMoveDown, onChange, onLogAs, onRemove }: {
  activity: CardioEntry; svg?: string | null; iconStyle?: "light" | "dark"; isNext: boolean; canMoveUp: boolean; canMoveDown: boolean;
  onMoveUp: () => void; onMoveDown: () => void; onChange: (activity: CardioEntry) => void; onLogAs?: () => void; onRemove: () => void;
}) {
  const save = (changes: Partial<CardioEntry>) => onChange({ ...activity, ...changes, updatedAt: new Date().toISOString() });
  return <div className={`tick-item${activity.completed ? " is-done" : ""}${isNext ? " is-next" : ""}`}>
    <button type="button" className="tick-main" aria-pressed={activity.completed} aria-label={activity.completed ? `Mark ${activity.name} not done` : `Complete ${activity.name}`} onClick={() => save({ completed: !activity.completed, skipped: false })}>
      <ExerciseThumb name={activity.name} svg={svg ?? null} size={44} iconStyle={iconStyle} />
      <strong>{activity.name}</strong>
      <span className="tick-circle" aria-hidden="true"><Check /></span>
    </button>
    <DropdownMenu><DropdownMenuTrigger asChild><Button variant="ghost" size="icon" className="min-h-11 min-w-11" aria-label={`Options for ${activity.name}`}><MoreHorizontal /></Button></DropdownMenuTrigger>
      <DropdownMenuContent align="end" sideOffset={6} collisionPadding={16} className="border-white/10 bg-[#20231e] text-white">
        {canMoveUp && <DropdownMenuItem className="min-h-11" onSelect={onMoveUp}><ChevronUp /> Move up</DropdownMenuItem>}
        {canMoveDown && <DropdownMenuItem className="min-h-11" onSelect={onMoveDown}><ChevronDown /> Move down</DropdownMenuItem>}
        <DropdownMenuItem className="min-h-11" onSelect={() => save({ tickOnly: false })}><SlidersHorizontal /> Add time or notes</DropdownMenuItem>
        {onLogAs && <DropdownMenuItem className="min-h-11" onSelect={onLogAs}><CircleHelp /> Not showing right?</DropdownMenuItem>}
        <DropdownMenuItem className="min-h-11 text-red-300" onSelect={onRemove}><Trash2 /> Remove</DropdownMenuItem>
      </DropdownMenuContent></DropdownMenu>
  </div>;
}
