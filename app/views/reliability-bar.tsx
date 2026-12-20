import { useEffect, useRef } from "react";
import { WifiOff } from "lucide-react";
import { Button } from "@/components/ui/button";

export function OfflineStatusPill() {
  return (
    <div className="mx-auto flex max-w-4xl justify-start px-3 pt-2 sm:px-6">
      <div
        role="status"
        aria-live="polite"
        className="inline-flex h-7 max-h-8 items-center gap-1.5 rounded-full border border-amber-300/25 bg-amber-300/10 px-2.5 text-xs font-medium text-amber-100"
      >
        <WifiOff className="size-3.5 shrink-0 text-amber-300" aria-hidden="true" />
        <span>Offline · saving on this device</span>
      </div>
    </div>
  );
}

/** "Last imported plan" bar with an Undo action. It reports its own height so
 * top toasts sit below it instead of covering the Undo button. */
export function ReliabilityBar({ disabled, onUndo }: { disabled?: boolean; onUndo: () => void }) {
  const barRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const bar = barRef.current;
    if (!bar) return;
    const updateHeight = () => document.documentElement.style.setProperty("--reliability-bar-height", `${bar.getBoundingClientRect().height}px`);
    const observer = new ResizeObserver(updateHeight);
    observer.observe(bar);
    updateHeight();
    return () => {
      observer.disconnect();
      document.documentElement.style.removeProperty("--reliability-bar-height");
    };
  }, []);
  return <div ref={barRef} className="reliability-bar"><span>Last imported plan</span><Button size="sm" variant="outline" disabled={disabled} onClick={onUndo}>Undo import</Button></div>;
}
