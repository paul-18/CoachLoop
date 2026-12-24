import { useEffect, useMemo, useState } from "react";
import { ArrowRight, ChevronDown } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { activeAliases, duplicateNameGroups, linkNames, loggedExerciseNames, separateNames, type LoggedName } from "../domain/exercise-aliases";
import { findCatalogMatch, getCachedExerciseCatalog, loadExerciseCatalog, type CatalogExercise } from "../domain/exercise-catalog";
import { exerciseKey } from "../domain/exercise-identity";
import type { TrainingState } from "../domain/training-types";

const count = (value: number, word: string) => `${value} ${word}${value === 1 ? "" : "s"}`;

function SuggestedGroup({ group, hasArtwork, isLibraryName, onMerge, onSeparate }: { group: LoggedName[]; hasArtwork: (name: string) => boolean; isLibraryName: (name: string) => boolean; onMerge: (primary: string) => void; onSeparate: () => void }) {
  const [primary, setPrimary] = useState(() => [...group].sort((a, b) => Number(isLibraryName(b.name)) - Number(isLibraryName(a.name)) || b.workouts - a.workouts)[0].name);
  return (
    <fieldset className="alias-group">
      <legend className="sr-only">Name to keep</legend>
      {group.map((item) => (
        <label key={item.key} className="alias-option">
          <input type="radio" name={`alias-${group[0].key}`} checked={primary === item.name} onChange={() => setPrimary(item.name)} />
          <span><strong>{item.name}</strong><small>{count(item.workouts, "workout")} · {count(item.sets, "set")} · {hasArtwork(item.name) ? "has artwork" : "no artwork"}</small></span>
        </label>
      ))}
      <div className="flex flex-wrap gap-2 pt-1">
        <Button type="button" className="min-h-11 flex-1 bg-[var(--lime)] font-black text-[#11140d] hover:bg-[var(--lime)]/90" onClick={() => onMerge(primary)}>Count as one</Button>
        <Button type="button" variant="ghost" className="min-h-11 text-white/75" onClick={onSeparate}>Keep separate</Button>
      </div>
    </fieldset>
  );
}

