import { UNDO_MS } from "../domain/undo-time";
import { useEffect, useMemo, useState } from "react";
import { ArrowRight, ChevronDown } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { ExerciseThumb } from "./exercise-thumb";
import { ListPicker } from "./list-picker";
import { activeAliases, duplicateNameGroups, linkNames, listedExercise, loggedExerciseNames, nameToKeep, separateNames, type LoggedName } from "../domain/exercise-aliases";
import { findCatalogMatch, getCachedExerciseCatalog, loadExerciseCatalog, type CatalogExercise } from "../domain/exercise-catalog";
import { exerciseKey } from "../domain/exercise-identity";
import type { TrainingState } from "../domain/training-types";

const count = (value: number, word: string) => `${value} ${word}${value === 1 ? "" : "s"}`;

type SetState = React.Dispatch<React.SetStateAction<TrainingState>>;

/** Saves a change to the linked names, with an Undo that only takes back what this change wrote. */
const aliasSaver = (aliases: Record<string, string>, setState: SetState) => (change: (aliases: Record<string, string>) => Record<string, string>, message: string) => {
  const before = aliases;
  const after = change(before);
  setState((current) => ({ ...current, exerciseAliases: change(current.exerciseAliases), exerciseAliasesUpdatedAt: new Date().toISOString() }));
  const changed = [...new Set([...Object.keys(before), ...Object.keys(after)])].filter((key) => before[key] !== after[key]);
  const toastId = toast(message, { duration: UNDO_MS, action: { label: "Undo", onClick: () => {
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

/** The exercise list, once it has loaded. */
function useCatalog(): readonly CatalogExercise[] {
  const [catalog, setCatalog] = useState<readonly CatalogExercise[]>(() => getCachedExerciseCatalog() ?? []);
  useEffect(() => {
    if (catalog.length) return;
    let live = true;
    void loadExerciseCatalog().then((items) => { if (live) setCatalog(items); });
    return () => { live = false; };
  }, [catalog.length]);
  return catalog;
}

/** Names in the log that may be one exercise, waiting for an answer. */
export function useSameExercises(state: TrainingState) {
  const catalog = useCatalog();
  const groups = useMemo(() => catalog.length ? duplicateNameGroups(loggedExerciseNames(state), state.exerciseAliases, listedExercise(catalog, state.customExercises)) : [], [state, catalog]);
  return { groups, catalog };
}

const NAMES = new Intl.ListFormat("en-US", { type: "conjunction" });

/** Asks about one exercise at a time. Nothing is ever joined without a tap. */
export function SameExerciseCard({ state, setState }: { state: TrainingState; setState: SetState }) {
  const { groups, catalog } = useSameExercises(state);
  const save = aliasSaver(state.exerciseAliases, setState);
  const group = groups[0];
  if (!group) return null;
  const keep = nameToKeep(group, (name) => catalog.some((item) => item.name === name));
  const names = group.map((item) => item.name), others = names.filter((name) => name !== keep);
  return <section className="settings-panel same-exercise" aria-labelledby="same-exercise-title">
    <h2 id="same-exercise-title" className="settings-page-title">Same exercise?</h2>
    <div className="same-names">
      <ExerciseThumb name={keep} svg={findCatalogMatch(keep, catalog, state.customExercises)?.svg} size={48} iconStyle={state.settings.exerciseIconStyle ?? "light"} />
      <span><strong>{keep}</strong><small>and {NAMES.format(others)}</small></span>
    </div>
    <p>As one, they share history, records and “Since last time”. You can undo it any time.</p>
    <div className="same-answers">
      <button type="button" className="same-yes" onClick={() => save((current) => linkNames(current, names, keep), `Counted together as “${keep}”`)}>Count as one</button>
      <button type="button" className="same-no" onClick={() => save((current) => separateNames(current, names), "Names kept separate")}>Keep apart</button>
    </div>
    {groups.length > 1 && <small className="same-more">{groups.length - 1} more to check after this</small>}
  </section>;
}

function SuggestedGroup({ group, hasArtwork, isLibraryName, onMerge, onSeparate }: { group: LoggedName[]; hasArtwork: (name: string) => boolean; isLibraryName: (name: string) => boolean; onMerge: (primary: string) => void; onSeparate: () => void }) {
  const [primary, setPrimary] = useState(() => nameToKeep(group, isLibraryName));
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
export function AliasManager({ state, setState }: { state: TrainingState; setState: SetState }) {
  const [open, setOpen] = useState(false);
  const catalog = useCatalog();
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const aliases = state.exerciseAliases;
  const names = useMemo(() => open ? loggedExerciseNames(state) : [], [open, state]);
  const groups = useMemo(() => duplicateNameGroups(names, aliases, listedExercise(catalog, state.customExercises)), [names, aliases, catalog, state.customExercises]);
  const links = activeAliases(aliases);
  const loggedKeys = new Set(names.map((item) => item.key));
  const hasArtwork = (name: string) => Boolean(findCatalogMatch(name, catalog, state.customExercises)?.svg);

  const save = aliasSaver(aliases, setState);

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
          <ListPicker label="Count this name" value={from} placeholder="Choose a logged name" groups={[{ items: names.map((item) => ({ value: item.name, label: item.name })) }]} onChange={setFrom} />
          <ListPicker label="As this exercise" value={to} placeholder="Choose the name to keep" groups={[{ title: "In your log", items: names.map((item) => ({ value: item.name, label: item.name })) }, { title: "All exercises", items: catalog.filter((item) => !item.activityType && !loggedKeys.has(exerciseKey(item.name))).map((item) => ({ value: item.name, label: item.name })) }]} onChange={setTo} />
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
