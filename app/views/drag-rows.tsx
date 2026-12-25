"use client";
import { useRef, useState } from "react";
import { GripVertical } from "lucide-react";

export const movedItem = <T,>(items: readonly T[], from: number, to: number): T[] => {
  const next = [...items];
  const [item] = next.splice(from, 1);
  if (item !== undefined) next.splice(to, 0, item);
  return next;
};

/** Reordering for a short list: drag the handle, or use its arrow keys. */
export function useDragRows<T extends HTMLElement>(count: number, onMove: (from: number, to: number) => void) {
  const list = useRef<T>(null);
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
  const row = (index: number) => ({
    className: drag?.from === index ? "is-dragging" : drag && drag.to !== drag.from && drag.to === index ? (drag.to < drag.from ? "drops-above" : "drops-below") : "",
    style: drag?.from === index ? { transform: `translateY(${drag.dy}px)` } : undefined,
  });
  const handle = (index: number, label: string) => <button type="button" className="goal-handle" aria-label={`Move ${label}. Use the up and down arrow keys, or drag.`}
    onKeyDown={(event) => {
      const to = event.key === "ArrowUp" ? index - 1 : event.key === "ArrowDown" ? index + 1 : -1;
      if (to < 0 || to >= count) return;
      event.preventDefault();
      onMove(index, to);
      requestAnimationFrame(() => list.current?.querySelectorAll<HTMLButtonElement>(".goal-handle")[to]?.focus());
    }}
    onPointerDown={(event) => {
      if (event.button !== 0) return;
      event.currentTarget.setPointerCapture(event.pointerId);
      start.current = { y: event.clientY, middles: [...(list.current?.children ?? [])].map((item) => { const box = item.getBoundingClientRect(); return box.top + box.height / 2; }) };
      setDrag({ from: index, to: index, dy: 0 });
    }}
    onPointerMove={(event) => move(event.clientY)} onPointerUp={() => end(true)} onPointerCancel={() => end(false)}><GripVertical aria-hidden="true" /></button>;
  return { list, row, handle };
}
