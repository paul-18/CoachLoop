"use client";
/** One lifting exercise inside a workout: its set rows, plates, effort and notes. */

import { UNDO_MS } from "../domain/undo-time";
import { SetEffort } from "./set-effort";
import { ArrowLeftRight, Calculator, Check, ChevronDown, ChevronUp, CopyPlus, Minus, MoreHorizontal, Plus, SkipForward, StickyNote, Trash2 } from "lucide-react";
import { PlateKeypadSheet } from "./plate-keypad-sheet";
import { ExerciseThumb } from "./exercise-thumb";
import { FormVideoLink } from "./form-video-link";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { DropdownMenu, DropdownMenuTrigger, DropdownMenuContent, DropdownMenuItem } from "@/components/ui/dropdown-menu";
import { Textarea } from "@/components/ui/textarea";
import { isUnnamedExercise, matchedPreviousSetValues } from "../domain/training-workflow";
import { type SetPersonalRecord } from "../domain/personal-records";
import { completedSetValues, gymWeight, roundConvertedWeight, formatLoad, performedReps, performedWeight } from "../domain/training-metrics";
import { makeSet, type ExerciseBlock, type LoadType, type TrainingSet, type Unit, type WeightMode } from "../domain/training-types";
import { withCopiedSets, type SetsToCopy } from "../domain/copy-sets";
import { withLadder } from "../domain/rep-ladder";
import { LadderDialog } from "./ladder-dialog";
import { SupersetPicker } from "./superset-picker";
import { ChoiceChips } from "./choice-chips";
import { DecimalInput } from "./shared";
import { carriedSet, withCarried, type CarriedSet } from "../domain/carry-sets";
import { insertExerciseSet } from "../domain/exercise-sets";
import { asHoldResult, holdNumber, isTimedHold } from "../domain/rep-target";
import { holdResult } from "../domain/hold-timer";
import { HoldTimer } from "./hold-timer";
import { editedSet, setEvidenceError } from "../domain/completion";
import { dropSetFollows, exerciseProgressCopy, nextOpenSet, type roundsBeforeSwap, setDisplayNumbers, shouldAutoStartRestForSet } from "../domain/completion";
import { workingSetsFinished } from "../domain/effort-target";
import { restShown, supersetRest } from "../domain/superset-guide";
import { type ExerciseMemory } from "../domain/exercise-memory";
import { ExerciseMemoryCard } from "./exercise-memory-card";
import { CoachCue } from "./workout-badges";
import { closeSetNumberTip, SetNumberTip } from "./set-number-tip";

export const cardProgress = (text: string) => text.replace(/\bworking\b/g, "sets").replace(/\bwarm-up done\b/g, "warm-up");
export function compactSetSummary(sets: TrainingSet[]) {
  const groups: Array<{ load: string; reps: string[] }> = [];
  for (const set of sets.filter((item) => item.completed && !item.warmup)) {
    const load = formatLoad(set.loadType, performedWeight(set), set.unit, set.weightMode);
    const last = groups.at(-1);
    if (last?.load === load) last.reps.push(performedReps(set) || "—");
    else groups.push({ load, reps: [performedReps(set) || "—"] });
  }
  return groups.map(({ load, reps }) => `${load.replace(/ total$/, "")} × ${reps.every((rep) => rep === reps[0]) ? `${reps[0]}${reps.length > 1 ? ` (${reps.length} sets)` : ""}` : reps.join("/")}`).join(" · ");
}

const isBarbellExercise = (name: string) => {
  const value = name.toLowerCase();
  if (/dumbbell|machine|smith|kettlebell|cable/.test(value)) return false;
  return /barbell|bench press|deadlift|back squat|front squat|overhead press|military press/.test(value);
};

const DOUBLE_TAP_MS = 500;
const isLegPress = (name: string) => /leg press/i.test(name);

function formatGroupedPlates(plates: number[]): string {
  const counts = new Map<number, number>();
  for (const p of plates) counts.set(p, (counts.get(p) ?? 0) + 1);
  const parts: string[] = [];
  counts.forEach((count, plate) => {
    parts.push(count > 1 ? `${plate} × ${count}` : `${plate}`);
  });
  return parts.join(" + ");
}

const plateColors: Record<string, string> = {
  "45": "#4f83ff",
  "35": "#ffcf4a",
  "25": "#5bd58b",
  "20": "#4f83ff",
  "15": "#ffcf4a",
  "10": "#5bd58b",
  "5": "#f3f3ef",
  "2.5": "#ef5d63",
  "1.25": "#a9b0a3",
};

interface SupersetPlateSpec {
  exerciseId: string;
  setId: string;
  supersetLabel?: string;
  supersetGroup?: ExerciseBlock[];
  exerciseName: string;
  total: number | null;
  unit: Unit;
  barWeight: number;
  isLegPress: boolean;
}

export function plateSpecForExercise(
  exercise: ExerciseBlock,
  barWeightLb: number,
  barWeightKg: number,
  supersetLabel?: string,
): SupersetPlateSpec | null {
  // The set that is really next, not a warm-up you left behind.
  const openSet = nextOpenSet(exercise.sets);
  if (!openSet || (openSet.warmup && workingSetsFinished(exercise)) || openSet.loadType !== "weighted" || openSet.weightMode !== "total") return null;
  const legPress = isLegPress(exercise.name);
  if (!legPress && !isBarbellExercise(exercise.name)) return null;
  const total = openSet.completedAsPlanned ? openSet.plannedWeight : openSet.actualWeight ?? openSet.plannedWeight;
  const barWeight = legPress ? 0 : (openSet.unit === "lb" ? barWeightLb : barWeightKg);
  if (total === null || !Number.isFinite(total) || total > 5000 || total <= 0 || !Number.isFinite(barWeight) || barWeight < 0 || (!legPress && total < barWeight)) return null;
  return {
    exerciseId: exercise.id,
    setId: openSet.id,
    supersetLabel,
    exerciseName: exercise.name,
    total,
    unit: openSet.unit,
    barWeight,
    isLegPress: legPress,
  };
}

function PlateVisualizer({
  total,
  unit,
  barWeight,
  isLegPress = false,
  supersetLabel,
  exerciseName,
}: {
  total: number | null;
  unit: Unit;
  barWeight: number;
  isLegPress?: boolean;
  supersetLabel?: string;
  supersetGroup?: ExerciseBlock[];
  exerciseName?: string;
}) {
  if (total === null || !Number.isFinite(total) || total > 5000 || total <= 0 || !Number.isFinite(barWeight) || barWeight < 0 || (!isLegPress && total < barWeight)) return null;
  const available = unit === "lb" ? [45, 35, 25, 10, 5, 2.5, 1.25] : [25, 20, 15, 10, 5, 2.5, 1.25];
  const prefix = (supersetLabel || exerciseName) ? (
    <span className="inline-flex items-center gap-1.5 mr-1">
      {supersetLabel && <span className="superset-badge">{supersetLabel}</span>}
      {exerciseName && <span className="text-xs font-bold text-white/80">{exerciseName}</span>}
    </span>
  ) : null;

  if (isLegPress) {
    let remaining = total;
    const plateCounts: Array<{ plate: number; count: number }> = [];
    for (const plate of available) {
      const count = Math.floor((remaining + 0.001) / plate);
      if (count > 0) {
        plateCounts.push({ plate, count });
        remaining -= count * plate;
      }
    }

    return (
      <div className="plate-visualizer" aria-label={`${exerciseName ? `${exerciseName}: ` : ""}Leg press plate loading for ${total} ${unit}`}>
        {prefix}
        {plateCounts.map(({ plate, count }, idx) => (
          <span key={plate} className="inline-flex items-center gap-1.5">
            {idx > 0 && <span className="text-xs text-white/55">+</span>}
            <span
              className="plate-disc"
              style={{ backgroundColor: plateColors[String(plate)] ?? "#4f83ff" }}
            >
              {plate}
            </span>
            <span className="text-xs font-bold text-white/90">× {count}</span>
          </span>
        ))}
        <span className="plate-copy">
          {total} {unit} total
          {remaining > 0.01 ? ` · ${remaining.toFixed(2).replace(/\.00$/, "")} ${unit} unfilled` : ""}
        </span>
      </div>
    );
  }

  let remaining = Math.max(0, (total - barWeight) / 2);
  const plates: number[] = [];
  for (const plate of available) {
    const count = Math.min(24 - plates.length, Math.floor((remaining + 0.001) / plate));
    for (let i = 0; i < count; i++) plates.push(plate);
    remaining -= count * plate;
  }
  const grouped = formatGroupedPlates(plates);

  return (
    <div className="plate-visualizer" aria-label={`${exerciseName ? `${exerciseName}: ` : ""}Barbell loading for ${total} ${unit}`}>
      {prefix}
      <span className="plate-bar" />
      {plates.map((plate, index) => (
        <span
          key={`${plate}-${index}`}
          className="plate-disc"
          style={{ backgroundColor: plateColors[String(plate)] ?? "#888f82" }}
        >
          {plate}
        </span>
      ))}
      <span className="plate-copy">
        {plates.length ? `${grouped} ${unit} per side` : `Empty ${barWeight} ${unit} bar`}
        {remaining > 0.01 ? ` · ${remaining.toFixed(2).replace(/\.00$/, "")} ${unit} unfilled` : ""}
      </span>
    </div>
  );
}

