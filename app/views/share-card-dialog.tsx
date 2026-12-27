"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { ChevronDown, Download, Share } from "lucide-react";
import { toast } from "sonner";
import { savesWithShareSheet } from "./shared";

import { Button } from "@/components/ui/button";
import { SwitchRow } from "./settings-parts";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { COLOR_THEMES } from "../domain/display-preferences";
import { shareCardData, type ShareCardData } from "../domain/share-card";
import type { TrainingState, WorkoutSession } from "../domain/training-types";
import { drawShareCard, drawWholeWorkout, type ShareFormat, type ShareOptions } from "./share-card-canvas";
import { wholeWorkout, type WholeWorkout } from "./share-lines";

const FORMATS: Array<[ShareFormat, string]> = [["square", "Square"], ["workout", "Workout"], ["story", "Story"], ["overlay", "Overlay"]];

export function ShareCardDialog({ state, workout, onClose }: { state: TrainingState; workout: WorkoutSession; onClose: () => void }) {
  const data = useMemo(() => shareCardData(state, workout), [state, workout]);
  const whole = useMemo(() => wholeWorkout(state, workout), [state, workout]);
  if (!whole) return null;
  return (
    <Dialog open onOpenChange={(open) => { if (!open) onClose(); }}>
      <DialogContent onOpenAutoFocus={(event) => event.preventDefault()} className="max-h-[92dvh] overflow-y-auto border-white/10 bg-[#151713] text-white sm:max-w-md">
        <ShareCardBody state={state} data={data} whole={whole} />
      </DialogContent>
    </Dialog>
  );
}

/** Kept inside the dialog: its content mounts a moment after the dialog, so an effect outside would run before the canvas exists. */
function ShareCardBody({ state, data, whole }: { state: TrainingState; /** Null without lifting: then there is no top lift, volume or muscle map to show. */ data: ShareCardData | null; whole: WholeWorkout }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [options, setOptions] = useState<ShareOptions>({ format: data ? "square" : "workout", muscles: true, topLift: true, volume: true, rpe: false, brand: true, body: state.settings.bodyDiagram ?? "male", accent: COLOR_THEMES.find((theme) => theme.id === state.settings.colorTheme) ?? COLOR_THEMES[0] });
  const [file, setFile] = useState<File | null>(null);
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    let live = true;
    // Prepared before the tap: iOS opens the share sheet only directly from a tap.
    try {
      if (options.format === "workout" || !data) {
        const extra = [options.volume && data && data.volume > 0 ? `${data.volume.toLocaleString()} ${data.unit}` : "", options.rpe && data?.rpe ? `RPE ${data.rpe}` : ""];
        drawWholeWorkout(canvas, whole, { ...options, summary: [whole.summary, ...extra].filter(Boolean).join(" · ") });
      } else drawShareCard(canvas, data, options);
      canvas.toBlob((blob) => {
        if (!live) return;
        setFile(blob ? new File([blob], `coach-loop-${whole.date}.png`, { type: "image/png" }) : null);
        if (!blob) toast.error("The picture could not be made on this device");
      }, "image/png");
    } catch { toast.error("The card could not be drawn on this device"); }
    return () => { live = false; };
  }, [data, whole, options]);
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
    // Only the picture: with a title, Copy in the share sheet pasted the name instead.
    if (!navigator.share || !navigator.canShare?.({ files: [file] })) { download(); return; }
    try { await navigator.share({ files: [file] }); }
    catch (error) { if (!(error instanceof Error && error.name === "AbortError")) toast.error(savesWithShareSheet() ? "Sharing did not open. Try again." : "Sharing did not open. Use Save image instead."); }
  };
  const wholeFormat = options.format === "workout" || !data;
  const toggles: Array<[keyof ShareOptions & ("volume" | "muscles" | "topLift" | "rpe" | "brand"), string, boolean]> = [
    ["volume", "Total volume", Boolean(data?.volume)],
    ["muscles", "Muscle map", !wholeFormat && data.primary.length + data.secondary.length > 0],
    ["topLift", data?.topLift?.isPr ? "Top lift and PR" : "Top lift", !wholeFormat && Boolean(data.topLift)],
    ["rpe", "Session RPE", Boolean(data?.rpe)],
    ["brand", "Date and Coach Loop", true],
  ];
  const shownToggles = toggles.filter(([, , available]) => available);
  const hidden = shownToggles.filter(([key]) => !options[key]).length;
  return (
    <>
        <DialogHeader className="text-left"><DialogTitle>Share card</DialogTitle><DialogDescription className="text-white/65">Made on this device from what you logged. Nothing is sent until you share it.</DialogDescription></DialogHeader>
        <canvas ref={canvasRef} role="img" aria-label={`Share card preview for ${whole.title}`} className={`share-card-preview${options.format === "overlay" ? " is-overlay" : ""}`} />
        {data && <div role="group" aria-label="Card format" className="share-formats">{FORMATS.map(([value, label]) => <button key={value} type="button" aria-pressed={options.format === value} onClick={() => change({ format: value })} className="context-chip justify-center">{label}</button>)}</div>}
        <details className="share-more" onToggle={(event) => { if (event.currentTarget.open) event.currentTarget.scrollIntoView({ block: "nearest", behavior: "smooth" }); }}>
          <summary><span>More options</span><small>{hidden ? `${hidden} hidden` : "All shown"}</small><ChevronDown aria-hidden="true" /></summary>
          <div className="switch-list">{shownToggles.map(([key, label]) => <SwitchRow key={key} label={label} checked={options[key]} onChange={(on) => change({ [key]: on })} />)}</div>
        </details>
        <DialogFooter className="flex-row gap-2">
          {!savesWithShareSheet() && <Button type="button" variant="outline" disabled={!file} onClick={download} className="min-h-11 flex-1 border-white/15 bg-white/[0.03] text-white"><Download /> Save image</Button>}
          <Button type="button" disabled={!file} onClick={() => void share()} className="min-h-11 flex-1 bg-[var(--lime)] font-black text-[#11140d] hover:bg-[var(--lime)]/90"><Share /> {savesWithShareSheet() ? "Share or save image" : "Share"}</Button>
        </DialogFooter>
    </>
  );
}
