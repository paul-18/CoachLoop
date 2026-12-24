"use client";
import { ChevronDown, ChevronLeft, ChevronRight, Share } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";

import { COLOR_THEMES } from "../domain/display-preferences";
import { monthSummary, summaryMonths, type MonthSummary } from "../domain/progress-overview";
import type { TrainingState } from "../domain/training-types";
import { MonthlyReviewContent } from "./training-review";
import { savesWithShareSheet } from "./shared";

const FONT = '-apple-system, "SF Pro Display", Inter, "Segoe UI", sans-serif';
const monthName = (month: string, withYear = true) => new Intl.DateTimeFormat(undefined, { month: "long", ...(withYear ? { year: "numeric" } : {}), timeZone: "UTC" }).format(new Date(`${month}-01T12:00:00Z`));
const countText = (data: MonthSummary) => `${data.workouts} workout${data.workouts === 1 ? "" : "s"} on ${data.days.length} day${data.days.length === 1 ? "" : "s"}`;
const WEEKDAYS = ["M", "T", "W", "T", "F", "S", "S"];

/** Drawn on the device; nothing is loaded or sent. */
function drawMonth(canvas: HTMLCanvasElement, data: MonthSummary, accent: string) {
  canvas.width = 1080;
  canvas.height = 1920;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("This browser cannot draw the picture");
  const pad = 84, inner = 1080 - pad * 2;
  const text = (value: string, x: number, y: number, size: number, weight: number, color: string, align: CanvasTextAlign = "left", max = inner) => {
    let fit = size;
    ctx.font = `${weight} ${fit}px ${FONT}`;
    while (fit > 24 && ctx.measureText(value).width > max) { fit -= 2; ctx.font = `${weight} ${fit}px ${FONT}`; }
    ctx.fillStyle = color; ctx.textAlign = align; ctx.fillText(value, x, y);
  };
  ctx.fillStyle = "#10120f"; ctx.fillRect(0, 0, 1080, 1920);
  text("COACH LOOP", pad, 190, 36, 900, accent);
  text(monthName(data.month), pad, 330, 120, 900, "#ffffff");
  text(countText(data), pad, 410, 50, 600, "rgba(255,255,255,.75)");
  const gap = 14, cell = (inner - gap * 6) / 7, top = 520;
  WEEKDAYS.forEach((day, index) => text(day, pad + index * (cell + gap) + cell / 2, top, 32, 700, "rgba(255,255,255,.55)", "center"));
  for (let day = 1; day <= data.daysInMonth; day += 1) {
    const at = data.offset + day - 1;
    const x = pad + (at % 7) * (cell + gap), y = top + 30 + Math.floor(at / 7) * (cell * .82 + gap);
    const on = data.days.includes(day);
    ctx.beginPath(); ctx.roundRect(x, y, cell, cell * .82, 24); ctx.fillStyle = on ? accent : "rgba(255,255,255,.06)"; ctx.fill();
    text(String(day), x + cell / 2, y + cell * .41 + 13, 36, 800, on ? "#11140d" : "rgba(255,255,255,.5)", "center");
  }
  const statsTop = top + 30 + Math.ceil((data.offset + data.daysInMonth) / 7) * (cell * .82 + gap) + 110;
  data.stats.forEach((stat, index) => {
    const x = pad + (index % 2) * (inner / 2 + 10), y = statsTop + Math.floor(index / 2) * 170;
    text(stat.value, x, y, 76, 900, "#ffffff", "left", inner / 2 - 20);
    text(stat.label, x, y + 52, 36, 600, "rgba(255,255,255,.7)", "left", inner / 2 - 20);
  });
  if (data.moment) {
    const y = Math.min(1850, statsTop + Math.ceil(data.stats.length / 2) * 170 + 40);
    text(data.moment.label, pad, y - 50, 36, 600, "rgba(255,255,255,.7)");
    text(data.moment.text, pad, y + 10, 52, 800, accent);
  }
}

export function MonthSummaryDialog({ state, today, onClose }: { state: TrainingState; today: string; onClose: () => void }) {
  return (
    <Dialog open onOpenChange={(open) => { if (!open) onClose(); }}>
      <DialogContent className="month-summary" onOpenAutoFocus={(event) => event.preventDefault()}><MonthSummaryBody state={state} today={today} /></DialogContent>
    </Dialog>
  );
}

