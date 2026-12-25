import { WifiOff, X } from "lucide-react";
import { Button } from "@/components/ui/button";

export function OfflineStatusPill() {
  return (
    <div className="mx-auto flex max-w-4xl justify-start px-3 pt-1 sm:px-6">
      <div
        role="status"
        aria-live="polite"
        className="inline-flex h-5 items-center gap-1 text-xs font-medium text-white/60"
      >
        <WifiOff className="size-3 shrink-0" aria-hidden="true" />
        <span>Offline</span>
      </div>
    </div>
  );
}

/** "Last imported plan" bar with an Undo action. */
export function ReliabilityBar({ disabled, onUndo, onDismiss }: { disabled?: boolean; onUndo: () => void; onDismiss?: () => void }) {
  return (
    <div className="reliability-bar">
      <span>Last imported plan</span>
      <Button size="sm" variant="outline" disabled={disabled} onClick={onUndo}>Undo import</Button>
      {onDismiss && (
        <Button type="button" size="icon-sm" variant="ghost" aria-label="Dismiss last imported plan bar" onClick={onDismiss} className="ml-auto min-h-11 min-w-11 text-white/60 hover:text-white">
          <X className="size-4" />
        </Button>
      )}
    </div>
  );
}
