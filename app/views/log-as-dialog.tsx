"use client";
import { Check } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { LOG_AS, type LogAs } from "../domain/log-as";

/** For when an exercise shows the wrong boxes. The choice is used right away and kept for next time. */
export function LogAsDialog({ name, now, possible, onChoose, onClose }: {
  name: string; now: LogAs | null; possible: (to: LogAs) => boolean; onChoose: (to: LogAs) => void; onClose: () => void;
}) {
  const blocked = LOG_AS.some((choice) => choice.value !== now && !possible(choice.value));
  return <Dialog open onOpenChange={(open) => { if (!open) onClose(); }}>
    <DialogContent onOpenAutoFocus={(event) => event.preventDefault()} className="border-white/10 bg-[#151713] text-white sm:max-w-sm">
      <DialogHeader className="text-left">
        <DialogTitle>How do you log it?</DialogTitle>
        <DialogDescription className="text-white/65">{name} will use this from now on.</DialogDescription>
      </DialogHeader>
      <div role="group" aria-label={`How to log ${name}`} className="log-as">
        {LOG_AS.map((choice) => <button key={choice.value} type="button" aria-pressed={choice.value === now} disabled={choice.value !== now && !possible(choice.value)} onClick={() => choice.value === now ? onClose() : onChoose(choice.value)}>
          <span><b>{choice.label}</b><small>{choice.example}</small></span>{choice.value === now && <Check aria-hidden="true" />}
        </button>)}
      </div>
      {blocked && <p className="text-sm leading-5 text-white/65">The grey ones would lose sets you already logged, or break up a superset.</p>}
    </DialogContent>
  </Dialog>;
}