function MonthSummaryBody({ state, today }: { state: TrainingState; today: string }) {
  const months = useMemo(() => summaryMonths(state, today), [state, today]);
  const [month, setMonth] = useState(months[0]!);
  const at = Math.max(0, months.indexOf(month));
  const data = useMemo(() => monthSummary(state, months[at]!, today), [state, months, at, today]);
  const accent = (COLOR_THEMES.find((theme) => theme.id === state.settings.colorTheme) ?? COLOR_THEMES[0]).color;
  const [picture, setPicture] = useState<{ data: MonthSummary; file: File } | null>(null);
  const [details, setDetails] = useState(false);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    let live = true;
    // Prepared before the tap: iOS opens the share sheet only directly from a tap.
    try {
      drawMonth(canvas, data, accent);
      canvas.toBlob((blob) => { if (live && blob) setPicture({ data, file: new File([blob], `coach-loop-${data.month}.png`, { type: "image/png" }) }); }, "image/png");
    } catch { toast.error("The picture could not be drawn on this device"); }
    return () => { live = false; };
  }, [data, accent]);
  const file = picture?.data === data ? picture.file : null;
  const share = async () => {
    if (!file) return;
    if (navigator.share && navigator.canShare?.({ files: [file] })) {
      try { await navigator.share({ files: [file], title: monthName(data.month) }); }
      catch (error) { if (!(error instanceof Error && error.name === "AbortError")) toast.error("Sharing did not open. Try again."); }
      return;
    }
    const url = URL.createObjectURL(file);
    const link = document.createElement("a");
    link.href = url; link.download = file.name;
    document.body.appendChild(link); link.click(); link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
  };
  return (
    <>
      <div className="month-summary-head">
        <Button type="button" variant="ghost" size="icon" aria-label="Earlier month" disabled={at >= months.length - 1} onClick={() => setMonth(months[at + 1]!)}><ChevronLeft /></Button>
        <DialogTitle className="month-summary-title">{monthName(data.month, data.month.slice(0, 4) !== today.slice(0, 4))}</DialogTitle>
        <Button type="button" variant="ghost" size="icon" aria-label="Later month" disabled={at === 0} onClick={() => setMonth(months[at - 1]!)}><ChevronRight /></Button>
      </div>
      <div className="month-summary-body">
      <DialogDescription className="month-summary-count">{countText(data)}</DialogDescription>
      <div className="month-summary-grid" role="img" aria-label={data.days.length ? `Trained on ${data.days.join(", ")}` : "No workouts this month"}>
        {WEEKDAYS.map((day, index) => <span key={`${day}${index}`} className="is-weekday">{day}</span>)}
        {Array.from({ length: data.offset }, (_, index) => <span key={`gap-${index}`} />)}
        {Array.from({ length: data.daysInMonth }, (_, index) => <span key={index} className={data.days.includes(index + 1) ? "is-day is-on" : "is-day"}>{index + 1}</span>)}
      </div>
      {data.stats.length > 0 && <dl className="month-summary-stats">{data.stats.map((stat) => <div key={stat.label}><dt>{stat.label}</dt><dd>{stat.value}</dd></div>)}</dl>}
      {data.moment && <p className="month-summary-moment">{data.moment.label}: <b>{data.moment.text}</b></p>}
      <canvas ref={canvasRef} hidden />
      <Button type="button" disabled={!file || data.workouts === 0} onClick={() => void share()} className="min-h-12 bg-[var(--lime)] font-black text-[#11140d]"><Share /> {savesWithShareSheet() ? "Share or save picture" : "Share picture"}</Button>
      <details className="month-summary-more" onToggle={(event) => { if (event.currentTarget.open) setDetails(true); }}>
        <summary><span>All numbers, and text to copy</span><ChevronDown aria-hidden="true" className="size-4 opacity-60" /></summary>
        {details && <MonthlyReviewContent key={data.month} state={state} month={data.month} />}
      </details>
      </div>
    </>
  );
}
