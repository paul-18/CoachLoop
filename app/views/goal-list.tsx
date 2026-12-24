"use client";
import { useRef, useState } from "react";
import { ChevronRight, GripVertical } from "lucide-react";
import { goalListKey } from "./goal-examples";

export const movedGoal = (goals: readonly string[], from: number, to: number) => {
  const next = [...goals];
  const [goal] = next.splice(from, 1);
  if (goal !== undefined) next.splice(to, 0, goal);
  return next;
};

/** One line per goal. Tap to change it, drag the handle (or use its arrow keys) to reorder. */
export function GoalList({ goals, onOpen, onMove }: { goals: string[]; onOpen: (index: number) => void; onMove: (from: number, to: number) => void }) {
  const list = useRef<HTMLOListElement>(null);
  const [drag, setDrag] = useState<{ from: number; to: number; dy: number } | null>(null);
  const start = useRef<{ y: number; middles: number[] } | null>(null);
  const move = (y: number) => {
    const began = start.current;
    if (!began || !drag) return;
    const dy = y - began.y;
    const middle = began.middles[drag.from]! + dy;
    const to = began.middles.reduce((spot, point, index) => index !== drag.from && (index < drag.from ? middle < point : middle > point) ? (index < drag.from ? Math.min(spot, index) : Math.max(spot, index)) : spot, drag.from);
    setDrag({ from: drag.from, to, dy });
  };
  const end = (commit: boolean) => {
    if (commit && drag && drag.to !== drag.from) onMove(drag.from, drag.to);
    start.current = null;
    setDrag(null);
  };
  return <ol ref={list} className="goal-list">{goals.map((goal, index) => <li key={goalListKey(goals, index)} className={drag?.from === index ? "is-dragging" : drag && drag.to !== drag.from && drag.to === index ? (drag.to < drag.from ? "drops-above" : "drops-below") : ""} style={drag?.from === index ? { transform: `translateY(${drag.dy}px)` } : undefined}>
    <button type="button" className="goal-open" aria-label={`Edit goal ${index + 1}: ${goal}`} onClick={() => onOpen(index)}><b>{index + 1}</b><span>{goal}</span><ChevronRight aria-hidden="true" /></button>
    {goals.length > 1 && <button type="button" className="goal-handle" aria-label={`Move goal ${index + 1}. Use the up and down arrow keys, or drag.`}
      onKeyDown={(event) => {
        const to = event.key === "ArrowUp" ? index - 1 : event.key === "ArrowDown" ? index + 1 : -1;
        if (to < 0 || to >= goals.length) return;
        event.preventDefault();
        onMove(index, to);
        requestAnimationFrame(() => list.current?.querySelectorAll<HTMLButtonElement>(".goal-handle")[to]?.focus());
      }}
      onPointerDown={(event) => {
        if (event.button !== 0) return;
        event.currentTarget.setPointerCapture(event.pointerId);
        start.current = { y: event.clientY, middles: [...(list.current?.children ?? [])].map((row) => { const box = row.getBoundingClientRect(); return box.top + box.height / 2; }) };
        setDrag({ from: index, to: index, dy: 0 });
      }}
      onPointerMove={(event) => move(event.clientY)} onPointerUp={() => end(true)} onPointerCancel={() => end(false)}><GripVertical aria-hidden="true" /></button>}
  </li>)}</ol>;
}
