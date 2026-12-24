import { Button } from "@/components/ui/button";

/** Fixed warnings sit outside the padded app shell and need their own insets.
 * The top offset (globals.css) keeps the workout header and its Back button clear. */
export function SaveErrorBanner({ message, onRetry, actionFailed = false, onExport, onDismiss }: { message?: string | null; onRetry: () => void; actionFailed?: boolean; onExport?: () => void; onDismiss?: () => void }) {
  const lead = actionFailed ? "Your last action was not saved, so it did not happen. " : "Latest changes are not saved on this device. ";
  const text = message ? `${lead}${message} ` : lead;
  return <div role="alert" className="save-error-banner fixed z-[100] overflow-y-auto rounded-xl border border-red-300/30 bg-[#371f20] p-3 text-sm text-white" style={{
    left: "max(12px, env(safe-area-inset-left, 0px))",
    right: "max(12px, env(safe-area-inset-right, 0px))",
  }}>{text}<Button className="min-h-11" size="sm" onClick={onRetry}>{actionFailed ? "Retry action" : "Retry save"}</Button>{onExport && <Button className="ml-2 min-h-11" size="sm" variant="outline" onClick={onExport}>Export backup</Button>}{actionFailed && onDismiss && <Button className="ml-2 min-h-11" size="sm" variant="ghost" onClick={onDismiss}>Dismiss</Button>}</div>;
}