function EffortInput({
  id,
  value,
  isRir,
  placeholder = "—",
  onCommit,
}: {
  id: string;
  value: string;
  isRir: boolean;
  placeholder?: string;
  onCommit: (next: string) => void;
}) {
  const [draft, setDraft] = useState(value);
  const focused = useRef(false);
  useEffect(() => {
    if (!focused.current) setDraft(value);
  }, [value]);
  const isValidEffort = (raw: string) => {
    const trimmed = raw.trim().replace(",", ".");
    if (!trimmed) return true;
    const min = isRir ? 0 : 1;
    return /^\d+(?:\.\d+)?$/.test(trimmed) && Number(trimmed) >= min && Number(trimmed) <= 10;
  };
  return (
    <Input
      id={id}
      inputMode="decimal"
      value={draft}
      placeholder={placeholder}
      aria-invalid={!isValidEffort(draft) || undefined}
      onFocus={() => { focused.current = true; }}
      onChange={(event) => {
        setDraft(event.target.value);
      }}
      onKeyDown={(event) => {
        if (event.key === "Enter") {
          event.currentTarget.blur();
        }
      }}
      onBlur={() => {
        focused.current = false;
        let normalized = draft.trim().replace(",", ".");
        if (/^\d+\.$/.test(normalized)) normalized = normalized.slice(0, -1);
        if (isValidEffort(normalized)) {
          setDraft(normalized);
          if (normalized !== value) onCommit(normalized);
        } else {
          setDraft(value);
          toast.error(isRir ? "Actual RIR must be a number from 0 to 10" : "Actual RPE must be a number from 1 to 10");
        }
      }}
    />
  );
}

/** Marks a long menu while part of it is still below, so the pinned last line does not look like the end. */
function markMoreBelow(menu: HTMLDivElement | null) {
  if (!menu || typeof ResizeObserver === "undefined") return;
  const mark = () => menu.toggleAttribute("data-more", menu.scrollHeight - menu.scrollTop - menu.clientHeight > 8);
  const sizes = new ResizeObserver(mark);
  sizes.observe(menu);
  menu.addEventListener("scroll", mark, { passive: true });
  return () => { sizes.disconnect(); menu.removeEventListener("scroll", mark); };
}

