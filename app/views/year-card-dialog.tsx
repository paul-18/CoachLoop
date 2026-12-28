import { useEffect, useMemo, useRef, useState } from "react";
import { Download, Share } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { COLOR_THEMES } from "../domain/display-preferences";
import type { TrainingState } from "../domain/training-types";
import { yearCard, type YearCard } from "../domain/year-card";
import { downloadPicture, sharePicture } from "./share-picture";
import { savesWithShareSheet } from "./shared";
import { drawYearCard } from "./year-card-canvas";

export function YearCardDialog({ state, year, today, onClose }: { state: TrainingState; year: number; today: string; onClose: () => void }) {
  const card = useMemo(() => yearCard(state, year, today), [state, year, today]);
  if (!card) return null;
  return <Dialog open onOpenChange={(open) => { if (!open) onClose(); }}>
    <DialogContent onOpenAutoFocus={(event) => event.preventDefault()} className="max-h-[92dvh] overflow-y-auto border-white/10 bg-[#151713] text-white sm:max-w-md">
      <YearCardBody card={card} accent={COLOR_THEMES.find((theme) => theme.id === state.settings.colorTheme) ?? COLOR_THEMES[0]} />
    </DialogContent>
  </Dialog>;
}

/** Kept inside the dialog: its content mounts a moment after the dialog, so an effect outside would run before the canvas exists. */
function YearCardBody({ card, accent }: { card: YearCard; accent: { color: string; rgb: string } }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [file, setFile] = useState<File | null>(null);
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    let live = true;
    // Prepared before the tap: iOS opens the share sheet only directly from a tap.
    try {
      drawYearCard(canvas, card, accent);
      canvas.toBlob((blob) => {
        if (!live) return;
        setFile(blob ? new File([blob], `coach-loop-${card.year}.png`, { type: "image/png" }) : null);
        if (!blob) toast.error("The picture could not be made on this device");
      }, "image/png");
    } catch { toast.error("The card could not be drawn on this device"); }
    return () => { live = false; };
  }, [card, accent]);
  // The picture cannot be read aloud, so its numbers are its name.
  const spoken = [...card.tiles.map((tile) => `${tile.value} ${tile.label}`), ...card.rows.map((row) => `${row.label}: ${row.value}`)].join(". ");
  return <>
    <DialogHeader className="text-left"><DialogTitle>Your {card.year} in one card</DialogTitle><DialogDescription className="text-white/65">Made on this device from your log. Nothing is sent until you share it.</DialogDescription></DialogHeader>
    <canvas ref={canvasRef} role="img" aria-label={`Your ${card.year}. ${spoken}.`} className="share-card-preview year-card-preview" />
    <DialogFooter className="flex-row gap-2">
      {!savesWithShareSheet() && <Button type="button" variant="outline" disabled={!file} onClick={() => { if (file) downloadPicture(file); }} className="min-h-11 flex-1 border-white/15 bg-white/[0.03] text-white"><Download /> Save image</Button>}
      <Button type="button" disabled={!file} onClick={() => { if (file) void sharePicture(file); }} className="min-h-11 flex-1 bg-[var(--lime)] font-black text-[#11140d] hover:bg-[var(--lime)]/90"><Share /> {savesWithShareSheet() ? "Share or save image" : "Share"}</Button>
    </DialogFooter>
  </>;
}
