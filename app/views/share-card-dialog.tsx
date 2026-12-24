"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { Download, Share } from "lucide-react";
import { toast } from "sonner";
import { savesWithShareSheet } from "./shared";

import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { COLOR_THEMES } from "../domain/display-preferences";
import { shareCardData, type ShareCardData } from "../domain/share-card";
import type { TrainingState, WorkoutSession } from "../domain/training-types";
import { drawShareCard, SHARE_SIZES, type ShareFormat, type ShareOptions } from "./share-card-canvas";

const FORMATS: Array<[ShareFormat, string]> = [["story", "Story"], ["square", "Square"], ["overlay", "Overlay"]];

export function ShareCardDialog({ state, workout, onClose }: { state: TrainingState; workout: WorkoutSession; onClose: () => void }) {
  const data = useMemo(() => shareCardData(state, workout), [state, workout]);
  if (!data) return null;
  return (
    <Dialog open onOpenChange={(open) => { if (!open) onClose(); }}>
      <DialogContent onOpenAutoFocus={(event) => event.preventDefault()} className="max-h-[92dvh] overflow-y-auto border-white/10 bg-[#151713] text-white sm:max-w-md">
        <ShareCardBody state={state} data={data} />
      </DialogContent>
    </Dialog>
  );
}

/** Kept inside the dialog: its content mounts a moment after the dialog, so an effect outside would run before the canvas exists. */
function ShareCardBody({ state, data }: { state: TrainingState; data: ShareCardData }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [options, setOptions] = useState<ShareOptions>({ format: "story", muscles: true, topLift: true, volume: true, rpe: false, brand: true, body: state.settings.bodyDiagram ?? "male", accent: COLOR_THEMES.find((theme) => theme.id === state.settings.colorTheme) ?? COLOR_THEMES[0] });
  const [file, setFile] = useState<File | null>(null);
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    let live = true;
    // Prepared before the tap: iOS opens the share sheet only directly from a tap.
    try {
      drawShareCard(canvas, data, options);
      canvas.toBlob((blob) => { if (live) setFile(blob ? new File([blob], `coach-loop-${data.date}.png`, { type: "image/png" }) : null); }, "image/png");
    } catch { toast.error("The card could not be drawn on this device"); }
    return () => { live = false; };
  }, [data, options]);
  const change = (next: Partial<ShareOptions>) => { setFile(null); setOptions((current) => ({ ...current, ...next })); };
  const download = () => {
    if (!file) return;
    const url = URL.createObjectURL(file);
    const link = document.createElement("a");
    link.href = url;
    link.download = file.name;
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
  };
  const share = async () => {
    if (!file) return;
    if (!navigator.share || !navigator.canShare?.({ files: [file] })) { download(); return; }
    try { await navigator.share({ files: [file], title: data.title }); }
    catch (error) { if (!(error instanceof Error && error.name === "AbortError")) toast.error(savesWithShareSheet() ? "Sharing did not open. Try again." : "Sharing did not open. Use Save image instead."); }
  };
  const toggles: Array<[keyof ShareOptions & ("volume" | "muscles" | "topLift" | "rpe" | "brand"), string, boolean]> = [
    ["volume", "Total volume", data.volume > 0],
    ["muscles", "Muscle map", data.primary.length + data.secondary.length > 0],
    ["topLift", data.topLift?.isPr ? "Top lift and PR" : "Top lift", Boolean(data.topLift)],
    ["rpe", "Session RPE", Boolean(data.rpe)],
    ["brand", "Date and Coach Loop", true],
  ];
  const size = SHARE_SIZES[options.format];
  return (
    <>
        <DialogHeader className="text-left"><DialogTitle>Share card</DialogTitle><DialogDescription className="text-white/65">Made on this device from your logged sets. Nothing is sent until you share it.</DialogDescription></DialogHeader>
        <canvas ref={canvasRef} width={size.width} height={size.height} role="img" aria-label={`Share card preview for ${data.title}`} className={`share-card-preview${options.format === "overlay" ? " is-overlay" : ""}`} />
        <div role="group" aria-label="Card format" className="grid grid-cols-3 gap-2">{FORMATS.map(([value, label]) => <button key={value} type="button" aria-pressed={options.format === value} onClick={() => change({ format: value })} className="context-chip justify-center">{label}</button>)}</div>
        <div className="grid grid-cols-1 gap-x-4 min-[380px]:grid-cols-2">{toggles.filter(([, , available]) => available).map(([key, label]) => <label key={key} className="flex min-h-11 items-center gap-3 text-sm"><Checkbox checked={options[key]} onCheckedChange={(value) => change({ [key]: value === true })} />{label}</label>)}</div>
        <DialogFooter className="flex-row gap-2">
          {!savesWithShareSheet() && <Button type="button" variant="outline" disabled={!file} onClick={download} className="min-h-11 flex-1 border-white/15 bg-white/[0.03] text-white"><Download /> Save image</Button>}
          <Button type="button" disabled={!file} onClick={() => void share()} className="min-h-11 flex-1 bg-[var(--lime)] font-black text-[#11140d] hover:bg-[var(--lime)]/90"><Share /> {savesWithShareSheet() ? "Share or save image" : "Share"}</Button>
        </DialogFooter>
    </>
  );
}