function SetRow({
  exerciseName,
  isNext,
  numberLabel,
  numberShort,
  set,
  pr,
  barWeightLb,
  barWeightKg,
  onChange,
  onToggle,
  onMatchPrevious,
  onToggleWarmup,
  onInsert,
  increment,
  onSkip,
  onRemove,
  showMixedUnit = false,
  noWeight = false,
  onAddWeight,
  timed = false,
  holdTimer,
  onAddHelp,
  carried,
}: {
  /** Grey numbers from the set above, for a set without a plan. */
  carried: CarriedSet;
  /** Every set is bodyweight with nothing added, so there is no weight box. */
  noWeight?: boolean;
  onAddWeight: () => void;
  /** Help from a machine or band, for pull-ups and dips. */
  onAddHelp: () => void;
  /** Offered on the first open set of a hold. */
  holdTimer?: { soundEnabled: boolean; onStart: () => void };
  /** A hold such as a plank: a plain 45 is saved as 45 sec. */
  timed?: boolean;
  exerciseName: string;
  isNext: boolean;
  numberLabel: string;
  numberShort: string;
  set: TrainingSet;
  pr?: SetPersonalRecord;
  barWeightLb: number;
  barWeightKg: number;
  onChange: (changes: Partial<TrainingSet>) => void;
  onToggle: () => void;
  onMatchPrevious?: () => void;
  onToggleWarmup: () => void;
  onInsert: (position: "before" | "after") => void;
  increment?: number;
  onSkip: () => void;
  onRemove: () => void;
  showMixedUnit?: boolean;
}) {
  const [noteOpen, setNoteOpen] = useState(false);
  const [keypadOpen, setKeypadOpen] = useState(false);
  const [editingTime, setEditingTime] = useState(false);
  // Emptying the box of a done set to type a new number must not untick it halfway.
  const [repsDraft, setRepsDraft] = useState<string | null>(null);
  const optionsTrigger = useRef<HTMLButtonElement>(null);
  /** The closing menu takes the focus back, so the new weight box gets it only after that. */
  const boxAfterMenu = useRef(false);
  const context = `${exerciseName || "Unnamed exercise"}, ${numberLabel}`;
  const evidenceError = (set.completed || set.actualReps.trim() || set.rpe.trim() || set.rir.trim()) ? setEvidenceError(set) : null;
  const errorId = `evidence-${set.id}`;
  const targetEffort = set.plannedRpe ? `RPE ${set.plannedRpe}` : set.plannedRir ? `RIR ${set.plannedRir}` : "";
  const isSpecialType = Boolean(set.warmup || set.failure || set.dropSet);
  const badgePrefix = set.warmup ? "" : `${set.dropSet ? "D" : ""}${set.failure ? "F" : ""}`;
  const badgeLabel = `${badgePrefix}${numberShort}${set.notes ? "•" : ""}`;
  const badgeTone = set.warmup ? "" : set.failure ? "text-amber-200" : set.dropSet ? "text-sky-200" : "";
  const isNormalType = !isSpecialType;
  const assisted = set.weightMode === "assisted";
  return (
    <>
    {/* [V152-2: SET-CARD-GRID] */}
    <div data-v152="set-card" data-set-id={set.id} className={`set-row compact-set-row ${noWeight ? "no-weight " : ""}${set.warmup ? "is-warmup" : ""} ${set.failure ? "is-failure" : ""} ${set.dropSet ? "is-drop-set" : ""} ${set.completed ? "is-complete" : set.skipped ? "is-skipped" : ""} ${isNext ? "is-next" : ""}`} role="group" aria-label={`${context}${isNext ? ", next unfinished set" : ""}`}>
      <DropdownMenu onOpenChange={(open) => { if (open) closeSetNumberTip(); }}>
        <DropdownMenuTrigger asChild><Button ref={optionsTrigger} variant="ghost" className="set-number" aria-label={`Options for ${context}${pr ? `, ${pr.label}` : ""}${targetEffort ? `, target ${targetEffort}` : ""}${set.failure ? ", failure set" : ""}${set.dropSet ? ", drop set" : ""}${set.notes ? ", note recorded" : ""}`}><span className={`set-number-top ${badgeTone}`}>{badgeLabel}</span>{pr ? <span className="set-pr-badge" title={pr.summary}>PR</span> : !isSpecialType && targetEffort ? <small className="set-target-effort" title={`Target ${targetEffort}`}>{set.plannedRpe ? `@${set.plannedRpe}` : `R${set.plannedRir}`}</small> : null}</Button></DropdownMenuTrigger>
        <DropdownMenuContent ref={markMoreBelow} side="top" align="start" sideOffset={8} collisionPadding={{ top: 132, bottom: 16 }} onCloseAutoFocus={(event) => { if (!boxAfterMenu.current) return; boxAfterMenu.current = false; event.preventDefault(); document.getElementById(`weight-${set.id}`)?.focus(); }} className="set-menu border-white/10 bg-[#20231e] text-white">
          <div className="mb-1 border-b border-white/10 px-1.5 pt-1 pb-2" role="group" aria-label="Set type">
            <span className="block px-1 pb-1.5 text-sm font-bold text-white/70">Set type</span>
            <div className="grid grid-cols-4 gap-1">
              <button
                type="button"
                role="menuitemcheckbox"
                aria-checked={isNormalType}
                aria-label="Normal set"
                onClick={() => onChange({ warmup: false, failure: false, dropSet: false })}
                className={`min-h-11 rounded-lg border px-1.5 text-xs font-bold transition-colors ${isNormalType ? "border-white/30 bg-white/15 text-white" : "border-white/10 bg-black/25 text-white/65 hover:text-white"}`}
              >Normal</button>
              <button
                type="button"
                role="menuitemcheckbox"
                aria-checked={Boolean(set.warmup)}
                aria-label="Warm-up set"
                onClick={onToggleWarmup}
                className={`min-h-11 rounded-lg border px-1.5 text-xs font-bold transition-colors ${set.warmup ? "border-amber-300/40 bg-amber-300/20 text-amber-200" : "border-white/10 bg-black/25 text-white/65 hover:text-white"}`}
              >Warm-up</button>
              <button
                type="button"
                role="menuitemcheckbox"
                aria-checked={Boolean(set.failure)}
                aria-label="Failure set"
                onClick={() => onChange({ failure: !set.failure, ...(!set.failure ? { warmup: false } : {}) })}
                className={`min-h-11 rounded-lg border px-1.5 text-xs font-bold transition-colors ${set.failure ? "border-amber-400/50 bg-amber-400/25 text-amber-200" : "border-white/10 bg-black/25 text-white/65 hover:text-white"}`}
              >Failure</button>
              <button
                type="button"
                role="menuitemcheckbox"
                aria-checked={Boolean(set.dropSet)}
                aria-label="Drop set"
                onClick={() => onChange({ dropSet: !set.dropSet, ...(!set.dropSet ? { warmup: false } : {}) })}
                className={`min-h-11 rounded-lg border px-1.5 text-xs font-bold transition-colors ${set.dropSet ? "border-sky-400/50 bg-sky-400/25 text-sky-200" : "border-white/10 bg-black/25 text-white/65 hover:text-white"}`}
              >Drop</button>
            </div>
          </div>
          <DropdownMenuItem className="min-h-11" onSelect={() => onInsert("before")}><Plus /> Insert set before</DropdownMenuItem>
          <DropdownMenuItem className="min-h-11" onSelect={() => onInsert("after")}><Plus /> Insert set after</DropdownMenuItem>
          <DropdownMenuItem className="min-h-11" onSelect={onSkip}><SkipForward />{set.skipped ? "Unskip set" : "Skip this set"}</DropdownMenuItem>
          {!!increment && set.loadType !== "bodyweight" && <><DropdownMenuItem className="min-h-11" onSelect={() => onChange({actualWeight: Number(((set.actualWeight ?? set.plannedWeight ?? 0) + increment).toFixed(2)), loadType:"weighted"})}><Plus /> {increment} {set.unit}</DropdownMenuItem><DropdownMenuItem className="min-h-11" onSelect={() => onChange({actualWeight: Number(Math.max(0,(set.actualWeight ?? set.plannedWeight ?? 0)-increment).toFixed(2)), loadType:"weighted"})}><Minus /> {increment} {set.unit}</DropdownMenuItem></>}
          {noWeight && !set.skipped && <DropdownMenuItem className="min-h-11" onSelect={() => { boxAfterMenu.current = true; onAddWeight(); }}><Plus /> Add weight</DropdownMenuItem>}
          {noWeight && !timed && !set.skipped && <DropdownMenuItem className="min-h-11" onSelect={() => { boxAfterMenu.current = true; onAddHelp(); }}><Plus /> Add help (machine or band)</DropdownMenuItem>}
          {set.loadType === "weighted" && set.weightMode === "total" && <DropdownMenuItem className="min-h-11" onSelect={() => setKeypadOpen(true)}><Calculator /> Plate keypad</DropdownMenuItem>}
          {onMatchPrevious && <DropdownMenuItem className="min-h-11" onSelect={onMatchPrevious}><CopyPlus /> Match previous set</DropdownMenuItem>}
          <DropdownMenuItem className="min-h-11" onSelect={() => setNoteOpen(true)}><StickyNote />{set.notes ? "Edit set note" : "Add set note"}</DropdownMenuItem>
          {(set.completed || set.skipped) && <><DropdownMenuItem className="min-h-11" onSelect={() => { const unit: Unit = set.unit === "lb" ? "kg" : "lb"; const convert = (weight: number | null) => weight === null ? null : roundConvertedWeight(weight, set.unit, unit); onChange({ unit, actualWeight: convert(set.actualWeight), plannedWeight: convert(set.plannedWeight) }); }}><ArrowLeftRight /> Switch unit to {set.unit === "lb" ? "kg" : "lb"}</DropdownMenuItem><DropdownMenuItem className="min-h-11" onSelect={() => { const unit: Unit = set.unit === "lb" ? "kg" : "lb"; onChange({ unit }); }}>Change unit label to {set.unit === "lb" ? "kg" : "lb"} (keep number)</DropdownMenuItem><DropdownMenuItem className="min-h-11" onSelect={() => onChange({ loadType: "bodyweight", actualWeight: null, plannedWeight: null, ...(assisted ? { weightMode: "total" } : {}) })}><ArrowLeftRight /> Switch to bodyweight</DropdownMenuItem><DropdownMenuItem className="min-h-11" onSelect={() => onChange({ loadType: "weighted", weightMode: "added" })}><ArrowLeftRight /> Switch to added load</DropdownMenuItem>{!assisted && !timed && <DropdownMenuItem className="min-h-11" onSelect={() => onChange({ loadType: "bodyweight", weightMode: "assisted" })}><ArrowLeftRight /> Switch to help (machine or band)</DropdownMenuItem>}</>}
          {/* Always in sight: on a finished set the list is longer than its space. */}
          <DropdownMenuItem className="set-menu-remove min-h-11 text-red-300" onSelect={onRemove}><Trash2 /> Remove set</DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      {!noWeight && <label className="set-input">
        <span>{assisted ? "Help" : "Weight"}{showMixedUnit && (assisted || set.loadType !== "bodyweight") ? ` (${set.unit})` : ""}{set.completed && set.completedAsPlanned ? " · Suggested" : ""}</span>
        <DecimalInput entryUnit={set.unit}
          id={`weight-${set.id}`}
          min={0}
          max={5000}
          aria-label={`${context}, actual ${assisted ? "help" : "weight"} in ${set.unit === "lb" ? "pounds" : "kilograms"}${set.weightMode === "per_hand" ? " per hand" : set.weightMode === "added" ? " added" : assisted ? ", taken off you" : " total"}${!assisted && set.loadType === "bodyweight" ? ", bodyweight only" : ""}`}
          aria-describedby={evidenceError ? errorId : undefined}
          value={set.actualWeight}
          onValueChange={(actualWeight) => onChange({
            actualWeight,
            ...(assisted ? {} : actualWeight !== null
              ? { loadType: "weighted", ...(set.loadType === "bodyweight" ? { weightMode: "added" } : {}) }
              // An emptied box on a bodyweight move means nothing was added.
              : set.weightMode === "added" && set.plannedWeight === null ? { loadType: "bodyweight" } : {}),
          })}
          placeholder={!assisted && set.loadType === "bodyweight" && carried.weight === null ? "BW" : set.plannedWeight !== null ? String(set.plannedWeight) : carried.weight !== null ? String(carried.weight) : "—"}
          className={set.actualWeight == null ? "is-target" : "has-actual"}
        />
      </label>}
      <label className="set-input">
        <span>Reps</span>
        <Input
          id={`reps-${set.id}`}
          aria-label={`${context}, actual ${timed ? "time" : "reps"}`}
          aria-invalid={Boolean(evidenceError)}
          aria-describedby={evidenceError ? errorId : undefined}
          inputMode="numeric"
          pattern="[0-9]*"
          value={repsDraft ?? (timed && editingTime ? holdNumber(set.actualReps, set.plannedReps) : null) ?? set.actualReps}
          onFocus={() => setEditingTime(true)}
          onChange={(event) => {
            const actualReps = event.target.value;
            if (set.completed && setEvidenceError({ ...set, actualReps })) return setRepsDraft(actualReps);
            setRepsDraft(null);
            onChange({ actualReps });
          }}
          onBlur={() => { setEditingTime(false); setRepsDraft(null); const typed = repsDraft ?? set.actualReps; const trimmed = timed ? asHoldResult(typed, set.plannedReps) : typed.trim(); if (trimmed !== set.actualReps) onChange({ actualReps: trimmed }); }}
          placeholder={set.plannedReps || carried.reps || "—"}
          className={set.actualReps.trim() ? "has-actual" : "is-target"}
        />
      </label>
      <Button
        type="button"
        size="icon"
        onClick={onToggle}
        aria-label={set.completed ? `Mark ${context} incomplete` : set.skipped ? `Unskip ${context}` : `Complete ${context}`}
        aria-pressed={set.completed}
        className={set.completed ? "set-check complete" : set.skipped ? "set-check is-skipped" : "set-check"}
      >
        {set.skipped ? <span aria-label="Skipped">—</span> : <Check />}
      </Button>
    </div>
    <PlateKeypadSheet
      open={keypadOpen}
      onOpenChange={setKeypadOpen}
      exerciseName={exerciseName || "Barbell"}
      initialWeight={set.actualWeight ?? set.plannedWeight}
      unit={set.unit}
      barWeight={set.unit === "lb" ? barWeightLb : barWeightKg}
      onApply={(weight) => onChange({ actualWeight: weight, loadType: "weighted" })}
    />
    {evidenceError && <p id={errorId} className="px-3 text-xs text-amber-100" role="status" aria-live="polite">{context}: {set.completed ? "Older result needs review; its original text is preserved. " : "Incomplete draft: "}{evidenceError}</p>}
    {holdTimer && !set.completed && !set.skipped && <HoldTimer context={context} target={!timed ? "" : asHoldResult(repsDraft ?? set.actualReps, set.plannedReps || carried.reps) || set.plannedReps.trim() || carried.reps} soundEnabled={holdTimer.soundEnabled} onStart={holdTimer.onStart} onHeld={(seconds, perSide) => {
      setRepsDraft(null);
      onChange({ actualReps: holdResult(seconds, set.plannedReps, perSide) });
      onToggle();
    }} />}
    <Dialog open={noteOpen} onOpenChange={setNoteOpen}><DialogContent onCloseAutoFocus={event => { event.preventDefault(); optionsTrigger.current?.focus(); }} className="border-white/10 bg-[#151713] text-white sm:max-w-sm"><DialogHeader><DialogTitle>{context} note</DialogTitle><DialogDescription className="text-white/50">Only for this set. Included in History and the summary for your AI.</DialogDescription></DialogHeader><Textarea aria-label={`Note for ${context}`} value={set.notes} onChange={(event) => onChange({ notes: event.target.value })} placeholder="Technique, pain, or what changed…" className="min-h-20 border-white/10 bg-black/20" /><Button type="button" onClick={() => setNoteOpen(false)} className="bg-[var(--lime)] text-[#11140d]">Done</Button></DialogContent></Dialog>
    </>
  );
}

