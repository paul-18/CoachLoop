"use client";

import { useEffect, useMemo, useState, type Dispatch, type SetStateAction } from "react";
import { ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { coverageExerciseKey, coverageTarget, exerciseMappingEntries, MUSCLE_GROUPS, type MuscleGroup } from "../domain/training-coverage";
import { findCatalogMatch, getCachedExerciseCatalog, loadExerciseCatalog } from "../domain/exercise-catalog";
import { ExerciseThumb } from "./exercise-thumb";
import type { TrainingState } from "../domain/training-types";

const FIRST_ROWS = 12;
/** "Quads, then glutes" */
export const musclesLine = (target: { primary: readonly MuscleGroup[]; secondary?: readonly MuscleGroup[] } | null | undefined): string => {
  if (!target?.primary.length) return "Pick its muscles";
  const and = (muscles: readonly string[]) => muscles.join(", ").replace(/, ([^,]*)$/, " and $1").toLowerCase();
  const text = `${and(target.primary)}${target.secondary?.length ? `, then ${and(target.secondary)}` : ""}`;
  return text.charAt(0).toUpperCase() + text.slice(1);
};

function MuscleMappingEditor({
  exerciseName,
  state,
  onClose,
  onSave,
}: {
  exerciseName: string;
  state: TrainingState;
  onClose: () => void;
  onSave: (name: string, target: { primary: MuscleGroup[]; secondary: MuscleGroup[] } | null) => void;
}) {
  const initialTarget = coverageTarget(state, exerciseName);
  const [primary, setPrimary] = useState<MuscleGroup[]>(() => [...(initialTarget?.primary ?? [])]);
  const [secondary, setSecondary] = useState<MuscleGroup[]>(() => [...(initialTarget?.secondary ?? [])]);

  return (
    <>
      <DialogHeader>
        <DialogTitle>{exerciseName}</DialogTitle>
        <DialogDescription>Pick what it trains most, then what helps.</DialogDescription>
      </DialogHeader>
      <div className="mapping-editor-body">
        {(["primary", "secondary"] as const).map((part) => (
          <fieldset key={part}>
            <legend>{part === "primary" ? "Trains most · counts as 1 set" : "Helps · counts as half a set"}</legend>
            <div className="mapping-muscle-options">
              {MUSCLE_GROUPS.map((muscle) => (
                <label key={muscle}>
                  <Checkbox
                    checked={(part === "primary" ? primary : secondary).includes(muscle)}
                    disabled={part === "secondary" && primary.includes(muscle)}
                    onCheckedChange={(checked) => {
                      if (part === "primary") {
                        setPrimary((values) => checked ? [...values, muscle] : values.filter((value) => value !== muscle));
                        if (checked) setSecondary((values) => values.filter((value) => value !== muscle));
                      } else {
                        setSecondary((values) => checked ? [...values, muscle] : values.filter((value) => value !== muscle));
                      }
                    }}
                  />
                  <span>{muscle}</span>
                </label>
              ))}
            </div>
          </fieldset>
        ))}
      </div>
      {!primary.length && <p className="text-sm text-white/65">Pick at least one muscle it trains most.</p>}
      <div className="mapping-editor-actions">
        <Button variant="ghost" onClick={() => onSave(exerciseName, null)}>Let the app pick</Button>
        <Button variant="outline" onClick={onClose}>Cancel</Button>
        <Button
          disabled={!primary.length}
          className="bg-[var(--lime)] text-[#11140d]"
          onClick={() => onSave(exerciseName, { primary, secondary: secondary.filter((muscle) => !primary.includes(muscle)) })}
        >
          Save
        </Button>
      </div>
    </>
  );
}

export function MuscleMappingDialog({
  exerciseName,
  state,
  onClose,
  onSave,
}: {
  exerciseName: string | null;
  state: TrainingState;
  onClose: () => void;
  onSave: (name: string, target: { primary: MuscleGroup[]; secondary: MuscleGroup[] } | null) => void;
}) {
  return (
    <Dialog open={exerciseName !== null} onOpenChange={(open) => { if (!open) onClose(); }}>
      <DialogContent className="mapping-dialog border-white/10 bg-[#151713] text-white">
        {exerciseName !== null && (
          <MuscleMappingEditor
            key={exerciseName}
            exerciseName={exerciseName}
            state={state}
            onClose={onClose}
            onSave={onSave}
          />
        )}
      </DialogContent>
    </Dialog>
  );
}

export function MuscleMappingSettings({ state, setState }: { state: TrainingState; setState: Dispatch<SetStateAction<TrainingState>> }) {
  const [query, setQuery] = useState("");
  const [editing, setEditing] = useState<string | null>(null);
  const [all, setAll] = useState(false);
  const entries = useMemo(() => exerciseMappingEntries(state).sort((a, b) => Number(Boolean(a.target?.primary.length)) - Number(Boolean(b.target?.primary.length))), [state]);
  const [catalog, setCatalog] = useState(() => getCachedExerciseCatalog() ?? []);
  useEffect(() => {
    let live = true;
    void loadExerciseCatalog().then((items) => { if (live) setCatalog(items); });
    return () => { live = false; };
  }, []);
  const pictures = useMemo(() => new Map(entries.map((entry) => [entry.name, findCatalogMatch(entry.name, catalog, state.customExercises)?.svg])), [entries, catalog, state.customExercises]);
  const save = (name: string, target: { primary: MuscleGroup[]; secondary: MuscleGroup[] } | null) => {
    const now = new Date().toISOString();
    setState((current) => ({
      ...current,
      exerciseMuscleOverrides: {
        ...current.exerciseMuscleOverrides,
        [coverageExerciseKey(name)]: target
          ? { primary: target.primary, secondary: target.secondary.filter((muscle) => !target.primary.includes(muscle)), updatedAt: now }
          : { primary: [], updatedAt: now, deletedAt: now },
      },
    }));
    setEditing(null);
  };
  const words = query.trim().toLocaleLowerCase();
  const found = entries.filter((entry) => entry.name.toLocaleLowerCase().includes(words));
  const visible = all || words ? found : found.slice(0, FIRST_ROWS);
  return <section className="settings-panel muscle-list" aria-label="Muscles">
    <h2 className="settings-page-title">Muscles</h2>
    <p>The app picked these. Tap one only if it looks wrong.</p>
    {entries.length > FIRST_ROWS && <Input aria-label="Search exercises" placeholder="Search" value={query} onChange={(event) => setQuery(event.target.value)} className="soft-field" />}
    <div className="date-rows">{visible.map((entry) => <button key={entry.key} type="button" className="date-row" onClick={() => setEditing(entry.name)}>
      <ExerciseThumb name={entry.name} svg={pictures.get(entry.name)} size={48} iconStyle={state.settings.exerciseIconStyle ?? "light"} />
      <span><strong>{entry.name}</strong><small className={entry.target?.primary.length ? "" : "is-missing"}>{musclesLine(entry.target)}</small></span><ChevronRight aria-hidden="true" />
    </button>)}</div>
    {!visible.length && <p>{words ? "No exercise with that name." : "Your exercises show up here."}</p>}
    {visible.length < found.length && <button type="button" className="start-second mt-3" onClick={() => setAll(true)}>Show all {found.length}</button>}
    <MuscleMappingDialog exerciseName={editing} state={state} onClose={() => setEditing(null)} onSave={save} />
  </section>;
}