/** Links different spellings of one exercise. Saved workouts keep the name they were logged with. */
export function AliasManager({ state, setState }: { state: TrainingState; setState: React.Dispatch<React.SetStateAction<TrainingState>> }) {
  const [open, setOpen] = useState(false);
  const [catalog, setCatalog] = useState<readonly CatalogExercise[]>(() => getCachedExerciseCatalog() ?? []);
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  useEffect(() => {
    if (!open || catalog.length) return;
    let live = true;
    void loadExerciseCatalog().then((items) => { if (live) setCatalog(items); });
    return () => { live = false; };
  }, [open, catalog.length]);

  const aliases = state.exerciseAliases;
  const names = useMemo(() => open ? loggedExerciseNames(state) : [], [open, state]);
  const groups = useMemo(() => duplicateNameGroups(names, aliases), [names, aliases]);
  const links = activeAliases(aliases);
  const loggedKeys = new Set(names.map((item) => item.key));
  const hasArtwork = (name: string) => Boolean(findCatalogMatch(name, catalog, state.customExercises)?.svg);

  const save = (change: (aliases: Record<string, string>) => Record<string, string>, message: string) => {
    const before = aliases;
    const after = change(before);
    setState((current) => ({ ...current, exerciseAliases: change(current.exerciseAliases), exerciseAliasesUpdatedAt: new Date().toISOString() }));
    const changed = [...new Set([...Object.keys(before), ...Object.keys(after)])].filter((key) => before[key] !== after[key]);
    const toastId = toast(message, { duration: 6000, action: { label: "Undo", onClick: () => {
      toast.dismiss(toastId);
      setState((current) => {
        // Only take back what this action wrote; anything edited since stays.
        if (changed.some((key) => current.exerciseAliases[key] !== after[key])) return current;
        const next = { ...current.exerciseAliases };
        for (const key of changed) { if (Object.hasOwn(before, key)) next[key] = before[key]; else delete next[key]; }
        return { ...current, exerciseAliases: next, exerciseAliasesUpdatedAt: new Date().toISOString() };
      });
    } } });
  };

  return (
    <details id="exercise-names" className="settings-panel profile-editor" onToggle={(event) => { if (event.target === event.currentTarget) setOpen(event.currentTarget.open); }}>
      <summary><span><strong>Exercise names</strong><small>Count different spellings as one exercise</small></span><ChevronDown /></summary>
      {open && <div className="space-y-5 pt-4">
        <p className="text-sm leading-6 text-white/65">Linked names share history, PRs, trends and artwork. Saved workouts keep their original names, and you can unlink at any time.</p>
        <section aria-label="Suggested links" className="space-y-3">
          <h3 className="text-sm font-bold text-white">Possible duplicates</h3>
          {groups.length ? groups.map((group) => (
            <SuggestedGroup
              key={`${group.map((item) => item.key).join("|")}:${catalog.length > 0}`}
              group={group}
              hasArtwork={hasArtwork}
              isLibraryName={(name) => catalog.some((item) => item.name === name)}
              onMerge={(primary) => save((current) => linkNames(current, group.map((item) => item.name), primary), `Counted together as “${primary}”`)}
              onSeparate={() => save((current) => separateNames(current, group.map((item) => item.name)), "Names kept separate")}
            />
          )) : <p className="text-sm text-white/60">No duplicate spellings found in your log.</p>}
        </section>
        <section aria-label="Link two names" className="space-y-3">
          <h3 className="text-sm font-bold text-white">Link two names yourself</h3>
          <label className="field-label">Count this name
            <NativeSelect value={from} onChange={(event) => setFrom(event.target.value)} className="mt-1 w-full border-white/10 bg-black/20"><NativeSelectOption value="">Choose a logged name…</NativeSelectOption>{names.map((item) => <NativeSelectOption key={item.key} value={item.name}>{item.name}</NativeSelectOption>)}</NativeSelect>
          </label>
          <label className="field-label">As this exercise
            <NativeSelect value={to} onChange={(event) => setTo(event.target.value)} className="mt-1 w-full border-white/10 bg-black/20"><NativeSelectOption value="">Choose the name to keep…</NativeSelectOption>
              <optgroup label="In your log">{names.map((item) => <NativeSelectOption key={item.key} value={item.name}>{item.name}</NativeSelectOption>)}</optgroup>
              <optgroup label="Exercise library">{catalog.filter((item) => !item.activityType && !loggedKeys.has(exerciseKey(item.name))).map((item) => <NativeSelectOption key={item.id} value={item.name}>{item.name}</NativeSelectOption>)}</optgroup>
            </NativeSelect>
          </label>
          <Button type="button" variant="outline" className="min-h-11 w-full border-white/15 bg-white/[0.03] text-white" disabled={!from || !to || exerciseKey(from) === exerciseKey(to)} onClick={() => { save((current) => linkNames(current, [from], to), `“${from}” now counts as “${to}”`); setFrom(""); setTo(""); }}>Link names</Button>
        </section>
        {links.length > 0 && <section aria-label="Linked names">
          <h3 className="mb-2 text-sm font-bold text-white">Linked names · {links.length}</h3>
          <ul className="alias-links">{links.map(([alias, target]) => {
            const label = names.find((item) => item.key === exerciseKey(alias))?.name ?? alias;
            return <li key={alias}><span><span className="break-words">{label}</span><ArrowRight aria-label="counts as" /><strong className="break-words">{target}</strong></span><Button type="button" variant="ghost" className="min-h-11 shrink-0 text-white/75" aria-label={`Unlink ${label}`} onClick={() => save((current) => separateNames(current, [label]), `“${label}” is separate again`)}>Unlink</Button></li>;
          })}</ul>
        </section>}
      </div>}
    </details>
  );
}
