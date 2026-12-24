"use client";
import { useState } from "react";
import { ChevronDown, ChevronUp } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { showsHyroxOnToday } from "../domain/display-preferences";
import { orderedQuickLogOptions } from "../domain/quick-log-order";
import { DEFAULT_QUICK_LOG_ACTIVITIES, type TrainingState } from "../domain/training-types";
import { AccentColors, ProgressSectionChoices, WeeklyCardChoices } from "./display-preferences";
import { settingsUpdater, SwitchRow, type SetTrainingState } from "./settings-parts";

export function SettingsColors({ state, setState }: { state: TrainingState; setState: SetTrainingState }) {
  const updateSettings = settingsUpdater(setState);
  return (
      <section className="settings-panel display-preferences space-y-6">
        <AccentColors settings={state.settings} onUpdate={updateSettings} />
        <div className="field-label block"><span>Body picture</span><div className="import-mode-tabs mt-2" role="group" aria-label="Strength coverage visual">{(["male", "female"] as const).map((sex) => <button key={sex} type="button" aria-pressed={(state.settings.bodyDiagram ?? "male") === sex} className={(state.settings.bodyDiagram ?? "male") === sex ? "active" : ""} onClick={() => updateSettings(settings => ({ ...settings, bodyDiagram: sex }))}>{sex === "male" ? "Male" : "Female"}</button>)}</div><small className="mt-2 block text-white/55">Changes the diagram only. Your logged sets, coverage calculations, profile, and goals stay the same.</small></div>
        <div className="field-label block"><span>Exercise pictures</span><div className="import-mode-tabs mt-2" role="group" aria-label="Exercise icons">{(["light", "dark"] as const).map((style) => <button key={style} type="button" aria-pressed={(state.settings.exerciseIconStyle ?? "light") === style} className={(state.settings.exerciseIconStyle ?? "light") === style ? "active" : ""} onClick={() => updateSettings(settings => ({ ...settings, exerciseIconStyle: style }))}>{style === "light" ? "Light" : "Dark"}</button>)}</div><small className="mt-2 block text-white/55">Light shows crisp black lines on a soft light tile. Dark shows white lines on a dark tile.</small></div>
      </section>
  );
}

export function SettingsVisible({ state, setState }: { state: TrainingState; setState: SetTrainingState }) {
  const [tab, setTab] = useState<"today" | "progress">("today");
  const updateSettings = settingsUpdater(setState);
  return <>
      <p className="settings-page-note">Hiding something never deletes it.</p>
      <div className="settings-tabs" role="group" aria-label="Choose a screen">{(["today", "progress"] as const).map((value) => <button key={value} type="button" aria-pressed={tab === value} onClick={() => setTab(value)}>{value === "today" ? "Today" : "Progress"}</button>)}</div>
      {tab === "today" ? <>
        <section className="settings-panel"><SwitchRow label="Show HYROX simulation on Today" checked={showsHyroxOnToday(state)} onChange={(on) => updateSettings((settings) => ({ ...settings, showHyroxOnToday: on }))} /></section>
        <section className="settings-panel"><h2 className="settings-page-title">Quick-log activities</h2><p className="text-sm text-white/60">These come first under Log something else on Today. Use the arrows to change their order.</p><div className="mt-3 grid gap-2 sm:grid-cols-2">{orderedQuickLogOptions(state.settings.quickLogActivities ?? DEFAULT_QUICK_LOG_ACTIVITIES).map(option => {
          const selected = state.settings.quickLogActivities ?? DEFAULT_QUICK_LOG_ACTIVITIES;
          const index = selected.indexOf(option.type);
          return <div key={option.type} data-quick-log={option.type} className="flex min-h-11 items-center gap-2 rounded-xl border border-white/10 px-3"><label className="flex min-h-11 flex-1 cursor-pointer items-center gap-3"><Checkbox checked={index >= 0} onCheckedChange={checked => updateSettings(settings => { const current = settings.quickLogActivities ?? DEFAULT_QUICK_LOG_ACTIVITIES; return { ...settings, quickLogActivities: checked === true ? [...current.filter(type => type !== option.type), option.type] : current.filter(type => type !== option.type) }; })} />{option.label}</label>{index >= 0 && <><Button variant="ghost" size="icon" disabled={index === 0} aria-label={`Move ${option.label} earlier`} onClick={() => updateSettings(settings => { const next = [...(settings.quickLogActivities ?? DEFAULT_QUICK_LOG_ACTIVITIES)]; [next[index - 1], next[index]] = [next[index], next[index - 1]]; return { ...settings, quickLogActivities: next }; })}><ChevronUp /></Button><Button variant="ghost" size="icon" disabled={index === selected.length - 1} aria-label={`Move ${option.label} later`} onClick={() => updateSettings(settings => { const next = [...(settings.quickLogActivities ?? DEFAULT_QUICK_LOG_ACTIVITIES)]; [next[index], next[index + 1]] = [next[index + 1], next[index]]; return { ...settings, quickLogActivities: next }; })}><ChevronDown /></Button></>}</div>;
        })}</div><Button variant="outline" className="mt-3" onClick={() => updateSettings(settings => { const next = { ...settings }; delete next.quickLogActivities; return next; })}>Restore default shortcuts</Button></section>
      </> : <section className="settings-panel display-preferences space-y-6"><ProgressSectionChoices settings={state.settings} onUpdate={updateSettings} /><WeeklyCardChoices settings={state.settings} onUpdate={updateSettings} /></section>}
  </>;
}
