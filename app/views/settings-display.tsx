"use client";
import { lazy, Suspense } from "react";
import { SlidersHorizontal, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ACTIVITY_BUTTONS, hiddenButtons, pinnedButtons, withHidden, withPinned } from "../domain/quick-log-order";
import { MUSCLE_GROUPS } from "../domain/training-coverage";
import type { QuickLogButton, TrainingState } from "../domain/training-types";
import { buttonPicture } from "./add-activity";
import { coverageLevels } from "./coverage-scale";
import { AccentColors, MuscleColors } from "./display-preferences";
import { movedItem, useDragRows } from "./drag-rows";
import { ExerciseThumb } from "./exercise-thumb";
import { ListPicker } from "./list-picker";
import { SettingsGroup, SettingsRow, settingsUpdater, type SetTrainingState } from "./settings-parts";

const BodyCoverageMap = lazy(() => import("./body-coverage-map").then((m) => ({ default: m.BodyCoverageMap })));
/** Made-up sets, so the preview shows every step of the color. */
const SAMPLE_SETS = [5, 8, 8, 5, 8, 5, 8, 2, 2, 2, 11, 8, 11, 2];
const SAMPLE = MUSCLE_GROUPS.map((muscle, index) => ({ muscle, effectiveSets: SAMPLE_SETS[index] ?? 0, days: 1 }));

export function SettingsColors({ state, setState }: { state: TrainingState; setState: SetTrainingState }) {
  const updateSettings = settingsUpdater(setState);
  return (
      <section className="settings-panel display-preferences space-y-6">
        <AccentColors settings={state.settings} onUpdate={updateSettings} />
        <MuscleColors settings={state.settings} onUpdate={updateSettings}>
          <div className="coverage-illustration mt-3" aria-hidden="true" data-muscle-preview><Suspense fallback={<div className="coverage-body-map-skeleton" />}><BodyCoverageMap coverage={SAMPLE} levels={coverageLevels(state.settings)} bodyDiagram={state.settings.bodyDiagram ?? "male"} /></Suspense></div>
        </MuscleColors>
        <div className="field-label block"><span>Body picture</span><div className="import-mode-tabs mt-2" role="group" aria-label="Strength coverage visual">{(["male", "female"] as const).map((sex) => <button key={sex} type="button" aria-pressed={(state.settings.bodyDiagram ?? "male") === sex} className={(state.settings.bodyDiagram ?? "male") === sex ? "active" : ""} onClick={() => updateSettings(settings => ({ ...settings, bodyDiagram: sex }))}>{sex === "male" ? "Male" : "Female"}</button>)}</div><small className="mt-2 block text-white/55">Changes the diagram only. Your logged sets, coverage calculations, profile, and goals stay the same.</small></div>
        <div className="field-label block"><span>Exercise pictures</span><div className="import-mode-tabs mt-2" role="group" aria-label="Exercise icons">{(["light", "dark"] as const).map((style) => <button key={style} type="button" aria-pressed={(state.settings.exerciseIconStyle ?? "light") === style} className={(state.settings.exerciseIconStyle ?? "light") === style ? "active" : ""} onClick={() => updateSettings(settings => ({ ...settings, exerciseIconStyle: style }))}>{style === "light" ? "Light" : "Dark"}</button>)}</div><small className="mt-2 block text-white/55">Light shows crisp black lines on a soft light tile. Dark shows white lines on a dark tile.</small></div>
      </section>
  );
}

const nameOf = (type: QuickLogButton) => ACTIVITY_BUTTONS.find((option) => option.type === type)?.label ?? type;

export function SettingsVisible({ state, setState, onModifyProgress }: { state: TrainingState; setState: SetTrainingState; onModifyProgress: () => void }) {
  const updateSettings = settingsUpdater(setState);
  const pinned = pinnedButtons(state.settings), hidden = hiddenButtons(state.settings);
  const iconStyle = state.settings.exerciseIconStyle ?? "light";
  const { list, row, handle } = useDragRows<HTMLOListElement>(pinned.length, (from, to) => updateSettings((settings) => withPinned(settings, movedItem(pinnedButtons(settings), from, to))));
  return <>
      <p className="settings-page-note">What you use most comes first by itself. Pin one to keep it on top.</p>
      <section className="settings-panel"><h2 className="settings-page-title">Pinned</h2>
        {pinned.length > 0 && <ol ref={list} className="goal-list">{pinned.map((type, index) => <li key={type} data-quick-log={type} {...row(index)}>
          <span className="pin-row"><ExerciseThumb name={nameOf(type)} svg={buttonPicture(type)} size={44} iconStyle={iconStyle} /><strong>{nameOf(type)}</strong></span>
          <button type="button" className="pin-remove" aria-label={`Unpin ${nameOf(type)}`} onClick={() => updateSettings((settings) => withPinned(settings, pinnedButtons(settings).filter((item) => item !== type)))}><X aria-hidden="true" /></button>
          {pinned.length > 1 && handle(index, nameOf(type))}
        </li>)}</ol>}
        {!pinned.length && <p className="text-sm text-white/60">None yet.</p>}
        {pinned.length < ACTIVITY_BUTTONS.length && <ListPicker label="Pin a button" look="add" placeholder={pinned.length ? "Pin another" : "Pin one"} value="" groups={[{ items: ACTIVITY_BUTTONS.filter((option) => !pinned.includes(option.type)).map((option) => ({ value: option.type, label: option.label })) }]} onChange={(value) => updateSettings((settings) => withPinned(settings, [...pinnedButtons(settings), value as QuickLogButton]))} />}
      </section>
      <section className="settings-panel"><h2 className="settings-page-title">Hidden</h2>
        {hidden.length > 0 && <ul className="goal-list">{hidden.map((type) => <li key={type}>
          <span className="pin-row"><ExerciseThumb name={nameOf(type)} svg={buttonPicture(type)} size={44} iconStyle={iconStyle} /><strong>{nameOf(type)}</strong></span>
          <Button type="button" variant="ghost" className="min-h-11 self-center" aria-label={`Show ${nameOf(type)}`} onClick={() => updateSettings((settings) => withHidden(settings, hiddenButtons(settings).filter((item) => item !== type)))}>Show</Button>
        </li>)}</ul>}
        <p className="mt-2 text-sm text-white/60">{hidden.length ? "" : "None. "}Hidden ones are still found by search.</p>
        {hidden.length < ACTIVITY_BUTTONS.length && <ListPicker label="Hide a button" look="add" placeholder={hidden.length ? "Hide another" : "Hide one"} value="" groups={[{ items: ACTIVITY_BUTTONS.filter((option) => !hidden.includes(option.type)).map((option) => ({ value: option.type, label: option.label })) }]} onChange={(value) => updateSettings((settings) => withHidden(settings, [...hiddenButtons(settings), value as QuickLogButton]))} />}
      </section>
        <SettingsGroup title="Progress"><SettingsRow icon={SlidersHorizontal} label="Choose what Progress shows" onOpen={onModifyProgress} /></SettingsGroup>
  </>;
}
