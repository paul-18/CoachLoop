import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import type { AppSettings } from "../domain/training-types";
import { COLOR_THEMES, DEFAULT_PROGRESS_SECTIONS, DEFAULT_WEEKLY_CARDS, PROGRESS_SECTION_OPTIONS, WEEKLY_CARD_OPTIONS, toggleChoice } from "../domain/display-preferences";
import { SwitchRow, type UpdateSettings } from "./settings-parts";
export type { UpdateSettings } from "./settings-parts";
type Choices = { settings: AppSettings; onUpdate: UpdateSettings };

export function AccentColors({ settings, onUpdate }: Choices) {
  return <fieldset><legend className="font-bold">App accent color</legend><p className="mt-1 text-sm text-white/60">Keep the dark background and choose your accent.</p><div className="theme-options">{COLOR_THEMES.map(theme => <button type="button" key={theme.id} aria-pressed={(settings.colorTheme ?? "lime") === theme.id} onClick={() => onUpdate(current => ({ ...current, colorTheme: theme.id }))}><i style={{ background: theme.color }} /><span>{theme.label}</span><span aria-hidden="true">{(settings.colorTheme ?? "lime") === theme.id ? "✓" : ""}</span></button>)}</div><Button variant="ghost" className="mt-2" onClick={() => onUpdate(current => ({ ...current, colorTheme: "lime" }))}>Restore default accent</Button></fieldset>;
}

export function WeeklyCardChoices({ settings, onUpdate }: Choices) {
  const weekly = settings.weeklyCards ?? DEFAULT_WEEKLY_CARDS;
  return <fieldset><legend className="font-bold">Last 7 days cards</legend><p className="mt-1 text-sm text-white/60">What to count in your last 7 days. This does not change your quick-log buttons.</p><div className="display-choice-grid">{WEEKLY_CARD_OPTIONS.map(option => <label key={option.id}><Checkbox checked={weekly.includes(option.id)} onCheckedChange={checked => onUpdate(current => ({ ...current, weeklyCards: toggleChoice(current.weeklyCards ?? DEFAULT_WEEKLY_CARDS, option.id, checked === true) }))} />{option.id === "hyrox" ? "Show HYROX in Weekly" : option.label}</label>)}</div><Button variant="ghost" className="mt-2" onClick={() => onUpdate(current => ({ ...current, weeklyCards: [...DEFAULT_WEEKLY_CARDS] }))}>Restore default cards</Button></fieldset>;
}

export function ProgressSectionChoices({ settings, onUpdate }: Choices) {
  const sections = settings.progressSections ?? DEFAULT_PROGRESS_SECTIONS;
  return <fieldset><legend className="font-bold">Progress sections</legend><div className="switch-list">{PROGRESS_SECTION_OPTIONS.filter(option => option.id !== "calendar").map(option => <SwitchRow key={option.id} label={option.label} checked={sections.includes(option.id)} onChange={checked => onUpdate(current => ({ ...current, progressSections: toggleChoice(current.progressSections ?? DEFAULT_PROGRESS_SECTIONS, option.id, checked) }))} />)}</div><Button variant="ghost" className="mt-2" onClick={() => onUpdate(current => ({ ...current, progressSections: PROGRESS_SECTION_OPTIONS.map(option => option.id) }))}>Show all sections</Button></fieldset>;
}

/** Used by Modify Progress; Settings shows the same choices on its own pages. */
export function DisplayPreferences(props: Choices) {
  return <div className="display-preferences space-y-6"><ProgressSectionChoices {...props} /><WeeklyCardChoices {...props} /></div>;
}
