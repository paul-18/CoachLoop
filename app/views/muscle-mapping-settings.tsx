"use client";

import { useState, type Dispatch, type SetStateAction } from "react";
import { ChevronDown } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { coverageExerciseKey, coverageTarget, exerciseMappingEntries, MUSCLE_GROUPS, type MuscleGroup } from "../domain/training-coverage";
import type { TrainingState } from "../domain/training-types";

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
        <DialogDescription>Choose one or more primary muscles and optional secondary muscles. Save to mark this exercise reviewed.</DialogDescription>
      </DialogHeader>
      <div className="mapping-editor-body">
        {(["primary", "secondary"] as const).map((part) => (
          <fieldset key={part}>
            <legend>{part === "primary" ? "Primary muscles · 1 set each" : "Secondary muscles · 0.5 set each"}</legend>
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
      {!primary.length && <p className="text-sm text-white/65">Choose at least one primary muscle to save.</p>}
      <div className="mapping-editor-actions">
        <Button variant="ghost" onClick={() => onSave(exerciseName, null)}>Reset to automatic</Button>
        <Button variant="outline" onClick={onClose}>Cancel</Button>
        <Button
          disabled={!primary.length}
          className="bg-[var(--lime)] text-[#11140d]"
          onClick={() => onSave(exerciseName, { primary, secondary: secondary.filter((muscle) => !primary.includes(muscle)) })}
        >
          Save reviewed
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
  const entries = exerciseMappingEntries(state);
  const reviewedCount = entries.filter((entry) => entry.reviewed).length;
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
  return <details className="settings-panel profile-editor muscle-mapping-panel">
    <summary><span><strong>Muscles for each exercise</strong><small>{entries.length} {entries.length === 1 ? "exercise" : "exercises"} · {reviewedCount} reviewed · {entries.length - reviewedCount} to review</small></span><ChevronDown /></summary>
    <div className="mapping-content">
      <p>Review the automatic matches or choose your own. Changes apply to this exercise throughout your history and future workouts.</p>
      <Input aria-label="Search exercise muscle mappings" placeholder="Find an exercise…" value={query} onChange={(event) => setQuery(event.target.value)} />
      {([false, true] as const).map((reviewed) => {
        const group = entries.filter((entry) => entry.reviewed === reviewed);
        const visible = group.filter((entry) => entry.name.toLocaleLowerCase().includes(query.trim().toLocaleLowerCase()));
        return <details key={String(reviewed)} className="mapping-group">
          <summary><strong>{reviewed ? "Reviewed" : "Not reviewed yet"}</strong><span>{query ? `${visible.length} / ` : ""}{group.length}</span><ChevronDown size={16} /></summary>
          <div className="mapping-entries">{visible.map((entry) => <article className="mapping-entry" key={entry.key}>
            <div className="mapping-entry-heading"><strong>{entry.name}</strong><Button variant="outline" size="sm" onClick={() => setEditing(entry.name)}>{reviewed ? "Edit" : "Review"}</Button></div>
            <dl><div><dt>Primary</dt><dd>{entry.target?.primary.join(", ") || "Not assigned"}</dd></div><div><dt>Secondary</dt><dd>{entry.target?.secondary?.join(", ") || "None"}</dd></div></dl>
            {!reviewed && <small>{entry.target ? "Automatic match · needs your review" : "Unmapped · excluded from strength coverage"}</small>}
          </article>)}{!visible.length && <p>{query ? "No matching exercises in this group." : reviewed ? "Mappings you confirm or edit will appear here." : "All your exercise mappings have been reviewed."}</p>}</div>
        </details>;
      })}
      {!entries.length && <p>Exercises from saved plans and your training log will appear here.</p>}
      <p className="mapping-help">Each completed working set counts as 1 set for each primary muscle and 0.5 for each secondary muscle. This describes logged strength work, not recovery.</p>
    </div>
    <MuscleMappingDialog exerciseName={editing} state={state} onClose={() => setEditing(null)} onSave={save} />
  </details>;
}
