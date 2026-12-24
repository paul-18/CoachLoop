"use client";
import { Checkbox } from "@/components/ui/checkbox";
import type { TrainingState } from "../domain/training-types";
import { settingsUpdater, type SetTrainingState } from "./settings-parts";
import { DecimalInput } from "./shared";

export function SettingsDefaults({ state, setState }: { state: TrainingState; setState: SetTrainingState }) {
  const updateSettings = settingsUpdater(setState);
  return (
      <section className="settings-panel">
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="field-label"><span>Default unit</span><div className="import-mode-tabs mt-2" role="group" aria-label="Default unit">{(["lb", "kg"] as const).map((unit) => <button key={unit} type="button" aria-pressed={state.settings.defaultUnit === unit} className={state.settings.defaultUnit === unit ? "active" : ""} onClick={() => updateSettings((settings) => ({ ...settings, defaultUnit: unit }))}>{unit === "lb" ? "Pounds (lb)" : "Kilograms (kg)"}</button>)}</div></div>
          <label className="field-label">Default rest (seconds)<DecimalInput min={0} max={3600} entryUnit="s" value={state.settings.defaultRestSec} onValueChange={(defaultRestSec) => { if (defaultRestSec !== null) updateSettings((settings) => ({ ...settings, defaultRestSec })); }} className="mt-2 border-white/8 bg-black/15" /></label>
          <label className="field-label">Pound bar weight<DecimalInput min={0} max={200} entryUnit="lb" value={state.settings.barWeightLb} onValueChange={(barWeightLb) => { if (barWeightLb !== null) updateSettings((settings) => ({ ...settings, barWeightLb })); }} className="mt-2 border-white/8 bg-black/15" /></label>
          <label className="field-label">Kilogram bar weight<DecimalInput min={0} max={100} entryUnit="kg" value={state.settings.barWeightKg} onValueChange={(barWeightKg) => { if (barWeightKg !== null) updateSettings((settings) => ({ ...settings, barWeightKg })); }} className="mt-2 border-white/8 bg-black/15" /></label>
          <label className="field-label">Default weight step (lb)<DecimalInput min={0} max={1000} entryUnit="lb" value={state.settings.defaultWeightStepLb ?? 5} placeholder="5" onValueChange={(value) => { if (value !== null) updateSettings((settings) => ({ ...settings, defaultWeightStepLb: value })); }} className="mt-2 border-white/8 bg-black/15" /></label>
          <label className="field-label">Default weight step (kg)<DecimalInput min={0} max={500} entryUnit="kg" value={state.settings.defaultWeightStepKg ?? 2.5} placeholder="2.5" onValueChange={(value) => { if (value !== null) updateSettings((settings) => ({ ...settings, defaultWeightStepKg: value })); }} className="mt-2 border-white/8 bg-black/15" /></label>
          <p className="text-xs text-white/50 sm:col-span-2">Set a weight step to 0 to hide the quick +step button during sets.</p>
          <label className="flex min-h-11 cursor-pointer items-center gap-3 pt-1 text-sm text-white/85 sm:col-span-2"><Checkbox checked={state.settings.restTimerSound !== false} onCheckedChange={(checked) => updateSettings((settings) => ({ ...settings, restTimerSound: checked === true }))} />Rest timer chime when countdown ends</label>
          <label className="flex min-h-11 cursor-pointer items-center gap-3 text-sm text-white/85 sm:col-span-2"><Checkbox checked={state.settings.restTimerVisualCue === true} onCheckedChange={(checked) => updateSettings((settings) => ({ ...settings, restTimerVisualCue: checked === true }))} />Flash screen when rest ends while muted (plus vibrate where supported)</label>
        </div>
      </section>
  );
}
