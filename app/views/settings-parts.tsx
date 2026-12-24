"use client";
import type { ReactNode } from "react";
import { ChevronRight, type LucideIcon } from "lucide-react";
import { Checkbox } from "@/components/ui/checkbox";
import type { AppSettings, TrainingState } from "../domain/training-types";

export type SetTrainingState = React.Dispatch<React.SetStateAction<TrainingState>>;
export type UpdateSettings = (update: (settings: AppSettings) => AppSettings) => void;

export const settingsUpdater = (setState: SetTrainingState): UpdateSettings => (update) =>
  setState((current) => ({ ...current, settings: update(current.settings), settingsUpdatedAt: new Date().toISOString() }));

export function SettingsGroup({ title, children }: { title?: string; children: ReactNode }) {
  return <section className="settings-group">{title && <h2>{title}</h2>}<div>{children}</div></section>;
}

/** One tappable line: a picture, a plain name, and the current value when there is one. */
export function SettingsRow({ icon: Icon, label, value, accent = false, danger = false, onOpen, id }: { icon: LucideIcon; label: string; value?: string; accent?: boolean; danger?: boolean; onOpen: () => void; id?: string }) {
  return (
    <button type="button" id={id} className={`settings-row${danger ? " is-danger" : ""}`} onClick={onOpen}>
      <span className="settings-row-icon"><Icon aria-hidden="true" /></span>
      <span className="settings-row-label">{label}</span>
      {value && <span className={`settings-row-value${accent ? " is-accent" : ""}`}>{value}</span>}
      <ChevronRight aria-hidden="true" />
    </button>
  );
}

/** A checkbox drawn as a switch, for one setting that is on or off. */
export function SwitchRow({ label, note, checked, disabled, onChange }: { label: string; note?: string; checked: boolean; disabled?: boolean; onChange: (on: boolean) => void }) {
  return <label className="switch-row"><span>{label}{note && <small>{note}</small>}</span><Checkbox aria-label={label} checked={checked} disabled={disabled} onCheckedChange={(value) => onChange(value === true)} /></label>;
}
