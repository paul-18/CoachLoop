"use client";
import { Check, ChevronRight } from "lucide-react";
import type { GoalProgress } from "../domain/goal-progress";
import { movedItem, useDragRows } from "./drag-rows";
import { goalListKey } from "./goal-examples";

export const movedGoal = (goals: readonly string[], from: number, to: number) => movedItem(goals, from, to);

/** One line per goal. Tap to change it, drag the handle (or use its arrow keys) to reorder. */
export function GoalList({ goals, progress, onOpen, onMove }: { goals: string[]; /** How close each one is, in the same order. Null shows only the goal. */ progress?: readonly (GoalProgress | null)[]; onOpen: (index: number) => void; onMove: (from: number, to: number) => void }) {
  const { list, row, handle } = useDragRows<HTMLOListElement>(goals.length, onMove);
  return <ol ref={list} className="goal-list">{goals.map((goal, index) => {
    const close = progress?.[index];
    return <li key={goalListKey(goals, index)} {...row(index)}>
      <button type="button" className="goal-open" aria-label={`Edit goal ${index + 1}: ${goal}${close ? `. ${close.label}${close.done ? ", reached" : ""}` : ""}`} onClick={() => onOpen(index)}><b>{index + 1}</b><span className="goal-text">{goal}{close && <small className={`goal-progress${close.done ? " is-done" : ""}`}>{close.done ? <b><Check aria-hidden="true" /> Reached</b> : close.percent !== null && <b>{close.percent}% there</b>} <span>{close.label}</span></small>}</span><ChevronRight aria-hidden="true" /></button>
      {goals.length > 1 && handle(index, `goal ${index + 1}`)}
    </li>;
  })}</ol>;
}
