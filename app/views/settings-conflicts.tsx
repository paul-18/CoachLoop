"use client";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import type { FieldConflict } from "../domain/training-types";

function ConflictReviewItem({ conflict, onResolve }: { conflict: FieldConflict; onResolve: (id: string, value: unknown) => Promise<void> }) {
  const [fresh, setFresh] = useState("");
  const field = decodeURIComponent(conflict.fieldPath.split("/").at(-1) ?? "");
  const format = (value: unknown) => typeof value === "string" ? value : JSON.stringify(value);
  const freeText = /^(notes|coachNotes|coachProfile|skipReason)$/.test(field);
  const numeric = typeof conflict.remoteValue === "number" || /^(actualWeight|plannedWeight|ruckLoad|averageHr|elevationM|weight|cm|retestDays|actualDurationMin|plannedDurationMin|actualDistanceKm|plannedDistanceKm)$/.test(field);
  const options: Record<string, string[]> = { unit: ["lb", "kg"], defaultUnit: ["lb", "kg"], ruckLoadUnit: ["lb", "kg"], effortLoadUnit: ["lb", "kg"], loadType: ["weighted", "bodyweight", "unrecorded"], weightMode: ["total", "per_hand", "added"], status: ["planned", "active", "completed", "skipped"], loggingStyle: ["single", "routine", "efforts"], activityType: ["run", "swim", "water_polo", "bike", "row", "walk", "hike", "ruck", "mobility", "circuit", "force", "soccer", "grappling", "yoga", "other"] };
  const choices = typeof conflict.remoteValue === "boolean" ? ["true", "false"] : options[field];
  const resolveFresh = () => {
    let value: unknown = fresh;
    if (numeric) {
      value = fresh.trim() ? Number(fresh) : null;
      if (value !== null && !Number.isFinite(value)) return toast.error("Enter a finite number");
    } else if (!freeText && typeof conflict.remoteValue !== "string" && typeof conflict.raisingDeviceValue !== "string") {
      try { value = JSON.parse(fresh); } catch { return toast.error("Enter a valid value for this field"); }
    }
    void onResolve(conflict.id, value);
  };
  return <div className="rounded-xl border border-amber-300/20 bg-amber-300/[0.035] p-3">
    <p className="break-words font-semibold">{conflict.fieldPath}</p>
    <div className="mt-2 grid gap-2 text-sm sm:grid-cols-2"><div className="break-words"><span className="text-white/65">Saved value</span><p>{format(conflict.remoteValue)}</p></div><div className="break-words"><span className="text-white/65">Other edit</span><p>{format(conflict.raisingDeviceValue)}</p></div></div>
    <div className="mt-3 flex flex-wrap gap-2"><Button type="button" size="sm" variant="outline" onClick={() => void onResolve(conflict.id, conflict.remoteValue)}>Keep saved</Button><Button type="button" size="sm" variant="outline" onClick={() => void onResolve(conflict.id, conflict.raisingDeviceValue)}>Use other edit</Button>{freeText && typeof conflict.remoteValue === "string" && typeof conflict.raisingDeviceValue === "string" && <Button type="button" size="sm" variant="outline" onClick={() => void onResolve(conflict.id, `${conflict.remoteValue}\n${conflict.raisingDeviceValue}`)}>Keep both</Button>}</div>
    <div className="mt-2 flex gap-2">{choices ? <NativeSelect aria-label={`New value for ${field}`} value={fresh} onChange={(e) => setFresh(e.target.value)}><NativeSelectOption value="">Choose a value</NativeSelectOption>{choices.map((v) => <NativeSelectOption key={v} value={v}>{v}</NativeSelectOption>)}</NativeSelect> : <Input aria-label={`New value for ${field}`} type={/^(date|start|end|testedOn)$/.test(field) ? "date" : "text"} inputMode={numeric ? "decimal" : "text"} value={fresh} onChange={(e) => setFresh(e.target.value)} placeholder={numeric ? "Number, or blank to clear" : "Or enter a new value"} className="min-w-0 border-white/10 bg-black/20" />}<Button type="button" size="sm" disabled={!numeric && !fresh.trim()} onClick={resolveFresh}>Use new</Button></div>
  </div>;
}

export function SettingsConflicts({ conflicts, onResolve }: { conflicts: FieldConflict[]; onResolve: (id: string, value: unknown) => Promise<void> }) {
  if (!conflicts.length) return null;
  return <section className="settings-panel"><h2 className="text-lg font-bold">Needs review · {conflicts.length}</h2><p className="mt-1 text-sm text-white/55">This backup contains unresolved edits. Choose one value for each field.</p><div className="mt-4 space-y-3">{conflicts.map((conflict) => <ConflictReviewItem key={conflict.id} conflict={conflict} onResolve={onResolve} />)}</div></section>;
}
