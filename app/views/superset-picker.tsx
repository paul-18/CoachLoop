"use client";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";

/** Choose which exercise of this workout to pair with. */
export function SupersetPicker({ name, adding, choices, onPick, onClose, onCloseAutoFocus }: {
  name: string; /** It is in a superset already, so the pick joins it. */ adding: boolean; choices: ReadonlyArray<{ id: string; name: string; note: string }>;
  onPick: (id: string) => void; onClose: () => void; onCloseAutoFocus: (event: Event) => void;
}) {
  return <Dialog open onOpenChange={(open) => { if (!open) onClose(); }}>
    <DialogContent onOpenAutoFocus={(event) => event.preventDefault()} onCloseAutoFocus={onCloseAutoFocus} className="pick-dialog border-white/10 bg-[#151713] text-white sm:max-w-md">
      <DialogHeader className="text-left"><DialogTitle>{adding ? "Add to this superset" : `Superset with ${name}`}</DialogTitle><DialogDescription className="text-white/65">One set of each, then rest. The one you pick moves next to {adding ? "them" : "this one"}.</DialogDescription></DialogHeader>
      <div className="pick-rows">{choices.map((choice) => <button key={choice.id} type="button" onClick={() => { onPick(choice.id); onClose(); }}><span>{choice.name}<small>{choice.note}</small></span></button>)}</div>
    </DialogContent>
  </Dialog>;
}