export function ExerciseEditor({
  nextSetId,
  tipFor,
  exercise,
  previous,
  recentHistory,
  defaultUnit,
  barWeightLb,
  barWeightKg,
  defaultWeightStepLb = 5,
  defaultWeightStepKg = 2.5,
  collapsed = false,
  onToggleCollapse,
  onCollapseOthers,
  onChange,
  onCompleteSet,
  onRemove,
  onLater,
  onLogAs,
  onMoveUp,
  onMoveDown,
  copyChoices,
  canMoveUp,
  canMoveDown,
  onSubstitute,
  increment,
  personalRecords,
  supersetLabel,
  supersetGroup,
  swapRounds,
  supersetCue = "",
  onSupersetRest,
  supersetPlates,
  notice,
  moreHint = null,
  effortQuestion,
  onReview,
  supersetChoices,
  onLinkSuperset,
  onUnlinkSuperset,
  onNameBlur,
  canRest = true,
  swappedTo,
  suggestedNames = [],
  catalogSvg,
  catalogSubtitle,
  timedHold = false,
  soundEnabled = true,
  iconStyle = "light",
  onPreviewThumb,
}: {
  exercise: ExerciseBlock;
  nextSetId?: string;
  /** The live workout, for the one-time tip about set numbers. */
  tipFor?: string;
  previous: string | null;
  recentHistory: ExerciseMemory;
  defaultUnit: Unit;
  barWeightLb: number;
  barWeightKg: number;
  defaultWeightStepLb?: number;
  defaultWeightStepKg?: number;
  collapsed?: boolean;
  onToggleCollapse?: () => void;
  onCollapseOthers?: () => void;
  onChange: (exercise: ExerciseBlock) => void;
  onCompleteSet: (setId: string, seconds: number) => void;
  onRemove: () => void;
  onLater: () => void;
  /** Opens the choice of boxes, for when the wrong ones are shown. */
  onLogAs?: () => void;
  onMoveUp: () => void;
  onMoveDown: () => void;
  /** Only for an exercise with nothing planned or logged yet. */
  copyChoices?: SetsToCopy[];
  canMoveUp: boolean;
  canMoveDown: boolean;
  onSubstitute: (anchor: HTMLButtonElement | null) => void;
  increment: number;
  onIncrement?: (value: number) => void;
  personalRecords?: Map<string, SetPersonalRecord>;
  supersetLabel?: string;
  supersetGroup?: ExerciseBlock[];
  /** Sets done under the old name of a swapped exercise. */
  swapRounds?: ReturnType<typeof roundsBeforeSwap>;
  /** Shown above the next set: where you came from and what follows. */
  supersetCue?: string;
  /** A superset has one rest, so changing it changes every exercise in it. */
  onSupersetRest?: (seconds: number) => void;
  supersetPlates?: SupersetPlateSpec[];
  /** A question about a set, shown right under the sets, also when the card is closed. */
  notice?: React.ReactNode;
  /** Why a bit more weight makes sense, after every set reached its reps last time. */
  moreHint?: string | null;
  /** How hard the last set was. Shown under the folded card, not while its sets are open again. */
  effortQuestion?: React.ReactNode;
  onReview?: () => void;
  isActiveSuperset?: boolean;
  /** The other exercises of this workout, to pair with. */
  supersetChoices?: ReadonlyArray<{ id: string; name: string; note: string }>;
  onLinkSuperset?: (partnerId: string) => void;
  onUnlinkSuperset?: () => void;
  onNameBlur?: () => void;
  /** Off while you change a workout that is already done. */
  canRest?: boolean;
  swappedTo?: string;
  suggestedNames?: string[];
  catalogSvg?: string | null;
  catalogSubtitle?: string;
  timedHold?: boolean;
  soundEnabled?: boolean;
  iconStyle?: "light" | "dark";
  onPreviewThumb?: (item: { name: string; svg?: string | null; subtitle?: string }) => void;
}) {
  const [historyOpen, setHistoryOpen] = useState(false);
  const [loadUnitOpen, setLoadUnitOpen] = useState(false);
  const [pairOpen, setPairOpen] = useState(false);
  const [ladderOpen, setLadderOpen] = useState(false);
  const [weightAsked, setWeightAsked] = useState(false);
  // Pull-ups need no weight box until some weight is added.
  const noWeight = !weightAsked && exercise.sets.length > 0 && exercise.sets.every((set) => set.loadType === "bodyweight" && set.weightMode !== "assisted" && !set.actualWeight && !set.plannedWeight);
  // Once there was a weight, the box stays: emptying it to type another number must not take it away.
  if (!weightAsked && exercise.sets.some((set) => (set.weightMode === "added" || set.loadType === "bodyweight") && set.weightMode !== "assisted" && Boolean(set.actualWeight || set.plannedWeight))) setWeightAsked(true);
  const exerciseOptionsRef = useRef<HTMLButtonElement>(null);
  const [showCompleted, setShowCompleted] = useState(false);
  const justDone = useRef({ id: "", at: 0 });
  const latestExercise = useRef(exercise);
  useLayoutEffect(() => { latestExercise.current = exercise; }, [exercise]);
  const handleNameChange = (name: string) => {
    const updatedAt = new Date().toISOString();
    const next = { ...latestExercise.current, name, updatedAt };
    latestExercise.current = next;
    onChange(next);
  };
  const handleNameBlur = () => {
    onChange({ ...latestExercise.current, updatedAt: new Date().toISOString() });
    onNameBlur?.();
  };
  const updateSet = (setId: string, changes: Partial<TrainingSet>) => {
    const updatedAt = new Date().toISOString();
    const current = latestExercise.current;
    const next = {
      ...current,
      updatedAt,
      sets: current.sets.map((set) => set.id === setId ? editedSet(set, changes, updatedAt) : set),
    };
    latestExercise.current = next;
    const before = current.sets.find(s => s.id === setId), after = next.sets.find(s => s.id === setId);
    if (before?.completed && after && !after.completed && setEvidenceError(after)) toast.info("This set is now incomplete. Correct its actual values and mark it complete again.");
    onChange(next);
  };
  const removeSet = (setId: string) => {
    const current = latestExercise.current;
    const removed = current.sets.find((set) => set.id === setId);
    if (!removed) return;
    const index = current.sets.findIndex((set) => set.id === setId);
    const next = { ...current, updatedAt: new Date().toISOString(), deletedSetIds: [...(current.deletedSetIds ?? []), setId], sets: current.sets.filter((set) => set.id !== setId) };
    latestExercise.current = next;
    onChange(next);
    const toastId = toast("Set removed", {
      duration: UNDO_MS, action: { label: "Undo", onClick: () => {
        toast.dismiss(toastId);
        const latest = latestExercise.current;
        if (latest.sets.some((item) => item.id === removed.id)) return;
        const sets = [...latest.sets];
        sets.splice(Math.min(index, sets.length), 0, { ...removed, updatedAt: new Date().toISOString() });
        const restored = { ...latest, deletedSetIds: (latest.deletedSetIds ?? []).filter((id) => id !== removed.id), sets, updatedAt: new Date().toISOString() };
        latestExercise.current = restored;
        onChange(restored);
      } },
    });
  };
  const setNumbers = setDisplayNumbers(exercise.sets);
  const hasMixedUnits = new Set(exercise.sets.map((s) => s.unit)).size > 1;
  const quickPickNames = (() => {
    const q = exercise.name === "New exercise" ? "" : exercise.name.trim().toLowerCase();
    return suggestedNames
      .filter((n) => n.trim().toLowerCase() !== "new exercise" && n.toLowerCase() !== exercise.name.trim().toLowerCase() && (!q || n.toLowerCase().includes(q)))
      .slice(0, 6);
  })();
  const refSet = exercise.sets.find((set) => !set.completed && !set.skipped) ?? exercise.sets[0];
  const timed = isTimedHold(exercise.sets, timedHold);
  const setupRef = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    const onPointerDown = (event: PointerEvent) => {
      if (setupRef.current?.open && !setupRef.current.contains(event.target as Node)) {
        setupRef.current.open = false;
      }
    };
    document.addEventListener("pointerdown", onPointerDown);
    return () => document.removeEventListener("pointerdown", onPointerDown);
  }, []);
  const helped = exercise.sets.length > 0 && exercise.sets.every((set) => set.weightMode === "assisted" && set.loadType !== "unrecorded");
  const firstOpenId = exercise.sets.find((set) => !set.completed && !set.skipped)?.id;
  const changeLoad = (value: LoadType | WeightMode) => {
    const updatedAt = new Date().toISOString();
    const loadType: LoadType = value === "assisted" ? "bodyweight" : value === "bodyweight" || value === "unrecorded" ? value : "weighted";
    const weightMode: WeightMode = value === "total" || value === "per_hand" || value === "added" || value === "assisted" ? value : "total";
    const empty = value === "bodyweight" || value === "unrecorded";
    const current = latestExercise.current;
    const next = { ...current, updatedAt, sets: current.sets.map((item) => item.completed || item.skipped ? item : { ...item, loadType, weightMode, actualWeight: empty ? null : item.actualWeight, plannedWeight: empty ? null : item.plannedWeight, updatedAt }) };
    latestExercise.current = next;
    onChange(next);
  };
  const perHand = exercise.sets.length > 0 && exercise.sets.every((set) => set.weightMode === "per_hand");
  const guessing = exercise.sets.some((set) => { const carried = carriedSet(exercise.sets, set.id); return carried.weight !== null || carried.reps !== ""; });
  const allDone = exercise.sets.length > 0 && exercise.sets.every((set) => set.completed || set.skipped);
  const completedBlockRef = useRef<HTMLButtonElement>(null);
  const wasAllDoneRef = useRef(allDone);
  useEffect(() => {
    // Finishing the last set removes the button that had focus; keep keyboard and VoiceOver users on this exercise.
    if (allDone && !wasAllDoneRef.current && (!document.activeElement || document.activeElement === document.body)) completedBlockRef.current?.focus({ preventScroll: true });
    wasAllDoneRef.current = allDone;
  }, [allDone]);
  const rest = restShown(exercise, supersetGroup);
  const restSeconds = supersetGroup && supersetGroup.length > 1 ? supersetRest(supersetGroup) : exercise.restSec;
  const changeRest = (seconds: number) => {
    const next = { ...latestExercise.current, restSec: seconds, updatedAt: new Date().toISOString() };
    latestExercise.current = next;
    if (onSupersetRest) onSupersetRest(seconds); else onChange(next);
  };
  const isSupersetPartner = Boolean(supersetGroup && supersetGroup.length > 1);
  const [expandSupersetSets, setExpandSupersetSets] = useState(false);
  const activeSupersetSet = isSupersetPartner && !allDone
    ? (nextOpenSet(exercise.sets) ?? exercise.sets[0])
    : undefined;
  const compactSuperset = Boolean(isSupersetPartner && !expandSupersetSets && !allDone && exercise.sets.length > 1 && activeSupersetSet);
  const visibleSetEntries = compactSuperset
    ? exercise.sets.map((set, index) => ({ set, index })).filter(({ set }) => set.id === activeSupersetSet!.id || set.completed || Boolean(set.skipped))
    : exercise.sets.map((set, index) => ({ set, index }));
  const hiddenSets = exercise.sets.length - visibleSetEntries.length;
  const hasExercisePr = exercise.sets.some((set) => personalRecords?.has(set.id));
  if (allDone && !showCompleted) {
    const completedSets = exercise.sets.filter((set) => set.completed);
    const summary = compactSetSummary(exercise.sets);
    const progressLabel = swappedTo
      ? (completedSets.length > 0 ? `${exerciseProgressCopy(completedSets)} · Swapped to ${swappedTo}` : `Swapped to ${swappedTo}`)
      : `${exerciseProgressCopy(exercise.sets)}${summary ? ` · ${summary}` : ""}`;
    return <><button ref={completedBlockRef} type="button" className="completed-block" onClick={() => { onReview?.(); setShowCompleted(true); }} aria-label={`Review ${exercise.name}`}><span className="completed-block-icon">{exercise.sets.every(s=>s.completed) ? <Check /> : <span>—</span>}</span><span className="completed-block-copy"><strong>{supersetLabel && <span className="superset-badge mr-1.5">{supersetLabel}</span>}{exercise.name}{hasExercisePr && <span className="set-pr-badge ml-1.5">PR</span>}</strong><small className="exercise-card-progress">{progressLabel}</small></span><span className="completed-block-edit">Edit <ChevronDown /></span></button>{notice}{effortQuestion}</>;
  }
  if (collapsed && !allDone) {
    return <><button type="button" className="completed-block activity-summary" onClick={onToggleCollapse} aria-label={`Expand ${exercise.name}`}><span className="completed-block-copy"><strong>{supersetLabel && <span className="superset-badge mr-1.5">{supersetLabel}</span>}{exercise.name}</strong><small className="exercise-card-progress">{exerciseProgressCopy(exercise.sets)}{previous ? ` · Last: ${previous}` : ""}</small></span><span className="completed-block-edit">Open <ChevronDown /></span></button>{notice}{effortQuestion}</>;
  }
  const skipSetsLeft = () => {
    const before = latestExercise.current, now = new Date().toISOString();
    const left = new Set(before.sets.filter((set) => !set.completed && !set.skipped).map((set) => set.id));
    const mark = (skipped: boolean, current: ExerciseBlock, updatedAt: string) => {
      latestExercise.current = { ...current, updatedAt, sets: current.sets.map((set) => left.has(set.id) && !set.completed && set.skipped !== skipped ? { ...set, skipped, updatedAt } : set) };
      onChange(latestExercise.current);
    };
    mark(true, before, now);
    const toastId = toast(`${left.size} ${left.size === 1 ? "set" : "sets"} of ${before.name.trim() || "this exercise"} skipped`, { duration: UNDO_MS, action: { label: "Undo", onClick: () => {
      toast.dismiss(toastId);
      mark(false, latestExercise.current, new Date().toISOString());
    } } });
  };
  /** Swaps the sets not started yet for new ones, with an Undo that keeps whatever was done in between. */
  const replaceOpenSets = (change: (before: ExerciseBlock) => ExerciseBlock, message: string) => {
    const before = latestExercise.current;
    const next = change(before);
    latestExercise.current = next;
    onChange(next);
    const added = new Set(next.sets.map((set) => set.id).filter((id) => !before.sets.some((set) => set.id === id)));
    const toastId = toast(message, { duration: UNDO_MS, action: { label: "Undo", onClick: () => {
      toast.dismiss(toastId);
      const latest = latestExercise.current;
      // Sets already done stay; only untouched ones go, and the old sets come back.
      const kept = latest.sets.filter((set) => !added.has(set.id) || set.completed || set.skipped || set.actualReps.trim());
      const back = before.sets.filter((set) => next.deletedSetIds?.includes(set.id) && !kept.some((item) => item.id === set.id));
      const gone = latest.sets.filter((set) => !kept.includes(set)).map((set) => set.id);
      const now = new Date().toISOString();
      const restored = { ...latest, updatedAt: now, sets: [...kept, ...back.map((set) => ({ ...set, updatedAt: now }))], deletedSetIds: [...(latest.deletedSetIds ?? []).filter((id) => !back.some((set) => set.id === id)), ...gone] };
      latestExercise.current = restored;
      onChange(restored);
    } } });
  };
  return (
    <Card data-exercise-id={exercise.id} className={`exercise-card gap-0 border-white/8 bg-[#171916] py-0 shadow-none ${allDone ? "is-complete" : ""} ${supersetLabel ? "is-superset-linked" : ""}`}>
      <CardHeader className={`gap-3 border-b border-white/7 px-4 ${compactSuperset ? "py-2.5" : "py-4"} sm:px-5`}>
          <div className="exercise-title-line">{supersetLabel && <span className="superset-badge" title={`Superset ${supersetLabel}`}>{supersetLabel}</span>}<Input
            value={exercise.name}
            onChange={(event) => handleNameChange(event.target.value)}
            onBlur={handleNameBlur}
            onKeyDown={(event) => { if (event.key === "Enter") { event.preventDefault(); event.currentTarget.blur(); } }}
            aria-label="Exercise name"
            data-long={exercise.name.length > 30 || undefined}
            className="exercise-name-input h-auto min-h-11 border-0 bg-transparent px-0 py-0 text-base font-black tracking-[-0.035em] shadow-none focus-visible:ring-2 sm:text-lg"
          /></div>
          <div className="exercise-control-line">
            {catalogSvg && (
              <button
                type="button"
                aria-label={`Preview illustration for ${exercise.name}`}
                onClick={() => onPreviewThumb?.({ name: exercise.name, svg: catalogSvg, subtitle: catalogSubtitle })}
                className="shrink-0 rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--lime)]"
              >
                <ExerciseThumb name={exercise.name} svg={catalogSvg} size={48} iconStyle={iconStyle} className="rounded-xl" />
              </button>
            )}
          {rest && <details ref={setupRef} className="exercise-setup" onToggle={(event) => { if (event.currentTarget.open) event.currentTarget.lastElementChild?.scrollIntoView({ block: "nearest", behavior: "smooth" }); }}><summary aria-label={`Rest interval; ${restSeconds} seconds${rest.words === "rest" ? "" : ` ${rest.words}`}`}><strong>{restSeconds}s</strong><small>{rest.words}</small><ChevronDown /></summary><div className="exercise-options-row rest-only-popover">
            <div className="col-span-2 flex flex-wrap items-center gap-1.5">
              {[30, 60, 90, 120, 180].map((sec) => (
                <button
                  key={sec}
                  type="button"
                  aria-pressed={restSeconds === sec}
                  onClick={() => changeRest(sec)}
                  className={restSeconds === sec ? "min-h-11 min-w-11 rounded-lg border border-[var(--lime)]/40 bg-[var(--lime)]/15 px-2.5 text-xs font-extrabold text-[var(--lime)]" : "min-h-11 min-w-11 rounded-lg border border-white/10 bg-black/25 px-2.5 text-xs font-bold text-white/75 hover:text-white"}
                >{sec}s</button>
              ))}
            </div>
            <div className="col-span-2 flex items-center gap-1.5">
              <Button type="button" size="sm" variant="outline" aria-label="Decrease rest 15 seconds" onClick={() => changeRest(Math.max(0, restSeconds - 15))} className="min-h-11 min-w-11 border-white/10 px-2.5 text-xs text-white">−15s</Button>
              <DecimalInput entryUnit="s"
                min={0}
                max={3600}
                aria-label="Custom rest seconds"
                value={restSeconds}
                onValueChange={(seconds) => { if (seconds !== null) changeRest(seconds); }}
                className="min-h-11 min-w-[44px] flex-1 border-white/10 bg-black/25 px-2 text-center text-base font-bold"
              />
              <Button type="button" size="sm" variant="outline" aria-label="Increase rest 15 seconds" onClick={() => changeRest(Math.min(3600, restSeconds + 15))} className="min-h-11 min-w-11 border-white/10 px-2.5 text-xs text-white">+15s</Button>
            </div>
            <p className="col-span-2 text-xs text-white/60">Applies to the next completed set.</p>
          </div></details>}
        <div className="exercise-header-actions flex items-center gap-0">
          {exercise.sets.some((set) => !set.completed && !set.skipped) && (
            <Button type="button" variant="ghost" size="icon" className="swap-exercise-btn min-h-11 min-w-11 text-white/70 hover:bg-white/8 hover:text-white" aria-label={isUnnamedExercise(exercise.name) ? "Choose exercise" : `Swap ${exercise.name}`} title={isUnnamedExercise(exercise.name) ? "Choose exercise" : `Swap ${exercise.name}`} onClick={(event) => onSubstitute(event.currentTarget)}><ArrowLeftRight className="size-4" /></Button>
          )}
          <Button type="button" variant="ghost" size="icon" className="min-h-11 min-w-11 text-white/65 hover:bg-white/8 hover:text-white" aria-label={`Collapse ${exercise.name}`} onClick={() => { if (allDone) setShowCompleted(false); else onToggleCollapse?.(); }}><ChevronUp /></Button>
          <DropdownMenu><DropdownMenuTrigger asChild><Button ref={exerciseOptionsRef} variant="ghost" size="icon" className="min-h-11 min-w-11" aria-label={`Options for ${exercise.name}`}><MoreHorizontal /></Button></DropdownMenuTrigger><DropdownMenuContent align="end" sideOffset={6} collisionPadding={16} className="border-white/10 bg-[#20231e] text-white">{onCollapseOthers && <DropdownMenuItem className="min-h-11" onSelect={onCollapseOthers}>Close the others</DropdownMenuItem>}{!catalogSvg && !isUnnamedExercise(exercise.name) && <DropdownMenuItem asChild className="min-h-11"><FormVideoLink name={exercise.name} /></DropdownMenuItem>}<DropdownMenuItem className="min-h-11" onSelect={() => setLoadUnitOpen(true)}>Load &amp; units for remaining sets</DropdownMenuItem>{!timed && <DropdownMenuItem className="min-h-11" onSelect={() => setLadderOpen(true)}>Rep ladder</DropdownMenuItem>}{onLinkSuperset && supersetChoices?.length ? <DropdownMenuItem className="min-h-11" onSelect={() => setPairOpen(true)}>{supersetLabel ? "Add to superset…" : "Superset with…"}</DropdownMenuItem> : null}{supersetLabel && onUnlinkSuperset && <DropdownMenuItem className="min-h-11" onSelect={onUnlinkSuperset}>Unlink superset ({supersetLabel})</DropdownMenuItem>}<DropdownMenuItem className="min-h-11" disabled={!canMoveUp} onSelect={onMoveUp}>Move up</DropdownMenuItem><DropdownMenuItem className="min-h-11" disabled={!canMoveDown} onSelect={onMoveDown}>Move down</DropdownMenuItem><DropdownMenuItem className="min-h-11" onSelect={onLater}>Do later · move to bottom</DropdownMenuItem><DropdownMenuItem className="min-h-11" disabled={!exercise.sets.some(s=>!s.completed&&!s.skipped)} onSelect={() => onSubstitute(exerciseOptionsRef.current)}>Swap exercise</DropdownMenuItem><DropdownMenuItem className="min-h-11" disabled={!exercise.sets.some((set) => !set.completed && !set.skipped)} onSelect={skipSetsLeft}>Skip the sets left</DropdownMenuItem>{onLogAs && <DropdownMenuItem className="min-h-11" onSelect={onLogAs}>Not showing right?</DropdownMenuItem>}<DropdownMenuItem className="min-h-11 text-red-300" onSelect={onRemove}>Remove exercise</DropdownMenuItem></DropdownMenuContent></DropdownMenu>
          {pairOpen && onLinkSuperset && <SupersetPicker name={exercise.name} adding={Boolean(supersetLabel)} choices={supersetChoices ?? []} onPick={onLinkSuperset} onClose={() => setPairOpen(false)} onCloseAutoFocus={(event) => { event.preventDefault(); exerciseOptionsRef.current?.focus(); }} />}
          {ladderOpen && <LadderDialog exerciseName={exercise.name} onOpenChange={setLadderOpen} onAdd={(reps) => replaceOpenSets((before) => withLadder(before, reps, defaultUnit), `Ladder added: ${reps.length} sets`)} />}
          <Dialog open={loadUnitOpen} onOpenChange={setLoadUnitOpen}>
            <DialogContent onOpenAutoFocus={(event) => event.preventDefault()} onCloseAutoFocus={(event) => { event.preventDefault(); exerciseOptionsRef.current?.focus(); }} className="border-white/10 bg-[#151713] text-white sm:max-w-sm">
              <DialogHeader><DialogTitle>{exercise.name} · Load &amp; units</DialogTitle><DialogDescription className="text-white/65">Updates apply to remaining unfinished sets only.</DialogDescription></DialogHeader>
              {(() => {
                const hasRemaining = exercise.sets.some((set) => !set.completed && !set.skipped);
                const currentUnit = exercise.sets.find((set) => !set.completed && !set.skipped)?.unit ?? exercise.sets[0]?.unit ?? defaultUnit;
                const targetUnit: Unit = currentUnit === "lb" ? "kg" : "lb";
                return (
                  <div className="space-y-3">
                    {!hasRemaining && (
                      <p role="status" className="rounded-lg border border-amber-300/25 bg-amber-300/8 p-2.5 text-xs text-amber-100/90">
                        All sets are finished — edit individual sets via the set menu.
                      </p>
                    )}
                    <ChoiceChips
                      label="Load for remaining sets"
                      disabled={!hasRemaining}
                      value={(() => { const remaining = exercise.sets.find((set) => !set.completed && !set.skipped) ?? exercise.sets[0]; return remaining?.weightMode === "assisted" && remaining.loadType !== "unrecorded" ? "assisted" : remaining?.loadType === "weighted" ? remaining.weightMode : remaining?.loadType ?? "unrecorded"; })()}
                      options={[["total", "Total load"], ["per_hand", "Per hand"], ["added", "Added weight"], ["assisted", "Help from machine or band"], ["bodyweight", "Bodyweight"], ["unrecorded", "Load not recorded"]]}
                      onChange={changeLoad}
                    />
                    <ChoiceChips
                      label="Units for remaining sets (converts weights)"
                      disabled={!hasRemaining}
                      value={currentUnit}
                      options={[["lb", "lb"], ["kg", "kg"]]}
                      onChange={(unit) => {
                        const updatedAt = new Date().toISOString();
                        onChange({
                          ...exercise,
                          updatedAt,
                          sets: exercise.sets.map((set) => {
                            if (set.completed || set.skipped) return set;
                            const convert = (weight: number | null) => weight === null ? null : gymWeight(weight, set.unit, unit);
                            return { ...set, unit, plannedWeight: convert(set.plannedWeight), actualWeight: convert(set.actualWeight), updatedAt };
                          }),
                        });
                      }}
                    />
                    <Button
                      type="button"
                      variant="outline"
                      disabled={!hasRemaining}
                      onClick={() => {
                        const updatedAt = new Date().toISOString();
                        onChange({
                          ...exercise,
                          updatedAt,
                          sets: exercise.sets.map((set) =>
                            set.completed || set.skipped ? set : { ...set, unit: targetUnit, updatedAt },
                          ),
                        });
                        toast.success(`Changed remaining unit label to ${targetUnit} (kept weight numbers)`);
                      }}
                      className="w-full min-h-11 border-white/15 bg-black/20 text-xs font-bold text-white hover:bg-white/10"
                    >
                      Change unit label to {targetUnit} (keep number)
                    </Button>
                    <Button type="button" onClick={() => setLoadUnitOpen(false)} className="w-full bg-[var(--lime)] font-black text-[#11140d]">Done</Button>
                  </div>
                );
              })()}
            </DialogContent>
          </Dialog>
        </div>
          </div>
          {(exercise.name === "New exercise" || !exercise.name.trim()) && quickPickNames.length > 0 && (
            <div className="mt-1.5 flex flex-wrap gap-1.5" role="group" aria-label="Exercise quick picks">
              {quickPickNames.map((pick) => (
                <button
                  key={pick}
                  type="button"
                  onPointerDown={(e) => e.preventDefault()}
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => { handleNameChange(pick); onNameBlur?.(); }}
                  className="min-h-11 rounded-full border border-white/12 bg-white/[0.04] px-3 text-xs font-semibold text-white/80 hover:border-[var(--lime)]/40 hover:text-[var(--lime)]"
                >
                  {pick}
                </button>
              ))}
            </div>
          )}
          <div className="mt-1 flex items-center justify-between gap-3">
            <div className="flex min-w-0 flex-wrap items-center gap-1.5">
              <span className="exercise-card-progress rounded-md bg-white/6 px-2 py-0.5 text-xs font-semibold text-white/80" title={exerciseProgressCopy(exercise.sets)}>{cardProgress(exerciseProgressCopy(exercise.sets))}</span>
              {exercise.substitutedFor && <span className="rounded-md border border-sky-300/20 bg-sky-300/10 px-2 py-0.5 text-xs font-semibold text-sky-200/90">{exercise.substitutionReason === "gym_busy" ? `Gym swap for ${exercise.substitutedFor}` : `Swapped for ${exercise.substitutedFor}`}</span>}
              {recentHistory.rows.length > 0 ? (
                <button
                  type="button"
                  onClick={() => setHistoryOpen((open) => !open)}
                  aria-expanded={historyOpen}
                  aria-controls={historyOpen ? `memory-${exercise.id}` : undefined}
                  aria-label={recentHistory.rows.length === 1 ? "Last session" : `Last ${recentHistory.rows.length} sessions`}
                  className="relative inline-flex min-h-8 before:absolute before:-inset-x-1 before:-inset-y-2 min-w-0 max-w-full items-center gap-1 rounded-2xl border border-[var(--lime)]/25 bg-[var(--lime)]/10 px-2.5 py-1 text-left !text-[13px] leading-tight font-bold text-[var(--lime)] hover:bg-[var(--lime)]/15"
                >
                  <span>{previous ? `Last: ${previous}` : recentHistory.rows.length === 1 ? "Last session" : `Last ${recentHistory.rows.length} sessions`}</span>
                  <span aria-hidden="true">{historyOpen ? "▾" : "▸"}</span>
                </button>
              ) : previous ? (
                <p className="previous-result text-xs text-white/55">Last: {previous}</p>
              ) : (
                <p className="previous-result text-xs text-white/55">No previous result</p>
              )}
            </div>
          </div>
      </CardHeader>
      {historyOpen && recentHistory.rows.length > 0 && <ExerciseMemoryCard id={`memory-${exercise.id}`} name={exercise.name} memory={recentHistory} />}
      <CardContent className={`space-y-2.5 px-3 ${compactSuperset ? "py-2" : "py-3"} sm:px-4`}>
        {exercise.coachNotes && <CoachCue text={exercise.coachNotes} />}
        {copyChoices && copyChoices.length > 0 && <div className="copy-sets" role="group" aria-label={`Start ${exercise.name || "this exercise"} from`}>
          {copyChoices.map((choice) => <button key={choice.from} type="button" onClick={() => replaceOpenSets((before) => withCopiedSets(before, choice, defaultUnit), "Sets copied. Change any of them.")}><CopyPlus aria-hidden="true" /><span><strong>{choice.from}</strong><small>{choice.label}</small></span></button>)}
        </div>}
        {helped && !allDone && !exercise.sets.some((set) => set.completed) && <p className="set-hint">Type how much the machine or band helps you. Less help is harder.</p>}
        {perHand && !allDone && !exercise.sets.some((set) => set.completed) && <p className="set-hint">Type the weight of one {/kettlebell|\bkb\b/i.test(exercise.name) ? "kettlebell" : /dumbbell|\bdb\b/i.test(exercise.name) ? "dumbbell" : "side"}.</p>}
        {/* [V152-2: SET-CARD-GRID] */}
        <div className={`set-table-heading${noWeight ? " no-weight" : ""}`} aria-hidden="true"><span>Set</span>{!noWeight && <span>{hasMixedUnits ? "Weight" : helped ? `Help (${refSet?.unit ?? defaultUnit})` : perHand ? `${refSet?.unit ?? defaultUnit} each` : `Weight (${refSet?.unit ?? defaultUnit})`}</span>}<span>{!timed ? "Reps" : exercise.sets.some((set) => /\d\s*m/i.test(set.plannedReps)) ? "Time" : "Seconds"}</span><span>Done</span></div>
        {visibleSetEntries.map(({ set, index }) => (
          <div key={set.id}>
            {supersetCue && set.id === nextSetId && <p className="superset-cue">{supersetCue}</p>}
            <SetRow
              exerciseName={exercise.name}
              isNext={set.id === nextSetId}
              numberLabel={setNumbers[index].label}
              numberShort={setNumbers[index].short}
              set={set}
              showMixedUnit={hasMixedUnits}
              noWeight={noWeight}
              onAddWeight={() => setWeightAsked(true)}
              timed={timed}
              holdTimer={(timed || timedHold) && set.id === firstOpenId ? { soundEnabled, onStart: () => onCompleteSet(set.id, 0) } : undefined}
              onAddHelp={() => changeLoad("assisted")}
              carried={carriedSet(exercise.sets, set.id)}
              pr={personalRecords?.get(set.id)}
              barWeightLb={barWeightLb}
              barWeightKg={barWeightKg}
              increment={set.unit === (refSet?.unit ?? defaultUnit) && set.weightMode === (refSet?.weightMode ?? "total") ? increment : 0}
              onSkip={() => updateSet(set.id, {skipped:!set.skipped,completed:false,completedAsPlanned:false})}
              onChange={(changes) => updateSet(set.id, changes)}
              onToggleWarmup={() => updateSet(set.id, { warmup: !set.warmup, ...(!set.warmup ? { failure: false, dropSet: false } : {}) })}
              onInsert={position => {
                const current = latestExercise.current;
                const anchor = current.sets.find(item => item.id === set.id);
                const next = insertExerciseSet(current, set.id, position);
                latestExercise.current = next;
                onChange(next);
                toast.success(`${anchor?.warmup ? "Warm-up" : "Set"} inserted ${position} ${setNumbers[index].label}`);
              }}
              onMatchPrevious={index > 0 ? () => {
                const current = latestExercise.current;
                const previousSet = current.sets[index - 1];
                const target = current.sets.find((item) => item.id === set.id) ?? set;
                updateSet(set.id, matchedPreviousSetValues(previousSet, target));
              } : undefined}
              onToggle={() => {
                // A focused weight field commits on blur just before this click.
                // Read its committed value, even when React has not rendered yet.
                const savedSet = latestExercise.current.sets.find((item) => item.id === set.id) ?? set;
                const currentSet = savedSet.completed || savedSet.skipped ? savedSet : withCarried(savedSet, carriedSet(latestExercise.current.sets, set.id));
                if (currentSet.skipped) {
                  updateSet(set.id, { skipped: false, completed: false, completedAsPlanned: false });
                  return;
                }
                const completing = !currentSet.completed;
                // Two quick taps are one tap that bounced, not a change of mind.
                if (!completing && justDone.current.id === set.id && Date.now() - justDone.current.at < DOUBLE_TAP_MS) return;
                if (completing && !currentSet.actualReps.trim() && !currentSet.plannedReps.trim()) {
                  toast.error("Enter reps before completing this set");
                  return;
                }
                let values: ReturnType<typeof completedSetValues> | null = null;
                try { values = completing ? completedSetValues(currentSet) : null; }
                catch (error) {
                  const message = error instanceof Error ? error.message : "Enter the reps you performed";
                  toast.error(message);
                  if (/RIR|RPE/i.test(message)) {
                    const effortEl = document.getElementById(`effort-${set.id}`);
                    effortEl?.closest("details")?.setAttribute("open", "");
                    effortEl?.focus();
                  } else {
                    document.getElementById(`reps-${set.id}`)?.focus();
                  }
                  return;
                }
                if (completing) justDone.current = { id: set.id, at: Date.now() };
                const clearingAcceptedPlan = !completing && currentSet.completedAsPlanned;
                updateSet(set.id, {
                  completed: completing,
                  skipped: false,
                  completedAsPlanned: values?.completedAsPlanned ?? false,
                  actualReps: values?.actualReps ?? (clearingAcceptedPlan ? "" : currentSet.actualReps),
                  actualWeight: values ? values.actualWeight : clearingAcceptedPlan ? null : currentSet.actualWeight,
                  loadType: currentSet.loadType,
                  weightMode: currentSet.weightMode,
                });
                if (completing && shouldAutoStartRestForSet({ ...latestExercise.current, restSec: exercise.restSec }, set.id, supersetGroup, swapRounds)) {
                  onCompleteSet(set.id, restSeconds);
                } else if (completing && dropSetFollows(latestExercise.current, set.id)) {
                  onCompleteSet(set.id, 0);
                }
                if (completing) {
                  // Do not move focus to the next set: on mobile this opens the keyboard
                  // after every Done tap. Only validation errors focus the current reps field.
                  setShowCompleted(false);
                }
              }}
              onRemove={() => removeSet(set.id)}
            />
            {set.id === nextSetId && supersetPlates && supersetPlates.length > 0 ? (
              <div className="superset-plate-visualizers space-y-1.5">
                {supersetPlates.map((spec) => (
                  <PlateVisualizer
                    key={spec.exerciseId}
                    total={spec.total}
                    unit={spec.unit}
                    barWeight={spec.barWeight}
                    isLegPress={spec.isLegPress}
                    supersetLabel={spec.supersetLabel}
                    exerciseName={supersetPlates.length > 1 || spec.exerciseId !== exercise.id ? spec.exerciseName : undefined}
                  />
                ))}
              </div>
            ) : set.id === nextSetId && set.loadType === "weighted" && set.weightMode === "total" && (isBarbellExercise(exercise.name) || isLegPress(exercise.name)) ? (
              <PlateVisualizer
                total={set.completedAsPlanned ? set.plannedWeight : set.actualWeight ?? set.plannedWeight ?? carriedSet(exercise.sets, set.id).weight}
                unit={set.unit}
                barWeight={isLegPress(exercise.name) ? 0 : (set.unit === "lb" ? barWeightLb : barWeightKg)}
                isLegPress={isLegPress(exercise.name)}
                supersetLabel={supersetLabel}
              />
            ) : null}
          </div>
        ))}
        {notice}
        {!allDone && effortQuestion}
        {guessing && <p className="set-hint">Grey numbers come from the set above. Tick to use them, or type your own.</p>}
        {tipFor && exercise.sets.some((set) => set.id === nextSetId) && <SetNumberTip workoutId={tipFor} />}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
          <div className="flex flex-wrap items-center gap-1.5">
            <Button
              variant="ghost"
              size="sm"
              onClick={() => {
                const current = latestExercise.current;
                const last = current.sets.at(-1);
                onChange({
                  ...current,
                  sets: [...current.sets, makeSet(last?.unit ?? defaultUnit, last ? {
                    plannedReps: last.plannedReps,
                    // What you just used beats the old plan.
                    plannedWeight: last.actualWeight ?? last.plannedWeight,
                    loadType: last.loadType,
                    weightMode: last.weightMode,
                  } : { plannedReps: "" })],
                  updatedAt: new Date().toISOString(),
                });
              }}
              className="text-[var(--lime)] hover:bg-[var(--lime)]/8 hover:text-[var(--lime)]"
            >
              <Plus /> Add set
            </Button>
            {(() => {
              const working = exercise.sets.filter((s) => !s.warmup);
              const sourceSet = working.find((s) => (s.actualWeight ?? s.plannedWeight) != null || (s.actualReps || s.plannedReps).trim()) ?? working[0];
              const remaining = working.filter((s) => !s.completed && !s.skipped);
              if (!sourceSet || !remaining.length) return null;
              const copyWeight = sourceSet.actualWeight ?? sourceSet.plannedWeight;
              if (copyWeight == null) return null;
              const activeUnit = sourceSet.unit;
              const step = sourceSet.unit === (refSet?.unit ?? defaultUnit) && sourceSet.weightMode === (refSet?.weightMode ?? "total") && increment > 0
                ? increment
                : (activeUnit === "kg" ? defaultWeightStepKg : defaultWeightStepLb);
              const weightedRemaining = remaining.filter((s) => s.loadType !== "bodyweight" && s.unit === activeUnit && s.weightMode === sourceSet.weightMode);
              if (step <= 0 || weightedRemaining.length === 0 || sourceSet.loadType === "bodyweight") return null;
              return (
                <><Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    const current = latestExercise.current;
                    const updatedAt = new Date().toISOString();
                    const ids = new Set(weightedRemaining.map((s) => s.id));
                    const next: ExerciseBlock = {
                      ...current,
                      updatedAt,
                      sets: current.sets.map((s): TrainingSet => {
                        if (!ids.has(s.id)) return s;
                        const base = s.plannedWeight ?? copyWeight;
                        return s.actualWeight != null
                          ? { ...s, actualWeight: Number((s.actualWeight + step).toFixed(2)), loadType: "weighted", updatedAt }
                          : { ...s, plannedWeight: Number((base + step).toFixed(2)), loadType: "weighted", updatedAt };
                      }),
                    };
                    latestExercise.current = next;
                    onChange(next);
                    const toastId = toast(`${step} ${activeUnit} added to ${ids.size} ${ids.size === 1 ? "set" : "sets"}`, { duration: UNDO_MS, action: { label: "Undo", onClick: () => {
                      toast.dismiss(toastId);
                      const latest = latestExercise.current, now = new Date().toISOString();
                      // A set done or changed since keeps what it says.
                      const sets = latest.sets.map((s) => {
                        const before = current.sets.find((item) => item.id === s.id), raised = next.sets.find((item) => item.id === s.id);
                        return ids.has(s.id) && before && raised && !s.completed && s.actualWeight === raised.actualWeight && s.plannedWeight === raised.plannedWeight
                          ? { ...s, actualWeight: before.actualWeight, plannedWeight: before.plannedWeight, loadType: before.loadType, updatedAt: now }
                          : s;
                      });
                      latestExercise.current = { ...latest, sets, updatedAt: now };
                      onChange(latestExercise.current);
                    } } });
                  }}
                  className="min-h-11 border-white/10 bg-black/20 px-2.5 text-xs font-bold text-[var(--lime)]"
                >
                  +{step} {activeUnit}
                </Button>
                {moreHint && <small className="more-why">+{step} {activeUnit}? {moreHint}</small>}</>
              );
            })()}
            {canRest && restSeconds > 0 && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="min-h-11 text-white/70 hover:text-white"
                onClick={() => {
                  const targetId = nextSetId ?? exercise.sets.find((s) => !s.completed && !s.skipped)?.id ?? exercise.sets[0]?.id ?? "";
                  if (targetId) onCompleteSet(targetId, restSeconds);
                }}
              >
                Start rest
              </Button>
            )}
            {isSupersetPartner && !allDone && (expandSupersetSets || visibleSetEntries.length < exercise.sets.length) && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => setExpandSupersetSets((prev) => !prev)}
                className="min-h-11 text-xs font-semibold text-white/65 hover:text-white"
              >
                {expandSupersetSets ? "Hide later sets" : `${hiddenSets} more set${hiddenSets === 1 ? "" : "s"}`}
              </Button>
            )}
          </div>
        </div>
        <div className="exercise-footer-disclosures">
          <details className="log-notes optional-effort"><summary>Effort · optional{exercise.sets.some((set) => set.rpe || set.rir) ? " · recorded" : ""}</summary><div className="optional-effort-sets">{exercise.sets.map((set, index) => <SetEffort key={set.id} set={set} label={setNumbers[index].label} onChange={(effort) => updateSet(set.id, effort)}
            exact={(rir) => <EffortInput id={rir ? `rir-${set.id}` : `rpe-${set.id}`} value={rir ? set.rir : set.rpe} isRir={rir} placeholder="—" onCommit={(next) => updateSet(set.id, rir ? { rir: next, rpe: "" } : { rpe: next, rir: "" })} />} />)}</div></details>
          <details className="log-notes"><summary>{exercise.notes.trim() ? `Your note · ${exercise.notes.trim().slice(0, 36)}${exercise.notes.trim().length > 36 ? "…" : ""}` : "Add your note"}</summary><Textarea
            value={exercise.notes}
            onChange={(event) => {
              const next = { ...latestExercise.current, notes: event.target.value, updatedAt: new Date().toISOString() };
              latestExercise.current = next;
              onChange(next);
            }}
            placeholder="Your personal note — what you changed or how it felt…"
            aria-label="Your exercise notes"
            className="border-white/7 bg-black/15 text-base"
          /></details>
        </div>
      </CardContent>
    </Card>
  );
}

/** v109 grouped stepper for circuit/swim WITH segments: one REPEAT iteration = one round (circuit) / one set (swim), in stored order; ungrouped segments are single-segment units. It mirrors ActivityStepper (tap-to-expand editing, Add/Repeat, group footers, Undo toasts). Circuit is prescription-and-completion only: no station-result fields exist, differences go in notes. */
