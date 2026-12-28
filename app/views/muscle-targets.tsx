import { useState } from "react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import type { MuscleCoverage, MuscleGroup } from "../domain/training-coverage";
import { MUSCLE_TARGETS, type MuscleTarget } from "../domain/training-types";

const BANDS: Record<MuscleTarget, readonly [number, number] | null> = { fewer: [5, 10], usual: [10, 20], more: [15, 25], off: null };
const NAMES: Record<MuscleTarget, string> = { fewer: "5 to 10 sets", usual: "10 to 20 sets", more: "15 to 25 sets", off: "No target" };
const NOTES: Record<MuscleTarget, string> = { fewer: "New to lifting, or a busy week", usual: "What most people do well on", more: "Used to a lot of training", off: "Just show the numbers" };
const FEW = 5;

const setsText = (sets: number) => sets % 1 ? sets.toFixed(1) : String(sets);

/** Weekly sets per muscle on one shared scale, with the target as a shaded band. */
export function MuscleBars({ coverage, selected, target = "usual", onSelect, onTarget }: {
  coverage: readonly MuscleCoverage[]; selected: MuscleGroup | null; target?: MuscleTarget; onSelect: (muscle: MuscleGroup) => void; onTarget?: (target: MuscleTarget) => void;
}) {
  const [all, setAll] = useState(false);
  const [open, setOpen] = useState(false);
  const band = BANDS[target];
  const sorted = [...coverage].sort((a, b) => b.effectiveSets - a.effectiveSets);
  const most = Math.max(band ? band[1] * 1.15 : 10, ...coverage.map((entry) => entry.effectiveSets));
  const shown = all ? sorted : sorted.slice(0, FEW);
  return <div className="muscle-bars">
    <div className="muscle-bars-head">
      <h3>Sets per muscle</h3>
      {onTarget && <button type="button" onClick={() => setOpen(true)} aria-label={`Weekly target: ${NAMES[target]}. Change`}>{band ? `Target ${band[0]}–${band[1]}` : "No target"}</button>}
    </div>
    <ul id="muscle-bars-list">{shown.map(({ muscle, effectiveSets }) => {
      const inBand = Boolean(band) && effectiveSets >= band![0];
      return <li key={muscle}><button type="button" aria-pressed={selected === muscle} aria-label={`${muscle}, ${setsText(effectiveSets)} ${effectiveSets === 1 ? "set" : "sets"}${band ? inBand ? ", target reached" : `, target ${band[0]} to ${band[1]}` : ""}`} onClick={() => onSelect(muscle)}>
        <span>{muscle}</span>
        <span className="muscle-track" aria-hidden="true">
          {band && <i className="muscle-band" style={{ left: `${band[0] / most * 100}%`, width: `${(band[1] - band[0]) / most * 100}%` }} />}
          <i className="muscle-fill" style={{ width: `${effectiveSets / most * 100}%` }} />
        </span>
        <b>{setsText(effectiveSets)}</b>
      </button></li>;
    })}</ul>
    {sorted.length > FEW && <button type="button" className="muscle-more" aria-expanded={all} aria-controls="muscle-bars-list" onClick={() => setAll(!all)}>{all ? "Show fewer" : `Show all ${sorted.length}`}</button>}
    {band && <p className="muscle-bars-note">The lighter part is your target for a week.</p>}
    {onTarget && <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent className="border-white/10 bg-[#151713] text-white sm:max-w-md">
        <DialogHeader className="text-left"><DialogTitle>Weekly target</DialogTitle><DialogDescription className="text-white/65">Hard sets per muscle in 7 days.</DialogDescription></DialogHeader>
        <div className="target-choices" role="group" aria-label="Weekly target">{MUSCLE_TARGETS.map((id) => <button key={id} type="button" aria-pressed={target === id} onClick={() => { onTarget(id); setOpen(false); }}><strong>{NAMES[id]}</strong><small>{NOTES[id]}</small></button>)}</div>
      </DialogContent>
    </Dialog>}
  </div>;
}
