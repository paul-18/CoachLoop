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

/** "Last imported plan" bar with an Undo action. */
export function ReliabilityBar({ disabled, onUndo }: { disabled?: boolean; onUndo: () => void }) {
  return <div className="reliability-bar"><span>Last imported plan</span><Button size="sm" variant="outline" disabled={disabled} onClick={onUndo}>Undo import</Button></div>;
}
